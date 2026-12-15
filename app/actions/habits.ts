"use server";

import { revalidatePath } from "next/cache";
import { getHabitsData } from "@/lib/data";
import { DATE_RE, requireUser } from "./_shared";

// ---------- Habits ----------
//
// NOTE: deliberately no revalidatePath in these mutations. /habits is an async
// server component with a loading.tsx, so revalidating re-suspends the route,
// remounts HabitsClient and throws away both its view state and the optimistic
// cache update — the tap appears to do nothing and has to be repeated. The
// client query cache is the source of freshness here (same reasoning as
// upsertExercise).

const CADENCE_SET = new Set(["daily", "weekly"]);

export async function saveHabit(input: {
  id?: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  cadence: string;
  kind?: string;
  category?: string | null;
  target_per_period: number;
  unit?: string | null;
  reminder_time?: string | null;
  reminder_dow?: number | null;
}): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new Error("Name is required");
  if (!CADENCE_SET.has(input.cadence)) throw new Error("Invalid cadence");
  const kind = input.kind === "timer" ? "timer" : "count";
  const target = Math.max(1, Math.round(Number(input.target_per_period) || 1));

  const { supabase, user } = await requireUser();
  const row = {
    name: name.slice(0, 80),
    description: input.description?.trim().slice(0, 300) || null,
    icon: input.icon || null,
    color: input.color || null,
    cadence: input.cadence,
    kind,
    category: input.category?.trim().slice(0, 40) || null,
    target_per_period: target,
    unit: input.unit?.trim().slice(0, 20) || null,
    reminder_time: input.reminder_time || null,
    // Only weekly habits carry a day; a daily habit fires every day.
    reminder_dow:
      input.cadence === "weekly" &&
      typeof input.reminder_dow === "number" &&
      input.reminder_dow >= 0 &&
      input.reminder_dow <= 6
        ? input.reminder_dow
        : null,
  };

  if (input.id) {
    const { error } = await supabase.from("habits").update(row).eq("id", input.id);
    if (error) throw error;
    return { id: input.id };
  }
  const { count } = await supabase
    .from("habits")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  const { data, error } = await supabase
    .from("habits")
    .insert({ ...row, user_id: user.id, position: count ?? 0 })
    .select("id")
    .single();
  if (error) throw error;
  return { id: data.id as string };
}

/** Archive hides a habit from the list without destroying its history. */
export async function setHabitArchived(id: string, archived: boolean) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("habits").update({ archived }).eq("id", id);
  if (error) throw error;
}

export async function deleteHabit(id: string) {
  const { supabase } = await requireUser();
  // habit_logs cascade on delete.
  const { error } = await supabase.from("habits").delete().eq("id", id);
  if (error) throw error;
}

/** Set a habit's progress for one day. count 0 clears the day. */
export async function setHabitCount(input: {
  habitId: string;
  date: string;
  count: number;
  note?: string | null;
}) {
  if (!DATE_RE.test(input.date)) throw new Error("Invalid date");
  const { supabase, user } = await requireUser();
  const count = Math.max(0, Math.round(Number(input.count) || 0));

  if (count === 0 && !input.note) {
    const { error } = await supabase
      .from("habit_logs")
      .delete()
      .eq("habit_id", input.habitId)
      .eq("log_date", input.date);
    if (error) throw error;
    return;
  }
  // One row per habit per day — upsert on that pair.
  const { error } = await supabase.from("habit_logs").upsert(
    {
      habit_id: input.habitId,
      user_id: user.id,
      log_date: input.date,
      count,
      note: input.note?.trim().slice(0, 500) || null,
    },
    { onConflict: "habit_id,log_date" },
  );
  if (error) throw error;
}

export async function loadHabitsAction() {
  await requireUser();
  return getHabitsData();
}
