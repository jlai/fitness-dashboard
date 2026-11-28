/**
 * Re-creates the piece outlines that the jigsawpuzzlegame library generates
 * (its default shape type), so the dashboard tile can draw real jigsaw pieces
 * without running a game. The library derives all shapes from a seed that is
 * stored in its save data. Keep this in step with the library's `mMash`,
 * `defineShapes` and `twist0`.
 */

interface Point {
  x: number;
  y: number;
}

interface Side {
  /** "d" is a straight line; "z" is a series of bezier curves */
  type: "d" | "z";
  points: Point[];
}

type Prng = ReturnType<typeof createPrng>;

function createPrng(seedValue: string) {
  let n = 0xefc8249d;

  function mash(data: string) {
    if (data) {
      for (let i = 0; i < data.length; i++) {
        n += data.charCodeAt(i);
        let h = 0.02519603282416938 * n;
        n = h >>> 0;
        h -= n;
        h *= n;
        n = h >>> 0;
        h -= n;
        n += h * 0x100000000;
      }
    } else {
      n = 0xefc8249d;
    }
    return (n >>> 0) * 2.3283064365386963e-10;
  }
  n = mash(seedValue);

  const next = () => {
    n += 0x9e3779b9;
    const h = 0x0274ebd7 * n;
    return (h >>> 0) * 2.3283064365386963e-10;
  };

  return {
    intAlea: (max: number) => Math.floor(max * next()),
    alea: (min: number, max: number) => min + (max - min) * next(),
  };
}

function reversed(side: Side): Side {
  return { type: side.type, points: side.points.slice().reverse() };
}

function twist(side: Side, ca: Point, cb: Point, prng: Prng) {
  const [p1, p2] = side.points;
  const dxh = p2.x - p1.x;
  const dyh = p2.y - p1.y;
  const mid0 = { x: p1.x + 0.5 * dxh, y: p1.y + 0.5 * dyh };
  const mid1 = { x: ca.x + 0.5 * (cb.x - ca.x), y: ca.y + 0.5 * (cb.y - ca.y) };
  const dxv = mid1.x - mid0.x;
  const dyv = mid1.y - mid0.y;

  const scalex = prng.alea(0.8, 1);
  const scaley = prng.alea(0.9, 1);
  const mid = prng.alea(0.45, 0.55);

  const pointAt = (h: number, v: number): Point => ({
    x: p1.x + h * dxh + v * dxv,
    y: p1.y + h * dyh + v * dyv,
  });
  const pa = pointAt(mid - (1 / 12) * scalex, (1 / 12) * scaley);
  const pb = pointAt(mid - (2 / 12) * scalex, (3 / 12) * scaley);
  const pc = pointAt(mid, (4 / 12) * scaley);
  const pd = pointAt(mid + (2 / 12) * scalex, (3 / 12) * scaley);
  const pe = pointAt(mid + (1 / 12) * scalex, (1 / 12) * scaley);

  const offset = (p: Point, dx: number, dy: number, f: number, k: number) => ({
    x: p.x + k * dx * f,
    y: p.y + k * dy * f,
  });
  const v = 1 / 12;
  const h = 2 / 12;

  side.points = [
    p1,
    { x: p1.x + (5 / 12) * dxh * 0.52, y: p1.y + (5 / 12) * dyh * 0.52 },
    offset(pa, dxv, dyv, 0.72, -v),
    pa,
    offset(pa, dxv, dyv, 0.72, v),
    offset(pb, dxv, dyv, 0.92, -v),
    pb,
    offset(pb, dxv, dyv, 0.52, v),
    offset(pc, dxh, dyh, 0.4, -h),
    pc,
    offset(pc, dxh, dyh, 0.4, h),
    offset(pd, dxv, dyv, 0.52, v),
    pd,
    offset(pd, dxv, dyv, 0.92, -v),
    offset(pe, dxv, dyv, 0.72, v),
    pe,
    offset(pe, dxv, dyv, 0.72, -v),
    { x: p2.x - (5 / 12) * dxh * 0.52, y: p2.y - (5 / 12) * dyh * 0.52 },
    p2,
  ];
  side.type = "z";
}

function addSide(path: Path2D, side: Side, withoutMoveTo: boolean) {
  const { points } = side;
  if (!withoutMoveTo) {
    path.moveTo(points[0].x, points[0].y);
  }
  if (side.type === "d") {
    path.lineTo(points[1].x, points[1].y);
    return;
  }
  for (let k = 1; k < points.length - 1; k += 3) {
    path.bezierCurveTo(
      points[k].x,
      points[k].y,
      points[k + 1].x,
      points[k + 1].y,
      points[k + 2].x,
      points[k + 2].y,
    );
  }
}

/**
 * Outline of every piece, in cell units: piece (kx, ky) nominally covers
 * [kx, kx + 1] x [ky, ky + 1], with tabs reaching outside that square.
 * Returns undefined for shape types other than the library default.
 */
export function createPieceOutlines(
  nx: number,
  ny: number,
  seed: string,
  shapeType: number,
): Map<string, Path2D> | undefined {
  if (shapeType !== 0) {
    return undefined;
  }

  const prng = createPrng(seed);
  const decentr = 0.12;
  const corners: Point[][] = [];
  for (let ky = 0; ky <= ny; ky++) {
    corners[ky] = [];
    for (let kx = 0; kx <= nx; kx++) {
      const point = {
        x: kx + prng.alea(-decentr, decentr),
        y: ky + prng.alea(-decentr, decentr),
      };
      if (kx === 0) point.x = 0;
      if (kx === nx) point.x = nx;
      if (ky === 0) point.y = 0;
      if (ky === ny) point.y = ny;
      corners[ky][kx] = point;
    }
  }

  const rows: { ts: Side; rs: Side; bs: Side; ls: Side }[][] = [];
  const outlines = new Map<string, Path2D>();

  for (let ky = 0; ky < ny; ky++) {
    rows[ky] = [];
    for (let kx = 0; kx < nx; kx++) {
      const ts: Side =
        ky === 0
          ? { type: "d", points: [corners[ky][kx], corners[ky][kx + 1]] }
          : reversed(rows[ky - 1][kx].bs);

      const rs: Side = {
        type: "d",
        points: [corners[ky][kx + 1], corners[ky + 1][kx + 1]],
      };
      if (kx < nx - 1) {
        if (prng.intAlea(2)) {
          twist(rs, corners[ky][kx], corners[ky + 1][kx], prng);
        } else {
          twist(rs, corners[ky][kx + 2], corners[ky + 1][kx + 2], prng);
        }
      }

      const ls: Side =
        kx === 0
          ? { type: "d", points: [corners[ky + 1][kx], corners[ky][kx]] }
          : reversed(rows[ky][kx - 1].rs);

      const bs: Side = {
        type: "d",
        points: [corners[ky + 1][kx + 1], corners[ky + 1][kx]],
      };
      if (ky < ny - 1) {
        if (prng.intAlea(2)) {
          twist(bs, corners[ky][kx + 1], corners[ky][kx], prng);
        } else {
          twist(bs, corners[ky + 2][kx + 1], corners[ky + 2][kx], prng);
        }
      }

      rows[ky][kx] = { ts, rs, bs, ls };

      const path = new Path2D();
      addSide(path, ts, false);
      addSide(path, rs, true);
      addSide(path, bs, true);
      addSide(path, ls, true);
      path.closePath();
      outlines.set(`${kx},${ky}`, path);
    }
  }

  return outlines;
}
