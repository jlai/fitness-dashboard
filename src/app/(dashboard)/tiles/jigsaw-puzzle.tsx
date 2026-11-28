import {
  Alert,
  Button,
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
import { useUnits } from "@/config/units";
import { PUZZLE_IMAGE_METADATA_URL, PUZZLE_IMAGE_URL } from "@/config";
import { resolveTileGoalId } from "@/flex-goals/built-in";
import type { FlexGoal } from "@/flex-goals/types";
import { flexGoalLabel } from "@/flex-goals/units";
import { allFlexGoalsAtom } from "@/storage/flex-goals";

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
  isPuzzleDateAvailable,
  MAX_PUZZLE_AGE_DAYS,
  parsePuzzleLayout,
  parsePuzzleRecord,
  pieceKey,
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

/**
 * The puzzle's date (YYYY-MM-DD): the start of the unlock goal's period
 * containing the viewed day, so a weekly goal has one puzzle for the week.
 */
function usePuzzleDate() {
  const selectedDay = useSelectedDay();
  const [settings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const goal = useFlexGoal(usePuzzleGoalId(settings));
  const weekly = goal?.period === "weekly";
  return useMemo(
    () => formatAsDate(weekly ? selectedDay.startOf("week") : selectedDay),
    [selectedDay, weekly],
  );
}

/** Whether the viewed day is recent enough to play (even if the puzzle started earlier). */
function useIsPuzzleAvailable() {
  const selectedDay = useSelectedDay();
  return isPuzzleDateAvailable(formatAsDate(selectedDay));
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
function useTileImage() {
  const date = formatAsDate(useSelectedDay());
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

function usePuzzleKey(
  settings: JigsawPuzzleTileSettings,
  image: PuzzleImageData | undefined,
): PuzzleKey | undefined {
  const date = usePuzzleDate();
  const available = useIsPuzzleAvailable();
  const numPieces = settings.puzzlePieces ?? 20;
  const allowRotation = settings.puzzleRotation ?? false;
  return useMemo(
    () =>
      image && available
        ? { date, imageUrl: image.url, numPieces, allowRotation }
        : undefined,
    [date, available, image, numPieces, allowRotation],
  );
}

/** The viewed day's saved puzzle for this tile, kept in sync with localStorage. */
function usePuzzleRecord(puzzleKey: PuzzleKey | undefined) {
  const { id } = useTileData();
  const raw = useSyncExternalStore(
    subscribePuzzleRecords,
    readRawPuzzleRecords,
    () => null,
  );
  return useMemo(
    () => (puzzleKey ? parsePuzzleRecord(raw, id, puzzleKey) : undefined),
    [raw, id, puzzleKey],
  );
}

/**
 * Share of puzzle pieces unlocked (0 to 1) based on progress toward the Flex
 * Goal for the period containing the viewed day. Without a goal, or if the
 * goal no longer exists, all pieces are available.
 */
function WithUnlockedFraction({
  goalId,
  minFraction = 0,
  children,
}: {
  goalId: string | undefined;
  /** Pieces already unlocked for this puzzle stay unlocked */
  minFraction?: number;
  children: (fraction: number, goal: FlexGoal | undefined) => React.ReactNode;
}) {
  const day = useSelectedDay();

  return (
    <WithFlexGoalProgress goalId={goalId} day={day}>
      {(progress, goal) =>
        children(Math.max(progress ?? 1, goal ? minFraction : 0), goal)
      }
    </WithFlexGoalProgress>
  );
}

const EMPTY_PUZZLE_MESSAGES = {
  ready: "Click to start the puzzle",
  loading: "Loading…",
  "no-images": "Puzzle image URL is not configured",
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
  className = "",
}: {
  image: PuzzleImageData;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt="Jigsaw puzzle image"
      referrerPolicy="no-referrer"
      className={`size-full rounded object-cover ${className}`}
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
function PuzzleAutoStart({ puzzleKey }: { puzzleKey: PuzzleKey }) {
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
        unlockedFraction={1}
        keepUnlocked={false}
        restartKey={0}
        onSolved={noop}
        onPieceCounts={noop}
      />
    </div>
  );
}

/** Before the puzzle is started, keep the tile generic and hide its image. */
function PuzzleNotStarted() {
  return <EmptyPuzzle status="ready" />;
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
  const scale = Math.min(
    canvas.width / bounds.width,
    canvas.height / bounds.height,
  );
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

function PuzzleTileOverlay({
  solved,
  goalId,
  minFraction,
}: {
  solved: boolean;
  goalId: string | undefined;
  minFraction: number;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
      {solved ? (
        <Chip color="success" label="Puzzle solved" />
      ) : (
        <WithUnlockedFraction goalId={goalId} minFraction={minFraction}>
          {(fraction, goal) => (
            <Chip
              color="primary"
              label={
                goal
                  ? `Puzzle · ${Math.floor(fraction * 100)}% unlocked`
                  : "Puzzle"
              }
            />
          )}
        </WithUnlockedFraction>
      )}
    </div>
  );
}

function PuzzleTileBody({
  settings,
  image,
}: {
  settings: JigsawPuzzleTileSettings;
  image: PuzzleImageData;
}) {
  const puzzleKey = usePuzzleKey(settings, image);
  const record = usePuzzleRecord(puzzleKey);
  const layout = useMemo(() => parsePuzzleLayout(record?.saved), [record]);
  const goalId = usePuzzleGoalId(settings);
  const minFraction = record?.unlockedFraction ?? 0;
  const dialogOpen = useAtomValue(puzzleDialogOpenAtom);
  const needsStart = !record?.saved && !record?.solved;

  let content: React.ReactNode = <PuzzleNotStarted />;
  if (record?.solved) {
    content = <PuzzleImage image={image} />;
  } else if (layout) {
    content = (
      <WithUnlockedFraction goalId={goalId} minFraction={minFraction}>
        {(fraction) => (
          <PuzzleLayoutCanvas
            image={image}
            layout={layout}
            unlockedFraction={fraction}
            seed={puzzleKey?.date ?? ""}
          />
        )}
      </WithUnlockedFraction>
    );
  }

  return (
    <div className="relative size-full">
      {content}
      {puzzleKey && needsStart && !dialogOpen && (
        <PuzzleAutoStart puzzleKey={puzzleKey} />
      )}
      <PuzzleTileOverlay
        solved={Boolean(record?.solved)}
        goalId={goalId}
        minFraction={minFraction}
      />
    </div>
  );
}

export default function JigsawPuzzleTileContent() {
  const [settings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const { image, isLoading, isNotAvailable } = useTileImage();
  const available = useIsPuzzleAvailable();
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"));

  let content: React.ReactNode = (
    <EmptyPuzzle
      status={
        isLoading ? "loading" : isNotAvailable ? "unavailable" : "no-images"
      }
    />
  );
  if (!available) {
    content = <PuzzleTooOld />;
  } else if (image) {
    content = <PuzzleTileBody settings={settings} image={image} />;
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

  if (!counts || !goal) {
    return null;
  }

  return (
    <Typography variant="body2" color="text.secondary">
      {counts.unlocked} of {counts.total} pieces unlocked
      {counts.unlocked < counts.total &&
        (isToday
          ? ` · make progress on "${flexGoalLabel(goal, units)}" to unlock more`
          : " · try again tomorrow")}
    </Typography>
  );
}

type DialogTab = "puzzle" | "settings";

function PuzzleTab({
  image,
  puzzleKey,
  settings,
  props,
}: {
  image: PuzzleImageData;
  puzzleKey: PuzzleKey;
  settings: JigsawPuzzleTileSettings;
  props: RenderDialogContentProps;
}) {
  const { id } = useTileData();
  const record = usePuzzleRecord(puzzleKey);
  const [restartKey, setRestartKey] = useState(0);
  const [counts, setCounts] = useState<PuzzlePieceCounts>();
  // Keep the board mounted after winning so the library's finish animation shows
  const [solvedThisSession, setSolvedThisSession] = useState(false);
  const goalId = usePuzzleGoalId(settings);
  const selectedDay = useSelectedDay();
  const isToday = selectedDay.isSame(dayjs(), "day");

  const restart = () => {
    clearPuzzleRecord(id, puzzleKey.date);
    setSolvedThisSession(false);
    setCounts(undefined);
    setRestartKey((key) => key + 1);
  };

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
            <PuzzleImage image={image} />
          ) : (
            <WithUnlockedFraction goalId={goalId}>
              {(fraction) => (
                <PuzzleBoard
                  tileId={id}
                  puzzleKey={puzzleKey}
                  unlockedFraction={fraction}
                  keepUnlocked={goalId !== undefined}
                  restartKey={restartKey}
                  onSolved={() => setSolvedThisSession(true)}
                  onPieceCounts={setCounts}
                />
              )}
            </WithUnlockedFraction>
          )}
        </div>
        {image.credit && (
          <Typography variant="caption" color="text.secondary" align="right">
            {record?.solved && image.sourceUrl ? (
              <Link
                href={image.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                color="inherit"
              >
                {image.credit}
              </Link>
            ) : (
              image.credit
            )}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        {/* Past puzzles can't be restarted until they are finished */}
        {(isToday || record?.solved) && (
          <Button onClick={restart}>
            {record?.solved ? "Play again" : "Restart"}
          </Button>
        )}
        {props.closeButton}
      </DialogActions>
    </>
  );
}

function SettingsTab({
  props,
  onSaved,
}: {
  props: RenderDialogContentProps;
  onSaved: () => void;
}) {
  const [settings, saveSettings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const goalOptions = usePuzzleGoalOptions();
  // Fall back to no goal if the selected Flex Goal was deleted or isn't daily/weekly
  const puzzleGoal = resolveTileGoalId(settings.puzzleGoal) ?? "none";
  const defaultValues = {
    ...settings,
    puzzleGoal: goalOptions.some((option) => option.id === puzzleGoal)
      ? puzzleGoal
      : "none",
  };

  const handleSubmit = (values: JigsawPuzzleTileSettings) => {
    saveSettings(values);
    onSaved();
  };

  return (
    <FormContainer defaultValues={defaultValues} onSuccess={handleSubmit}>
      <DialogContent>
        <Alert severity="warning" className="mt-2">
          Changing the number of pieces or random rotation starts a new puzzle
          and discards your progress on the puzzle for the day you&apos;re
          viewing.
        </Alert>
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
              label="Random rotation (harder)"
            />
          </FormRow>
        </FormRows>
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
      <DialogActions>
        {props.closeButton}
        <Button type="submit">Save</Button>
      </DialogActions>
    </FormContainer>
  );
}

function PuzzleDialogContent(props: RenderDialogContentProps) {
  const [settings] =
    useTileSettings<JigsawPuzzleTileSettings>(DEFAULT_SETTINGS);
  const { image, isLoading, isNotAvailable } = useTileImage();
  const puzzleKey = usePuzzleKey(settings, image);
  const date = usePuzzleDate();
  const selectedDay = useSelectedDay();
  const setDialogOpen = useSetAtom(puzzleDialogOpenAtom);
  useEffect(() => {
    setDialogOpen(true);
    return () => setDialogOpen(false);
  }, [setDialogOpen]);
  const [tab, setTab] = useState<DialogTab>("puzzle");
  // Without an image there is no puzzle to show
  const activeTab =
    image && puzzleKey ? tab : isNotAvailable ? "puzzle" : "settings";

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
          disabled={(!image || !puzzleKey) && !isNotAvailable}
        />
        <Tab value="settings" label="Settings" />
      </Tabs>
      {activeTab === "puzzle" && isNotAvailable ? (
        <DialogContent>
          <Alert severity="error">Puzzle is not available for this date.</Alert>
        </DialogContent>
      ) : activeTab === "puzzle" && isLoading ? (
        <DialogContent>
          <EmptyPuzzle status="loading" />
        </DialogContent>
      ) : activeTab === "puzzle" && image && puzzleKey ? (
        <PuzzleTab
          image={image}
          puzzleKey={puzzleKey}
          settings={settings}
          props={props}
        />
      ) : (
        <SettingsTab props={props} onSaved={() => setTab("puzzle")} />
      )}
    </>
  );
}
