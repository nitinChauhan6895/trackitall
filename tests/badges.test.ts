import { describe, expect, it } from "vitest";
import {
  currentStreak,
  hasPerfectWeek,
  longestGapDays,
  longestStreak,
  maxWorkoutsInWindow,
} from "@/lib/badges";

describe("streaks", () => {
  it("longestStreak counts consecutive days, ignoring duplicates and order", () => {
    expect(longestStreak([])).toBe(0);
    expect(longestStreak(["2026-01-03", "2026-01-01", "2026-01-02", "2026-01-05"])).toBe(3);
    expect(longestStreak(["2026-02-28", "2026-03-01"])).toBe(2); // across a month end
  });

  it("currentStreak ends today, or yesterday when today isn't trained yet", () => {
    const days = ["2026-01-08", "2026-01-09", "2026-01-10"];
    expect(currentStreak(days, "2026-01-10")).toBe(3);
    expect(currentStreak(days, "2026-01-11")).toBe(3);
    expect(currentStreak(days, "2026-01-12")).toBe(0);
  });

  it("currentStreak crosses a year boundary", () => {
    expect(currentStreak(["2025-12-31", "2026-01-01"], "2026-01-01")).toBe(2);
  });
});

describe("other badge helpers", () => {
  it("maxWorkoutsInWindow counts days in a rolling window", () => {
    expect(maxWorkoutsInWindow(["2026-01-01", "2026-01-03", "2026-01-07", "2026-01-08"])).toBe(3);
  });

  it("longestGapDays finds the biggest break", () => {
    expect(longestGapDays(["2026-01-01", "2026-01-02", "2026-01-12"])).toBe(10);
    expect(longestGapDays(["2026-01-01"])).toBe(0);
  });

  it("hasPerfectWeek needs every day of a Mon–Sun week", () => {
    // 2026-01-05 is a Monday.
    const week = ["05", "06", "07", "08", "09", "10", "11"].map((d) => `2026-01-${d}`);
    expect(hasPerfectWeek(week)).toBe(true);
    // Wed..Tue spans two calendar weeks.
    const split = ["07", "08", "09", "10", "11", "12", "13"].map((d) => `2026-01-${d}`);
    expect(hasPerfectWeek(split)).toBe(false);
  });
});
