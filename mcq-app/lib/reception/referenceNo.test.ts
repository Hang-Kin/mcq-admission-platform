import assert from "node:assert/strict";
import test from "node:test";

import { extractReferenceNo } from "./referenceNo.ts";

test("a URL with a query string yields the last path token", () => {
  assert.equal(
    extractReferenceNo("https://letters.example/invite/KE192949?utm=1&x=2"),
    "KE192949",
  );
});

test("a trailing slash is stripped before the match", () => {
  assert.equal(extractReferenceNo("https://letters.example/invite/KE192949/"), "KE192949");
});

test("a bare reference number is accepted", () => {
  assert.equal(extractReferenceNo("KE192949"), "KE192949");
});

test("lowercase input is uppercased", () => {
  assert.equal(extractReferenceNo("ke192949"), "KE192949");
  assert.equal(extractReferenceNo("https://letters.example/invite/ke192949"), "KE192949");
});

test("garbage input returns null", () => {
  assert.equal(extractReferenceNo(""), null);
  assert.equal(extractReferenceNo("not a code"), null);
  assert.equal(extractReferenceNo("https://letters.example/invite/"), null);
  assert.equal(extractReferenceNo("KE1929"), null);
  assert.equal(extractReferenceNo("KE19294"), null);
  assert.equal(extractReferenceNo("K192949"), null);
  assert.equal(extractReferenceNo("KE192949EXTRA"), null);
});

test("a hash is stripped with the query string", () => {
  assert.equal(
    extractReferenceNo("https://letters.example/invite/KE192949/?scan=1#top"),
    "KE192949",
  );
});
