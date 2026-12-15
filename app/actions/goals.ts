"use server";

import { revalidatePath } from "next/cache";
import { CARDIO_TYPES, MUSCLE_GROUPS } from "@/lib/types";
import { getGoalsData } from "@/lib/data";
import { DATE_RE, requireUser } from "./_shared";

// ---------- Goals ----------
//
// No revalidatePath: /goals reads through the client query cache, and
// revalidating an async route with a loading.tsx remounts its client component
// and discards state (see the habits note).

const GOAL_METRIC_SET = new Set([
  "sets",
  "hard_sets",
  "frequency",
  "cardio_time",
  "running_distance",
]);

export async function saveGoal(input: {
  id?: string;
  metric: string;
  target: number;
  start_date: string;
  end_date: string;
  name?: string | null;
  notes?: string | null;
  muscle_group?: string | null;
  cardio_type?: string | null;
}): Promise<{ id: string }> {
  if (!GOAL_METRIC_SET.has(input.metric)) throw new Error("Invalid goal type");
  if (!DATE_RE.test(input.start_date) || !DATE_RE.test(input.end_date)) {
    throw new Error("Invalid dates");
  }
  if (input.end_date < input.start_date) throw new Error("End date is before the start");
  const target = Number(input.target);
  if (!Number.isFinite(target) || target <= 0) throw new Error("Target must be above zero");

  const { supabase, user } = await requireUser();
  const row = {
    metric: input.metric,
    target,
    start_date: input.start_date,
    end_date: input.end_date,
    name: input.name?.trim().slice(0, 60) || null,
    notes: input.notes?.trim().slice(0, 300) || null,
    // Scope only applies to the metric it belongs to; ignore stray values.
    muscle_group:
      ["sets", "hard_sets", "frequency"].includes(input.metric) && input.muscle_group
        ? MUSCLE_GROUPS.includes(input.muscle_group as any)
          ? input.muscle_group
          : null
        : null,
    cardio_type:
      input.metric === "cardio_time" && input.cardio_type
        ? CARDIO_TYPES.includes(input.cardio_type as any)
          ? input.cardio_type
          : null
        : null,
  };

  if (input.id) {
    const { error } = await supabase.from("goals").update(row).eq("id", input.id);
    if (error) throw error;
    return { id: input.id };
  }
  const { data, error } = await supabase
    .from("goals")
    .insert({ ...row, user_id: user.id })
    .select("id")
    .single();
  if (error) throw error;
  return { id: data.id as string };
}

export async function deleteGoal(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("goals").delete().eq("id", id);
  if (error) throw error;
}

export async function setGoalArchived(id: string, archived: boolean) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("goals").update({ archived }).eq("id", id);
  if (error) throw error;
}

export async function loadGoalsAction() {
  await requireUser();
  return getGoalsData();
}
