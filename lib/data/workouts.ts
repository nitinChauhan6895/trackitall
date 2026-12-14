import { createClient } from "@/lib/supabase/server";
import { getLocalUser } from "@/lib/supabase/user";
import {
  MUSCLE_GROUPS,
  type Circuit,
  type Exercise,
  type IncomingShare,
  type MuscleGroup,
} from "@/lib/types";
import { currentStreak } from "@/lib/badges";
import { computeStats, type StatsData } from "@/lib/stats";
import { toDateKey } from "@/lib/date";
import { fetchAllRows } from "@/lib/pageAll";
import { type PrSourceRow } from "@/lib/prs";
import { isMissingColumn, loadExerciseHistory } from "./shared";

export async function getMonthWorkoutDays(
  year: number,
  month: number, // 1-12
): Promise<Set<string>> {
  const supabase = createClient();
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(endDate).padStart(2, "0")}`;

  const { data, error } = await supabase
    .from("exercises")
    .select("workout_date")
    .gte("workout_date", start)
    .lte("workout_date", end);

  if (error) throw error;
  return new Set((data ?? []).map((r) => r.workout_date as string));
}

// Map of dateKey -> distinct muscle groups trained that day (in canonical order).
export async function getMonthWorkoutSummary(
  year: number,
  month: number,
): Promise<Map<string, MuscleGroup[]>> {
  const supabase = createClient();
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDate = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(endDate).padStart(2, "0")}`;

  const { data, error } = await supabase
    .from("exercises")
    .select("workout_date, muscle_group")
    .gte("workout_date", start)
    .lte("workout_date", end);

  if (error) throw error;

  const sets = new Map<string, Set<MuscleGroup>>();
  for (const row of data ?? []) {
    const key = row.workout_date as string;
    const g = row.muscle_group as MuscleGroup;
    if (!sets.has(key)) sets.set(key, new Set());
    sets.get(key)!.add(g);
  }

  const out = new Map<string, MuscleGroup[]>();
  for (const [key, groupSet] of sets) {
    out.set(
      key,
      MUSCLE_GROUPS.filter((g) => groupSet.has(g)),
    );
  }
  return out;
}

// Muscle groups trained on each of the last `days` days, most-recent first.
export type TrainingDay = { key: string; isToday: boolean; groups: MuscleGroup[] };

export async function getRecentTraining(days = 7): Promise<TrainingDay[]> {
  const supabase = createClient();
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - (days - 1));

  const { data, error } = await supabase
    .from("exercises")
    .select("workout_date, muscle_group")
    .gte("workout_date", toDateKey(start))
    .lte("workout_date", toDateKey(today));
  if (error) throw error;

  const byDay = new Map<string, Set<MuscleGroup>>();
  for (const row of data ?? []) {
    const key = row.workout_date as string;
    if (!byDay.has(key)) byDay.set(key, new Set());
    byDay.get(key)!.add(row.muscle_group as MuscleGroup);
  }

  const todayKey = toDateKey(today);
  const out: TrainingDay[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toDateKey(d);
    const set = byDay.get(key);
    out.push({
      key,
      isToday: key === todayKey,
      groups: set ? MUSCLE_GROUPS.filter((g) => set.has(g)) : [],
    });
  }
  return out;
}

export type WorkoutStats = { last7: number; last14: number; month: number };

export async function getWorkoutStats(): Promise<WorkoutStats> {
  const supabase = createClient();
  const today = new Date();
  const todayKey = toDateKey(today);

  const start7 = new Date(today);
  start7.setDate(today.getDate() - 6);
  const start14 = new Date(today);
  start14.setDate(today.getDate() - 13);

  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  // Query wide enough to cover the rolling windows AND the whole calendar month
  // (which may extend past today if future workouts were logged).
  const queryStart = start14 < monthStart ? start14 : monthStart;
  const queryEnd = today > monthEnd ? today : monthEnd;

  const { data, error } = await supabase
    .from("exercises")
    .select("workout_date")
    .gte("workout_date", toDateKey(queryStart))
    .lte("workout_date", toDateKey(queryEnd));

  if (error) throw error;

  const days = new Set((data ?? []).map((r) => r.workout_date as string));

  const key7 = toDateKey(start7);
  const key14 = toDateKey(start14);
  const keyMonthStart = toDateKey(monthStart);
  const keyMonthEnd = toDateKey(monthEnd);

  let last7 = 0;
  let last14 = 0;
  let month = 0;
  for (const key of days) {
    // Rolling windows end today; future-dated days don't count.
    if (key >= key7 && key <= todayKey) last7++;
    if (key >= key14 && key <= todayKey) last14++;
    // "This month" = the whole calendar month, including future days in it.
    if (key >= keyMonthStart && key <= keyMonthEnd) month++;
  }
  return { last7, last14, month };
}

export async function getDayExercises(date: string): Promise<Exercise[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("exercises")
    .select("*, sets(*)")
    .eq("workout_date", date)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((e: any) => ({
    ...e,
    sets: (e.sets ?? []).sort((a: any, b: any) => a.position - b.position),
  })) as Exercise[];
}

/** Every logged exercise with the set fields automatic PRs need. */
export async function getPrSources(): Promise<PrSourceRow[]> {
  return loadExerciseHistory();
}

/** Current consecutive-day training streak.
 *
 *  Deliberately narrow: one indexed column over a bounded window, so it can sit
 *  in the above-the-fold home shell without dragging in the heavy badge scan.
 *  A streak longer than the window is reported as the window length, which is
 *  far beyond anything the pill needs to show. */
export async function getCurrentStreak(): Promise<number> {
  const supabase = createClient();
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 180);
  const { data, error } = await supabase
    .from("exercises")
    .select("workout_date")
    .gte("workout_date", toDateKey(from))
    .lte("workout_date", toDateKey(today));
  if (error) throw error;
  const days = Array.from(new Set((data ?? []).map((r) => r.workout_date as string)));
  return currentStreak(days, toDateKey(today));
}

export async function getCircuits(): Promise<Circuit[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("circuits")
    .select("*, circuit_exercises(*)")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((c: any) => ({
    ...c,
    set_times: c.set_times ?? [],
    exercises: (c.circuit_exercises ?? []).sort(
      (a: any, b: any) => a.position - b.position,
    ),
  })) as Circuit[];
}

export async function getCircuit(id: string): Promise<Circuit | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("circuits")
    .select("*, circuit_exercises(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    ...(data as any),
    set_times: (data as any).set_times ?? [],
    exercises: ((data as any).circuit_exercises ?? []).sort(
      (a: any, b: any) => a.position - b.position,
    ),
  } as Circuit;
}

export async function getIncomingShares(): Promise<IncomingShare[]> {
  const supabase = createClient();
  const user = getLocalUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("workout_shares")
    .select("id, from_name, workout_date, muscle_group, payload")
    .eq("to_user_id", user.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) return [];

  return (data ?? []).map((r: any) => {
    const payload = Array.isArray(r.payload) ? r.payload : [];
    const setCount = payload.reduce(
      (n: number, ex: any) => n + (Array.isArray(ex.sets) ? ex.sets.length : 0),
      0,
    );
    return {
      id: r.id as string,
      from_name: r.from_name as string,
      workout_date: r.workout_date as string,
      muscle_group: r.muscle_group as MuscleGroup,
      exercise_count: payload.length,
      set_count: setCount,
    };
  });
}

// todayKey lets the CLIENT define "today". The server runs in UTC, which for
// an IST user is yesterday until 05:30 — computing week/month boundaries from
// the server clock put early-morning workouts in the wrong window.
const STATS_SELECT = (withHard: boolean) =>
  `workout_date, muscle_group, name, cardio_type, sets(position, reps, weight_kg, distance_km, distance_m, time_seconds${
    withHard ? ", is_hard" : ""
  })`;

export async function getStatsData(todayKey?: string): Promise<StatsData> {
  const supabase = createClient();
  const pagedStats = (withHard: boolean) =>
    fetchAllRows((from, to) =>
      supabase
        .from("exercises")
        .select(STATS_SELECT(withHard))
        .order("workout_date", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    );
  let { data, error } = await pagedStats(true);
  if (error && isMissingColumn(error as { code?: string })) {
    // migration_018 not run yet — every set simply reads as not-hard.
    ({ data, error } = await pagedStats(false));
  }
  if (error) throw error;
  const today =
    todayKey && /^\d{4}-\d{2}-\d{2}$/.test(todayKey)
      ? new Date(
          Number(todayKey.slice(0, 4)),
          Number(todayKey.slice(5, 7)) - 1,
          Number(todayKey.slice(8, 10)),
        )
      : new Date();
  return computeStats((data ?? []) as any[], today);
}
