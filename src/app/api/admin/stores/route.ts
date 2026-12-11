import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

interface CreateStoreRequest {
  name?: unknown;
  slug?: unknown;
  ownerId?: unknown;
}

export async function POST(request: Request) {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "Store provisioning requires Supabase configuration." },
      { status: 503 },
    );
  }

  let user;
  let authError;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    authError = result.error;
  } catch (error) {
    void error;
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (authError) {
    return NextResponse.json({ error: "Unable to verify the current user." }, { status: 401 });
  }
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    return NextResponse.json({ error: "Unable to verify platform administrator access." }, { status: 500 });
  }
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
  }

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const body = parsed as CreateStoreRequest;

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const ownerId = typeof body.ownerId === "string" ? body.ownerId : "";
  if (
    name.length < 1 ||
    name.length > 120 ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(slug) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)
  ) {
    return NextResponse.json({ error: "Invalid store name, slug, or owner ID." }, { status: 400 });
  }

  const { data: storeId, error: createError } = await supabase.rpc("admin_create_store", {
    p_name: name,
    p_slug: slug,
    p_owner_id: ownerId,
  });
  if (createError) {
    if (createError.code === "23505") {
      return NextResponse.json({ error: "That store slug is already in use." }, { status: 409 });
    }
    if (createError.code === "23503") {
      return NextResponse.json({ error: "The selected owner account does not exist." }, { status: 400 });
    }
    return NextResponse.json({ error: "Store creation failed." }, { status: 500 });
  }

  return NextResponse.json({ storeId }, { status: 201 });
}
