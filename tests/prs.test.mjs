// Unit tests for automatic personal records (lib/prs.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePrs, formatPrValue, formatDurationShort } from "../lib/prs.ts";

const lift = (name, date, sets, created_at = null) => ({
  name,
  muscle_group: "chest",
  workout_date: date,
  created_at,
  sets: sets.map(([weight_kg, reps]) => ({ reps, weight_kg, distance_km: null, distance_m: null, time_seconds: null })),
});

const run = (name, date, { km = null, m = null, secs = null }) => ({
  name,
  muscle_group: "cardio",
  workout_date: date,
  sets: [{ reps: null, weight_kg: null, distance_km: km, distance_m: m, time_seconds: secs }],
});

test("first log is only a baseline, not a PR event", () => {
  const { records, events } = computePrs([lift("Bench Press", "2026-11-01", [[60, 5]])]);
  assert.equal(events.length, 0);
  assert.equal(records.length, 1);
  assert.equal(records[0].value, 60);
  assert.equal(records[0].delta, null);
  assert.equal(records[0].improvements, 0);
});

test("beating the best creates an event with the increment", () => {
  const { records, events } = computePrs([
    lift("Bench Press", "2026-11-01", [[60, 5]]),
    lift("Bench Press", "2026-11-08", [[62.5, 3], [55, 8]]),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].date, "2026-11-08");
  assert.equal(events[0].value, 62.5);
  assert.equal(events[0].previous, 60);
  assert.equal(events[0].delta, 2.5);
  assert.equal(events[0].reps, 3);
  assert.equal(records[0].improvements, 1);
});

test("decimal weights like 2.25 and 3.75 kg are handled exactly", () => {
  const { events } = computePrs([
    lift("Lateral Raise", "2026-11-01", [[2.25, 12]]),
    lift("Lateral Raise", "2026-11-05", [[3.75, 10]]),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].value, 3.75);
  assert.equal(events[0].delta, 1.5);
  assert.equal(formatPrValue("weight", 3.75), "3.75 kg");
});

test("equal or lower weights are not PRs", () => {
  const { events } = computePrs([
    lift("Squat", "2026-11-01", [[100, 5]]),
    lift("Squat", "2026-11-03", [[100, 8]]),
    lift("Squat", "2026-11-05", [[90, 10]]),
  ]);
  assert.equal(events.length, 0);
});

test("names are matched case- and whitespace-insensitively", () => {
  const { records, events } = computePrs([
    lift("Bench  press", "2026-11-01", [[60, 5]]),
    lift(" bench press ", "2026-11-02", [[65, 5]]),
  ]);
  assert.equal(records.length, 1);
  assert.equal(events.length, 1);
});

test("HIIT and bodyweight-only sets don't count", () => {
  const { records } = computePrs([
    { ...lift("Burpees", "2026-11-01", [[10, 10]]), muscle_group: "hiit" },
    lift("Push-up", "2026-11-01", [[null, 20]]),
  ]);
  assert.equal(records.length, 0);
});

test("cardio tracks distance (km or m) and duration separately", () => {
  const { records, events } = computePrs([
    run("Running", "2026-11-01", { km: 3, secs: 1200 }),
    run("Running", "2026-11-04", { m: 5000, secs: 1100 }),
  ]);
  const dist = records.find((r) => r.metric === "distance");
  const dur = records.find((r) => r.metric === "duration");
  assert.equal(dist.value, 5);
  assert.equal(dur.value, 1200);
  assert.deepEqual(events.map((e) => e.metric), ["distance"]);
});

test("events are sorted newest first", () => {
  const { events } = computePrs([
    lift("Row", "2026-10-01", [[40, 8]]),
    lift("Row", "2026-10-10", [[45, 8]]),
    lift("Row", "2026-10-20", [[50, 8]]),
  ]);
  assert.deepEqual(events.map((e) => e.date), ["2026-10-20", "2026-10-10"]);
});

test("formatDurationShort", () => {
  assert.equal(formatDurationShort(65), "1:05");
  assert.equal(formatDurationShort(3725), "1:02:05");
});
