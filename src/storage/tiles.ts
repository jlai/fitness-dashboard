"use client";

import { atom } from "jotai";
import { RESET, unwrap } from "jotai/utils";

import {
  createDefaultDashboardsData,
  createSettingsBlobAtom,
  dashboardsStoredSchema,
  getDefaultTiles,
  SETTINGS_STORAGE_KEYS,
  type DashboardsData,
  type Dashboard,
} from "@/storage/settings-storage";
import { migrateDashboardsData } from "@/storage/settings-storage/migrations";

export interface UserTile<TSettings = unknown> {
  id: string;
  type: string;
  x?: number;
  y?: number;
  w: number;
  h: number;
  settings?: TSettings;
}

export type { Dashboard, DashboardsData };
export const MAX_DASHBOARDS = 3;

const dashboardBlobAtom = createSettingsBlobAtom({
  key: SETTINGS_STORAGE_KEYS.dashboards,
  schema: dashboardsStoredSchema,
  defaultData: createDefaultDashboardsData,
  version: 2,
  migrate: migrateDashboardsData,
});

// Grid events and button clicks can both edit the same settings blob.
const pendingWriteAtom = atom<Promise<void> | null>(null);
export const dashboardsAtom = atom(
  (get) => get(dashboardBlobAtom),
  (
    get,
    set,
    update: DashboardsData | ((data: DashboardsData) => DashboardsData),
  ) => {
    const previous = get(pendingWriteAtom);
    const write = (previous ?? Promise.resolve()).then(() =>
      set(dashboardBlobAtom, update),
    );
    set(
      pendingWriteAtom,
      write.catch(() => {}),
    );
    return write;
  },
);

export const dashboardDataValueAtom = unwrap(
  dashboardsAtom,
  (previous) => previous,
);
export const selectedDashboardIdAtom = atom("main");
export const activeDashboardAtom = atom((get) => {
  const data = get(dashboardDataValueAtom);
  if (!data) return undefined;
  const selected = get(selectedDashboardIdAtom);
  return (
    data.dashboards.find(({ id }) => id === selected) ??
    data.dashboards.find(({ id }) => id === "main") ??
    data.dashboards[0] ??
    createDefaultDashboardsData().dashboards[0]
  );
});

export const addDashboardAtom = atom(
  null,
  async (_get, set, requestedName?: string) => {
    const id = crypto.randomUUID();
    const trimmed = requestedName?.trim();
    if (requestedName !== undefined && (!trimmed || trimmed === "Main"))
      throw new Error("Enter a dashboard name other than Main.");
    let added = false;
    await set(dashboardsAtom, (data) => {
      const dashboards = data.dashboards.length
        ? data.dashboards
        : createDefaultDashboardsData().dashboards;
      if (dashboards.length >= MAX_DASHBOARDS) return data;
      let name = trimmed;
      if (!name) {
        let number = dashboards.length + 1;
        while (
          dashboards.some(
            (dashboard) => dashboard.name === `Dashboard ${number}`,
          )
        )
          number++;
        name = `Dashboard ${number}`;
      }
      added = true;
      return { dashboards: [...dashboards, { id, name, tiles: [] }] };
    });
    if (added) set(selectedDashboardIdAtom, id);
  },
);

export const renameDashboardAtom = atom(
  null,
  async (_get, set, id: string, value: string) => {
    if (id === "main") throw new Error("Main cannot be renamed.");
    const name = value.trim();
    if (!name || name === "Main")
      throw new Error("Enter a dashboard name other than Main.");
    await set(dashboardsAtom, ({ dashboards }) => ({
      dashboards: dashboards.map((dashboard) =>
        dashboard.id === id ? { ...dashboard, name } : dashboard,
      ),
    }));
  },
);

export const removeDashboardAtom = atom(null, async (get, set, id: string) => {
  if (id === "main") throw new Error("Main cannot be removed.");
  await set(dashboardsAtom, ({ dashboards }) => ({
    dashboards: dashboards.filter((dashboard) => dashboard.id !== id),
  }));
  if (get(selectedDashboardIdAtom) === id) set(selectedDashboardIdAtom, "main");
});

type TileUpdate =
  UserTile[] | ((tiles: UserTile[]) => UserTile[]) | typeof RESET;

export const setDashboardTilesAtom = atom(
  null,
  async (_get, set, id: string, update: TileUpdate) => {
    await set(dashboardsAtom, (data) => {
      const dashboards = data.dashboards.length
        ? data.dashboards
        : createDefaultDashboardsData().dashboards;
      return {
        dashboards: dashboards.map((dashboard) => {
          if (dashboard.id !== id) return dashboard;
          const tiles =
            update === RESET
              ? id === "main"
                ? getDefaultTiles()
                : []
              : typeof update === "function"
                ? update(dashboard.tiles)
                : update;
          return { ...dashboard, tiles };
        }),
      };
    });
  },
);

export const userTilesAtom = atom(
  (get) => get(activeDashboardAtom)?.tiles,
  (get, set, update: TileUpdate) =>
    set(
      setDashboardTilesAtom,
      get(activeDashboardAtom)?.id ?? get(selectedDashboardIdAtom),
      update,
    ),
);

export const updateTileSettingsAtom = atom(
  null,
  (_get, set, id: string, settings: unknown) =>
    set(userTilesAtom, (tiles) =>
      tiles.map((tile) => (tile.id === id ? { ...tile, settings } : tile)),
    ),
);
