import dayjs from "dayjs";

import {
  clearPuzzleRecord,
  findPuzzleForDay,
  mergePuzzles,
  parsePuzzleLayout,
  parsePuzzleRecord,
  isPuzzleDateAvailable,
  puzzleId,
  PUZZLE_STORAGE_KEY,
  readRawPuzzleRecords,
  savePuzzleRecord,
  subscribePuzzleRecords,
  unlockedPieceKeys,
} from "@/app/(dashboard)/tiles/puzzle/puzzle-state";

const key = {
  date: "2026-11-26",
  imageUrl: "https://example.com/forest.jpg",
  numPieces: 20,
  allowRotation: false,
};

function storeWith(...records: object[]) {
  return JSON.stringify({
    puzzles: records.map((record) => ({ id: "tile-1:2026-11-26", ...record })),
  });
}

function savedFor(src: string) {
  return JSON.stringify({ signature: "x", src, base: [2, 2, 100] });
}

describe("puzzle history", () => {
  const weekStart = "2026-11-22";
  const raw = storeWith({ ...key, weekly: true, unlockedFraction: 0.25 });
  it("keeps the weekly snapshot when the tile switches to daily", () => {
    for (const date of [key.date, "2026-11-27"]) {
      expect(
        findPuzzleForDay(raw, "tile-1", date, weekStart, false, true),
      ).toMatchObject({ date: key.date, weekly: true, unlockedFraction: 0.25 });
    }
  });
  it("continues a weekly board until reset and never carries it into another week", () => {
    expect(
      findPuzzleForDay(raw, "tile-1", "2026-11-27", weekStart, true, false)
        ?.date,
    ).toBe(key.date);
    expect(
      findPuzzleForDay(
        raw,
        "tile-1",
        "2026-11-27",
        weekStart,
        true,
        false,
        "2026-11-27",
      ),
    ).toBeUndefined();
    expect(
      findPuzzleForDay(raw, "tile-1", "2026-11-30", "2026-11-29", true, false),
    ).toBeUndefined();
  });
  it("keeps today's weekly win and starts fresh on the deferred settings date", () => {
    const win = storeWith({ ...key, weekly: true, solved: true });
    const tomorrow = "2026-11-27";
    expect(
      findPuzzleForDay(
        win,
        "tile-1",
        key.date,
        weekStart,
        false,
        false,
        tomorrow,
      ),
    ).toMatchObject({ solved: true, weekly: true, numPieces: key.numPieces });
    for (const past of [false, true]) {
      expect(
        findPuzzleForDay(
          win,
          "tile-1",
          tomorrow,
          weekStart,
          true,
          past,
          tomorrow,
        ),
      ).toBeUndefined();
    }
  });
  it("keeps a daily board on its original day after switching to weekly", () => {
    const daily = storeWith({ ...key, weekly: false, unlockedFraction: 0 });
    expect(
      findPuzzleForDay(daily, "tile-1", key.date, weekStart, true, true)
        ?.unlockedFraction,
    ).toBe(0);
    expect(
      findPuzzleForDay(daily, "tile-1", "2026-11-27", weekStart, true, false),
    ).toBeUndefined();
  });
});

describe("parsePuzzleRecord", () => {
  it("returns a record matching today's puzzle", () => {
    const saved = savedFor(key.imageUrl);
    expect(
      parsePuzzleRecord(
        storeWith({ ...key, saved, solved: true }),
        "tile-1",
        key,
      ),
    ).toEqual({ ...key, saved, solved: true });
  });

  it("ignores records from another day, image or piece count", () => {
    for (const change of [
      { date: "2026-11-25" },
      { imageUrl: "https://example.com/other.jpg" },
      { numPieces: 50 },
      { allowRotation: true },
    ]) {
      expect(
        parsePuzzleRecord(storeWith({ ...key, ...change }), "tile-1", key),
      ).toBeUndefined();
    }
  });

  it("ignores puzzles for another tile or day", () => {
    const raw = storeWith({ ...key });
    expect(parsePuzzleRecord(raw, "tile-2", key)).toBeUndefined();
    expect(
      parsePuzzleRecord(raw, "tile-1", { ...key, date: "2026-11-25" }),
    ).toBeUndefined();
  });

  it("drops save data for a different image source", () => {
    const record = parsePuzzleRecord(
      storeWith({ ...key, saved: savedFor("https://evil.example/x.jpg") }),
      "tile-1",
      key,
    );
    expect(record).toEqual({ ...key, saved: undefined, solved: false });
  });

  it("handles missing or malformed data", () => {
    expect(parsePuzzleRecord(null, "tile-1", key)).toBeUndefined();
    expect(parsePuzzleRecord("{not json", "tile-1", key)).toBeUndefined();
    expect(parsePuzzleRecord('{"puzzles":5}', "tile-1", key)).toBeUndefined();
    expect(
      parsePuzzleRecord(storeWith({ ...key, saved: "{bad" }), "tile-1", key)
        ?.saved,
    ).toBeUndefined();
  });
});

describe("puzzle record storage", () => {
  const today = dayjs().format("YYYY-MM-DD");
  const daysAgo = (days: number) =>
    dayjs().subtract(days, "day").format("YYYY-MM-DD");
  const todayKey = { ...key, date: today };

  afterEach(() => localStorage.clear());

  it("keeps every tile and day under one static key", () => {
    const listener = jest.fn();
    const unsubscribe = subscribePuzzleRecords(listener);

    savePuzzleRecord("tile-1", { ...todayKey, solved: false });
    savePuzzleRecord("tile-2", { ...todayKey, solved: true });
    savePuzzleRecord("tile-1", { ...key, date: daysAgo(2), solved: false });

    const stored = JSON.parse(localStorage.getItem(PUZZLE_STORAGE_KEY)!);
    expect(stored.puzzles.map((p: { id: string }) => p.id).sort()).toEqual(
      [
        puzzleId("tile-1", today),
        puzzleId("tile-2", today),
        puzzleId("tile-1", daysAgo(2)),
      ].sort(),
    );
    expect(
      parsePuzzleRecord(readRawPuzzleRecords(), "tile-2", todayKey)?.solved,
    ).toBe(true);

    clearPuzzleRecord("tile-2", today);
    expect(
      parsePuzzleRecord(readRawPuzzleRecords(), "tile-2", todayKey),
    ).toBeUndefined();
    expect(
      parsePuzzleRecord(readRawPuzzleRecords(), "tile-1", todayKey),
    ).toBeDefined();
    expect(listener).toHaveBeenCalledTimes(4);

    unsubscribe();
  });

  it("drops puzzles too old to play when saving, keeping weekly ones", () => {
    // Weekly puzzles are dated the start of the week, up to 6 days earlier
    localStorage.setItem(
      PUZZLE_STORAGE_KEY,
      JSON.stringify({
        puzzles: [
          { id: puzzleId("tile-1", daysAgo(16)), date: daysAgo(16) },
          { id: puzzleId("tile-1", daysAgo(17)), date: daysAgo(17) },
        ],
      }),
    );
    savePuzzleRecord("tile-1", { ...todayKey, solved: false });

    const ids = JSON.parse(
      localStorage.getItem(PUZZLE_STORAGE_KEY)!,
    ).puzzles.map((p: { id: string }) => p.id);
    expect(ids).toContain(puzzleId("tile-1", daysAgo(16)));
    expect(ids).not.toContain(puzzleId("tile-1", daysAgo(17)));
  });
});

describe("isPuzzleDateAvailable", () => {
  const now = dayjs("2026-11-27T15:00:00");

  it("allows today and the previous 10 days", () => {
    expect(isPuzzleDateAvailable("2026-11-27", now)).toBe(true);
    expect(isPuzzleDateAvailable("2026-11-17", now)).toBe(true);
    expect(isPuzzleDateAvailable("2026-11-16", now)).toBe(false);
  });

  it("rejects malformed dates", () => {
    expect(isPuzzleDateAvailable("yesterday", now)).toBe(false);
  });
});

describe("unlockedPieceKeys", () => {
  it("always unlocks at least one piece, all at the goal", () => {
    expect(unlockedPieceKeys(5, 4, 0, "seed").size).toBe(1);
    expect(unlockedPieceKeys(5, 4, 0.5, "seed").size).toBe(10);
    expect(unlockedPieceKeys(5, 4, 0.99, "seed").size).toBe(19);
    expect(unlockedPieceKeys(5, 4, 1, "seed").size).toBe(20);
  });

  it("keeps earlier pieces unlocked as progress increases", () => {
    const quarter = unlockedPieceKeys(5, 4, 0.25, "2026-11-26");
    const half = unlockedPieceKeys(5, 4, 0.5, "2026-11-26");
    for (const piece of quarter) {
      expect(half.has(piece)).toBe(true);
    }
  });

  it("uses a different order on different days", () => {
    const a = [...unlockedPieceKeys(5, 4, 0.5, "2026-11-26")].sort();
    const b = [...unlockedPieceKeys(5, 4, 0.5, "2026-11-27")].sort();
    expect(a).not.toEqual(b);
  });
});

describe("parsePuzzleLayout", () => {
  it("places each piece of a merged group relative to the group's canvas", () => {
    // 2x2 puzzle, 200 wide image 100 tall, cells are 100x50 units
    const saved = JSON.stringify({
      base: [
        2,
        2,
        200,
        1,
        0,
        0,
        400,
        200,
        [
          [10, 20, 0, 0, 1, 0],
          [300, 5, 1, 1],
        ],
      ],
    });
    const layout = parsePuzzleLayout(saved);
    expect(layout?.cellWidth).toBe(100);
    expect(layout?.cellHeight).toBe(50);
    expect(layout?.pieces).toEqual([
      { kx: 0, ky: 0, x: 60, y: 45, rotation: 0 },
      { kx: 1, ky: 0, x: 160, y: 45, rotation: 0 },
      { kx: 1, ky: 1, x: 350, y: 30, rotation: 0 },
    ]);
  });

  it("swings a rotated group about the center of its canvas", () => {
    // Rotation is saved as the third value of each group when enabled
    const saved = JSON.stringify({
      base: [2, 2, 200, 1, 1, 0, 400, 200, [[0, 0, 1, 0, 0, 1, 0]]],
    });
    expect(parsePuzzleLayout(saved)?.pieces).toEqual([
      { kx: 0, ky: 0, x: 100, y: -25, rotation: 1 },
      { kx: 1, ky: 0, x: 100, y: 75, rotation: 1 },
    ]);
  });

  it("returns undefined for missing or malformed data", () => {
    expect(parsePuzzleLayout(undefined)).toBeUndefined();
    expect(parsePuzzleLayout("nope")).toBeUndefined();
    expect(
      parsePuzzleLayout(JSON.stringify({ base: [2, 2, 100] })),
    ).toBeUndefined();
  });
});

describe("saves with no scale", () => {
  it("are dropped from the record", () => {
    const saved = JSON.stringify({ src: key.imageUrl, base: [2, 2, 0] });
    expect(
      parsePuzzleRecord(storeWith({ ...key, saved }), "tile-1", key)?.saved,
    ).toBeUndefined();
  });
});

describe("updateTime", () => {
  it("is read from the record", () => {
    const touched = storeWith({
      ...key,
      updateTime: "2026-11-26T10:00:00.000Z",
    });
    expect(parsePuzzleRecord(touched, "tile-1", key)?.updateTime).toBe(
      "2026-11-26T10:00:00.000Z",
    );
  });
});

describe("mergePuzzles", () => {
  const today = dayjs().format("YYYY-MM-DD");
  const puzzle = (updateTime?: string, saved = "x") => ({
    id: `tile-1:${today}`,
    date: today,
    imageUrl: key.imageUrl,
    numPieces: 20,
    saved,
    updateTime,
  });

  it("takes settings when they are newer", () => {
    const remote = puzzle("2026-11-26T11:00:00.000Z", "remote");
    const result = mergePuzzles([puzzle("2026-11-26T10:00:00.000Z")], [remote]);
    expect(result.local).toEqual([remote]);
    expect(result.remote).toBeUndefined();
  });

  it("takes localStorage when it is newer or settings lack it", () => {
    const local = puzzle("2026-11-26T11:00:00.000Z", "local");
    expect(mergePuzzles([local], [puzzle("2026-11-26T10:00:00.000Z")])).toEqual(
      { local: undefined, remote: [local] },
    );
    expect(mergePuzzles([local], []).remote).toEqual([local]);
    expect(mergePuzzles([], [local]).local).toEqual([local]);
  });

  it("treats an untouched puzzle as older and changes nothing on a tie", () => {
    const touched = puzzle("2026-11-26T10:00:00.000Z", "touched");
    expect(mergePuzzles([puzzle()], [touched]).local).toEqual([touched]);
    expect(mergePuzzles([touched], [touched])).toEqual({
      local: undefined,
      remote: undefined,
    });
  });

  it("syncs newly unlocked pieces even when the last move has not changed", () => {
    const before = { ...puzzle(), unlockedFraction: 0 };
    const after = { ...before, unlockedFraction: 0.5 };
    expect(mergePuzzles([after], [before]).remote).toEqual([after]);
  });

  it("retains a completed puzzle's settings and image after its layout expires", () => {
    const old = {
      ...puzzle(),
      date: "2020-01-01",
      id: "tile-1:2020-01-01",
      weekly: true,
      solved: true,
    };
    const archive = { ...old, saved: undefined };
    expect(mergePuzzles([old], [])).toEqual({
      local: [archive],
      remote: [archive],
    });
  });

  it("drops expired puzzles", () => {
    const old = { ...puzzle(), date: "2020-01-01", id: "tile-1:2020-01-01" };
    expect(mergePuzzles([old], [])).toEqual({ local: [], remote: undefined });
    expect(mergePuzzles([], [old])).toEqual({ local: undefined, remote: [] });
  });
});
