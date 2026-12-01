import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { lineScanStripFigureSvg, type LineScanStripResiduals } from './guideFigures';

/**
 * The line-scan camera guide. Every number is recomputed from docs/content/experiments/line-scan/results/results.json
 * (8 rendered scans or strip captures per row); the code in the text is the file that was run and the output is its saved output.
 */
const DIR = 'docs/content/experiments/line-scan';
const md = readFileSync('src/content/guides/line-scan-camera-calibration.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
type Scan = { found: boolean; corner_mean_px: number; corner_max_px: number; mm_per_px: number; mm_per_line: number; skew_deg: number; rms_mm: number; max_mm: number; motion_swing_mm?: number };
type Term = { rms_mm: number; max_mm: number; parameters: number };
type Base = Scan & { terms: Record<string, Term>; fixed_p: Record<string, { rms_mm: number; max_mm: number }>; f0: Record<string, { mm_per_px: number; rms_mm: number }>;
  metric?: { across_mm: number; across_spread_mm: number; along_mm: number; along_spread_mm: number; angle_deg: number } };
type StripRun = { lines: number; linear: StripFit; projective: StripFit; full: StripFit; px_per_pitch: { left: number; centre: number; right: number } };
type StripFit = { rms_mm: number; max_mm: number; mm_per_px: number };
const R = JSON.parse(readFileSync(`${DIR}/results/results.json`, 'utf8')) as {
  opencv: string; scans_per_row: number;
  truth: { mm_per_px: number; mm_per_line: number; skew_deg: number; field_mm: number; scale_ends: number[] };
  base: Base[]; 'rate_0.2': Scan[]; 'rate_0.05': Scan[]; angle_0: Scan[]; angle_15: Scan[]; ripple: Scan[]; jitter: Scan[];
  height: { belt: Scan; raised: Scan; width_mm: number; length_mm: number; true_width_mm: number; true_length_mm: number }[];
  strip: { runs: StripRun[]; tilted: { rms_mm: number; mm_per_px: number }[]; few_frames: { hysteresis: { lines: number; rms_mm: number }; plain: { lines: number; rms_mm: number } }[]; first_run_residuals_mm: LineScanStripResiduals };
  normalize: { plain_px: number; found: boolean; normalize_px: number | null }[];
};
const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const T = R.truth, N = R.scans_per_row;
const g = (rows: Scan[], k: keyof Scan) => median(rows.map((r) => r[k] as number));
const strip = (t: 'linear' | 'projective' | 'full', k: keyof StripFit) => median(R.strip.runs.map((r) => r[t][k]));
const term = (k: string, f: 'rms_mm' | 'max_mm') => median(R.base.map((r) => r.terms[k][f]));
const fixed = (e: string, f: 'rms_mm' | 'max_mm') => median(R.base.map((r) => r.fixed_p[e][f]));
const pitch = (k: 'left' | 'right') => median(R.strip.runs.map((r) => r.px_per_pitch[k]));
const H = R.height, hm = (f: 'width_mm' | 'length_mm') => median(H.map((r) => r[f]));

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

describe('line-scan guide: the run behind it', () => {
  it('is the run the text describes', () => {
    expect(R.opencv).toBe('5.1.0');
    expect(flat).toContain('`findChessboardCornersSB` in OpenCV 5.1.0');
    expect(N).toBe(8);
    for (const rows of [R.base, R['rate_0.2'], R['rate_0.05'], R.angle_0, R.angle_15, R.ripple, R.jitter, R.height, R.strip.runs, R.normalize]) expect(rows.length).toBe(8);
    for (const rows of [R.base, R['rate_0.2'], R['rate_0.05'], R.angle_0, R.angle_15, R.ripple, R.jitter]) expect(rows.every((r) => r.found)).toBe(true);
    expect(flat).toContain(`${T.mm_per_px.toFixed(4)} mm per pixel at the center, ${T.field_mm.toFixed(0)} mm across`);
  });
});

describe('line-scan guide: along the line', () => {
  it('strip table', () => {
    const rows: [string, 'linear' | 'projective' | 'full'][] = [['One scale', 'linear'], ['Scale and keystone', 'projective'], ['Scale, keystone, k1 and k2', 'full']];
    expect(tableAfter('The three models on the strip')).toEqual(rows.map(([l, t]) => [l, strip(t, 'rms_mm').toFixed(3), strip(t, 'max_mm').toFixed(3), strip(t, 'mm_per_px').toFixed(4)]));
  });
  it('what the text says about the strip', () => {
    const three = `${strip('linear', 'max_mm').toFixed(2)} mm`;
    expect(flat).toContain(`One scale left ${three} at worst across the 400 mm line. Adding keystone left ${strip('projective', 'max_mm').toFixed(2)} mm. Adding two distortion terms left ${strip('full', 'max_mm').toFixed(3)} mm`);
    expect(front).toContain(`one scale left ${three} of error across a 400 mm line, a keystone term ${strip('projective', 'max_mm').toFixed(2)} mm, and keystone with distortion ${strip('full', 'max_mm').toFixed(3)} mm`);
    expect(flat).toContain(`${median(R.strip.runs.map((r) => r.lines)).toFixed(0)} lines at a 4 mm pitch gave the scale at the center to ${strip('full', 'mm_per_px').toFixed(5)} mm per pixel for a true ${T.mm_per_px.toFixed(5)}`);
    const ends = [...T.scale_ends].sort((a, b) => a - b);
    expect(flat).toContain(`One scale is ${((strip('linear', 'mm_per_px') / T.mm_per_px - 1) * 100).toFixed(1)} % off, because it averages a line whose scale runs from ${ends[0].toFixed(4)} mm at one end to ${ends[1].toFixed(4)} mm at the other`);
    expect(flat).toContain(`the 4 mm pitch covered ${pitch('left').toFixed(1)} px at one end of the line and ${pitch('right').toFixed(1)} px at the other`);
    expect(flat).toContain(`ours was ${pitch('left').toFixed(1)} against ${pitch('right').toFixed(1)} px for a 3° tilt`);
    const tilted = median(R.strip.tilted.map((r) => r.mm_per_px));
    expect(flat).toContain(`At 2° to it the fit returned ${tilted.toFixed(5)} mm per pixel, ${((tilted / strip('full', 'mm_per_px') - 1) * 100).toFixed(2)} % more, with the same residual`);
    expect(Math.abs(median(R.strip.tilted.map((r) => r.rms_mm)) - strip('full', 'rms_mm'))).toBeLessThan(0.001);
    expect(new Set(R.strip.few_frames.flatMap((r) => [r.plain.lines, r.hysteresis.lines])).size).toBe(1);
    expect(flat).toContain(`both gave ${R.strip.few_frames[0].plain.lines} lines and the same residual`);
    for (const r of R.strip.few_frames) expect(Math.abs(r.plain.rms_mm - r.hysteresis.rms_mm)).toBeLessThan(0.001);
    const f0 = ['3000', '8000'].map((f) => median(R.base.map((r) => r.f0[f].mm_per_px)).toFixed(5));
    expect(f0[0]).toBe(f0[1]);
    expect(flat).toContain(`gave the same ${f0[0]} mm per pixel and the same residual`);
    for (const r of R.base) for (const f of ['3000', '8000']) expect(Math.abs(r.f0[f].rms_mm - r.rms_mm)).toBeLessThan(1e-4);
  });
});

describe('line-scan guide: the scanned board', () => {
  it('detection, rates and board angle', () => {
    expect(flat).toContain(`the corners were ${g(R.base, 'corner_mean_px').toFixed(3)} px from their true places on average, ${Math.max(...R.base.map((r) => r.corner_max_px)).toFixed(2)} px at worst`);
    const norm = median(R.normalize.map((r) => r.normalize_px!)).toFixed(3);
    expect(flat).toContain(`With \`CALIB_CB_NORMALIZE_IMAGE\` the same 8 scans gave ${norm} px`);
    expect(flat).toContain(`put the corners ${norm} px off, against ${median(R.normalize.map((r) => r.plain_px)).toFixed(3)} px without it`);
    const rate: [string, string, Scan[]][] = [['100', '2 × wider than tall', R['rate_0.2']], ['200', 'close to square', R.base], ['400', '2 × taller than wide', R['rate_0.05']]];
    expect(tableAfter('The same board at three encoder settings')).toEqual(rate.map(([n, shape, rows]) => [n, shape, g(rows, 'mm_per_line').toFixed(5), g(rows, 'rms_mm').toFixed(4)]));
    for (const [, , rows] of rate) for (const r of rows) expect(r.mm_per_line.toFixed(5)).toBe(g(rows, 'mm_per_line').toFixed(5));
    expect(front).toContain(`it found 0.2, 0.1 and 0.05 mm per line to five digits in every one of ${N} scans`);
    const skew = (rows: Scan[]) => { const s = g(rows, 'skew_deg'); return (s >= 0 ? '+' : '−') + Math.abs(s).toFixed(3); };
    const angle: [string, Scan[]][] = [['0°', R.angle_0], ['4°', R.base], ['15°', R.angle_15]];
    expect(tableAfter('How the board lies on the belt')).toEqual(angle.map(([a, rows]) => [a, g(rows, 'corner_mean_px').toFixed(3), g(rows, 'rms_mm').toFixed(4), skew(rows)]));
    expect(flat).toContain(`the corners were ${(g(R.angle_0, 'corner_mean_px') / g(R.base, 'corner_mean_px')).toFixed(1)} times further off`);
    for (const rows of [R.angle_0, R.base, R.angle_15]) for (const r of rows) expect(r.skew_deg.toFixed(2)).toBe('1.50');
  });
  it('the fit and its terms', () => {
    const b = R.base;
    expect(flat).toContain(`it returned ${g(b, 'mm_per_px').toFixed(5)} mm per pixel at the center, ${g(b, 'mm_per_line').toFixed(5)} mm per line and a skew of ${g(b, 'skew_deg').toFixed(2)}°, with ${g(b, 'rms_mm').toFixed(4)} mm RMS. The true values are ${T.mm_per_px.toFixed(5)}, ${T.mm_per_line.toFixed(5)} and ${T.skew_deg.toFixed(2)}°`);
    expect(flat).toContain(`In ${N} of ${N} scans the fit returned ${g(b, 'mm_per_line').toFixed(5)} mm per line and a skew of ${g(b, 'skew_deg').toFixed(2)}°, the values we had set, with ${g(b, 'rms_mm').toFixed(4)} mm RMS`);
    for (const r of b) { expect(r.mm_per_line.toFixed(6)).toBe('0.100000'); expect(r.skew_deg.toFixed(2)).toBe(T.skew_deg.toFixed(2)); }
    expect(flat).toContain('in our scans the fit repeated to six digits');
    const rows: [string, string][] = [['Two scales, skew, offset', 'affine'], ['With keystone', 'projective'], ['With keystone, k1 and k2', 'full'], ['Cubic in u instead', 'cubic'], ['Quintic in u instead', 'quintic']];
    expect(tableAfter('What each term buys')).toEqual(rows.map(([l, k]) => [l, String(b[0].terms[k].parameters), term(k, 'rms_mm').toFixed(4), term(k, 'max_mm').toFixed(4)]));
    expect(flat).toContain(`A cubic leaves ${term('cubic', 'rms_mm').toFixed(4)} mm, not quite twice the residual`);
    expect(term('cubic', 'rms_mm') / term('full', 'rms_mm')).toBeGreaterThan(1.5);
    expect(term('cubic', 'rms_mm') / term('full', 'rms_mm')).toBeLessThan(2);
    expect(flat).toContain(`the cubic left ${term('cubic', 'rms_mm').toFixed(4)} mm against ${term('full', 'rms_mm').toFixed(4)} mm`);
    expect(Math.abs(term('quintic', 'rms_mm') - term('full', 'rms_mm'))).toBeLessThan(1e-4);
  });
  it('encoder, ripple and jitter', () => {
    expect(tableAfter('If you fix it at a nominal value')).toEqual([
      ['Fitted', g(R.base, 'rms_mm').toFixed(4), g(R.base, 'max_mm').toFixed(4)],
      ['0.5 % too high', fixed('0.5', 'rms_mm').toFixed(3), fixed('0.5', 'max_mm').toFixed(3)],
      ['1 % too high', fixed('1.0', 'rms_mm').toFixed(3), fixed('1.0', 'max_mm').toFixed(3)]]);
    expect(flat).toContain(`1 % too high left ${fixed('1.0', 'max_mm').toFixed(2)} mm on a 220 mm board`);
    expect(flat).toContain(`the fit left ${g(R.ripple, 'rms_mm').toFixed(2)} mm RMS, and the residuals along the motion swung by up to ${g(R.ripple, 'motion_swing_mm').toFixed(2)} mm`);
    expect((0.02 * 50 / (2 * Math.PI)).toFixed(2)).toBe('0.16');
    expect(Math.abs(g(R.ripple, 'motion_swing_mm') - 0.16)).toBeLessThan(0.03);
    expect(flat).toContain(`the RMS rose from ${g(R.base, 'rms_mm').toFixed(4)} to ${g(R.jitter, 'rms_mm').toFixed(3)} mm`);
    expect((100 * Math.sin(1.5 * Math.PI / 180)).toFixed(1)).toBe('2.6');
  });
  it('metric image and height', () => {
    const M = R.base.filter((r) => r.metric).map((r) => r.metric!);
    expect(M.length).toBe(3);
    expect(flat).toContain(`the squares measured ${M[0].across_mm.toFixed(3)} mm across the line and ${M[0].along_mm.toFixed(3)} mm along the motion, with a spread of ${Math.max(...M.map((x) => x.across_spread_mm)).toFixed(3)} mm, and the board's two axes met at ${M[0].angle_deg.toFixed(2)}°`);
    for (const x of M) { expect(x.across_mm.toFixed(3)).toBe('20.000'); expect(x.along_mm.toFixed(3)).toBe('20.000'); expect(x.angle_deg.toFixed(2)).toBe('90.00'); expect(x.along_spread_mm).toBeLessThanOrEqual(Math.max(...M.map((y) => y.across_spread_mm)) + 1e-9); }
    expect(tableAfter('## 7. Objects above the belt')).toEqual([5, 10, 20, 50].map((h) => { const f = 490 / (490 - h); return [String(h), `+${((f - 1) * 100).toFixed(1)}`, (300 * (f - 1)).toFixed(1)]; }));
    const up = median(H.map((r) => r.raised.mm_per_px)), belt = median(H.map((r) => r.belt.mm_per_px));
    expect(flat).toContain(`the fit found ${up.toFixed(4)} mm per pixel in place of ${belt.toFixed(4)}, a ratio of ${(up / belt).toFixed(3)} for a predicted ${(470 / 490).toFixed(3)}`);
    for (const r of H) { expect(r.raised.mm_per_line.toFixed(5)).toBe('0.10000'); expect(r.raised.skew_deg.toFixed(2)).toBe('1.50'); }
    const w = hm('width_mm').toFixed(1), l = hm('length_mm').toFixed(1);
    expect(flat).toContain(`came out ${w} mm wide for a true ${H[0].true_width_mm.toFixed(1)} and ${l} mm long for a true ${H[0].true_length_mm.toFixed(1)}`);
    expect(flat).toContain(`measured ${w} mm wide for a true ${H[0].true_width_mm.toFixed(0)}, and ${l} mm long for a true ${H[0].true_length_mm.toFixed(0)}`);
    expect(front).toContain(`measured ${w} mm wide for a true ${H[0].true_width_mm.toFixed(0)} mm, and ${l} mm long for a true ${H[0].true_length_mm.toFixed(0)} mm`);
  });
});

describe('line-scan guide: code, figure and form', () => {
  it('the code block is the file that was run, with its saved output', () => {
    expect(codeBlocks.map((b) => b.lang)).toEqual(['python', 'text']);
    const src = readFileSync(`${DIR}/linescan.py`, 'utf8');
    expect(codeBlocks[0].text).toBe(src.slice(src.indexOf('"""', 3) + 4).trimEnd());
    expect(codeBlocks[1].text).toBe(readFileSync(`${DIR}/results/demo.txt`, 'utf8').trimEnd());
    expect(codeBlocks[0].text).not.toContain('CALIB_CB_NORMALIZE_IMAGE');
    expect(readFileSync(`${DIR}/run.py`, 'utf8')).toContain('import lab, linescan as ls');
  });
  it('the figure is drawn from the saved strip capture', () => {
    const r = R.strip.first_run_residuals_mm;
    expect([r.px.length, r.linear.length, r.projective.length, r.full.length]).toEqual([R.strip.runs[0].lines, R.strip.runs[0].lines, R.strip.runs[0].lines, R.strip.runs[0].lines]);
    const svg = lineScanStripFigureSvg(r);
    expect(readFileSync('src/assets/guides/line-scan-strip-residuals.svg', 'utf8')).toBe(svg);
    expect(svg).toContain(`one scale: ${R.strip.runs[0].linear.max_mm.toFixed(2)} mm`);
    expect(svg).toContain(`with keystone: ${R.strip.runs[0].projective.max_mm.toFixed(2)} mm`);
    expect(body.indexOf('line-scan-strip-residuals.svg')).toBeLessThan(body.indexOf('## The short version'));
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
