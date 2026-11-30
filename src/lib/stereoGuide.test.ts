import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stereoFigureRows, stereoDepthFigureSvg, fmtDepthMm, STEREO_FIGURE_CASES, type StereoCase } from './guideFigures';

/**
 * Every number in the stereo guide comes from the saved runs in docs/content/experiments/stereo/.
 * The four tables, the figure and the numbers quoted in the text, the FAQ and the key rule are recomputed here
 * from the per-session results, so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/stereo';
const md = readFileSync('src/content/guides/stereo-camera-calibration.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
const all = md.replace(/\s+/g, ' ');

type Session = { failed?: boolean; rms: number; baseline_err: number; rot_err_deg: number; range_med_1000: number; range_worst_1000: number; range_med_3000: number; range_worst_3000: number; epipolar_held_out: number };
type Case = Omit<StereoCase, 'sessions'> & { name: string; n: number; sessions: Session[] };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; true: { baseline_mm: number; toe_in_deg: number }; held_out_pairs: number; epipolar_true_model: number; cases: Case[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { pairs: Record<string, number>; worst_corner_px: number; share_of_pairs_within_0_3: number; common_corners: { both: number[]; partial: number[] } };
const extra = JSON.parse(readFileSync(`${DIR}/results/extra.json`, 'utf8')) as { outer_band_share: Record<string, { left: number; right: number }>; true_angle_deg: number; hfov_deg: number; mm_per_px_disparity: { '1000': number; '3000': number }; check_script: Record<'20' | '8', { pairs: number; full_range_worst_1m: number; halves_range_worst_1m_max: number }> };

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (name: string) => {
  const c = data.cases.find((x) => x.name === name);
  expect(c, name).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  expect(c!.sessions.every((s) => !s.failed)).toBe(true);
  return c!;
};
const med = (c: Case, key: keyof Session) => median(c.sessions.map((s) => s[key] as number));
const mm = fmtDepthMm;
const signed = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : (v > 0 ? '+' : '') + v.toFixed(2));
const worseThan5 = (c: Case) => `${c.sessions.filter((s) => s.range_worst_1000 > 5).length} of 20`;

/** Rows of the markdown table whose header starts with the given cell. */
function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test setup as the guide describes it', () => {
  it('OpenCV 4.x, 20 sessions, 12 conditions, 60 held-out pairs', () => {
    expect(data.opencv.startsWith('4.')).toBe(true);
    expect(data.cases).toHaveLength(12);
    expect(flat).toContain('under twelve conditions, twenty sessions each');
    expect(data.held_out_pairs).toBe(60);
    expect(flat).toContain('60 spread pairs are never drawn');
  });
  it('pool: 300 spread, 60 middle, 200 partial, 100 at one distance; worst corner 0.68 px; 84 % of pairs within 0.3 px', () => {
    expect(pool.pairs).toEqual({ both: 300, middle: 60, partial: 200, near: 100 });
    expect(flat).toContain('300 "spread" pairs'); expect(flat).toContain('60 "middle" pairs'); expect(flat).toContain('200 "partial" pairs'); expect(flat).toContain('100 pairs at one distance');
    expect(flat).toContain(`the worst corner was ${pool.worst_corner_px.toFixed(2)} px from the truth; in ${Math.round(pool.share_of_pairs_within_0_3 * 100)} % of the pairs every corner was within 0.3 px`);
  });
  it('baseline 120.0 mm, toe-in 1.5°, true angle 1.53°, 46° lenses', () => {
    expect(data.true.baseline_mm.toFixed(1)).toBe('120.0'); expect(data.true.toe_in_deg).toBe(1.5);
    expect(flat).toContain('120.0 mm to the right, toed in 1.5°');
    expect(flat).toContain(`The true baseline is ${data.true.baseline_mm.toFixed(2)} mm and the true angle ${extra.true_angle_deg.toFixed(2)}°`);
    expect(flat).toContain(`A ${data.true.baseline_mm.toFixed(0)} mm baseline with ${extra.hfov_deg.toFixed(0)}° lenses`);
  });
  it('one pixel of disparity is 5.6 mm at 1 m and 50 mm at 3 m; 1 mm at 1 m is 1.5 px', () => {
    expect(flat).toContain(`one pixel of disparity is ${extra.mm_per_px_disparity['1000'].toFixed(1)} mm at 1 m and ${extra.mm_per_px_disparity['3000'].toFixed(0)} mm at 3 m`);
    expect(extra.mm_per_px_disparity['1000']).toBeCloseTo(1000 ** 2 / (1500 * data.true.baseline_mm), 6);
    expect(flat).toContain('1 mm of movement at 1 m is 1.5 px'); expect(1500 / 1000).toBe(1.5);
    expect(flat).toContain('a lens model that is 0.3 px wrong at an image corner is 1.7 mm of depth at 1 m and 15 mm at 3 m');
    expect((0.3 * extra.mm_per_px_disparity['1000']).toFixed(1)).toBe('1.7'); expect((0.3 * extra.mm_per_px_disparity['3000']).toFixed(0)).toBe('15');
  });
});

describe('table: how many pairs', () => {
  const rows = table('Pairs');
  it('5, 10, 20, 40', () => expect(rows.map((r) => +r[0])).toEqual([5, 10, 20, 40]));
  for (const r of rows) {
    it(`${r[0]} pairs`, () => {
      const c = kase(`pairs_${r[0]}`);
      expect(c.n).toBe(+r[0]);
      expect(r.slice(1)).toEqual([med(c, 'rms').toFixed(3), signed(med(c, 'baseline_err')), med(c, 'rot_err_deg').toFixed(2), mm(med(c, 'range_worst_1000')), mm(med(c, 'range_worst_3000')), worseThan5(c), med(c, 'epipolar_held_out').toFixed(2)]);
    });
  }
  it('text: 12 mm with five pairs, 4 mm with ten, 1.8 with twenty, 1.2 with forty; baseline within 0.05 mm from five on', () => {
    expect(mm(med(kase('pairs_5'), 'range_worst_1000'))).toBe('12.1'); expect(Math.round(med(kase('pairs_10'), 'range_worst_1000'))).toBe(4);
    expect(mm(med(kase('pairs_20'), 'range_worst_1000'))).toBe('1.8'); expect(mm(med(kase('pairs_40'), 'range_worst_1000'))).toBe('1.2');
    for (const n of [5, 10, 20, 40]) expect(+Math.abs(med(kase(`pairs_${n}`), 'baseline_err')).toFixed(2)).toBeLessThanOrEqual(0.05);
    expect(flat).toContain('Five pairs gave 12 mm, ten gave 4 mm, forty gave 1.2 mm');
    expect(flat).toContain('0.05 mm on 120 mm with five pairs');
  });
  it('text: RMS 0.10 to 0.12 px in every session that was not moved; the moved board 0.47 and 1.5 px', () => {
    for (const c of data.cases) if (!c.name.startsWith('moved')) { const m = med(c, 'rms'); expect(m).toBeGreaterThanOrEqual(0.10); expect(m).toBeLessThan(0.12); }
    expect(med(kase('moved_1mm'), 'rms').toFixed(2)).toBe('0.47'); expect(med(kase('moved_3mm'), 'rms').toFixed(1)).toBe('1.5');
    expect(flat).toContain('was 0.10 to 0.12 px in every session that was not synchronised wrong');
    expect(flat).toContain('0.47 px for 1 mm, 1.5 px for 3 mm');
  });
});

describe('table: intrinsics refined or fixed', () => {
  const rows = table('Intrinsics');
  const names = ['pairs_20', 'fix_intrinsic_pairs', 'fix_intrinsic_mono'];
  it('three rows', () => expect(rows).toHaveLength(3));
  rows.forEach((r, i) => {
    it(r[0], () => {
      const c = kase(names[i]);
      expect(r.slice(1)).toEqual([med(c, 'rms').toFixed(3), mm(med(c, 'range_worst_1000')), mm(med(c, 'range_med_3000')), mm(med(c, 'range_worst_3000'))]);
    });
  });
  it('text: fixed intrinsics 2.6 against 1.8 mm at 1 m, 36 against 15 mm at 3 m, typical 3 m error five times higher', () => {
    const j = kase('pairs_20'), f = kase('fix_intrinsic_pairs'), m = kase('fix_intrinsic_mono');
    expect(mm(med(f, 'range_worst_1000'))).toBe('2.6'); expect(Math.round(med(f, 'range_worst_3000'))).toBe(36); expect(Math.round(med(j, 'range_worst_3000'))).toBe(15);
    expect(mm(med(m, 'range_worst_1000'))).toBe('3.1');
    expect(med(f, 'range_med_3000') / med(j, 'range_med_3000')).toBeGreaterThanOrEqual(5);
    expect(med(m, 'range_med_3000') / med(j, 'range_med_3000')).toBeGreaterThanOrEqual(5);
    expect(flat).toContain('at 3 m the typical depth error was five times higher');
    expect(flat).toContain('3.1 mm against 1.8 mm at 1 m and five times the typical error at 3 m');
  });
});

describe('table: where the board was', () => {
  const rows = table('Views, 20 pairs each');
  const names = ['pairs_20', 'partial', 'middle', 'one_distance'];
  it('four rows', () => expect(rows).toHaveLength(4));
  rows.forEach((r, i) => {
    it(r[0], () => {
      const c = kase(names[i]);
      expect(r.slice(1)).toEqual([med(c, 'rms').toFixed(3), mm(med(c, 'range_worst_1000')), mm(med(c, 'range_worst_3000')), med(c, 'epipolar_held_out').toFixed(2)]);
    });
  });
  it('text: partial pairs 11 to 50 common corners, 30 typical, 54 for the whole board; a third in the outer band against 6 %', () => {
    expect(pool.common_corners.partial).toEqual([11, 30, 50]); expect(pool.common_corners.both[1]).toBe(54);
    expect(flat).toContain('11 to 50 corners common to both images, 30 on a typical pair, against 54 for the whole board');
    const share = (k: string) => (extra.outer_band_share[k].left + extra.outer_band_share[k].right) / 2;
    expect(share('partial')).toBeGreaterThan(0.3); expect(share('partial')).toBeLessThan(0.37); expect(Math.round(share('both') * 100)).toBe(6);
    expect(flat).toContain('a third of their corners lie in the outer 10 % of the image, where the whole-board pairs put 6 %');
  });
  it('text: middle 123 mm, baseline within 0.11 mm, rows 0.36 against 0.12; one distance 1.9 and 22 mm', () => {
    const m = kase('middle'), o = kase('one_distance'), s = kase('pairs_20');
    expect(mm(med(m, 'range_worst_1000'))).toBe('123'); expect(Math.abs(med(m, 'baseline_err')).toFixed(2)).toBe('0.11');
    expect(med(m, 'epipolar_held_out').toFixed(2)).toBe('0.36'); expect(med(s, 'epipolar_held_out').toFixed(2)).toBe('0.12');
    expect(flat).toContain('a depth error of 123 mm at 1 m. The row check on held-out pairs did show it, 0.36 px against 0.12');
    expect(mm(med(o, 'range_worst_1000'))).toBe('1.9'); expect(Math.round(med(o, 'range_worst_3000'))).toBe(22);
    expect(flat).toContain('1.9 mm at 1 m, same as the spread set, 22 mm at 3 m instead of 15.5');
    expect(data.epipolar_true_model.toFixed(2)).toBe('0.12');
  });
});

describe('table: what the RMS does catch', () => {
  const rows = table('Condition, 20 spread pairs');
  const names = ['square_1pct_large', 'moved_1mm', 'moved_3mm'];
  it('three rows', () => expect(rows).toHaveLength(3));
  rows.forEach((r, i) => {
    it(r[0], () => {
      const c = kase(names[i]);
      expect(r.slice(1)).toEqual([med(c, 'rms').toFixed(3), signed(med(c, 'baseline_err')), mm(med(c, 'range_med_1000')), mm(med(c, 'range_worst_1000')), med(c, 'epipolar_held_out').toFixed(2)]);
    });
  });
  it('text: 1 % square size is 1 % on the baseline and on depth; moved 1 mm costs 13 mm', () => {
    const q = kase('square_1pct_large');
    expect(med(q, 'baseline_err') / data.true.baseline_mm).toBeCloseTo(0.01, 2);
    expect(med(q, 'range_med_1000') / 1000).toBeCloseTo(0.01, 2);
    expect(mm(med(kase('moved_1mm'), 'range_worst_1000'))).toBe('13.0');
    expect(all).toContain('1 % on every distance, 12 mm at 1 m');
    expect(flat).toContain('The board moving 1 mm between the left and right exposure: 13 mm');
  });
});

describe('the reader script and its output', () => {
  const script = readFileSync(`${DIR}/check_stereo.py`, 'utf8').trim();
  const block = (lang: string, n: number) => { const m = [...body.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))]; return m[n][1].trim(); };
  it('the python in the guide is check_stereo.py', () => expect(block('python', 0)).toBe(script));
  it('the two outputs are the saved runs on 20 and on 8 pairs', () => {
    expect(block('text', 0)).toBe(readFileSync(`${DIR}/results/check_stereo_20.txt`, 'utf8').trim());
    expect(block('text', 1)).toBe(readFileSync(`${DIR}/results/check_stereo_8.txt`, 'utf8').trim());
    expect(block('text', 0)).toContain('20 pairs with corners'); expect(block('text', 1)).toContain('8 pairs with corners');
  });
  it('text: halves move depth by 1.2 mm with 20 pairs and 4.6 with 8; against the truth the full set is 2.2 mm off and the worst half 77', () => {
    expect(block('text', 0)).toContain('move by 1.2 mm over most of the image'); expect(block('text', 1)).toContain('move by 4.6 mm over most of the image');
    expect(flat).toContain('by 1.2 mm with 20 pairs and 4.6 mm with 8');
    expect(extra.check_script['20'].full_range_worst_1m.toFixed(1)).toBe('2.2'); expect(extra.check_script['20'].halves_range_worst_1m_max.toFixed(0)).toBe('77');
    expect(flat).toContain('the full 20-pair calibration is 2.2 mm wrong there, and the worst of the ten-pair halves 77 mm');
  });
});

describe('front matter and figure', () => {
  it('title within 46 characters, description 120 to 160', () => {
    const title = front.match(/^title: "(.*)"$/m)![1], desc = front.match(/^description: "(.*)"$/m)![1];
    expect(title.length).toBeLessThanOrEqual(46); expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect(desc).toContain('12 mm with 5 pairs and 1.8 mm with 20'); expect(desc).toContain('cost 13 mm');
  });
  it('key rule and FAQ quote the saved numbers', () => {
    expect(front).toContain('within 2 mm; five pairs gave 12 mm'); expect(front).toContain('right to 0.05 mm from five pairs on');
    expect(front).toContain('the board held in the middle (123 mm)'); expect(front).toContain('moved 1 mm between the two exposures (13 mm');
    expect(front).toContain('1.1 mm against 1.8 mm at 1 m'); expect(front).toContain('2.6 mm at 1 m against 1.8 mm'); expect(front).toContain('36 mm against 15 mm at 3 m');
    expect(front).toContain('0.47 px for 1 mm of movement, 1.5 px for 3 mm'); expect(front).toContain('0.12 px in our good sessions, 0.36 px');
  });
  it('figure rows are the medians of the saved sessions, in the order of the alt text', () => {
    const rows = stereoFigureRows(data.cases);
    expect(rows.map((r) => fmtDepthMm(r.depthMm))).toEqual(['12.1', '4.3', '1.8', '1.2', '1.1', '123', '13.0', '12.2']);
    expect(STEREO_FIGURE_CASES.map(([n]) => n)).toEqual(['pairs_5', 'pairs_10', 'pairs_20', 'pairs_40', 'partial', 'middle', 'moved_1mm', 'square_1pct_large']);
    expect(flat).toContain('5 pairs 12 mm, 20 pairs 1.8 mm, board partly out of frame 1.1 mm, board held in the middle 123 mm, board moved 1 mm between shots 13 mm, squares 1 % too large 12 mm');
    const svg = stereoDepthFigureSvg(rows);
    expect(readFileSync('src/assets/guides/stereo-depth-error-by-session.svg', 'utf8')).toBe(svg);
    for (const r of rows) expect(svg).toContain(`${fmtDepthMm(r.depthMm)} mm`);
  });
});
