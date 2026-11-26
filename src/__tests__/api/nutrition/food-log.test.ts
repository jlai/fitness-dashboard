import { NutritionLogMealType } from "@generated/orval/fetch/google-health-api/models";

import {
  nutritionLogFromMealFood,
  writableNutritionLog,
} from "@/api/nutrition/food-log";
import type { MealFood } from "@/api/nutrition/types";

const interval = {
  startTime: "2026-06-16T12:00:00.000Z",
  endTime: "2026-06-16T12:00:01.000Z",
};

describe("writableNutritionLog", () => {
  it("keeps only identified-food fields when a food resource is present", () => {
    expect(
      writableNutritionLog(
        {
          food: "users/me/dataTypes/food/dataPoints/80850",
          foodDisplayName: "Scrambled Eggs",
          mealType: NutritionLogMealType.BREAKFAST,
          energy: { kcal: 147 },
          energyFromFat: { kcal: 90 },
          totalCarbohydrate: { grams: 8.52 },
          totalFat: { grams: 9.21 },
          nutrients: [{ nutrient: "PROTEIN", quantity: { grams: 10 } }],
          serving: {
            amount: 1,
            foodMeasurementUnit:
              "users/me/dataTypes/food-measurement-unit/dataPoints/304",
            foodMeasurementUnitDisplayName: "serving",
          },
        },
        interval,
      ),
    ).toEqual({
      interval,
      food: "users/me/dataTypes/food/dataPoints/80850",
      mealType: NutritionLogMealType.BREAKFAST,
      serving: {
        amount: 1,
        foodMeasurementUnit:
          "users/me/dataTypes/food-measurement-unit/dataPoints/304",
      },
    });
  });

  it("keeps display name and nutrients for anonymous food", () => {
    expect(
      writableNutritionLog(
        {
          foodDisplayName: "Grilled Chicken Breast",
          mealType: NutritionLogMealType.DINNER,
          energy: { kcal: 165 },
          totalCarbohydrate: { grams: 0 },
          totalFat: { grams: 3.6 },
          nutrients: [{ nutrient: "PROTEIN", quantity: { grams: 31 } }],
          serving: { amount: 1, foodMeasurementUnitDisplayName: "serving" },
        },
        interval,
      ),
    ).toEqual({
      interval,
      mealType: NutritionLogMealType.DINNER,
      serving: {
        amount: 1,
        foodMeasurementUnit:
          "users/me/dataTypes/food-measurement-unit/dataPoints/304",
      },
      foodDisplayName: "Grilled Chicken Breast",
      energy: { kcal: 165 },
      totalCarbohydrate: { grams: 0 },
      totalFat: { grams: 3.6 },
      nutrients: [{ nutrient: "PROTEIN", quantity: { grams: 31 } }],
    });
  });
});

describe("nutritionLogFromMealFood", () => {
  const publicFood: MealFood = {
    accessLevel: "PUBLIC",
    foodId: "80850",
    name: "Scrambled Eggs",
    calories: 147,
    amount: 1,
    unit: { id: "304", name: "serving", plural: "servings" },
    units: ["304"],
  };

  it("references catalog foods by resource name", () => {
    expect(
      nutritionLogFromMealFood(publicFood, NutritionLogMealType.BREAKFAST),
    ).toEqual({
      food: "users/me/dataTypes/food/dataPoints/80850",
      mealType: NutritionLogMealType.BREAKFAST,
      serving: {
        amount: 1,
        foodMeasurementUnit:
          "users/me/dataTypes/food-measurement-unit/dataPoints/304",
      },
    });
  });

  it("uses anonymous nutrition logs for private client-only foods", () => {
    expect(
      nutritionLogFromMealFood(
        {
          ...publicFood,
          accessLevel: "PRIVATE",
          foodId: "9001",
          name: "Homemade Scramble",
          amount: 2,
          defaultServingSize: 1,
          nutritionalValues: { protein: 10, sodium: 100 },
        },
        NutritionLogMealType.BREAKFAST,
      ),
    ).toEqual({
      foodDisplayName: "Homemade Scramble",
      mealType: NutritionLogMealType.BREAKFAST,
      serving: {
        amount: 2,
        foodMeasurementUnit:
          "users/me/dataTypes/food-measurement-unit/dataPoints/304",
      },
      energy: { kcal: 294 },
      nutrients: [
        {
          nutrient: "PROTEIN",
          quantity: { grams: 20 },
        },
        {
          nutrient: "SODIUM",
          quantity: { grams: 0.2 },
        },
      ],
    });
  });

  it("scales private food nutrients by the selected serving ratio", () => {
    expect(
      nutritionLogFromMealFood(
        {
          ...publicFood,
          accessLevel: "PRIVATE",
          amount: 2,
          defaultServingSize: 1,
          nutritionalValues: { protein: 10 },
        },
        NutritionLogMealType.BREAKFAST,
        2,
      ),
    ).toMatchObject({
      energy: { kcal: 294 },
      nutrients: [{ nutrient: "PROTEIN", quantity: { grams: 20 } }],
    });
  });

  it("applies the serving multiplier before scaling by the entered amount", () => {
    expect(
      nutritionLogFromMealFood(
        {
          ...publicFood,
          accessLevel: "PRIVATE",
          calories: 50,
          amount: 200,
          defaultServingSize: 100,
          nutritionalValues: { protein: 10 },
        },
        NutritionLogMealType.BREAKFAST,
        (200 / 100) * 0.1,
      ),
    ).toMatchObject({
      energy: { kcal: 10 },
      nutrients: [{ nutrient: "PROTEIN", quantity: { grams: 2 } }],
    });
  });
});
