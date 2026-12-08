import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const files = [
  new URL("./route.ts", import.meta.url),
  new URL("../../../admin/students/labels/TransferLabelsClient.tsx", import.meta.url),
  new URL("../../../admin/exams/transferSheet.ts", import.meta.url),
];

function code(url: URL): string {
  return readFileSync(fileURLToPath(url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

test("the transfer download does not create tokens or write rows", () => {
  const banned = [
    "createPendingQrCodes",
    "loadPendingQrCodes",
    "test_instances",
    ".insert(",
    ".update(",
    ".upsert(",
    ".delete(",
  ];
  for (const file of files) {
    const source = code(file);
    for (const token of banned) {
      assert.equal(source.includes(token), false, `${file.pathname} contains ${token}`);
    }
  }
});
