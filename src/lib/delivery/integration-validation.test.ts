import assert from "node:assert/strict";
import { test } from "node:test";
import {
  makeCourierCode,
  normalizeApiBaseUrl,
  normalizeCourierName,
  normalizeCredentialFields,
} from "./integration-validation";

test("accepts HTTPS public hostnames and normalizes trailing slashes", () => {
  assert.equal(
    normalizeApiBaseUrl(" https://courier.example.org/api/v1/ "),
    "https://courier.example.org/api/v1",
  );
});

test("rejects insecure, credential-bearing, local, and IP-literal API URLs", () => {
  for (const value of [
    "http://courier.example.org",
    "https://user:pass@courier.example.org",
    "https://127.0.0.1/api",
    "https://localhost/api",
    "https://internal.local/api",
    "https://courier.example.org:8443/api",
    "https://courier.example.org/api?token=secret",
  ]) {
    assert.equal(normalizeApiBaseUrl(value), null, value);
  }
});

test("accepts arbitrary credential field names without assuming provider identifiers", () => {
  assert.deepEqual(
    normalizeCredentialFields({ account: "merchant-1", apiKey: "secret" }),
    { account: "merchant-1", apiKey: "secret" },
  );
  assert.equal(normalizeCredentialFields({}), null);
  assert.equal(normalizeCredentialFields({ "bad key": "secret" }), null);
  assert.equal(normalizeCredentialFields({ apiKey: "" }), null);
});

test("normalizes courier labels into stable generic codes", () => {
  assert.equal(normalizeCourierName(" Conexlog "), "Conexlog");
  assert.equal(makeCourierCode("Anderson Delivery"), "anderson-delivery");
});
