import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  encryptCredentials,
} from "@/lib/delivery/credentials";
import { ECOTRACK_PROVIDER_CODE } from "@/lib/delivery/constants";
import {
  makeCourierCode,
  normalizeApiBaseUrl,
  normalizeCourierName,
  normalizeCredentialFields,
} from "@/lib/delivery/integration-validation";
import { createServiceRoleSupabase } from "@/lib/supabase/admin";
import {
  listManageableStores,
  requireStoreAdmin,
} from "@/lib/tenancy/authorization";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface IntegrationRequest {
  storeId?: unknown;
  integrationId?: unknown;
  providerCode?: unknown;
  courierName?: unknown;
  baseUrl?: unknown;
  credentials?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

async function readJson(request: Request): Promise<IntegrationRequest | null> {
  try {
    const body: unknown = await request.json();
    return isRecord(body) ? (body as IntegrationRequest) : null;
  } catch {
    return null;
  }
}

function invalidRequest() {
  return NextResponse.json({ error: "Invalid delivery integration settings." }, { status: 400 });
}

export async function GET() {
  const access = await listManageableStores();
  if (!access) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const stores = access.stores;
  const storeIds = stores.map((store) => store.id);
  if (storeIds.length === 0) {
    return NextResponse.json({ stores, integrations: [] });
  }

  const admin = createServiceRoleSupabase();
  const { data: integrations, error: integrationsError } = await admin
    .from("merchant_delivery_integrations")
    .select(
      "id, store_id, provider_code, courier_code, display_name, base_url, enabled, connection_status, last_tested_at, created_at",
    )
    .in("store_id", storeIds)
    .order("created_at", { ascending: false });
  if (integrationsError) {
    return NextResponse.json({ error: "Unable to load delivery integrations." }, { status: 500 });
  }

  const integrationIds = (integrations ?? []).map((integration) => integration.id);
  const secretIds = new Set<string>();
  if (integrationIds.length > 0) {
    const { data: secrets, error: secretsError } = await admin
      .from("delivery_integration_secrets")
      .select("integration_id")
      .in("integration_id", integrationIds);
    if (secretsError) {
      return NextResponse.json({ error: "Unable to load delivery integration status." }, { status: 500 });
    }
    for (const secret of secrets ?? []) secretIds.add(secret.integration_id);
  }

  return NextResponse.json({
    stores,
    integrations: (integrations ?? []).map((integration) => ({
      id: integration.id,
      storeId: integration.store_id,
      providerCode: integration.provider_code,
      courierCode: integration.courier_code,
      courierName: integration.display_name,
      baseUrl: integration.base_url,
      enabled: integration.enabled,
      connectionStatus: integration.connection_status,
      lastTestedAt: integration.last_tested_at,
      createdAt: integration.created_at,
      hasCredentials: secretIds.has(integration.id),
    })),
    supportedProviders: [
      {
        code: ECOTRACK_PROVIDER_CODE,
        platform: "ecotrack",
        name: "Ecotrack-powered courier",
        operationsAvailable: false,
      },
    ],
  });
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return invalidRequest();

  const storeId = typeof body.storeId === "string" ? body.storeId : "";
  const courierName = normalizeCourierName(body.courierName);
  const baseUrl = normalizeApiBaseUrl(body.baseUrl);
  const credentials = normalizeCredentialFields(body.credentials);
  if (
    !UUID_PATTERN.test(storeId) ||
    body.providerCode !== ECOTRACK_PROVIDER_CODE ||
    !courierName ||
    !baseUrl ||
    !credentials
  ) {
    return invalidRequest();
  }

  const userId = await requireStoreAdmin(storeId);
  if (!userId) {
    return NextResponse.json({ error: "Store administrator access required." }, { status: 403 });
  }

  const integrationId = randomUUID();
  let encrypted: ReturnType<typeof encryptCredentials>;
  try {
    encrypted = encryptCredentials(credentials, { storeId, integrationId });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("DELIVERY_CREDENTIALS_ENCRYPTION_KEY")
    ) {
      return NextResponse.json(
        { error: "Server-side credential encryption is not configured." },
        { status: 503 },
      );
    }
    throw error;
  }
  const admin = createServiceRoleSupabase();
  const { data, error } = await admin.rpc("save_merchant_delivery_integration", {
    p_integration_id: integrationId,
    p_create: true,
    p_store_id: storeId,
    p_provider_code: ECOTRACK_PROVIDER_CODE,
    p_courier_code: makeCourierCode(courierName),
    p_display_name: courierName,
    p_base_url: baseUrl,
    p_created_by: userId,
    p_encrypted_credentials_base64: encrypted.encryptedCredentials.toString("base64"),
    p_nonce_base64: encrypted.nonce.toString("base64"),
    p_auth_tag_base64: encrypted.authTag.toString("base64"),
    p_key_version: encrypted.keyVersion,
  });
  if (error) {
    return NextResponse.json(
      { error: "Unable to save delivery integration. Confirm migration 0012 is applied." },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { integrationId: data, connectionStatus: "unverified", enabled: false },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  const body = await readJson(request);
  if (!body) return invalidRequest();

  const storeId = typeof body.storeId === "string" ? body.storeId : "";
  const integrationId =
    typeof body.integrationId === "string" ? body.integrationId : "";
  const courierName = normalizeCourierName(body.courierName);
  const baseUrl = normalizeApiBaseUrl(body.baseUrl);
  const credentialsProvided = Object.hasOwn(body, "credentials");
  const credentials = credentialsProvided
    ? normalizeCredentialFields(body.credentials)
    : null;
  if (
    !UUID_PATTERN.test(storeId) ||
    !UUID_PATTERN.test(integrationId) ||
    body.providerCode !== ECOTRACK_PROVIDER_CODE ||
    !courierName ||
    !baseUrl ||
    (credentialsProvided && !credentials)
  ) {
    return invalidRequest();
  }

  const userId = await requireStoreAdmin(storeId);
  if (!userId) {
    return NextResponse.json({ error: "Store administrator access required." }, { status: 403 });
  }

  const admin = createServiceRoleSupabase();
  const { data: existing, error: existingError } = await admin
    .from("merchant_delivery_integrations")
    .select("id")
    .eq("id", integrationId)
    .eq("store_id", storeId)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json({ error: "Unable to verify delivery integration." }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Delivery integration not found." }, { status: 404 });
  }
  if (!credentials) {
    const { data: storedSecret, error: secretError } = await admin
      .from("delivery_integration_secrets")
      .select("integration_id")
      .eq("integration_id", integrationId)
      .maybeSingle();
    if (secretError) {
      return NextResponse.json({ error: "Unable to verify saved credentials." }, { status: 500 });
    }
    if (!storedSecret) {
      return NextResponse.json(
        { error: "Add credentials before saving this integration." },
        { status: 400 },
      );
    }
  }

  let encrypted: ReturnType<typeof encryptCredentials> | null = null;
  if (credentials) {
    try {
      encrypted = encryptCredentials(credentials, { storeId, integrationId });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("DELIVERY_CREDENTIALS_ENCRYPTION_KEY")
      ) {
        return NextResponse.json(
          { error: "Server-side credential encryption is not configured." },
          { status: 503 },
        );
      }
      throw error;
    }
  }
  const { data, error } = await admin.rpc("save_merchant_delivery_integration", {
    p_integration_id: integrationId,
    p_create: false,
    p_store_id: storeId,
    p_provider_code: ECOTRACK_PROVIDER_CODE,
    p_courier_code: makeCourierCode(courierName),
    p_display_name: courierName,
    p_base_url: baseUrl,
    p_created_by: userId,
    p_encrypted_credentials_base64:
      encrypted?.encryptedCredentials.toString("base64") ?? null,
    p_nonce_base64: encrypted?.nonce.toString("base64") ?? null,
    p_auth_tag_base64: encrypted?.authTag.toString("base64") ?? null,
    p_key_version: encrypted?.keyVersion ?? null,
  });
  if (error || !data) {
    return NextResponse.json(
      { error: "Unable to update delivery integration." },
      { status: error ? 503 : 404 },
    );
  }

  return NextResponse.json({
    integrationId: data,
    connectionStatus: "unverified",
    enabled: false,
  });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const storeId = url.searchParams.get("storeId") ?? "";
  const integrationId = url.searchParams.get("integrationId") ?? "";
  if (!UUID_PATTERN.test(storeId) || !UUID_PATTERN.test(integrationId)) {
    return invalidRequest();
  }

  const userId = await requireStoreAdmin(storeId);
  if (!userId) {
    return NextResponse.json({ error: "Store administrator access required." }, { status: 403 });
  }

  const admin = createServiceRoleSupabase();
  const { data, error } = await admin.rpc(
    "disconnect_merchant_delivery_integration",
    {
      p_store_id: storeId,
      p_integration_id: integrationId,
    },
  );
  if (error) {
    return NextResponse.json({ error: "Unable to disconnect delivery integration." }, { status: 500 });
  }
  if (data !== true) {
    return NextResponse.json({ error: "Delivery integration not found." }, { status: 404 });
  }

  return NextResponse.json({ disconnected: true });
}
