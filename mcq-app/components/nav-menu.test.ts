import assert from "node:assert/strict";
import test from "node:test";

import { isHiddenAdminRoute } from "../app/admin/hiddenRoutes.ts";
import { isTransferHiddenRoute } from "../app/admin/transferRoutes.ts";
import { t } from "../lib/i18n/index.ts";
import { renderMenuOutline, staffNavForMode, staffNavMenu } from "./nav-menu.ts";

const REAL_PAGES = new Set([
  "/admin",
  "/admin/bank",
  "/admin/bank/Math",
  "/admin/bank/Chinese",
  "/admin/settings",
  "/admin/schedule",
  "/admin/schedule#codes",
  "/admin/students",
  "/admin/students/import",
  "/admin/review",
  "/staff/reception",
  "/admin/reception/import",
  "/admin/reception/backup-sheet",
]);

test("menu config renders every group", () => {
  const outline = renderMenuOutline();
  assert.deepEqual(
    outline.map((section) => section.label),
    ["Home", "Questions", "Sittings", "Students", "Results"],
  );
  const questions = outline.find((section) => section.label === "Questions");
  assert.deepEqual(questions?.groups, [
    {
      label: "Questions",
      href: null,
      items: ["Math question bank", "Chinese question bank"],
    },
    {
      label: "Subject settings",
      href: "/admin/settings",
      items: [],
    },
  ]);
  for (const section of outline) {
    assert.ok(section.groups.length > 0, section.label);
    for (const group of section.groups) {
      assert.notEqual(group.label.trim(), "");
      assert.ok(group.href || group.items.length > 0, group.label);
    }
  }
});

test("Pre S1 keeps the full menu and transfer keeps profiles and labels", () => {
  assert.equal(staffNavForMode("pre-s1"), staffNavMenu);
  const transfer = staffNavForMode("transfer");
  assert.deepEqual(
    transfer.map((section) => section.label),
    ["Home", "Students"],
  );
  const hrefs = transfer.flatMap((section) =>
    section.groups.flatMap((group) => [group.href, ...group.items.map((item) => item.href)]),
  );
  assert.ok(hrefs.includes("/admin/students/labels"));
  assert.equal(hrefs.includes("/admin/schedule"), false);
  assert.equal(hrefs.includes("/admin/bank"), false);
  assert.equal(hrefs.includes("/admin/review"), false);
  assert.equal(hrefs.includes("/admin/settings"), false);
  for (const section of transfer) {
    assert.equal(t(section.labelKey, "en"), section.label);
    for (const group of section.groups) {
      assert.equal(t(group.labelKey, "en"), group.label);
      if (group.href) assert.equal(isTransferHiddenRoute(group.href), false);
      for (const item of group.items) {
        assert.equal(t(item.labelKey, "en"), item.label);
        assert.equal(isHiddenAdminRoute(item.href), false, item.href);
        assert.equal(isTransferHiddenRoute(item.href), false, item.href);
      }
    }
  }
});

test("every menu entry links to a real page and an English shell string", () => {
  for (const section of staffNavMenu) {
    assert.equal(t(section.labelKey, "en"), section.label);
    assert.notEqual(t(section.labelKey, "zh-Hant"), "");
    assert.ok(REAL_PAGES.has(section.href), section.href);
    assert.equal(isHiddenAdminRoute(section.href), false, section.href);
    for (const group of section.groups) {
      assert.equal(t(group.labelKey, "en"), group.label);
      if (group.href) {
        assert.ok(REAL_PAGES.has(group.href), group.href);
        assert.equal(isHiddenAdminRoute(group.href), false, group.href);
      }
      for (const item of group.items) {
        assert.equal(t(item.labelKey, "en"), item.label);
        assert.ok(REAL_PAGES.has(item.href), item.href);
        assert.equal(isHiddenAdminRoute(item.href), false, item.href);
      }
    }
  }
});
