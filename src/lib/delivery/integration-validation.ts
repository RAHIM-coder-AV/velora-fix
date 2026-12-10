import { isIP } from "node:net";

const MAX_CREDENTIAL_FIELDS = 20;
const MAX_CREDENTIAL_VALUE_LENGTH = 4096;

export function normalizeApiBaseUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;

  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    url.protocol !== "https:" ||
    !hostname ||
    !hostname.includes(".") ||
    isIP(hostname) !== 0 ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".test") ||
    hostname.endsWith(".invalid") ||
    hostname.endsWith(".example") ||
    hostname.endsWith(".private") ||
    hostname.endsWith(".corp") ||
    hostname.endsWith(".home") ||
    hostname.endsWith(".lan") ||
    hostname.endsWith(".intranet") ||
    hostname.endsWith(".onion") ||
    hostname.endsWith(".arpa") ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    url.search ||
    url.hash
  ) {
    return null;
  }

  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

export function normalizeCredentialFields(value: unknown): Record<string, string> | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length < 1 ||
    Object.keys(value).length > MAX_CREDENTIAL_FIELDS
  ) {
    return null;
  }

  const credentials: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = rawKey.trim();
    const secret = typeof rawValue === "string" ? rawValue.trim() : "";
    if (
      !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key) ||
      !secret ||
      secret.length > MAX_CREDENTIAL_VALUE_LENGTH
    ) {
      return null;
    }
    credentials[key] = secret;
  }

  return credentials;
}

export function normalizeCourierName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= 120 ? name : null;
}

export function makeCourierCode(name: string): string {
  const code = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return code || "courier";
}
