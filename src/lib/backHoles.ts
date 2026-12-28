/**
 * Rear mounting holes of the 6 mm aluminum catalog boards (back-hole standard, Rev A).
 *
 * One hole group on every size and a second, wider group on the larger boards, so that one
 * mounting plate fits every board. Product pages and datasheets state these numbers; the test
 * next to this file ties their wording to the values here.
 *
 * Coordinates: origin at the board center, seen from the rear, in mm.
 */

export interface BackHoleGroup {
  id: 'A' | 'B';
  /** Center distance across the board width, mm. */
  spanX: number;
  /** Center distance across the board height, mm. */
  spanY: number;
  /** Smallest board (width, height) that carries the group, mm. */
  minBoard: [number, number];
}

export const BACK_HOLE_THREAD = 'M4';

/** Blind holes: the deepest a screw may enter the board, mm. */
export const BACK_HOLE_MAX_ENGAGEMENT_MM = 3.5;

export const BACK_HOLE_GROUPS: BackHoleGroup[] = [
  { id: 'A', spanX: 100, spanY: 100, minBoard: [200, 150] },
  { id: 'B', spanX: 200, spanY: 100, minBoard: [400, 300] },
];

/** The catalog sizes of the aluminum boards, width × height in mm. */
export const BACK_HOLE_BOARD_SIZES: [number, number][] = [
  [200, 150],
  [300, 200],
  [400, 300],
  [600, 400],
  [800, 600],
];

export function backHoleGroups(boardW: number, boardH: number): BackHoleGroup[] {
  return BACK_HOLE_GROUPS.filter((g) => boardW >= g.minBoard[0] && boardH >= g.minBoard[1]);
}

/** Hole centers of a board, origin at the board center. */
export function backHoleCenters(boardW: number, boardH: number): { group: 'A' | 'B'; x: number; y: number }[] {
  return backHoleGroups(boardW, boardH).flatMap((g) =>
    [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ({ group: g.id, x: (sx * g.spanX) / 2, y: (sy * g.spanY) / 2 }))),
  );
}

const span = (g: BackHoleGroup) => `${g.spanX} × ${g.spanY} mm`;
const [GA, GB] = BACK_HOLE_GROUPS;

/** The sentence product pages carry, word for word. */
export const BACK_HOLE_SENTENCE =
  `Every board has ${BACK_HOLE_THREAD} threaded holes on the rear, centered on the board: four on a ${span(GA)} square on every size, ` +
  `and four more on a ${span(GB)} rectangle on ${GB.minBoard[0]} × ${GB.minBoard[1]} mm and larger. ` +
  `The holes are blind; a screw may enter the board by no more than ${BACK_HOLE_MAX_ENGAGEMENT_MM} mm.`;

/** The Mounting row of the aluminum datasheets, word for word. */
export const BACK_HOLE_DATASHEET_ROW =
  `${BACK_HOLE_THREAD} threaded holes on the rear, centered: 4 on ${span(GA)} (every size), 4 more on ${span(GB)} ` +
  `(${GB.minBoard[0]} × ${GB.minBoard[1]} and larger); blind, screw engagement max. ${BACK_HOLE_MAX_ENGAGEMENT_MM} mm; ` +
  `¼″ fixture CT-ACC-M-FIX1416 for boards up to 600 × 400 mm`;
