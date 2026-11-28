"use client";

import { atom } from "jotai";

import { builtInFlexGoals } from "@/flex-goals/built-in";
import type { FlexGoal } from "@/flex-goals/types";
import { clientOnlyGoalsAtom } from "@/storage/goals";
import {
  createDefaultFlexGoalsData,
  createSettingsBlobAtom,
  flexGoalsStoredSchema,
  SETTINGS_STORAGE_KEYS,
} from "@/storage/settings-storage";

export type { FlexGoal };

export const flexGoalsBlobAtom = createSettingsBlobAtom({
  key: SETTINGS_STORAGE_KEYS.flexGoals,
  schema: flexGoalsStoredSchema,
  defaultData: createDefaultFlexGoalsData,
});

/** User-defined Flex Goals. */
export const flexGoalsAtom = atom(async (get) => {
  const data = await get(flexGoalsBlobAtom);
  return data.flexGoals;
});

/** Read-only Flex Goals derived from the basic goals. */
export const builtInFlexGoalsAtom = atom(async (get) => {
  const data = await get(clientOnlyGoalsAtom);
  return builtInFlexGoals(data.clientOnlyGoals);
});

/** User-defined goals followed by built-in goals. */
export const allFlexGoalsAtom = atom(async (get) => [
  ...(await get(flexGoalsAtom)),
  ...(await get(builtInFlexGoalsAtom)),
]);

/** Add a goal, or replace the goal with the same id. */
export const saveFlexGoalAtom = atom(
  null,
  async (_get, set, goal: FlexGoal) => {
    await set(flexGoalsBlobAtom, (prev) => {
      const flexGoals = [...prev.flexGoals];
      const index = flexGoals.findIndex((g) => g.id === goal.id);
      if (index >= 0) {
        flexGoals[index] = goal;
      } else {
        flexGoals.push(goal);
      }
      return { flexGoals };
    });
  },
);

export const deleteFlexGoalAtom = atom(null, async (_get, set, id: string) => {
  await set(flexGoalsBlobAtom, (prev) => ({
    flexGoals: prev.flexGoals.filter((goal) => goal.id !== id),
  }));
});
