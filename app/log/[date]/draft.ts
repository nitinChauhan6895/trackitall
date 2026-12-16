import {
  CARDIO_FIELDS,
  CARDIO_FIELD_META,
  CARDIO_TYPE_LABELS,
  MUSCLE_GROUPS,
  defaultCardioType,
  formatSeconds,
  parseDuration,
  type CardioField,
  type CardioType,
  type Circuit,
  type Exercise,
  type MuscleGroup,
} from "@/lib/types";
import type { SetInput } from "@/app/actions";
import { libraryFor, type LibraryItem } from "@/lib/presets";
import { HIIT_EXERCISES, resolveHiitMetrics } from "@/lib/hiit";
import { formatWeekdayDayMonth } from "@/lib/dateFormat";

// Cardio "Exercise" dropdown options (JSON cardio names → field type).
export const CARDIO_LIBRARY = libraryFor("cardio");

// Flat index over every group's presets for the add-sheet's global search.
// HIIT is excluded — it's a circuit builder, not a pickable exercise list.
export const SEARCH_INDEX: { group: MuscleGroup; item: LibraryItem }[] =
  MUSCLE_GROUPS.filter((g) => g !== "hiit").flatMap((g) =>
    libraryFor(g).map((item) => ({ group: g, item })),
  );

export type Mode = "cardio" | "hiit" | "strength";
export function modeFor(g: MuscleGroup): Mode {
  if (g === "cardio") return "cardio";
  if (g === "hiit") return "hiit";
  return "strength";
}

/** DraftSet keys that hold a free-text value (excludes id and the hard flag). */
export type DraftValueKey = Exclude<keyof DraftSet, "id" | "isHard" | "timeUnit">;

export type FieldDesc = {
  draftKey: DraftValueKey;
  label: string;
  unit: string;
  kind: "number" | "time";
};

export type DraftSet = {
  id: string;
  reps: string;
  weight: string;
  distance_km: string;
  distance_m: string;
  time: string;
  calories: string;
  incline: string;
  resistance: string;
  sets_count: string;
  height: string;
  floors: string;
  isHard: boolean;
  /** Unit for the `time` field. Cardio defaults to minutes; HIIT to seconds. */
  timeUnit: "seconds" | "minutes";
};

// Sync lifecycle: draft (local only / edited) → syncing → saved | error.
// "queued" = saved locally, waiting for the connection to sync (offline).
export type SyncStatus = "draft" | "syncing" | "saved" | "error" | "queued";

export type DraftExercise = {
  id: string;
  savedId?: string;
  group: MuscleGroup;
  name: string;
  cardioType: CardioType;
  sets: DraftSet[];
  collapsed: boolean;
  status: SyncStatus;
};

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

export const emptySet = (): DraftSet => ({
  id: uid(),
  reps: "",
  weight: "",
  distance_km: "",
  distance_m: "",
  time: "",
  calories: "",
  incline: "",
  resistance: "",
  sets_count: "",
  height: "",
  floors: "",
  isHard: false,
  timeUnit: "minutes",
});

// A fresh card for `group`. Strength starts with one empty set row;
// cardio & HIIT carry a single inline entry.
export function newExercise(group: MuscleGroup, init?: Partial<DraftExercise>): DraftExercise {
  const mode = modeFor(group);
  const cardioType = init?.cardioType ?? defaultCardioType();
  const defaultName =
    mode === "cardio"
      ? CARDIO_TYPE_LABELS[cardioType]
      : mode === "hiit"
        ? HIIT_EXERCISES[0].name
        : "";
  return {
    id: uid(),
    group,
    name: defaultName,
    cardioType,
    sets: [emptySet()],
    collapsed: false,
    status: "draft",
    ...init,
  };
}

// Locale-independent: toLocaleDateString gave "Mon, Jul 20" on the server and
// "Mon 20 Jul" on the device, mismatching on hydration (see lib/dateFormat.ts).
export const shortDate = formatWeekdayDayMonth;

export function num(s: string): number | null {
  if (s.trim() === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function cardioDesc(f: CardioField): FieldDesc {
  const meta = CARDIO_FIELD_META[f];
  return {
    draftKey: f as DraftValueKey,
    label: meta.label,
    unit: meta.unit,
    kind: f === "time" ? "time" : "number",
  };
}

// Inline-entry field list for cardio/HIIT (strength uses set rows instead).
export function fieldDescriptors(mode: Mode, ex: DraftExercise): FieldDesc[] {
  if (mode === "cardio") return CARDIO_FIELDS[ex.cardioType].map(cardioDesc);
  if (mode === "hiit")
    return resolveHiitMetrics(ex.name).map((m) => ({
      draftKey: m.draftKey,
      label: m.label,
      unit: m.unit,
      kind: m.kind,
    }));
  return [];
}

export function setFromDraftKey(
  out: SetInput,
  key: DraftValueKey,
  raw: string,
  // Cardio durations are entered in minutes; HIIT interval times in seconds.
  timeBareUnit: "seconds" | "minutes",
) {
  switch (key) {
    case "reps": out.reps = num(raw); break;
    case "weight": out.weight_kg = num(raw); break;
    case "distance_km": out.distance_km = num(raw); break;
    case "distance_m": out.distance_m = num(raw); break;
    case "time": out.time_seconds = parseDuration(raw, timeBareUnit); break;
    case "calories": out.calories = num(raw); break;
    case "incline": out.incline = num(raw); break;
    case "resistance": out.resistance = num(raw); break;
    case "sets_count": out.sets_count = num(raw); break;
    case "height": out.height = num(raw); break;
    case "floors": out.floors = num(raw); break;
  }
}

export function toSetInput(mode: Mode, ex: DraftExercise, s: DraftSet): SetInput {
  if (mode === "strength") {
    return { reps: num(s.reps), weight_kg: num(s.weight), is_hard: s.isHard };
  }
  const out: SetInput = {};
  // Cardio: the user picks min/sec (default minutes). HIIT intervals are seconds.
  const timeBareUnit = mode === "cardio" ? s.timeUnit : "seconds";
  for (const d of fieldDescriptors(mode, ex)) {
    setFromDraftKey(out, d.draftKey, s[d.draftKey], timeBareUnit);
  }
  return out;
}

export function entryHasAny(mode: Mode, ex: DraftExercise, s: DraftSet): boolean {
  if (mode === "strength") return s.reps !== "" || s.weight !== "";
  return fieldDescriptors(mode, ex).some((d) => s[d.draftKey] !== "");
}

export function exerciseHasContent(ex: DraftExercise): boolean {
  const mode = modeFor(ex.group);
  if (ex.name.trim() !== "") return true;
  return ex.sets.some((s) => entryHasAny(mode, ex, s));
}

export function cardTitle(ex: DraftExercise): string {
  if (modeFor(ex.group) === "cardio")
    return ex.name.trim() || CARDIO_TYPE_LABELS[ex.cardioType];
  return ex.name.trim() || "New exercise";
}

// Compact one-line summary under the exercise title (e.g. "25 km · 100 kcal").
export function summarizeExercise(ex: DraftExercise): string {
  const mode = modeFor(ex.group);
  if (mode === "strength") {
    const n = ex.sets.filter((s) => entryHasAny("strength", ex, s)).length;
    return n === 0 ? "No sets yet" : `${n} set${n === 1 ? "" : "s"}`;
  }
  const s = ex.sets[0];
  if (!s) return "Tap to add details";
  const parts: string[] = [];
  for (const d of fieldDescriptors(mode, ex)) {
    const v = s[d.draftKey];
    if (v === "") continue;
    if (d.kind === "time") {
      const secs = parseDuration(v, mode === "cardio" ? s.timeUnit : "seconds");
      parts.push(secs == null ? v : formatSeconds(secs));
    } else {
      parts.push(d.unit ? `${v} ${d.unit}` : `${d.label} ${v}`);
    }
  }
  return parts.length ? parts.join(" · ") : "Tap to add details";
}

// Build a draft set from a circuit exercise's stored target metrics.
export function draftFromMetrics(metrics: Record<string, string | number>): DraftSet {
  const base = emptySet();
  for (const [k, v] of Object.entries(metrics)) {
    // Circuit metrics only ever carry the text fields; isHard is a per-set
    // judgement and must not come from a saved template.
    if (k === "isHard" || !(k in base)) continue;
    (base as unknown as Record<string, string>)[k] = String(v);
  }
  return base;
}

// "6 exercises · 16 sets · 5 muscles"
export function sessionSummary(exercises: Exercise[]): string {
  const sets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const muscles = new Set(exercises.map((e) => e.muscle_group)).size;
  const p = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return `${p(exercises.length, "exercise")} · ${p(sets, "set")} · ${p(muscles, "muscle")}`;
}

// A saved exercise as an unsaved draft card, for Repeat. Every stored metric
// carries over; times come back in seconds so nothing is reinterpreted.
export function draftFromSaved(e: Exercise): DraftExercise {
  const str = (v: number | null | undefined) => (v == null ? "" : String(v));
  const sets = e.sets.map((s) => ({
    ...emptySet(),
    reps: str(s.reps),
    weight: str(s.weight_kg),
    distance_km: str(s.distance_km),
    distance_m: str(s.distance_m),
    time: str(s.time_seconds),
    timeUnit: "seconds" as const,
    calories: str(s.calories),
    incline: str(s.incline),
    resistance: str(s.resistance),
    sets_count: str(s.sets_count),
    height: str(s.height),
    floors: str(s.floors),
  }));
  return newExercise(e.muscle_group, {
    name: e.name,
    cardioType: e.cardio_type ?? defaultCardioType(),
    sets: sets.length ? sets : [emptySet()],
    collapsed: true,
  });
}

// "Today", "Yesterday", "3 days ago"; a week or more is "Not this week".
export function lastTrainedLabel(last: string | undefined, date: string): { text: string; stale: boolean } {
  if (!last) return { text: "Not trained yet", stale: true };
  const days = Math.round((Date.parse(date) - Date.parse(last)) / 86400000);
  if (days <= 0) return { text: "Today", stale: false };
  if (days === 1) return { text: "Yesterday", stale: false };
  if (days < 7) return { text: `${days} days ago`, stale: false };
  return { text: "Not this week", stale: true };
}
