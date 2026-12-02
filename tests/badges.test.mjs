// Unit tests for streak helpers (lib/badges.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { longestStreak, currentStreak, maxWorkoutsInWindow, longestGapDays, hasPerfectWeek } from "../lib/badges.ts";

test("longestStreak", () => {
  assert.equal(longestStreak([]), 0);
  assert.equal(longestStreak(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-05"]), 3);
  assert.equal(longestStreak(["2026-02-28", "2026-03-01"]), 2); // across month end
});

test("currentStreak allows a not-yet-trained today", () => {
  const keys = ["2026-01-08", "2026-01-09", "2026-01-10"];
  assert.equal(currentStreak(keys, "2026-01-10"), 3);
  assert.equal(currentStreak(keys, "2026-01-11"), 3);
  assert.equal(currentStreak(keys, "2026-01-12"), 0);
});

test("maxWorkoutsInWindow and longestGapDays", () => {
  const keys = ["2026-01-01", "2026-01-03", "2026-01-07", "2026-01-20"];
  assert.equal(maxWorkoutsInWindow(keys, 7), 3);
  assert.equal(longestGapDays(keys), 13);
});

test("hasPerfectWeek needs Monday–Sunday", () => {
  const week = ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10", "2026-01-11"];
  assert.equal(hasPerfectWeek(week), true);
  assert.equal(hasPerfectWeek(week.slice(1).concat("2026-01-12")), false);
});
