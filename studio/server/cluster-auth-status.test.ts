import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapAuthToClusterStatus } from "./cluster-groups.js";

describe("cluster auth status", () => {
  it("maps probe codes to connection status", () => {
    assert.equal(mapAuthToClusterStatus(true, "ok"), "authenticated");
    assert.equal(mapAuthToClusterStatus(false, "authentication_failed"), "auth_required");
    assert.equal(mapAuthToClusterStatus(false, "forbidden"), "forbidden");
    assert.equal(mapAuthToClusterStatus(false, "tls_error"), "tls_error");
  });
});