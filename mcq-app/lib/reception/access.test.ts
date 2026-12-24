import assert from "node:assert/strict";
import test from "node:test";

import { receptionPageAccess } from "./access.ts";

test("logged-out visitors cannot open reception or import pages", () => {
  assert.equal(receptionPageAccess({ signedIn: false, role: null }), "sign-in");
  assert.equal(
    receptionPageAccess({ signedIn: false, role: "admin", adminOnly: true }),
    "sign-in",
  );
});

test("pending users cannot open reception or import pages", () => {
  assert.equal(receptionPageAccess({ signedIn: true, role: "pending" }), "denied");
  assert.equal(
    receptionPageAccess({ signedIn: true, role: "pending", adminOnly: true }),
    "denied",
  );
});

test("teachers may scan, and only admin may import", () => {
  assert.equal(receptionPageAccess({ signedIn: true, role: "teacher" }), "ok");
  assert.equal(
    receptionPageAccess({ signedIn: true, role: "teacher", adminOnly: true }),
    "admin-only",
  );
  assert.equal(
    receptionPageAccess({ signedIn: true, role: "admin", adminOnly: true }),
    "ok",
  );
});
