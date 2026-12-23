import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { temperatureFigureSvg, temperatureRows } from './guideFigures';

/**
 * Every number in the temperature guide comes from the saved runs in docs/content/experiments/temperature/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/temperature';
const md = readFileSync('src/content/guides/temperature-calibration-drift.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
const all = md.replace(/\s+/g, ' ');

type Model = [number, number];
type Case = { old: { rms: number; dz_pct_mean: number; model: Model; f_pct_off: number }; touch_up: { rms_all: number; f_pct_off: number; dz_pct_mean: number; model: Model }; recalibrated: { rms: number; f_pct_off: number; model: Model; pp_move_px: number } };
type Session = { cold: { rms: number; fx: number; f_pct_off: number; model: Model }; cases: Record<string, Case> };
const D = JSON.parse(readFileSync(`${DIR}/results/drift.json`, 'utf8')) as {
  sessions: number; views: number; warm_views: number; touch_up_views: number;
  camera: { W: number; H: number; pitch_um: number; F_mm: number; f_px: number; k1: number; z_range_mm: number[]; corner_radius_px: number };
  cases: { name: string; f_pct: number; pp_shift_px: number[] }[]; results: Session[];
};
const B = JSON.parse(readFileSync(`${DIR}/results/board.json`, 'utf8')) as {
  sessions: number; views: number; scales_pct: number[]; cases: { board_larger_pct: number; sessions: { rms: number; f_pct_off: number; dz_pct_mean: number; model: Model }[] }[];
};
const A = JSON.parse(readFileSync(`${DIR}/results/arithmetic.json`, 'utf8')) as {
  dt_k: number; board_mm: number; range_mm: number; rows: { material: string; cte_ppm_per_k: number; pct_per_10k: number; board_mm_per_10k: number; range_mm_at_1m_per_10k: number }[];
  barrel_pct_per_10k: number; barrel_corner_px_per_10k: number;
};
type Frame = { min: number; scale_ppm: number; shift_px: number[]; true_scale_ppm: number; true_shift_px: number[] };
const Wm = JSON.parse(readFileSync(`${DIR}/results/warmup.json`, 'utf8')) as {
  minutes: number; tau_min: number; f_end_pct: number; pp_end_px: number[]; board_distance_mm: number; board_tilt_deg: number; corners: number;
  warmup: Frame[]; steady: Frame[]; scale_fit_error_ppm: { mean: number; std: number; max_abs: number }; steady_scale_ppm: { std: number; max_abs: number };
};
const check = readFileSync(`${DIR}/results/warmup_check.txt`, 'utf8').trim();

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const R = D.results;
const med = (pick: (r: Session) => number) => median(R.map(pick));
const medCase = (name: string, pick: (c: Case) => number) => med((r) => pick(r.cases[name]));
const pct = (v: number, digits: number) => { const t = Math.abs(v).toFixed(digits); return (v < 0 ? '−' : '+') + t + ' %'; };

function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test as described', () => {
  it('camera, board, sessions and views', () => {
    expect(D.sessions).toBe(20); expect(D.views).toBe(20); expect(D.warm_views).toBe(12); expect(D.touch_up_views).toBe(3); expect(R).toHaveLength(20);
    expect(D.camera).toMatchObject({ W: 1280, H: 960, F_mm: 8, k1: -0.1 }); expect(D.camera.pitch_um).toBeCloseTo(3.45, 9);
    expect(flat).toContain(`${D.camera.W} × ${D.camera.H} px with ${D.camera.pitch_um.toFixed(2)} µm pixels behind an ${D.camera.F_mm} mm lens with one radial distortion term, ${D.camera.f_px.toFixed(1)} px of focal length`);
    expect(Math.round((2 * Math.atan(D.camera.W / 2 / D.camera.f_px) * 180) / Math.PI)).toBe(31); expect(flat).toContain('a 31° field');
    expect(D.camera.z_range_mm).toEqual([800, 1250]);
    expect(flat).toContain('calibrated from 20 views with the board 800 to 1250 mm away, tilted 5 to 40°');
    expect(D.cases.map((c) => c.name)).toEqual(['f_0.05', 'f_0.1', 'f_0.25', 'f_0.5', 'f_1', 'pp_2', 'f_0.25_pp_2']);
    expect(D.cases[5].pp_shift_px).toEqual([2, -1.5]);
    expect(flat).toContain('grew by 0.05, 0.1, 0.25, 0.5 or 1 %, or its principal point moved 2 px right and 1.5 px up, or both. Twelve views were taken');
    expect(Math.round(D.camera.corner_radius_px)).toBe(800); expect(flat).toContain('the 800 px from the image center to its corner');
  });
});

describe('the expansion table', () => {
  it('matches arithmetic.json', () => {
    expect(A.dt_k).toBe(10); expect(A.board_mm).toBe(400); expect(A.range_mm).toBe(1000);
    const rows = table('Material');
    expect(rows).toHaveLength(A.rows.length);
    for (const [i, r] of A.rows.entries()) {
      expect(rows[i]).toEqual([r.material, `${r.cte_ppm_per_k} ppm/K`, `${r.pct_per_10k.toFixed(3)} %`, `${r.board_mm_per_10k.toFixed(3)} mm`, `${r.range_mm_at_1m_per_10k.toFixed(2)} mm`]);
      expect(r.pct_per_10k).toBeCloseTo(r.cte_ppm_per_k * A.dt_k * 1e-4, 9);
    }
    const al = A.rows.find((r) => r.material === 'Aluminum alloy')!;
    expect(flat).toContain(`an aluminum barrel grows ${A.barrel_pct_per_10k.toFixed(3)} % per 10 K, which is the same fraction on the focal length and ${A.barrel_corner_px_per_10k.toFixed(2)} px at the image corner`);
    expect(flat).toContain(`${al.pct_per_10k.toFixed(3)} % per 10 K for aluminum`);
    expect(all).toContain(`An aluminum board grows ${al.pct_per_10k.toFixed(3)} % per 10 K, ${al.board_mm_per_10k.toFixed(2)} mm on a 400 mm board`);
    expect(Math.round(2 * al.pct_per_10k * 1000) / 1000).toBeCloseTo(0.046, 3); expect(flat).toContain('20 K away from where it was measured, that is 0.05 %: 0.5 mm at 1 m');
  });
});

describe('the drift table', () => {
  it('matches drift.json', () => {
    const rows = table('Drift since the calibration');
    expect(rows).toHaveLength(D.cases.length);
    const labels = ['Focal length +0.05 %', 'Focal length +0.1 %', 'Focal length +0.25 %', 'Focal length +0.5 %', 'Focal length +1 %', 'Principal point moved 2.5 px', 'Focal length +0.25 % and principal point moved 2.5 px'];
    for (const [i, c] of D.cases.entries()) {
      const n = c.name;
      expect(rows[i]).toEqual([labels[i], medCase(n, (x) => x.old.rms).toFixed(3), pct(medCase(n, (x) => x.old.dz_pct_mean), 2), medCase(n, (x) => x.old.model[0]).toFixed(2),
        medCase(n, (x) => x.old.model[1]).toFixed(2), medCase(n, (x) => x.touch_up.model[1]).toFixed(2), medCase(n, (x) => x.recalibrated.model[1]).toFixed(2)]);
    }
    expect(Math.hypot(...(D.cases[5].pp_shift_px as [number, number]))).toBe(2.5);
    expect(flat).toContain(`The calibration on its own views had an RMS of ${med((r) => r.cold.rms).toFixed(3)} px and was ${med((r) => r.cold.model[1]).toFixed(2)} px wrong at worst`);
  });
  it('the numbers in the text', () => {
    const worst = (n: string) => medCase(n, (x) => x.old.model[1]);
    expect(flat).toContain(`${worst('f_0.1').toFixed(1)} px for 0.1 %, ${worst('f_0.5').toFixed(1)} px for 0.5 %, ${worst('f_1').toFixed(1)} px for 1 %`);
    for (const [n, f] of [['f_0.1', 0.1], ['f_0.5', 0.5], ['f_1', 1]] as const) expect(Math.abs(worst(n) - f * 8)).toBeLessThan(1.0);
    expect(flat).toContain(`It stayed at ${medCase('f_0.5', (x) => x.old.rms).toFixed(3)} px through 0.5 % and rose to ${medCase('f_1', (x) => x.old.rms).toFixed(3)} px at 1 %`);
    expect(Math.round(Math.abs(medCase('f_0.5', (x) => x.old.dz_pct_mean)) * 10)).toBe(5); expect(flat).toContain('5 mm at 1 m for 0.5 %');
    expect(flat).toContain(`The old calibration was ${worst('f_0.05').toFixed(2)} px wrong at worst, a refit from three views ${medCase('f_0.05', (x) => x.touch_up.model[1]).toFixed(2)} px and a recalibration from twelve ${medCase('f_0.05', (x) => x.recalibrated.model[1]).toFixed(2)} px`);
    const repaired = ['f_0.25', 'f_0.5', 'f_1'].flatMap((n) => [medCase(n, (x) => x.touch_up.model[1]), medCase(n, (x) => x.recalibrated.model[1])]);
    expect(Math.min(...repaired)).toBeGreaterThanOrEqual(0.4); expect(Math.max(...repaired)).toBeLessThan(0.65); expect(flat).toContain('brought the model to 0.4 to 0.6 px');
  });
  it('the principal point', () => {
    const shift = Math.hypot(...(D.cases[5].pp_shift_px as [number, number])), deg = (Math.atan(shift / D.camera.f_px) * 180) / Math.PI;
    expect(flat).toContain(`here ${shift} / ${D.camera.f_px.toFixed(1)} rad, ${deg.toFixed(3)}°`);
    expect(flat).toContain(`turned by ${deg.toFixed(3)}°, which moves a point 1 m away sideways by ${(Math.tan((deg * Math.PI) / 180) * 1000).toFixed(2)} mm`);
    expect(flat).toContain(`cost nothing in the table: ${medCase('pp_2', (x) => x.old.model[1]).toFixed(2)} px at worst`);
    const moves = D.cases.filter((c) => c.name.startsWith('f_') && !c.name.includes('pp')).map((c) => medCase(c.name, (x) => x.recalibrated.pp_move_px));
    expect(flat).toContain(`did report the move, ${medCase('pp_2', (x) => x.recalibrated.pp_move_px).toFixed(1)} px against a true ${shift}, but it reported ${Math.min(...moves).toFixed(1)} to ${Math.max(...moves).toFixed(1)} px for the cases where the principal point had not moved`);
  });
});

describe('the board table', () => {
  it('matches board.json', () => {
    expect(B.sessions).toBe(10); expect(B.views).toBe(20); expect(B.scales_pct).toEqual([0, 0.05, 0.2, 1]);
    const rows = table('Board larger than its file says');
    expect(rows).toHaveLength(B.cases.length);
    for (const [i, c] of B.cases.entries()) {
      const m = (f: (s: (typeof c.sessions)[0]) => number) => median(c.sessions.map(f));
      expect(rows[i]).toEqual([`+${c.board_larger_pct} %`, m((s) => s.rms).toFixed(3), pct(m((s) => s.f_pct_off), 3), pct(m((s) => s.dz_pct_mean), 3), m((s) => s.model[1]).toFixed(2)]);
      expect(Math.abs(m((s) => s.f_pct_off))).toBeLessThan(0.03);
      expect(Math.abs(m((s) => s.dz_pct_mean) + c.board_larger_pct)).toBeLessThan(0.02);
    }
  });
});

describe('the warm-up watch', () => {
  it('the run as described and the fit against the truth', () => {
    expect(Wm.minutes).toBe(60); expect(Wm.tau_min).toBe(12); expect(Wm.f_end_pct).toBe(0.3); expect(Wm.pp_end_px).toEqual([1.5, -1]); expect(Wm.corners).toBe(70);
    expect(flat).toContain('the board 1 m away and tilted 15°, one frame a minute for 60 minutes, while the focal length rose by 0.3 % and the principal point moved 1.8 px along a first-order curve with a 12 minute time constant');
    expect(Math.hypot(...(Wm.pp_end_px as [number, number])).toFixed(1)).toBe('1.8');
    expect(flat).toContain(`within ${Math.round(Wm.scale_fit_error_ppm.max_abs)} ppm at every frame, ${Math.round(Wm.scale_fit_error_ppm.std)} ppm on average, from a single ${Wm.corners}-corner board`);
    expect(flat).toContain(`scattered by ${Math.ceil(Wm.steady_scale_ppm.std)} ppm and never left ±${Math.floor(Wm.steady_scale_ppm.max_abs)} ppm`);
    expect(check).toContain('from 27 min on'); expect(all).toContain('after 27 minutes');
    const settled = Wm.warmup.find((f) => f.min === 27)!, final = Wm.warmup[Wm.warmup.length - 1];
    expect(Math.abs(settled.scale_ppm - final.scale_ppm)).toBeLessThan(0.1 * final.scale_ppm);
    expect(Math.abs(Wm.warmup.find((f) => f.min === 26)!.scale_ppm - final.scale_ppm)).toBeGreaterThanOrEqual(0.1 * final.scale_ppm);
  });
  it('the script in the guide is the one in the experiment folder, and its output is printed as saved', () => {
    const script = readFileSync(`${DIR}/warmup_check.py`, 'utf8').trim();
    expect(body).toContain('```python\n' + script + '\n```');
    expect(body).toContain('```text\n' + check + '\n```');
  });
});

describe('the figure and the frontmatter', () => {
  it('the figure is built from the saved sessions', () => {
    const rows = temperatureRows(R);
    expect(rows.map((r) => r.lensText)).toEqual([med((r) => r.cold.model[1]).toFixed(2), ...['f_0.1', 'f_0.25', 'f_0.5', 'f_1'].map((n) => medCase(n, (x) => x.old.model[1]).toFixed(2)), medCase('f_0.5', (x) => x.touch_up.model[1]).toFixed(2)]);
    expect(readFileSync('src/assets/guides/temperature-rms-vs-model-error.svg', 'utf8')).toBe(temperatureFigureSvg(rows));
    for (const r of rows) expect(flat).toContain(r.lensText);
  });
  it('frontmatter', () => {
    const title = front.match(/^title: "(.*)"/m)![1], desc = front.match(/^description: "(.*)"/m)![1];
    expect(title.length).toBeLessThanOrEqual(46); expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect((front.match(/^  - q: /gm) ?? []).length).toBe(5);
  });
});
