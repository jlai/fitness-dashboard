"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { useCallback, useMemo } from "react";
import {
  GridStackNode,
  GridStackNodesHandler,
  GridStackOptions,
} from "gridstack";
import { Box, CircularProgress, Typography } from "@mui/material";
import { DeleteOutlineOutlined as TrashIcon } from "@mui/icons-material";

import { activeDashboardAtom, setDashboardTilesAtom } from "@/storage/tiles";

import { Grid, GridStackReactWidget } from "./grid";
import { editingGridAtom } from "./state";
import { LazyTile } from "./tiles";
import { TileContext } from "./tiles/tile";

type GridData = {
  type: string;
  settings: unknown;
};

const GRID_OPTIONS: GridStackOptions = {
  margin: 6,
  float: true,
  cellHeight: 150,
  column: 8,
  columnOpts: {
    columnWidth: 150,
    columnMax: 8,
    layout: "moveScale",
  },
  minRow: 1,
  removable: "#grid-remove-target",
  disableDrag: true,
  disableResize: true,
};

function renderTile({ id, data, w, h }: GridStackReactWidget<GridData>) {
  return (
    <TileContext.Provider
      value={{ w, h, id, type: data.type, settings: data.settings }}
    >
      <LazyTile type={data.type} />
    </TileContext.Provider>
  );
}

export default function TileGrid() {
  const dashboard = useAtomValue(activeDashboardAtom);
  const userTiles = dashboard?.tiles;
  const dashboardId = dashboard?.id;
  const setTiles = useSetAtom(setDashboardTilesAtom);
  const editingGrid = useAtomValue(editingGridAtom);

  const layout = useMemo(
    () =>
      (userTiles ?? []).map((tile) => ({
        id: tile.id,
        x: tile.x,
        y: tile.y,
        w: tile.w ?? 1, // support old tile configs
        h: tile.h ?? 1, // support old tile configs
        data: {
          type: tile.type,
          settings: tile.settings,
        },
      })),
    [userTiles],
  );

  const updateTiles = useCallback(
    (event: Event, nodes: GridStackNode[]) => {
      if (!dashboardId || !editingGrid) {
        return;
      }

      // Skip column/responsive relayouts (e.g. trash zone toggling scrollbar width).
      const gridEl = event.target as HTMLElement & {
        gridstack?: { isIgnoreChangeCB?: () => boolean };
      };
      if (gridEl.gridstack?.isIgnoreChangeCB?.()) {
        return;
      }

      const changesById = nodes.reduce(
        (acc, node) => (node.id !== undefined ? acc.set(node.id, node) : acc),
        new Map<string, GridStackNode>(),
      );

      setTiles(dashboardId, (tiles) =>
        tiles.map((tile) => {
          const node = changesById.get(tile.id);

          return node
            ? {
                ...tile,
                x: node.x ?? tile.x,
                y: node.y ?? tile.y,
                w: node.w ?? tile.w,
                h: node.h ?? tile.h,
              }
            : tile;
        }),
      );
    },
    [dashboardId, setTiles, editingGrid],
  );

  const removeTiles = useCallback(
    (event, nodes) => {
      if (!dashboardId) {
        return;
      }

      const removedIds = new Set(nodes.map((node) => node.id));
      setTiles(dashboardId, (tiles) =>
        tiles.filter((tile) => !removedIds.has(tile.id)),
      );
    },
    [dashboardId, setTiles],
  ) as GridStackNodesHandler;

  if (userTiles === undefined) {
    return (
      <Box className="flex justify-center py-16">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <>
      <section
        className="mb-4"
        style={{ display: editingGrid ? "block" : "none" }}
      >
        <div
          id="grid-remove-target"
          className="w-full h-20 bg-warning/25 border-dashed border-muted text-muted border-2 rounded-2xl flex flex-row justify-center items-center gap-x-4"
        >
          <TrashIcon className="text-muted" />
          <Typography variant="h6">Drag tiles here to remove</Typography>
        </div>
      </section>
      <Grid<GridData>
        key={dashboardId}
        layout={layout}
        options={GRID_OPTIONS}
        disableDrag={!editingGrid}
        disableResize={!editingGrid}
        onChange={updateTiles}
        onAdded={editingGrid ? updateTiles : undefined}
        onRemoved={removeTiles}
        render={renderTile}
      />
    </>
  );
}
