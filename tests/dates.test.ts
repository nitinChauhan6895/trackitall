import { test } from "node:test";
import assert from "node:assert/strict";
import { formatShortDate, formatDayMonth, formatMonthYear } from "../lib/dateFormat.ts";
import { addDaysKey, mondayIndex, weekStart, weekDays } from "../lib/habits.ts";

test("locale-independent date formatting", () => {
  assert.equal(formatShortDate("2026-08-13"), "13 Aug 2026");
  assert.equal(formatDayMonth("2026-08-13"), "13 Aug");
  assert.equal(formatMonthYear(2026, 12), "December 2026");
  assert.equal(formatShortDate("bad"), "bad");
});

test("day-key arithmetic crosses month and year boundaries", () => {
  assert.equal(addDaysKey("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysKey("2026-03-01", -1), "2026-02-28");
  assert.equal(addDaysKey("2028-03-01", -1), "2028-02-29");
});

test("weeks start on Monday", () => {
  assert.equal(mondayIndex("2026-12-07"), 0); // Monday
  assert.equal(mondayIndex("2026-12-06"), 6); // Sunday
  assert.equal(weekStart("2026-12-05"), "2026-11-30");
  assert.deepEqual(weekDays("2026-12-05"), [
    "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
  ]);
});
