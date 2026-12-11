import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "./route";

test("legacy EcoTrack endpoint stays disabled without contacting providers", async () => {
  const originalFetch = globalThis.fetch;
  let providerCalled = false;
  globalThis.fetch = async () => {
    providerCalled = true;
    throw new Error("Unexpected provider request");
  };

  try {
    const response = await POST();
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.code, "PROVIDER_CONTRACT_UNVERIFIED");
    assert.equal(body.trackingCode, undefined);
    assert.equal(providerCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
