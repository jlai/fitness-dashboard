import { Chance } from "chance";
import dayjs from "dayjs";

import {
  puzzleSchema,
  type StoredPuzzle,
} from "@/storage/settings-storage/schemas";

/** A day's puzzle for a Jigsaw puzzle tile, persisted in localStorage. */
export interface PuzzleRecord {
  /** YYYY-MM-DD; each day has its own puzzle. */
  date: string;
  weekly?: boolean;
  imageUrl: string;
  numPieces: number;
  /** Pieces start rotated and can be turned; absent in older records (false). */
  allowRotation?: boolean;
  /**
   * Most pieces unlocked so far (0 to 1) by a daily goal, so switching to a
   * goal with less progress doesn't lock pieces again.
   */
  unlockedFraction?: number;
  /** Library save data (JSON string from JigsawPuzzle.save). */
  saved?: string;
  solved?: boolean;
  /**
   * ISO time of the player's last move, used to sync localStorage with
   * settings and to tell whether the puzzle was touched. Absent until then.
   */
  updateTime?: string;
}

export type PuzzleKey = Pick<
  PuzzleRecord,
  "date" | "imageUrl" | "numPieces" | "weekly"
> & {
  allowRotation: boolean;
};

/** All tiles' puzzles live under this one key: { puzzles: [{ id, ... }] } */
export const PUZZLE_STORAGE_KEY = "jigsaw-puzzles";
const CHANGE_EVENT = "jigsaw-puzzle-change";

/** How many days back puzzles can still be played (and are kept). */
export const MAX_PUZZLE_AGE_DAYS = 10;

/**
 * A weekly puzzle is dated the start of its week, so it can be this much
 * older than the latest day it can still be played on.
 */
const WEEKLY_PUZZLE_EXTRA_DAYS = 6;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
let completedDatesRaw: string | null | undefined;
let completedDatesSnapshot: string[] = [];

/** A stored puzzle is identified by its tile and day. */
export function puzzleId(tileId: string, date: string) {
  return `${tileId}:${date}`;
}

/** Whether a day (YYYY-MM-DD) is recent enough to play. */
export function isPuzzleDateAvailable(date: string, now = dayjs()) {
  if (!DATE_PATTERN.test(date)) {
    return false;
  }
  const age = now.startOf("day").diff(dayjs(date).startOf("day"), "day");
  return age <= MAX_PUZZLE_AGE_DAYS;
}

type LocalPuzzle = Partial<PuzzleRecord> & { id: string };

function parseStore(raw: string | null | undefined): LocalPuzzle[] {
  if (!raw) {
    return [];
  }

  try {
    const puzzles = JSON.parse(raw)?.puzzles;
    return Array.isArray(puzzles)
      ? puzzles.filter(
          (entry): entry is LocalPuzzle =>
            typeof entry?.id === "string" && typeof entry.date === "string",
        )
      : [];
  } catch {
    return [];
  }
}

/** A weekly board continues from the most recent saved day of its week. */
export function findPuzzleForDay(
  raw: string | null,
  tileId: string,
  date: string,
  weekStart: string,
  weekly: boolean,
  past: boolean,
  resetDate?: string,
) {
  const candidates = parseStore(raw)
    .filter(
      (entry) =>
        entry.id === puzzleId(tileId, entry.date!) &&
        entry.date! >= weekStart &&
        entry.date! <= date,
    )
    .sort((a, b) => b.date!.localeCompare(a.date!));
  for (const entry of candidates) {
    const parsed = puzzleSchema.safeParse(entry);
    if (!parsed.success) continue;
    const record = parsed.data;
    const wasWeekly = record.weekly ?? (weekly && record.date === weekStart);
    if (record.date === date) return record;
    if (
      !wasWeekly ||
      (!past && !weekly) ||
      (resetDate && record.date < resetDate && resetDate <= date)
    ) {
      return undefined;
    }
    return record;
  }
}

/** Completed dates in the local copy; dates are retained indefinitely. */
export function readLocalCompletedPuzzleDates(): string[] {
  const raw = readRawPuzzleRecords();
  if (raw === completedDatesRaw) {
    return completedDatesSnapshot;
  }
  completedDatesRaw = raw;
  try {
    const value: unknown = JSON.parse(raw ?? "null")?.completedPuzzleDates;
    completedDatesSnapshot = Array.isArray(value)
      ? value.filter(
          (date): date is string =>
            typeof date === "string" && DATE_PATTERN.test(date),
        )
      : [];
  } catch {
    completedDatesSnapshot = [];
  }
  return completedDatesSnapshot;
}

function absoluteUrl(url: string) {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return undefined;
  }
}

/** A save taken before the board was sized has a zero scale and can't be restored. */
function hasValidScale(parsed: { base?: unknown }) {
  const width = Array.isArray(parsed.base) ? parsed.base[2] : undefined;
  return typeof width === "number" && width > 0;
}

/** Library save data must be for the expected image. */
function isSavedDataForImage(saved: unknown, imageUrl: string) {
  if (typeof saved !== "string") {
    return false;
  }

  try {
    const parsed = JSON.parse(saved);
    return (
      typeof parsed?.src === "string" &&
      parsed.src === absoluteUrl(imageUrl) &&
      hasValidScale(parsed)
    );
  } catch {
    return false;
  }
}

function validUpdateTime(value: unknown) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : undefined;
}

/**
 * Find a tile's puzzle for a day in the raw stored data, returning it only if
 * it matches the expected image and settings.
 */
export function parsePuzzleRecord(
  raw: string | null | undefined,
  tileId: string,
  key: PuzzleKey,
): PuzzleRecord | undefined {
  const id = puzzleId(tileId, key.date);
  const record = parseStore(raw).find((entry) => entry.id === id);
  if (!record) {
    return undefined;
  }

  if (
    record.date !== key.date ||
    record.imageUrl !== key.imageUrl ||
    record.numPieces !== key.numPieces ||
    (record.allowRotation ?? false) !== key.allowRotation
  ) {
    return undefined;
  }

  return {
    ...key,
    saved: isSavedDataForImage(record.saved, key.imageUrl)
      ? record.saved
      : undefined,
    solved: record.solved === true,
    unlockedFraction:
      typeof record.unlockedFraction === "number" &&
      record.unlockedFraction >= 0 &&
      record.unlockedFraction <= 1
        ? record.unlockedFraction
        : undefined,
    updateTime: validUpdateTime(record.updateTime),
  };
}

/** The raw stored puzzles for all tiles; pass to `parsePuzzleRecord`. */
export function readRawPuzzleRecords(): string | null {
  try {
    return localStorage.getItem(PUZZLE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function notifyChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Replace (or, with no record, remove) a puzzle, dropping expired ones. */
function writePuzzle(id: string, record?: PuzzleRecord) {
  try {
    const completedPuzzleDates = [...readLocalCompletedPuzzleDates()];
    if (record?.solved && !completedPuzzleDates.includes(record.date)) {
      completedPuzzleDates.push(record.date);
    }
    const puzzles = parseStore(readRawPuzzleRecords())
      .filter((entry) => entry.id !== id)
      .flatMap((entry) => retainPuzzle(entry));
    if (record) {
      puzzles.push({ ...record, id });
    }
    localStorage.setItem(
      PUZZLE_STORAGE_KEY,
      JSON.stringify({ puzzles, completedPuzzleDates }),
    );
  } catch {
    // Storage full or unavailable; the puzzle still works for this session
  }
  notifyChange();
}

export function savePuzzleRecord(tileId: string, record: PuzzleRecord) {
  writePuzzle(puzzleId(tileId, record.date), record);
}

export function clearPuzzleRecord(tileId: string, date: string) {
  writePuzzle(puzzleId(tileId, date));
}

/** The puzzles in localStorage that are valid to keep in settings. */
export function readLocalPuzzles(): StoredPuzzle[] {
  const puzzles: StoredPuzzle[] = [];
  for (const entry of parseStore(readRawPuzzleRecords())) {
    const parsed = puzzleSchema.safeParse(entry);
    if (parsed.success) {
      puzzles.push(parsed.data);
    }
  }
  return puzzles;
}

export function writeLocalPuzzles(
  puzzles: StoredPuzzle[],
  completedPuzzleDates?: string[],
) {
  try {
    localStorage.setItem(
      PUZZLE_STORAGE_KEY,
      JSON.stringify({
        puzzles,
        completedPuzzleDates: [
          ...new Set([
            ...(completedPuzzleDates ?? readLocalCompletedPuzzleDates()),
            ...puzzles
              .filter((puzzle) => puzzle.solved)
              .map((puzzle) => puzzle.date),
          ]),
        ],
      }),
    );
  } catch {
    // Storage full or unavailable; settings still hold the puzzles
  }
  notifyChange();
}

/** Keep the image and settings of solved puzzles after the layout expires. */
function retainPuzzle<T extends LocalPuzzle>(puzzle: T): T[] {
  if (
    isPuzzleDateAvailable(
      puzzle.date!,
      dayjs().subtract(WEEKLY_PUZZLE_EXTRA_DAYS, "day"),
    )
  ) {
    return [puzzle];
  }
  if (!puzzle.solved) return [];
  return [
    puzzle.saved === undefined ? puzzle : { ...puzzle, saved: undefined },
  ];
}

/** Newer last move first; a puzzle that was never touched is the oldest. */
function compareUpdateTime(a: StoredPuzzle, b: StoredPuzzle) {
  const aTime = a.updateTime ? Date.parse(a.updateTime) : 0;
  const bTime = b.updateTime ? Date.parse(b.updateTime) : 0;
  return (
    aTime - bTime ||
    (a.unlockedFraction ?? -1) - (b.unlockedFraction ?? -1) ||
    Number(a.weekly !== undefined) - Number(b.weekly !== undefined)
  );
}

/**
 * Reconcile puzzles in localStorage with those in settings: for each puzzle
 * the one with the later `updateTime` wins (ties change nothing). Expired
 * puzzles are dropped. Each result is set only if that side needs to change.
 */
export function mergePuzzles(
  local: StoredPuzzle[],
  remote: StoredPuzzle[],
): { local?: StoredPuzzle[]; remote?: StoredPuzzle[] } {
  const retainedLocal = local.flatMap((entry) => retainPuzzle(entry));
  const retainedRemote = remote.flatMap((entry) => retainPuzzle(entry));
  const localById = new Map(retainedLocal.map((puzzle) => [puzzle.id, puzzle]));
  const remoteById = new Map(
    retainedRemote.map((puzzle) => [puzzle.id, puzzle]),
  );
  const localOut: StoredPuzzle[] = [];
  const remoteOut: StoredPuzzle[] = [];
  let localChanged =
    local.length !== retainedLocal.length ||
    local.some((p, i) => p !== retainedLocal[i]);
  let remoteChanged =
    remote.length !== retainedRemote.length ||
    remote.some((p, i) => p !== retainedRemote[i]);

  for (const id of new Set([...localById.keys(), ...remoteById.keys()])) {
    const l = localById.get(id);
    const r = remoteById.get(id);

    const order = l && r ? compareUpdateTime(l, r) : l ? 1 : -1;
    if (order > 0) {
      localOut.push(l!);
      remoteOut.push(l!);
      remoteChanged = true;
    } else if (order < 0) {
      localOut.push(r!);
      remoteOut.push(r!);
      localChanged = true;
    } else {
      localOut.push(l!);
      remoteOut.push(r!);
    }
  }

  return {
    local: localChanged ? localOut : undefined,
    remote: remoteChanged ? remoteOut : undefined,
  };
}

/** Subscribe to puzzle record changes from this tab and other tabs. */
export function subscribePuzzleRecords(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function pieceKey(kx: number, ky: number) {
  return `${kx},${ky}`;
}

/**
 * Pieces available to play, unlocked in a random order seeded by `seed`
 * (e.g. the date) so the order is stable as progress increases. At least
 * one piece is always available.
 */
export function unlockedPieceKeys(
  nx: number,
  ny: number,
  fraction: number,
  seed: string,
): Set<string> {
  const keys: string[] = [];
  for (let ky = 0; ky < ny; ky++) {
    for (let kx = 0; kx < nx; kx++) {
      keys.push(pieceKey(kx, ky));
    }
  }

  const count =
    fraction >= 1
      ? keys.length
      : Math.max(1, Math.floor(Math.max(0, fraction) * keys.length));
  return new Set(Chance(seed).shuffle(keys).slice(0, count));
}

/** Whether a library save is usable (the board had a size when it was taken). */
export function isUsableSave(saved: string) {
  try {
    return hasValidScale(JSON.parse(saved));
  } catch {
    return false;
  }
}

export interface PuzzleLayoutPiece {
  kx: number;
  ky: number;
  /**
   * Top-left of this piece's cell in the saved game's coordinates, as if it
   * were not turned. It is turned by `rotation` about the cell's center.
   */
  x: number;
  y: number;
  /** Quarter turns clockwise (0 to 3) */
  rotation: number;
}

/** Turns a point (relative to the center) by quarter turns clockwise, y down. */
function rotateClockwise(u: number, v: number, quarterTurns: number) {
  switch (quarterTurns) {
    case 1:
      return { u: -v, v: u };
    case 2:
      return { u: -u, v: -v };
    case 3:
      return { u: v, v: -u };
    default:
      return { u, v };
  }
}

export interface PuzzleLayout {
  nx: number;
  ny: number;
  /** Size of one piece cell in the saved game's coordinates. */
  cellWidth: number;
  cellHeight: number;
  /** The library's shape seed, from which piece outlines are derived */
  seed: string;
  shapeType: number;
  pieces: PuzzleLayoutPiece[];
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Where each piece currently sits in a library save. Each poly piece (a group
 * of merged pieces) is saved as [x, y, (rotation,) kx, ky, kx, ky, ...] where
 * x, y is the top-left of its canvas, which extends half a cell beyond the
 * pieces' bounding box.
 */
export function parsePuzzleLayout(
  saved: string | undefined,
): PuzzleLayout | undefined {
  if (!saved) {
    return undefined;
  }

  let base: unknown;
  try {
    base = JSON.parse(saved)?.base;
  } catch {
    return undefined;
  }

  if (!Array.isArray(base)) {
    return undefined;
  }

  const [
    nx,
    ny,
    width,
    seed,
    rotationAllowed,
    shapeType,
    imageWidth,
    imageHeight,
    groups,
  ] = base;
  if (
    ![nx, ny, width, imageWidth, imageHeight].every(isNumber) ||
    nx < 1 ||
    ny < 1 ||
    imageWidth < 1 ||
    !Array.isArray(groups)
  ) {
    return undefined;
  }

  const cellWidth = width / nx;
  const cellHeight = (width * (imageHeight / imageWidth)) / ny;
  const coordsStart = rotationAllowed ? 3 : 2;
  const pieces: PuzzleLayoutPiece[] = [];

  for (const group of groups) {
    if (!Array.isArray(group) || !group.every(isNumber)) {
      return undefined;
    }

    const [x, y] = group;
    const rotation = rotationAllowed ? ((group[2] % 4) + 4) % 4 : 0;
    const coords = group.slice(coordsStart);
    let minKx = Infinity;
    let minKy = Infinity;
    let maxKx = -Infinity;
    let maxKy = -Infinity;
    for (let i = 0; i + 1 < coords.length; i += 2) {
      minKx = Math.min(minKx, coords[i]);
      minKy = Math.min(minKy, coords[i + 1]);
      maxKx = Math.max(maxKx, coords[i]);
      maxKy = Math.max(maxKy, coords[i + 1]);
    }

    // The canvas is turned about its center, so the whole group swings around it
    const centerX = x + ((maxKx - minKx + 2) * cellWidth) / 2;
    const centerY = y + ((maxKy - minKy + 2) * cellHeight) / 2;

    for (let i = 0; i + 1 < coords.length; i += 2) {
      const unrotatedX = x + (coords[i] - minKx + 0.5) * cellWidth;
      const unrotatedY = y + (coords[i + 1] - minKy + 0.5) * cellHeight;
      const { u, v } = rotateClockwise(
        unrotatedX + cellWidth / 2 - centerX,
        unrotatedY + cellHeight / 2 - centerY,
        rotation,
      );
      // x, y is where the cell would sit unturned if its center were here
      pieces.push({
        kx: coords[i],
        ky: coords[i + 1],
        x: centerX + u - cellWidth / 2,
        y: centerY + v - cellHeight / 2,
        rotation,
      });
    }
  }

  return pieces.length > 0
    ? {
        nx,
        ny,
        cellWidth,
        cellHeight,
        seed: String(seed ?? ""),
        shapeType: isNumber(shapeType) ? shapeType : 0,
        pieces,
      }
    : undefined;
}
