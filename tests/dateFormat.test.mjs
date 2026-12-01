// Unit tests for locale-independent date formatting (lib/dateFormat.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatShortDate, formatDayMonth, formatMonthYear, formatWeekdayDayMonth } from "../lib/dateFormat.ts";

test("formats are deterministic", () => {
  assert.equal(formatShortDate("2026-08-13"), "13 Aug 2026");
  assert.equal(formatDayMonth("2026-08-13"), "13 Aug");
  assert.equal(formatMonthYear(2026, 12), "December 2026");
  assert.equal(formatWeekdayDayMonth("2026-12-01"), "Tue, 1 Dec");
});

test("bad keys fall back to the input", () => {
  assert.equal(formatShortDate("not-a-date"), "not-a-date");
});
