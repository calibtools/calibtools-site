import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { refineFigureSvg, refineRows, REFINE_FIGURE_BOARDS, REFINE_FIGURE_READERS } from './guideFigures';

/**
 * Every number in the ChArUco refinement guide comes from the saved runs in docs/content/experiments/charuco-refine/.
 * The tables, the figure, the script output and the numbers quoted in the text are recomputed here from the per-view
 * and per-session results, so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/charuco-refine';
const md = readFileSync('src/content/guides/charuco-corner-refinement.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
const text = (front + body).replace(/\s+/g, ' ');

type Count = { read: number; of: number; corners_median: number | null; corner_rms_median_px: number | null; corner_worst_px: number | null };
type Band = { z_mm: [number, number]; poses: number; square_px_median: number; square_px_min: number; square_px_max: number; discs: Record<string, Record<string, Count>> };
type Session = { rms: number; fx: number; model_mean: number; model_worst: number };
type Case = { band: string; disc: number; board: string; reader: string; read: number; of: number; sessions: Session[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { opencv: string; marker_mm: Record<string, number>; square_mm: number; bands: Record<string, Band> };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; sessions: number; views: number; cases: Case[] };
const checkOut = readFileSync(`${DIR}/results/refine_check.txt`, 'utf8').trim();
const script = readFileSync(`${DIR}/refine_check.py`, 'utf8').trim();

const MID = 'mid-700-1250', NEAR = 'near-450-650';
const BOARDS = ['mk15', 'mk18', 'mk22', 'mk25'];
const RATIO: Record<string, string> = { mk15: '0.50', mk18: '0.60', mk22: '0.73', mk25: '0.83' };
const TABLE_READERS: [string, string][] = [
  ['default', 'Detector as it comes'], ['accurate', 'Detector, 0.001 px accuracy'], ['default+subpix5', 'Then cornerSubPix 5 × 5'],
  ['default+subpix11', 'Then cornerSubPix 11 × 11'], ['default+subpix21', 'Then cornerSubPix 21 × 21'],
  ['masked+subpix11', 'Markers painted out, 11 × 11'], ['masked+subpix21', 'Markers painted out, 21 × 21'],
];
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const count = (band: string, disc: number, key: string) => { const c = pool.bands[band].discs[String(disc)]?.[key]; expect(c, `${band} ${disc} ${key}`).toBeDefined(); return c; };
const err = (band: string, disc: number, key: string) => count(band, disc, key).corner_rms_median_px!;
const kase = (band: string, disc: number, board: string, reader: string) => { const c = data.cases.find((x) => x.band === band && x.disc === disc && x.board === board && x.reader === reader); expect(c, `${band} ${disc} ${board} ${reader}`).toBeDefined(); expect(c!.sessions).toHaveLength(20); return c!; };
const med = (s: Session[], key: keyof Session) => median(s.map((x) => x[key]));
const worst = (board: string, reader: string) => med(kase(MID, 0, board, reader).sessions, 'model_worst');
const sq = Number(pool.bands[MID].square_px_median.toFixed(1)), sqNear = Number(pool.bands[NEAR].square_px_median.toFixed(1));   // the snippet in the guide uses 40.6 and 75.7

/** Rows of the markdown table whose header starts with the given cell. */
function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}
/** The window rule of CharucoDetector in OpenCV 4.x: half-width = nearest marker corner − 2 px, clamped to 1..10. */
function detectorWindow(squarePx: number, ratio: number) {
  const gap = ((1 - ratio) * squarePx) / 2, nearest = gap * Math.SQRT2;
  const half = Math.min(10, Math.max(1, Math.trunc(nearest - 2)));
  return { gap, nearest, side: 2 * half + 1 };
}

describe('the test as described', () => {
  it('four marker sizes in 30 mm squares, the ratios the guide names', () => {
    expect(pool.square_mm).toBe(30);
    expect(BOARDS.map((b) => pool.marker_mm[b])).toEqual([15, 18, 22, 25]);
    BOARDS.forEach((b) => expect((pool.marker_mm[b] / 30).toFixed(2)).toBe(RATIO[b]));
    expect(flat).toContain('with 15, 18, 22 and 25 mm markers: 0.50, 0.60, 0.73 and 0.83 of a square');
  });
  it('bands, poses and square sizes', () => {
    const m = pool.bands[MID], n = pool.bands[NEAR];
    expect(m.z_mm).toEqual([700, 1250]); expect(m.poses).toBe(100); expect(n.z_mm).toEqual([450, 650]); expect(n.poses).toBe(60);
    expect(flat).toContain(`so the squares are ${m.square_px_min.toFixed(0)} to ${m.square_px_max.toFixed(0)} px and ${sq.toFixed(0)} px in the median`);
    expect(flat).toContain(`Sixty more poses at 0.45 to 0.65 m, ${sqNear.toFixed(0)} px squares`);
    expect(data.sessions).toBe(20); expect(data.views).toBe(20);
    expect(pool.opencv).toBe(data.opencv); expect(pool.opencv.startsWith('4.')).toBe(true);
    expect(flat).toContain(`OpenCV's detector at one version, ${pool.opencv.split('.').slice(0, 2).join('.')}`);
  });
});

describe('the window table', () => {
  const rows = table('Marker / square');
  it('follows the rule in the OpenCV source for the four boards at both square sizes', () => {
    expect(rows).toHaveLength(4);
    rows.forEach((r, i) => {
      const ratio = pool.marker_mm[BOARDS[i]] / 30, w = detectorWindow(sq, ratio), n = detectorWindow(sqNear, ratio);
      expect(r[0]).toBe(RATIO[BOARDS[i]]);
      expect(r[1]).toBe(`${w.gap.toFixed(1)} px`); expect(r[2]).toBe(`${w.nearest.toFixed(1)} px`);
      expect(r[3]).toBe(`${w.side} × ${w.side}`); expect(r[4]).toBe(`${n.side} × ${n.side}`);
    });
  });
  it('the windows named in the text and FAQ', () => {
    expect(detectorWindow(sq, 22 / 30).side).toBe(11); expect(detectorWindow(sq, 25 / 30).side).toBe(5); expect(detectorWindow(sq, 15 / 30).side).toBe(21);
    expect(detectorWindow(sqNear, 25 / 30).side).toBe(13); expect(detectorWindow(64, 22 / 30).side).toBe(21); expect(detectorWindow(63, 22 / 30).side).toBeLessThan(21);
    expect(text).toContain('so 11 × 11 at 0.73 markers per square on 41 px squares and 5 × 5 at 0.83');
    expect(flat).toContain('21 × 21 from 64 px'); expect(sq).toBe(40.6); expect(sqNear).toBe(75.7);
  });
});

describe('the corner error table, sharp mid band', () => {
  const rows = table('Reader');
  it('one row per reader, median per-view RMS and worst corner per board', () => {
    expect(rows.map((r) => r[0])).toEqual(TABLE_READERS.map(([, l]) => l));
    rows.forEach((r, i) => BOARDS.forEach((b, j) => {
      const c = count(MID, 0, `${b}/${TABLE_READERS[i][0]}`);
      expect(c.read).toBe(100); expect(c.corners_median).toBe(54);
      expect(r[j + 1]).toBe(`${c.corner_rms_median_px!.toFixed(3)} (${c.corner_worst_px!.toFixed(2)})`);
    }));
  });
  it('the checkerboard line and the numbers quoted in the text', () => {
    const sb = count(MID, 0, 'checker/checker-sb'), l11 = count(MID, 0, 'checker/checker-legacy11'), l21 = count(MID, 0, 'checker/checker-legacy21');
    expect(flat).toContain(`\`findChessboardCornersSB\` ${sb.corner_rms_median_px!.toFixed(3)} (${sb.corner_worst_px!.toFixed(2)}), the legacy reader with 11 × 11 ${l11.corner_rms_median_px!.toFixed(3)} (${l11.corner_worst_px!.toFixed(2)}), with 21 × 21 ${l21.corner_rms_median_px!.toFixed(3)} (${l21.corner_worst_px!.toFixed(2)})`);
    const d = BOARDS.map((b) => err(MID, 0, `${b}/default`)), m = BOARDS.map((b) => err(MID, 0, `${b}/masked+subpix21`)), r21 = BOARDS.map((b) => err(MID, 0, `${b}/default+subpix21`));
    expect(text).toContain(`${d[0].toFixed(3)} px off at 0.50 markers per square, ${d[1].toFixed(3)} at 0.60, ${d[2].toFixed(3)} at 0.73 and ${d[3].toFixed(3)} at 0.83`);
    expect(Math.min(...m)).toBeGreaterThanOrEqual(0.0225); expect(Math.max(...m)).toBeLessThan(0.0285); expect(text).toContain('0.023 to 0.028 px');
    expect(r21[2].toFixed(2)).toBe('0.24'); expect(r21[3].toFixed(2)).toBe('0.54'); expect(text).toContain('0.24 px at 0.73 and 0.54 at 0.83');
    expect(err(MID, 0, 'mk22/default').toFixed(3)).toBe('0.050'); expect(err(MID, 0, 'mk22/masked+subpix21').toFixed(3)).toBe('0.024'); expect(l21.corner_rms_median_px!.toFixed(3)).toBe('0.023');
    expect(err(MID, 0, 'mk18/accurate').toFixed(3)).toBe('0.037'); expect(err(MID, 0, 'mk22/accurate').toFixed(3)).toBe('0.036');
    expect(err(MID, 0, 'mk25/default+subpix11').toFixed(3)).toBe('0.072'); expect(err(MID, 0, 'mk25/masked3+subpix21').toFixed(3)).toBe('0.193');
    expect(count(MID, 0, 'mk25/default').corner_worst_px!.toFixed(1)).toBe('1.5'); expect(count(MID, 0, 'mk25/masked+subpix21').corner_worst_px!.toFixed(2)).toBe('0.24');
  });
  it('the near band numbers', () => {
    const d = BOARDS.map((b) => err(NEAR, 0, `${b}/default`).toFixed(3)), m = BOARDS.map((b) => err(NEAR, 0, `${b}/masked+subpix21`).toFixed(3));
    expect(flat).toContain(`${d[0]}, ${d[1]}, ${d[2]} and ${d[3]} px as it comes, ${m[0]} for all four after painting out`);
    expect(new Set(m).size).toBe(1);
  });
});

describe('the calibration table, sharp mid band', () => {
  const rows = table('Reader, model error at the worst pixel');
  const READERS = ['default', 'accurate', 'default+subpix11', 'default+subpix21', 'masked+subpix21'];
  it('median worst pixel of 20 sessions per reader and board', () => {
    expect(rows).toHaveLength(READERS.length);
    rows.forEach((r, i) => BOARDS.forEach((b, j) => expect(r[j + 1]).toBe(`${worst(b, READERS[i]).toFixed(2)} px`)));
  });
  it('the checkerboard line, the 0.73 table and the quoted numbers', () => {
    expect(flat).toContain(`SB reader ${worst('checker', 'checker-sb').toFixed(2)} px, the legacy reader with 11 × 11 ${worst('checker', 'checker-legacy11').toFixed(2)}, with 21 × 21 ${worst('checker', 'checker-legacy21').toFixed(2)}`);
    const t = table('Reader, 0.73 markers');
    const keys: [string, string][] = [['mk22', 'default'], ['mk22', 'accurate'], ['mk22', 'default+subpix11'], ['mk22', 'default+subpix21'], ['mk22', 'masked+subpix11'], ['mk22', 'masked+subpix21'], ['checker', 'checker-sb'], ['checker', 'checker-legacy21']];
    expect(t).toHaveLength(keys.length);
    t.forEach((r, i) => { const s = kase(MID, 0, keys[i][0], keys[i][1]).sessions; expect(r[1]).toBe(`${med(s, 'rms').toFixed(3)} px`); expect(r[2]).toBe(`${med(s, 'model_mean').toFixed(2)} px`); expect(r[3]).toBe(`${med(s, 'model_worst').toFixed(2)} px`); });
    expect(text).toContain(`from ${worst('mk22', 'default').toFixed(2)} to ${worst('mk22', 'masked+subpix21').toFixed(2)} px at 0.73 markers per square and from ${worst('mk25', 'default').toFixed(2)} to ${worst('mk25', 'masked+subpix21').toFixed(2)} at 0.83`);
    expect(text).toContain(`${worst('mk22', 'default+subpix21').toFixed(1)} and ${worst('mk25', 'default+subpix21').toFixed(1)} px off`);
  });
});

describe('the soft-image table', () => {
  const rows = table('Condition, 0.73 markers');
  it('detector, painted 1.5 px and painted 3 px at the four conditions', () => {
    const conds: [string, number][] = [[MID, 0], [MID, 3], [MID, 5], [NEAR, 10]];
    expect(rows).toHaveLength(4);
    rows.forEach((r, i) => ['default', 'masked+subpix21', 'masked3+subpix21'].forEach((k, j) => expect(r[j + 1]).toBe(err(conds[i][0], conds[i][1], `mk22/${k}`).toFixed(3))));
  });
  it('the 11 × 11 window behind a 10 px disc, and 21 × 21', () => {
    expect(err(NEAR, 10, 'mk22/masked+subpix11').toFixed(2)).toBe('0.33'); expect(err(NEAR, 10, 'checker/checker-legacy11').toFixed(2)).toBe('0.33');
    expect(err(NEAR, 10, 'checker/checker-legacy21').toFixed(2)).toBe('0.04'); expect(err(NEAR, 10, 'mk22/masked3+subpix21').toFixed(2)).toBe('0.04');
    expect(flat).toContain('behind a 10 px disc the corners refined in it were 0.33 px off');
  });
});

describe('the check script and its output', () => {
  it('the script in the guide is the file in the experiment folder', () => {
    const block = body.match(/```python\n("""Refine ChArUco corners[\s\S]*?)```/);
    expect(block).not.toBeNull(); expect(block![1].trim()).toBe(script);
  });
  it('the output in the guide is the saved run', () => {
    const block = body.match(/```text\n([\s\S]*?)```/);
    expect(block).not.toBeNull(); expect(block![1].trim()).toBe(checkOut);
    expect(checkOut).toContain('20 images: corners moved median');
    expect(checkOut).toMatch(/the two camera models differ by \d\.\d\d px on average and 0\.\d\d px at the worst pixel/);
  });
});

describe('the figure', () => {
  const band = pool.bands[MID];
  const rows = refineRows(band.discs['0']);
  it('has the five readers by four boards and the two checkerboard rows', () => {
    expect(rows.rows.map((r) => r.label)).toEqual(REFINE_FIGURE_READERS.map(([, l]) => l));
    rows.rows.forEach((r, i) => r.err.forEach((v, j) => expect(v).toBe(err(MID, 0, `${REFINE_FIGURE_BOARDS[j][0]}/${REFINE_FIGURE_READERS[i][0]}`))));
    expect(rows.checker.map((r) => r.err[0])).toEqual([err(MID, 0, 'checker/checker-sb'), err(MID, 0, 'checker/checker-legacy21')]);
  });
  it('is the committed SVG and the alt text quotes it', () => {
    const svg = refineFigureSvg(rows, band.square_px_median);
    expect(readFileSync('src/assets/guides/charuco-refine-corner-error.svg', 'utf8')).toBe(svg);
    const alt = body.match(/!\[([^\]]+)\]\(\.\.\/\.\.\/assets\/guides\/charuco-refine-corner-error\.svg\)/)![1];
    expect(alt.length).toBeLessThanOrEqual(300);
    const d = rows.rows[0].err.map((v) => v.toFixed(3)), s21 = rows.rows[3].err.map((v) => v.toFixed(3));
    expect(alt).toContain(`Detector: ${d.join(', ')} px`); expect(alt).toContain(`Second cornerSubPix, 21 × 21: ${s21.join(', ')}`);
    expect(alt).toContain(`Checkerboard, same window: ${rows.checker[1].err[0].toFixed(3)}`);
  });
});
