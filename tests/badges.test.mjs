// Unit tests for streaks and badge helpers (lib/badges.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  longestStreak,
  currentStreak,
  maxWorkoutsInWindow,
  longestGapDays,
  hasPerfectWeek,
  evaluateBadges,
  sortedByEarned,
} from "../lib/badges.ts";

test("longestStreak counts consecutive days, ignoring order and duplicates", () => {
  assert.equal(longestStreak([]), 0);
  assert.equal(longestStreak(["2026-11-03", "2026-11-01", "2026-11-02", "2026-11-05"]), 3);
  // across a month boundary
  assert.equal(longestStreak(["2026-10-30", "2026-10-31", "2026-11-01"]), 3);
});

test("currentStreak allows today to be not yet trained", () => {
  const days = ["2026-11-28", "2026-11-29", "2026-11-30"];
  assert.equal(currentStreak(days, "2026-12-01"), 3);
  assert.equal(currentStreak([...days, "2026-12-01"], "2026-12-01"), 4);
  assert.equal(currentStreak(days, "2026-12-02"), 0);
});

test("maxWorkoutsInWindow uses a rolling 7-day window", () => {
  const days = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-07", "2026-11-08", "2026-11-09"];
  assert.equal(maxWorkoutsInWindow(days), 4); // e.g. 1st..7th
  assert.equal(maxWorkoutsInWindow(days, 3), 3);
});

test("longestGapDays", () => {
  assert.equal(longestGapDays(["2026-11-01"]), 0);
  assert.equal(longestGapDays(["2026-11-01", "2026-11-20", "2026-11-21"]), 19);
});

test("hasPerfectWeek needs a full Monday-Sunday week", () => {
  const monToSun = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
  assert.equal(hasPerfectWeek(monToSun), true);
  // 7 consecutive days spanning two calendar weeks (Wed..Tue)
  const wedToTue = ["2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01"];
  assert.equal(hasPerfectWeek(wedToTue), false);
});

test("evaluateBadges marks earned badges and keeps earned dates", () => {
  const stats = {
    totalWorkouts: 1, currentStreak: 1, longestStreak: 3, maxWorkoutsInWeek: 1,
    hasPerfectWeek: false, longestGapDays: 0, maxRunKm: 0, totalCardioKm: 0,
    cardioSessions: 0, strengthSessions: 1, maxDeadliftKg: 0, maxGroupsInDay: 1,
    pbBeaten: false, prCount: 0,
  };
  const badges = evaluateBadges(stats, { firstRep: "2026-11-01" });
  const byId = Object.fromEntries(badges.map((b) => [b.id, b]));
  assert.equal(byId.firstRep.earned, true);
  assert.equal(byId.firstRep.earnedDate, "2026-11-01");
  assert.equal(byId.streak3.earned, true);
  assert.equal(byId.streak5.earned, false);
  assert.equal(byId.personalBest.earned, false);
  const sorted = sortedByEarned(badges);
  assert.ok(sorted.findIndex((b) => !b.earned) > sorted.findLastIndex((b) => b.earned));
});
