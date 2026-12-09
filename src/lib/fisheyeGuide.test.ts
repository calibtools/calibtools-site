import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fisheyeFigureSvg, fisheyeRows, FISHEYE_FIGURE_ROWS } from './guideFigures';

/**
 * Every number in the fisheye guide comes from the saved runs in docs/content/experiments/fisheye-calibration/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/fisheye-calibration';
const md = readFileSync('src/content/guides/fisheye-camera-calibration-opencv.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type Session = { failed?: boolean; corners: number; rms: number; fx: number; cx: number; cy: number; D: number[]; theta_reach_deg: number; held_out_whole: number; held_out_partial: number; band_worst: Record<string, number> };
type Case = { placement: string; model: string; sessions: Session[] };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; sessions: number; views: number; held_out_views: number; bands: string[]; true_fx: number; cases: Case[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { f_px: number; fov_h_deg: number; image: number[]; pools: Record<string, { tried: number; detected: number; theta_max_deg: number; corners_median: number; corners_min: number }> };
const und = JSON.parse(readFileSync(`${DIR}/results/undistort.json`, 'utf8')) as { K: number[][]; rows: { balance: number; fov_scale: number; f_new: number; edge_deg: number; corner_deg: number; valid_share: number; centre_px_per_deg: number; fisheye_centre_px_per_deg: number }[] };
const formats = JSON.parse(readFileSync(`${DIR}/results/formats.json`, 'utf8')) as { max_diff_px: number; fx: number; cx: number; cy: number; D: number[] };
const check = readFileSync(`${DIR}/results/calib_fisheye.txt`, 'utf8').trim();
const camchain = readFileSync(`${DIR}/results/camchain.yaml`, 'utf8');

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (placement: string, model = '4 terms') => {
  const c = data.cases.find((x) => x.placement === placement && x.model === model);
  expect(c, `${placement} ${model}`).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  expect(c!.sessions.every((s) => !s.failed), `${placement} ${model}: no failed session`).toBe(true);
  return c!;
};
const med = (c: Case, key: keyof Session) => median(c.sessions.map((s) => s[key] as number));
const band = (c: Case, b: string) => median(c.sessions.map((s) => s.band_worst[b]));

function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((s) => s.trim()));
  return rows;
}

describe('fisheye guide: the test as described', () => {
  it('lens, image and pools', () => {
    expect(pool.f_px).toBe(480); expect(pool.image).toEqual([1280, 960]);
    expect(Math.round(pool.fov_h_deg)).toBe(167);
    expect(flat).toContain('a 167° fisheye');
    expect(data.sessions).toBe(20); expect(data.views).toBe(20); expect(data.held_out_views).toBe(30);
    expect(flat).toContain('20 sessions of 20 views each');
    expect(flat).toContain('30 whole-board views the session never saw');
    for (const p of ['middle', 'whole', 'partial']) expect(pool.pools[p].detected).toBe(150);
    expect(data.opencv.startsWith('4.')).toBe(true);
  });
  it('the reach of whole and partial boards: 73° against 75°, 29 corners against 54', () => {
    expect(Math.round(pool.pools.partial.theta_max_deg)).toBe(73);
    expect(Math.round(pool.pools.whole.theta_max_deg)).toBe(75);
    expect(pool.pools.partial.corners_median).toBe(29); expect(pool.pools.whole.corners_median).toBe(54);
    expect(flat).toContain('73° against 75° at best');
    expect(flat).toContain('29 per view against 54');
    expect(front).toContain('73° against 75° at best');
    expect(front).toContain('29 corners per view instead of 54');
  });
});

describe('fisheye guide: where the board has to go', () => {
  const rows = table('Views');
  const expectRow = (label: string, placement: string, model = '4 terms') => {
    const r = rows.find((x) => x[0] === label); expect(r, label).toBeDefined();
    const c = kase(placement, model);
    expect(r![1]).toBe(`${Math.round(med(c, 'theta_reach_deg'))}°`);
    expect(r![2]).toBe(String(Math.round(med(c, 'corners'))));
    expect(r![3]).toBe(med(c, 'rms').toFixed(3));
    expect(r![4]).toBe(med(c, 'held_out_whole').toFixed(3));
    data.bands.forEach((b, i) => expect(r![5 + i], `${label} ${b}`).toBe(band(c, b).toFixed(2)));
    return c;
  };
  it('four rows', () => {
    expect(rows).toHaveLength(4);
    expectRow('Board in the middle', 'middle');
    expectRow('Whole board, anywhere', 'whole');
    expectRow('Board partly out of frame', 'partial');
    expectRow('Half whole, half partial', 'mixed');
  });
  it('the numbers quoted in the text', () => {
    const m = kase('middle'), w = kase('whole'), p = kase('partial');
    expect(band(m, '30-60').toFixed(1)).toBe('1.8'); expect(band(m, '60-75').toFixed(0)).toBe('31'); expect(band(m, '75-84').toFixed(0)).toBe('115');
    expect(flat).toContain('1.8 px wrong between 30 and 60°, 31 px between 60 and 75°, 115 px at the edge');
    expect(Math.abs(med(m, 'fx') - data.true_fx)).toBeLessThan(0.15);
    expect(med(m, 'held_out_whole').toFixed(3)).toBe('0.317'); expect(med(w, 'held_out_whole').toFixed(3)).toBe('0.178'); expect(med(m, 'held_out_partial').toFixed(3)).toBe('0.875');
    expect(flat).toContain('0.317 px against 0.178, and on held-out views that were themselves near the edge, 0.875 px');
    expect(band(w, '60-75').toFixed(2)).toBe('0.33'); expect(band(w, '75-84').toFixed(2)).toBe('1.13');
    expect(flat).toContain('within 0.33 px out to 75°, and 1.13 px in the last band');
    expect(band(p, '75-84').toFixed(2)).toBe('2.75'); expect(med(p, 'corners')).toBe(580); expect(med(w, 'corners')).toBe(924);
    expect(flat).toContain('580 corners instead of 924');
    expect(flat).toContain('three times worse at the edge, 2.75 px');
    expect(band(p, '75-84') / band(w, '75-84')).toBeGreaterThan(2.4);
    expect(front).toContain('0.151 px and a model that was 31 px wrong at 60 to 75°'); expect(med(m, 'rms').toFixed(3)).toBe('0.151');
    expect(front).toContain('gave 0.167 px and 0.33 px'); expect(med(w, 'rms').toFixed(3)).toBe('0.167');
    expect(front).toContain('2.75 px against 1.13 px');
  });
});

describe('fisheye guide: the flags', () => {
  it('no RECOMPUTE_EXTRINSIC: RMS 38 px, focal length 475, 3.4 px within 30°, 9.8 px at the edge', () => {
    const c = kase('whole', 'no recompute'), w = kase('whole');
    expect(med(c, 'rms').toFixed(0)).toBe('38'); expect(med(c, 'fx').toFixed(0)).toBe('475');
    expect(band(c, '0-30').toFixed(1)).toBe('3.4'); expect(band(c, '75-84').toFixed(1)).toBe('9.8');
    expect(flat).toContain('an RMS of 38 px and a focal length of 475 px against a true 480; the model was 3.4 px wrong within 30° of the axis and 9.8 px at the edge. With it, 0.167 px and 0.15 px');
    expect(band(w, '0-30').toFixed(2)).toBe('0.15');
    expect(front).toContain('RMS of 38 px and a focal length 1 % short');
    expect((data.true_fx - med(c, 'fx')) / data.true_fx).toBeGreaterThan(0.009);
  });
  it('two coefficients: 0.34 px at 75 to 84° against 1.13', () => {
    const c = kase('whole', '2 terms'), w = kase('whole');
    expect(band(c, '75-84').toFixed(2)).toBe('0.34'); expect(band(w, '75-84').toFixed(2)).toBe('1.13');
    expect(flat).toContain('0.34 px at 75 to 84° against 1.13 px');
    expect(Math.abs(band(c, '60-75') - band(w, '60-75'))).toBeLessThan(0.1);
    expect(c.sessions.every((s) => s.D[2] === 0 && s.D[3] === 0)).toBe(true);
  });
});

describe('fisheye guide: undistortion', () => {
  it('the balance table', () => {
    const rows = table('balance');
    expect(rows).toHaveLength(und.rows.length);
    und.rows.forEach((u, i) => {
      expect(rows[i][0]).toBe(String(u.balance)); expect(rows[i][1]).toBe(String(u.fov_scale));
      expect(rows[i][2]).toBe(u.f_new.toFixed(1));
      expect(rows[i][3]).toBe(`${Math.round(u.edge_deg)}°`); expect(rows[i][4]).toBe(`${Math.round(u.corner_deg)}°`);
      expect(rows[i][5]).toBe(`${Math.round(100 * u.valid_share)} %`);
      expect(rows[i][6]).toBe(u.centre_px_per_deg.toFixed(1));
    });
    expect(und.rows[0].fisheye_centre_px_per_deg.toFixed(1)).toBe('8.4');
    expect(flat).toContain('The fisheye image has 8.4 px per degree in the middle. The balance-0 output has 4.8');
    expect(und.rows[0].centre_px_per_deg.toFixed(1)).toBe('4.8');
    expect(Math.round(100 * (1 - und.rows[2].valid_share))).toBe(40);
    expect(flat).toContain('out to 84°, with 40 % of the frame black and 1.3 px per degree');
    expect(und.rows[2].centre_px_per_deg.toFixed(1)).toBe('1.3');
    expect(front).toContain('balance 0 kept 67° either side of the axis'); expect(Math.round(und.rows[0].edge_deg)).toBe(67);
    expect(Math.tan((83.5 * Math.PI) / 180).toFixed(1)).toBe('8.8'); expect(flat).toContain('tan(83.5°) is 8.8');
  });
});

describe('fisheye guide: Kalibr and ROS', () => {
  it('the hand formula agrees with cv2.fisheye.projectPoints to 5e-13 px', () => {
    expect(formats.max_diff_px).toBeLessThan(1e-12);
    expect(flat).toContain('the largest difference was 5 × 10⁻¹³ px');
    expect(front).toContain('the largest difference was 5e-13 px');
  });
  it('the camchain block is the median whole-board session', () => {
    const w = kase('whole');
    const s = [...w.sessions].sort((a, b) => a.rms - b.rms)[10];
    expect(formats.fx).toBe(s.fx); expect(formats.D).toEqual(s.D);
    expect(camchain).toContain('camera_model: pinhole'); expect(camchain).toContain('distortion_model: equidistant');
    const block = body.slice(body.indexOf('```yaml'), body.indexOf('```', body.indexOf('```yaml') + 7));
    expect(block).toContain(`intrinsics: [${s.fx.toFixed(3)}, ${s.fx.toFixed(3)}, ${s.cx.toFixed(3)}, ${s.cy.toFixed(3)}]`);
    expect(block).toContain(`distortion_coeffs: [${s.D.map((d) => d.toFixed(6)).join(', ')}]`);
    expect(flat).toContain('The solved k1 of −0.040'); expect(s.D[0].toFixed(3)).toBe('-0.040');
    expect((-1 / 24).toFixed(4)).toBe('-0.0417');
  });
});

describe('fisheye guide: the script output', () => {
  it('is quoted as the script printed it', () => {
    const block = body.slice(body.indexOf('```text') + 8, body.indexOf('```', body.indexOf('```text') + 8)).trim();
    expect(block).toBe(check);
    expect(check).toContain('RMS 0.224 px   fx 477.0');
    expect(flat).toContain('An RMS of 0.22 px, a held-out RMS that agrees, and a focal length 3 px short of the truth');
    expect(check).toMatch(/0 to 30 deg: {5}0 corners/);
  });
  it('the script in the guide is the script in the repository', () => {
    const script = readFileSync(`${DIR}/calib_fisheye.py`, 'utf8').trim();
    const block = body.slice(body.indexOf('```python') + 10, body.indexOf('```', body.indexOf('```python') + 10)).trim();
    expect(block).toBe(script);
  });
});

describe('fisheye guide: the figure', () => {
  it('six rows from the saved sessions, clipped where the text says so', () => {
    const rows = fisheyeRows(data.cases);
    expect(rows).toHaveLength(FISHEYE_FIGURE_ROWS.length);
    expect(rows[0].lensText).toBe('115.02'); expect(rows[1].lensText).toBe('1.13'); expect(rows[5].rmsText).toBe('38.441');
    const svg = fisheyeFigureSvg(rows);
    expect(readFileSync('src/assets/guides/fisheye-rms-vs-model-error.svg', 'utf8')).toBe(svg);
    expect(md).toContain('fisheye-rms-vs-model-error.svg');
  });
});
