import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stereoFisheyeFigureRows, STEREO_FISHEYE_FIGURE_CASES, fmtFisheyeDepthMm } from './guideFigures';

/**
 * Every number in the stereo fisheye guide comes from the saved runs in docs/content/experiments/stereo-fisheye/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/stereo-fisheye';
const md = readFileSync('src/content/guides/stereo-fisheye-calibration.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type Session = {
  failed?: boolean; reason?: string; message?: string; rms: number; pairs_used: number; points_per_pair: number; corners: number; theta_reach_deg: number;
  fx1: number; baseline_err: number; rot_err_deg: number; worst: number; worst_0_45: number; worst_45_65: number; med_45_65: number;
  epipolar_held_out?: number; opencv_rectify_f?: number | null; border_failures?: number[];
};
type Case = { name: string; pool: string; n: number; method?: string; sub?: string; sessions: Session[] };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as {
  opencv: string; sessions: number; true: { baseline_mm: number; fx1: number; fx2: number; toe_in_deg: number }; held_out_pairs: number;
  pairs_with_all_corners: number; bands: string[]; judged_at_mm: number; judged_to_deg: number; epipolar_true_model: number; cases: Case[];
};
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as {
  image: number[]; f_px: number[]; fov_h_deg: number; baseline_mm: number; toe_in_deg: number; z_range_mm: number[]; pairs: Record<string, number>;
  worst_corner_px: number; share_of_pairs_within_0_5: number; common_corners: Record<string, number[]>; pairs_with_all_corners: Record<string, number>; theta_max_deg: Record<string, number>;
};
type RectRow = { how: string; balance?: number; keep_deg?: number; f_new: number; edge_deg?: number; valid_share?: number; centre_px_per_deg?: number };
const rect = JSON.parse(readFileSync(`${DIR}/results/rectify.json`, 'utf8')) as {
  image_edge_deg: number; fisheye_centre_px_per_deg: number; zero_f_sessions: number; border_failure_sessions: number; usable_sessions: number; sessions: number;
  rows: RectRow[]; per_session: { f_new: number; cx: number; valid_share: number }[];
};
const check = readFileSync(`${DIR}/results/check_stereo_fisheye.txt`, 'utf8').trim();

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (name: string) => {
  const c = data.cases.find((x) => x.name === name);
  expect(c, name).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  expect(c!.sessions.every((s) => !s.failed), `${name}: no failed session`).toBe(true);
  return c!;
};
const med = (c: Case, key: keyof Session) => median(c.sessions.map((s) => s[key] as number));
const signed = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
const mm = (v: number) => v.toFixed(1);

function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((s) => s.trim()));
  return rows;
}

describe('stereo fisheye guide: the test as described', () => {
  it('cameras, board, pool', () => {
    expect(pool.image).toEqual([1280, 960]); expect(pool.f_px).toEqual([480, 476]); expect(Math.round(pool.fov_h_deg)).toBe(167);
    expect(flat).toContain('focal lengths 480 and 476 px'); expect(flat).toContain('167° across the image');
    expect(flat).toContain(`${pool.baseline_mm.toFixed(1)} mm to the right, toed in ${pool.toe_in_deg}°`);
    expect(pool.z_range_mm).toEqual([300, 600]); expect(flat).toContain('300 to 600 mm from the left camera');
    expect(pool.pairs).toEqual({ both: 300, middle: 60, partial: 150, near: 100 });
    expect(flat).toContain('300 "spread" pairs'); expect(flat).toContain('60 "middle" pairs'); expect(flat).toContain('150 "partial" pairs'); expect(flat).toContain('100 pairs at one distance, 420 to 480 mm');
    expect(flat).toContain(`the worst corner was ${pool.worst_corner_px.toFixed(2)} px from the truth`);
    expect(flat).toContain(`in ${Math.round(pool.share_of_pairs_within_0_5 * 100)} % of the pairs every corner was within 0.5 px`);
    expect(flat).toContain(`${pool.common_corners.both[1]} corners in common at the median and ${pool.common_corners.both[0]} at the least`);
    expect(flat).toContain(`${pool.pairs_with_all_corners.both} of the 300 spread pairs had every corner in both images`);
    expect(data.opencv.startsWith('4.')).toBe(true); expect(flat).toContain('in OpenCV 4.14');
    expect(data.sessions).toBe(20); expect(data.held_out_pairs).toBe(60); expect(flat).toContain('60 spread pairs are never drawn');
    expect(data.judged_at_mm).toBe(1000); expect(data.judged_to_deg).toBe(65); expect(data.bands).toEqual(['0-45', '45-65']);
    expect(data.cases).toHaveLength(17); expect(flat).toContain('calibrated the pair 340 times');
  });
  it('the scale sentence: one pixel of disparity is 17 mm at 1 m, 0.025° is 0.2 px', () => {
    const theta = Math.atan(pool.baseline_mm / 1000), disparityPx = 2 * 480 * Math.sin(theta / 2);
    expect(Math.round(1000 / disparityPx)).toBe(17);
    expect(flat).toContain('one pixel of disparity is 17 mm at 1 m');
    expect((0.025 * rect.fisheye_centre_px_per_deg).toFixed(1)).toBe('0.2'); expect(flat).toContain('An error of 0.025° in the angle between the cameras is 0.2 px there');
  });
  it('the corners reached 61 to 69° in the spread sessions', () => {
    const reach = [5, 10, 20, 40].map((n) => Math.round(med(kase(`pairs_${n}`), 'theta_reach_deg')));
    expect(Math.min(...reach)).toBe(61); expect(Math.max(...reach)).toBe(69);
    expect(flat).toContain('the corners reached 61 to 69° in the spread sessions');
  });
  it('the pairs handed over as they came all stopped with the assertion', () => {
    const c = data.cases.find((x) => x.name === 'varying_counts')!;
    expect(c.sessions.every((s) => s.failed && s.reason === 'assertion' && /fixedSize/.test(s.message ?? ''))).toBe(true);
    expect(flat).toContain('all 20 sessions that handed over the pairs as they came stopped with `!fixedSize()` from `matrix_wrap.cpp`');
  });
});

describe('table: the same number of points in every pair', () => {
  const rows = table('How the counts were made equal');
  const expectRow = (label: string, name: string) => {
    const r = rows.find((x) => x[0] === label); expect(r, label).toBeDefined();
    const c = kase(name);
    expect(r!.slice(1)).toEqual([String(Math.round(med(c, 'points_per_pair'))), String(Math.round(med(c, 'pairs_used'))), med(c, 'rms').toFixed(3), med(c, 'rot_err_deg').toFixed(3), mm(med(c, 'worst_0_45')), mm(med(c, 'worst_45_65'))]);
    return c;
  };
  it('four rows', () => {
    expect(rows).toHaveLength(4);
    expectRow('Smallest common count, picked evenly along the board', 'pairs_20');
    expectRow('Smallest common count, the first corners by ID', 'first_n');
    expectRow('30 points per pair, pairs with fewer dropped', 'drop_below_30');
    const all = expectRow('Only pairs in which both cameras found every corner', 'all_corners_only');
    expect(all.pool).toBe('full'); expect(data.pairs_with_all_corners).toBeGreaterThanOrEqual(20);
    expect(Math.round(med(all, 'theta_reach_deg'))).toBe(62); expect(Math.round(med(kase('pairs_20'), 'theta_reach_deg'))).toBe(66);
    expect(flat).toContain('62° reach against 66°');
    expect(flat).toContain(`${mm(med(kase('pairs_20'), 'worst_0_45'))} against ${mm(med(kase('first_n'), 'worst_0_45'))} mm, because the first corners by ID`);
  });
});

describe('table: how many pairs', () => {
  const rows = table('Pairs');
  it('5, 10, 20, 40', () => expect(rows.map((r) => +r[0])).toEqual([5, 10, 20, 40]));
  for (const r of rows) {
    it(`${r[0]} pairs`, () => {
      const c = kase(`pairs_${r[0]}`);
      expect(c.n).toBe(+r[0]);
      expect(r.slice(1)).toEqual([String(Math.round(med(c, 'points_per_pair'))), `${Math.round(med(c, 'theta_reach_deg'))}°`, med(c, 'rms').toFixed(3), signed(med(c, 'baseline_err')), med(c, 'rot_err_deg').toFixed(3), mm(med(c, 'worst_0_45')), mm(med(c, 'worst_45_65')), med(c, 'epipolar_held_out').toFixed(3)]);
    });
  }
  it('the floor of the row check and the text', () => {
    expect(flat).toContain(`Through the true lenses fitted to OpenCV's four-term form it is ${data.epipolar_true_model.toFixed(3)} px`);
    for (const n of [20, 40]) expect(Math.abs(med(kase(`pairs_${n}`), 'epipolar_held_out') - data.epipolar_true_model)).toBeLessThan(0.01);
    expect([5, 10, 20, 40].every((n) => Math.abs(med(kase(`pairs_${n}`), 'baseline_err')) <= 0.05)).toBe(true);
    expect(flat).toContain('The baseline was right to 0.05 mm from five pairs on');
    const c5 = kase('pairs_5'), c20 = kase('pairs_20'), c40 = kase('pairs_40');
    expect(flat).toContain(`within ${mm(med(c20, 'worst_0_45'))} mm out to 45° off axis and ${Math.round(med(c20, 'worst_45_65'))} mm out to 65°. Five pairs gave ${mm(med(c5, 'worst_0_45'))} and ${Math.round(med(c5, 'worst_45_65'))} mm, forty gave ${mm(med(c40, 'worst_0_45'))} and ${mm(med(c40, 'worst_45_65'))} mm`);
    expect(flat).toContain(`so 40 pairs kept ${Math.round(med(c40, 'points_per_pair'))} points each`);
  });
});

describe('table: fixing or refining the intrinsics', () => {
  const rows = table('Intrinsics in the stereo step');
  const expectRow = (label: string, name: string, rowsCol: (c: Case) => string) => {
    const r = rows.find((x) => x[0] === label); expect(r, label).toBeDefined();
    const c = kase(name);
    expect(r!.slice(1)).toEqual([med(c, 'rms').toFixed(3), med(c, 'rot_err_deg').toFixed(3), mm(med(c, 'worst_0_45')), mm(med(c, 'worst_45_65')), rowsCol(c)]);
    return c;
  };
  const epi = (c: Case) => med(c, 'epipolar_held_out').toFixed(3);
  it('five rows', () => {
    expect(rows).toHaveLength(5);
    const joint = expectRow('Refined, with the mono result as the guess', 'pairs_20', epi);
    const fixed = expectRow('Fixed to the mono result (CALIB_FIX_INTRINSIC)', 'fix_intrinsic', epi);
    const norm = expectRow('Fixed; R and T from cv2.stereoCalibrate on undistorted points', 'normalised_pinhole', epi);
    const norec = expectRow('Refined, without CALIB_RECOMPUTE_EXTRINSIC', 'no_recompute', epi);
    const pin = expectRow('cv2.stereoCalibrate with the 5-term model', 'pinhole_model', () => 'not rectified');
    expect(flat).toContain(`${mm(med(joint, 'worst_0_45'))} mm against ${mm(med(fixed, 'worst_0_45'))}, and ${med(joint, 'rot_err_deg').toFixed(3)}° against ${med(fixed, 'rot_err_deg').toFixed(3)}° on the angle`);
    expect(flat).toContain(`${mm(med(norm, 'worst_0_45'))} against ${mm(med(fixed, 'worst_0_45'))} mm`);
    expect(flat).toContain(`${mm(med(norec, 'worst_0_45'))} against ${mm(med(joint, 'worst_0_45'))} mm, because the intrinsics it starts from`);
    expect(flat).toContain(`the baseline came out ${med(pin, 'baseline_err').toFixed(1)} mm long, the angle ${med(pin, 'rot_err_deg').toFixed(1)}° wrong`);
    expect(med(pin, 'worst_0_45')).toBeGreaterThan(250); expect(med(pin, 'worst_0_45')).toBeLessThan(275);
    expect(front).toContain(`a depth 1 m away that was ${Math.round(med(pin, 'worst_0_45'))} mm off at worst within 45°`);
  });
});

describe('table: where the board was', () => {
  const rows = table('Pairs | Corners reached');
  const expectRow = (label: string, name: string) => {
    const r = rows.find((x) => x[0] === label); expect(r, label).toBeDefined();
    const c = kase(name);
    expect(r!.slice(1)).toEqual([`${Math.round(med(c, 'theta_reach_deg'))}°`, med(c, 'rms').toFixed(3), med(c, 'rot_err_deg').toFixed(3), mm(med(c, 'worst_0_45')), mm(med(c, 'worst_45_65')), med(c, 'epipolar_held_out').toFixed(3)]);
    return c;
  };
  it('six rows', () => {
    expect(rows).toHaveLength(6);
    const spread = expectRow('20, spread over both images', 'pairs_20');
    const middle = expectRow('20, board held in the middle', 'middle');
    const partial = expectRow('20, board partly out of frame', 'partial');
    const one = expectRow('20, at one distance', 'one_distance');
    const m1 = expectRow('20, board moved 1 mm between shots', 'moved_1mm');
    const m3 = expectRow('20, board moved 3 mm between shots', 'moved_3mm');
    expect(med(middle, 'worst_45_65')).toBeGreaterThan(6000); expect(med(middle, 'rms')).toBeLessThan(med(spread, 'rms'));
    expect(flat).toContain(`The held-out rows say it, ${med(middle, 'epipolar_held_out').toFixed(1)} px against ${med(spread, 'epipolar_held_out').toFixed(2)}`);
    expect(flat).toContain(`${mm(med(partial, 'worst_0_45'))} mm within 45°`);
    expect(Math.round(med(partial, 'points_per_pair'))).toBe(13); expect(pool.common_corners.partial[1]).toBe(25);
    expect(flat).toContain(`had ${Math.round(med(partial, 'points_per_pair'))} common corners per pair after the cut against ${Math.round(med(spread, 'points_per_pair'))}, from 25 at the median before it`);
    expect(flat).toContain(`left the far band at ${Math.round(med(one, 'worst_45_65'))} mm and the baseline ${med(one, 'baseline_err').toFixed(2)} mm long`);
    expect(flat).toContain(`cost ${Math.round(med(m1, 'worst_0_45'))} mm within 45°, and the RMS shows it: ${med(m1, 'rms').toFixed(3)} px against 0.19. At 3 mm, ${med(m3, 'rms').toFixed(2)} px and ${Math.round(med(m3, 'worst_0_45'))} mm`);
  });
});

describe('rectification', () => {
  it('the failures and the counts', () => {
    const c = kase('pairs_20');
    const zero = c.sessions.filter((s) => s.opencv_rectify_f == null || s.opencv_rectify_f! < 1).length;
    expect(zero).toBe(rect.zero_f_sessions); expect(rect.zero_f_sessions).toBe(5); expect(rect.border_failure_sessions).toBe(5);
    expect(rect.usable_sessions).toBe(14); expect(rect.sessions).toBe(20);
    const badCx = rect.per_session.filter((p) => p.f_new >= 1 && p.valid_share < 0.9);
    expect(badCx).toHaveLength(1); expect(Math.round(Math.abs(badCx[0].cx) / 100) * 100).toBe(9600);
    expect(flat).toContain('In 5 of 20 twenty-pair sessions `undistortPoints` did not converge');
    expect(flat).toContain('the principal point landed 9600 px outside the frame. 14 of 20 sessions gave a rectified image that was filled');
    expect(Math.round(rect.image_edge_deg)).toBe(84); expect(flat).toContain('On this lens the border is 84° off axis');
    expect(Math.round(pool.theta_max_deg.both)).toBe(73); expect(flat).toContain('no corner went past 72°');
  });
  it('the table', () => {
    const rows = table('Projection');
    expect(rows).toHaveLength(6);
    const labels = ['OpenCV, balance 0', 'OpenCV, balance 0.5', 'OpenCV, balance 1', 'By hand, keep 45°', 'By hand, keep 60°', 'By hand, keep 70°'];
    rows.forEach((r, i) => {
      const d = rect.rows[i];
      expect(r[0]).toBe(labels[i]);
      if (d.how === 'opencv') expect(d.balance).toBe([0, 0.5, 1][i]); else expect(d.keep_deg).toBe([45, 60, 70][i - 3]);
      expect(r.slice(1)).toEqual([d.f_new.toFixed(1), `${Math.round(d.edge_deg!)}°`, `${Math.round(d.valid_share! * 100)} %`, d.centre_px_per_deg!.toFixed(1)]);
    });
    expect(flat).toContain(`The fisheye image has ${rect.fisheye_centre_px_per_deg.toFixed(1)} px per degree in the middle`);
    expect(flat).toContain(`OpenCV's balance 0 keeps ${Math.round(rect.rows[0].edge_deg!)}° either side at ${rect.rows[0].centre_px_per_deg!.toFixed(1)} px per degree`);
    expect(Math.abs(rect.rows[4].f_new - 640 / Math.tan(Math.PI / 3))).toBeLessThan(0.01);
  });
});

describe('the figure', () => {
  it('nine rows from the saved sessions, numbers as the alt text says', () => {
    const rows = stereoFisheyeFigureRows(data.cases);
    expect(rows).toHaveLength(STEREO_FISHEYE_FIGURE_CASES.length);
    const by = Object.fromEntries(STEREO_FISHEYE_FIGURE_CASES.map(([name], i) => [name, rows[i].depthMm]));
    for (const [name, v] of Object.entries(by)) expect(v).toBe(med(kase(name), 'worst'));
    const alt = body.match(/!\[([^\]]+)\]\(\.\.\/\.\.\/assets\/guides\/stereo-fisheye-depth-error-by-session\.svg\)/)![1];
    expect(alt).toContain(`5 pairs ${fmtFisheyeDepthMm(by.pairs_5)} mm`); expect(alt).toContain(`20 pairs ${fmtFisheyeDepthMm(by.pairs_20)} mm`); expect(alt).toContain(`40 pairs ${fmtFisheyeDepthMm(by.pairs_40)} mm`);
    expect(alt).toContain(`board held in the middle ${fmtFisheyeDepthMm(by.middle)} mm`); expect(alt).toContain(`board moved 1 mm ${fmtFisheyeDepthMm(by.moved_1mm)} mm`); expect(alt).toContain(`5-term model ${fmtFisheyeDepthMm(by.pinhole_model)} mm`);
    const svg = readFileSync('src/assets/guides/stereo-fisheye-depth-error-by-session.svg', 'utf8');
    for (const r of rows) expect(svg).toContain(`${fmtFisheyeDepthMm(r.depthMm)} mm`);
  });
});

describe('the check script and its output', () => {
  it('the script in the guide is the file in the experiment folder', () => {
    const script = readFileSync(`${DIR}/check_stereo_fisheye.py`, 'utf8').trim();
    const m = body.match(/```python\n([\s\S]*?)```/); expect(m).not.toBeNull();
    expect(m![1].trim()).toBe(script);
  });
  it('the output in the guide is the saved output', () => {
    const m = body.match(/```text\n([\s\S]*?)```/); expect(m).not.toBeNull();
    expect(m![1].trim()).toBe(check);
    expect(check).toContain('15 to calibrate, 5 held out'); expect(check).toContain('12 kept in every pair');
    expect(check).toContain('returned a focal length below 1 px');
    const base = +check.match(/baseline ([\d.]+) mm/)![1], ang = +check.match(/optical axes ([\d.]+) deg/)![1];
    expect(Math.abs(base - data.true.baseline_mm)).toBeLessThan(0.05);
    const trueAngle = Math.round(Math.acos(Math.cos(data.true.toe_in_deg * Math.PI / 180)) * 180 / Math.PI * 100) / 100;
    expect(Math.abs(ang - trueAngle)).toBeLessThan(0.05);
    expect(flat).toContain(`The true baseline is ${data.true.baseline_mm.toFixed(2)} mm and the true angle ${trueAngle.toFixed(2)}°`);
    expect(check).toContain('60 to 75 deg:     8 corners'); expect(flat).toContain('eight corners between 60 and 75°');
  });
});

describe('frontmatter', () => {
  it('title, description and key numbers', () => {
    const title = front.match(/^title: "(.*)"/m)![1], desc = front.match(/^description: "(.*)"/m)![1];
    expect(title.length).toBeLessThanOrEqual(46); expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    const c20 = kase('pairs_20'), c5 = kase('pairs_5'), fixed = kase('fix_intrinsic');
    expect(front).toContain(`within ${mm(med(c20, 'worst_0_45'))} mm out to 45° off axis; 5 pairs gave ${mm(med(c5, 'worst_0_45'))} mm`);
    expect(front).toContain(`(${mm(med(c20, 'worst_0_45'))} against ${mm(med(fixed, 'worst_0_45'))} mm)`);
    expect(front).toContain(`returned a focal length of 0.001 px in ${rect.zero_f_sessions} of 20 sessions`);
    expect((front.match(/^  - q: /gm) || []).length).toBe(5);
  });
});
