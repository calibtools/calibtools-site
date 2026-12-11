import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { circleBiasFigureSvg, circleBiasRows, CIRCLE_BIAS_FIGURE_ROWS } from './guideFigures';

/**
 * Every number in the circle-grid guide comes from the saved runs in docs/content/experiments/circle-grid-bias/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/circle-grid-bias';
const md = readFileSync('src/content/guides/circle-grid-center-bias.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type Session = { rms: number; held_out_rms: number; fx: number; model_mean: number; model_worst: number; offset_taken_px: number };
type Case = { lens: string; pattern: string; variant: string; diam_mm: number | null; sessions: Session[] };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; sessions: number; views: number; held_out_views: number; true_f_px: number; cases: Case[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { views: number; lenses: Record<string, { f_px: number; z_range_mm: number[] }>; pools: Record<string, { tried: number; detected: number; err_vs_expected_mean_px: number }> };
type Cell = { lens: string; pattern: string; size_px: number[]; tilt_deg: number[]; n: number; offset_median_px: number; offset_max_px: number };
const bias = JSON.parse(readFileSync(`${DIR}/results/bias.json`, 'utf8')) as { size_bins_px: number[]; tilt_bins_deg: number[]; cells: Cell[]; overall: Record<string, { size_px_range: number[]; offset_median_px: number; offset_max_px: number }> };
const steep = JSON.parse(readFileSync(`${DIR}/results/steep.json`, 'utf8')) as { tilt_deg: number[]; lenses: Record<string, { offset_median_px: number; offset_max_px: number; raw: { model_worst: number }; corrected: { model_worst: number } }> };
const check = readFileSync(`${DIR}/results/circle_center_check_standard.txt`, 'utf8').trim();

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (lens: string, pattern: string, variant = 'raw') => {
  const c = data.cases.find((x) => x.lens === lens && x.pattern === pattern && x.variant === variant);
  expect(c, `${lens} ${pattern} ${variant}`).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  return c!;
};
const med = (c: Case, key: keyof Session) => median(c.sessions.map((s) => s[key]));
const fxErr = (c: Case) => { const v = med(c, 'fx') - data.true_f_px; const t = Math.abs(v).toFixed(2); return v < -0.005 ? `−${t}` : v > 0.005 ? `+${t}` : t; };
const sizeRange = (pattern: string) => { const r = bias.overall[`standard/${pattern}`].size_px_range; return `${r[0].toFixed(0)} to ${r[1].toFixed(0)} px`; };

function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test as described', () => {
  it('views, sessions, held-out views, lenses', () => {
    expect(pool.views).toBe(150); expect(data.sessions).toBe(20); expect(data.views).toBe(20); expect(data.held_out_views).toBe(30);
    expect(flat).toContain('150 views each'); expect(flat).toContain('20 sessions of 20 views for each pattern, drawn from the same poses, with 30 further views held out');
    expect(pool.lenses.standard.f_px).toBe(1500); expect(pool.lenses.standard.z_range_mm).toEqual([700, 1250]);
    expect(flat).toContain('a focal length of 1500 px on a 1280 × 960 image and the board was 700 to 1250 mm away, tilted 5 to 40°');
    expect(Object.values(pool.pools).every((p) => p.detected >= p.tried - 1)).toBe(true);
  });
  it('the detector measures the geometric centroid', () => {
    const big = pool.pools['standard/circles30'].err_vs_expected_mean_px, small = pool.pools['standard/circles6'].err_vs_expected_mean_px;
    expect(flat).toContain(`${big.toFixed(3)} px apart in the mean for the largest circles, ${small.toFixed(3)} px for the smallest`);
    expect(front).toContain(`matched the geometric centroid to ${big.toFixed(3)} px`);
    expect(Object.entries(pool.pools).filter(([k]) => k.includes('circles')).every(([, p]) => p.err_vs_expected_mean_px < 0.02)).toBe(true);
  });
});

describe('how big it is', () => {
  it('the size-by-tilt table on the pinhole lens', () => {
    const rows = table('Circle size in the image');
    const sz = bias.size_bins_px, tl = bias.tilt_bins_deg;
    expect(rows).toHaveLength(sz.length - 1); expect(rows[0][0]).toBe('Under 15 px');
    rows.forEach((row, i) => {
      tl.slice(0, -1).forEach((ta, j) => {
        const c = bias.cells.find((x) => x.lens === 'pinhole' && x.size_px[0] === sz[i] && x.size_px[1] === sz[i + 1] && x.tilt_deg[0] === ta && x.tilt_deg[1] === tl[j + 1]);
        expect(c, `${sz[i]} px ${ta}°`).toBeDefined(); expect(c!.n).toBeGreaterThan(500);
        expect(row[j + 1]).toBe(c!.offset_median_px.toFixed(3));
      });
    });
  });
  it('quadratic in size, the largest offset, steep boards and the distorted lens', () => {
    const o = (l: string, p: string) => bias.overall[`${l}/${p}`];
    expect(flat).toContain(`The largest single offset was ${o('pinhole', 'circles30').offset_max_px.toFixed(2)} px, for a 70 px circle on a board tilted 37°`);
    expect(flat).toContain(`${o('pinhole', 'circles12').offset_median_px.toFixed(3)} px for the 12 mm circles, ${o('pinhole', 'circles24').offset_median_px.toFixed(3)} px for the 24 mm ones`);
    expect(o('pinhole', 'circles24').offset_median_px / o('pinhole', 'circles12').offset_median_px).toBeGreaterThan(3.6);
    expect(o('pinhole', 'circles24').offset_median_px / o('pinhole', 'circles12').offset_median_px).toBeLessThan(4.4);
    expect(flat).toContain(`a smaller worst case, ${o('standard', 'circles30').offset_max_px.toFixed(2)} px against ${o('pinhole', 'circles30').offset_max_px.toFixed(2)} px`);
    const s = steep.lenses.standard; expect(steep.tilt_deg).toEqual([40, 60]);
    expect(flat).toContain(`moved the median for the 30 mm circles from ${o('standard', 'circles30').offset_median_px.toFixed(2)} to ${s.offset_median_px.toFixed(2)} px and the worst case to ${s.offset_max_px.toFixed(1)} px`);
    expect(flat).toContain(`took the worst error from ${s.raw.model_worst.toFixed(2)} px to ${s.corrected.model_worst.toFixed(2)} px`);
    expect(front).toContain(`${o('standard', 'circles6').offset_median_px.toFixed(3)} px for 8 px circles, ${o('standard', 'circles30').offset_median_px.toFixed(2)} px for 42 px circles`);
    expect(front).toContain(`by ${o('standard', 'circles30').offset_median_px.toFixed(2)} px in the median and ${o('standard', 'circles30').offset_max_px.toFixed(2)} px at most`);
  });
});

describe('what it does to a calibration', () => {
  const PATTERNS = ['checkerboard', 'circles6', 'circles12', 'circles18', 'circles24', 'circles30'];
  it('the session table on the standard lens', () => {
    const rows = table('Pattern');
    expect(rows).toHaveLength(7);
    [...PATTERNS.map((p) => [p, 'raw']), ['circles30', 'corrected']].forEach(([p, v], i) => {
      const c = kase('standard', p, v); const r = rows[i];
      expect(r[1]).toBe(p === 'checkerboard' ? '—' : sizeRange(p));
      expect(r[2]).toBe(med(c, 'rms').toFixed(3)); expect(r[3]).toBe(med(c, 'held_out_rms').toFixed(3));
      expect(r[4]).toBe(fxErr(c)); expect(r[5]).toBe(med(c, 'model_mean').toFixed(3)); expect(r[6]).toBe(med(c, 'model_worst').toFixed(2));
    });
  });
  it('the numbers quoted in the text', () => {
    const raw = kase('standard', 'circles30'), cor = kase('standard', 'circles30', 'corrected'), pin = kase('pinhole', 'circles30'), cb = kase('standard', 'checkerboard');
    expect(med(raw, 'rms').toFixed(3)).toBe(med(cor, 'rms').toFixed(3));
    expect(flat).toContain(`the model came out ${med(raw, 'model_mean').toFixed(3)} px wrong in the mean`);
    expect(flat).toContain(`${med(pin, 'model_mean').toFixed(2)} px wrong in the mean and ${med(pin, 'model_worst').toFixed(2)} px at worst, with the focal length ${Math.abs(med(pin, 'fx') - 1500).toFixed(2)} px short`);
    expect(flat).toContain(`removed ${med(cor, 'offset_taken_px').toFixed(3)} px per point in the median and left a model ${med(cor, 'model_mean').toFixed(3)} px wrong in the mean and ${med(cor, 'model_worst').toFixed(2)} px at worst`);
    expect(Math.abs(med(cor, 'fx') - 1500)).toBeLessThan(0.01);
    expect(flat).toContain(`that noise left a model ${med(cb, 'model_worst').toFixed(2)} px wrong at the worst point, more than any circle grid`);
    expect(PATTERNS.slice(1).every((p) => med(kase('standard', p), 'model_worst') < med(cb, 'model_worst'))).toBe(true);
    expect(flat).toContain(`placed corners ${pool.pools['standard/checkerboard'].err_vs_expected_mean_px.toFixed(3)} px off in the mean`);
    expect(med(kase('standard', 'circles6'), 'model_mean')).toBeGreaterThan(med(kase('standard', 'circles12'), 'model_mean'));
    expect(front).toContain(`a focal length ${Math.abs(med(raw, 'fx') - 1500).toFixed(2)} px short and a model ${med(raw, 'model_worst').toFixed(2)} px wrong at the worst point`);
    expect(front).toContain(`brought that to ${med(cor, 'model_worst').toFixed(2)} px`);
  });
  it('the check script and its output', () => {
    expect(body).toContain(readFileSync(`${DIR}/circle_center_check.py`, 'utf8').split('"""')[2].trim());
    expect(body).toContain(check);
    const m = check.match(/raw blob centers: {2}RMS ([\d.]+) px {2}fx ([\d.]+)/)!, n = check.match(/offset taken out: {2}RMS ([\d.]+) px {2}fx ([\d.]+)/)!;
    expect(flat).toContain(`The RMS went up, from ${m[1]} to ${n[1]} px`); expect(+n[2]).toBe(1500);
    expect(flat).toContain(`the undistortion moved by up to ${(+check.match(/largest ([\d.]+) px over/)![1]).toFixed(2)} px.`);
  });
});

describe('the figure', () => {
  it('is generated from the saved sessions', () => {
    const rows = circleBiasRows(data.cases);
    expect(rows).toHaveLength(CIRCLE_BIAS_FIGURE_ROWS.length);
    expect(rows.map((r) => r.lensText)).toEqual(table('Pattern').map((r) => r[6]));
    expect(readFileSync('src/assets/guides/circle-grid-rms-vs-model-error.svg', 'utf8')).toBe(circleBiasFigureSvg(rows));
    expect(md).toContain('circle-grid-rms-vs-model-error.svg');
    expect(rows[1].label).toBe(`Circles ${sizeRange('circles6')} across`); expect(rows[5].label).toBe(`Circles ${sizeRange('circles30')}`);
  });
});

describe('frontmatter', () => {
  it('title, description, faq and related', () => {
    const title = front.match(/^title: "(.*)"$/m)![1], desc = front.match(/^description: "(.*)"$/m)![1];
    expect(title.length).toBeLessThanOrEqual(46); expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect((front.match(/^ {2}- q: /gm) ?? []).length).toBe(5);
    expect(front).toContain('"charuco-vs-checkerboard-vs-aprilgrid"'); expect(front).toContain('"calibration-board-tilt-angle"');
  });
});
