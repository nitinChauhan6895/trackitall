"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DATE_RE, requireUser, cleanNum } from "./_shared";

export async function signOut() {
  const { supabase } = await requireUser();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Profile ----------

export async function updateProfile(input: {
  first_name: string;
  last_name: string;
}) {
  const { supabase, user } = await requireUser();
  const first = input.first_name.trim().slice(0, 60);
  const last = input.last_name.trim().slice(0, 60);

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ first_name: first || null, last_name: last || null })
    .eq("user_id", user.id)
    .select("user_id");
  if (error) throw error;

  // Older accounts can lack a profile row; an update would then change
  // nothing and the name would silently not save. Create the row instead.
  if (!updated || updated.length === 0) {
    const local = (user.email ?? "user").split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "") || "user";
    const username = `${local.slice(0, 24)}${user.id.replace(/-/g, "").slice(0, 4)}`;
    const { error: insErr } = await supabase.from("profiles").insert({
      user_id: user.id,
      username,
      email: user.email,
      first_name: first || null,
      last_name: last || null,
    });
    if (insErr) throw insErr;
  }

  // Keep auth metadata in sync (used as a fallback display source).
  await supabase.auth.updateUser({
    data: { first_name: first, last_name: last },
  });

  revalidatePath("/");
}

export async function setShareToCommunity(share: boolean) {
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .update({ share_to_community: share })
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/");
}

// ---------- Measurements ----------

export async function saveMeasurement(input: {
  id?: string;
  entry_date: string;
  bodyweight: number | null;
  body_fat_pct: number | null;
  height: number | null;
  age: number | null;
  chest: number | null;
  shoulders: number | null;
  waist: number | null;
  navel: number | null;
  arms: number | null;
  thighs: number | null;
}) {
  if (!DATE_RE.test(input.entry_date)) throw new Error("Invalid date");
  const { supabase, user } = await requireUser();

  const payload = {
    user_id: user.id,
    entry_date: input.entry_date,
    bodyweight: cleanNum(input.bodyweight),
    body_fat_pct: cleanNum(input.body_fat_pct),
    height: cleanNum(input.height),
    age: cleanNum(input.age),
    chest: cleanNum(input.chest),
    shoulders: cleanNum(input.shoulders),
    waist: cleanNum(input.waist),
    navel: cleanNum(input.navel),
    arms: cleanNum(input.arms),
    thighs: cleanNum(input.thighs),
  };

  if (input.id) {
    const { error } = await supabase
      .from("measurements")
      .update(payload)
      .eq("id", input.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("measurements").insert(payload);
    if (error) throw error;
  }

  revalidatePath("/measurements");
}



export async function deleteMeasurement(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("measurements").delete().eq("id", id);
  if (error) throw error;
  revalidatePath("/measurements");
}
