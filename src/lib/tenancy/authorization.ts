import "server-only";

import { createServiceRoleSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

export interface ManageableStore {
  id: string;
  name: string;
  slug: string;
}

export async function listManageableStores(): Promise<{
  userId: string;
  stores: ManageableStore[];
} | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  let user;
  let authError;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    authError = result.error;
  } catch (error) {
    void error;
    return null;
  }
  if (authError) throw authError;
  if (!user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  const admin = createServiceRoleSupabase();
  let storeIds: string[];
  if (profile?.role === "admin") {
    const { data: stores, error } = await admin
      .from("stores")
      .select("id")
      .eq("status", "active");
    if (error) throw error;
    storeIds = (stores ?? []).map((store) => store.id);
  } else {
    const { data: memberships, error } = await supabase
      .from("store_memberships")
      .select("store_id, role")
      .eq("user_id", user.id)
      .in("role", ["owner", "admin"]);
    if (error) throw error;
    storeIds = (memberships ?? []).map((membership) => membership.store_id);
  }

  if (storeIds.length === 0) return { userId: user.id, stores: [] };
  const { data: stores, error } = await admin
    .from("stores")
    .select("id, name, slug")
    .in("id", storeIds)
    .eq("status", "active")
    .order("name");
  if (error) throw error;

  return { userId: user.id, stores: stores ?? [] };
}

export async function requireStoreAdmin(storeId: string): Promise<string | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;

  let user;
  let authError;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    authError = result.error;
  } catch (error) {
    void error;
    return null;
  }
  if (authError) throw authError;
  if (!user) return null;

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("status")
    .eq("id", storeId)
    .maybeSingle();
  if (storeError) throw storeError;
  if (store?.status !== "active") return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (profile?.role === "admin") return user.id;

  const { data: membership, error: membershipError } = await supabase
    .from("store_memberships")
    .select("role")
    .eq("store_id", storeId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError) throw membershipError;
  return membership && (membership.role === "owner" || membership.role === "admin")
    ? user.id
    : null;
}
