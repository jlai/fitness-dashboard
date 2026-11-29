"use client";

import { getDefaultStore } from "jotai";
import { featureFlagsAtom } from "./settings";

// Serialize console and editor updates to the asynchronous settings blob.
let pending = Promise.resolve();

function updateFlag(name: string, enabled: boolean) {
  const update = pending.then(async () => {
    if (typeof name !== "string" || !name.trim()) {
      throw new TypeError("A feature flag name is required.");
    }
    const flag = name.trim();
    const store = getDefaultStore();
    const flags = await store.get(featureFlagsAtom);
    if (flags.includes(flag) === enabled) return;
    await store.set(featureFlagsAtom, (current) =>
      enabled ? [...current, flag] : current.filter((item) => item !== flag),
    );
  });
  pending = update.catch(() => {});
  return update;
}

export const featureFlags = {
  async listFeatureFlags() {
    await pending;
    return [...(await getDefaultStore().get(featureFlagsAtom))];
  },
  setFeatureFlag: (name: string) => updateFlag(name, true),
  removeFeatureFlag: (name: string) => updateFlag(name, false),
};

declare global {
  interface Window {
    fitnessDashboardFeatureFlags?: typeof featureFlags;
  }
}
