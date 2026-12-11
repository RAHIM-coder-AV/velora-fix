import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decryptCredentials,
  encryptCredentials,
} from "./credentials-cipher";

const originalKey = process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY;
const testKey = Buffer.alloc(32, 7).toString("base64");
const context = {
  storeId: "store-1",
  integrationId: "integration-1",
};

test("encrypts credentials and decrypts only with the matching authenticated data", () => {
  process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY = testKey;
  try {
    const credentials = { apiToken: "private-token", accountId: "merchant-1" };
    const encrypted = encryptCredentials(credentials, context);
    assert.notEqual(encrypted.encryptedCredentials.toString("utf8"), JSON.stringify(credentials));
    assert.deepEqual(decryptCredentials(encrypted, context), credentials);
    assert.throws(() =>
      decryptCredentials(encrypted, { ...context, storeId: "different-store" }),
    );

    encrypted.encryptedCredentials[0] ^= 0xff;
    assert.throws(() => decryptCredentials(encrypted, context));
  } finally {
    if (originalKey === undefined) {
      delete process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY;
    } else {
      process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY = originalKey;
    }
  }
});

test("rejects malformed or absent encryption keys", () => {
  process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY = "not-a-key";
  try {
    assert.throws(
      () => encryptCredentials({ apiToken: "private-token" }, context),
      /base64-encoded 32-byte/,
    );
  } finally {
    if (originalKey === undefined) {
      delete process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY;
    } else {
      process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY = originalKey;
    }
  }
});

test("fails closed when the encryption key is missing", () => {
  delete process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY;
  try {
    assert.throws(
      () => encryptCredentials({ apiToken: "private-token" }, context),
      /is required/,
    );
  } finally {
    if (originalKey !== undefined) {
      process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY = originalKey;
    }
  }
});
