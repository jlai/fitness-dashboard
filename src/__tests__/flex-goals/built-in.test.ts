import {
  builtInFlexGoalId,
  builtInFlexGoals,
  isBuiltInFlexGoalId,
  resolveTileGoalId,
} from "@/flex-goals/built-in";
import { goalProgress, validateFlexGoal } from "@/flex-goals/engine";

describe("builtInFlexGoals", () => {
  it("mirrors basic goals as Flex Goals in canonical units", () => {
    const goals = builtInFlexGoals([
      { metric: "steps", period: "daily", value: 10000, unit: "" },
      { metric: "floors", period: "weekly", value: 70, unit: "" },
      { metric: "distance", period: "daily", value: 5, unit: "miles" },
      { metric: "waterVolume", period: "daily", value: 64, unit: "fl oz" },
    ]);

    expect(goals.map((goal) => goal.id)).toEqual([
      "builtin-steps-daily",
      "builtin-floors-weekly",
      "builtin-distance-daily",
      "builtin-water-daily",
    ]);
    expect(goals[0]).toEqual({
      id: "builtin-steps-daily",
      name: "Daily steps",
      stat: "steps",
      period: "daily",
      measure: "total",
      direction: "atLeast",
      target: 10000,
    });
    expect(goals[2].target).toBeCloseTo(8.047, 2);
    expect(goals[3].target).toBeCloseTo(1892.7, 0);
    // Weekly built-ins are totals, which the editor doesn't offer for steps
    // and similar stats, but they are valid to evaluate
    for (const goal of goals.filter((g) => g.period === "daily")) {
      expect(validateFlexGoal(goal)).toEqual([]);
    }
  });

  it("skips metrics and periods without a Flex Goal equivalent", () => {
    expect(
      builtInFlexGoals([
        { metric: "weight", period: "target", value: 70, unit: "kg" },
        { metric: "sleep", period: "daily", value: 480, unit: "" },
      ]),
    ).toEqual([]);
  });
});

describe("resolveTileGoalId", () => {
  it("maps legacy basic goal settings to built-in goals", () => {
    expect(resolveTileGoalId("steps")).toBe("builtin-steps-daily");
    expect(resolveTileGoalId("calories-out")).toBe(
      "builtin-calories-out-daily",
    );
  });

  it("passes through Flex Goal ids and treats none as no goal", () => {
    expect(resolveTileGoalId("0f8e7a6c-1234-4abc-8def-000000000000")).toBe(
      "0f8e7a6c-1234-4abc-8def-000000000000",
    );
    expect(resolveTileGoalId("none")).toBeUndefined();
    expect(resolveTileGoalId(undefined)).toBeUndefined();
  });

  it("identifies built-in ids", () => {
    expect(isBuiltInFlexGoalId(builtInFlexGoalId("steps", "weekly"))).toBe(
      true,
    );
    expect(isBuiltInFlexGoalId("0f8e7a6c")).toBe(false);
  });
});

describe("goalProgress", () => {
  const atLeast = { measure: "total", direction: "atLeast" } as const;
  const atMost = { measure: "total", direction: "atMost" } as const;

  it("clamps progress toward higher-is-better targets", () => {
    expect(goalProgress(atLeast, { ratio: 0.4 })).toBe(0.4);
    expect(goalProgress(atLeast, { ratio: 1.5 })).toBe(1);
    expect(goalProgress(atLeast, { ratio: -1 })).toBe(0);
  });

  it("is full while within a lower-is-better target", () => {
    expect(goalProgress(atMost, { ratio: 0.8 })).toBe(1);
    expect(goalProgress(atMost, { ratio: 2 })).toBe(0.5);
  });

  it("treats days goals as higher-is-better", () => {
    expect(
      goalProgress({ measure: "days", direction: "atMost" }, { ratio: 0.5 }),
    ).toBe(0.5);
  });
});
