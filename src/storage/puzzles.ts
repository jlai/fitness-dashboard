"use client";

import { atom } from "jotai";

import {
  isTilePuzzleId,
  mergePuzzles,
  readLocalCompletedPuzzleDates,
  readLocalPuzzles,
  writeLocalPuzzles,
} from "@/app/(dashboard)/tiles/puzzle/puzzle-state";
import {
  createDefaultPuzzlesData,
  createSettingsBlobAtom,
  puzzlesStoredSchema,
  SETTINGS_STORAGE_KEYS,
} from "@/storage/settings-storage";

/**
 * Jigsaw puzzles saved to settings. The live copy is in localStorage, which is
 * updated on every move; it is synced here when a puzzle dialog closes.
 */
export const puzzlesBlobAtom = createSettingsBlobAtom({
  key: SETTINGS_STORAGE_KEYS.puzzles,
  schema: puzzlesStoredSchema,
  defaultData: createDefaultPuzzlesData,
});

/** Make localStorage and settings agree, keeping each puzzle's latest update. */
export const syncPuzzlesAtom = atom(null, async (get, set) => {
  const data = await get(puzzlesBlobAtom);
  // Read localStorage only now, so moves saved while loading are included
  const merged = mergePuzzles(readLocalPuzzles(), data.puzzles);
  const completedPuzzleDates = [
    ...new Set([
      ...(data.completedPuzzleDates ?? []),
      ...readLocalCompletedPuzzleDates(),
    ]),
  ].sort();
  if (
    merged.local ||
    completedPuzzleDates.some(
      (date) => !readLocalCompletedPuzzleDates().includes(date),
    )
  ) {
    writeLocalPuzzles(merged.local ?? readLocalPuzzles(), completedPuzzleDates);
  }
  if (
    merged.remote ||
    completedPuzzleDates.length !== (data.completedPuzzleDates ?? []).length ||
    completedPuzzleDates.some(
      (date, index) => date !== data.completedPuzzleDates?.[index],
    )
  ) {
    await set(puzzlesBlobAtom, {
      puzzles: merged.remote ?? data.puzzles,
      completedPuzzleDates,
    });
  }
});

/** Remove a tile's saved puzzles from settings (all of them, or one date). */
export const removeSavedPuzzlesAtom = atom(
  null,
  async (get, set, tileId: string, date?: string) => {
    const matches = (id: string) =>
      date === undefined
        ? isTilePuzzleId(tileId, id)
        : id === `${tileId}:${date}`;
    const data = await get(puzzlesBlobAtom);
    if (data.puzzles.some((puzzle) => matches(puzzle.id))) {
      await set(puzzlesBlobAtom, {
        puzzles: data.puzzles.filter((puzzle) => !matches(puzzle.id)),
        completedPuzzleDates: data.completedPuzzleDates,
      });
    }
  },
);
