import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/pageAll";
import { type Goal, type GoalExercise } from "@/lib/goals";
import { isMissingColumn, isMissingTable } from "./shared";

/** Goals plus the exercise rows their progress is derived from.
 *
 *  One query for each: progress is never stored, so the goal window and the
 *  workouts behind it can't drift apart. */
export async function getGoalsData(): Promise<{
  goals: Goal[];
  exercises: GoalExercise[];
}> {
  const supabase = createClient();
  const [gRes, eRes] = await Promise.all([
    supabase
      .from("goals")
      .select("id, metric, target, start_date, end_date, name, notes, archived, muscle_group, cardio_type")
      .order("end_date", { ascending: false }),
    // Bounded window: goals older than this are history, and their progress
    // bars would be pulling a year of sets into the browser otherwise.
    fetchAllRows((from, to) =>
      supabase
        .from("exercises")
        .select(GOAL_EXERCISE_SELECT(true))
        .order("workout_date", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  if (gRes.error) {
    if (isMissingTable(gRes.error)) return { goals: [], exercises: [] };
    throw gRes.error;
  }
  let exercises = eRes.data;
  if (eRes.error && isMissingColumn(eRes.error as { code?: string })) {
    const retry = await fetchAllRows((from, to) =>
      supabase
        .from("exercises")
        .select(GOAL_EXERCISE_SELECT(false))
        .order("workout_date", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    );
    exercises = retry.data;
  } else if (eRes.error) {
    throw eRes.error;
  }
  return {
    goals: (gRes.data ?? []) as Goal[],
    exercises: (exercises ?? []) as unknown as GoalExercise[],
  };
}

const GOAL_EXERCISE_SELECT = (withHard: boolean) =>
  `workout_date, muscle_group, cardio_type, sets(reps, weight_kg, time_seconds, distance_km, distance_m${
    withHard ? ", is_hard" : ""
  })`;
