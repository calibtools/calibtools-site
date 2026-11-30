import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tofSweepRows, tofSweepFigureSvg } from './guideFigures';

/**
 * The ToF depth camera guide. Every number is recomputed from docs/content/experiments/tof-depth/results/results.json
 * (8 calibrations of 20 rendered views per row, 40 views per reach row, one depth check per calibration and distance);
 * the code in the text is the files that were run and the output is the saved output.
 */
const DIR = 'docs/content/experiments/tof-depth';
const md = readFileSync('src/content/guides/tof-depth-camera-calibration.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
type Cal = { views: number; rms?: number; f_error_pct?: number; fy_over_fx?: number; model_px?: number; corner_px?: number };
type Reach = { marker_px: number; default: { found: number; markers: number }; relaxed: { found: number; markers: number } };
type Check = { distance_mm: number; measured_mm: number; true_mm: number; model_mm: number; noise_mm: number; pose_mm: number } | null;
type Left = { worst_mm: number; rms_mm: number };
const R = JSON.parse(readFileSync(`${DIR}/results/results.json`, 'utf8')) as {
  opencv: string; runs: number; views_per_run: number; views: number;
  intrinsics: Record<string, Cal[]>; reach: Record<string, Reach>;
  sweep: Record<string, { marker_px: number; solved: Check[]; true_camera: Check[] }>;
  mask: { extra_mm: number; white_mm: number; whole_mm: number; white_noise_mm: number; whole_noise_mm: number; dark_noise_mm: number }[];
  correct: { offset_mm: number; scale: number; f_error_pct: number; none: Left; line: Left; table: Left }[];
  cloud: Record<string, number>[];
};
const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const signed = (v: number, d = 1) => { const t = Math.abs(v).toFixed(d); return (v < 0 && +t !== 0 ? '−' : '+') + t; };
const nb = ' ';
const done = (k: string) => R.intrinsics[k].filter((r) => r.rms !== undefined);
const iModel = (k: string) => median(done(k).map((r) => r.model_px!));
const iWorst = (k: string) => Math.max(...done(k).map((r) => r.model_px!));
const iRms = (k: string) => median(done(k).map((r) => r.rms!));
const iViews = (k: string) => median(R.intrinsics[k].map((r) => r.views));
const iFocal = (k: string) => Math.max(...done(k).map((r) => Math.abs(r.f_error_pct!)));
const sweepKeys = Object.keys(R.sweep).sort((a, b) => +a - +b);
const ok = (k: string, which: 'solved' | 'true_camera' = 'solved') => R.sweep[k][which].filter((c): c is NonNullable<Check> => c !== null);
const gap = (c: NonNullable<Check>) => Math.abs(c.measured_mm - c.true_mm);
const upTo25 = sweepKeys.filter((k) => +k <= 2500);
const left = (k: 'none' | 'line' | 'table', f: keyof Left) => median(R.correct.map((r) => r[k][f]));
const cloud = (k: string) => median(R.cloud.map((r) => r[k]));
const mask = (extra: number, k: 'white_mm' | 'whole_mm' | 'white_noise_mm' | 'dark_noise_mm') => median(R.mask.filter((r) => r.extra_mm === extra).map((r) => r[k]));

function tableAfter(marker: string): string[][] {
  const at = body.indexOf(marker);
  if (at < 0) throw new Error(`"${marker}" is not in the guide`);
  const lines = body.slice(at).split('\n');
  const start = lines.findIndex((l) => l.startsWith('|'));
  const out: string[][] = [];
  for (const l of lines.slice(start + 2)) {
    if (!l.startsWith('|')) break;
    out.push(l.split('|').slice(1, -1).map((c) => c.trim()));
  }
  return out;
}
const codeBlocks = [...body.matchAll(/```(python|text)\n([\s\S]*?)\n```/g)].map((m) => ({ lang: m[1], text: m[2] }));
const scriptBody = (file: string) => { const s = readFileSync(`${DIR}/${file}`, 'utf8'); return s.slice(s.indexOf('"""', 3) + 4).trimEnd(); };

describe('ToF guide: the run behind it', () => {
  it('is the run the text describes', () => {
    expect(R.opencv).toBe('5.1.0');
    expect(flat).toContain('8 runs of 20 views at 0.5 to 1.3 m, tilted up to 35°, with OpenCV 5.1.0');
    expect([R.runs, R.views_per_run, R.views]).toEqual([8, 20, 40]);
    for (const rows of Object.values(R.intrinsics)) expect(rows.length).toBe(8);
    for (const r of Object.values(R.sweep)) expect([r.solved.length, r.true_camera.length]).toEqual([8, 8]);
    expect([R.correct.length, R.cloud.length, R.mask.length]).toEqual([8, 8, 16]);
  });
});

describe('ToF guide: intrinsics', () => {
  const cases: [string, string][] = [['Top 8 bits', 'top8'], ['Min to max', 'minmax'], ['Percentile stretch', 'stretch'], ['Stretch, no corner refinement', 'stretch_no_refine'],
    ['Stretch, board near the middle', 'stretch_near_middle'], ['Stretch, a quarter of the light', 'stretch_quarter_light'], ['Stretch, 2 px of lens blur', 'stretch_blur2']];
  it('table', () => {
    expect(Object.keys(R.intrinsics).sort()).toEqual(cases.map((c) => c[1]).sort());
    expect(tableAfter('Seven ways of doing the calibration')).toEqual(cases.map(([label, k]) => [label, iRms(k).toFixed(3), iFocal(k).toFixed(2), iModel(k).toFixed(2)]));
  });
  it('what the text takes from it', () => {
    expect(flat).toContain(`a run used ${iViews('top8').toFixed(0)} of its 20 views in the median, and the worst run had a model error of ${iWorst('top8').toFixed(2)} px`);
    expect(flat).toContain(`were level (${iModel('minmax').toFixed(2)} and ${iModel('stretch').toFixed(2)} px)`);
    expect(flat).toContain(`The model error was ${iModel('stretch_near_middle').toFixed(2)} px against ${iModel('stretch').toFixed(2)} px, with the lowest RMS in the table`);
    for (const [, k] of cases) if (k !== 'stretch_near_middle') expect(iRms(k)).toBeGreaterThan(iRms('stretch_near_middle'));
    expect(flat).toContain(`a run kept ${iViews('stretch_blur2').toFixed(0)} of its 20 views in the median, and only ${done('stretch_blur2').length} of 8 runs had the 8 views`);
    for (const [, k] of cases) if (k !== 'stretch_blur2') expect(done(k).length).toBe(8);
    expect(flat).toContain(`gave a model error of ${iModel('stretch').toFixed(2)} px`);
    expect(flat).toContain(`the model error was ${iModel('stretch_near_middle').toFixed(2)} px, and the RMS was lower (${iRms('stretch_near_middle').toFixed(3)} against ${iRms('stretch').toFixed(3)} px)`);
    expect(flat).toContain(`${iViews('top8').toFixed(0)} of 20 were used, and the worst of 8 runs was ${iWorst('top8').toFixed(2)} px off`);
    expect(front).toContain(`within ${iFocal('stretch').toFixed(2)} % in each of 8 runs`);
    expect(flat).toContain(`it lost ${(20 - iViews('top8')).toFixed(0)} of 20 views in the median and its worst run was ${iWorst('top8').toFixed(2)} px off`);
    expect(flat).toContain(`${iModel('stretch_near_middle').toFixed(2)} px with the board near the middle, ${iModel('stretch').toFixed(2)} px with it moved to the edges`);
  });
  it('how far the markers reach', () => {
    const keys = Object.keys(R.reach).sort((a, b) => +a - +b);
    expect(tableAfter('How far the 60 mm markers reach')).toEqual(keys.map((k) => { const r = R.reach[k];
      return [String(+k / 1000), r.marker_px.toFixed(0), `${r.default.found}${nb}/${nb}${r.default.markers.toFixed(1)}`, `${r.relaxed.found}${nb}/${nb}${r.relaxed.markers.toFixed(1)}`]; }));
    expect(R.reach['1500'].relaxed.found).toBe(40);
    expect(flat).toContain(`every view at 1.5 m and ${R.reach['1750'].relaxed.found} of 40 at 1.75 m. At 2 m nothing helped`);
    expect(R.reach['2000'].relaxed.found + R.reach['2000'].default.found).toBe(0);
    const px = (k: string) => R.reach[k].marker_px.toFixed(0);
    expect(flat).toContain(`${px('1250')} px per marker worked with default settings, ${px('1500')} px lost views, ${px('1750')} px lost all of them`);
    expect([R.reach['1250'].default.found, R.reach['1750'].default.found]).toEqual([40, 0]);
    expect(R.reach['1500'].default.found).toBeLessThan(40);
    expect(front).toContain(`markers ${px('1250')} px wide were all found and markers ${px('1750')} px wide were not found at all`);
    expect(flat).toContain(`${px('1250')} px or more with default detector settings`);
  });
});

describe('ToF guide: the depth check', () => {
  it('sweep table', () => {
    expect(tableAfter('The same check with each of the 8 calibrations')).toEqual(sweepKeys.map((k) => { const c = ok(k);
      return [String(+k / 1000), signed(median(c.map((x) => x.measured_mm))), signed(median(c.map((x) => x.model_mm))), median(c.map((x) => x.noise_mm)).toFixed(1)]; }));
  });
  it('what the text says about it', () => {
    const model = upTo25.map((k) => median(ok(k).map((x) => x.model_mm)));
    const swing = `${Math.min(...model).toFixed(1)} to ${Math.max(...model).toFixed(1)} mm`;
    expect(flat).toContain(`it swings from ${swing} between 0.5 and 2.5 m`);
    const worst = Math.max(...upTo25.flatMap((k) => ok(k).map(gap)));
    expect(flat).toContain(`it stayed within ${worst.toFixed(1)} mm of the true error of the same pixels, while that error swung from ${swing}`);
    const pose = (k: string) => median(ok(k).map((x) => x.pose_mm)).toFixed(1);
    expect(flat).toContain(`It was off by ${pose('500')} mm at 0.5 m and ${pose('2500')} mm at 2.5 m in the median`);
    const ref = Math.max(...upTo25.map((k) => median(ok(k, 'true_camera').map(gap))));
    expect(flat).toContain(`the check was within ${ref.toFixed(1)} mm at every distance up to 2.5 m`);
    expect(flat).toContain(`focal length errors up to ${Math.max(...R.correct.map((r) => Math.abs(r.f_error_pct))).toFixed(2)} %`);
    const far = ok('3000');
    expect(flat).toContain(`were ${R.sweep['3000'].marker_px.toFixed(0)} px wide there, the board was found in ${far.length} of 8 captures, and the worst capture was ${Math.max(...far.map(gap)).toFixed(1)} mm from the truth`);
  });
  it('white areas and noise', () => {
    const whole = (mask(10, 'whole_mm') - mask(0, 'whole_mm')).toFixed(1), white = (mask(10, 'white_mm') - mask(0, 'white_mm')).toFixed(1);
    expect(flat).toContain(`The median over the whole board moved by ${whole} mm, the median over the white areas by ${white} mm`);
    expect(front).toContain(`moved the median over the whole board by ${whole} mm and the median over the white areas by ${white} mm`);
    expect(flat).toContain(`With black squares 10 mm further it moved by ${whole} mm here`);
    expect(flat).toContain(`${mask(0, 'dark_noise_mm').toFixed(1)} mm on the darkest quarter of the board against ${mask(0, 'white_noise_mm').toFixed(1)} mm on the white areas`);
  });
  it('line and table', () => {
    const rows: [string, 'none' | 'line' | 'table'][] = [['None', 'none'], ['Offset and scale (a line)', 'line'], ['Table at 0.25 m steps', 'table']];
    expect(tableAfter('compared the corrected depth with the true distance')).toEqual(rows.map(([l, k]) => [l, left(k, 'worst_mm').toFixed(1), left(k, 'rms_mm').toFixed(1)]));
    expect(flat).toContain(`The worst calibration left ${Math.max(...R.correct.map((r) => r.table.worst_mm)).toFixed(1)} mm with the table`);
    const s = R.correct.map((r) => r.scale);
    expect(flat).toContain(`The fitted scale was ${median(s).toFixed(4)} in the median against the true 1.003`);
    expect(flat).toContain(`the scale ran from ${Math.min(...s).toFixed(4)} to ${Math.max(...s).toFixed(4)}, lowest where the focal length came out longest`);
    const longest = R.correct.reduce((a, b) => (b.f_error_pct > a.f_error_pct ? b : a));
    expect(longest.scale).toBeLessThanOrEqual(Math.min(...s) + 0.00005);
    expect(flat).toContain(`the largest error at nine new distances was ${left('none', 'worst_mm').toFixed(1)} mm. Offset and scale left ${left('line', 'worst_mm').toFixed(1)} mm, a table at 0.25 m steps ${left('table', 'worst_mm').toFixed(1)} mm`);
    expect(front).toContain(`cut a depth error of up to ${left('none', 'worst_mm').toFixed(1)} mm to ${left('table', 'worst_mm').toFixed(1)} mm`);
    expect(flat).toContain(`In our runs the table left ${left('table', 'worst_mm').toFixed(1)} mm there`);
  });
  it('point cloud', () => {
    const rows: [string, string][] = [['Calibrated focal length and distortion', 'calibrated'], ['Calibrated focal length, distortion ignored', 'no_distortion'],
      ['Datasheet focal length (480 px), distortion ignored', 'datasheet_focal'], ['Calibrated model, radial distance treated as Z', 'radial_as_z']];
    expect(tableAfter('## 5. From depth to a point cloud')).toEqual(rows.map(([l, k]) => [l, cloud(k).toFixed(1)]));
    expect(flat).toContain(`The ${cloud('calibrated').toFixed(1)} mm that remains with the calibrated model is noise and mixed pixels: the true camera model gave ${cloud('true_camera').toFixed(1)} mm`);
    expect(flat).toContain(`bent a flat board at 1 m by ${cloud('radial_as_z').toFixed(0)} mm; ignoring the lens distortion bent it by ${cloud('no_distortion').toFixed(1)} mm`);
    expect(front).toContain(`into a ${cloud('radial_as_z').toFixed(0)} mm bowl`);
  });
});

describe('ToF guide: code, figure and form', () => {
  it('the code blocks are the files that were run, with their saved output', () => {
    expect(codeBlocks.map((b) => b.lang)).toEqual(['python', 'text', 'python', 'text']);
    expect(codeBlocks[0].text).toBe(scriptBody('tof_check.py'));
    expect(codeBlocks[1].text).toBe(readFileSync(`${DIR}/results/demo.txt`, 'utf8').trimEnd());
    expect(codeBlocks[2].text).toBe(scriptBody('multipath.py'));
    expect(codeBlocks[3].text).toBe(readFileSync(`${DIR}/results/multipath.txt`, 'utf8').trimEnd());
    expect(readFileSync(`${DIR}/demo.py`, 'utf8')).toContain('from tof_check import calibrate_amplitude, depth_check, apply_table');
    expect(readFileSync(`${DIR}/run.py`, 'utf8')).toContain('from tof_check import depth_check, to_points, apply_table');
    const ten = codeBlocks[3].text.split('\n').find((l) => l.includes('10 % indirect'))!;
    expect(ten).toContain('+9'); expect(ten).toContain('+119');
    expect(front).toContain('9 to 119 mm for 10 % of indirect light at 20 MHz');
  });
  it('the figure is drawn from the saved checks', () => {
    const rows = tofSweepRows(R.sweep);
    expect(rows.map((r) => r.mm)).toEqual(sweepKeys.map(Number));
    rows.forEach((r, i) => { expect(r.measured).toBeCloseTo(median(ok(sweepKeys[i]).map((x) => x.measured_mm)), 9); expect(r.found).toBe(ok(sweepKeys[i]).length); });
    expect(readFileSync('src/assets/guides/tof-depth-error-by-distance.svg', 'utf8')).toBe(tofSweepFigureSvg(rows));
    expect((tofSweepFigureSvg(rows).match(/<circle /g) ?? []).length).toBe(rows.length + 1);
    expect(body.indexOf('tof-depth-error-by-distance.svg')).toBeLessThan(body.indexOf('## The short version'));
  });
  it('says it is a simulation before the first heading and keeps the form', () => {
    expect(body.slice(0, body.indexOf('## '))).toContain('This page is a simulation');
    const title = /title: "(.*)"/.exec(front)![1];
    expect(title.endsWith('?')).toBe(true);
    expect(`${title} · Calib.Tools`.length).toBeLessThanOrEqual(60);
    expect(/description: "(.*)"/.exec(front)![1].length).toBeLessThanOrEqual(160);
    expect(md).not.toContain('—');
    const heads = [...body.matchAll(/^## (.*)$/gm)].map((h) => h[1]);
    expect(heads.indexOf('What this test is not')).toBe(heads.indexOf('What we got wrong') + 1);
    for (const t of [...body.matchAll(/^\|.*\|$/gm)].map((l) => l[0])) expect(t.split('|').length - 2).toBeLessThanOrEqual(4);
    for (const p of body.replace(/```[\s\S]*?```/g, '').split(/\n\s*\n/)) if (!p.trim().startsWith('|') && !p.trim().startsWith('![')) expect(p.trim().length, p.slice(0, 60)).toBeLessThanOrEqual(300);
  });
});
