import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { workingDistanceFigureSvg, workingDistanceRows, WORKING_DISTANCE_FIGURE_ROWS } from './guideFigures';

/**
 * Every number in the working-distance guide comes from the saved runs in docs/content/experiments/calibration-distance/.
 * The tables, the figure, the script output and the numbers quoted in the text are recomputed here from the per-session
 * results, so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/calibration-distance';
const md = readFileSync('src/content/guides/calibration-working-distance.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
const text = (front + body).replace(/\s+/g, ' ');

type Held = { rms: number; max: number; dist_pct_median: number; pos_mm_median: number };
type Session = { failed?: boolean; rms: number; model_mean: number; model_worst: number; fx: number; held_near: Held; held_mid: Held; held_far: Held };
type Case = { views: string; n: number; flags: string; sessions: Session[] };
type Band = { z_mm: [number, number]; blur_px: number; tried: number; detected: number; square_px_median: number; corners_median: number; corner_rms_median_px: number };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; cases: Case[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { bands: Record<string, Band> };
const arith = JSON.parse(readFileSync(`${DIR}/results/arithmetic.json`, 'utf8')) as { f_px: number; square_mm: number; marker_mm: number; bits: number; rows: { z_mm: number; square_px: number; marker_px: number; px_per_bit: number; board_width_pct: number }[] };
const checkOut = readFileSync(`${DIR}/results/distance_check.txt`, 'utf8').trim();

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (views: string, n = 20, flags = 'default') => {
  const c = data.cases.find((x) => x.views === views && x.n === n && x.flags === flags);
  expect(c, `${views} ${n} ${flags}`).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  return c!;
};
const ok = (c: Case) => c.sessions.filter((s) => !s.failed);
const med = (s: Session[], key: keyof Session) => median(s.map((x) => x[key] as number));
const medHeld = (s: Session[], band: 'held_near' | 'held_mid' | 'held_far', key: keyof Held) => median(s.map((x) => x[band][key]));
const middleFx = (s: Session[]) => { const fx = s.map((x) => x.fx).sort((a, b) => a - b); return `${fx[5].toFixed(1)} to ${fx[14].toFixed(1)}`; };
const signed = (v: number, digits: number) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(digits);

/** Rows of the markdown table whose header starts with the given cell. */
function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

const BAND_OF: Record<string, [string, number]> = {
  '0.45 to 0.65 m': ['near-450-650', 20], '0.7 to 1.25 m': ['mid-700-1250', 20], '0.95 to 1.05 m': ['fixed-950-1050', 20],
  '1.4 to 2 m': ['far-1400-2000', 20], '1.4 to 2 m, 40 views': ['far-1400-2000', 40], 'Near, mid and far mixed': ['mixed-near-mid-far', 20],
  '2.2 to 2.8 m': ['very-far-2200-2800', 20], '1.4 to 2 m, board kept in the middle': ['far-middle-1400-2000', 20],
};

describe('the arithmetic table', () => {
  const rows = table('Board at');
  it('six distances from arithmetic.json', () => {
    expect(rows).toHaveLength(arith.rows.length);
    expect(arith.f_px).toBe(1500); expect(arith.square_mm).toBe(30); expect(arith.marker_mm).toBe(22); expect(arith.bits).toBe(8);
    rows.forEach((r, i) => {
      const a = arith.rows[i];
      expect(r[0]).toBe(`${a.z_mm / 1000} m`);
      expect(r[1]).toBe(`${(1500 * 30 / a.z_mm).toFixed(1)} px`);
      expect(r[2]).toBe(`${(1500 * 22 / a.z_mm).toFixed(1)} px`);
      expect(r[3]).toBe((1500 * 22 / a.z_mm / 8).toFixed(1));
      expect(r[4]).toBe(`${Math.round(10 * (1500 * 30 / a.z_mm) / 1280 * 100)} %`);
    });
  });
});

describe('the numbers: one band of distance per session', () => {
  const rows = table('Board distance');
  it('seven rows', () => expect(rows.map((r) => r[0])).toEqual(['0.45 to 0.65 m', '0.7 to 1.25 m', '0.95 to 1.05 m', '1.4 to 2 m', '1.4 to 2 m, 40 views', 'Near, mid and far mixed', '2.2 to 2.8 m']));
  for (const r of rows) {
    it(r[0], () => {
      const [band, n] = BAND_OF[r[0]]; const c = kase(band, n); const s = ok(c);
      if (band === 'mixed-near-mid-far') { expect(r[1]).toBe('—'); expect(r[2]).toBe('—'); }
      else { expect(r[1]).toBe(`${pool.bands[band].square_px_median.toFixed(1)} px`); expect(r[2]).toBe(pool.bands[band].corner_rms_median_px.toFixed(3)); }
      expect(r[3]).toBe(med(s, 'rms').toFixed(3));
      expect(r[4]).toBe(med(s, 'model_worst').toFixed(2));
      if (band === 'very-far-2200-2800') {
        expect(s.length).toBe(20);
        const fx = s.map((x) => x.fx).sort((a, b) => a - b); expect(r[5]).toBe(`${fx[5].toFixed(0)} to ${fx[14].toFixed(0)}`);
        expect(r[6]).toBe(`${signed(medHeld(s, 'held_far', 'dist_pct_median'), 1)} %`);
      } else {
        expect(s.length).toBe(20);
        expect(r[5]).toBe(middleFx(s));
        expect(r[6]).toBe(`${signed(medHeld(s, 'held_far', 'dist_pct_median'), 3)} %`);
      }
    });
  }
  it('text: corners 0.043, 0.082 and 0.211 px; near 0.14, far 3.70, forty far 2.40, ten near 0.24', () => {
    expect(pool.bands['near-450-650'].corner_rms_median_px.toFixed(3)).toBe('0.043');
    expect(pool.bands['mid-700-1250'].corner_rms_median_px.toFixed(3)).toBe('0.082');
    expect(pool.bands['far-1400-2000'].corner_rms_median_px.toFixed(3)).toBe('0.211');
    expect(flat).toContain('0.043 px against 0.082 at 1 m and 0.211 at 1.7 m');
    expect(med(ok(kase('near-450-650')), 'model_worst').toFixed(2)).toBe('0.14');
    expect(med(ok(kase('far-1400-2000')), 'model_worst').toFixed(2)).toBe('3.70');
    expect(med(ok(kase('far-1400-2000', 40)), 'model_worst').toFixed(2)).toBe('2.40');
    expect(med(ok(kase('near-450-650', 10)), 'model_worst').toFixed(2)).toBe('0.24');
    expect(flat).toContain('Forty views brought it to 2.40 px. The near board with ten views was at 0.24 px.');
    expect(Math.round(pool.bands['far-1400-2000'].corner_rms_median_px / pool.bands['near-450-650'].corner_rms_median_px)).toBe(5);
  });
  it('text: 0.60 against 0.72, mixed 0.46; far focal length 1492 to 1500', () => {
    expect(med(ok(kase('mid-700-1250')), 'model_worst').toFixed(2)).toBe('0.60');
    expect(med(ok(kase('fixed-950-1050')), 'model_worst').toFixed(2)).toBe('0.72');
    expect(med(ok(kase('mixed-near-mid-far')), 'model_worst').toFixed(2)).toBe('0.46');
    expect(flat).toContain('0.60 against 0.72 px');
    expect(middleFx(ok(kase('far-1400-2000')))).toMatch(/^149[12]\.\d to 1500\.\d$/);
    expect(flat).toContain('wandered over 1492 to 1500');
  });
  it('text: at 2.2 to 2.8 m, 68 of 400 renders read, a median of 10 corners, RMS 2.6 px', () => {
    const b = pool.bands['very-far-2200-2800'];
    expect(b.tried).toBe(400); expect(b.detected).toBe(68); expect(b.corners_median).toBe(10);
    expect(med(ok(kase('very-far-2200-2800')), 'rms').toFixed(1)).toBe('2.6');
    expect(flat).toContain('Only 68 of 400 renders yielded a board at all, with a median of 10 corners each');
    const fx = ok(kase('very-far-2200-2800')).map((x) => x.fx).sort((a, b) => a - b);
    expect(flat).toContain(`focal lengths from ${fx[5].toFixed(0)} to ${fx[14].toFixed(0)} px`);
  });
});

describe('what it costs at the working distance', () => {
  const rows = table('Calibration from');
  it('six rows', () => expect(rows.map((r) => r[0])).toEqual(['0.45 to 0.65 m', '0.7 to 1.25 m', '1.4 to 2 m', '1.4 to 2 m, 40 views', 'Near, mid and far mixed', '1.4 to 2 m, board kept in the middle']));
  for (const r of rows) {
    it(r[0], () => {
      const [band, n] = BAND_OF[r[0]]; const s = ok(kase(band, n));
      expect(r[1]).toBe(`${medHeld(s, 'held_near', 'pos_mm_median').toFixed(2)} mm`);
      expect(r[2]).toBe(`${medHeld(s, 'held_mid', 'pos_mm_median').toFixed(2)} mm`);
      expect(r[3]).toBe(`${medHeld(s, 'held_far', 'pos_mm_median').toFixed(2)} mm`);
      expect(r[4]).toBe(`${signed(medHeld(s, 'held_far', 'dist_pct_median'), 3)} %`);
      expect(r[5]).toBe(medHeld(s, 'held_far', 'rms').toFixed(3));
    });
  }
  it('text: far 0.29 % short is 10 mm at 1.7 m; near 0.47 mm and 0.004 %; held-out RMS 0.184 and 0.185; middle 3.3 px', () => {
    const far = ok(kase('far-1400-2000')), near = ok(kase('near-450-650')), mid = ok(kase('far-middle-1400-2000'));
    expect(Math.abs(medHeld(far, 'held_far', 'dist_pct_median')).toFixed(2)).toBe('0.29');
    expect(Math.round(medHeld(far, 'held_far', 'pos_mm_median'))).toBe(10);
    expect(medHeld(near, 'held_far', 'pos_mm_median').toFixed(2)).toBe('0.47');
    expect(medHeld(near, 'held_far', 'dist_pct_median').toFixed(3)).toBe('0.004');
    expect(medHeld(near, 'held_far', 'rms').toFixed(3)).toBe('0.184');
    expect(medHeld(far, 'held_far', 'rms').toFixed(3)).toBe('0.185');
    expect(medHeld(mid, 'held_far', 'rms').toFixed(1)).toBe('3.3');
    expect(med(mid, 'model_worst')).toBeGreaterThan(100);
    expect(medHeld(mid, 'held_near', 'pos_mm_median')).toBeGreaterThan(10);
    expect(flat).toContain('0.29 % short, 10 mm at 1.7 m');
    expect(flat).toContain('measured the far views to 0.47 mm and 0.004 %');
    expect(flat).toContain('0.184 px for the near calibration, 0.185 for the far one');
    expect(flat).toContain('the RMS jumped to 3.3 px');
    const fxMid = mid.map((x) => x.fx).sort((a, b) => a - b); expect(`${fxMid[5].toFixed(0)} to ${fxMid[14].toFixed(0)}`).toBe('1497 to 1506');
    expect(flat).toContain('its focal length 1497 to 1506');
  });
});

describe('out of focus', () => {
  const blurRows = (() => { const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith('| Board distance | Blur |')); const out: string[][] = []; for (let j = i + 2; lines[j]?.startsWith('|'); j++) out.push(lines[j].split('|').slice(1, -1).map((c) => c.trim())); return out; })();
  const BLUR: Record<string, string> = { '0.7 to 1.25 m 0.8 px': 'mid-700-1250', '0.7 to 1.25 m 1.5 px': 'mid-blur-1.5', '0.7 to 1.25 m 2 px': 'mid-blur-2', '0.7 to 1.25 m 3 px': 'mid-blur-3', '0.45 to 0.65 m 3 px': 'near-blur-3' };
  it('five rows', () => expect(blurRows).toHaveLength(5));
  for (const r of blurRows) {
    it(`${r[0]} ${r[1]}`, () => {
      const band = BLUR[`${r[0]} ${r[1]}`]; const b = pool.bands[band];
      expect(b, band).toBeDefined();
      expect(+r[1].replace(' px', '')).toBe(b.blur_px);
      expect(r[2]).toBe(`${b.detected} of ${b.tried}`);
      expect(r[3]).toBe(b.corners_median.toFixed(0));
      if (band === 'mid-blur-3') { expect(r[4]).toBe('—'); expect(r[5]).toBe('—'); expect(b.detected).toBeLessThan(20); }
      else { const s = ok(kase(band)); expect(r[4]).toBe(med(s, 'rms').toFixed(3)); expect(r[5]).toBe(med(s, 'model_worst').toFixed(2)); }
    });
  }
  it('text: 39 % lost at 2 px, 98 % at 3 px, 97 % read at 3 px on the near board; markers 33 and 55 px', () => {
    const lost = (b: Band) => Math.round((1 - b.detected / b.tried) * 100);
    expect(lost(pool.bands['mid-blur-2'])).toBe(39); expect(lost(pool.bands['mid-blur-3'])).toBe(98); expect(100 - lost(pool.bands['near-blur-3'])).toBe(97);
    expect(text).toContain('a 2 px blur lost 39 % of the views');
    expect(flat).toContain('rejected 39 % of the views and returned 34 corners instead of 54');
    expect(pool.bands['mid-blur-2'].corners_median).toBe(34); expect(pool.bands['mid-700-1250'].corners_median).toBe(54);
    expect(flat).toContain('97 % of views read at 3 px of blur');
    expect(Math.round(pool.bands['mid-700-1250'].square_px_median * 22 / 30)).toBe(32);
    expect(Math.round(1500 * 22 / 1000)).toBe(33);
    expect(Math.round(pool.bands['near-450-650'].square_px_median * 22 / 30)).toBe(55);
  });
});

describe('the figure', () => {
  const rows = workingDistanceRows(data.cases);
  it('six rows in the order of the constant, RMS and worst error as medians', () => {
    expect(rows.map((r) => r.label)).toEqual(WORKING_DISTANCE_FIGURE_ROWS.map((r) => r.label));
    expect(rows[0].rmsText).toBe('0.045'); expect(rows[0].lensText).toBe('0.14');
    expect(rows[2].lensText).toBe('3.70'); expect(rows[5].lensText).toBe('over 1000');
  });
  it('matches the committed SVG and the alt text', () => {
    const svg = readFileSync('src/assets/guides/working-distance-rms-vs-model-error.svg', 'utf8');
    expect(svg).toBe(workingDistanceFigureSvg(rows));
    const alt = body.match(/!\[([^\]]+)\]\(\.\.\/\.\.\/assets\/guides\/working-distance-rms-vs-model-error\.svg\)/)![1];
    expect(alt).toContain(`RMS ${rows[0].rmsText} to ${Math.max(...rows.map((r) => r.rms)).toFixed(3)} px`);
    for (const r of rows) expect(alt).toContain(r.lensText);
  });
});

describe('the script and its output', () => {
  it('the script in the guide is the file in the experiment folder', () => {
    const file = readFileSync(`${DIR}/distance_check.py`, 'utf8').trim();
    expect(body).toContain('```python\n' + file + '\n```');
  });
  it('the printed output is the saved run, and the text quotes it', () => {
    expect(body).toContain('```text\n' + checkOut + '\n```');
    expect(checkOut).toContain('RMS 0.041 px, fx 1500.0');
    expect(checkOut).toContain('differ by 1.30 px on average and 1.78 px at the worst pixel');
    expect(checkOut).toContain('applied to the working folder: RMS 0.178 px (that folder\'s own calibration: 0.178)');
    expect(checkOut).toContain('applied to the calibration folder: RMS 0.079 px (that folder\'s own calibration: 0.041)');
    expect(flat).toContain('0.178 px, so there is nothing at the far distance it has missed');
    expect(flat).toContain('0.079 px against their own 0.041');
    expect(flat).toContain('the 1.78 px gap is its error');
  });
});

describe('front matter', () => {
  it('title fits, description 120 to 160 characters, date, related guides exist', () => {
    const title = front.match(/^title: "(.*)"$/m)![1]; expect(title.length).toBeLessThanOrEqual(46);
    const desc = front.match(/^description: "(.*)"$/m)![1]; expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect(front).toContain('date: 2026-12-25');
    for (const slug of JSON.parse(front.match(/^related: (\[.*\])$/m)![1]) as string[]) expect(() => readFileSync(`src/content/guides/${slug}.md`)).not.toThrow();
  });
  it('key rule and FAQ quote the saved numbers', () => {
    expect(front).toContain('0.14 px wrong at its worst pixel');
    expect(front).toContain('3.70 px wrong and measured 0.29 % short');
    expect(front).toContain('a 2 px blur lost 39 % of the views');
    expect(data.opencv.startsWith('4.')).toBe(true);
  });
});
