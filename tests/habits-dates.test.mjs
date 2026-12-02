// Unit tests for date-key helpers (lib/habits.ts). Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDaysKey, mondayIndex, weekStart, weekDays } from "../lib/habits.ts";

test("addDaysKey crosses month and year boundaries", () => {
  assert.equal(addDaysKey("2026-01-31", 1), "2026-02-01");
  assert.equal(addDaysKey("2026-01-01", -1), "2025-12-31");
  assert.equal(addDaysKey("2028-02-28", 1), "2028-02-29");
});

test("week helpers are Monday-first", () => {
  assert.equal(mondayIndex("2026-01-05"), 0); // Monday
  assert.equal(mondayIndex("2026-01-11"), 6); // Sunday
  assert.equal(weekStart("2026-01-11"), "2026-01-05");
  const days = weekDays("2026-01-07");
  assert.equal(days.length, 7);
  assert.equal(days[0], "2026-01-05");
  assert.equal(days[6], "2026-01-11");
});
