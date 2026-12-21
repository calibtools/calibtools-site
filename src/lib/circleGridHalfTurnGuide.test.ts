import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { halfTurnFigureRows, halfTurnFigureSvg, HALF_TURN_POSE_KINDS, type HalfTurnGrid } from './guideFigures';

/**
 * Every number in the circle-grid half-turn guide comes from the saved runs in
 * docs/content/experiments/circle-grid-half-turn/results/. The tables, the figure and the numbers quoted in
 * the text are recomputed here, so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/circle-grid-half-turn';
const md = readFileSync('src/content/guides/circle-grid-half-turn.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type View = { roll: number; found: boolean; kind: string; pnp_rms: number; homography_fit_px: number; best_labeling: string; first_is_top_left: boolean };
type Cal = { rms: number; fx: number; per_view_rms_max: number };
type Grid = Omit<HalfTurnGrid, 'views'> & { views: View[]; found: number; kinds: Record<string, number>; first_is_top_left: number; pose_views: number; as_detected: Cal; relabeled: Cal };
const mono = JSON.parse(readFileSync(`${DIR}/results/mono.json`, 'utf8')) as { opencv: string; views: number; rolls_deg: number[]; tilt_deg: number; z_mm: number[]; true_f_px: number; grids: Record<string, Grid> };
type Pair = { roll: number; left: string; right: string; same: boolean };
type St = { rms: number; baseline_mm: number; baseline_err_mm: number; rot_err_deg: number };
type Cond = { pairs: Pair[]; same_corner: number; as_detected: St; fixed: St };
const stereo = JSON.parse(readFileSync(`${DIR}/results/stereo.json`, 'utf8')) as { opencv: string; pairs: number; baseline_mm: number; toe_in_deg: number; conditions: Record<string, { right_mount_roll_deg: number; board_roll_deg: number[] }>; grids: Record<string, Record<string, Cond>> };
const checkAsym = readFileSync(`${DIR}/results/check_grid_order_asym_4x10.txt`, 'utf8').trim();
const checkSym = readFileSync(`${DIR}/results/check_grid_order_sym_7x5.txt`, 'utf8').trim();

const LABEL: Record<string, string> = { sym_7x5: '7 × 5 symmetric', sym_6x6: '6 × 6 symmetric', asym_4x11: '4 × 11 asymmetric', asym_4x10: '4 × 10 asymmetric', asym_5x8: '5 × 8 asymmetric' };
const RIG: Record<string, string> = { upright: 'Same way up, board within ±20°', near_45: 'Same way up, board at 35 to 55°', turned_180: 'Right camera upside down' };
const isPose = (k: string) => HALF_TURN_POSE_KINDS.includes(k);
const mm = (v: number) => (v < 0.005 ? '<0.01 mm' : `${v.toFixed(2)} mm`);
const deg = (v: number) => (v < 0.0005 ? '<0.001°' : `${v.toFixed(3)}°`);

function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test as described', () => {
  it('camera, views, rolls, pairs', () => {
    expect(mono.opencv.startsWith('4.')).toBe(true); expect(stereo.opencv).toBe(mono.opencv);
    expect(mono.views).toBe(72); expect(mono.rolls_deg).toEqual(Array.from({ length: 72 }, (_, i) => i * 5)); expect(mono.tilt_deg).toBe(25); expect(mono.true_f_px).toBe(1000);
    expect(flat).toContain('a focal length of 1000 px, two radial and two tangential distortion terms');
    expect(flat).toContain('72 views per grid with the board rolled 0, 5, 10 ... 355°');
    expect(flat).toContain('The board is 450 to 750 mm away and tilted up to 25°');
    expect(stereo.pairs).toBe(40); expect(stereo.baseline_mm).toBe(100); expect(stereo.toe_in_deg).toBe(1);
    expect(stereo.conditions.upright.board_roll_deg).toEqual([-20, 20]); expect(stereo.conditions.near_45.board_roll_deg).toEqual([35, 55]); expect(stereo.conditions.turned_180.right_mount_roll_deg).toBe(180);
    expect(flat).toContain('100 mm to the right, toed in by 1°.'); expect(flat).toContain('40 pairs per grid in three conditions');
    for (const [n, g] of Object.entries(mono.grids)) { expect(g.found, n).toBe(72); expect(Object.values(g.kinds).reduce((a, b) => a + b, 0)).toBe(72); }
    expect(Object.values(stereo.grids).every((g) => Object.values(g).every((c) => c.pairs.length === 40))).toBe(true);
    expect(flat).toContain('symmetric 7 × 5 and 6 × 6 at a 30 mm pitch, asymmetric 4 × 11, 4 × 10 and 5 × 8 at a 20 mm pitch');
    for (const [n, g] of Object.entries(mono.grids)) expect((g as unknown as { pitch_mm: number }).pitch_mm).toBe(n.startsWith('sym') ? 30 : 20);
  });
});

describe('how the detector numbers a grid', () => {
  it('the table', () => {
    const rows = table('Grid');
    expect(rows.map((r) => r[0])).toEqual(Object.values(LABEL));
    for (const [name, label] of Object.entries(LABEL)) {
      const g = mono.grids[name], row = rows.find((r) => r[0] === label)!;
      const orders = Object.keys(g.kinds).length, first = g.kinds.canonical ?? 0, pose = g.pose_views - first, none = 72 - g.pose_views;
      expect(row.slice(1), label).toEqual([String(orders), String(first), String(pose), String(none)]);
    }
  });
  it('the corner rule and the boundaries', () => {
    expect(mono.grids.sym_7x5.first_is_top_left).toBe(69); expect(flat).toContain('in 69 of 72 views for the 7 × 5 grid');
    const changes = mono.grids.sym_7x5.views.filter((v, i, a) => i > 0 && v.kind !== a[i - 1].kind).map((v) => v.roll);
    expect(changes).toEqual([50, 140, 230, 320]); expect(flat).toContain('The 7 × 5 grid changed order at 50°, 140°, 230° and 320°');
    expect(mono.grids.sym_7x5.kinds).toEqual({ canonical: 18, mirror_y: 18, rot180: 18, mirror_x: 18 });
    expect(flat).toContain('The grid came back in four different orders over the turn, eight for a square grid');
    expect(Object.keys(mono.grids.sym_6x6.kinds).sort()).toEqual(['canonical', 'rot180', 'rot270', 'rot90']);
    expect(mono.grids.asym_4x11.kinds).toEqual({ canonical: 72 });
    for (const n of ['sym_7x5', 'sym_6x6', 'asym_4x11']) expect(Math.max(...mono.grids[n].views.map((v) => v.pnp_rms)), n).toBeLessThanOrEqual(0.02);
    expect(flat).toContain('solved every one of the 72 views to 0.02 px or better with the canonical object points');
  });
  it('the even-row grids', () => {
    const g = mono.grids.asym_4x10, bad = g.views.filter((v) => !isPose(v.kind));
    expect(bad).toHaveLength(35); expect(flat).toContain('Numbered from the offset row in 35 of 72 views, among them every view with the board upright');
    expect(bad.every((v) => v.kind.startsWith('rows_swapped'))).toBe(true);
    const upright = g.views.filter((v) => v.roll <= 40 || v.roll >= 315);
    expect(upright.every((v) => !isPose(v.kind))).toBe(true); expect(flat).toContain('It happened in every view with the board within 40° of upright');
    expect(72 - mono.grids.asym_5x8.pose_views).toBe(37);
    const pnp = [...bad, ...mono.grids.asym_5x8.views.filter((v) => !isPose(v.kind))].map((v) => v.pnp_rms);
    expect(Math.min(...pnp)).toBeGreaterThan(35.5); expect(Math.max(...pnp)).toBeLessThan(58); expect(flat).toContain('their per-view RMS is 36 to 58 px');
  });
});

describe('one camera', () => {
  it('the table', () => {
    const rows = table('Grid and numbering');
    const fmt = (c: Cal) => [`${c.rms < 1 ? c.rms.toFixed(3) : c.rms.toFixed(1)} px`, `${c.fx.toFixed(1)} px`, `${c.per_view_rms_max < 1 ? c.per_view_rms_max.toFixed(2) : c.per_view_rms_max.toFixed(1)} px`];
    const want = [
      ...Object.entries(LABEL).map(([n, l]) => [`${l}, as detected`, ...fmt(mono.grids[n].as_detected)]),
      ...['asym_4x10', 'asym_5x8'].map((n) => [`${LABEL[n]}, relabeled`, ...fmt(mono.grids[n].relabeled)]),
    ];
    expect(rows).toEqual(want);
  });
  it('the numbers in the text', () => {
    for (const n of ['sym_7x5', 'sym_6x6', 'asym_4x11']) { expect(Math.abs(mono.grids[n].as_detected.fx - 1000), n).toBeLessThan(0.1); expect(mono.grids[n].as_detected.rms).toBeLessThan(0.02); }
    expect(flat).toContain('gave the same intrinsics as one numbering, to 0.1 px of focal length');
    expect(mono.grids.sym_7x5.pose_views - mono.grids.sym_7x5.kinds.canonical).toBe(54); expect(flat).toContain('in 54 of 72 views the board frame points another way');
    const long = ['asym_4x10', 'asym_5x8'].map((n) => (mono.grids[n].as_detected.fx / 1000 - 1) * 100);
    expect(Math.round(Math.min(...long) / 5) * 5).toBe(65); expect(Math.round(Math.max(...long) / 5) * 5).toBe(75); expect(flat).toContain('the focal length comes out 65 to 75 % long');
    for (const n of ['asym_4x10', 'asym_5x8']) { expect(Math.abs(mono.grids[n].relabeled.fx - 1000), n).toBeLessThan(0.2); expect(mono.grids[n].relabeled.rms.toFixed(3)).toBe('0.016'); }
    expect(flat).toContain('the same detections give the same result as the odd-row grid: 0.016 px and a focal length within 0.2 px');
    expect(front).toContain('an RMS of 33 px with a focal length of 1649 px instead of 1000'); expect(mono.grids.asym_4x10.as_detected.fx.toFixed(0)).toBe('1649'); expect(mono.grids.asym_4x10.as_detected.rms.toFixed(0)).toBe('33');
  });
});

describe('two cameras', () => {
  const ROWS: [string, string][] = [['upright', 'sym_7x5'], ['upright', 'asym_4x11'], ['upright', 'asym_4x10'], ['near_45', 'sym_7x5'], ['near_45', 'sym_6x6'], ['near_45', 'asym_4x11'], ['turned_180', 'sym_7x5'], ['turned_180', 'sym_6x6'], ['turned_180', 'asym_4x11'], ['turned_180', 'asym_4x10']];
  it('the table', () => {
    const rows = table('Rig');
    const want = ROWS.map(([c, g]) => { const d = stereo.grids[g][c], a = d.as_detected; return [RIG[c], LABEL[g], `${d.same_corner} of 40`, mm(a.baseline_err_mm), deg(a.rot_err_deg), `${a.rms.toFixed(2)} px`, mm(d.fixed.baseline_err_mm)]; });
    expect(rows).toEqual(want);
  });
  it('the numbers in the text', () => {
    const s = stereo.grids;
    expect(s.sym_7x5.upright.same_corner).toBe(40); expect(s.sym_6x6.upright.same_corner).toBe(40);
    expect(s.sym_7x5.near_45.same_corner).toBe(38); expect(s.sym_7x5.near_45.as_detected.baseline_err_mm.toFixed(1)).toBe('3.6'); expect(s.sym_7x5.near_45.as_detected.rot_err_deg.toFixed(1)).toBe('0.3'); expect(s.sym_7x5.near_45.as_detected.rms.toFixed(1)).toBe('13.5');
    expect(flat).toContain('Those two pairs cost 3.6 mm of baseline and 0.3° of rotation, and raised the RMS to 13.5 px');
    expect(s.sym_6x6.near_45.same_corner).toBe(34); expect(s.sym_6x6.near_45.as_detected.baseline_mm.toFixed(0)).toBe('155'); expect(flat).toContain('6 of 40 pairs disagreed and the baseline came out 155 mm');
    expect(s.sym_7x5.turned_180.same_corner).toBe(0); expect(s.sym_6x6.turned_180.same_corner).toBe(0);
    expect((s.sym_7x5.turned_180.as_detected.baseline_mm / 1000).toFixed(1)).toBe('3.2'); expect((s.sym_6x6.turned_180.as_detected.baseline_mm / 1000).toFixed(1)).toBe('1.3');
    expect(flat).toContain('returned a baseline of 3.2 m and 1.3 m with an RMS over 100 px'); expect(s.sym_7x5.turned_180.as_detected.rms).toBeGreaterThan(100); expect(s.sym_6x6.turned_180.as_detected.rms).toBeGreaterThan(100);
    expect(s.asym_4x11.turned_180.same_corner).toBe(40); expect(s.asym_4x11.turned_180.as_detected.baseline_err_mm).toBeLessThan(0.01);
    expect(s.asym_4x10.upright.same_corner).toBe(40); expect(s.asym_4x10.upright.as_detected.baseline_err_mm.toFixed(0)).toBe('6'); expect(flat).toContain('and the baseline is 6 mm short'); expect(s.asym_4x10.upright.as_detected.baseline_mm).toBeLessThan(100);
    for (const g of Object.values(s)) for (const c of Object.values(g)) { expect(c.fixed.baseline_err_mm).toBeLessThan(0.01); expect(c.fixed.rot_err_deg).toBeLessThan(0.001); }
    expect(flat).toContain('After reordering, every case in the table is back to within 0.01 mm and 0.001°');
    expect(s.sym_7x5.turned_180.pairs.every((p) => p.left === 'canonical' && p.right === 'rot180')).toBe(true);
  });
});

describe('the check script', () => {
  it('its output is quoted as printed', () => {
    expect(body).toContain('```text\n' + checkAsym + '\n```'); expect(body).toContain('```text\n' + checkSym + '\n```');
    expect(checkAsym).toContain("labelings: {'rows_swapped': 8}"); expect(checkSym).toContain('pairs numbered from different corners: 8 of 8');
  });
  it('the homography test separates the orders', () => {
    const good = Object.values(mono.grids).flatMap((g) => g.views.filter((v) => isPose(v.kind)).map((v) => v.homography_fit_px));
    const bad = Object.values(mono.grids).flatMap((g) => g.views.filter((v) => !isPose(v.kind)).map((v) => v.homography_fit_px));
    expect(Math.max(...good)).toBeLessThan(0.65); expect(Math.min(...bad)).toBeGreaterThan(35.5);
    expect(flat).toContain('up to 0.6 px on our rendered boards'); expect(flat).toContain('The wrong numbering of an even-row grid fit to 36 px at best');
    expect(Object.values(mono.grids).every((g) => g.views.every((v) => isPose(v.kind) ? v.best_labeling === 'canonical' : v.best_labeling === 'rows_swapped'))).toBe(true);
    const src = readFileSync(`${DIR}/check_grid_order.py`, 'utf8');
    for (const line of ["sw = idx.reshape(rows // 2, 2, cols)[:, ::-1, :].reshape(rows, cols)", "if fits['canonical'] <= fits[best] + 0.05:"]) { expect(src).toContain(line); expect(body).toContain(line); }
  });
});

describe('the figure', () => {
  it('matches the saved views and the alt text', () => {
    const rows = halfTurnFigureRows(mono.grids);
    expect(rows.map((r) => r.label)).toEqual(Object.values(LABEL));
    expect(rows[0].cells.filter((c) => c === 'first')).toHaveLength(18); expect(rows[2].cells.every((c) => c === 'first')).toBe(true);
    expect(rows[3].cells.filter((c) => c === 'none')).toHaveLength(35); expect(rows[4].cells.filter((c) => c === 'none')).toHaveLength(37);
    const svg = halfTurnFigureSvg(rows);
    expect(readFileSync('src/assets/guides/circle-grid-half-turn-numbering.svg', 'utf8')).toBe(svg);
    expect(svg).toContain('one cell per 5°'); expect((svg.match(/<rect /g) || []).length).toBeGreaterThan(5 * 72);
    expect(body).toContain('Symmetric grids change corner every quarter turn; 4 × 11 never changes; 4 × 10 and 5 × 8 are numbered from the offset row, not a pose, for about half the turn.');
  });
});
