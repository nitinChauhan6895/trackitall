import { test } from "node:test";
import assert from "node:assert/strict";
import { computePrs, formatPrValue, formatDurationShort, recentPrNames, type PrSourceRow } from "../lib/prs.ts";

const set = (weight_kg: number | null, reps: number | null = 5) => ({
  reps,
  weight_kg,
  distance_km: null,
  distance_m: null,
  time_seconds: null,
});
const row = (name: string, date: string, sets: PrSourceRow["sets"], muscle_group = "chest"): PrSourceRow => ({
  name,
  muscle_group,
  workout_date: date,
  sets,
});

test("first log is a baseline, not a PR event", () => {
  const { records, events } = computePrs([row("Bench Press", "2026-11-01", [set(60)])]);
  assert.equal(events.length, 0);
  assert.equal(records.length, 1);
  assert.equal(records[0].value, 60);
  assert.equal(records[0].delta, null);
});

test("beating the best creates an event with the increment", () => {
  const { records, events } = computePrs([
    row("Bench Press", "2026-11-01", [set(60)]),
    row("bench  press ", "2026-11-08", [set(57.5), set(62.5, 3)]),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].value, 62.5);
  assert.equal(events[0].previous, 60);
  assert.equal(events[0].delta, 2.5);
  assert.equal(events[0].reps, 3);
  assert.equal(records[0].improvements, 1);
});

test("decimal weights such as 3.75 kg count", () => {
  const { events } = computePrs([
    row("Lateral Raise", "2026-11-01", [set(2.25)]),
    row("Lateral Raise", "2026-11-03", [set(3.75)]),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0].delta, 1.5);
});

test("equal weight is not a PR; HIIT rows are ignored", () => {
  const { events, records } = computePrs([
    row("Squat", "2026-11-01", [set(100)]),
    row("Squat", "2026-11-02", [set(100, 8)]),
    row("Burpees", "2026-11-02", [set(20)], "hiit"),
  ]);
  assert.equal(events.length, 0);
  assert.equal(records.length, 1);
});

test("cardio tracks distance and duration", () => {
  const cardio = (km: number, secs: number) => ({ reps: null, weight_kg: null, distance_km: km, distance_m: null, time_seconds: secs });
  const { events } = computePrs([
    row("Run", "2026-11-01", [cardio(5, 1800)], "cardio"),
    row("Run", "2026-11-05", [cardio(6, 1700)], "cardio"),
  ]);
  assert.deepEqual(events.map((e) => e.metric), ["distance"]);
});

test("recentPrNames keeps events within the window only", () => {
  const names = recentPrNames(
    [
      { name: "Bench Press ", date: "2026-12-01" },
      { name: "Squat", date: "2026-10-01" },
      { name: "Future", date: "2026-12-10" },
    ],
    "2026-12-05",
  );
  assert.deepEqual([...names], ["bench press"]);
});

test("formatting helpers", () => {
  assert.equal(formatPrValue("weight", 3.75), "3.75 kg");
  assert.equal(formatPrValue("distance", 5.2), "5.2 km");
  assert.equal(formatDurationShort(3725), "1:02:05");
  assert.equal(formatDurationShort(90), "1:30");
});
