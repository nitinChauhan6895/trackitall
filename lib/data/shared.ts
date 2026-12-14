// Helpers shared by the per-feature data loaders in lib/data/.
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/pageAll";
import { type PrSourceRow } from "@/lib/prs";

export const DAY_MS = 86400000;

export function keyToMs(k: string): number {
  const [y, m, d] = k.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from dateKey to todayKey (both YYYY-MM-DD). */
export const dayDiff = (todayKey: string, dateKey: string) =>
  Math.round((keyToMs(todayKey) - keyToMs(dateKey)) / DAY_MS);

// 42703 = undefined column. Selecting a column the database doesn't have yet
// fails the whole query, so a deploy that lands before its migration would
// take the entire Stats page down.
export const isMissingColumn = (err: { code?: string } | null) => err?.code === "42703";

// True when an error means the nutrition tables aren't created yet
// (migration_013 not run). Lets the app degrade gracefully pre-migration.
export const isMissingTable = (err: { code?: string } | null) =>
  err?.code === "42P01" || err?.code === "PGRST205" || err?.code === "PGRST204";

const HISTORY_SELECT =
  "name, muscle_group, workout_date, cardio_type, created_at, sets(reps, weight_kg, distance_km, distance_m, time_seconds)";

/**
 * The whole exercise history in one paged read, shared per request: Home needs
 * it for both the badges and the PR widget, and React's cache() makes the
 * second caller reuse the first's result instead of querying again.
 */
export const loadExerciseHistory = cache(async (): Promise<(PrSourceRow & { cardio_type: string | null })[]> => {
  const supabase = createClient();
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("exercises")
      .select(HISTORY_SELECT)
      .order("workout_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );
  if (error) throw error;
  return data as unknown as (PrSourceRow & { cardio_type: string | null })[];
});
