import { createStore } from "jotai";
import { RESET } from "jotai/utils";

import {
  getMemorySettingsStorage,
  resetSettingsStorageSingletonsForTests,
} from "@/storage/settings-storage/backend";
import {
  addDashboardAtom,
  dashboardsAtom,
  removeDashboardAtom,
  renameDashboardAtom,
  selectedDashboardIdAtom,
  userTilesAtom,
} from "@/storage/tiles";

const tile = {
  id: "water",
  type: "water",
  x: 1,
  y: 2,
  w: 1,
  h: 1,
  settings: { unit: "ml" },
};

beforeEach(resetSettingsStorageSingletonsForTests);

it("protects Main and its reserved name during dashboard management", async () => {
  const store = createStore();
  await store.set(addDashboardAtom);
  const id = store.get(selectedDashboardIdAtom);
  const before = await store.get(dashboardsAtom);
  await expect(
    store.set(renameDashboardAtom, "main", "Training"),
  ).rejects.toThrow();
  await expect(store.set(removeDashboardAtom, "main")).rejects.toThrow();
  await expect(store.set(renameDashboardAtom, id, " Main ")).rejects.toThrow();
  expect(await store.get(dashboardsAtom)).toEqual(before);
});

it.each(["default", "c970f2dd-6112-4a9b-b94b-d65dc9ed6b06"])(
  "persists the v2 Main id when migrating %s",
  async (id) => {
    const storage = getMemorySettingsStorage();
    const other = { id: "other", name: "Other", tiles: [] };
    storage.seedSync(
      "dashboards",
      { dashboards: [other, { id, name: "Main", tiles: [tile] }] },
      1,
    );
    const expected = {
      dashboards: [other, { id: "main", name: "Main", tiles: [tile] }],
    };
    expect(await createStore().get(dashboardsAtom)).toEqual(expected);
    expect(await storage.get("dashboards")).toMatchObject({
      version: 2,
      data: expected,
    });
  },
);

it("caps concurrent additions and isolates tile edits and resets", async () => {
  const store = createStore();
  const original = await store.get(dashboardsAtom);
  await Promise.all(
    Array.from({ length: 3 }, () => store.set(addDashboardAtom)),
  );
  const { dashboards } = await store.get(dashboardsAtom);
  expect(dashboards.map(({ name }) => name)).toEqual([
    "Main",
    "Dashboard 2",
    "Dashboard 3",
  ]);
  expect(store.get(selectedDashboardIdAtom)).toBe(dashboards[2].id);
  const edit = store.set(userTilesAtom, [tile]);
  store.set(selectedDashboardIdAtom, dashboards[1].id);
  await edit;
  expect(store.get(userTilesAtom)).toEqual([]);
  store.set(selectedDashboardIdAtom, dashboards[2].id);
  expect(store.get(userTilesAtom)).toEqual([tile]);
  await store.set(userTilesAtom, RESET);
  expect(store.get(userTilesAtom)).toEqual([]);
  expect((await store.get(dashboardsAtom)).dashboards[0]).toEqual(
    original.dashboards[0],
  );
});
