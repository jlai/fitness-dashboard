import {
  Alert,
  CircularProgress,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Tab,
  Tabs,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import {
  CheckboxElement,
  FormContainer,
  SelectElement,
} from "react-hook-form-mui";
import dayjs from "dayjs";
import { useWatch } from "react-hook-form";
import { atom, useAtomValue, useSetAtom } from "jotai";
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { formatAsDate } from "@/api/datetime";
import { useSelectedDay } from "@/app/(dashboard)/state";
import { FormRow, FormRows } from "@/components/forms/form-row";
import { showSuccessToast } from "@/components/toast";
import { useUnits } from "@/config/units";
import { PUZZLE_IMAGE_METADATA_URL, PUZZLE_IMAGE_URL } from "@/config";
import { resolveTileGoalId } from "@/flex-goals/built-in";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalLabel } from "@/flex-goals/units";
import { allFlexGoalsAtom } from "@/storage/flex-goals";
import { removeSavedPuzzlesAtom, syncPuzzlesAtom } from "@/storage/puzzles";
import { logError } from "@/utils/log-error";

import {
  FlexGoalsHelperText,
  useFlexGoal,
  useFlexGoalOptions,
  WithFlexGoalProgress,
} from "./flex-goal-progress";
import { PuzzleBoard, type PuzzlePieceCounts } from "./puzzle/puzzle-board";
import { createPieceOutlines } from "./puzzle/puzzle-shapes";
import {
  clearPuzzleRecord,
  findPuzzleForDay,
  savePuzzleRecord,
  isPuzzleDateAvailable,
  MAX_PUZZLE_AGE_DAYS,
  parsePuzzleLayout,
  parsePuzzleRecord,
  pieceKey,
  readLocalCompletedPuzzleDates,
  readLocalPuzzles,
  writeLocalPuzzles,
  readRawPuzzleRecords,
  subscribePuzzleRecords,
  unlockedPieceKeys,
  type PuzzleKey,
  type PuzzleLayout,
} from "./puzzle/puzzle-state";
import { RenderDialogContentProps, TileWithDialog } from "./tile-with-dialog";
import { useTileData, useTileSettings } from "./tile";

interface JigsawPuzzleTileSettings {
  puzzlePieces?: number;
  puzzleResetDate?: string;
  /** Flex Goal id (or "none"); pieces unlock with progress toward it */
  puzzleGoal?: string;
  /** Pieces start rotated; click a piece to turn it */
  puzzleRotation?: boolean;
}

const DEFAULT_SETTINGS: JigsawPuzzleTileSettings = {
  puzzlePieces: 20,
  puzzleGoal: "none",
  puzzleRotation: false,
};

const PUZZLE_PIECE_OPTIONS = [12, 20, 35, 50, 80, 100].map((count) => ({
  id: count,
  label: `About ${count} pieces`,
}));

const NO_PUZZLE_GOAL_OPTION = {
  id: "none",
  label: "None (all pieces available)",
};

/** Only daily and weekly goals can unlock pieces. */
function isPuzzleGoal(goal: FlexGoal) {
  return goal.period === "daily" || goal.period === "weekly";
}

function usePuzzleGoalOptions() {
  const goals = useAtomValue(allFlexGoalsAtom);
  const options = useFlexGoalOptions();
  return useMemo(() => {
    const allowed = new Set(goals.filter(isPuzzleGoal).map((goal) => goal.id));
    return [
      NO_PUZZLE_GOAL_OPTION,
      ...options.filter((option) => allowed.has(option.id)),
    ];
  }, [goals, options]);
}

/**
 * The tile's unlock goal, or undefined for none. A goal that is missing or is
 * no longer daily or weekly is ignored.
 */
function usePuzzleGoalId(settings: JigsawPuzzleTileSettings) {
  const goalId = resolveTileGoalId(settings.puzzleGoal);
  const goal = useFlexGoal(goalId);
  return goal && isPuzzleGoal(goal) ? goalId : undefined;
}

function usePuzzleDay(settings: JigsawPuzzleTileSettings) {
  const { id } = useTileData();
  const selectedDay = useSelectedDay();
  const date = formatAsDate(selectedDay);
  const weekStart = formatAsDate(selectedDay.startOf("week"));
  const past = selectedDay.isBefore(dayjs(), "day");
  const goalId = usePuzzleGoalId(settings);
  const weekly = useFlexGoal(goalId)?.period === "weekly";
  const raw = useSyncExternalStore(
    subscribePuzzleRecords,
    readRawPuzzleRecords,
    () => null,
  );
  const stored = useMemo(
    () =>
      findPuzzleForDay(
        raw,
        id,
        date,
        weekStart,
        weekly,
        past,
        settings.puzzleResetDate,
      ),
    [raw, id, date, weekStart, weekly, past, settings.puzzleResetDate],
  );
  const locked = stored !== undefined && (past || stored.solved === true);
  const boardWeekly = locked
    ? (stored?.weekly ?? (weekly && stored?.date === weekStart))
    : weekly;
  const numPieces = locked ? stored.numPieces : (settings.puzzlePieces ?? 20);
  const allowRotation = locked
    ? (stored.allowRotation ?? false)
    : (settings.puzzleRotation ?? false);
  let imageDate =
    boardWeekly && (stored || isPuzzleDateAvailable(date)) ? weekStart : date;
  // Older weekly boards used the viewed day's image. Recover its configured
  // image and credit URLs without making requests to URLs from storage.
  if (
    stored &&
    (locked || boardWeekly) &&
    dateUrl(PUZZLE_IMAGE_URL, imageDate) !== stored.imageUrl
  ) {
    for (let offset = 0; offset < 7; offset++) {
      const candidate = formatAsDate(
        selectedDay.startOf("week").add(offset, "day"),
      );
      if (dateUrl(PUZZLE_IMAGE_URL, candidate) === stored.imageUrl) {
        imageDate = candidate;
        break;
      }
    }
  }
  const imageUrl = dateUrl(PUZZLE_IMAGE_URL, imageDate);
  const puzzleKey = useMemo(
    () =>
      imageUrl
        ? { date, imageUrl, numPieces, allowRotation, weekly: boardWeekly }
        : undefined,
    [date, imageUrl, numPieces, allowRotation, boardWeekly],
  );
  const record = useMemo(
    () =>
      stored && puzzleKey
        ? parsePuzzleRecord(raw, id, { ...puzzleKey, date: stored.date })
        : undefined,
    [raw, stored, id, puzzleKey],
  );
  return {
    date,
    puzzleKey,
    record,
    historical: past && stored !== undefined,
    storedWeekly: stored?.weekly,
    imageDate,
    goalId,
    locked,
    seed: boardWeekly ? weekStart : date,
  };
}

type PuzzleDay = ReturnType<typeof usePuzzleDay>;

/** Whether the viewed day is recent enough to play (even if the puzzle started earlier). */
function usePuzzleAvailability() {
  const selectedDay = useSelectedDay();
  const date = formatAsDate(selectedDay);
  const completedDates = useSyncExternalStore(
    subscribePuzzleRecords,
    readLocalCompletedPuzzleDates,
    () => [],
  );
  const oldCompleted =
    !isPuzzleDateAvailable(date) && completedDates.includes(date);
  return {
    available: isPuzzleDateAvailable(date) || oldCompleted,
    oldCompleted,
  };
}

interface PuzzleImageData {
  url: string;
  credit?: string;
  sourceUrl?: string;
}

function dateUrl(template: string | undefined, date: string) {
  if (!template) return undefined;
  const [year, month, day] = date.split("-");
  return template
    .replaceAll("{year}", year)
    .replaceAll("{month}", month)
    .replaceAll("{day}", day);
}

function safeSourceUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function loadPuzzleImage(date: string): Promise<PuzzleImageData> {
  const url = dateUrl(PUZZLE_IMAGE_URL, date);
  if (!url) throw new Error("Puzzle image URL is not configured");
  const imageResponse = await fetch(url, {
    method: "GET",
    credentials: "omit",
  });
  if (imageResponse.status === 404) throw new PuzzleNotAvailableError();
  if (!imageResponse.ok) throw new Error("Unable to load puzzle image");
  await imageResponse.body?.cancel();

  const metadataUrl = dateUrl(PUZZLE_IMAGE_METADATA_URL, date);
  if (!metadataUrl) return { url };
  const metadataResponse = await fetch(metadataUrl, { credentials: "omit" });
  if (metadataResponse.status === 404) throw new PuzzleNotAvailableError();
  if (!metadataResponse.ok) {
    throw new Error("Unable to load puzzle image metadata");
  }
  const metadata: unknown = await metadataResponse.json();
  if (!metadata || typeof metadata !== "object") return { url };
  const { credit, sourceUrl } = metadata as Record<string, unknown>;
  return {
    url,
    credit: typeof credit === "string" ? credit : undefined,
    sourceUrl: safeSourceUrl(sourceUrl) ? sourceUrl : undefined,
  };
}

class PuzzleNotAvailableError extends Error {}

/** The puzzle image and attribution for the viewed date. */
function useTileImage(date: string) {
  const query = useQuery({
    queryKey: [
      "puzzleImage",
      date,
      PUZZLE_IMAGE_URL,
      PUZZLE_IMAGE_METADATA_URL,
    ],
    queryFn: () => loadPuzzleImage(date),
    enabled: Boolean(PUZZLE_IMAGE_URL),
    staleTime: Infinity,
  });
  return {
    image: query.data,
    isLoading: query.isLoading,
    isNotAvailable: query.error instanceof PuzzleNotAvailableError,
  };
}

/** Sync puzzles between localStorage and settings, returning a function to do so. */
function useSyncPuzzles() {
  const sync = useSetAtom(syncPuzzlesAtom);
  return React.useCallback(() => {
    return sync().catch((error: unknown) =>
      logError("Unable to sync puzzles with settings", error),
    );
  }, [sync]);
}

/**
 * Syncs when the tile loads so the newest puzzle progress, from this browser
 * or from settings, is what the tile and dialog start from.
 */
function useSyncPuzzlesOnLoad() {
  const sync = useSyncPuzzles();
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void sync().finally(() => {
      if (!cancelled) {
        setSynced(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sync]);
  return synced;
}

/**
 * Share of puzzle pieces unlocked (0 to 1) based on progress toward the Flex
 * Goal for the period containing the viewed day. Without a goal, or if the
 * goal no longer exists, all pieces are available.
 */
function WithUnlockedFraction({
  goalId,
  minFraction = 0,
  locked = false,
  children,
}: {
  goalId: string | undefined;
  /** Pieces already unlocked for this puzzle stay unlocked */
  minFraction?: number;
  locked?: boolean;
  children: (fraction: number, goal: FlexGoal | undefined) => React.ReactNode;
}) {
  const day = useSelectedDay();

  if (locked) return children(minFraction, undefined);
  return (
    <WithFlexGoalProgress goalId={goalId} day={day}>
      {(progress, goal) =>
        children(Math.max(progress ?? 1, goal ? minFraction : 0), goal)
      }
    </WithFlexGoalProgress>
  );
}

const EMPTY_PUZZLE_MESSAGES = {
  unavailable: "Puzzle is not available for this date",
};

function EmptyPuzzle({
  status,
}: {
  status: keyof typeof EMPTY_PUZZLE_MESSAGES;
}) {
  const message = EMPTY_PUZZLE_MESSAGES[status];

  return (
    <Typography
      component="div"
      className="flex size-full items-center justify-center p-4 text-center"
    >
      {message}
    </Typography>
  );
}

function PuzzleTooOld() {
  return (
    <Typography
      component="div"
      className="flex size-full items-center justify-center p-4 text-center"
    >
      Puzzles are only available for the last {MAX_PUZZLE_AGE_DAYS} days
    </Typography>
  );
}

function PuzzleImage({
  image,
  fit = "cover",
}: {
  image: PuzzleImageData;
  /** "cover" fills and centers, cropping the edges; "contain" shows it all */
  fit?: "cover" | "contain";
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt="Jigsaw puzzle image"
      referrerPolicy="no-referrer"
      className={`size-full rounded object-center ${fit === "cover" ? "object-cover" : "object-contain"}`}
    />
  );
}

/** Set while a puzzle dialog is open, so tiles don't start a puzzle behind it. */
const puzzleDialogOpenAtom = atom(false);

const noop = () => {};

/**
 * Starts the day's puzzle without the dialog being opened, so the tile can
 * show it. The board is laid out off-screen at about the size of the dialog's
 * board: the library sizes the pieces to the container and keeps that size in
 * its save. It saves the starting layout, which ends the need for this.
 */
function PuzzleAutoStart({
  puzzleKey,
  fraction,
}: {
  puzzleKey: PuzzleKey;
  fraction: number;
}) {
  const { id } = useTileData();
  return (
    <div
      aria-hidden
      className="pointer-events-none invisible fixed -left-[10000px] top-0"
      style={{ width: "min(1152px, calc(100vw - 48px))", height: "70vh" }}
    >
      <PuzzleBoard
        tileId={id}
        puzzleKey={puzzleKey}
        unlockedFraction={fraction}
        onSolved={noop}
        onPieceCounts={noop}
      />
    </div>
  );
}

/** Before the puzzle is started, keep the tile generic and hide its image. */
function PuzzleNotStarted() {
  const [showSpinner, setShowSpinner] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setShowSpinner(true), 500);
    return () => window.clearTimeout(timeout);
  }, []);

  return (
    <div className="flex size-full items-center justify-center">
      {showSpinner && (
        <CircularProgress size={24} aria-label="Puzzle preview initializing" />
      )}
    </div>
  );
}

const LAYOUT_CANVAS_SIZE = 600;

/** Piece tabs reach this far (in cells) beyond the piece's square. */
const TAB_MARGIN = 0.4;

/** Bounds of the placed pieces, so the layout can be scaled to fit the tile. */
function layoutBounds(layout: PuzzleLayout, pieces: PuzzleLayout["pieces"]) {
  // Half the piece's extent including tabs; sideways pieces swap width and height
  const reachX = (0.5 + TAB_MARGIN) * layout.cellWidth;
  const reachY = (0.5 + TAB_MARGIN) * layout.cellHeight;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const piece of pieces) {
    const sideways = piece.rotation % 2 === 1;
    const halfWidth = sideways ? reachY : reachX;
    const halfHeight = sideways ? reachX : reachY;
    const centerX = piece.x + layout.cellWidth / 2;
    const centerY = piece.y + layout.cellHeight / 2;
    minX = Math.min(minX, centerX - halfWidth);
    minY = Math.min(minY, centerY - halfHeight);
    maxX = Math.max(maxX, centerX + halfWidth);
    maxY = Math.max(maxY, centerY + halfHeight);
  }
  return { minX, minY, width: maxX - minX, height: maxY - minY };
}

/** Draws one piece clipped to its jigsaw outline (or its cell if unknown). */
function drawPiece(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  layout: PuzzleLayout,
  piece: PuzzleLayout["pieces"][number],
  outline: Path2D | undefined,
  dest: { x: number; y: number; width: number; height: number },
) {
  // Pieces turn about the center of their cell
  const angle = (piece.rotation * Math.PI) / 2;

  if (!outline) {
    ctx.save();
    ctx.translate(dest.x + dest.width / 2, dest.y + dest.height / 2);
    ctx.rotate(angle);
    ctx.drawImage(
      img,
      (piece.kx * img.naturalWidth) / layout.nx,
      (piece.ky * img.naturalHeight) / layout.ny,
      img.naturalWidth / layout.nx,
      img.naturalHeight / layout.ny,
      -dest.width / 2,
      -dest.height / 2,
      dest.width,
      dest.height,
    );
    ctx.restore();
    return;
  }

  // Work in cell units: the piece's cell center maps to its destination's
  // center and the whole image is laid out nx by ny cells behind it.
  const sx = dest.width;
  const sy = dest.height;
  ctx.save();
  ctx.translate(dest.x + sx / 2, dest.y + sy / 2);
  ctx.rotate(angle);
  ctx.scale(sx, sy);
  ctx.translate(-(piece.kx + 0.5), -(piece.ky + 0.5));
  ctx.clip(outline);
  ctx.drawImage(img, 0, 0, layout.nx, layout.ny);
  ctx.lineWidth = 1.5 / Math.min(sx, sy);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
  ctx.stroke(outline);
  ctx.restore();
}

/** Draws each unlocked piece with its jigsaw outline where it currently sits. */
function drawLayout(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  layout: PuzzleLayout,
  unlocked: Set<string>,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const pieces = layout.pieces.filter((piece) =>
    unlocked.has(pieceKey(piece.kx, piece.ky)),
  );
  if (pieces.length === 0) {
    return;
  }

  const bounds = layoutBounds(layout, pieces);
  const fitScale = Math.min(
    canvas.width / bounds.width,
    canvas.height / bounds.height,
  );
  // Keep a sparse preview proportional to how much of the puzzle is
  // unlocked. In particular, fitting one isolated piece to the canvas makes
  // it look like a full image, so cap its size at roughly one fifth of the
  // tile. As more pieces unlock, let the preview grow naturally.
  const coverage = Math.max(
    0.2,
    Math.sqrt(pieces.length / (layout.nx * layout.ny)),
  );
  const maxScale =
    (Math.min(canvas.width, canvas.height) * coverage) /
    Math.max(bounds.width, bounds.height);
  const scale = Math.min(fitScale, maxScale);
  const offsetX = (canvas.width - bounds.width * scale) / 2;
  const offsetY = (canvas.height - bounds.height * scale) / 2;
  const outlines = createPieceOutlines(
    layout.nx,
    layout.ny,
    layout.seed,
    layout.shapeType,
  );

  for (const piece of pieces) {
    drawPiece(
      ctx,
      img,
      layout,
      piece,
      outlines?.get(pieceKey(piece.kx, piece.ky)),
      {
        x: offsetX + (piece.x - bounds.minX) * scale,
        y: offsetY + (piece.y - bounds.minY) * scale,
        width: layout.cellWidth * scale,
        height: layout.cellHeight * scale,
      },
    );
  }
}

/** The puzzle as it is right now: pieces drawn where the player left them. */
function PuzzleLayoutCanvas({
  image,
  layout,
  unlockedFraction,
  seed,
}: {
  image: PuzzleImageData;
  layout: PuzzleLayout;
  unlockedFraction: number;
  seed: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      if (!cancelled) {
        drawLayout(
          canvas,
          img,
          layout,
          unlockedPieceKeys(layout.nx, layout.ny, unlockedFraction, seed),
        );
      }
    };
    img.src = image.url;
    return () => {
      cancelled = true;
    };
  }, [image.url, layout, unlockedFraction, seed]);

  return (
    <canvas
      ref={canvasRef}
      width={LAYOUT_CANVAS_SIZE}
      height={LAYOUT_CANVAS_SIZE}
      role="img"
      aria-label="Current jigsaw puzzle layout"
      className="size-full object-contain"
    />
  );
}

function PuzzleTileBody({
  day,
  image,
  fraction,
}: {
  day: PuzzleDay;
  image: PuzzleImageData;
  fraction: number;
}) {
  const { id } = useTileData();
  const { puzzleKey, record, seed } = day;
  const layout = useMemo(
    () => parsePuzzleLayout(record?.saved),
    [record?.saved],
  );
  const dialogOpen = useAtomValue(puzzleDialogOpenAtom);

  // Carry a weekly layout forward and remember progress seen on the dashboard,
  // including days when the player never opened the dialog.
  useEffect(() => {
    if (!puzzleKey || !record || dialogOpen) return;
    if (
      record.date === puzzleKey.date &&
      record.unlockedFraction === fraction &&
      day.storedWeekly === puzzleKey.weekly
    )
      return;
    const latest =
      parsePuzzleRecord(readRawPuzzleRecords(), id, puzzleKey) ?? record;
    savePuzzleRecord(id, {
      ...latest,
      ...puzzleKey,
      unlockedFraction: Math.max(latest.unlockedFraction ?? 0, fraction),
    });
  }, [id, puzzleKey, record, fraction, dialogOpen, day.storedWeekly]);

  return (
    <div className="relative size-full">
      {record?.solved ? (
        <PuzzleImage image={image} />
      ) : layout ? (
        <PuzzleLayoutCanvas
          image={image}
          layout={layout}
          unlockedFraction={fraction}
          seed={seed}
        />
      ) : (
        <PuzzleNotStarted />
      )}
      {puzzleKey && !record?.saved && !record?.solved && !dialogOpen && (
        <PuzzleAutoStart puzzleKey={puzzleKey} fraction={fraction} />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
        {record?.solved ? (
          <Chip color="success" label="Puzzle solved!" />
        ) : layout && (fraction < 1 || (!day.locked && day.goalId)) ? (
          <Typography
            variant="caption"
            color="text.secondary"
            className="rounded bg-background/70 px-2 py-1"
          >
            {unlockedPieceKeys(layout.nx, layout.ny, fraction, seed).size} of{" "}
            {layout.nx * layout.ny} pieces unlocked
          </Typography>
        ) : null}
      </div>
    </div>
  );
}

export default function JigsawPuzzleTileContent() {
  const [settings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const day = usePuzzleDay(settings);
  const { image, isLoading, isNotAvailable } = useTileImage(day.imageDate);
  const { available, oldCompleted } = usePuzzleAvailability();
  const synced = useSyncPuzzlesOnLoad();
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"));

  let content: React.ReactNode = isLoading ? (
    <PuzzleNotStarted />
  ) : isNotAvailable ? (
    <EmptyPuzzle status="unavailable" />
  ) : (
    <div className="size-full" />
  );
  if (!available || (oldCompleted && !isLoading && !image)) {
    content = <PuzzleTooOld />;
  } else if (image && synced) {
    content = oldCompleted ? (
      <PuzzleImage image={image} />
    ) : (
      <WithUnlockedFraction
        goalId={day.goalId}
        locked={day.locked}
        minFraction={day.record?.unlockedFraction ?? (day.locked ? 1 : 0)}
      >
        {(fraction) => (
          <PuzzleTileBody day={day} image={image} fraction={fraction} />
        )}
      </WithUnlockedFraction>
    );
  }

  return (
    <TileWithDialog
      dialogProps={{
        maxWidth: "lg",
        fullWidth: true,
        fullScreen: isSmallScreen,
      }}
      dialogComponent={PuzzleDialogContent}
    >
      {content}
    </TileWithDialog>
  );
}

function PuzzleStatus({
  goalId,
  counts,
  isToday,
}: {
  goalId: string | undefined;
  isToday: boolean;
  counts?: PuzzlePieceCounts;
}) {
  const goal = useFlexGoal(goalId);
  const units = useUnits();

  if (!counts || (!goal && counts.unlocked === counts.total)) {
    return null;
  }

  return (
    <Typography variant="body2" color="text.secondary">
      {counts.unlocked} of {counts.total} pieces unlocked
      {counts.unlocked < counts.total &&
        (isToday && goal
          ? ` · make progress on "${flexGoalLabel(goal, units)}" to unlock more`
          : " · try again tomorrow")}
    </Typography>
  );
}

type DialogTab = "puzzle" | "settings";

function PuzzleTab({
  image,
  puzzleKey,
  day,
  props,
}: {
  image: PuzzleImageData;
  puzzleKey: PuzzleKey;
  day: PuzzleDay;
  props: RenderDialogContentProps;
}) {
  const { id } = useTileData();
  const { record, locked } = day;
  const [counts, setCounts] = useState<PuzzlePieceCounts>();
  // Keep the board mounted after winning so the library's finish animation shows
  const [solvedThisSession, setSolvedThisSession] = useState(false);
  const goalId = locked ? undefined : day.goalId;
  const selectedDay = useSelectedDay();
  const isToday = selectedDay.isSame(dayjs(), "day");
  const periodEnd = puzzleKey.weekly ? selectedDay.endOf("week") : selectedDay;
  const failed =
    !record?.solved &&
    periodEnd.isBefore(dayjs(), "day") &&
    counts !== undefined &&
    counts.unlocked < counts.total;

  const showSolvedImage = record?.solved && !solvedThisSession;

  return (
    <>
      <DialogContent className="flex flex-col gap-2">
        {record?.solved ? (
          <Alert severity="success">You solved this puzzle!</Alert>
        ) : (
          <PuzzleStatus goalId={goalId} counts={counts} isToday={isToday} />
        )}
        <div className="h-[70vh] min-h-[300px] shrink-0 overflow-hidden rounded border border-solid border-gray-400">
          {showSolvedImage ? (
            <PuzzleImage image={image} fit="contain" />
          ) : (
            <WithUnlockedFraction
              goalId={goalId}
              locked={locked}
              minFraction={record?.unlockedFraction ?? (locked ? 1 : 0)}
            >
              {(fraction) => (
                <PuzzleBoard
                  tileId={id}
                  puzzleKey={puzzleKey}
                  unlockedFraction={fraction}
                  initialRecord={record}
                  onSolved={() => setSolvedThisSession(true)}
                  onPieceCounts={setCounts}
                />
              )}
            </WithUnlockedFraction>
          )}
        </div>
        {image.credit && (
          <Typography variant="caption" color="text.secondary" align="right">
            Image by{" "}
            {(record?.solved || failed) && image.sourceUrl ? (
              <Link
                href={image.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                color="inherit"
                underline="always"
              >
                {image.credit}
              </Link>
            ) : (
              image.credit
            )}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>{props.closeButton}</DialogActions>
    </>
  );
}

/** Calls onChange with the form's values whenever they change. */
function WatchSettings({
  onChange,
}: {
  onChange: (values: JigsawPuzzleTileSettings) => void;
}) {
  const values = useWatch() as JigsawPuzzleTileSettings;
  const { puzzlePieces, puzzleGoal, puzzleRotation } = values;
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    latest.current({ puzzlePieces, puzzleGoal, puzzleRotation });
  }, [puzzlePieces, puzzleGoal, puzzleRotation]);
  return null;
}

function SettingsTab({
  props,
  day,
}: {
  props: RenderDialogContentProps;
  day: PuzzleDay;
}) {
  const { id } = useTileData();
  const [settings, saveSettings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const removeSavedPuzzles = useSetAtom(removeSavedPuzzlesAtom);
  const touched = Boolean(day.record?.updateTime);
  const goalOptions = usePuzzleGoalOptions();
  // Fall back to no goal if the selected Flex Goal was deleted or isn't daily/weekly
  const puzzleGoal = resolveTileGoalId(settings.puzzleGoal) ?? "none";
  const defaultValues = {
    ...settings,
    puzzleGoal: goalOptions.some((option) => option.id === puzzleGoal)
      ? puzzleGoal
      : "none",
  };

  // What the form showed or last saved, to tell when a value really changed
  const applied = useRef<JigsawPuzzleTileSettings>(defaultValues);
  const goals = useAtomValue(allFlexGoalsAtom);

  const handleChange = (values: JigsawPuzzleTileSettings) => {
    if (day.historical) return;
    const previous = applied.current;
    if (
      values.puzzlePieces === previous.puzzlePieces &&
      values.puzzleGoal === previous.puzzleGoal &&
      Boolean(values.puzzleRotation) === Boolean(previous.puzzleRotation)
    ) {
      return;
    }
    applied.current = values;

    const startsNewPuzzle =
      values.puzzlePieces !== previous.puzzlePieces ||
      Boolean(values.puzzleRotation) !== Boolean(previous.puzzleRotation);
    const completed = day.record?.solved === true;
    if (
      completed &&
      day.record &&
      day.puzzleKey &&
      (day.record.date !== day.date || day.storedWeekly === undefined)
    ) {
      // Pin a carried-over weekly win to today before changing the defaults.
      savePuzzleRecord(id, { ...day.record, ...day.puzzleKey });
    }
    if (values.puzzleGoal !== previous.puzzleGoal) {
      // Legacy saves predate the weekly flag. Resolve their period while the
      // previous goal is still selected, before a cadence change hides them.
      const weekly = day.puzzleKey?.weekly === true;
      const puzzles = readLocalPuzzles();
      let changed = false;
      const updated = puzzles.map((puzzle) => {
        if (puzzle.id !== `${id}:${puzzle.date}`) return puzzle;
        if (!completed && !startsNewPuzzle && puzzle.date === day.date) {
          changed = true;
          return {
            ...puzzle,
            weekly:
              goals.find((goal) => goal.id === values.puzzleGoal)?.period ===
              "weekly",
            unlockedFraction:
              previous.puzzleGoal === "none" && !puzzle.solved
                ? 0
                : puzzle.unlockedFraction,
            updateTime: new Date().toISOString(),
          };
        }
        if (puzzle.weekly !== undefined) return puzzle;
        changed = true;
        return {
          ...puzzle,
          weekly:
            weekly &&
            dayjs(puzzle.date).startOf("week").isSame(puzzle.date, "day"),
        };
      });
      if (changed) writeLocalPuzzles(updated);
    }
    if (startsNewPuzzle && !completed) {
      clearPuzzleRecord(id, day.date);
      removeSavedPuzzles(id, day.date).catch((error: unknown) =>
        logError("Unable to remove puzzles from settings", error),
      );
      showSuccessToast("Puzzle reset");
    }
    saveSettings({
      ...settings,
      ...values,
      puzzleResetDate: completed
        ? formatAsDate(dayjs(day.date).add(1, "day"))
        : startsNewPuzzle
          ? day.date
          : settings.puzzleResetDate,
    });
  };

  return (
    <FormContainer defaultValues={defaultValues}>
      {!day.historical && <WatchSettings onChange={handleChange} />}
      <DialogContent>
        {day.historical ? (
          <Alert severity="info">
            Settings are locked for this day.{" "}
            {Math.round((day.record?.unlockedFraction ?? 1) * 100)}% of pieces
            unlocked.
          </Alert>
        ) : day.record?.solved ? (
          <Alert severity="info">
            Today&apos;s puzzle is complete. Settings changes apply starting
            tomorrow.
          </Alert>
        ) : (
          touched && (
            <Alert severity="warning" className="mt-2">
              Changing the number of pieces or random rotation starts a new
              puzzle for this day. Earlier days keep their progress.
            </Alert>
          )
        )}
        {day.historical ? (
          <Typography>
            About {day.record?.numPieces} pieces. Rotation{" "}
            {day.record?.allowRotation ? "on" : "off"}
          </Typography>
        ) : (
          <FormRows mt={2}>
            <FormRow alignItems="flex-start">
              <SelectElement
                name="puzzlePieces"
                label="Pieces"
                options={PUZZLE_PIECE_OPTIONS}
                className="min-w-[200px]"
              />
              <SelectElement
                name="puzzleGoal"
                label="Unlock pieces with goal"
                options={goalOptions}
                helperText={<FlexGoalsHelperText />}
                className="min-w-[250px]"
              />
            </FormRow>
            <FormRow>
              <CheckboxElement
                name="puzzleRotation"
                label="Randomize rotation (click to rotate pieces)"
              />
            </FormRow>
          </FormRows>
        )}
        <Typography
          variant="caption"
          color="text.secondary"
          className="mt-4 block"
        >
          Puzzle powered by{" "}
          <Link
            href="https://github.com/Raketten1963/jigsawpuzzlegame"
            target="_blank"
            rel="noopener noreferrer"
          >
            jigsawpuzzlegame
          </Link>{" "}
          by Raketten1963.
        </Typography>
      </DialogContent>
      <DialogActions>{props.closeButton}</DialogActions>
    </FormContainer>
  );
}

function PuzzleDialogContent(props: RenderDialogContentProps) {
  const [settings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const synced = useSyncPuzzlesOnLoad();
  const day = usePuzzleDay(settings);
  const { image, isLoading, isNotAvailable } = useTileImage(day.imageDate);
  const { oldCompleted, available } = usePuzzleAvailability();
  const { date } = day;
  const puzzleKey = available && !oldCompleted ? day.puzzleKey : undefined;
  const selectedDay = useSelectedDay();
  const setDialogOpen = useSetAtom(puzzleDialogOpenAtom);
  const syncPuzzles = useSyncPuzzles();
  useEffect(() => {
    setDialogOpen(true);
    return () => {
      setDialogOpen(false);
      // The board saves to localStorage as it unmounts; sync those moves to settings
      void syncPuzzles();
    };
  }, [setDialogOpen, syncPuzzles]);
  const [tab, setTab] = useState<DialogTab>("puzzle");
  // Without an image there is no puzzle to show
  const activeTab =
    image && (puzzleKey || oldCompleted)
      ? tab
      : isNotAvailable
        ? "puzzle"
        : "settings";

  if (!synced)
    return (
      <DialogContent>
        <PuzzleNotStarted />
      </DialogContent>
    );

  return (
    <>
      <DialogTitle>
        {selectedDay.isSame(dayjs(), "day")
          ? "Jigsaw puzzle"
          : `Jigsaw puzzle · ${dayjs(date).format("MMM D")}`}
      </DialogTitle>
      <Tabs
        value={activeTab}
        onChange={(_, value: DialogTab) => setTab(value)}
        className="px-6"
      >
        <Tab
          value="puzzle"
          label="Puzzle"
          disabled={
            (!image || (!puzzleKey && !oldCompleted)) && !isNotAvailable
          }
        />
        <Tab value="settings" label="Settings" />
      </Tabs>
      {activeTab === "puzzle" && isNotAvailable ? (
        <DialogContent>
          <Alert severity="error">Puzzle is not available for this date.</Alert>
        </DialogContent>
      ) : activeTab === "puzzle" && oldCompleted && !isLoading && !image ? (
        <DialogContent>
          <PuzzleTooOld />
        </DialogContent>
      ) : activeTab === "puzzle" && isLoading ? (
        <DialogContent>
          <PuzzleNotStarted />
        </DialogContent>
      ) : activeTab === "puzzle" && image && puzzleKey ? (
        <PuzzleTab
          image={image}
          puzzleKey={puzzleKey}
          key={date}
          day={day}
          props={props}
        />
      ) : activeTab === "puzzle" && image && oldCompleted ? (
        <DialogContent className="h-[70vh] min-h-[300px]">
          <PuzzleImage image={image} fit="contain" />
        </DialogContent>
      ) : oldCompleted && !day.record ? (
        <DialogContent>
          <Alert severity="info">
            Settings are locked for this completed puzzle.
          </Alert>
        </DialogContent>
      ) : (
        <SettingsTab key={date} props={props} day={day} />
      )}
    </>
  );
}
