import { NextResponse } from "next/server";
import { decryptCredentials } from "@/lib/delivery/credentials";
import { createDeliveryProvider } from "@/lib/delivery/adapter-registry";
import { getDeliveryProviderDefinition } from "@/lib/delivery/provider-registry";
import { createServiceRoleSupabase } from "@/lib/supabase/admin";
import { requireStoreAdmin } from "@/lib/tenancy/authorization";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface TestRequest {
  storeId?: unknown;
  integrationId?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function byteaToBuffer(value: unknown): Buffer {
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value !== "string") {
    throw new Error("Stored delivery credential has an invalid binary format.");
  }
  if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
  return Buffer.from(value, "base64");
}

export async function POST(request: Request) {
  let body: TestRequest;
  try {
    const parsed: unknown = await request.json();
    if (!isRecord(parsed)) throw new Error("Invalid request");
    body = parsed as TestRequest;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const storeId = typeof body.storeId === "string" ? body.storeId : "";
  const integrationId = typeof body.integrationId === "string" ? body.integrationId : "";
  if (!UUID_PATTERN.test(storeId) || !UUID_PATTERN.test(integrationId)) {
    return NextResponse.json({ error: "Invalid delivery integration." }, { status: 400 });
  }
  if (!await requireStoreAdmin(storeId)) {
    return NextResponse.json({ error: "Store administrator access required." }, { status: 403 });
  }

  const admin = createServiceRoleSupabase();
  const { data: integration, error: integrationError } = await admin
    .from("merchant_delivery_integrations")
    .select("id, store_id, provider_code, courier_code, display_name, base_url")
    .eq("id", integrationId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (integrationError) {
    return NextResponse.json({ error: "Unable to load delivery integration." }, { status: 500 });
  }
  if (!integration) {
    return NextResponse.json({ error: "Delivery integration not found." }, { status: 404 });
  }

  const definition = getDeliveryProviderDefinition(integration.provider_code);
  if (!definition || !definition.operationsAvailable || !definition.capabilities.validateConnection) {
    return NextResponse.json(
      {
        success: false,
        code: "PROVIDER_DOCUMENTATION_REQUIRED",
        error: "Connection testing is unavailable until this provider's official API is verified.",
      },
      { status: 503 },
    );
  }

  const { data: secret, error: secretError } = await admin
    .from("delivery_integration_secrets")
    .select("encrypted_credentials, nonce, auth_tag, key_version")
    .eq("integration_id", integrationId)
    .maybeSingle();
  if (secretError) {
    return NextResponse.json({ error: "Unable to load encrypted credentials." }, { status: 500 });
  }
  if (!secret) {
    return NextResponse.json({ error: "Delivery credentials are missing." }, { status: 409 });
  }

  try {
    const credentials = decryptCredentials(
      {
        encryptedCredentials: byteaToBuffer(secret.encrypted_credentials),
        nonce: byteaToBuffer(secret.nonce),
        authTag: byteaToBuffer(secret.auth_tag),
        keyVersion: secret.key_version,
      },
      { storeId, integrationId },
    );
    const adapter = createDeliveryProvider(integration.provider_code, {
      courierCode: integration.courier_code,
      displayName: integration.display_name,
      baseUrl: integration.base_url,
      credentials,
    });
    await adapter.authenticate();
    const result = await adapter.validateConnection();
    const testedAt = new Date().toISOString();
    const { error: updateError } = await admin
      .from("merchant_delivery_integrations")
      .update({
        connection_status: result.connected ? "connected" : "error",
        last_tested_at: testedAt,
      })
      .eq("id", integrationId)
      .eq("store_id", storeId);
    if (updateError) {
      return NextResponse.json({ error: "Unable to save connection status." }, { status: 500 });
    }
    return NextResponse.json({ success: result.connected, testedAt });
  } catch (error) {
    const errorCode =
      error && typeof error === "object" && "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "PROVIDER_CONNECTION_FAILED";
    console.error("Delivery provider connection validation failed", {
      providerCode: integration.provider_code,
      errorCode,
    });
    return NextResponse.json(
      { success: false, code: errorCode, error: "Unable to validate this delivery connection." },
      { status: 502 },
    );
  }
}
