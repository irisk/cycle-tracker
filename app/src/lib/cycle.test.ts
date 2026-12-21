import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  calculateAverageCycleLength,
  calculateAveragePeriodDuration,
  detectAllCycleStarts,
  detectCycleDay1,
  getCurrentPhase,
  getCycleDay,
  getNextPeriod,
  predictFuturePeriods,
  toDateKey,
} from "./cycle";

// All dates in this file are invented. This repo is public: never paste real logs.

/** Build logs from "YYYY-MM-DD" (medium flow) or ["YYYY-MM-DD", flow]. */
function logs(...entries: (string | [string, string])[]) {
  return entries.map((e) =>
    typeof e === "string" ? { date: e, flow: "medium" } : { date: e[0], flow: e[1] }
  );
}

/** The first predicted period on the calendar. */
function nextCalendarPeriod(entries: ReturnType<typeof logs>) {
  return predictFuturePeriods(entries, 1).find((p) => p.type === "period");
}

beforeEach(() => {
  // Freeze "today", because period duration depends on it.
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-06-15T12:00:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("detecting the start of a cycle", () => {
  it("finds nothing without period flow", () => {
    expect(detectAllCycleStarts([])).toEqual([]);
    expect(detectCycleDay1([])).toBeNull();
    expect(
      detectCycleDay1(logs(["2026-01-01", "none"], ["2026-01-02", "spotting"]))
    ).toBeNull();
  });

  it.each(["light", "medium", "heavy"])("starts on %s flow, not on spotting", (flow) => {
    expect(
      detectAllCycleStarts(logs(["2026-01-01", "spotting"], ["2026-01-02", flow]))
    ).toEqual(["2026-01-02"]);
  });

  it("keeps a short pause inside the same period", () => {
    expect(
      detectAllCycleStarts(logs("2026-01-01", ["2026-01-02", "spotting"], "2026-01-04"))
    ).toEqual(["2026-01-01"]);
  });

  it("ignores new flow 13 days after Day 1, accepts it after 14", () => {
    expect(detectAllCycleStarts(logs("2026-01-01", "2026-01-14"))).toEqual(["2026-01-01"]);
    expect(detectAllCycleStarts(logs("2026-01-01", "2026-01-15"))).toEqual([
      "2026-01-01",
      "2026-01-15",
    ]);
  });

  it("uses the latest start as Day 1 of the current cycle", () => {
    expect(detectCycleDay1(logs("2026-01-01", "2026-01-29", "2026-01-30"))).toBe("2026-01-29");
  });
});

describe("average cycle length", () => {
  it("falls back to 28 days until one cycle is complete", () => {
    expect(calculateAverageCycleLength([])).toBe(28);
    expect(calculateAverageCycleLength(logs("2026-01-01"))).toBe(28);
  });

  it("uses only the 3 most recent cycles", () => {
    // Lengths: 40, 26, 28, 30. The 40 must not count.
    expect(
      calculateAverageCycleLength(
        logs("2026-01-01", "2026-02-10", "2026-03-08", "2026-04-05", "2026-05-05")
      )
    ).toBe(28);
  });

  it("stays between 20 and 45 days, so a logging gap can't distort it", () => {
    expect(calculateAverageCycleLength(logs("2026-01-01", "2026-04-01"))).toBe(45);
    expect(calculateAverageCycleLength(logs("2026-01-01", "2026-01-16"))).toBe(20);
  });
});

describe("average period duration", () => {
  it("falls back to 5 days", () => {
    expect(calculateAveragePeriodDuration([])).toBe(5);
  });

  it("counts the first and last day", () => {
    expect(
      calculateAveragePeriodDuration(logs("2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"))
    ).toBe(4);
  });

  it("leaves out a period that may still be going on", () => {
    expect(
      calculateAveragePeriodDuration(
        logs("2026-05-17", "2026-05-18", "2026-05-19", "2026-05-20", "2026-06-14")
      )
    ).toBe(4);
  });
});

describe("phases", () => {
  it.each([
    [1, "winter"],
    [5, "winter"],
    [6, "spring"],
    [13, "spring"],
    [14, "summer"],
    [16, "summer"],
    [17, "autumn"],
    [28, "autumn"],
    [35, "autumn"], // late period
  ])("day %i of 28 is %s", (day, season) => {
    expect(getCurrentPhase(day, 28).season).toBe(season);
  });
});

describe("cycle day", () => {
  it("starts counting at 1", () => {
    expect(getCycleDay("2026-01-01", "2026-01-01")).toBe(1);
    expect(getCycleDay("2026-01-10", "2026-01-01")).toBe(10);
  });

  it("keeps counting across the spring clock change (29 March 2026)", () => {
    expect(getCycleDay("2026-03-29", "2026-03-20")).toBe(10);
    expect(getCycleDay("2026-03-30", "2026-03-20")).toBe(11);
    expect(getCycleDay("2026-04-05", "2026-03-20")).toBe(17);
  });

  it("keeps counting across the autumn clock change (25 October 2026)", () => {
    expect(getCycleDay("2026-10-25", "2026-10-20")).toBe(6);
    expect(getCycleDay("2026-10-26", "2026-10-20")).toBe(7);
  });
});

describe("next period", () => {
  it("is one full cycle after Day 1", () => {
    expect(getNextPeriod("2026-01-29", 28, "2026-02-07")).toEqual({
      date: "2026-02-26",
      daysUntil: 19,
    });
  });

  it("counts down to 0 on the day itself, then goes negative", () => {
    expect(getNextPeriod("2026-01-29", 28, "2026-02-25").daysUntil).toBe(1);
    expect(getNextPeriod("2026-01-29", 28, "2026-02-26").daysUntil).toBe(0);
    expect(getNextPeriod("2026-01-29", 28, "2026-02-28").daysUntil).toBe(-2);
  });

  it.each([
    ["a regular cycle", logs("2026-01-01", "2026-01-29")],
    ["a 90-day logging gap", logs("2026-01-01", "2026-04-01")],
    ["a cycle across the clock change", logs("2026-02-20", "2026-03-20")],
  ])("gives the dashboard and calendar the same date after %s", (_name, entries) => {
    const day1 = detectCycleDay1(entries)!;
    const dashboard = getNextPeriod(day1, calculateAverageCycleLength(entries), day1);
    expect(dashboard.date).toBe(nextCalendarPeriod(entries)?.startDate);
  });
});

describe("predictions", () => {
  it("needs one completed cycle", () => {
    expect(predictFuturePeriods(logs("2026-01-01"))).toEqual([]);
  });

  it("marks the same ovulation days as the dashboard's summer phase", () => {
    const [ovulation] = predictFuturePeriods(logs("2026-01-01", "2026-01-29"), 1);
    expect(ovulation).toEqual({
      startDate: "2026-02-11",
      endDate: "2026-02-13",
      type: "ovulation",
    });
    for (const date of [ovulation.startDate, ovulation.endDate]) {
      expect(getCurrentPhase(getCycleDay(date, "2026-01-29"), 28).season).toBe("summer");
    }
  });
});

describe("toDateKey", () => {
  it("uses the local date just after midnight, when UTC is still on yesterday", () => {
    expect(toDateKey(new Date(2026, 1, 1, 0, 30))).toBe("2026-02-01");
  });
});
