import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";

import type { QrStudent } from "./qrTypes.ts";

const require = createRequire(import.meta.url);
const ts = require("typescript") as typeof import("typescript");
const appRoot = fileURLToPath(new URL("../../..", import.meta.url));
const loaded = new Map<string, { exports: Record<string, unknown> }>();

function resolveSource(baseFile: string, spec: string): string | null {
  const target = spec.startsWith("@/")
    ? join(appRoot, spec.slice(2))
    : spec.startsWith(".")
      ? join(dirname(baseFile), spec)
      : null;
  if (!target) return null;
  for (const candidate of [`${target}.tsx`, `${target}.ts`, target]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function loadSource(filename: string): Record<string, unknown> {
  const cached = loaded.get(filename);
  if (cached) return cached.exports;
  const compiled = { exports: {} as Record<string, unknown> };
  loaded.set(filename, compiled);
  const output = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: {
      jsx: filename.endsWith(".tsx") ? ts.JsxEmit.ReactJSX : ts.JsxEmit.None,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const localRequire = (spec: string) => {
    if (spec === "next/link") {
      const React = require("react") as typeof import("react");
      return {
        __esModule: true,
        default: function Link(props: { children?: unknown }) {
          const { children, ...rest } = props;
          return React.createElement("a", rest, children);
        },
      };
    }
    const resolved = resolveSource(filename, spec);
    return resolved ? loadSource(resolved) : require(spec);
  };
  const run = new Function("require", "module", "exports", output) as (
    require: (spec: string) => unknown,
    compiledModule: { exports: Record<string, unknown> },
    exports: Record<string, unknown>,
  ) => void;
  run(localRequire, compiled, compiled.exports);
  return compiled.exports;
}

const dom = new Window({ url: "http://localhost:3000/admin/schedule" });
globalThis.window = dom as unknown as Window & typeof globalThis.window;
globalThis.document = dom.document;
globalThis.HTMLElement = dom.HTMLElement;
globalThis.Element = dom.Element as unknown as typeof Element;
globalThis.Node = dom.Node as unknown as typeof Node;
globalThis.DocumentFragment = dom.DocumentFragment as unknown as typeof DocumentFragment;
globalThis.MutationObserver = dom.MutationObserver;
globalThis.HTMLInputElement = dom.HTMLInputElement;
globalThis.HTMLSelectElement = dom.HTMLSelectElement;
globalThis.HTMLButtonElement = dom.HTMLButtonElement;
globalThis.Event = dom.Event;
globalThis.getComputedStyle = dom.getComputedStyle.bind(dom);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { createElement, act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QrGeneratorClient } = loadSource(
  fileURLToPath(new URL("./QrGeneratorClient.tsx", import.meta.url)),
) as {
  QrGeneratorClient: (props: {
    examId: string;
    students: QrStudent[];
    questionSets: [];
    usesSections: boolean;
    plainLanguage: boolean;
  }) => unknown;
};

function roster(intake: string): QrStudent[] {
  return Array.from({ length: 10 }, (_, index) => ({
    id: `student-${index + 1}`,
    name: `Student ${index + 1}`,
    application_number: String(1001 + index),
    intake,
    instanceStatus: "none",
  }));
}

function renderRoster(students: QrStudent[]) {
  return createElement(QrGeneratorClient, {
    examId: "exam-1",
    students,
    questionSets: [],
    usesSections: true,
    plainLanguage: true,
  });
}

test("December 2026 students stay listed, and select-all ticks every pending student", { concurrency: 1 }, async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(renderRoster(roster("2026-12")));
  });

  const select = container.querySelector("#qr-intake");
  assert.ok(select instanceof HTMLSelectElement);
  assert.equal(select.value, "2026-12");
  assert.equal(select.options.length, 1);
  assert.equal(select.options[0]?.textContent, "2026 December Entry");
  assert.equal(container.textContent?.includes("No students in this intake"), false);
  assert.equal(container.querySelectorAll("ul li").length, 10);

  const button = [...container.querySelectorAll("button")].find((item) =>
    item.textContent?.includes("Select all pending for this intake"),
  );
  assert.ok(button);
  await act(async () => {
    button.click();
  });
  assert.equal(container.querySelectorAll("[role='checkbox'][data-state='checked']").length, 10);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test("a roster that changes intake does not leave the menu filtering nobody", { concurrency: 1 }, async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(renderRoster(roster("2026-10")));
  });
  await act(async () => {
    root.render(renderRoster(roster("2026-12")));
  });

  const select = container.querySelector("#qr-intake");
  assert.ok(select instanceof HTMLSelectElement);
  assert.equal(select.value, "2026-12");
  assert.equal(container.textContent?.includes("No students in this intake"), false);
  assert.equal(container.querySelectorAll("ul li").length, 10);

  select.value = "2026 December Entry";
  await act(async () => {
    select.dispatchEvent(new dom.Event("change", { bubbles: true }));
  });
  assert.equal(select.value, "2026-12");
  assert.equal(container.querySelectorAll("ul li").length, 10);

  await act(async () => {
    root.unmount();
  });
  container.remove();
});

test.after(async () => {
  await dom.happyDOM.close();
});
