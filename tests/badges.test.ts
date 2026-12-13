import { test } from "node:test";
import assert from "node:assert/strict";
import {
  currentStreak,
  longestStreak,
  maxWorkoutsInWindow,
  longestGapDays,
  hasPerfectWeek,
} from "../lib/badges.ts";

test("longestStreak counts consecutive days and ignores duplicates", () => {
  assert.equal(longestStreak([]), 0);
  assert.equal(longestStreak(["2026-11-01", "2026-11-02", "2026-11-02", "2026-11-03", "2026-11-05"]), 3);
  // across a month boundary
  assert.equal(longestStreak(["2026-11-30", "2026-12-01"]), 2);
});

test("currentStreak allows today to be not yet trained", () => {
  const days = ["2026-12-02", "2026-12-03", "2026-12-04"];
  assert.equal(currentStreak(days, "2026-12-04"), 3);
  assert.equal(currentStreak(days, "2026-12-05"), 3);
  assert.equal(currentStreak(days, "2026-12-06"), 0);
});

test("maxWorkoutsInWindow and longestGapDays", () => {
  const days = ["2026-11-01", "2026-11-03", "2026-11-07", "2026-11-08", "2026-11-25"];
  assert.equal(maxWorkoutsInWindow(days), 3);
  assert.equal(longestGapDays(days), 17);
});

test("hasPerfectWeek needs every day of one Mon–Sun week", () => {
  const week = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
  assert.equal(hasPerfectWeek(week), true);
  // Tue–Mon spans two calendar weeks
  assert.equal(hasPerfectWeek(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]), false);
});
