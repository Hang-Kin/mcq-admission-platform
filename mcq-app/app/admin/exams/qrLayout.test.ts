import assert from "node:assert/strict";
import test from "node:test";

import { LABEL_HEIGHT_MM, LABELS_PER_PAGE, PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from "./labelSheet.ts";
import { QR_CARDS_PER_PAGE } from "./qrLayout.ts";

test("a sheet holds 12 labels, not the old five bands", () => {
  assert.equal(QR_CARDS_PER_PAGE, 12);
  assert.equal(LABELS_PER_PAGE, 12);
  assert.equal(PAGE_WIDTH_MM, 210);
  assert.equal(PAGE_HEIGHT_MM, 297);
  assert.equal(LABEL_HEIGHT_MM, 42.5);
});
