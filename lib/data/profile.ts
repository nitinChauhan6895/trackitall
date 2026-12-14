import { createClient } from "@/lib/supabase/server";
import { getLocalUser } from "@/lib/supabase/user";
import { type Measurement, type Profile } from "@/lib/types";

export async function getProfile(): Promise<Profile> {
  const supabase = createClient();
  const user = getLocalUser(); // local cookie decode — no auth round-trip

  const fallbackUsername = (user?.email ?? "there").split("@")[0] || "there";

  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("user_id, username, first_name, last_name, email, share_to_community")
      .eq("user_id", user.id)
      .single();
    if (data) return data as Profile;
  }

  // Profile row missing (e.g. a legacy account from before the round-2 migration).
  return {
    user_id: user?.id ?? "",
    username: fallbackUsername,
    first_name: null,
    last_name: null,
    email: user?.email ?? null,
    share_to_community: false,
  };
}

export async function getMeasurements(): Promise<Measurement[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("measurements")
    .select("*")
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Measurement[];
}
