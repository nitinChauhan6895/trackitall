"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  MUSCLE_GROUPS,
  parseDuration,
  type CardioType,
  type MuscleGroup,
} from "@/lib/types";
import { DATE_RE, requireUser, numOrNull, cleanInt, cleanNum } from "./_shared";

// ---------- Bulk save from the Log workout wizard ----------

export type SetInput = {
  reps?: number | null;
  weight_kg?: number | null;
  distance_km?: number | null;
  speed_kmh?: number | null;
  time_seconds?: number | null;
  incline?: number | null;
  resistance?: number | null;
  distance_m?: number | null;
  calories?: number | null;
  sets_count?: number | null;
  height?: number | null;
  floors?: number | null;
  is_hard?: boolean | null;
};
export type ExerciseInput = { name: string; sets: SetInput[] };
export type GroupInput = { muscle_group: MuscleGroup; exercises: ExerciseInput[] };

function setHasValue(s: SetInput): boolean {
  return (
    cleanInt(s.reps) != null ||
    cleanNum(s.weight_kg) != null ||
    cleanNum(s.distance_km) != null ||
    cleanNum(s.speed_kmh) != null ||
    cleanInt(s.time_seconds) != null ||
    cleanNum(s.incline) != null ||
    cleanNum(s.resistance) != null ||
    cleanNum(s.distance_m) != null ||
    cleanNum(s.calories) != null ||
    cleanInt(s.sets_count) != null ||
    cleanNum(s.height) != null ||
    cleanNum(s.floors) != null
  );
}

function setRow(s: SetInput, exerciseId: string, userId: string, position: number) {
  return {
    exercise_id: exerciseId,
    user_id: userId,
    position,
    reps: cleanInt(s.reps),
    weight_kg: cleanNum(s.weight_kg),
    distance_km: cleanNum(s.distance_km),
    speed_kmh: cleanNum(s.speed_kmh),
    time_seconds: cleanInt(s.time_seconds),
    incline: cleanNum(s.incline),
    resistance: cleanNum(s.resistance),
    distance_m: cleanNum(s.distance_m),
    calories: cleanNum(s.calories),
    sets_count: cleanInt(s.sets_count),
    height: cleanNum(s.height),
    floors: cleanNum(s.floors),
    is_hard: s.is_hard === true,
  };
}

// ---------- Per-exercise save/edit (quick logger) ----------
// Persists a single exercise + its sets immediately so nothing is lost mid-session.
// Pass `id` to edit an existing exercise (its sets are replaced).
//
// Fast path: one save_exercise_with_sets RPC (single DB round-trip, RLS-enforced,
// no extra auth.getUser network call — the middleware gates the route and RLS
// guards the rows). Falls back to the legacy multi-query path until
// migration_012 has been run.
export async function upsertExercise(input: {
  id?: string;
  date: string;
  muscle_group: MuscleGroup;
  cardio_type?: CardioType | null;
  name: string;
  sets: SetInput[];
}): Promise<{ id: string }> {
  if (!DATE_RE.test(input.date)) throw new Error("Invalid date");
  if (!MUSCLE_GROUPS.includes(input.muscle_group))
    throw new Error("Invalid muscle group");
  const name = input.name.trim();
  if (!name) throw new Error("Exercise name is required");

  const supabase = createClient();
  const cleanSets = input.sets.filter(setHasValue).map((s) => ({
    reps: cleanInt(s.reps),
    weight_kg: cleanNum(s.weight_kg),
    distance_km: cleanNum(s.distance_km),
    speed_kmh: cleanNum(s.speed_kmh),
    time_seconds: cleanInt(s.time_seconds),
    incline: cleanNum(s.incline),
    resistance: cleanNum(s.resistance),
    distance_m: cleanNum(s.distance_m),
    calories: cleanNum(s.calories),
    sets_count: cleanInt(s.sets_count),
    height: cleanNum(s.height),
    floors: cleanNum(s.floors),
    is_hard: s.is_hard === true,
  }));

  const { data, error } = await supabase.rpc("save_exercise_with_sets", {
    payload: {
      id: input.id ?? null,
      date: input.date,
      muscle_group: input.muscle_group,
      name,
      cardio_type: input.cardio_type ?? null,
      sets: cleanSets,
    },
  });

  // PGRST202 = function missing (migration_012 not run yet) → legacy path.
  if (error && error.code !== "PGRST202") throw error;
  if (!error) return { id: data as string };
  return upsertExerciseLegacy(input, name);

  // NOTE: deliberately no revalidatePath here. This action is called mid-flow
  // from the logger; revalidating would refresh the /log route, re-suspend
  // its async parent (getCircuits) and remount the logger, dropping its state.
  // Freshness is handled by router.refresh() when the logger navigates away.
}

async function upsertExerciseLegacy(
  input: {
    id?: string;
    date: string;
    muscle_group: MuscleGroup;
    cardio_type?: CardioType | null;
    sets: SetInput[];
  },
  name: string,
): Promise<{ id: string }> {
  const { supabase, user } = await requireUser();
  let exerciseId = input.id;

  if (exerciseId) {
    const { error } = await supabase
      .from("exercises")
      .update({ name: name.slice(0, 120), cardio_type: input.cardio_type ?? null })
      .eq("id", exerciseId);
    if (error) throw error;
    const { error: delErr } = await supabase
      .from("sets")
      .delete()
      .eq("exercise_id", exerciseId);
    if (delErr) throw delErr;
  } else {
    const { count } = await supabase
      .from("exercises")
      .select("id", { count: "exact", head: true })
      .eq("workout_date", input.date);
    const { data, error } = await supabase
      .from("exercises")
      .insert({
        user_id: user.id,
        workout_date: input.date,
        muscle_group: input.muscle_group,
        name: name.slice(0, 120),
        cardio_type: input.cardio_type ?? null,
        position: count ?? 0,
      })
      .select("id")
      .single();
    if (error) throw error;
    exerciseId = data.id as string;
  }

  const rows = input.sets
    .filter(setHasValue)
    .map((s, i) => setRow(s, exerciseId!, user.id, i));
  if (rows.length > 0) {
    const { error } = await supabase.from("sets").insert(rows);
    if (error) throw error;
  }
  return { id: exerciseId! };
}

export async function deleteExerciseById(id: string, date: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("exercises").delete().eq("id", id);
  if (error) throw error;
  // No revalidatePath — called from the log wizard (see upsertExercise note).
}

export async function saveWorkout(date: string, groups: GroupInput[]) {
  if (!DATE_RE.test(date)) throw new Error("Invalid date");
  const { supabase, user } = await requireUser();

  let exPos = 0;
  for (const group of groups) {
    if (!MUSCLE_GROUPS.includes(group.muscle_group)) continue;
    for (const ex of group.exercises) {
      const name = ex.name.trim();
      if (!name) continue;

      const { data: inserted, error: exErr } = await supabase
        .from("exercises")
        .insert({
          user_id: user.id,
          workout_date: date,
          muscle_group: group.muscle_group,
          name: name.slice(0, 120),
          position: exPos++,
        })
        .select("id")
        .single();
      if (exErr) throw exErr;

      const rows = ex.sets
        .filter(setHasValue)
        .map((s, i) => setRow(s, inserted.id as string, user.id, i));

      if (rows.length > 0) {
        const { error: setErr } = await supabase.from("sets").insert(rows);
        if (setErr) throw setErr;
      }
    }
  }

  revalidatePath("/");
  revalidatePath(`/day/${date}`);
  redirect("/");
}

// ---------- Incremental edits on the day view ----------

export async function addExercise(formData: FormData) {
  const date = String(formData.get("date") ?? "");
  const muscleGroup = String(formData.get("muscle_group") ?? "") as MuscleGroup;
  const name = String(formData.get("name") ?? "").trim();

  if (!DATE_RE.test(date)) throw new Error("Invalid date");
  if (!MUSCLE_GROUPS.includes(muscleGroup)) throw new Error("Invalid muscle group");
  if (!name) throw new Error("Exercise name is required");

  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("exercises").insert({
    user_id: user.id,
    workout_date: date,
    muscle_group: muscleGroup,
    name: name.slice(0, 120),
  });
  if (error) throw error;

  revalidatePath(`/day/${date}`);
  revalidatePath("/");
}

export async function deleteExercise(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const date = String(formData.get("date") ?? "");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("exercises").delete().eq("id", id);
  if (error) throw error;
  revalidatePath(`/day/${date}`);
  revalidatePath("/");
}

export async function addSet(formData: FormData) {
  const exerciseId = String(formData.get("exercise_id") ?? "");
  const date = String(formData.get("date") ?? "");

  const input: SetInput = {
    reps: numOrNull(formData.get("reps")),
    weight_kg: numOrNull(formData.get("weight")),
    distance_km: numOrNull(formData.get("distance_km")),
    distance_m: numOrNull(formData.get("distance_m")),
    speed_kmh: numOrNull(formData.get("speed")),
    incline: numOrNull(formData.get("incline")),
    resistance: numOrNull(formData.get("resistance")),
    calories: numOrNull(formData.get("calories")),
    sets_count: numOrNull(formData.get("sets_count")),
    height: numOrNull(formData.get("height")),
    floors: numOrNull(formData.get("floors")),
    time_seconds: parseDuration(
      String(formData.get("time") ?? ""),
      formData.get("time_unit") === "minutes" ? "minutes" : "seconds",
    ),
    // Checkbox arrives as "on" (or our explicit "1") only when ticked.
    is_hard: ["on", "1", "true"].includes(String(formData.get("is_hard") ?? "")),
  };

  if (!setHasValue(input)) {
    revalidatePath(`/day/${date}`);
    return;
  }

  const { supabase, user } = await requireUser();

  const { count } = await supabase
    .from("sets")
    .select("id", { count: "exact", head: true })
    .eq("exercise_id", exerciseId);

  const { error } = await supabase
    .from("sets")
    .insert(setRow(input, exerciseId, user.id, count ?? 0));
  if (error) throw error;

  revalidatePath(`/day/${date}`);
}

export async function deleteSet(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const date = String(formData.get("date") ?? "");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("sets").delete().eq("id", id);
  if (error) throw error;
  revalidatePath(`/day/${date}`);
}

// ---------- HIIT circuits (reusable library) ----------

export type CircuitExerciseInput = {
  name: string;
  category: string | null;
  metrics: Record<string, string>;
};

export async function saveCircuit(input: {
  id?: string;
  name: string;
  set_times: number[];
  exercises: CircuitExerciseInput[];
}): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new Error("Circuit name is required");
  const { supabase, user } = await requireUser();

  const setTimes = input.set_times.filter((t) => Number.isFinite(t) && t > 0);

  let circuitId = input.id;
  if (circuitId) {
    const { error } = await supabase
      .from("circuits")
      .update({ name: name.slice(0, 120), set_times: setTimes, updated_at: new Date().toISOString() })
      .eq("id", circuitId);
    if (error) throw error;
    const { error: delErr } = await supabase
      .from("circuit_exercises")
      .delete()
      .eq("circuit_id", circuitId);
    if (delErr) throw delErr;
  } else {
    const { data, error } = await supabase
      .from("circuits")
      .insert({ user_id: user.id, name: name.slice(0, 120), set_times: setTimes })
      .select("id")
      .single();
    if (error) throw error;
    circuitId = data.id as string;
  }

  const rows = input.exercises
    .filter((e) => e.name.trim())
    .map((e, i) => {
      // Drop blank metric values so summaries stay clean.
      const metrics: Record<string, string> = {};
      for (const [k, v] of Object.entries(e.metrics)) {
        if (String(v).trim() !== "") metrics[k] = String(v).trim();
      }
      return {
        user_id: user.id,
        circuit_id: circuitId!,
        position: i,
        name: e.name.trim().slice(0, 120),
        category: e.category,
        metrics,
      };
    });

  if (rows.length > 0) {
    const { error } = await supabase.from("circuit_exercises").insert(rows);
    if (error) throw error;
  }

  revalidatePath("/circuits");
  return { id: circuitId! };
}

export async function deleteCircuit(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("circuits").delete().eq("id", id);
  if (error) throw error;
  revalidatePath("/circuits");
}



export async function deleteGroup(date: string, group: MuscleGroup) {
  if (!MUSCLE_GROUPS.includes(group)) throw new Error("Invalid muscle group");
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("exercises")
    .delete()
    .eq("user_id", user.id)
    .eq("workout_date", date)
    .eq("muscle_group", group);
  if (error) throw error;
  revalidatePath(`/day/${date}`);
  revalidatePath("/");
}
