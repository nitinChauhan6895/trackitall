import { describe, expect, it } from "vitest";
import { computePrs, formatPrValue, formatDurationShort, type PrSourceRow } from "@/lib/prs";

type Set = PrSourceRow["sets"][number];
const set = (p: Partial<Set>): Set => ({
  reps: null,
  weight_kg: null,
  distance_km: null,
  distance_m: null,
  time_seconds: null,
  ...p,
});
const row = (name: string, date: string, sets: Partial<Set>[], muscle_group = "chest"): PrSourceRow => ({
  name,
  muscle_group,
  workout_date: date,
  sets: sets.map(set),
});

describe("computePrs", () => {
  it("treats the first log as a baseline, not a PR event", () => {
    const { records, events } = computePrs([row("Bench Press", "2026-01-01", [{ reps: 5, weight_kg: 60 }])]);
    expect(events).toHaveLength(0);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ metric: "weight", value: 60, reps: 5, delta: null, improvements: 0 });
  });

  it("records an event when a later workout beats the best, with the increment", () => {
    const { records, events } = computePrs([
      row("Bench Press", "2026-01-01", [{ reps: 5, weight_kg: 60 }]),
      row("Bench Press", "2026-01-08", [{ reps: 3, weight_kg: 62.5 }]),
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ date: "2026-01-08", value: 62.5, previous: 60, delta: 2.5, reps: 3 });
    expect(records[0]).toMatchObject({ value: 62.5, delta: 2.5, improvements: 1 });
  });

  it("accepts any decimal weight (e.g. 3.75 kg)", () => {
    const { events } = computePrs([
      row("Curl", "2026-01-01", [{ reps: 10, weight_kg: 3.5 }]),
      row("Curl", "2026-01-02", [{ reps: 10, weight_kg: 3.75 }]),
    ]);
    expect(events[0].delta).toBeCloseTo(0.25);
  });

  it("does not count matching or lower weights as a PR", () => {
    const { events } = computePrs([
      row("Squat", "2026-01-01", [{ reps: 5, weight_kg: 100 }]),
      row("Squat", "2026-01-05", [{ reps: 8, weight_kg: 100 }]),
      row("Squat", "2026-01-09", [{ reps: 5, weight_kg: 90 }]),
    ]);
    expect(events).toHaveLength(0);
  });

  it("matches exercise names case- and whitespace-insensitively", () => {
    const { records, events } = computePrs([
      row("bench  press", "2026-01-01", [{ reps: 5, weight_kg: 60 }]),
      row("Bench Press ", "2026-01-08", [{ reps: 5, weight_kg: 65 }]),
    ]);
    expect(records).toHaveLength(1);
    expect(events).toHaveLength(1);
    expect(records[0].name).toBe("Bench Press");
  });

  it("ignores HIIT and bodyweight-only sets", () => {
    const { records } = computePrs([
      row("Burpees", "2026-01-01", [{ reps: 20, time_seconds: 60 }], "hiit"),
      row("Push-ups", "2026-01-01", [{ reps: 20 }]),
    ]);
    expect(records).toHaveLength(0);
  });

  it("tracks cardio distance (km or m) and duration separately", () => {
    const { records, events } = computePrs([
      row("Run", "2026-01-01", [{ distance_km: 5, time_seconds: 1800 }], "cardio"),
      row("Run", "2026-01-03", [{ distance_m: 6000, time_seconds: 1700 }], "cardio"),
    ]);
    const dist = records.find((r) => r.metric === "distance")!;
    const dur = records.find((r) => r.metric === "duration")!;
    expect(dist).toMatchObject({ value: 6, improvements: 1 });
    expect(dur).toMatchObject({ value: 1800, improvements: 0 });
    expect(events.map((e) => e.metric)).toEqual(["distance"]);
  });
});

describe("PR formatting", () => {
  it("formats values", () => {
    expect(formatPrValue("weight", 62.5)).toBe("62.5 kg");
    expect(formatPrValue("weight", 3.75)).toBe("3.75 kg");
    expect(formatPrValue("distance", 5.2)).toBe("5.2 km");
    expect(formatPrValue("duration", 1930)).toBe("32:10");
    expect(formatDurationShort(3725)).toBe("1:02:05");
  });
});
