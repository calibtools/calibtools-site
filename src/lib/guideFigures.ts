/**
 * Figures for the guides, generated from pattern geometry and from measured detection results.
 * The SVG files under src/assets/guides/ are written by `pnpm guides:figures`; a test keeps them equal to this code.
 */
import { renderPatternSvg, type PatternSpec } from './patterns';
import { patternExtent } from './pageLayout';
import { usaf1951, usaf1951Svg } from './usaf1951';
import { aprilGridTags } from './renderAprilGrid';

const base = { paper: 'A4', startId: 0, scaleBar: false, marker: 0, dict: 'DICT_6X6_250' } as const;

/** Share of the board width that is inside the camera frame in the partial-view figure. */
export const PARTIAL_VIEW_VISIBLE = 0.55;
/** White margin around the visible part of the board in the test image, mm. */
export const PARTIAL_VIEW_MARGIN = 20;

export interface PartialViewCase { key: 'checkerboard' | 'charuco' | 'aprilgrid'; label: string; unit: string; total: number; spec: PatternSpec }

/** The three boards of the partial-view figure. The detection script reads the same list. */
export const PARTIAL_VIEW_CASES: PartialViewCase[] = [
  { key: 'checkerboard', label: 'Checkerboard', unit: 'inner corners', total: 6 * 9, spec: { ...base, type: 'Checkerboard', rows: 7, cols: 10, square: 25 } },
  { key: 'charuco', label: 'ChArUco', unit: 'inner corners', total: 6 * 9, spec: { ...base, type: 'ChArUco', rows: 7, cols: 10, square: 25, marker: 18 } },
  { key: 'aprilgrid', label: 'AprilGrid', unit: 'tag corners', total: 5 * 7 * 4, spec: { ...base, type: 'AprilGrid (Kalibr)', rows: 5, cols: 7, square: 30, tagSpacing: 0.3, aprilFamily: '36h11', borderBits: 2 } },
];

/** What the detector returned for one board: points in mm from the top-left corner of the pattern. */
export interface PartialViewResult { key: string; found: boolean; points: [number, number][] }
export interface PartialViewData { opencv: string; visible: number; pxPerMm: number; results: PartialViewResult[] }

const INK = '#141414', MUTED = '#4A4A47', RED = '#E60012', LINE = '#A8A59C', OK = '#007A3D';

/**
 * Three boards with their right part outside the camera frame, and the points OpenCV still returns.
 * One board per row, 640 wide, so the counts stay readable on a phone.
 */
export function partialViewFigureSvg(data: PartialViewData): string {
  const W = 640, boardW = 330, rowH = 232, top = 8, H = top + PARTIAL_VIEW_CASES.length * rowH;
  const r = (v: number) => +v.toFixed(2);
  let out = '';
  PARTIAL_VIEW_CASES.forEach((c, i) => {
    const { bw, bh } = patternExtent(c.spec);
    const res = data.results.find((x) => x.key === c.key)!;
    const s = Math.min((boardW - 40) / bw, (rowH - 52) / bh); // px per mm
    const rowY = top + i * rowH;
    const x0 = 20 + 14, y0 = rowY + (rowH - bh * s) / 2;
    const cut = x0 + bw * s * data.visible;                      // right edge of the camera frame
    const frameX = x0 - 14, frameY = y0 - 14, frameH = bh * s + 28;
    const id = `pv${i}`;
    out += `<clipPath id="${id}in"><rect x="${r(frameX)}" y="${r(frameY)}" width="${r(cut - frameX)}" height="${r(frameH)}"/></clipPath>`;
    out += `<clipPath id="${id}out"><rect x="${r(cut)}" y="${r(frameY)}" width="${r(x0 + bw * s + 14 - cut)}" height="${r(frameH)}"/></clipPath>`;
    const board = `<g transform="translate(${r(x0)} ${r(y0)}) scale(${+s.toFixed(5)})"><rect x="-6" y="-6" width="${bw + 12}" height="${bh + 12}" fill="#fff"/>${renderPatternSvg(c.spec, 0, 0)}</g>`;
    out += `<g clip-path="url(#${id}out)" opacity="0.16">${board}</g><g clip-path="url(#${id}in)">${board}</g>`;
    out += `<rect x="${r(frameX)}" y="${r(frameY)}" width="${r(cut - frameX)}" height="${r(frameH)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
    out += `<line x1="${r(cut)}" y1="${r(frameY - 6)}" x2="${r(cut)}" y2="${r(frameY + frameH + 6)}" stroke="${INK}" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    for (const [px, py] of res.points) out += `<circle cx="${r(x0 + px * s)}" cy="${r(y0 + py * s)}" r="3" fill="${RED}" stroke="#fff" stroke-width="0.8"/>`;
    const tx = boardW + 44, ty = rowY + rowH / 2 - 6;
    out += `<text x="${tx}" y="${ty}" font-size="17" font-weight="600" fill="${INK}">${c.label}</text>`;
    out += `<text x="${tx}" y="${ty + 26}" font-size="15" fill="${res.points.length ? INK : MUTED}" font-family="'Geist Mono', ui-monospace, monospace">${res.points.length} of ${c.total} ${c.unit}</text>`;
    if (i > 0) out += `<line x1="20" y1="${rowY}" x2="${W - 20}" y2="${rowY}" stroke="${LINE}" stroke-width="1"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${out}</svg>`;
}

/** USAF 1951 target, groups 0 to 3, for the lp/mm guide. */
export function usafFigureSvg(): string {
  return usaf1951Svg(usaf1951(0, 3, 1.5)).replace(/#000/g, INK);
}

const GREEN = '#00A651', RED_TEXT = '#B3000E', GREEN_TEXT = '#007A3D';
const MONO = `font-family="'Geist Mono', ui-monospace, monospace"`;

/** The AprilGrid of the Kalibr figure: small enough to label every tag. */
export const KALIBR_FIGURE_SPEC: PatternSpec = { ...base, type: 'AprilGrid (Kalibr)', rows: 3, cols: 4, square: 40, tagSpacing: 0.3, aprilFamily: '36h11', borderBits: 2 };

/** AprilGrid with tag IDs, Kalibr's origin and axes, and what tagSize and tagSpacing measure. Units: mm of the board. */
export function kalibrFrameFigureSvg(): string {
  const s = KALIBR_FIGURE_SPEC, tags = aprilGridTags(s);
  const tag = s.square, gap = tag * s.tagSpacing!, { bw, bh } = patternExtent(s);
  const ox = 34, oy = 30, W = ox + bw + 16, H = oy + bh + 40;
  const r = (v: number) => +v.toFixed(3);
  let o = renderPatternSvg(s, ox, oy);
  // tag IDs under each tag
  for (const t of tags) o += `<text x="${r(ox + t.x + tag / 2)}" y="${r(oy + t.y + tag + 8.6)}" text-anchor="middle" font-size="7.5" fill="${INK}" ${MONO}>${t.id}</text>`;
  // tagSize over the top-left tag, the gap over the first gap
  const dimY = oy - 8, tick = (x: number) => `<line x1="${r(x)}" y1="${dimY - 3}" x2="${r(x)}" y2="${dimY + 3}" stroke="${INK}" stroke-width="0.6"/>`;
  o += `<line x1="${ox}" y1="${dimY}" x2="${ox + tag}" y2="${dimY}" stroke="${INK}" stroke-width="0.6"/>${tick(ox)}${tick(ox + tag)}`;
  o += `<text x="${ox + tag / 2}" y="${dimY - 5}" text-anchor="middle" font-size="6.5" fill="${INK}" ${MONO}>tagSize</text>`;
  o += `<line x1="${ox + tag}" y1="${dimY}" x2="${r(ox + tag + gap)}" y2="${dimY}" stroke="${RED_TEXT}" stroke-width="0.6"/>${tick(ox + tag + gap)}`;
  o += `<text x="${r(ox + tag + gap + 3)}" y="${dimY - 5}" font-size="6.5" fill="${RED_TEXT}" ${MONO}>tagSpacing × tagSize</text>`;
  // origin at the bottom-left corner of tag 0; x to the right, y up
  const oxA = ox, oyA = oy + bh, axY = oyA + 24, axX = ox - 16, len = 46, h = 5;
  o += `<line x1="${oxA}" y1="${axY}" x2="${oxA + len}" y2="${axY}" stroke="${RED}" stroke-width="1.6"/><path d="M${oxA + len - h} ${axY - h / 2}L${oxA + len} ${axY}L${oxA + len - h} ${axY + h / 2}" fill="none" stroke="${RED}" stroke-width="1.6"/>`;
  o += `<text x="${oxA + len + 5}" y="${axY + 2.6}" font-size="7.5" font-weight="600" fill="${RED_TEXT}" ${MONO}>x</text>`;
  o += `<line x1="${axX}" y1="${oyA}" x2="${axX}" y2="${oyA - len}" stroke="${GREEN}" stroke-width="1.6"/><path d="M${axX - h / 2} ${oyA - len + h}L${axX} ${oyA - len}L${axX + h / 2} ${oyA - len + h}" fill="none" stroke="${GREEN}" stroke-width="1.6"/>`;
  o += `<text x="${axX}" y="${oyA - len - 4}" text-anchor="middle" font-size="7.5" font-weight="600" fill="${GREEN_TEXT}" ${MONO}>y</text>`;
  o += `<line x1="${axX}" y1="${oyA}" x2="${oxA}" y2="${oyA}" stroke="${LINE}" stroke-width="0.5" stroke-dasharray="2 2"/><line x1="${oxA}" y1="${oyA}" x2="${oxA}" y2="${axY}" stroke="${LINE}" stroke-width="0.5" stroke-dasharray="2 2"/>`;
  o += `<circle cx="${oxA}" cy="${oyA}" r="2.6" fill="${RED}" stroke="#fff" stroke-width="0.8"/>`;
  o += `<text x="${oxA + len + 16}" y="${axY + 2.6}" font-size="6.5" fill="${MUTED}" ${MONO}>origin: bottom-left corner of tag 0</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${r(W * 4)}" height="${r(H * 4)}" viewBox="0 0 ${r(W)} ${r(H)}" role="img"><rect width="${r(W)}" height="${r(H)}" fill="#fff"/>${o}</svg>`;
}

/** Boards of the multi-board figure: the same 7 × 10 ChArUco board four times, each starting where the last one ended. */
export const MULTI_BOARD_SPECS: PatternSpec[] = [0, 1, 2, 3].map((i) => ({ ...base, type: 'ChArUco', rows: 7, cols: 10, square: 25, marker: 18, startId: i * 35 }));

/** Four boards in a 2 × 2 arrangement with their marker ID ranges. */
export function multiBoardFigureSvg(): string {
  const cellW = 440, cellH = 372, W = 2 * cellW, H = 2 * cellH;
  let o = '';
  MULTI_BOARD_SPECS.forEach((s, i) => {
    const { bw, bh } = patternExtent(s), k = 360 / bw;
    const x0 = (i % 2) * cellW + (cellW - bw * k) / 2, y0 = Math.floor(i / 2) * cellH + 24;
    const first = s.startId, last = s.startId + Math.floor((s.rows * s.cols) / 2) - 1;
    o += `<g transform="translate(${x0} ${y0}) scale(${+k.toFixed(5)})"><rect x="-8" y="-8" width="${bw + 16}" height="${bh + 16}" fill="#fff" stroke="${LINE}" stroke-width="${+(1 / k).toFixed(3)}"/>${renderPatternSvg(s, 0, 0)}</g>`;
    const cx = (i % 2) * cellW + cellW / 2, ty = y0 + bh * k + 44;
    o += `<text x="${cx}" y="${ty}" text-anchor="middle" font-size="19" font-weight="600" fill="${INK}">Board ${i + 1}</text>`;
    o += `<text x="${cx}" y="${ty + 26}" text-anchor="middle" font-size="17" fill="${INK}" ${MONO}>start ID ${first} · IDs ${first}–${last}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

export interface PlacementCase { key: 'middle' | 'moved'; arm: string; fill_pct: number; outlines: [number, number][][]; rms: number; model_worst: number }
export interface PlacementData { image: [number, number]; cases: PlacementCase[] }

/** Pixel errors as the target-size guide prints them: whole pixels from 100, one decimal from 10, two below. */
export const fmtPx = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));

/**
 * Two camera frames with the outline of the same small board in each of the 20 images of one session:
 * held near the middle, and moved around the frame. The numbers under each frame are the medians of the
 * 20 sessions, passed in by the caller.
 */
export function boardPlacementFigureSvg(data: PlacementData): string {
  const [iw, ih] = data.image;
  const fw = 290, fh = (fw * ih) / iw, gap = 20, W = 2 * fw + gap + 40, top = 14, H = top + fh + 92; // 640 wide, readable on a phone
  const k = fw / iw, r = (v: number) => +v.toFixed(1);
  const titles = { middle: 'Board held in the middle', moved: 'Same board, moved around' };
  let o = '';
  (['middle', 'moved'] as const).forEach((key, i) => {
    const c = data.cases.find((x) => x.key === key)!;
    const fx = 20 + i * (fw + gap);
    o += `<rect x="${fx}" y="${top}" width="${fw}" height="${r(fh)}" fill="#F4F3EF" stroke="${INK}" stroke-width="1.5"/>`;
    for (const q of c.outlines) o += `<path d="M${q.map(([x, y]) => `${r(fx + x * k)} ${r(top + y * k)}`).join('L')}Z" fill="#fff" fill-opacity="0.55" stroke="${INK}" stroke-width="0.9"/>`;
    const ty = top + fh + 26, bad = c.model_worst >= 2;
    o += `<text x="${fx}" y="${r(ty)}" font-size="15.5" font-weight="600" fill="${INK}">${titles[key]}</text>`;
    o += `<text x="${fx}" y="${r(ty + 24)}" font-size="13.5" fill="${INK}" ${MONO}>reprojection error ${c.rms.toFixed(3)} px</text>`;
    o += `<text x="${fx}" y="${r(ty + 44)}" font-size="13.5" font-weight="${bad ? 600 : 400}" fill="${bad ? RED_TEXT : INK}" ${MONO}>camera model off by ${fmtPx(c.model_worst)} px</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${r(H)}" viewBox="0 0 ${W} ${r(H)}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${r(H)}" fill="#fff"/>${o}</svg>`;
}

export interface PrintDefectRow { label: string; rms: number; edge: number }

/** Rows of the first results table in the printed-target guide: scenario, RMS and edge error. */
export function printDefectRowsFromGuide(markdown: string): PrintDefectRow[] {
  return [...markdown.matchAll(/^\| ([^|]+?) \| ([\d.]+) \| [^|]+ \| [^|]+ \| ([\d.]+) \| [^|]+ \|$/gm)].map((m) => ({ label: m[1].replace(' (reference)', '').replace(' (60 mm pitch)', ''), rms: +m[2], edge: +m[3] }));
}

/** Largest RMS on the left scale and the two ends of the logarithmic right scale. */
export const PRINT_DEFECT_SCALE = { rmsMax: 1.6, edgeMin: 1, edgeMax: 200, barMax: 232 };

/**
 * Two bars per scenario of the printed-target guide: what the calibration reports (RMS) beside how far
 * the fitted model is off at the frame corners. Narrow on purpose so the labels stay readable on a phone.
 */
export function printDefectFigureSvg(rows: PrintDefectRow[]): string {
  const { rmsMax, edgeMin, edgeMax, barMax } = PRINT_DEFECT_SCALE;
  const W = 640, x1 = 20, x2 = 336, top = 88, rowH = 54, H = top + rows.length * rowH + 8;
  const rmsW = (v: number) => +(Math.min(v, rmsMax) / rmsMax * barMax).toFixed(1);
  const edgeW = (v: number) => +(Math.log(Math.max(v, edgeMin) / edgeMin) / Math.log(edgeMax / edgeMin) * barMax).toFixed(1);
  let o = `<text x="${x1}" y="26" font-size="16" font-weight="600" fill="${INK}">Reprojection error</text><text x="${x1}" y="48" font-size="14" fill="${INK}">RMS in px, what you see</text>`;
  o += `<text x="${x2}" y="26" font-size="16" font-weight="600" fill="${INK}">Model error at the frame corners</text><text x="${x2}" y="48" font-size="14" fill="${INK}">px, logarithmic scale, what you get</text>`;
  // the 0.5 to 1.0 px band that the reprojection error guide marks as "something is wrong"
  o += `<rect x="${x1 + rmsW(0.5)}" y="${top - 12}" width="${+(rmsW(1) - rmsW(0.5)).toFixed(1)}" height="${H - top + 4}" fill="#FBE9EA"/><text x="${x1 + rmsW(0.5) + 4}" y="${top - 16}" font-size="12" fill="${RED_TEXT}" ${MONO}>0.5–1.0 px</text>`;
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    o += `<text x="${x1}" y="${y + 14}" font-size="15" fill="${INK}">${r.label}</text>`;
    o += `<rect x="${x1}" y="${y + 22}" width="${Math.max(rmsW(r.rms), 2)}" height="16" fill="${INK}"/><text x="${x1 + Math.max(rmsW(r.rms), 2) + 6}" y="${y + 35}" font-size="14" fill="${INK}" ${MONO}>${r.rms.toFixed(2)}</text>`;
    o += `<rect x="${x2}" y="${y + 22}" width="${Math.max(edgeW(r.edge), 2)}" height="16" fill="${RED}"/><text x="${x2 + Math.max(edgeW(r.edge), 2) + 6}" y="${y + 35}" font-size="14" fill="${INK}" ${MONO}>${r.edge}</text>`;
    if (i > 0) o += `<line x1="${x1}" y1="${y - 4}" x2="${W - 20}" y2="${y - 4}" stroke="${LINE}" stroke-width="0.6"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Reprojection error guide: what the RMS hides ---- */

export interface HiddenErrorRow { group: string; label: string; rms: number; edge: number }

/** Rows of the reprojection-error figure, from the saved sessions: median RMS and median largest model error per case. */
export interface ReprojSession { default: { rms: number; model_worst: number } | null }
export const REPROJECTION_FIGURE_ROWS: [string, string, string][] = [
  ['Good set', 'good', '20 views across the frame, tilted'],
  ['RMS no higher than the good set', 'middle_only', 'Board always in the middle'],
  ['RMS no higher than the good set', 'tilt_under_5', 'Board never tilted'],
  ['RMS higher, still small', 'one_view_shear_5px', 'One view sheared by 5 px'],
  ['RMS higher, still small', 'stretched_0.3pct', 'Print stretched by 0.3 %'],
  ['RMS higher, still small', 'bowed_1mm', 'Board bowed by 1 mm'],
];
export function reprojectionRows(results: Record<string, ReprojSession[]>): HiddenErrorRow[] {
  const med = (v: number[]) => { const a = [...v].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  return REPROJECTION_FIGURE_ROWS.map(([group, key, label]) => {
    const ok = results[key].filter((r) => r.default).map((r) => r.default!);
    const edge = med(ok.map((r) => r.model_worst));
    return { group, label, rms: +med(ok.map((r) => r.rms)).toFixed(3), edge: +edge.toFixed(edge >= 10 ? 1 : 2) };
  });
}

export const HIDDEN_ERROR_SCALE = { rmsMax: 0.25, edgeMin: 0.1, edgeMax: 30, barMax: 232 };

/** Same layout as the printed-target figure: RMS on the left, true error at the frame corners on the right. */
export function hiddenErrorFigureSvg(rows: HiddenErrorRow[]): string {
  const { rmsMax, edgeMin, edgeMax, barMax } = HIDDEN_ERROR_SCALE;
  const W = 640, x1 = 20, x2 = 336, rowH = 54, groupH = 34;
  const rmsW = (v: number) => +(Math.min(v, rmsMax) / rmsMax * barMax).toFixed(1);
  const edgeW = (v: number) => +(Math.log(Math.max(v, edgeMin) / edgeMin) / Math.log(edgeMax / edgeMin) * barMax).toFixed(1);
  let o = `<text x="${x1}" y="26" font-size="16" font-weight="600" fill="${INK}">Reprojection error</text><text x="${x1}" y="48" font-size="14" fill="${INK}">RMS in px, what you see</text>`;
  o += `<text x="${x2}" y="26" font-size="16" font-weight="600" fill="${INK}">Largest error of the lens model</text><text x="${x2}" y="48" font-size="14" fill="${INK}">px, logarithmic scale, what you get</text>`;
  let y = 64, last = '';
  for (const r of rows) {
    if (r.group !== last) {
      o += `<line x1="${x1}" y1="${y + 6}" x2="${W - 20}" y2="${y + 6}" stroke="${INK}" stroke-width="1"/><text x="${x1}" y="${y + 27}" font-size="13" font-weight="600" letter-spacing="0.08em" fill="${MUTED}">${r.group.toUpperCase()}</text>`;
      y += groupH; last = r.group;
    }
    o += `<text x="${x1}" y="${y + 14}" font-size="15" fill="${INK}">${r.label}</text>`;
    o += `<rect x="${x1}" y="${y + 22}" width="${Math.max(rmsW(r.rms), 2)}" height="16" fill="${INK}"/><text x="${x1 + Math.max(rmsW(r.rms), 2) + 6}" y="${y + 35}" font-size="14" fill="${INK}" ${MONO}>${r.rms.toFixed(3)}</text>`;
    o += `<rect x="${x2}" y="${y + 22}" width="${Math.max(edgeW(r.edge), 2)}" height="16" fill="${RED}"/><text x="${x2 + Math.max(edgeW(r.edge), 2) + 6}" y="${y + 35}" font-size="14" fill="${INK}" ${MONO}>${r.edge.toFixed(r.edge >= 10 ? 1 : 2)}</text>`;
    y += rowH;
  }
  const H = y + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Board-motion guide: what the report shows beside what the calibration is off by ---- */

export interface BoardMotionRow { label: string; rms: number; lensMean: number; lensMax: number; principalPoint: number; tallest: number; sessions: number }

/** The table under "The numbers" in how-still-calibration-board.md. */
export function boardMotionRowsFromGuide(markdown: string): BoardMotionRow[] {
  const from = markdown.indexOf('## The numbers');
  const part = markdown.slice(from, markdown.indexOf('\n## ', from + 1));
  const rows: BoardMotionRow[] = [];
  for (const line of part.split('\n')) {
    const r = line.match(/^\| ([^|]+?) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| (\d+) of (\d+) \|$/);
    if (r) rows.push({ label: r[1], rms: +r[2], lensMean: +r[3], lensMax: +r[4], principalPoint: +r[5], tallest: +r[6], sessions: +r[7] });
  }
  return rows;
}

export const BOARD_MOTION_SCALE = { rmsMax: 0.25, lensMax: 2, barMax: 232 };

/** Same layout as the reprojection-error figure, both scales linear. */
export function boardMotionFigureSvg(rows: BoardMotionRow[]): string {
  return rmsBesideLensErrorSvg(rows, BOARD_MOTION_SCALE);
}

function rmsBesideLensErrorSvg(rows: { label: string; rms: number; lensMax: number; rmsText?: string; lensText?: string }[], scale: { rmsMax: number; lensMax: number; barMax: number }): string {
  const { rmsMax, lensMax, barMax } = scale;
  const W = 640, x1 = 20, x2 = 336, rowH = 54;
  const w = (v: number, max: number) => Math.max(+(Math.min(v, max) / max * barMax).toFixed(1), 2);
  let o = `<text x="${x1}" y="26" font-size="16" font-weight="600" fill="${INK}">Reprojection error</text><text x="${x1}" y="48" font-size="14" fill="${INK}">RMS in px, what the report shows</text>`;
  o += `<text x="${x2}" y="26" font-size="16" font-weight="600" fill="${INK}">Lens-model error, worst point</text><text x="${x2}" y="48" font-size="14" fill="${INK}">px, what the calibration is off by</text>`;
  o += `<line x1="${x1}" y1="62" x2="${W - 20}" y2="62" stroke="${INK}" stroke-width="1"/>`;
  let y = 74;
  for (const r of rows) {
    o += `<text x="${x1}" y="${y + 14}" font-size="15" fill="${INK}">${r.label[0].toUpperCase() + r.label.slice(1)}</text>`;
    o += `<rect x="${x1}" y="${y + 22}" width="${w(r.rms, rmsMax)}" height="16" fill="${INK}"/><text x="${x1 + w(r.rms, rmsMax) + 6}" y="${y + 35}" font-size="14" fill="${INK}" ${MONO}>${r.rmsText ?? r.rms}</text>`;
    o += `<rect x="${x2}" y="${y + 22}" width="${w(r.lensMax, lensMax)}" height="16" fill="${RED}"/><text x="${x2 + w(r.lensMax, lensMax) + 6}" y="${y + 35}" font-size="14" fill="${INK}" ${MONO}>${r.lensText ?? r.lensMax}</text>`;
    y += rowH;
  }
  const H = y + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Substrate guide: a board at the limit of its tolerance, as the report shows it and as the model is ---- */

export interface SubstrateRow { label: string; rms: number; focal: string; lensMax: number; rmsText: string; lensText: string }

/** The table under "The short answer" in aluminum-ceramic-or-glass.md. */
export function substrateRowsFromGuide(markdown: string): SubstrateRow[] {
  const from = markdown.indexOf('## The short answer');
  const part = markdown.slice(from, markdown.indexOf('\n## ', from + 1));
  const rows: SubstrateRow[] = [];
  for (const line of part.split('\n')) {
    const r = line.replace(/\u00a0/g, ' ').match(/^\| ([^|]+?) \| ([\d.]+) \| ([+\u2212]?[\d.]+ %) \| ([\d.]+) \|$/);
    if (r) rows.push({ label: r[1], rms: +r[2], focal: r[3], lensMax: +r[4], rmsText: r[2], lensText: r[4] });
  }
  return rows;
}

export const SUBSTRATE_SCALE = { rmsMax: 0.15, lensMax: 3.5, barMax: 232 };

export function substrateFigureSvg(rows: SubstrateRow[]): string {
  return rmsBesideLensErrorSvg(rows, SUBSTRATE_SCALE);
}

/* ---- Camera calibration guide: where the board goes in the frame ---- */

type Quad = [number, number][];

/**
 * Board outlines in a 16:10 frame, in frame fractions (x right, y down).
 * Left: every view in the middle, facing the camera. Right: the corners and edges, tilted, one view running off the frame.
 */
export const COVERAGE_VIEWS: { centered: Quad[]; spread: Quad[] } = {
  centered: [
    [[0.36, 0.33], [0.62, 0.33], [0.62, 0.62], [0.36, 0.62]],
    [[0.40, 0.36], [0.66, 0.36], [0.66, 0.65], [0.40, 0.65]],
    [[0.33, 0.38], [0.59, 0.38], [0.59, 0.67], [0.33, 0.67]],
    [[0.38, 0.30], [0.64, 0.30], [0.64, 0.59], [0.38, 0.59]],
    [[0.42, 0.40], [0.68, 0.40], [0.68, 0.69], [0.42, 0.69]],
  ],
  spread: [
    [[0.02, 0.04], [0.30, 0.08], [0.29, 0.40], [0.03, 0.44]],   // top left, turned
    [[0.70, 0.03], [0.98, 0.06], [0.97, 0.42], [0.72, 0.36]],   // top right, turned the other way
    [[0.03, 0.60], [0.31, 0.56], [0.33, 0.95], [0.02, 0.97]],   // bottom left
    [[0.68, 0.62], [0.97, 0.58], [0.98, 0.96], [0.70, 0.93]],   // bottom right
    [[0.34, 0.30], [0.66, 0.34], [0.66, 0.66], [0.34, 0.70]],   // middle, tilted
    [[0.36, 0.02], [0.64, 0.02], [0.61, 0.24], [0.39, 0.24]],   // top edge, tipped back
    [[0.84, 0.30], [1.08, 0.27], [1.08, 0.73], [0.84, 0.70]],   // runs off the right edge
  ],
};

export function coverageFigureSvg(): string {
  const W = 640, fw = 290, fh = fw / 1.6, top = 14, gap = 20, x0 = 20;
  let o = '';
  const panels: [Quad[], string, string][] = [
    [COVERAGE_VIEWS.centered, 'Every view in the middle', 'The corners of the frame are never measured'],
    [COVERAGE_VIEWS.spread, 'Corners, edges and tilt', 'The whole frame is measured'],
  ];
  panels.forEach(([views, title, sub], i) => {
    const fx = x0 + i * (fw + gap);
    o += `<clipPath id="cov${i}"><rect x="${fx}" y="${top}" width="${fw}" height="${fh}"/></clipPath>`;
    o += `<rect x="${fx}" y="${top}" width="${fw}" height="${fh}" fill="#F4F3EF"/>`;
    o += `<g clip-path="url(#cov${i})">` + views.map((q) => `<polygon points="${q.map(([x, y]) => `${+(fx + x * fw).toFixed(1)},${+(top + y * fh).toFixed(1)}`).join(' ')}" fill="${INK}" fill-opacity="0.10" stroke="${INK}" stroke-width="1.4"/>`).join('') + '</g>';
    o += `<rect x="${fx}" y="${top}" width="${fw}" height="${fh}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
    o += `<text x="${fx}" y="${top + fh + 26}" font-size="16" font-weight="600" fill="${INK}">${title}</text><text x="${fx}" y="${top + fh + 47}" font-size="13.5" fill="${INK}">${sub}</text>`;
  });
  const H = +(top + fh + 60).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Hand-eye guide: the two arrangements ---- */

/** Transform names in each panel; the last one is the unknown. Same names as the guide and OpenCV. */
export const HAND_EYE_PANELS = [
  { title: 'Eye-in-hand', sub: 'Camera on the robot, target fixed in the cell', known: ['T_gripper2base', 'T_target2cam'], unknown: 'T_cam2gripper' },
  { title: 'Eye-to-hand', sub: 'Camera fixed, target on the robot', known: ['T_gripper2base', 'T_target2cam'], unknown: 'T_cam2base' },
] as const;

export function handEyeFigureSvg(): string {
  const W = 640, ph = 300;
  const arrow = (x1: number, y1: number, x2: number, y2: number, color: string, dash = false) => {
    const a = Math.atan2(y2 - y1, x2 - x1), h = 9;
    const p = (d: number) => `${+(x2 - h * Math.cos(a + d)).toFixed(1)},${+(y2 - h * Math.sin(a + d)).toFixed(1)}`;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${dash ? 2 : 1.5}"${dash ? ' stroke-dasharray="6 4"' : ''}/><polygon points="${x2},${y2} ${p(0.4)} ${p(-0.4)}" fill="${color}"/>`;
  };
  const label = (x: number, y: number, t: string, color: string, anchor = 'start') => `<text x="${x}" y="${y}" font-size="13" fill="${color}" text-anchor="${anchor}" ${MONO}>${t}</text>`;
  const board = (x: number, y: number, w: number, h: number) => {
    let b = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`;
    const n = 4, m = 3, cw = w / n, ch = h / m;
    for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) if ((r + c) % 2 === 0) b += `<rect x="${+(x + c * cw).toFixed(1)}" y="${+(y + r * ch).toFixed(1)}" width="${+cw.toFixed(1)}" height="${+ch.toFixed(1)}" fill="${INK}"/>`;
    return b;
  };
  const camera = (x: number, y: number) => `<rect x="${x - 17}" y="${y - 12}" width="34" height="24" fill="#fff" stroke="${INK}" stroke-width="1.5"/><rect x="${x - 7}" y="${y + 12}" width="14" height="9" fill="${INK}"/>`;
  // robot: base block, two links, flange
  const robot = (bx: number, by: number, ex: number, ey: number, fx: number, fy: number) =>
    `<rect x="${bx - 34}" y="${by}" width="68" height="26" fill="${INK}"/><polyline points="${bx},${by} ${ex},${ey} ${fx},${fy}" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${bx}" cy="${by}" r="7" fill="#fff" stroke="${INK}" stroke-width="1.5"/><circle cx="${ex}" cy="${ey}" r="7" fill="#fff" stroke="${INK}" stroke-width="1.5"/><rect x="${fx - 15}" y="${fy - 5}" width="30" height="10" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`;
  let o = '';
  HAND_EYE_PANELS.forEach((p, i) => {
    const y0 = i * ph;
    if (i > 0) o += `<line x1="20" y1="${y0}" x2="${W - 20}" y2="${y0}" stroke="${LINE}" stroke-width="0.8"/>`;
    o += `<text x="20" y="${y0 + 30}" font-size="17" font-weight="600" fill="${INK}">${p.title}</text><text x="20" y="${y0 + 52}" font-size="14" fill="${INK}">${p.sub}</text>`;
    const by = y0 + 256, bx = 120, ex = 190, ey = y0 + 120, fx = 300, fy = y0 + 150;
    o += `<line x1="20" y1="${by + 26}" x2="${W - 20}" y2="${by + 26}" stroke="${INK}" stroke-width="1"/>`;
    o += robot(bx, by, ex, ey, fx, fy);
    o += label(bx, by + 21, 'base', '#fff', 'middle') + label(fx, fy - 12, 'gripper', INK, 'middle');
    // gripper -> base (known, read from the controller)
    o += arrow(fx - 18, fy + 14, bx + 26, by - 10, INK) + label(232, y0 + 228, p.known[0], INK);
    if (i === 0) {
      const cx = fx + 56, cy = fy + 22, tx = 480, ty = y0 + 222;
      o += camera(cx, cy) + label(cx + 24, cy + 2, 'camera', INK);
      o += board(tx, ty, 100, 40) + label(tx + 50, ty - 8, 'target', INK, 'middle');
      o += arrow(tx + 40, ty - 22, cx + 12, cy + 26, INK) + label(456, y0 + 176, p.known[1], INK);
      o += arrow(cx - 4, cy - 16, fx + 12, fy - 8, RED_TEXT, true) + label(cx + 6, cy - 26, p.unknown, RED_TEXT);
    } else {
      const cx = 548, cy = y0 + 96, tx = fx + 22, ty = fy - 14;
      o += `<line x1="${cx}" y1="${cy - 12}" x2="${cx}" y2="${y0 + 66}" stroke="${INK}" stroke-width="3"/><line x1="${cx - 30}" y1="${y0 + 66}" x2="${cx + 30}" y2="${y0 + 66}" stroke="${INK}" stroke-width="3"/>`;
      o += camera(cx, cy) + label(cx - 24, cy + 2, 'camera', INK, 'end');
      o += board(tx, ty, 68, 28) + label(tx + 34, ty + 44, 'target', INK, 'middle');
      o += arrow(tx + 74, ty + 10, cx - 22, cy + 22, INK) + label(tx + 96, ty + 46, p.known[1], INK);
      // camera -> base, drawn as an elbow along the floor so it stays clear of the arm
      o += `<line x1="${cx}" y1="${cy + 24}" x2="${cx}" y2="${by - 6}" stroke="${RED_TEXT}" stroke-width="2" stroke-dasharray="6 4"/>` + arrow(cx, by - 6, bx + 40, by - 6, RED_TEXT, true) + label(380, by - 16, p.unknown, RED_TEXT);
    }
  });
  const H = HAND_EYE_PANELS.length * ph;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Corner detection guide: corners found by marker size and tilt ---- */

export interface DetectionRow { name: string; corners?: number; corners_in_image?: number }
export const CORNER_FIGURE_BITS = [1.5, 2, 2.5, 3, 4, 5.5];
export const CORNER_FIGURE_TILTS = ['0-5', '20-30', '40-50', '55-65'];
const bitKey = (b: number) => (Number.isInteger(b) ? b.toFixed(1) : String(b));

/** Share of corners found, in percent, for each marker size (rows) and tilt band (columns) of the size test. */
export function cornerSizeTiltRows(rows: DetectionRow[]): { bit: number; pct: number[] }[] {
  const by = new Map(rows.map((r) => [r.name, r]));
  return CORNER_FIGURE_BITS.map((bit) => ({
    bit,
    pct: CORNER_FIGURE_TILTS.map((t) => {
      const r = by.get(`size/bit${bitKey(bit)}/tilt${t}`);
      if (!r || !r.corners_in_image) throw new Error(`no row for ${bit} px, tilt ${t}`);
      return (100 * (r.corners ?? 0)) / r.corners_in_image;
    }),
  }));
}

/** Six marker sizes by four tilts: one bar per cell, filled to the share of corners found. */
export function cornerSizeTiltFigureSvg(data: { bit: number; pct: number[] }[]): string {
  const W = 640, x0 = 132, colW = 124, barW = 70, rowH = 36, top = 104;
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">ChArUco corners found</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">By marker size and by tilt, 100 views in each cell</text>`;
  o += `<text x="20" y="${top - 18}" font-size="13" fill="${MUTED}">Marker bit</text>`;
  CORNER_FIGURE_TILTS.forEach((t, j) => {
    o += `<text x="${x0 + j * colW}" y="${top - 18}" font-size="13" fill="${MUTED}">Tilt ${t.replace('-', ' to ')}°</text>`;
  });
  o += `<line x1="20" y1="${top - 8}" x2="${W - 20}" y2="${top - 8}" stroke="${LINE}" stroke-width="0.8"/>`;
  data.forEach((r, i) => {
    const y = top + i * rowH;
    o += `<text x="20" y="${y + 17}" font-size="14" fill="${INK}" ${MONO}>${r.bit.toFixed(1)} px</text>`;
    r.pct.forEach((v, j) => {
      const x = x0 + j * colW, w = +(Math.min(v, 100) / 100 * barW).toFixed(1);
      o += `<rect x="${x}" y="${y + 3}" width="${barW}" height="18" fill="#F4F3EF"/>`;
      if (w > 0) o += `<rect x="${x}" y="${y + 3}" width="${w}" height="18" fill="${v >= 95 ? INK : RED}"/>`;
      o += `<text x="${x + barW + 6}" y="${y + 17}" font-size="13" fill="${INK}" ${MONO}>${v.toFixed(0)} %</text>`;
    });
  });
  const yl = top + data.length * rowH + 14;
  o += `<rect x="20" y="${yl - 11}" width="12" height="12" fill="${INK}"/><text x="38" y="${yl}" font-size="13" fill="${INK}">95 % or more</text>`;
  o += `<rect x="150" y="${yl - 11}" width="12" height="12" fill="${RED}"/><text x="168" y="${yl}" font-size="13" fill="${INK}">less than 95 %</text>`;
  const H = yl + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Thermal guide: model error by where the points come from ---- */

export const THERMAL_FIGURE_METHODS: { key: string; label: string }[] = [
  { key: 'sb', label: 'SB corners as returned' },
  { key: 'sb_subpix9', label: 'SB, then cornerSubPix 9 × 9' },
  { key: 'sb_2x', label: 'SB on the image enlarged 2 ×' },
  { key: 'dots20', label: 'Grid of 20 mm dots' },
];
export const THERMAL_FIGURE_CONDITIONS: { key: string; label: string }[] = [
  { key: 'base', label: 'Blur 1.5 px, 60 levels' },
  { key: 'blur3', label: 'Blur 3 px' },
  { key: 'contrast15', label: '15 levels' },
];
export const THERMAL_FIGURE_LIMIT = 1.5;

type ThermalRun = { as_returned: { model_px: number } | null };
/** Median model error (px) of the runs of each method in each condition, from results.json of the thermal experiment. */
export function thermalModelErrorRows(calibration: Record<string, Record<string, ThermalRun[]>>): { label: string; px: number[] }[] {
  const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  return THERMAL_FIGURE_METHODS.map((m) => ({
    label: m.label,
    px: THERMAL_FIGURE_CONDITIONS.map((c) => median(calibration[c.key][m.key].map((r) => r.as_returned!.model_px))),
  }));
}

export function thermalModelErrorFigureSvg(data: { label: string; px: number[] }[]): string {
  const W = 640, x0 = 222, colW = 142, barW = 72, rowH = 36, top = 104, full = 6;
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">How far the solved thermal camera is from the true one</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">Model error in pixels, simulated 640 × 512 camera, by where the points come from</text>`;
  o += `<text x="20" y="${top - 18}" font-size="13" fill="${MUTED}">Points from</text>`;
  THERMAL_FIGURE_CONDITIONS.forEach((c, j) => {
    o += `<text x="${x0 + j * colW}" y="${top - 18}" font-size="13" fill="${MUTED}">${c.label}</text>`;
  });
  o += `<line x1="20" y1="${top - 8}" x2="${W - 20}" y2="${top - 8}" stroke="${LINE}" stroke-width="0.8"/>`;
  data.forEach((r, i) => {
    const y = top + i * rowH;
    o += `<text x="20" y="${y + 17}" font-size="13.5" fill="${INK}">${r.label}</text>`;
    r.px.forEach((v, j) => {
      const x = x0 + j * colW, w = +(Math.min(v, full) / full * barW).toFixed(1);
      o += `<rect x="${x}" y="${y + 3}" width="${barW}" height="18" fill="#F4F3EF"/>`;
      o += `<rect x="${x}" y="${y + 3}" width="${w}" height="18" fill="${v <= THERMAL_FIGURE_LIMIT ? INK : RED}"/>`;
      o += `<text x="${x + barW + 6}" y="${y + 17}" font-size="13" fill="${INK}" ${MONO}>${v.toFixed(2)}</text>`;
    });
  });
  const yl = top + data.length * rowH + 14;
  o += `<rect x="20" y="${yl - 11}" width="12" height="12" fill="${INK}"/><text x="38" y="${yl}" font-size="13" fill="${INK}">${THERMAL_FIGURE_LIMIT} px or less</text>`;
  o += `<rect x="150" y="${yl - 11}" width="12" height="12" fill="${RED}"/><text x="168" y="${yl}" font-size="13" fill="${INK}">more; a full bar is ${full} px or more</text>`;
  const H = yl + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- ToF guide: depth error over distance, measured with a flat board ---- */

type TofSweepCapture = { measured_mm: number; model_mm: number } | null;
/** Per distance: median measured depth error and the error put into the simulation, from results.json of the ToF experiment. */
export function tofSweepRows(sweep: Record<string, { solved: TofSweepCapture[] }>): { mm: number; measured: number; model: number; found: number }[] {
  const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  return Object.entries(sweep).map(([k, r]) => {
    const ok = r.solved.filter((c): c is { measured_mm: number; model_mm: number } => c !== null);
    return { mm: +k, measured: median(ok.map((c) => c.measured_mm)), model: median(ok.map((c) => c.model_mm)), found: ok.length };
  }).sort((a, b) => a.mm - b.mm);
}

export function tofSweepFigureSvg(rows: { mm: number; measured: number; model: number }[]): string {
  const W = 640, H = 356, x0 = 70, x1 = 610, y0 = 270, y1 = 80, yMax = 35;
  const X = (mm: number) => x0 + (mm - 500) / 2500 * (x1 - x0), Y = (v: number) => y0 - v / yMax * (y0 - y1);
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">Depth error of the simulated ToF camera</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">Read from a flat board whose position comes from the amplitude image</text>`;
  for (const v of [0, 10, 20, 30]) {
    o += `<line x1="${x0}" y1="${Y(v)}" x2="${x1}" y2="${Y(v)}" stroke="${LINE}" stroke-width="0.8"/>`;
    o += `<text x="${x0 - 8}" y="${Y(v) + 4}" font-size="12" text-anchor="end" fill="${MUTED}" ${MONO}>${v}</text>`;
  }
  for (const mm of [500, 1000, 1500, 2000, 2500, 3000]) o += `<text x="${X(mm)}" y="${y0 + 18}" font-size="12" text-anchor="middle" fill="${MUTED}" ${MONO}>${(mm / 1000).toFixed(1)}</text>`;
  o += `<text x="${x0 - 8}" y="${y1 - 14}" font-size="12" text-anchor="end" fill="${MUTED}">mm</text>`;
  o += `<text x="${x1}" y="${y0 + 38}" font-size="12" text-anchor="end" fill="${MUTED}">Distance to the board, m</text>`;
  o += `<polyline fill="none" stroke="${INK}" stroke-width="1.5" points="${rows.map((r) => `${X(r.mm).toFixed(1)},${Y(r.model).toFixed(1)}`).join(' ')}"/>`;
  for (const r of rows) o += `<circle cx="${X(r.mm).toFixed(1)}" cy="${Y(r.measured).toFixed(1)}" r="4.5" fill="${RED}"/>`;
  o += `<line x1="20" y1="${H - 14}" x2="44" y2="${H - 14}" stroke="${INK}" stroke-width="1.5"/><text x="50" y="${H - 10}" font-size="13" fill="${INK}">error put into the simulation</text>`;
  o += `<circle cx="262" cy="${H - 14}" r="4.5" fill="${RED}"/><text x="272" y="${H - 10}" font-size="13" fill="${INK}">read from the board, median of 8 calibrations</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Line-scan guide: what each term of the along-line model leaves, on a strip ---- */

export type LineScanStripResiduals = { px: number[]; linear: number[]; projective: number[]; full: number[] };

export function lineScanStripFigureSvg(r: LineScanStripResiduals): string {
  const W = 640, H = 380, x0 = 70, x1 = 610, y0 = 190, half = 110, yMax = 4;
  const X = (px: number) => x0 + px / 4096 * (x1 - x0), Y = (v: number) => y0 - v / yMax * half;
  const path = (v: number[]) => v.map((y, i) => `${X(r.px[i]).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const worst = (v: number[]) => Math.max(...v.map(Math.abs));
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">What each term of the model leaves along the line</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">Position error of the lines of a strip, simulated 4096-pixel line-scan camera</text>`;
  for (const v of [-4, -2, 0, 2, 4]) {
    o += `<line x1="${x0}" y1="${Y(v)}" x2="${x1}" y2="${Y(v)}" stroke="${LINE}" stroke-width="${v === 0 ? 1.2 : 0.8}"/>`;
    o += `<text x="${x0 - 8}" y="${Y(v) + 4}" font-size="12" text-anchor="end" fill="${MUTED}" ${MONO}>${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}</text>`;
  }
  o += `<text x="${x0 - 8}" y="${Y(4) - 14}" font-size="12" text-anchor="end" fill="${MUTED}">mm</text>`;
  for (const px of [0, 1024, 2048, 3072, 4096]) o += `<text x="${X(px)}" y="${y0 + half + 18}" font-size="12" text-anchor="middle" fill="${MUTED}" ${MONO}>${px}</text>`;
  o += `<text x="${x1}" y="${y0 + half + 36}" font-size="12" text-anchor="end" fill="${MUTED}">Pixel along the line</text>`;
  o += `<polyline fill="none" stroke="${RED}" stroke-width="1.6" points="${path(r.linear)}"/>`;
  o += `<polyline fill="none" stroke="${INK}" stroke-width="1.4" stroke-dasharray="5 3" points="${path(r.projective)}"/>`;
  o += `<polyline fill="none" stroke="${INK}" stroke-width="2" points="${path(r.full)}"/>`;
  const yl = H - 12;
  o += `<line x1="20" y1="${yl - 4}" x2="44" y2="${yl - 4}" stroke="${RED}" stroke-width="1.6"/><text x="50" y="${yl}" font-size="13" fill="${INK}">one scale: ${worst(r.linear).toFixed(2)} mm</text>`;
  o += `<line x1="212" y1="${yl - 4}" x2="236" y2="${yl - 4}" stroke="${INK}" stroke-width="1.4" stroke-dasharray="5 3"/><text x="242" y="${yl}" font-size="13" fill="${INK}">with keystone: ${worst(r.projective).toFixed(2)} mm</text>`;
  o += `<line x1="430" y1="${yl - 4}" x2="454" y2="${yl - 4}" stroke="${INK}" stroke-width="2"/><text x="460" y="${yl}" font-size="13" fill="${INK}">and distortion: ${worst(r.full).toFixed(3)} mm</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- LiDAR-camera guide: one target, two views of it ---- */

/** Panel of the sketch, in figure pixels: four holes (one offset, so the layout is not symmetric) and a marker in each corner. */
export const LIDAR_SKETCH = {
  panel: { w: 270, h: 180 },
  holes: [[92, 62], [178, 62], [92, 120], [190, 126]] as [number, number][],
  holeR: 20,
  marker: 34,
  inset: 10,
};

export function lidarCameraFigureSvg(): string {
  const { panel, holes, holeR, marker, inset } = LIDAR_SKETCH;
  const W = 640, top = 64, xs = [25, 345];
  let o = `<text x="${xs[0]}" y="26" font-size="16" font-weight="600" fill="${INK}">What the LiDAR sees</text><text x="${xs[0]}" y="47" font-size="13.5" fill="${INK}">Points on the panel, gaps at the holes</text>`;
  o += `<text x="${xs[1]}" y="26" font-size="16" font-weight="600" fill="${INK}">What the camera sees</text><text x="${xs[1]}" y="47" font-size="13.5" fill="${INK}">Markers, and from their pose the holes</text>`;
  // LiDAR side: scan lines of returns, none inside a hole
  let dots = '';
  for (let y = 6; y < panel.h; y += 9) for (let x = 5; x < panel.w; x += 7) {
    if (holes.some(([hx, hy]) => Math.hypot(x - hx, y - hy) < holeR)) continue;
    dots += `<circle cx="${xs[0] + x}" cy="${top + y}" r="1.3" fill="${INK}"/>`;
  }
  o += dots;
  // camera side: the printed panel
  o += `<rect x="${xs[1]}" y="${top}" width="${panel.w}" height="${panel.h}" fill="#fff" stroke="${INK}" stroke-width="1.5"/>`;
  const corners: [number, number][] = [[inset, inset], [panel.w - inset - marker, inset], [inset, panel.h - inset - marker], [panel.w - inset - marker, panel.h - inset - marker]];
  corners.forEach(([mx, my], i) => {
    o += renderPatternSvg({ ...base, type: 'Marker sheet', rows: 1, cols: 1, square: marker, marker, dict: 'DICT_4X4_50', startId: i }, xs[1] + mx, top + my);
  });
  for (const [hx, hy] of holes) o += `<circle cx="${xs[1] + hx}" cy="${top + hy}" r="${holeR}" fill="#F4F3EF" stroke="${INK}" stroke-width="1.2"/>`;
  // the same four centers in both views
  xs.forEach((x0) => {
    for (const [hx, hy] of holes) {
      const cx = x0 + hx, cy = top + hy;
      if (x0 === xs[0]) o += `<circle cx="${cx}" cy="${cy}" r="${holeR}" fill="none" stroke="${RED_TEXT}" stroke-width="1.4"/>`;
      o += `<line x1="${cx - 6}" y1="${cy}" x2="${cx + 6}" y2="${cy}" stroke="${RED_TEXT}" stroke-width="1.6"/><line x1="${cx}" y1="${cy - 6}" x2="${cx}" y2="${cy + 6}" stroke="${RED_TEXT}" stroke-width="1.6"/>`;
    }
  });
  const ty = top + panel.h + 30;
  o += `<text x="${xs[0]}" y="${ty}" font-size="13.5" fill="${INK}">Circle fit around each gap</text><text x="${xs[1]}" y="${ty}" font-size="13.5" fill="${INK}">Hole positions from the board layout</text>`;
  o += `<text x="${W / 2}" y="${ty + 34}" text-anchor="middle" font-size="14.5" fill="${INK}">The same four hole centers in both frames: a rigid fit gives <tspan ${MONO} fill="${RED_TEXT}">T_cam_lidar</tspan></text>`;
  const H = ty + 50;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

// ── Plumbline page: figures drawn from what the app reports for its sample images (src/lib/software.ts) ──

const svgOpen = (w: number, h: number, label: string, x0 = 0, y0 = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" role="img" aria-label="${label}">`;

export const ERROR_BARS = { w: 480, h: 190, left: 42, top: 12, bottom: 26, max: 0.08, ticks: [0, 0.02, 0.04, 0.06, 0.08] };

/** Vertical scale for a set of errors: the fine one up to 0.08 px, otherwise steps of 0.1 px up to the first tick above the tallest bar. */
export function errorBarsScale(errors: readonly number[]): { max: number; ticks: number[] } {
  const top = Math.max(...errors);
  if (top <= ERROR_BARS.max) return { max: ERROR_BARS.max, ticks: [...ERROR_BARS.ticks] };
  const steps = Math.ceil(top / 0.1 - 1e-9);
  const ticks = Array.from({ length: steps + 1 }, (_, i) => +(i * 0.1).toFixed(1));
  return { max: ticks[steps], ticks };
}

/** One bar per image, error in px. `leftOut` (one index or several) draws those images as red outlines marked "out". */
export function errorBarsFigureSvg(errors: readonly number[], opts: { leftOut?: number | readonly number[]; label: string }): string {
  const B = ERROR_BARS, S = errorBarsScale(errors);
  const out = opts.leftOut === undefined ? [] : typeof opts.leftOut === 'number' ? [opts.leftOut] : [...opts.leftOut];
  const plotH = B.h - B.top - B.bottom, step = (B.w - B.left) / errors.length;
  const y = (v: number) => +(B.top + plotH * (1 - v / S.max)).toFixed(2);
  const two = (n: number) => String(n).padStart(2, '0');
  let o = svgOpen(B.w, B.h, opts.label);
  for (const t of S.ticks) {
    o += `<line x1="${B.left}" x2="${B.w}" y1="${y(t)}" y2="${y(t)}" stroke="#D6D3CB" stroke-width="1"/>`;
    o += `<text x="${B.left - 6}" y="${y(t) + 4.5}" text-anchor="end" font-size="13" fill="${MUTED}" ${MONO}>${t.toFixed(2)}</text>`;
  }
  errors.forEach((v, i) => {
    const x = +(B.left + i * step + 3).toFixed(2), w = +(step - 6).toFixed(2), h = +(y(0) - y(v)).toFixed(2);
    o += out.includes(i)
      ? `<rect x="${x + 0.75}" y="${y(v) + 0.75}" width="${w - 1.5}" height="${+(h - 0.75).toFixed(2)}" fill="none" stroke="${RED}" stroke-width="1.5"/>`
      : `<rect x="${x}" y="${y(v)}" width="${w}" height="${h}" fill="${INK}"/>`;
  });
  if (out.length === 0) {
    o += `<text x="${B.left}" y="${B.h - 7}" font-size="13" fill="${MUTED}" ${MONO}>image 01</text>`;
    o += `<text x="${B.w}" y="${B.h - 7}" text-anchor="end" font-size="13" fill="${MUTED}" ${MONO}>image ${two(errors.length)}</text>`;
  } else {
    for (const i of out) o += `<text x="${+(B.left + i * step + step / 2).toFixed(2)}" y="${B.h - 7}" text-anchor="middle" font-size="13" fill="${RED_TEXT}" ${MONO}>out</text>`;
  }
  return o + '</svg>';
}

/** Coverage map: cells shaded by corner count, empty cells outlined in red. */
export function coverageMapFigureSvg(grid: readonly (readonly number[])[], label: string): string {
  const C = 24, max = Math.max(...grid.flat());
  let o = svgOpen(grid[0].length * C + 2, grid.length * C + 2, label, -1, -1);
  grid.forEach((row, r) => row.forEach((n, c) => {
    o += n > 0
      ? `<rect x="${c * C + 1}" y="${r * C + 1}" width="${C - 2}" height="${C - 2}" fill="${INK}" opacity="${(0.14 + 0.86 * (n / max)).toFixed(2)}"/>`
      : `<rect x="${c * C + 2}" y="${r * C + 2}" width="${C - 4}" height="${C - 4}" fill="none" stroke="${RED}" stroke-width="1.5"/>`;
  }));
  return o + '</svg>';
}

/** Boards of the same-IDs figure: the 10 × 7 ChArUco board of the multi-board guide, and its twin. */
export const SAME_IDS_BOARD: PatternSpec = { ...base, type: 'ChArUco', rows: 7, cols: 10, square: 30, marker: 22 };

export interface SameIdsCase { key: 'same' | 'same_check_off' | 'separate'; second_start: number; check_markers: boolean; markers: number; points: [number, number][]; on_board1: boolean[]; on_board2: boolean[] }
export interface SameIdsData { opencv: string; gap_mm: number; board_mm: [number, number]; cases: SameIdsCase[] }

/**
 * Two boards side by side, twice: with the same marker IDs and with separate ones, and the corners OpenCV's
 * CharucoDetector returns for board 1. Corners in the right place on board 1 are green, corners anywhere else red.
 */
export function sameIdsFigureSvg(data: SameIdsData): string {
  const W = 640;
  const r = (v: number) => +v.toFixed(2);
  const [bw, bh] = data.board_mm, total = 2 * bw + data.gap_mm;
  const s = (W - 40) / total, x0 = 20;
  const rowHeight = (lines: number) => 34 + bh * s + 30 + lines * 22 + 14;
  const get = (k: SameIdsCase['key']) => data.cases.find((c) => c.key === k)!;
  const rows: { title: string; second: number; dots: SameIdsCase; lines: [string, boolean][] }[] = [
    {
      title: 'Both boards with marker IDs 0–34', second: 0, dots: get('same_check_off'),
      lines: [[`OpenCV 4.8 and later: ${get('same').points.length} corners, the image is dropped`, false],
        [`With the check switched off: ${get('same_check_off').points.length} corners, ${get('same_check_off').on_board1.filter((x) => !x).length} on the wrong board`, true]],
    },
    {
      title: 'Board 1 with IDs 0–34, board 2 with IDs 35–69', second: 35, dots: get('separate'),
      lines: [[`${get('separate').points.length} corners, ${get('separate').on_board1.filter(Boolean).length} on board 1`, false]],
    },
  ];
  let o = '', top = 0;
  rows.forEach((row, i) => {
    const y0 = top + 34;
    o += `<text x="${x0}" y="${top + 22}" font-size="17" font-weight="600" fill="${INK}">${row.title}</text>`;
    [0, row.second].forEach((start, b) => {
      const bx = x0 + b * (bw + data.gap_mm) * s;
      o += `<g transform="translate(${r(bx)} ${y0}) scale(${+s.toFixed(5)})"><rect x="-4" y="-4" width="${bw + 8}" height="${bh + 8}" fill="#fff" stroke="${LINE}" stroke-width="${+(1 / s).toFixed(3)}"/>${renderPatternSvg({ ...SAME_IDS_BOARD, startId: start }, 0, 0)}</g>`;
      o += `<text x="${r(bx + bw * s / 2)}" y="${r(y0 + bh * s + 18)}" text-anchor="middle" font-size="13" fill="${MUTED}">Board ${b + 1}</text>`;
    });
    row.dots.points.forEach(([px, py], k) => {
      o += `<circle cx="${r(x0 + px * s)}" cy="${r(y0 + py * s)}" r="3.4" fill="${row.dots.on_board1[k] ? OK : RED}" stroke="#fff" stroke-width="0.9"/>`;
    });
    row.lines.forEach(([t, red], k) => {
      o += `<text x="${x0}" y="${r(y0 + bh * s + 48 + k * 22)}" font-size="15" fill="${red ? RED : INK}" ${MONO}>${t}</text>`;
    });
    if (i > 0) o += `<line x1="20" y1="${r(top)}" x2="${W - 20}" y2="${r(top)}" stroke="${LINE}" stroke-width="1"/>`;
    top += rowHeight(row.lines.length);
  });
  const H = r(top);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Image-count guide: the report beside the model error, for a few counts and for images that all look alike ---- */

export interface ImageCountRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

/** The counts shown in the first figure of how-many-calibration-images.md, read from its two tables. */
export const IMAGE_COUNT_FIGURE_COUNTS = [3, 5, 10, 20, 40];
export const IMAGE_COUNT_FIGURE_MIDDLE = 20;

export function imageCountRowsFromGuide(markdown: string): ImageCountRow[] {
  const section = (heading: string) => { const from = markdown.indexOf(heading); return markdown.slice(from, markdown.indexOf('\n## ', from + 1)); };
  const rows: ImageCountRow[] = [];
  for (const line of section('## The numbers').split('\n')) {
    const r = line.match(/^\| (\d+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| /);
    if (r && IMAGE_COUNT_FIGURE_COUNTS.includes(+r[1])) rows.push({ label: `${r[1]} images, spread over the frame`, rms: +r[2], lensMax: +r[4], rmsText: r[2], lensText: r[4] });
  }
  for (const line of section('## More of the same image does not help').split('\n')) {
    const r = line.match(/^\| (\d+) \| ([\d.]+) \| ([\d.]+) \| /);
    if (r && +r[1] === IMAGE_COUNT_FIGURE_MIDDLE) rows.push({ label: `${r[1]} images, all near the middle`, rms: +r[2], lensMax: +r[3], rmsText: r[2], lensText: r[3] });
  }
  return rows;
}

export const IMAGE_COUNT_SCALE = { rmsMax: 0.15, lensMax: 7, barMax: 232 };

/** The middle-of-the-frame row runs off the scale on purpose; its bar is clipped and the number says how far. */
export function imageCountFigureSvg(rows: ImageCountRow[]): string {
  return rmsBesideLensErrorSvg(rows, IMAGE_COUNT_SCALE);
}

export interface HandEyeRotationRow { stepDeg: number; pointMm: number }

/** Median of the saved sessions of one case of the hand-eye experiment: rotation between poses and error at the work point. */
export function handEyeRotationRows(cases: Record<string, { step_deg: number | null; Park: number[] | null }[]>, names: string[]): HandEyeRotationRow[] {
  const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return names.map((n) => ({ stepDeg: median(cases[n].map((r) => r.step_deg!)), pointMm: median(cases[n].filter((r) => r.Park).map((r) => r.Park![2])) }));
}

/** Millimeters as the hand-eye guide prints them: whole from 100 mm, one decimal from 1 mm, two below. */
export const fmtMm = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));

/**
 * Hand-eye error at a point 500 mm in front of the camera against how far the robot rotates between poses.
 * Horizontal bars on a logarithmic scale from 0.05 to 20 mm; bars of 1 mm and more are red.
 */
export function handEyeRotationFigureSvg(rows: HandEyeRotationRow[]): string {
  const W = 640, left = 215, right = 80, top = 46, rowH = 34, lo = 0.05, hi = 20;
  const barMax = W - left - right, H = top + rows.length * rowH + 40;
  const x = (mm: number) => (Math.log(mm / lo) / Math.log(hi / lo)) * barMax;
  const r = (v: number) => +v.toFixed(1);
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">Rotation between poses</text><text x="${left}" y="24" font-size="15.5" font-weight="600" fill="${INK}">Error 500 mm in front of the camera</text>`;
  for (const tick of [0.1, 1, 10]) {
    const tx = r(left + x(tick));
    o += `<line x1="${tx}" y1="${top - 8}" x2="${tx}" y2="${top + rows.length * rowH}" stroke="${LINE}" stroke-width="1" stroke-dasharray="3 3"/><text x="${tx}" y="${top + rows.length * rowH + 18}" text-anchor="middle" font-size="12.5" fill="${MUTED}" ${MONO}>${tick} mm</text>`;
  }
  rows.forEach((row, i) => {
    const y = top + i * rowH, bad = row.pointMm >= 1, w = r(Math.max(2, x(row.pointMm)));
    o += `<text x="20" y="${y + 19}" font-size="14.5" fill="${INK}" ${MONO}>about ${row.stepDeg.toFixed(0)}°</text>`;
    o += `<rect x="${left}" y="${y + 4}" width="${w}" height="20" fill="${bad ? RED : INK}"/>`;
    o += `<text x="${r(left + w + 8)}" y="${y + 19}" font-size="14.5" font-weight="${bad ? 600 : 400}" fill="${bad ? RED_TEXT : INK}" ${MONO}>${fmtMm(row.pointMm)} mm</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

export const HAND_EYE_ROTATION_CASES = ['tilt_2', 'tilt_5', 'tilt_10', 'tilt_20', 'tilt_30', 'tilt_45'];

export interface CameraImuMotionRow { label: string; transMm: number }
export const CAMERA_IMU_MOTION_CASES: [string, string][] = [
  ['brisk', 'All axes, twice the pace'],
  ['baseline', 'All axes, steady pace'],
  ['slow', 'All axes, half the pace'],
  ['no_translation', 'Rotation only'],
  ['one_rotation_axis', 'Rotation about one axis'],
  ['no_rotation', 'No rotation'],
];

/** Median translation error of the saved recordings of each motion case of the camera-IMU experiment. */
export function cameraImuMotionRows(cases: Record<string, { trans_mm?: number }[]>): CameraImuMotionRow[] {
  const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return CAMERA_IMU_MOTION_CASES.map(([name, label]) => ({ label, transMm: median(cases[name].filter((r) => r.trans_mm !== undefined).map((r) => r.trans_mm!)) }));
}

/**
 * Error of the camera-to-IMU position against how the rig was moved during the recording.
 * Horizontal bars on a logarithmic scale from 0.5 to 150 mm; bars of 5 mm and more are red.
 */
export function cameraImuMotionFigureSvg(rows: CameraImuMotionRow[]): string {
  const W = 640, left = 232, right = 84, top = 46, rowH = 34, lo = 0.5, hi = 150;
  const barMax = W - left - right, H = top + rows.length * rowH + 40;
  const x = (mm: number) => (Math.log(mm / lo) / Math.log(hi / lo)) * barMax;
  const r = (v: number) => +v.toFixed(1);
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">How the rig was moved</text><text x="${left}" y="24" font-size="15.5" font-weight="600" fill="${INK}">Error in the IMU position</text>`;
  for (const tick of [1, 10, 100]) {
    const tx = r(left + x(tick));
    o += `<line x1="${tx}" y1="${top - 8}" x2="${tx}" y2="${top + rows.length * rowH}" stroke="${LINE}" stroke-width="1" stroke-dasharray="3 3"/><text x="${tx}" y="${top + rows.length * rowH + 18}" text-anchor="middle" font-size="12.5" fill="${MUTED}" ${MONO}>${tick} mm</text>`;
  }
  rows.forEach((row, i) => {
    const y = top + i * rowH, bad = row.transMm >= 5, w = r(Math.max(2, x(row.transMm)));
    o += `<text x="20" y="${y + 19}" font-size="14" fill="${INK}">${row.label}</text>`;
    o += `<rect x="${left}" y="${y + 4}" width="${w}" height="20" fill="${bad ? RED : INK}"/>`;
    o += `<text x="${r(left + w + 8)}" y="${y + 19}" font-size="14.5" font-weight="${bad ? 600 : 400}" fill="${bad ? RED_TEXT : INK}" ${MONO}>${fmtMm(row.transMm)} mm</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

export interface LidarUsableRow { lidar: string; distance: [number, number]; placements: number; usable: number; hole_diameter_mm: number }
export const LIDAR_FIGURE_LIDARS = ['16 lines', '32 lines', '64 lines', '128 lines', 'dense'];
export const LIDAR_FIGURE_DISTANCES: [number, number][] = [[1.5, 2.5], [2.5, 4], [4, 6], [6, 8]];

/**
 * A grid of LiDAR patterns against distance bands: the share of panel placements in which all four 120 mm holes were found.
 * Cells under 50 % are red, cells under 95 % gray.
 */
export function lidarUsableFigureSvg(rows: LidarUsableRow[]): string {
  const W = 640, left = 150, top = 64, cw = (W - left - 20) / LIDAR_FIGURE_DISTANCES.length, ch = 40;
  const H = top + LIDAR_FIGURE_LIDARS.length * ch + 16;
  const label: Record<string, string> = { dense: 'Dense cloud' };
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">Placements with all four holes found</text>`;
  LIDAR_FIGURE_DISTANCES.forEach(([a, b], j) => { o += `<text x="${left + j * cw + cw / 2}" y="${top - 12}" text-anchor="middle" font-size="13.5" fill="${MUTED}" ${MONO}>${a} to ${b} m</text>`; });
  LIDAR_FIGURE_LIDARS.forEach((lidar, i) => {
    const y = top + i * ch;
    o += `<text x="20" y="${y + 25}" font-size="14.5" fill="${INK}">${label[lidar] ?? lidar}</text>`;
    LIDAR_FIGURE_DISTANCES.forEach(([a, b], j) => {
      const r = rows.find((x) => x.lidar === lidar && x.hole_diameter_mm === 120 && x.distance[0] === a && x.distance[1] === b)!;
      const pct = Math.round((100 * r.usable) / r.placements), bad = pct < 50, mid = pct < 95;
      o += `<rect x="${left + j * cw + 2}" y="${y + 2}" width="${cw - 4}" height="${ch - 4}" fill="${bad ? RED : mid ? '#E7E5DE' : '#fff'}" stroke="${LINE}" stroke-width="1"/>`;
      o += `<text x="${left + j * cw + cw / 2}" y="${y + 26}" text-anchor="middle" font-size="15" font-weight="${bad ? 600 : 400}" fill="${bad ? '#fff' : INK}" ${MONO}>${pct} %</text>`;
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* USAF guide: in how many looks three bars are counted, by lens blur and bar width on the sensor. */
export interface UsafLooks { freqs_cycles_per_pixel: number[]; nyquist_index: number; looks: number; cases: Record<string, { blur: number; threshold: number; noise: number; chart_contrast: number; counts: number[][] }> }
export const USAF_FIGURE_CASES: [string, string][] = [['pixels only', 'No lens blur'], ['blur 0.3', 'Blur 0.3 px'], ['blur 0.5', 'Blur 0.5 px'], ['blur 0.8', 'Blur 0.8 px'], ['blur 1.2', 'Blur 1.2 px']];
export const USAF_FIGURE_ELEMENTS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
export const usafThreeBarsPct = (d: UsafLooks, name: string, element: number): number => Math.round((100 * d.cases[name].counts.filter((c) => c[element] === 3).length) / d.looks);
export const usafBarWidthPx = (d: UsafLooks, element: number): string => (0.5 / d.freqs_cycles_per_pixel[element]).toFixed(2);
export function usafThreeBarsFigureSvg(d: UsafLooks): string {
  const W = 640, left = 128, top = 86, cw = (W - left - 16) / USAF_FIGURE_ELEMENTS.length, ch = 40;
  const H = top + USAF_FIGURE_CASES.length * ch + 16;
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">Looks in which three bars were counted, %</text>`;
  o += `<text x="${left}" y="50" font-size="13" fill="${MUTED}">Width of one bar on the sensor, px</text>`;
  USAF_FIGURE_ELEMENTS.forEach((e, j) => { o += `<text x="${left + j * cw + cw / 2}" y="${top - 12}" text-anchor="middle" font-size="13.5" fill="${e === d.nyquist_index ? INK : MUTED}" font-weight="${e === d.nyquist_index ? 600 : 400}" ${MONO}>${usafBarWidthPx(d, e)}</text>`; });
  USAF_FIGURE_CASES.forEach(([name, label], i) => {
    const y = top + i * ch;
    o += `<text x="20" y="${y + 25}" font-size="14.5" fill="${INK}">${label}</text>`;
    USAF_FIGURE_ELEMENTS.forEach((e, j) => {
      const pct = usafThreeBarsPct(d, name, e), luck = pct > 0 && pct < 100;
      o += `<rect x="${left + j * cw + 2}" y="${y + 2}" width="${cw - 4}" height="${ch - 4}" fill="${luck ? RED : pct === 100 ? '#fff' : '#E7E5DE'}" stroke="${LINE}" stroke-width="1"/>`;
      o += `<text x="${left + j * cw + cw / 2}" y="${y + 26}" text-anchor="middle" font-size="15" font-weight="${luck ? 600 : 400}" fill="${luck ? '#fff' : pct === 100 ? INK : MUTED}" ${MONO}>${pct}</text>`;
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* OpenCV step-by-step guide: how far the solved lens model is off, by how the 20 views were taken. */
export interface OpencvStepsSession { default: { model_worst: number } | null }
export const OPENCV_STEPS_ARMS: [string, string][] = [
  ['tilt_15_to_25', 'Across the frame, tilted 15 to 25°'],
  ['as_in_the_guide', 'Across the frame, tilted 5 to 45°'],
  ['one_distance', 'Same, all at one distance'],
  ['tilt_40_to_60', 'Tilted 40 to 60°'],
  ['tilt_under_5', 'Tilted under 5°'],
  ['middle_only', 'Always in the middle of the frame'],
];
export const opencvStepsWorst = (results: Record<string, OpencvStepsSession[]>, arm: string): number => {
  const v = results[arm].filter((s) => s.default).map((s) => s.default!.model_worst).sort((a, b) => a - b), m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
export function opencvStepsFigureSvg(results: Record<string, OpencvStepsSession[]>): string {
  const W = 640, left = 286, right = 84, top = 46, rowH = 34, lo = 0.05, hi = 5;
  const barMax = W - left - right, H = top + OPENCV_STEPS_ARMS.length * rowH + 40;
  const x = (px: number) => (Math.log(px / lo) / Math.log(hi / lo)) * barMax;
  const r = (v: number) => +v.toFixed(1);
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">How the 20 views were taken</text><text x="${left}" y="24" font-size="15.5" font-weight="600" fill="${INK}">Largest error of the lens model</text>`;
  for (const tick of [0.1, 1]) {
    const tx = r(left + x(tick));
    o += `<line x1="${tx}" y1="${top - 8}" x2="${tx}" y2="${top + OPENCV_STEPS_ARMS.length * rowH}" stroke="${LINE}" stroke-width="1" stroke-dasharray="3 3"/><text x="${tx}" y="${top + OPENCV_STEPS_ARMS.length * rowH + 18}" text-anchor="middle" font-size="12.5" fill="${MUTED}" ${MONO}>${tick} px</text>`;
  }
  OPENCV_STEPS_ARMS.forEach(([arm, label], i) => {
    const v = opencvStepsWorst(results, arm), y = top + i * rowH, bad = v >= 0.5, w = r(Math.max(2, x(v)));
    o += `<text x="20" y="${y + 19}" font-size="14" fill="${INK}">${label}</text>`;
    o += `<rect x="${left}" y="${y + 4}" width="${w}" height="20" fill="${bad ? RED : INK}"/>`;
    o += `<rect x="${r(left + w + 4)}" y="${y + 4}" width="72" height="20" fill="#fff"/>`;
    o += `<text x="${r(left + w + 8)}" y="${y + 19}" font-size="14.5" font-weight="${bad ? 600 : 400}" fill="${bad ? RED_TEXT : INK}" ${MONO}>${v.toFixed(2)} px</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Stereo guide: worst depth error 1 m away for a few ways of calibrating the same pair ---- */

export interface StereoSession { failed?: boolean; range_worst_1000: number }
export interface StereoCase { name: string; sessions: StereoSession[] }
export const STEREO_FIGURE_CASES: [string, string][] = [
  ['pairs_5', '5 pairs'],
  ['pairs_10', '10 pairs'],
  ['pairs_20', '20 pairs'],
  ['pairs_40', '40 pairs'],
  ['partial', '20 pairs, board partly out of frame'],
  ['middle', '20 pairs, board held in the middle'],
  ['moved_1mm', '20 pairs, board moved 1 mm between shots'],
  ['square_1pct_large', '20 pairs, squares entered 1 % too large'],
];
export interface StereoFigureRow { label: string; depthMm: number }

/** Median over the saved sessions of the worst depth error 1 m away, for the cases the figure shows. */
export function stereoFigureRows(cases: StereoCase[]): StereoFigureRow[] {
  const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  return STEREO_FIGURE_CASES.map(([name, label]) => {
    const c = cases.find((x) => x.name === name);
    if (!c) throw new Error(`stereo case ${name} missing`);
    return { label, depthMm: median(c.sessions.filter((s) => !s.failed).map((s) => s.range_worst_1000)) };
  });
}

/** Millimeters as the stereo guide prints them: whole from 100 mm, one decimal below. */
export const fmtDepthMm = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(1));

/** Horizontal bars on a logarithmic scale from 0.5 to 200 mm; bars of 5 mm and more are red. */
export function stereoDepthFigureSvg(rows: StereoFigureRow[]): string {
  const W = 640, left = 300, right = 80, top = 46, rowH = 34, lo = 0.5, hi = 200;
  const barMax = W - left - right, H = top + rows.length * rowH + 40;
  const x = (mm: number) => (Math.log(mm / lo) / Math.log(hi / lo)) * barMax;
  const r = (v: number) => +v.toFixed(1);
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">How the pair was calibrated</text><text x="${left}" y="24" font-size="15.5" font-weight="600" fill="${INK}">Worst depth error 1 m away</text>`;
  for (const tick of [1, 10, 100]) {
    const tx = r(left + x(tick));
    o += `<line x1="${tx}" y1="${top - 8}" x2="${tx}" y2="${top + rows.length * rowH}" stroke="${LINE}" stroke-width="1" stroke-dasharray="3 3"/><text x="${tx}" y="${top + rows.length * rowH + 18}" text-anchor="middle" font-size="12.5" fill="${MUTED}" ${MONO}>${tick} mm</text>`;
  }
  rows.forEach((row, i) => {
    const y = top + i * rowH, bad = row.depthMm >= 5, w = r(Math.max(2, x(row.depthMm)));
    o += `<text x="20" y="${y + 19}" font-size="14" fill="${INK}">${row.label}</text>`;
    o += `<rect x="${left}" y="${y + 4}" width="${w}" height="20" fill="${bad ? RED : INK}"/>`;
    o += `<text x="${r(left + w + 8)}" y="${y + 19}" font-size="14.5" font-weight="${bad ? 600 : 400}" fill="${bad ? RED_TEXT : INK}" ${MONO}>${fmtDepthMm(row.depthMm)} mm</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Board-tilt guide: the report beside the model error for six bands of tilt ---- */

export interface BoardTiltRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

/** The six tilt bands of the first table of calibration-board-tilt-angle.md; the mixed row is left out of the figure. */
export function boardTiltRowsFromGuide(markdown: string): BoardTiltRow[] {
  const from = markdown.indexOf('## The numbers');
  const section = markdown.slice(from, markdown.indexOf('\n## ', from + 1));
  const rows: BoardTiltRow[] = [];
  for (const line of section.split('\n')) {
    const r = line.match(/^\| (\d+ to \d+°) \| ([\d.]+) \| [\d.]+ \| [\d.]+ \| ([\d.]+) \| /);
    if (r) rows.push({ label: `Tilted ${r[1]}`, rms: +r[2], lensMax: +r[3], rmsText: r[2], lensText: r[3] });
  }
  return rows;
}

export const BOARD_TILT_SCALE = { rmsMax: 0.3, lensMax: 4, barMax: 232 };

/** The under-5° row runs off the scale on purpose; its bar is clipped and the number says how far. */
export function boardTiltFigureSvg(rows: BoardTiltRow[]): string {
  return rmsBesideLensErrorSvg(rows, BOARD_TILT_SCALE);
}

/* ---- Distortion-model guide: the report beside the model error for three lenses and the models fitted to them ---- */

export interface DistortionModelSession { failed?: boolean; rms: number; model_worst: number }
export interface DistortionModelCase { lens: string; placement: string; model: string; terms: number; sessions: DistortionModelSession[] }
export interface DistortionModelRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

export const DISTORTION_MODEL_FIGURE_ROWS: readonly { lens: string; model: string; label: string }[] = [
  { lens: 'standard', model: 'default5', label: 'Standard lens, 5 terms' },
  { lens: 'standard', model: 'tilted14', label: 'Standard lens, 14 terms' },
  { lens: 'wide', model: 'default5', label: 'Wide lens, 5 terms' },
  { lens: 'wide', model: 'rational8', label: 'Wide lens, 8 terms' },
  { lens: 'fisheye', model: 'default5', label: 'Fisheye lens, 5 terms' },
  { lens: 'fisheye', model: 'rational8', label: 'Fisheye lens, 8 terms' },
  { lens: 'fisheye', model: 'fisheye4', label: 'Fisheye lens, fisheye model' },
];

const medianOf = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Medians over the sessions of docs/content/experiments/distortion-model/results/sessions.json, board everywhere in the frame. */
export function distortionModelRows(cases: DistortionModelCase[]): DistortionModelRow[] {
  return DISTORTION_MODEL_FIGURE_ROWS.map(({ lens, model, label }) => {
    const c = cases.find((x) => x.lens === lens && x.placement === 'everywhere' && x.model === model);
    if (!c) throw new Error(`no case ${lens} ${model}`);
    const ok = c.sessions.filter((s) => !s.failed);
    const rms = medianOf(ok.map((s) => s.rms)), lensMax = medianOf(ok.map((s) => s.model_worst));
    return { label, rms, lensMax, rmsText: rms.toFixed(3), lensText: lensMax > 1000 ? 'over 1000' : lensMax.toFixed(2) };
  });
}

export const DISTORTION_MODEL_SCALE = { rmsMax: 1.0, lensMax: 6, barMax: 232 };

/** The fisheye lens through 5 terms runs off both scales on purpose; its bars are clipped and the text says how far. */
export function distortionModelFigureSvg(rows: DistortionModelRow[]): string {
  return rmsBesideLensErrorSvg(rows, DISTORTION_MODEL_SCALE);
}

/* ---- Fisheye guide: the report beside the model error for six ways of calibrating the same fisheye ---- */

export interface FisheyeSession { failed?: boolean; rms: number; band_worst: Record<string, number> }
export interface FisheyeCase { placement: string; model: string; sessions: FisheyeSession[] }
export interface FisheyeRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

export const FISHEYE_FIGURE_ROWS: readonly { placement: string; model: string; label: string }[] = [
  { placement: 'middle', model: '4 terms', label: 'Board in the middle' },
  { placement: 'whole', model: '4 terms', label: 'Whole board, anywhere' },
  { placement: 'partial', model: '4 terms', label: 'Board partly out of frame' },
  { placement: 'mixed', model: '4 terms', label: 'Half whole, half partial' },
  { placement: 'whole', model: '2 terms', label: 'Whole board, 2 coefficients' },
  { placement: 'whole', model: 'no recompute', label: 'Whole board, no RECOMPUTE_EXTRINSIC' },
];

/** Medians over the sessions of docs/content/experiments/fisheye-calibration/results/sessions.json, judged out to 84° off axis. */
export function fisheyeRows(cases: FisheyeCase[]): FisheyeRow[] {
  return FISHEYE_FIGURE_ROWS.map(({ placement, model, label }) => {
    const c = cases.find((x) => x.placement === placement && x.model === model);
    if (!c) throw new Error(`no case ${placement} ${model}`);
    const ok = c.sessions.filter((s) => !s.failed);
    const rms = medianOf(ok.map((s) => s.rms)), lensMax = medianOf(ok.map((s) => s.band_worst.all));
    return { label, rms, lensMax, rmsText: rms.toFixed(3), lensText: lensMax.toFixed(2) };
  });
}

export const FISHEYE_SCALE = { rmsMax: 0.3, lensMax: 3, barMax: 232 };

/** The board-in-the-middle and no-RECOMPUTE rows run off the scales on purpose; their bars are clipped and the text says how far. */
export function fisheyeFigureSvg(rows: FisheyeRow[]): string {
  return rmsBesideLensErrorSvg(rows, FISHEYE_SCALE);
}

/* ---- Circle-grid guide: the report beside the model error for a checkerboard and five circle sizes, raw and corrected ---- */

export interface CircleBiasSession { rms: number; model_worst: number }
export interface CircleBiasCase { lens: string; pattern: string; variant: string; sessions: CircleBiasSession[] }
export interface CircleBiasRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

export const CIRCLE_BIAS_FIGURE_ROWS: readonly { pattern: string; variant: string; label: string }[] = [
  { pattern: 'checkerboard', variant: 'raw', label: 'Checkerboard, cornerSubPix' },
  { pattern: 'circles6', variant: 'raw', label: 'Circles 6 to 14 px across' },
  { pattern: 'circles12', variant: 'raw', label: 'Circles 11 to 27 px' },
  { pattern: 'circles18', variant: 'raw', label: 'Circles 17 to 41 px' },
  { pattern: 'circles24', variant: 'raw', label: 'Circles 23 to 55 px' },
  { pattern: 'circles30', variant: 'raw', label: 'Circles 28 to 69 px' },
  { pattern: 'circles30', variant: 'corrected', label: 'Circles 28 to 69 px, offset taken out' },
];

/** Medians over the sessions of docs/content/experiments/circle-grid-bias/results/sessions.json on the standard lens. */
export function circleBiasRows(cases: CircleBiasCase[]): CircleBiasRow[] {
  return CIRCLE_BIAS_FIGURE_ROWS.map(({ pattern, variant, label }) => {
    const c = cases.find((x) => x.lens === 'standard' && x.pattern === pattern && x.variant === variant);
    if (!c) throw new Error(`no case ${pattern} ${variant}`);
    const rms = medianOf(c.sessions.map((s) => s.rms)), lensMax = medianOf(c.sessions.map((s) => s.model_worst));
    return { label, rms, lensMax, rmsText: rms.toFixed(3), lensText: lensMax.toFixed(2) };
  });
}

export const CIRCLE_BIAS_SCALE = { rmsMax: 0.1, lensMax: 0.4, barMax: 232 };

export function circleBiasFigureSvg(rows: CircleBiasRow[]): string {
  return rmsBesideLensErrorSvg(rows, CIRCLE_BIAS_SCALE);
}

/* ---- Refocus guide: the report beside the model error before and after a refocus, and the repairs ---- */

export interface RefocusSessionRow { far: { rms: number; model: number[] }; old_on_near: { rms: number; model: number[] }; touch_up: Record<string, { rms_all: number; model: number[] }>; recalibrated: { rms: number; model: number[] } }
export interface RefocusShiftedRow { old_rms: number; touch_rms_all: number; touch_model: number[] }
export interface RefocusRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

/** Medians over docs/content/experiments/refocus/results/sessions.json and shifted.json. */
export function refocusRows(sessions: RefocusSessionRow[], shifted: RefocusShiftedRow[]): RefocusRow[] {
  const row = (label: string, rms: number[], lens: number[]): RefocusRow => {
    const r = medianOf(rms), l = medianOf(lens);
    return { label, rms: r, lensMax: l, rmsText: r.toFixed(3), lensText: l.toFixed(2) };
  };
  return [
    row('Before the refocus, its own views', sessions.map((s) => s.far.rms), sessions.map((s) => s.far.model[1])),
    row('Old calibration after the refocus', sessions.map((s) => s.old_on_near.rms), sessions.map((s) => s.old_on_near.model[1])),
    row('Focal length refitted from 1 new view', sessions.map((s) => s.touch_up['1'].rms_all), sessions.map((s) => s.touch_up['1'].model[1])),
    row('Full recalibration, 20 new views', sessions.map((s) => s.recalibrated.rms), sessions.map((s) => s.recalibrated.model[1])),
    row('Refit when the principal point moved too', shifted.map((s) => s.touch_rms_all), shifted.map((s) => s.touch_model[1])),
  ];
}

export const REFOCUS_SCALE = { rmsMax: 0.06, lensMax: 8, barMax: 232 };

export function refocusFigureSvg(rows: RefocusRow[]): string {
  return rmsBesideLensErrorSvg(rows, REFOCUS_SCALE);
}

/* ---- Temperature guide: the report beside the model error for a calibration used after the focal length drifted ---- */

export interface TemperatureSessionRow { cold: { rms: number; model: number[] }; cases: Record<string, { old: { rms: number; model: number[] }; touch_up: { rms_all: number; model: number[] } }> }
export interface TemperatureRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

/** Medians over docs/content/experiments/temperature/results/drift.json. */
export function temperatureRows(sessions: TemperatureSessionRow[]): TemperatureRow[] {
  const row = (label: string, rms: number[], lens: number[]): TemperatureRow => {
    const r = medianOf(rms), l = medianOf(lens);
    return { label, rms: r, lensMax: l, rmsText: r.toFixed(3), lensText: l.toFixed(2) };
  };
  const old = (name: string, label: string) => row(label, sessions.map((s) => s.cases[name].old.rms), sessions.map((s) => s.cases[name].old.model[1]));
  return [
    row('Calibration on its own views', sessions.map((s) => s.cold.rms), sessions.map((s) => s.cold.model[1])),
    old('f_0.1', 'Used after a 0.1 % focal-length drift'),
    old('f_0.25', 'After 0.25 %'),
    old('f_0.5', 'After 0.5 %'),
    old('f_1', 'After 1 %'),
    row('After 0.5 %, focal length refitted from 3 views', sessions.map((s) => s.cases['f_0.5'].touch_up.rms_all), sessions.map((s) => s.cases['f_0.5'].touch_up.model[1])),
  ];
}

export const TEMPERATURE_SCALE = { rmsMax: 0.06, lensMax: 8, barMax: 232 };

export function temperatureFigureSvg(rows: TemperatureRow[]): string {
  return rmsBesideLensErrorSvg(rows, TEMPERATURE_SCALE);
}

/* ---- Working-distance guide: the report beside the model error for the board calibrated at different distances ---- */

export interface WorkingDistanceSession { failed?: boolean; rms: number; model_worst: number }
export interface WorkingDistanceCase { views: string; n: number; flags: string; sessions: WorkingDistanceSession[] }
export interface WorkingDistanceRow { label: string; rms: number; lensMax: number; rmsText: string; lensText: string }

export const WORKING_DISTANCE_FIGURE_ROWS: readonly { views: string; n: number; label: string }[] = [
  { views: 'near-450-650', n: 20, label: 'Board 0.45 to 0.65 m away' },
  { views: 'mid-700-1250', n: 20, label: 'Board 0.7 to 1.25 m away' },
  { views: 'far-1400-2000', n: 20, label: 'Board 1.4 to 2 m away' },
  { views: 'far-1400-2000', n: 40, label: 'Board 1.4 to 2 m away, 40 views' },
  { views: 'mixed-near-mid-far', n: 20, label: 'Near, mid and far mixed' },
  { views: 'far-middle-1400-2000', n: 20, label: 'Far board kept in the middle' },
];

/** Medians over the sessions of docs/content/experiments/calibration-distance/results/sessions.json, default flags. */
export function workingDistanceRows(cases: WorkingDistanceCase[]): WorkingDistanceRow[] {
  return WORKING_DISTANCE_FIGURE_ROWS.map(({ views, n, label }) => {
    const c = cases.find((x) => x.views === views && x.n === n && x.flags === 'default');
    if (!c) throw new Error(`no case ${views} ${n}`);
    const ok = c.sessions.filter((s) => !s.failed);
    const rms = medianOf(ok.map((s) => s.rms)), lensMax = medianOf(ok.map((s) => s.model_worst));
    return { label, rms, lensMax, rmsText: rms.toFixed(3), lensText: lensMax > 1000 ? 'over 1000' : lensMax.toFixed(2) };
  });
}

export const WORKING_DISTANCE_SCALE = { rmsMax: 0.25, lensMax: 4, barMax: 232 };

/** The far board kept in the middle runs off the scale on purpose; its bar is clipped and the text says how far. */
export function workingDistanceFigureSvg(rows: WorkingDistanceRow[]): string {
  return rmsBesideLensErrorSvg(rows, WORKING_DISTANCE_SCALE);
}

/* ---- Stereo fisheye guide: worst depth error 1 m away, out to 65° off axis, for a few ways of calibrating the same pair ---- */

export interface StereoFisheyeSession { failed?: boolean; worst: number }
export interface StereoFisheyeCase { name: string; sessions: StereoFisheyeSession[] }
export const STEREO_FISHEYE_FIGURE_CASES: [string, string][] = [
  ['pairs_5', '5 pairs'],
  ['pairs_10', '10 pairs'],
  ['pairs_20', '20 pairs'],
  ['pairs_40', '40 pairs'],
  ['all_corners_only', '20 pairs, only pairs with every corner'],
  ['fix_intrinsic', '20 pairs, intrinsics fixed'],
  ['middle', '20 pairs, board held in the middle'],
  ['moved_1mm', '20 pairs, board moved 1 mm between shots'],
  ['pinhole_model', '20 pairs, cv2.stereoCalibrate, 5-term model'],
];
export interface StereoFisheyeRow { label: string; depthMm: number }

/** Median over the saved sessions of the worst range error 1 m away out to 65° off the left axis. */
export function stereoFisheyeFigureRows(cases: StereoFisheyeCase[]): StereoFisheyeRow[] {
  return STEREO_FISHEYE_FIGURE_CASES.map(([name, label]) => {
    const c = cases.find((x) => x.name === name);
    if (!c) throw new Error(`stereo fisheye case ${name} missing`);
    return { label, depthMm: medianOf(c.sessions.filter((s) => !s.failed).map((s) => s.worst)) };
  });
}

/** Millimeters as the stereo fisheye guide prints them: whole from 100 mm, one decimal below. */
export const fmtFisheyeDepthMm = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(1));

/** Horizontal bars on a logarithmic scale from 0.5 to 200 mm, clipped at the right edge; bars of 5 mm and more are red. */
export function stereoFisheyeDepthFigureSvg(rows: StereoFisheyeRow[]): string {
  const W = 640, left = 320, right = 88, top = 46, rowH = 34, lo = 0.5, hi = 200;
  const barMax = W - left - right, H = top + rows.length * rowH + 40;
  const x = (mm: number) => Math.min(barMax, (Math.log(mm / lo) / Math.log(hi / lo)) * barMax);
  const r = (v: number) => +v.toFixed(1);
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">How the pair was calibrated</text><text x="${left}" y="24" font-size="15.5" font-weight="600" fill="${INK}">Worst depth error 1 m away</text>`;
  for (const tick of [1, 10, 100]) {
    const tx = r(left + x(tick));
    o += `<line x1="${tx}" y1="${top - 8}" x2="${tx}" y2="${top + rows.length * rowH}" stroke="${LINE}" stroke-width="1" stroke-dasharray="3 3"/><text x="${tx}" y="${top + rows.length * rowH + 18}" text-anchor="middle" font-size="12.5" fill="${MUTED}" ${MONO}>${tick} mm</text>`;
  }
  rows.forEach((row, i) => {
    const y = top + i * rowH, bad = row.depthMm >= 5, w = r(Math.max(2, x(row.depthMm)));
    o += `<text x="20" y="${y + 19}" font-size="14" fill="${INK}">${row.label}</text>`;
    o += `<rect x="${left}" y="${y + 4}" width="${w}" height="20" fill="${bad ? RED : INK}"/>`;
    o += `<text x="${r(left + w + 8)}" y="${y + 19}" font-size="14.5" font-weight="${bad ? 600 : 400}" fill="${bad ? RED_TEXT : INK}" ${MONO}>${fmtFisheyeDepthMm(row.depthMm)} mm</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Circle-grid half-turn guide: which corner cv2.findCirclesGrid numbered first, as the board turns through 360° ---- */

export interface HalfTurnView { roll: number; found: boolean; kind?: string }
export interface HalfTurnGrid { cols: number; rows: number; asymmetric: boolean; views: HalfTurnView[] }
export type HalfTurnCell = 'first' | 'pose' | 'none' | 'lost';
export interface HalfTurnRow { label: string; cells: HalfTurnCell[] }
export const HALF_TURN_FIGURE_GRIDS: [string, string][] = [
  ['sym_7x5', '7 × 5 symmetric'],
  ['sym_6x6', '6 × 6 symmetric'],
  ['asym_4x11', '4 × 11 asymmetric'],
  ['asym_4x10', '4 × 10 asymmetric'],
  ['asym_5x8', '5 × 8 asymmetric'],
];
/** Numberings that are the flat board seen turned or turned over, so a single view still solves to a pose. */
export const HALF_TURN_POSE_KINDS = ['canonical', 'rot180', 'rot90', 'rot270', 'mirror_x', 'mirror_y', 'transpose', 'antitranspose'];

export function halfTurnFigureRows(grids: Record<string, HalfTurnGrid>): HalfTurnRow[] {
  return HALF_TURN_FIGURE_GRIDS.map(([name, label]) => {
    const g = grids[name];
    if (!g) throw new Error(`half-turn grid ${name} missing`);
    const cells = g.views.map((v): HalfTurnCell => !v.found ? 'lost' : v.kind === 'canonical' ? 'first' : HALF_TURN_POSE_KINDS.includes(v.kind!) ? 'pose' : 'none');
    return { label, cells };
  });
}

/** One strip per grid, one cell per 5° of board roll: ink when numbered from the first corner, gray from another corner, red when the numbering is not a pose of the board. */
export function halfTurnFigureSvg(rows: HalfTurnRow[]): string {
  const W = 640, left = 168, right = 24, top = 44, rowH = 34, barH = 20;
  const n = rows[0]?.cells.length ?? 72, cellW = (W - left - right) / n, H = top + rows.length * rowH + 58;
  const r = (v: number) => +v.toFixed(2);
  const fill = (c: HalfTurnCell) => c === 'first' ? INK : c === 'pose' ? LINE : c === 'none' ? RED : '#fff';
  let o = `<text x="20" y="24" font-size="15.5" font-weight="600" fill="${INK}">Grid</text><text x="${left}" y="24" font-size="15.5" font-weight="600" fill="${INK}">Board rolled 0 to 355°, one cell per 5°</text>`;
  const ty = top + rows.length * rowH + 4;
  for (const deg of [0, 90, 180, 270, 360]) {
    const x = r(left + (deg / 5) * cellW);
    o += `<line x1="${x}" y1="${top - 6}" x2="${x}" y2="${ty - 10}" stroke="${LINE}" stroke-width="0.8" stroke-dasharray="3 3"/><text x="${x}" y="${ty + 4}" text-anchor="middle" font-size="12.5" fill="${MUTED}" ${MONO}>${deg}°</text>`;
  }
  rows.forEach((row, i) => {
    const y = top + i * rowH;
    o += `<text x="20" y="${y + 15}" font-size="14" fill="${INK}">${row.label}</text>`;
    row.cells.forEach((c, k) => { o += `<rect x="${r(left + k * cellW)}" y="${y}" width="${r(cellW + 0.3)}" height="${barH}" fill="${fill(c)}"/>`; });
    o += `<rect x="${left}" y="${y}" width="${r(n * cellW)}" height="${barH}" fill="none" stroke="${LINE}" stroke-width="0.8"/>`;
  });
  const ly = ty + 30;
  const legend: [HalfTurnCell, string, number][] = [['first', 'first corner', left], ['pose', 'another corner, still a pose', left + 118], ['none', 'not a pose', left + 332]];
  for (const [c, t, lx] of legend) {
    o += `<rect x="${lx}" y="${ly - 11}" width="14" height="14" fill="${fill(c)}" stroke="${LINE}" stroke-width="0.6"/><text x="${lx + 20}" y="${ly}" font-size="12.5" fill="${INK}">${t}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- Defocus guide: views read by each board reader as the defocus disc grows, mid band of the defocus test ---- */

export interface DefocusReaderCount { read: number; of: number }
export type DefocusDiscTable = Record<string, Record<string, DefocusReaderCount>>;
export const DEFOCUS_FIGURE_DISCS = [0, 3, 5, 7, 10, 14, 20, 28];
export const DEFOCUS_FIGURE_READERS: [string, string][] = [
  ['charuco6', 'ChArUco, 6 × 6 dictionary'],
  ['charuco6-tuned', 'ChArUco, 6 × 6, tuned reader'],
  ['charuco4', 'ChArUco, 4 × 4 dictionary'],
  ['checker-sb', 'Checkerboard, SB reader'],
  ['checker-legacy', 'Checkerboard, legacy reader'],
];
export interface DefocusRow { label: string; pct: number[] }

/** Share of the 100 mid-band views each reader returned a board from, per defocus disc, from pool_summary.json. */
export function defocusRows(discs: DefocusDiscTable): DefocusRow[] {
  return DEFOCUS_FIGURE_READERS.map(([key, label]) => ({
    label,
    pct: DEFOCUS_FIGURE_DISCS.map((d) => {
      const c = discs[String(d)]?.[key];
      if (!c) throw new Error(`no count for ${key} at ${d} px`);
      return (100 * c.read) / c.of;
    }),
  }));
}

/** Five readers by eight disc sizes: a cell per combination, ink when 95 % or more of the views were read, red below that, paper when none. */
export function defocusFigureSvg(rows: DefocusRow[], squarePx: number): string {
  const W = 640, x0 = 236, colW = 50, cellW = 44, rowH = 34, top = 112;
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">Views in which the board was read</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">By reader and by defocus disc, 100 views each, ${squarePx.toFixed(0)} px squares</text>`;
  o += `<text x="20" y="${top - 28}" font-size="13" fill="${MUTED}">Reader</text>`;
  o += `<text x="${x0}" y="${top - 28}" font-size="13" fill="${MUTED}">Defocus disc, px</text>`;
  DEFOCUS_FIGURE_DISCS.forEach((d, j) => {
    o += `<text x="${x0 + j * colW + cellW / 2}" y="${top - 10}" text-anchor="middle" font-size="13" fill="${INK}" ${MONO}>${d}</text>`;
  });
  o += `<line x1="20" y1="${top - 4}" x2="${W - 20}" y2="${top - 4}" stroke="${LINE}" stroke-width="0.8"/>`;
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    o += `<text x="20" y="${y + 19}" font-size="13" fill="${INK}">${r.label}</text>`;
    r.pct.forEach((v, j) => {
      const x = x0 + j * colW, fill = v >= 95 ? INK : v > 0 ? RED : '#F4F3EF', ink = v > 0 ? '#fff' : MUTED;
      o += `<rect x="${x}" y="${y + 3}" width="${cellW}" height="24" fill="${fill}"/>`;
      o += `<text x="${x + cellW / 2}" y="${y + 19}" text-anchor="middle" font-size="12.5" fill="${ink}" ${MONO}>${v.toFixed(0)}</text>`;
    });
  });
  const yl = top + rows.length * rowH + 16;
  o += `<rect x="20" y="${yl - 11}" width="12" height="12" fill="${INK}"/><text x="38" y="${yl}" font-size="13" fill="${INK}">95 % or more of the views</text>`;
  o += `<rect x="226" y="${yl - 11}" width="12" height="12" fill="${RED}"/><text x="244" y="${yl}" font-size="13" fill="${INK}">some views</text>`;
  o += `<rect x="344" y="${yl - 11}" width="12" height="12" fill="#F4F3EF" stroke="${LINE}" stroke-width="0.6"/><text x="362" y="${yl}" font-size="13" fill="${INK}">none</text>`;
  const H = yl + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- ChArUco refinement guide: corner error by marker size and reader, mid band of the refinement test ---- */

export interface RefineCount { read: number; of: number; corner_rms_median_px: number | null }
export type RefineReaderTable = Record<string, RefineCount>;
export const REFINE_FIGURE_BOARDS: [string, string][] = [['mk15', '0.50'], ['mk18', '0.60'], ['mk22', '0.73'], ['mk25', '0.83']];
export const REFINE_FIGURE_READERS: [string, string][] = [
  ['default', 'Detector as it comes'],
  ['accurate', 'Detector, 0.001 px accuracy'],
  ['default+subpix11', 'Then cornerSubPix, 11 × 11'],
  ['default+subpix21', 'Then cornerSubPix, 21 × 21'],
  ['masked+subpix21', 'Markers painted out, then 21 × 21'],
];
export interface RefineRow { label: string; err: number[] }

/** Median per-view corner RMS, in px against the true corners, for each ChArUco reader and marker size, plus the two
 *  checkerboard readers as single-value rows; from pool_summary.json of the sharp mid band. */
export function refineRows(readers: RefineReaderTable): { rows: RefineRow[]; checker: RefineRow[] } {
  const get = (key: string) => { const c = readers[key]; if (!c || c.corner_rms_median_px == null) throw new Error(`no corner error for ${key}`); return c.corner_rms_median_px; };
  return {
    rows: REFINE_FIGURE_READERS.map(([key, label]) => ({ label, err: REFINE_FIGURE_BOARDS.map(([b]) => get(`${b}/${key}`)) })),
    checker: [['checker-sb', 'Checkerboard, SB reader'], ['checker-legacy21', 'Checkerboard, cornerSubPix 21 × 21']].map(([key, label]) => ({ label, err: [get(`checker/${key}`)] })),
  };
}

/** Five readers by four marker sizes, then the checkerboard rows: a cell per combination with the corner error in it;
 *  ink at or under 0.05 px, paper to 0.15, red above. */
export function refineFigureSvg(data: { rows: RefineRow[]; checker: RefineRow[] }, squarePx: number): string {
  const W = 640, x0 = 300, colW = 78, cellW = 70, rowH = 34, top = 112;
  const cellFill = (v: number) => (v <= 0.05 ? INK : v <= 0.15 ? '#F4F3EF' : RED);
  const cellInk = (v: number) => (v <= 0.05 || v > 0.15 ? '#fff' : INK);
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">ChArUco corner error against the true corner</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">Median over 100 sharp views, ${squarePx.toFixed(0)} px squares, by reader and marker size</text>`;
  o += `<text x="20" y="${top - 28}" font-size="13" fill="${MUTED}">Reader</text>`;
  o += `<text x="${x0}" y="${top - 28}" font-size="13" fill="${MUTED}">Marker / square</text>`;
  REFINE_FIGURE_BOARDS.forEach(([, ratio], j) => {
    o += `<text x="${x0 + j * colW + cellW / 2}" y="${top - 10}" text-anchor="middle" font-size="13" fill="${INK}" ${MONO}>${ratio}</text>`;
  });
  o += `<line x1="20" y1="${top - 4}" x2="${W - 20}" y2="${top - 4}" stroke="${LINE}" stroke-width="0.8"/>`;
  const cellAt = (x: number, y: number, v: number, w = cellW) => `<rect x="${x}" y="${y + 3}" width="${w}" height="24" fill="${cellFill(v)}"${v > 0.05 && v <= 0.15 ? ` stroke="${LINE}" stroke-width="0.6"` : ''}/><text x="${x + w / 2}" y="${y + 19}" text-anchor="middle" font-size="12.5" fill="${cellInk(v)}" ${MONO}>${v.toFixed(3)} px</text>`;
  data.rows.forEach((r, i) => {
    const y = top + i * rowH;
    o += `<text x="20" y="${y + 19}" font-size="13" fill="${INK}">${r.label}</text>`;
    r.err.forEach((v, j) => { o += cellAt(x0 + j * colW, y, v); });
  });
  const y1 = top + data.rows.length * rowH + 6;
  o += `<line x1="20" y1="${y1}" x2="${W - 20}" y2="${y1}" stroke="${LINE}" stroke-width="0.8"/>`;
  data.checker.forEach((r, i) => {
    const y = y1 + 4 + i * rowH;
    o += `<text x="20" y="${y + 19}" font-size="13" fill="${INK}">${r.label}</text>`;
    o += cellAt(x0, y, r.err[0], colW * 3 + cellW);
  });
  const yl = y1 + 4 + data.checker.length * rowH + 16;
  o += `<rect x="20" y="${yl - 11}" width="12" height="12" fill="${INK}"/><text x="38" y="${yl}" font-size="13" fill="${INK}">0.05 px or better</text>`;
  o += `<rect x="186" y="${yl - 11}" width="12" height="12" fill="#F4F3EF" stroke="${LINE}" stroke-width="0.6"/><text x="204" y="${yl}" font-size="13" fill="${INK}">to 0.15 px</text>`;
  o += `<rect x="304" y="${yl - 11}" width="12" height="12" fill="${RED}"/><text x="322" y="${yl}" font-size="13" fill="${INK}">over 0.15 px</text>`;
  const H = yl + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}

/* ---- cornerSubPix window guide: checkerboard corner error by window and condition ---- */

export interface WindowCount { read: number; of: number; corner_rms_median_px: number | null }
export type WindowBands = Record<string, { square_px_median: number; discs: Record<string, Record<string, WindowCount>> }>;
/** Columns of the figure: band, disc, label. */
export const WINDOW_FIGURE_CONDITIONS: [string, string, string][] = [
  ['far-1400-2000', '0', 'sharp'], ['mid-700-1250', '0', 'sharp'], ['mid-700-1250', '5', '5 px disc'],
  ['mid-700-1250', '10', '10 px disc'], ['mid-700-1250', '14', '14 px disc'], ['near-450-650', '20', '20 px disc'],
];
export const WINDOW_FIGURE_READERS: [string, string][] = [
  ['raw', 'findChessboardCorners alone'], ['win5', '5 × 5'], ['win7', '7 × 7'], ['win11', '11 × 11'], ['win15', '15 × 15'],
  ['win21', '21 × 21'], ['win31', '31 × 31'], ['win41', '41 × 41'],
];
export interface WindowFigureRow { label: string; err: number[] }
export interface WindowFigureCol { label: string; squarePx: number }

/** Median per-view corner RMS against the true corners for each window at each condition, from pool_summary.json. */
export function windowRows(bands: WindowBands): { rows: WindowFigureRow[]; cols: WindowFigureCol[] } {
  const get = (band: string, disc: string, key: string) => {
    const c = bands[band]?.discs[disc]?.[key]; if (!c || c.corner_rms_median_px == null) throw new Error(`no corner error for ${band} ${disc} ${key}`); return c.corner_rms_median_px;
  };
  return {
    cols: WINDOW_FIGURE_CONDITIONS.map(([band, , label]) => ({ label, squarePx: bands[band].square_px_median })),
    rows: WINDOW_FIGURE_READERS.map(([key, label]) => ({ label, err: WINDOW_FIGURE_CONDITIONS.map(([band, disc]) => get(band, disc, key)) })),
  };
}

/** Eight readers by six conditions: a cell per combination with the corner error in it; ink at or under 0.05 px, paper to
 *  0.15, red above; errors over 1 px are shown as whole pixels. */
export function windowFigureSvg(data: { rows: WindowFigureRow[]; cols: WindowFigureCol[] }): string {
  const W = 680, x0 = 212, colW = 76, cellW = 70, rowH = 34, top = 126;
  const cellFill = (v: number) => (v <= 0.05 ? INK : v <= 0.15 ? '#F4F3EF' : RED);
  const cellInk = (v: number) => (v <= 0.05 || v > 0.15 ? '#fff' : INK);
  const fmt = (v: number) => (v >= 1 ? `${v.toFixed(1)} px` : `${v.toFixed(3)} px`);
  let o = `<text x="20" y="28" font-size="16" font-weight="600" fill="${INK}">Checkerboard corner error by cornerSubPix window</text>`;
  o += `<text x="20" y="49" font-size="13.5" fill="${INK}">Median over 60 to 80 rendered views, against the true corner</text>`;
  o += `<text x="20" y="${top - 42}" font-size="13" fill="${MUTED}">Window</text>`;
  o += `<text x="${x0}" y="${top - 42}" font-size="13" fill="${MUTED}">Squares, blur</text>`;
  data.cols.forEach((c, j) => {
    const x = x0 + j * colW + cellW / 2;
    o += `<text x="${x}" y="${top - 24}" text-anchor="middle" font-size="12.5" fill="${INK}" ${MONO}>${c.squarePx.toFixed(0)} px</text>`;
    o += `<text x="${x}" y="${top - 9}" text-anchor="middle" font-size="12" fill="${INK}">${c.label}</text>`;
  });
  o += `<line x1="20" y1="${top - 4}" x2="${W - 20}" y2="${top - 4}" stroke="${LINE}" stroke-width="0.8"/>`;
  data.rows.forEach((r, i) => {
    const y = top + i * rowH;
    o += `<text x="20" y="${y + 19}" font-size="13" fill="${INK}">${r.label}</text>`;
    r.err.forEach((v, j) => {
      const x = x0 + j * colW;
      o += `<rect x="${x}" y="${y + 3}" width="${cellW}" height="24" fill="${cellFill(v)}"${v > 0.05 && v <= 0.15 ? ` stroke="${LINE}" stroke-width="0.6"` : ''}/>`;
      o += `<text x="${x + cellW / 2}" y="${y + 19}" text-anchor="middle" font-size="12.5" fill="${cellInk(v)}" ${MONO}>${fmt(v)}</text>`;
    });
  });
  const yl = top + data.rows.length * rowH + 16;
  o += `<rect x="20" y="${yl - 11}" width="12" height="12" fill="${INK}"/><text x="38" y="${yl}" font-size="13" fill="${INK}">0.05 px or better</text>`;
  o += `<rect x="186" y="${yl - 11}" width="12" height="12" fill="#F4F3EF" stroke="${LINE}" stroke-width="0.6"/><text x="204" y="${yl}" font-size="13" fill="${INK}">to 0.15 px</text>`;
  o += `<rect x="304" y="${yl - 11}" width="12" height="12" fill="${RED}"/><text x="322" y="${yl}" font-size="13" fill="${INK}">over 0.15 px</text>`;
  const H = yl + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Geist, system-ui, sans-serif" role="img"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}
