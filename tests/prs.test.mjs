// Unit tests for automatic PRs (lib/prs.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePrs, formatDurationShort } from "../lib/prs.ts";

const set = (o = {}) => ({ reps: null, weight_kg: null, distance_km: null, distance_m: null, time_seconds: null, ...o });
const lift = (date, ...weights) => ({
  name: "Bench Press",
  muscle_group: "chest",
  workout_date: date,
  sets: weights.map((w) => set({ reps: 5, weight_kg: w })),
});

test("first log is a baseline, not a PR event", () => {
  const { records, events } = computePrs([lift("2026-01-01", 60, 70)]);
  assert.equal(events.length, 0);
  assert.equal(records.length, 1);
  assert.equal(records[0].value, 70);
  assert.equal(records[0].delta, null);
});

test("beating the best creates an event with the increment", () => {
  const { records, events } = computePrs([
    lift("2026-01-01", 70),
    lift("2026-01-08", 72.5),
    lift("2026-01-15", 71),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].date, "2026-01-08");
  assert.equal(events[0].previous, 70);
  assert.equal(events[0].delta, 2.5);
  assert.equal(records[0].value, 72.5);
  assert.equal(records[0].improvements, 1);
});

test("non-0.5 weights like 3.75 kg count correctly", () => {
  const { events } = computePrs([lift("2026-01-01", 2.25), lift("2026-01-02", 3.75)]);
  assert.equal(events.length, 1);
  assert.equal(events[0].value, 3.75);
});

test("names are matched case- and space-insensitively", () => {
  const rows = [lift("2026-01-01", 50), { ...lift("2026-01-02", 55), name: "  bench   press " }];
  assert.equal(computePrs(rows).events.length, 1);
});

test("HIIT is ignored; cardio tracks distance and duration", () => {
  const { records } = computePrs([
    { name: "Burpees", muscle_group: "hiit", workout_date: "2026-01-01", sets: [set({ weight_kg: 10 })] },
    { name: "Run", muscle_group: "cardio", workout_date: "2026-01-01", sets: [set({ distance_m: 5000, time_seconds: 1500 })] },
  ]);
  const metrics = records.map((r) => r.metric).sort();
  assert.deepEqual(metrics, ["distance", "duration"]);
  assert.equal(records.find((r) => r.metric === "distance").value, 5);
});

test("formatDurationShort", () => {
  assert.equal(typeof formatDurationShort(95), "string");
});
