"use client";

import type { JigsawPolyPiece, JigsawPuzzle } from "jigsawpuzzlegame";
import { useEffect, useRef } from "react";

import {
  isUsableSave,
  parsePuzzleRecord,
  pieceKey,
  readRawPuzzleRecords,
  savePuzzleRecord,
  unlockedPieceKeys,
  type PuzzleKey,
} from "./puzzle-state";

export interface PuzzlePieceCounts {
  unlocked: number;
  total: number;
}

/** Set on the board while loading; see the matching class in the markup */
const LOADING_CLASS = "puzzle-loading";

const lockedPieces = new WeakSet<JigsawPolyPiece>();
const patchedPieces = new WeakSet<JigsawPolyPiece>();

/**
 * Locked pieces are hidden, can't be picked up and can't be merged into.
 * The library has no API for this, so patch the piece instances.
 */
function patchPiece(pp: JigsawPolyPiece) {
  if (patchedPieces.has(pp)) {
    return;
  }

  const proto = Object.getPrototypeOf(pp) as JigsawPolyPiece;
  pp.isPointInPath = function (point) {
    return !lockedPieces.has(this) && proto.isPointInPath.call(this, point);
  };
  pp.ifNear = function (other) {
    return (
      !lockedPieces.has(this) &&
      !lockedPieces.has(other) &&
      proto.ifNear.call(this, other)
    );
  };
  patchedPieces.add(pp);
}

function applyPieceLocks(jigsaw: JigsawPuzzle, unlocked: Set<string>) {
  for (const pp of jigsaw.puzzle.polyPieces ?? []) {
    patchPiece(pp);

    // Merged pieces only ever contain unlocked pieces
    const locked = !pp.pieces.some((piece) =>
      unlocked.has(pieceKey(piece.kx, piece.ky)),
    );
    if (locked !== lockedPieces.has(pp)) {
      if (locked) {
        lockedPieces.add(pp);
      } else {
        lockedPieces.delete(pp);
      }
      pp.canvas.style.visibility = locked ? "hidden" : "";
    }
  }
}

/**
 * The library's default start only spreads pieces in the free margin around the
 * puzzle. Scatter them randomly over the whole container instead.
 */
function scatterPieces(jigsaw: JigsawPuzzle) {
  const { contWidth, contHeight, scalex, scaley, polyPieces } = jigsaw.puzzle;
  const maxX = Math.max(0, contWidth - 1.5 * scalex);
  const maxY = Math.max(0, contHeight - 1.5 * scaley);
  for (const pp of polyPieces ?? []) {
    pp.moveTo(
      -scalex / 2 + Math.random() * (maxX + scalex / 2),
      -scaley / 2 + Math.random() * (maxY + scaley / 2),
    );
  }
}

export function PuzzleBoard({
  tileId,
  puzzleKey,
  unlockedFraction,
  keepUnlocked,
  onSolved,
  onPieceCounts,
}: {
  tileId: string;
  puzzleKey: PuzzleKey;
  /** 0 to 1: share of pieces available, based on goal progress */
  unlockedFraction: number;
  /** Remember the most pieces unlocked, so they stay unlocked if goals change */
  keepUnlocked: boolean;
  onSolved: () => void;
  onPieceCounts: (counts: PuzzlePieceCounts) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Read from the animation loop so unlocking doesn't recreate the puzzle
  const latest = useRef({
    unlockedFraction,
    keepUnlocked,
    onSolved,
    onPieceCounts,
  });
  useEffect(() => {
    latest.current = {
      unlockedFraction,
      keepUnlocked,
      onSolved,
      onPieceCounts,
    };
  });

  const { date, imageUrl, numPieces, allowRotation } = puzzleKey;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;
    let jigsaw: JigsawPuzzle | undefined;
    let frameId: number | undefined;
    const key = { date, imageUrl, numPieces, allowRotation };
    const record = parsePuzzleRecord(readRawPuzzleRecords(), tileId, key);
    let bestFraction = record?.unlockedFraction ?? 0;
    // Only moves by the player change this
    let updateTime = record?.updateTime;

    const save = (solved = false, userInitiated = false) => {
      if (!jigsaw?.puzzle.polyPieces?.length) {
        return;
      }
      if (userInitiated) {
        updateTime = new Date().toISOString();
      }
      jigsaw.save((saved) => {
        if (isUsableSave(saved)) {
          savePuzzleRecord(tileId, {
            ...key,
            saved,
            solved,
            unlockedFraction: bestFraction || undefined,
            updateTime,
          });
        }
      });
    };

    // Save the starting layout so the dashboard tile has something to show
    let savedInitialLayout = Boolean(record?.saved);
    let lockCacheKey = "";
    let unlocked = new Set<string>();

    // The library briefly displays the full image before creating the pieces.
    // Hide the board and disable piece transitions until the layout has settled.
    container.classList.add(LOADING_CLASS);
    let settledFrames = 0;

    const lockLoop = () => {
      frameId = requestAnimationFrame(lockLoop);
      const { nx, ny } = jigsaw?.puzzle ?? {};
      if (!jigsaw?.playing || !nx || !ny) {
        return;
      }

      if (!savedInitialLayout && jigsaw.state >= 50) {
        savedInitialLayout = true;
        scatterPieces(jigsaw);
        save();
      }

      const goalFraction = latest.current.unlockedFraction;
      if (latest.current.keepUnlocked && goalFraction > bestFraction) {
        bestFraction = goalFraction;
        if (savedInitialLayout) {
          save();
        }
      }
      const fraction = Math.max(goalFraction, bestFraction);
      const cacheKey = `${nx}x${ny}:${fraction}`;
      if (cacheKey !== lockCacheKey) {
        lockCacheKey = cacheKey;
        unlocked = unlockedPieceKeys(nx, ny, fraction, date);
        latest.current.onPieceCounts({
          unlocked: unlocked.size,
          total: nx * ny,
        });
      }
      applyPieceLocks(jigsaw, unlocked);

      // Reveal only after scattering and applying locks.
      if (jigsaw.state >= 50 && settledFrames < 3 && ++settledFrames === 3) {
        container.classList.remove(LOADING_CLASS);
      }
    };

    void import("jigsawpuzzlegame").then(({ JigsawPuzzle }) => {
      if (cancelled) {
        return;
      }

      const instance = new JigsawPuzzle(container, {
        image: imageUrl,
        savedData: record?.saved ?? null,
        numPieces,
        allowRotation,
        onReady: () => {
          // Restored games start automatically; starting again would reshuffle
          if (!instance.restoredState) {
            instance.start();
          }
        },
        onChanged: () => save(false, true),
        onMerged: () => save(false, true),
        onWin: () => {
          save(true, true);
          latest.current.onSolved();
        },
      });
      jigsaw = instance;
      lockLoop();
    });

    return () => {
      cancelled = true;
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
      }
      if (jigsaw?.playing) {
        save();
      }
      jigsaw?.destroy();
    };
  }, [tileId, date, imageUrl, numPieces, allowRotation]);

  return (
    <div
      ref={containerRef}
      className="puzzle-loading relative size-full touch-none select-none overflow-hidden [&.puzzle-loading]:pointer-events-none [&.puzzle-loading]:opacity-0 [&.puzzle-loading_.polypiece]:!transition-none"
    />
  );
}
