import dayjs from "dayjs";

import {
  evaluateFlexGoal,
  getGoalPeriodRange,
  goalEvaluationDay,
  validateFlexGoal,
} from "@/flex-goals/engine";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalsStoredSchema } from "@/storage/settings-storage";

const base: FlexGoal = {
  id: "goal-1",
  stat: "steps",
  period: "daily",
  measure: "total",
  direction: "atLeast",
  minimum: 5000,
  target: 10000,
  stretch: 15000,
};

// Wednesday; with the default locale weeks run Sunday-Saturday
const day = dayjs("2026-11-25");
const today = dayjs("2026-11-25");

function week(values: number[]) {
  // Sunday 2026-11-22 onward
  return values.map((value, i) => ({
    date: dayjs("2026-11-22").add(i, "day").format("YYYY-MM-DD"),
    value,
  }));
}

describe("getGoalPeriodRange", () => {
  it("returns the day, week, or month containing the day", () => {
    const fmt = (r: ReturnType<typeof getGoalPeriodRange>) => [
      r.start.format("YYYY-MM-DD"),
      r.end.format("YYYY-MM-DD"),
    ];
    expect(fmt(getGoalPeriodRange({ period: "daily" }, day))).toEqual([
      "2026-11-25",
      "2026-11-25",
    ]);
    expect(fmt(getGoalPeriodRange({ period: "weekly" }, day))).toEqual([
      "2026-11-22",
      "2026-11-28",
    ]);
    expect(fmt(getGoalPeriodRange({ period: "monthly" }, day))).toEqual([
      "2026-11-01",
      "2026-11-30",
    ]);
  });
});

describe("goalEvaluationDay", () => {
  const fmt = (d: dayjs.Dayjs) => d.format("YYYY-MM-DD");
  const weekly: FlexGoal = { ...base, period: "weekly" };
  const monthly: FlexGoal = { ...base, period: "monthly" };
  const timed: FlexGoal = {
    ...base,
    period: "timed",
    startDate: "2026-11-01",
    endDate: "2026-12-15",
  };
  // Wednesday of the previous week
  const pastDay = dayjs("2026-11-18");

  it("always uses the selected day for daily goals", () => {
    expect(fmt(goalEvaluationDay(base, pastDay, today, false))).toBe(
      "2026-11-18",
    );
    expect(fmt(goalEvaluationDay(base, pastDay, today, true))).toBe(
      "2026-11-18",
    );
  });

  describe("by default", () => {
    it("uses the end of a finished period", () => {
      expect(fmt(goalEvaluationDay(weekly, pastDay, today, false))).toBe(
        "2026-11-21",
      );
      expect(
        fmt(goalEvaluationDay(monthly, dayjs("2026-10-10"), today, false)),
      ).toBe("2026-10-31");
    });

    it("uses today if the period hasn't ended yet", () => {
      expect(
        fmt(goalEvaluationDay(weekly, dayjs("2026-11-23"), today, false)),
      ).toBe("2026-11-25");
      expect(
        fmt(goalEvaluationDay(monthly, dayjs("2026-11-02"), today, false)),
      ).toBe("2026-11-25");
    });

    it("uses today for timed goals", () => {
      expect(fmt(goalEvaluationDay(timed, pastDay, today, false))).toBe(
        "2026-11-25",
      );
    });
  });

  describe("with point-in-time progress", () => {
    it("uses the selected day", () => {
      expect(fmt(goalEvaluationDay(weekly, pastDay, today, true))).toBe(
        "2026-11-18",
      );
      expect(
        fmt(goalEvaluationDay(monthly, dayjs("2026-11-02"), today, true)),
      ).toBe("2026-11-02");
      expect(fmt(goalEvaluationDay(timed, pastDay, today, true))).toBe(
        "2026-11-18",
      );
    });

    it("uses today when today is selected", () => {
      expect(fmt(goalEvaluationDay(timed, today, today, true))).toBe(
        "2026-11-25",
      );
    });

    it("uses today for timed goals selected after the deadline", () => {
      const ended: FlexGoal = { ...timed, endDate: "2026-11-20" };
      expect(
        fmt(goalEvaluationDay(ended, dayjs("2026-11-22"), today, true)),
      ).toBe("2026-11-25");
      expect(
        fmt(goalEvaluationDay(ended, dayjs("2026-11-20"), today, true)),
      ).toBe("2026-11-25");
    });
  });
});

describe("evaluateFlexGoal", () => {
  it("reports the highest level reached for a daily total", () => {
    const evaluate = (value: number) =>
      evaluateFlexGoal(base, [{ date: "2026-11-25", value }], day, today).level;

    expect(evaluate(1000)).toBe("none");
    expect(evaluate(5000)).toBe("minimum");
    expect(evaluate(12000)).toBe("target");
    expect(evaluate(15000)).toBe("stretch");
  });

  it("sums a weekly total up to the evaluation day only", () => {
    const result = evaluateFlexGoal(
      { ...base, period: "weekly", target: 70000 },
      week([10000, 10000, 10000, 10000, 99999]),
      day,
      today,
    );
    expect(result.value).toBe(40000);
    expect(result.ratio).toBeCloseTo(40000 / 70000);
    expect(result.daysElapsed).toBe(4);
    expect(result.daysInPeriod).toBe(7);
  });

  it("averages over days with data", () => {
    const result = evaluateFlexGoal(
      { ...base, period: "weekly", measure: "average" },
      week([8000, 12000]),
      day,
      today,
    );
    expect(result.value).toBe(10000);
    expect(result.level).toBe("target");
  });

  it("counts days hitting a daily target", () => {
    const goal: FlexGoal = {
      ...base,
      period: "weekly",
      measure: "days",
      dailyTarget: 10000,
      minimum: 2,
      target: 4,
      stretch: 7,
    };
    const result = evaluateFlexGoal(
      goal,
      week([12000, 3000, 10000, 11000]),
      day,
      today,
    );
    expect(result.value).toBe(3);
    expect(result.level).toBe("minimum");
  });

  it("only counts finished days for at-most daily targets", () => {
    const goal: FlexGoal = {
      id: "calories",
      stat: "calories-in",
      period: "weekly",
      measure: "days",
      direction: "atMost",
      dailyTarget: 2000,
      target: 5,
    };
    // Today (Wednesday) is under budget so far but not over yet
    const result = evaluateFlexGoal(
      goal,
      week([1800, 2500, 1900, 500]),
      day,
      today,
    );
    expect(result.value).toBe(2);
  });

  it("treats lower as better for at-most totals", () => {
    const goal: FlexGoal = {
      id: "calories",
      stat: "calories-in",
      period: "daily",
      measure: "total",
      direction: "atMost",
      minimum: 2500,
      target: 2000,
      stretch: 1800,
    };
    const evaluate = (value: number) =>
      evaluateFlexGoal(goal, [{ date: "2026-11-25", value }], day, today).level;

    expect(evaluate(3000)).toBe("none");
    expect(evaluate(2400)).toBe("minimum");
    expect(evaluate(1900)).toBe("target");
    expect(evaluate(1700)).toBe("stretch");
  });
});

describe("validateFlexGoal", () => {
  it("accepts a valid goal", () => {
    expect(validateFlexGoal(base)).toEqual([]);
  });

  it("rejects out-of-order thresholds", () => {
    expect(validateFlexGoal({ ...base, minimum: 20000 })).toHaveLength(1);
    expect(validateFlexGoal({ ...base, stretch: 100 })).toHaveLength(1);
    expect(
      validateFlexGoal({
        ...base,
        stat: "calories-in",
        direction: "atMost",
        minimum: 2500,
        target: 2000,
        stretch: 1800,
      }),
    ).toEqual([]);
  });

  it("checks measure and day-count rules", () => {
    expect(validateFlexGoal({ ...base, measure: "average" })).toHaveLength(1);
    expect(
      validateFlexGoal({
        ...base,
        stat: "active-zone-minutes",
        period: "weekly",
        measure: "days",
        minimum: 1,
        target: 8,
        stretch: undefined,
      }),
    ).toEqual(["A daily target is required", "Can't be more than 7 days"]);
  });

  it("limits measures for calories, water and workouts", () => {
    const weekly = { ...base, period: "weekly" as const };
    // Steps, distance and floors allow every measure
    expect(validateFlexGoal(weekly)).toEqual([]);
    expect(validateFlexGoal({ ...weekly, measure: "average" })).toEqual([]);
    // Calories and water: per-day measures only over longer periods
    for (const stat of [
      "water",
      "active-calories-burned",
      "calories-in",
    ] as const) {
      const perDay = { ...weekly, stat };
      expect(validateFlexGoal(perDay)).toHaveLength(1);
      expect(validateFlexGoal({ ...perDay, measure: "average" })).toEqual([]);
    }
    // Workouts: totals only
    const workouts = { ...weekly, stat: "exercises" as const };
    expect(validateFlexGoal(workouts)).toEqual([]);
    expect(validateFlexGoal({ ...workouts, measure: "average" })).toHaveLength(
      1,
    );
  });

  it("only lets calorie goals be an upper limit", () => {
    expect(validateFlexGoal({ ...base, direction: "atMost" })).toContain(
      "Only calorie goals can be an upper limit",
    );
  });
});

describe("flexGoalsStoredSchema", () => {
  const envelope = (flexGoals: unknown[]) => ({
    data: { flexGoals },
    version: 1,
    updateTime: "2026-11-26T00:00:00.000Z",
  });

  it("accepts stored goals", () => {
    expect(flexGoalsStoredSchema.safeParse(envelope([base])).success).toBe(
      true,
    );
  });

  it("rejects unknown stats and invalid ids", () => {
    expect(
      flexGoalsStoredSchema.safeParse(envelope([{ ...base, stat: "heart" }]))
        .success,
    ).toBe(false);
    expect(
      flexGoalsStoredSchema.safeParse(envelope([{ ...base, id: "Bad Id!" }]))
        .success,
    ).toBe(false);
  });
});
