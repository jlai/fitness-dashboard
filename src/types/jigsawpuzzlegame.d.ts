/**
 * Minimal types for jigsawpuzzlegame (ships without type definitions).
 * `puzzle` and the piece types are library internals used for piece locking.
 */
declare module "jigsawpuzzlegame" {
  export interface JigsawPoint {
    x: number;
    y: number;
  }

  export interface JigsawPiece {
    kx: number;
    ky: number;
  }

  export interface JigsawPolyPiece {
    pieces: JigsawPiece[];
    canvas: HTMLCanvasElement;
    moveTo(x: number, y: number): void;
    isPointInPath(point: JigsawPoint): boolean;
    ifNear(other: JigsawPolyPiece): boolean;
  }

  export interface JigsawInternalPuzzle {
    nx: number;
    ny: number;
    /** Container size in pixels */
    contWidth: number;
    contHeight: number;
    /** Size of one piece in pixels */
    scalex: number;
    scaley: number;
    polyPieces: JigsawPolyPiece[];
  }

  export interface JigsawPuzzleOptions {
    image?: string;
    savedData?: string | null;
    numPieces?: number;
    shapeType?: 0 | 1 | 2 | 3;
    allowRotation?: boolean;
    onReady?: () => void;
    onWin?: () => void;
    onStart?: () => void;
    onStop?: () => void;
    onMerged?: (piece: JigsawPolyPiece) => void;
    onChanged?: (piece: JigsawPolyPiece) => void;
    onDeleted?: (piece: JigsawPolyPiece) => void;
  }

  export class JigsawPuzzle {
    constructor(container: string | HTMLElement, options?: JigsawPuzzleOptions);
    puzzle: JigsawInternalPuzzle;
    playing: boolean;
    /** Internal state machine step; 50 and above once pieces are laid out */
    state: number;
    restoredState: unknown;
    start(): void;
    stop(): void;
    reset(): void;
    save(callback?: (savedData: string) => void): void;
    destroy(): void;
  }
}
