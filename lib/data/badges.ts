import {
  currentStreak,
  hasPerfectWeek,
  longestGapDays,
  longestStreak,
  maxWorkoutsInWindow,
  type BadgeStats,
} from "@/lib/badges";
import { toDateKey } from "@/lib/date";
import { computePrs, type PrSourceRow } from "@/lib/prs";
import { DAY_MS, keyToMs, loadExerciseHistory } from "./shared";

type DayAgg = {
  date: string;
  groups: Set<string>;
  cardio: boolean;
  strength: boolean;
  maxRunKm: number;
  cardioKm: number;
  maxDeadlift: number;
};


// Replays days in chronological order to find the date each badge was first earned.
function computeEarnedDates(
  dayList: DayAgg[],
  prEvents: { date: string }[],
): Record<string, string | null> {
  const earned: Record<string, string> = {};
  const set = (id: string, date: string) => {
    if (!earned[id]) earned[id] = date;
  };

  let workouts = 0;
  let strengthSessions = 0;
  let cardioSessions = 0;
  let cumCardioKm = 0;
  let maxRun = 0;
  let maxDl = 0;
  let run = 0;
  let prevMs: number | null = null;
  const dayMsSeen: number[] = [];
  const weeks = new Map<number, Set<number>>();

  for (const d of dayList) {
    const ms = keyToMs(d.date);
    workouts++;
    if (workouts === 1) set("firstRep", d.date);
    if (workouts === 50) set("halfCentury", d.date);
    if (workouts === 100) set("century", d.date);

    // Variety Master: 5 distinct muscle groups trained on a single day.
    if (d.groups.size >= 5) set("variety", d.date);

    if (d.strength && ++strengthSessions >= 10) set("ironRookie", d.date);
    if (d.cardio && ++cardioSessions >= 15) set("cardioKing", d.date);

    cumCardioKm += d.cardioKm;
    if (cumCardioKm >= 100) set("cardioCrusher", d.date);

    maxRun = Math.max(maxRun, d.maxRunKm);
    if (maxRun >= 3) set("run3k", d.date);
    if (maxRun >= 5) set("run5k", d.date);

    maxDl = Math.max(maxDl, d.maxDeadlift);
    if (maxDl >= 100) set("deadlift100", d.date);

    if (prevMs != null && (ms - prevMs) / DAY_MS >= 15) set("comeback", d.date);
    run = prevMs != null && ms - prevMs === DAY_MS ? run + 1 : 1;
    if (run >= 3) set("streak3", d.date);
    if (run >= 5) set("streak5", d.date);
    if (run >= 30) set("unstoppable", d.date);

    dayMsSeen.push(ms);
    if (dayMsSeen.filter((x) => x >= ms - 6 * DAY_MS && x <= ms).length >= 7)
      set("weekWarrior", d.date);

    const dow = new Date(ms).getUTCDay();
    const monday = ms - ((dow + 6) % 7) * DAY_MS;
    if (!weeks.has(monday)) weeks.set(monday, new Set());
    weeks.get(monday)!.add(ms);
    if (weeks.get(monday)!.size >= 7) set("perfectWeek", d.date);

    prevMs = ms;
  }

  // Personal Best: the first day a previous best was beaten.
  let pbDate: string | null = null;
  for (const e of prEvents) {
    if (!pbDate || e.date < pbDate) pbDate = e.date;
  }
  if (pbDate) earned["personalBest"] = pbDate;

  return earned;
}

export async function getBadgeData(): Promise<{
  stats: BadgeStats;
  earnedDates: Record<string, string | null>;
}> {
  // The same rows also drive the automatic PRs (Personal Best badge), and on
  // Home the PR widget reads them too: one shared, paged load.
  let exs: any[] = [];
  try {
    exs = await loadExerciseHistory();
  } catch {
    // Badges degrade to empty rather than taking the page down.
  }
  const days = exs.map((e) => e.workout_date as string);

  // Per-day aggregation (drives both totals and the chronological replay).
  const dayMap = new Map<string, DayAgg>();
  let maxRunKm = 0;
  let totalCardioKm = 0;
  let maxDeadliftKg = 0;

  for (const e of exs) {
    const date = e.workout_date as string;
    const g = e.muscle_group as string;
    const cardioish = g === "cardio" || g === "hiit";
    const isRun = /run/i.test(e.name ?? "") || e.cardio_type === "running";
    const isDeadlift = /deadlift/i.test(e.name ?? "");

    let agg = dayMap.get(date);
    if (!agg) {
      agg = { date, groups: new Set(), cardio: false, strength: false, maxRunKm: 0, cardioKm: 0, maxDeadlift: 0 };
      dayMap.set(date, agg);
    }
    agg.groups.add(g);
    if (cardioish) agg.cardio = true;
    else agg.strength = true;

    for (const s of e.sets ?? []) {
      if (isRun && s.distance_km != null) {
        maxRunKm = Math.max(maxRunKm, s.distance_km);
        agg.maxRunKm = Math.max(agg.maxRunKm, s.distance_km);
      }
      if (cardioish) {
        const km = (s.distance_km ?? 0) + (s.distance_m ?? 0) / 1000;
        totalCardioKm += km;
        agg.cardioKm += km;
      }
      if (isDeadlift && s.weight_kg != null) {
        maxDeadliftKg = Math.max(maxDeadliftKg, s.weight_kg);
        agg.maxDeadlift = Math.max(agg.maxDeadlift, s.weight_kg);
      }
    }
  }

  const cardioDays = new Set<string>();
  const strengthDays = new Set<string>();
  let maxGroupsInDay = 0;
  for (const a of dayMap.values()) {
    if (a.cardio) cardioDays.add(a.date);
    if (a.strength) strengthDays.add(a.date);
    maxGroupsInDay = Math.max(maxGroupsInDay, a.groups.size);
  }

  // PRs are automatic now: a record per exercise, "beaten" when a later
  // workout tops the previous best.
  const { records: prRecords, events: prEvents } = computePrs(exs as PrSourceRow[]);
  const pbBeaten = prEvents.length > 0;

  const stats: BadgeStats = {
    totalWorkouts: new Set(days).size,
    currentStreak: currentStreak(days, toDateKey(new Date())),
    longestStreak: longestStreak(days),
    maxWorkoutsInWeek: maxWorkoutsInWindow(days, 7),
    hasPerfectWeek: hasPerfectWeek(days),
    longestGapDays: longestGapDays(days),
    maxRunKm,
    totalCardioKm,
    cardioSessions: cardioDays.size,
    strengthSessions: strengthDays.size,
    maxDeadliftKg,
    maxGroupsInDay,
    pbBeaten,
    prCount: prRecords.length,
  };

  const dayList = Array.from(dayMap.values()).sort((a, b) =>
    a.date < b.date ? -1 : 1,
  );
  return { stats, earnedDates: computeEarnedDates(dayList, prEvents) };
}
