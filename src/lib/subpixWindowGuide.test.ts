import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { windowFigureSvg, windowRows, WINDOW_FIGURE_CONDITIONS, WINDOW_FIGURE_READERS } from './guideFigures';

/** Every number in the cornerSubPix window guide, recomputed from the saved results of docs/content/experiments/subpix-window. */

interface Count { read: number; of: number; corner_rms_median_px: number | null; corner_worst_px: number | null }
interface Band { lens: string; z_mm: number[]; poses: number; square_px_median: number; square_px_min: number; square_px_max: number; discs: Record<string, Record<string, Count>> }
interface Analysis { read: number; unchanged_share: number | null; views_over_1px: number; corner_rms_median_px: number; border_rms_median_px: number; inner_rms_median_px: number; move_from_raw_median_px: number | null }
interface Session { rms: number; fx: number; model_mean: number; model_worst: number }
interface Case { band: string; disc: number; reader: string; read: number; of: number; sessions: Session[] }

const DIR = 'docs/content/experiments/subpix-window';
const md = readFileSync('src/content/guides/cornersubpix-window-size.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
const text = (front + body).replace(/\s+/g, ' ');
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { opencv: string; square_mm: number; bands: Record<string, Band> };
const analysis = JSON.parse(readFileSync(`${DIR}/results/analysis.json`, 'utf8')) as { bands: Record<string, { discs: Record<string, Record<string, Analysis>> }> };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; sessions: number; views: number; cases: Case[] };
const checkOut = readFileSync(`${DIR}/results/window_check.txt`, 'utf8').trim();
const script = readFileSync(`${DIR}/window_check.py`, 'utf8').trim();

const FAR = 'far-1400-2000', MID = 'mid-700-1250', NEAR = 'near-450-650', WIDE = 'wide-350-650';
const WINDOWS: [string, string][] = [['raw', '`findChessboardCorners` alone'], ['win3', '3 × 3'], ['win5', '5 × 5'], ['win7', '7 × 7'], ['win11', '11 × 11'], ['win15', '15 × 15'], ['win21', '21 × 21'], ['win31', '31 × 31'], ['win41', '41 × 41'], ['sb', '`findChessboardCornersSB`']];
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const count = (band: string, disc: number, key: string) => { const c = pool.bands[band].discs[String(disc)]?.[key]; expect(c, `${band} ${disc} ${key}`).toBeDefined(); return c; };
const err = (band: string, disc: number, key: string) => count(band, disc, key).corner_rms_median_px!;
const ana = (band: string, disc: number, key: string) => { const a = analysis.bands[band].discs[String(disc)]?.[key]; expect(a, `${band} ${disc} ${key}`).toBeDefined(); return a; };
const kase = (band: string, disc: number, reader: string) => { const c = data.cases.find((x) => x.band === band && x.disc === disc && x.reader === reader); expect(c, `${band} ${disc} ${reader}`).toBeDefined(); expect(c!.sessions).toHaveLength(20); return c!; };
const med = (s: Session[], key: keyof Session) => median(s.map((x) => x[key]));
const sq = (band: string) => pool.bands[band].square_px_median.toFixed(0);

/** Rows of the markdown table whose header starts with the given cell. */
function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test as described', () => {
  it('three bands through the normal lens and one through the wide lens, with the pose counts and square sizes in the text', () => {
    const f = pool.bands[FAR], m = pool.bands[MID], n = pool.bands[NEAR], w = pool.bands[WIDE];
    expect(pool.square_mm).toBe(30);
    expect([f.z_mm, m.z_mm, n.z_mm, w.z_mm]).toEqual([[1400, 2000], [700, 1250], [450, 650], [350, 650]]);
    expect([f.poses, m.poses, n.poses, w.poses]).toEqual([60, 80, 60, 60]);
    expect([f.lens, m.lens, n.lens, w.lens]).toEqual(['normal', 'normal', 'normal', 'wide']);
    expect(flat).toContain(`1.4 to 2 m, where the squares are ${f.square_px_min.toFixed(0)} to ${f.square_px_max.toFixed(0)} px and ${sq(FAR)} px in the median, 60 poses`);
    expect(flat).toContain(`0.7 to 1.25 m, ${m.square_px_min.toFixed(0)} to ${m.square_px_max.toFixed(0)} px and ${sq(MID)} px in the median, 80 poses`);
    expect(flat).toContain(`0.45 to 0.65 m, ${n.square_px_min.toFixed(0)} to ${n.square_px_max.toFixed(0)} px and ${sq(NEAR)} px in the median, 60 poses`);
    expect(flat).toContain(`${sq(WIDE)} px squares in the median`);
    expect([sq(FAR), sq(MID), sq(NEAR), sq(WIDE)]).toEqual(['25', '42', '73', '40']);
    expect(Object.keys(m.discs)).toEqual(['0', '5', '10', '14']); expect(Object.keys(f.discs)).toEqual(['0', '3', '5']); expect(Object.keys(n.discs)).toEqual(['0', '10', '20']);
    expect(data.sessions).toBe(20); expect(data.views).toBe(20);
    expect(pool.opencv).toBe(data.opencv); expect(pool.opencv.startsWith('4.')).toBe(true);
    expect(flat).toContain(`OpenCV ${pool.opencv.split('.').slice(0, 2).join('.')}`);
  });
  it('findChessboardCorners found the board in every image', () => {
    for (const [band, b] of Object.entries(pool.bands)) for (const disc of Object.keys(b.discs)) expect(count(band, Number(disc), 'raw').read).toBe(b.poses);
    expect(flat).toContain('which found the board in every image');
    expect(flat).toContain('Two hundred and sixty poses'); expect(60 + 80 + 60 + 60).toBe(260);
  });
});

describe('the sharp table', () => {
  const rows = table('Window');
  it('one row per window, median per-view RMS at the four bands', () => {
    expect(rows.map((r) => r[0])).toEqual(WINDOWS.map(([, l]) => l));
    rows.forEach((r, i) => [FAR, MID, NEAR, WIDE].forEach((band, j) => expect(r[j + 1]).toBe(err(band, 0, WINDOWS[i][0]).toFixed(3))));
    expect(rows[0].slice(1)).toHaveLength(4);
    expect(flat).toContain(`| Window | ${sq(FAR)} px squares | ${sq(MID)} px squares | ${sq(NEAR)} px squares | ${sq(WIDE)} px, wide lens |`);
  });
  it('the numbers quoted in the text, key rule and FAQ', () => {
    const e = (k: string) => err(MID, 0, k).toFixed(3);
    expect(text).toContain(`${e('win5')} px at 5 × 5, ${e('win11')} at 11 × 11, ${e('win21')} at 21 × 21, ${e('win31')} at 31 × 31; \`findChessboardCorners\` alone is ${e('raw')}`);
    expect(text).toContain(`11 × 11 gave ${e('win11')} px, 21 × 21 ${e('win21')} and 31 × 31 ${e('win31')}`);
    expect(e('win11')).toBe('0.031'); expect(e('win21')).toBe('0.024'); expect(e('win31')).toBe('0.022'); expect(e('raw')).toBe('0.086');
    expect(err(FAR, 0, 'win31').toFixed(3)).toBe('0.023'); expect(text).toContain('31 × 31 on the same squares was 0.023 px');
    expect(err(FAR, 0, 'win41').toFixed(1)).toBe('3.2'); expect(err(FAR, 0, 'win41')).toBeGreaterThan(1);
    expect(err(MID, 0, 'win11-loose').toFixed(3)).toBe('0.030'); expect(err(MID, 0, 'win11-zero1').toFixed(3)).toBe('0.027');
    expect(text).toContain('gave 0.030 and 0.031 px'); expect(text).toContain('from 0.031 to 0.027 px');
    expect(err(WIDE, 0, 'win21').toFixed(3)).toBe('0.027'); expect(err(WIDE, 0, 'win31').toFixed(3)).toBe('0.028');
    expect(flat).toContain('0.027 px at 21 × 21 against 0.024 through the normal lens'); expect(flat).toContain('31 × 31 was 0.028 px against 0.027 at 21 × 21');
    expect((41 / pool.bands[FAR].square_px_median).toFixed(1)).toBe('1.6'); expect(flat).toContain('The window is 1.6 squares wide in the median view');
    expect(ana(FAR, 0, 'win41').views_over_1px).toBe(33); expect(flat).toContain('in 33 of the 60 views the corners moved');
    expect(pool.bands[WIDE].square_px_min.toFixed(0)).toBe('25'); expect(pool.bands[MID].square_px_min.toFixed(0)).toBe('28');
  });
  it('3 × 3 gives most corners back unchanged and the rest worse than the start', () => {
    const a = ana(MID, 0, 'win3');
    expect((a.unchanged_share! * 100).toFixed(0)).toBe('96'); expect(flat).toContain('96 % of its corners came back unchanged');
    expect(a.move_from_raw_median_px!).toBeGreaterThan(5 * err(MID, 0, 'raw'));
  });
  it('border and interior corners agree to 0.003 px in every cornerSubPix condition that worked', () => {
    for (const [band, b] of Object.entries(analysis.bands)) for (const [disc, readers] of Object.entries(b.discs)) for (const [k, a] of Object.entries(readers)) {
      if (a.corner_rms_median_px > 0.1 || a.views_over_1px > 0 || !k.startsWith('win')) continue;
      expect(Math.abs(a.border_rms_median_px - a.inner_rms_median_px), `${band} ${disc} ${k}`).toBeLessThanOrEqual(0.003);
    }
    expect(flat).toContain('within 0.003 px of each other in every condition where the window worked');
  });
});

describe('the soft-image table', () => {
  const rows = table('Window');
  const CONDS: [string, number][] = [[MID, 5], [MID, 10], [MID, 14], [NEAR, 20]];
  const soft = body.split('## When the image is soft')[1].split('\n## ')[0];
  const softRows = soft.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Window') && !l.startsWith('|---')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const cell = (band: string, disc: number, key: string) => {
    const a = ana(band, disc, key); const u = a.unchanged_share ? Math.round(a.unchanged_share * 100) : 0;
    return err(band, disc, key).toFixed(3) + (u > 0 ? ` (${u} %)` : '');
  };
  it('one row per window except 3 × 3, with the unchanged share in brackets where it is not zero', () => {
    const keys = WINDOWS.filter(([k]) => k !== 'win3');
    expect(softRows.map((r) => r[0])).toEqual(keys.map(([, l]) => l));
    softRows.forEach((r, i) => CONDS.forEach(([band, disc], j) => expect(r[j + 1], `${keys[i][0]} ${band} ${disc}`).toBe(cell(band, disc, keys[i][0]))));
    expect(rows.length).toBeGreaterThan(0);
  });
  it('the half-width rules: two thirds of the disc is usable, the disc itself is good, and below that cornerSubPix gives up', () => {
    const e = (b: string, d: number, k: string) => err(b, d, k).toFixed(3);
    expect(text).toContain(`11 × 11 left the corners ${err(MID, 10, 'win11').toFixed(2)} px off, 15 × 15 ${e(MID, 10, 'win15')} and 21 × 21 ${e(MID, 10, 'win21')}; behind 14 px, 21 × 21 gave ${e(MID, 14, 'win21')} and 31 × 31 ${e(MID, 14, 'win31')}`);
    const twoThirds = [e(MID, 10, 'win15'), e(MID, 14, 'win21'), e(NEAR, 20, 'win31')].map(Number), equal = [e(MID, 5, 'win11'), e(MID, 10, 'win21'), e(NEAR, 20, 'win41')].map(Number);
    expect(Math.min(...twoThirds)).toBeGreaterThanOrEqual(0.065); expect(Math.max(...twoThirds)).toBeLessThanOrEqual(0.067); expect(flat).toContain('0.065 to 0.067 px');
    expect(Math.min(...equal)).toBeGreaterThanOrEqual(0.036); expect(Math.max(...equal)).toBeLessThanOrEqual(0.044); expect(flat).toContain('0.036 to 0.044');
    for (const [b, d, k] of [[MID, 14, 'win11'], [NEAR, 20, 'win15'], [MID, 10, 'win5']] as [string, number, string][]) expect(Math.round(ana(b, d, k).unchanged_share! * 100)).toBeGreaterThanOrEqual(99);
    expect(Math.round(ana(MID, 5, 'win5').unchanged_share! * 100)).toBe(89); expect(text).toContain('99 to 100 % of the corners');
    expect(e(MID, 5, 'win41')).toBe('0.015'); expect(flat).toContain('behind a 5 px disc 41 × 41 reached 0.015 px');
    expect(Math.min(...[[MID, 5], [MID, 10], [MID, 14], [NEAR, 20]].map(([b, d]) => err(b as string, d as number, 'raw')))).toBeGreaterThan(0.4);
    expect(Math.max(...[[MID, 5], [MID, 10], [MID, 14], [NEAR, 20]].map(([b, d]) => err(b as string, d as number, 'raw')))).toBeLessThan(0.95);
    expect(flat).toContain('0.4 to 0.9 px off');
  });
});

describe('the calibration table', () => {
  const rows = table('Window');
  const calRows = body.split('## What it does to the calibration')[1].split('\n## ')[0].split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Window') && !l.startsWith('|---')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const READERS = ['raw', 'win5', 'win11', 'win15', 'win21', 'win31', 'win41'];
  const CONDS: [string, number][] = [[MID, 0], [MID, 10], [FAR, 0]];
  it('median RMS and worst pixel of 20 sessions per window at three conditions', () => {
    expect(calRows.map((r) => r[0])).toEqual(READERS.map((k) => WINDOWS.find(([x]) => x === k)![1]));
    calRows.forEach((r, i) => CONDS.forEach(([band, disc], j) => {
      const s = kase(band, disc, READERS[i]).sessions;
      expect(r[2 * j + 1]).toBe(`${med(s, 'rms').toFixed(3)} px`); expect(r[2 * j + 2]).toBe(`${med(s, 'model_worst').toFixed(2)} px`);
    }));
    expect(rows.length).toBeGreaterThan(0);
  });
  it('the numbers quoted in the text', () => {
    const w = (b: string, d: number, k: string) => med(kase(b, d, k).sessions, 'model_worst').toFixed(2);
    expect(text).toContain(`${w(MID, 0, 'raw')} px at the worst pixel without refinement, ${w(MID, 0, 'win11')} at 11 × 11, ${w(MID, 0, 'win31')} at 31 × 31`);
    expect(w(MID, 10, 'win11')).toBe('2.15'); expect(flat).toContain('leaves 2.2 px at the worst pixel, and 21 × 21 brings it to 0.20'); expect(w(MID, 10, 'win21')).toBe('0.20');
    const far41 = kase(FAR, 0, 'win41').sessions;
    expect(med(far41, 'fx').toFixed(0)).toBe('806'); expect(med(far41, 'rms').toFixed(0)).toBe('5');
    expect(text).toContain('focal length 806 instead of 1500'); expect(text).toContain('RMS is 5 px');
    expect(med(kase(FAR, 0, 'win31').sessions, 'rms').toFixed(3)).toBe('0.048'); expect(w(FAR, 0, 'win31')).toBe('0.83');
    expect(ana(FAR, 0, 'win31').views_over_1px).toBe(0); expect(flat).toContain('the RMS doubled to 0.048 and the worst pixel to 0.83');
    expect(w(MID, 0, 'win41')).toBe('0.30'); expect(w(MID, 0, 'win31')).toBe('0.11'); expect(flat).toContain('0.30 against 0.11 at 31 × 31');
  });
});

describe('the check script and its output', () => {
  it('the script in the guide is the file in the experiment folder', () => {
    const block = body.match(/```python\n("""Which cornerSubPix window[\s\S]*?)```/);
    expect(block).not.toBeNull(); expect(block![1].trim()).toBe(script);
  });
  it('the output in the guide is the saved run', () => {
    const block = body.match(/```text\n([\s\S]*?)```/);
    expect(block).not.toBeNull(); expect(block![1].trim()).toBe(checkOut);
    expect(checkOut).toContain('20 images, square pitch');
    expect(checkOut).toMatch(/ 5x5 .* 98\.9 %/); expect(checkOut).toMatch(/15x15 .*0\.26 px mean/);
    expect(flat).toContain('5 × 5 gave up on 99 % of the corners'); expect(flat).toContain('the model still changed by 0.26 px when the window grew to 15 × 15');
  });
});

describe('the figure', () => {
  const rows = windowRows(pool.bands);
  it('has the eight readers by six conditions from the pool summary', () => {
    expect(rows.rows.map((r) => r.label)).toEqual(WINDOW_FIGURE_READERS.map(([, l]) => l));
    rows.rows.forEach((r, i) => r.err.forEach((v, j) => expect(v).toBe(err(WINDOW_FIGURE_CONDITIONS[j][0], Number(WINDOW_FIGURE_CONDITIONS[j][1]), WINDOW_FIGURE_READERS[i][0]))));
    expect(rows.cols.map((c) => c.squarePx.toFixed(0))).toEqual(['25', '42', '42', '42', '42', '73']);
  });
  it('is the committed SVG and the alt text quotes it', () => {
    const svg = windowFigureSvg(rows);
    expect(readFileSync('src/assets/guides/subpix-window-corner-error.svg', 'utf8')).toBe(svg);
    const alt = body.match(/!\[([^\]]+)\]\(\.\.\/\.\.\/assets\/guides\/subpix-window-corner-error\.svg\)/)![1];
    expect(alt.length).toBeLessThanOrEqual(250);
    const e = (b: string, d: number, k: string) => err(b, d, k).toFixed(3);
    expect(alt).toContain(`Sharp ${sq(MID)} px squares: ${e(MID, 0, 'raw')} px unrefined, ${e(MID, 0, 'win11')} at 11 × 11, ${e(MID, 0, 'win21')} at 21 × 21, ${e(MID, 0, 'win31')} at 31 × 31`);
    expect(alt).toContain(`Behind a 10 px disc: ${e(MID, 10, 'win11')} at 11 × 11, ${e(MID, 10, 'win21')} at 21 × 21; behind 14 px ${e(MID, 14, 'win11')} and ${e(MID, 14, 'win21')}`);
  });
});

describe('frontmatter', () => {
  it('title and description lengths, five FAQ entries, the related guides exist', () => {
    const title = front.match(/^title: "(.*)"$/m)![1], desc = front.match(/^description: "(.*)"$/m)![1];
    expect(title.length).toBeLessThanOrEqual(46); expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect((front.match(/^  - q: /gm) ?? []).length).toBe(5);
    for (const slug of front.match(/^related: \[(.*)\]$/m)![1].split(',').map((s) => s.trim().replace(/"/g, ''))) expect(() => readFileSync(`src/content/guides/${slug}.md`)).not.toThrow();
  });
});
