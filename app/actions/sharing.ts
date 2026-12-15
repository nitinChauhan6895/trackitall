"use server";

import { revalidatePath } from "next/cache";
import { MUSCLE_GROUPS, type MuscleGroup, type ShareableUser } from "@/lib/types";
import { DATE_RE, requireUser } from "./_shared";

// ---------- Workout sharing ----------

export async function loadShareableUsers(): Promise<ShareableUser[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("list_shareable_users");
  if (error) throw error;
  return (data ?? []) as ShareableUser[];
}

export async function shareWorkout(input: {
  toUserId: string;
  date: string;
  group: MuscleGroup;
}) {
  if (!DATE_RE.test(input.date)) throw new Error("Invalid date");
  if (!MUSCLE_GROUPS.includes(input.group))
    throw new Error("Invalid muscle group");
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("share_workout", {
    p_to: input.toUserId,
    p_date: input.date,
    p_group: input.group,
  });
  if (error) throw error;
}

export async function acceptShare(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("accept_workout_share", { p_share: id });
  if (error) throw error;
  revalidatePath("/community");
  revalidatePath("/");
}

export async function declineShare(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("decline_workout_share", { p_share: id });
  if (error) throw error;
  revalidatePath("/community");
}


/** Share every muscle group logged on `date` with one person.
 *
 *  Reuses the per-group RPC rather than adding a whole-day one: no schema
 *  change, and the recipient gets one inbox card per group so they can accept
 *  the parts they actually did. */
export async function shareWholeDay(input: { toUserId: string; date: string }) {
  if (!DATE_RE.test(input.date)) throw new Error("Invalid date");
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("exercises")
    .select("muscle_group")
    .eq("user_id", user.id)
    .eq("workout_date", input.date);
  if (error) throw error;

  const groups = Array.from(new Set((data ?? []).map((r) => r.muscle_group as MuscleGroup)));
  if (groups.length === 0) throw new Error("Nothing logged on this day");

  for (const group of groups) {
    const { error: e } = await supabase.rpc("share_workout", {
      p_to: input.toUserId,
      p_date: input.date,
      p_group: group,
    });
    if (e) throw e;
  }
}
