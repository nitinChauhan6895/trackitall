import { describe, expect, it } from "vitest";
import { buildCalendarGrid, monthParam, nextMonth, parseMonthParam, prevMonth, toDateKey } from "@/lib/date";
import { formatDayMonth, formatMonthYear, formatShortDate, formatWeekdayDayMonth } from "@/lib/dateFormat";

describe("date helpers", () => {
  it("toDateKey pads month and day", () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("parseMonthParam accepts YYYY-MM and rejects bad months", () => {
    expect(parseMonthParam("2026-08")).toEqual({ year: 2026, month: 8 });
    const now = new Date();
    expect(parseMonthParam("2026-13")).toEqual({ year: now.getFullYear(), month: now.getMonth() + 1 });
  });

  it("prev/next month wrap around the year", () => {
    expect(prevMonth(2026, 1)).toEqual({ year: 2025, month: 12 });
    expect(nextMonth(2026, 12)).toEqual({ year: 2027, month: 1 });
    expect(monthParam(2026, 3)).toBe("2026-03");
  });

  it("buildCalendarGrid is 6 weeks starting on a Monday", () => {
    const grid = buildCalendarGrid(2026, 8);
    expect(grid).toHaveLength(42);
    expect(grid[0].getDay()).toBe(1);
    expect(grid.some((d) => toDateKey(d) === "2026-08-01")).toBe(true);
  });
});

describe("locale-independent formatting", () => {
  it("formats date keys", () => {
    expect(formatShortDate("2026-08-13")).toBe("13 Aug 2026");
    expect(formatDayMonth("2026-08-13")).toBe("13 Aug");
    expect(formatMonthYear(2026, 8)).toBe("August 2026");
    expect(formatWeekdayDayMonth("2026-08-13")).toBe("Thu, 13 Aug");
    expect(formatShortDate("garbage")).toBe("garbage");
  });
});
