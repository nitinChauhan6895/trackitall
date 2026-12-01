// Unit tests for habit dates, progress and streaks (lib/habits.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDaysKey, mondayIndex, weekStart, weekDays, isDueOn, isComplete, habitStreak } from "../lib/habits.ts";

const habit = (over = {}) => ({
  id: "h1", name: "Water", description: null, icon: null, color: null,
  cadence: "daily", kind: "count", category: null, target_per_period: 2,
  unit: null, reminder_time: null, reminder_dow: null, archived: false, position: 0,
  ...over,
});
const log = (log_date, count) => ({ habit_id: "h1", log_date, count, note: null });

test("date helpers cross month and year boundaries", () => {
  assert.equal(addDaysKey("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysKey("2026-03-01", -1), "2026-02-28");
  assert.equal(mondayIndex("2026-11-30"), 0); // Monday
  assert.equal(mondayIndex("2026-11-29"), 6); // Sunday
  assert.equal(weekStart("2026-12-03"), "2026-11-30");
  assert.deepEqual(weekDays("2026-12-01")[6], "2026-12-06");
});

test("weekly habits with a set day are only due that day", () => {
  const h = habit({ cadence: "weekly", reminder_dow: 2 }); // Wednesday
  assert.equal(isDueOn(h, "2026-12-02"), true);
  assert.equal(isDueOn(h, "2026-12-01"), false);
  assert.equal(isDueOn(habit({ cadence: "weekly" }), "2026-12-01"), true);
});

test("daily completion needs the target count", () => {
  const h = habit();
  assert.equal(isComplete(h, [log("2026-12-01", 1)], "2026-12-01"), false);
  assert.equal(isComplete(h, [log("2026-12-01", 2)], "2026-12-01"), true);
});

test("an unfinished today doesn't break the streak", () => {
  const h = habit();
  const logs = [log("2026-11-28", 2), log("2026-11-29", 2), log("2026-11-30", 2), log("2026-12-01", 1)];
  assert.equal(habitStreak(h, logs, "2026-12-01"), 3);
  const doneToday = [...logs.slice(0, 3), log("2026-12-01", 2)];
  assert.equal(habitStreak(h, doneToday, "2026-12-01"), 4);
  assert.equal(habitStreak(h, [log("2026-11-28", 2)], "2026-12-01"), 0);
});

test("weekly streak counts weeks that reached the target", () => {
  const h = habit({ cadence: "weekly", target_per_period: 2 });
  const logs = [
    log("2026-11-17", 1), log("2026-11-19", 1), // week of 16 Nov: 2 days
    log("2026-11-24", 1), log("2026-11-26", 1), // week of 23 Nov: 2 days
    log("2026-12-01", 1), // this week: 1 day so far
  ];
  assert.equal(habitStreak(h, logs, "2026-12-01"), 2);
});
