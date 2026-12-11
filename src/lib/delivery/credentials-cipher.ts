import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const CREDENTIAL_KEY_VERSION = 1;

export interface EncryptedCredentials {
  encryptedCredentials: Buffer;
  nonce: Buffer;
  authTag: Buffer;
  keyVersion: number;
}

export interface CredentialContext {
  storeId: string;
  integrationId: string;
}

function getEncryptionKey(): Buffer {
  const configured = process.env.DELIVERY_CREDENTIALS_ENCRYPTION_KEY;
  if (!configured) {
    throw new Error("DELIVERY_CREDENTIALS_ENCRYPTION_KEY is required.");
  }

  const key = Buffer.from(configured, "base64");
  if (key.length !== KEY_BYTES || key.toString("base64") !== configured) {
    throw new Error("DELIVERY_CREDENTIALS_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return key;
}

export function encryptCredentials(
  credentials: Record<string, string>,
  context: CredentialContext,
): EncryptedCredentials {
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), nonce);
  cipher.setAAD(Buffer.from(`${context.storeId}:${context.integrationId}`, "utf8"));
  const encryptedCredentials = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);
  return {
    encryptedCredentials,
    nonce,
    authTag: cipher.getAuthTag(),
    keyVersion: CREDENTIAL_KEY_VERSION,
  };
}

export function decryptCredentials(
  value: EncryptedCredentials,
  context: CredentialContext,
): Record<string, string> {
  if (
    value.keyVersion !== CREDENTIAL_KEY_VERSION ||
    value.nonce.length !== NONCE_BYTES ||
    value.authTag.length !== AUTH_TAG_BYTES
  ) {
    throw new Error("Unsupported or malformed encrypted delivery credentials.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    value.nonce,
  );
  decipher.setAAD(Buffer.from(`${context.storeId}:${context.integrationId}`, "utf8"));
  decipher.setAuthTag(value.authTag);
  const plaintext = Buffer.concat([
    decipher.update(value.encryptedCredentials),
    decipher.final(),
  ]).toString("utf8");
  const parsed: unknown = JSON.parse(plaintext);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    Object.values(parsed).some((item) => typeof item !== "string")
  ) {
    throw new Error("Stored delivery credentials have an invalid format.");
  }
  return parsed as Record<string, string>;
}
