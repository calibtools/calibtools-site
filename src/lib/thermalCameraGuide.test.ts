import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { thermalModelErrorRows, thermalModelErrorFigureSvg, THERMAL_FIGURE_LIMIT } from './guideFigures';

/**
 * The thermal camera guide. Every number is recomputed from docs/content/experiments/thermal-camera/results/results.json
 * (40 rendered views per detection row, 8 calibrations of 20 views per calibration row, 6 thermal-visible runs);
 * the code in the text is the files that were run and the output is the saved output.
 */
const DIR = 'docs/content/experiments/thermal-camera';
const md = readFileSync('src/content/guides/thermal-camera-geometric-calibration.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
type Cell = { n: number; found: number; wrong: number; error_px: number | null };
type Cal = { rms: number; f_error_pct: number; fy_over_fx: number; principal_px: number; model_px: number };
type Run = { views: number; wrong_views: number; as_returned: Cal | null; wrong_removed: Cal | null };
type Ext = { rms: number; translation_error_mm: number; baseline_error_mm: number; rotation_error_deg: number; overlay_px: Record<string, { median: number; worst: number }> };
const R = JSON.parse(readFileSync(`${DIR}/results/results.json`, 'utf8')) as {
  opencv: string; views: number; runs: number; views_per_run: number;
  conversion: Record<string, Cell> & { contrast: Record<string, number> };
  contrast: Record<string, Record<string, Cell>>; blur: Record<string, Record<string, Cell>>; spread: Record<string, Record<string, Cell>>;
  polarity: Record<string, Record<string, Cell>>; room: Record<string, Record<string, Cell>>;
  calibration: Record<string, Record<string, Run[]>>; extrinsics: Ext[];
};
const cell = (c: Cell) => (c.found === 0 ? '0' : `${c.found}\u00a0/\u00a0${c.error_px!.toFixed(2)}`);
const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const signed = (v: number, d = 2) => (v.toFixed(d).startsWith('-') ? `−${Math.abs(v).toFixed(d)}` : `+${v.toFixed(d)}`).replace(/^[+−](0\.0+)$/, '+$1');
const cal = (cond: string, key: string, kind: 'as_returned' | 'wrong_removed' = 'as_returned') => R.calibration[cond][key].map((r) => r[kind]).filter((c): c is Cal => c !== null);
const model = (cond: string, key: string) => { const c = cal(cond, key); return c.length ? median(c.map((x) => x.model_px)).toFixed(2) : 'none'; };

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

describe('thermal guide: the run behind it', () => {
  it('is the run the text describes', () => {
    expect(R.opencv).toBe('5.1.0');
    expect(flat).toContain(`OpenCV ${R.opencv}`);
    expect(R.views).toBe(40);
    expect(flat).toContain('Detection rows have 40 views');
    expect([R.runs, R.views_per_run]).toEqual([8, 20]);
    expect(flat).toContain('Calibration rows are 8 runs of 20 views');
    for (const rows of [R.contrast, R.blur, R.spread, R.polarity, R.room]) for (const row of Object.values(rows)) for (const c of Object.values(row)) expect(c.n).toBe(40);
    for (const rows of Object.values(R.calibration)) for (const runs of Object.values(rows)) expect(runs.length).toBe(8);
    expect(R.extrinsics.length).toBe(6);
  });
});

describe('thermal guide: tables', () => {
  it('conversion of the 14-bit frame', () => {
    const names: [string, string][] = [['Top 8 bits (`>> 6`)', 'top8'], ['Top 8, stretched', 'top8_stretch'], ['16 bits, stretched', 'stretch16']];
    expect(tableAfter('## 2. Convert the radiometric frame')).toEqual(names.map(([label, k]) => [label, R.conversion.contrast[k].toFixed(0), cell(R.conversion[`${k}.classic`]), cell(R.conversion[`${k}.sb`])]));
    expect(flat).toContain(`left ${R.conversion.contrast.top8.toFixed(0)} gray levels of pattern, and \`findChessboardCornersSB\` found ${R.conversion['top8.sb'].found} of 40 boards. After a percentile stretch of the 16-bit frame it found ${R.conversion['stretch16.sb'].found}.`);
    expect(flat).toContain(`Its corners were ${R.conversion['top8.classic'].error_px!.toFixed(2)} px off`);
    expect(flat).toContain(`did (${R.conversion['stretch16.classic'].error_px!.toFixed(2)} px)`);
  });
  it('the room and the normalize flag', () => {
    const label = (k: string) => (+k < 0 ? `−${-+k}` : +k > 0 ? `+${k}` : '0');
    expect(tableAfter('## 3. Leave the normalize flag off')).toEqual(['-80', '-20', '0', '30', '60', '120'].map((k) => [label(k), cell(R.room[k].sb), cell(R.room[k].sb_normalize)]));
    expect(Object.keys(R.room).length).toBe(6);
    expect(R.room['-20'].sb.found).toBe(40);
    expect(R.room['-20'].sb_normalize.found).toBe(0);
    expect(flat).toContain('took the same detector from 40 of 40 boards to 0');
    for (const k of ['0', '60']) expect(R.room[k].sb_normalize.error_px! / R.room[k].sb.error_px!).toBeGreaterThan(3);
  });
  it('contrast, as it is and stretched', () => {
    const keys = ['60', '30', '15', '8', '5'];
    expect(tableAfter('On the 8-bit frame as it is')).toEqual(keys.map((k) => [k, ...['classic', 'sb', 'dots_tuned'].map((d) => cell(R.contrast[k][`raw.${d}`]))]));
    expect(tableAfter('After the percentile stretch, with SB also run')).toEqual(keys.map((k) => [k, ...['sb', 'sb_2x', 'dots_tuned'].map((d) => cell(R.contrast[k][`stretched.${d}`]))]));
    expect(flat).toContain(`At 8 levels the classic detector returned ${R.contrast['8']['raw.classic'].wrong} more boards with a corner more than 3 px off`);
    expect(flat).toContain(`The default blob detector came back at 30 levels (${R.contrast['30']['stretched.dots_default'].found} boards) and not at 15`);
    expect(R.contrast['15']['stretched.dots_default'].found).toBe(0);
    expect(flat).toContain(`did the same here: ${R.contrast['60']['raw.dots_default'].found} boards at 60 levels and none below`);
    for (const k of ['30', '15', '8', '5']) expect(R.contrast[k]['raw.dots_default'].found).toBe(0);
    expect(flat).toContain(`${['60', '30', '15'].map((k) => R.contrast[k]['stretched.classic'].found).join(', ')} and ${R.contrast['8']['stretched.classic'].found} boards at 60, 30, 15 and 8 levels`);
    for (const k of ['60', '30', '15']) expect(Math.abs(R.contrast[k]['stretched.classic'].found - R.contrast[k]['raw.classic'].found)).toBeLessThanOrEqual(1);
    for (const d of ['classic', 'sb', 'sb_2x', 'dots_tuned', 'dots_default']) expect(R.contrast['3'][`stretched.${d}`].found).toBe(0);
    for (const d of ['sb', 'sb_2x', 'sb_subpix']) for (const k of ['8', '5', '3']) expect(R.contrast[k][`stretched.${d}`].found).toBe(0);
  });
  it('blur and heat spreading', () => {
    const cols = ['sb', 'sb_2x', 'dots_tuned'];
    expect(tableAfter('Lens blur at full contrast')).toEqual(Object.entries(R.blur).map(([k, r]) => [String(+k), ...cols.map((d) => cell(r[d]))]));
    expect(tableAfter('Heat spreading in the plate, as a Gaussian')).toEqual(Object.entries(R.spread).map(([k, r]) => [String(+k), ...cols.map((d) => cell(r[d]))]));
    const dots = [...Object.values(R.blur), ...Object.values(R.spread)].map((r) => r.dots_tuned.error_px!);
    expect(flat).toContain(`${Math.min(...dots).toFixed(2)} to ${Math.max(...dots).toFixed(2)} px in every row where the grid was found`);
    expect(flat).toContain(`At 6 mm of spreading it returned ${R.spread['6.0'].classic.wrong} boards with a corner more than 3 px off, and ${R.blur['4.0'].classic.wrong} at a 4 px lens blur`);
    expect(flat).toContain(`${R.blur['0.7'].classic.error_px!.toFixed(2)} px of corner error at a 0.7 px blur, ${R.blur['2.5'].classic.error_px!.toFixed(2)} px at 2.5 px`);
    for (const k of ['0.7', '1.5', '2.5']) expect(R.blur[k].sb_2x.error_px!).toBeLessThan(Math.min(R.blur[k].sb.error_px!, R.blur[k].classic.error_px!, R.blur[k].dots_tuned.error_px!));
    for (const k of ['0.0', '1.0', '2.0']) expect(R.spread[k].sb_2x.error_px!).toBeLessThan(R.spread[k].sb.error_px!);
    expect(R.spread['4.0'].sb_2x.error_px!).toBeLessThan(R.spread['4.0'].sb.error_px!);
  });
  const methods: [string, string][] = [['Classic', 'classic'], ['SB', 'sb'], ['SB, refined 9 × 9', 'sb_subpix9'], ['SB, refined 17 × 17', 'sb_subpix17'], ['SB 2 ×', 'sb_2x'], ['Dots, 20 mm', 'dots20']];
  it('calibration at full contrast', () => {
    expect(tableAfter('## 6. Which points to give the solver')).toEqual(methods.map(([label, k]) => {
      const c = cal('base', k);
      return [label, median(c.map((x) => x.rms)).toFixed(3), signed(median(c.map((x) => x.f_error_pct))), median(c.map((x) => x.model_px)).toFixed(2)];
    }));
    const f = cal('base', 'sb').map((x) => x.f_error_pct);
    expect(flat).toContain(`long in all 8 runs, by ${Math.min(...f).toFixed(2)} to ${Math.max(...f).toFixed(2)} %`);
    expect(Math.min(...f)).toBeGreaterThan(0);
  });
  it('calibration in harder conditions', () => {
    expect(tableAfter('The same methods in harder conditions')).toEqual(methods.map(([label, k]) => [label, model('blur3', k), model('contrast15', k), model('contrast8', k)]));
    const wrong = (cond: string, k: string) => R.calibration[cond][k].reduce((s, r) => s + r.wrong_views, 0);
    const views = (cond: string, k: string) => R.calibration[cond][k].reduce((s, r) => s + r.views, 0);
    expect(flat).toContain(`moved corners by more than 3 px in ${wrong('blur3', 'sb_subpix9')} of ${views('blur3', 'sb_subpix9')} views at a 3 px blur`);
    expect(flat).toContain(`${wrong('base', 'dots30')} of the ${views('base', 'dots30')} views it returned at full contrast had a point more than 3 px off, and the median model error was ${model('base', 'dots30')} px`);
    expect(flat).toContain(`With those views removed it was ${median(cal('base', 'dots30', 'wrong_removed').map((x) => x.model_px)).toFixed(2)} px`);
    expect(wrong('blur3', 'dots20')).toBe(1);
    const runs = cal('blur3', 'dots20'); const bad = runs.reduce((a, b) => (b.model_px > a.model_px ? b : a));
    expect(flat).toContain(`one view of ${views('blur3', 'dots20')} came back with a wrong point; that run had an RMS of ${bad.rms.toFixed(2)} px and a model error of ${bad.model_px.toFixed(2)} px`);
    expect(Math.max(...runs.filter((r) => r !== bad).map((r) => r.model_px))).toBeLessThan(2.3);
    for (const k of ['classic', 'sb', 'sb_subpix9', 'sb_subpix17', 'sb_2x', 'dots20']) for (const r of R.calibration.contrast5[k]) expect(r.as_returned).toBeNull();
  });
});

describe('thermal guide: the short version, FAQ and checks', () => {
  const m = (cond: string, k: string) => model(cond, k);
  it('short version', () => {
    const c = cal('base', 'sb'); const c2 = cal('base', 'sb_2x');
    expect(flat).toContain(`they gave ${signed(median(c.map((x) => x.f_error_pct)))} % and a model error of ${m('base', 'sb')} px, with an RMS of ${median(c.map((x) => x.rms)).toFixed(3)} px`);
    expect(flat).toContain(`gave ${signed(median(c2.map((x) => x.f_error_pct)))} % and ${m('base', 'sb_2x')} px`);
    expect(flat).toContain(`fixed the bias at full contrast (${m('base', 'sb_subpix9')} px) and made things worse with a 3 px blur (${m('blur3', 'sb_subpix9')} px) and at 15 gray levels (${m('contrast15', 'sb_subpix9')} px)`);
    const d = ['base', 'blur3', 'contrast15'].map((k) => +m(k, 'dots20'));
    expect(flat).toContain(`stayed between ${Math.min(...d).toFixed(2)} and ${Math.max(...d).toFixed(2)} px in the three conditions`);
    expect(+m('blur3', 'sb_subpix9')).toBeGreaterThan(+m('blur3', 'sb'));
    expect(+m('contrast15', 'sb_subpix9')).toBeGreaterThan(+m('contrast15', 'sb'));
  });
  it('FAQ and key rule', () => {
    expect(front).toContain(`model error ${m('base', 'dots20')} px at full contrast, ${m('contrast15', 'dots20')} px at 15 gray levels`);
    expect(front).toContain(`A checkerboard matched it (${m('base', 'sb_2x')} px)`);
    expect(front).toContain(`the model error went from ${m('base', 'sb_2x')} to ${m('blur3', 'sb_2x')} px`);
    expect(front).toContain(`biased the focal length by ${median(cal('base', 'sb').map((x) => x.f_error_pct)).toFixed(2)} %`);
    expect(front).toContain('it found 0 of 40 boards, and 40 of 40 without the flag');
    for (const k of ['base', 'blur3', 'contrast15']) { expect(+m(k, 'sb_2x')).toBeLessThan(1.5); expect(+m(k, 'dots20')).toBeLessThan(1.5); }
    for (const k of ['classic', 'sb', 'sb_subpix9', 'sb_subpix17']) expect(Math.max(...['base', 'blur3', 'contrast15'].map((c) => +m(c, k)))).toBeGreaterThan(1.5);
    const o = R.extrinsics.map((e) => e.overlay_px['10000'].worst);
    expect(front).toContain(`within ${Math.min(...o).toFixed(1)} to ${Math.max(...o).toFixed(1)} px of the right place`);
  });
  it('checks', () => {
    const good = (cond: string) => ['sb_2x', 'dots20'].map((k) => median(cal(cond, k).map((x) => x.rms)));
    expect(flat).toContain(`it was ${Math.min(...good('base')).toFixed(3)} to ${Math.max(...good('base')).toFixed(3)} px at full contrast and ${Math.min(...good('contrast15')).toFixed(3)} to ${Math.max(...good('contrast15')).toFixed(3)} px at 15 levels`);
    const all = ['base', 'contrast15'].flatMap((c) => ['sb_2x', 'dots20'].flatMap((k) => cal(c, k)));
    expect(Math.max(...all.map((x) => Math.abs(x.f_error_pct)))).toBeLessThan(0.4);
    expect(Math.max(...all.map((x) => Math.abs(x.fy_over_fx - 1)))).toBeLessThan(0.001);
    expect(Math.max(...all.map((x) => x.rms))).toBeLessThan(0.3);
  });
  it('polarity', () => {
    const a = R.polarity.as_built, s = R.polarity.swapped;
    expect(flat).toContain(`SB found ${s.sb.found} of 40 boards (${a.sb.found} as built). The classic detector found ${s.classic.found} of 40 and returned ${s.classic.wrong} wrong ones; as built it found all ${a.classic.found}`);
    expect(flat).toContain(`it found ${a.dots_dark.found} of 40 as built and ${s.dots_dark.found} with the plate swapped`);
    expect(flat).toContain(`the other way around, ${a.dots_light.found} and ${s.dots_light.found}`);
  });
  it('thermal and visible pair', () => {
    const range = (v: number[], d: number) => `${Math.min(...v).toFixed(d)} to ${Math.max(...v).toFixed(d)}`;
    expect(flat).toContain(`the translation came back within ${range(R.extrinsics.map((e) => e.translation_error_mm), 2)} mm and the rotation within ${range(R.extrinsics.map((e) => e.rotation_error_deg), 2)}°`);
    expect(flat).toContain(`landed ${range(R.extrinsics.map((e) => e.overlay_px['10000'].worst), 2)} px from its right place`);
  });
});

describe('thermal guide: code and output', () => {
  it('the code blocks are the files that were run, with their saved output', () => {
    expect(codeBlocks.map((b) => b.lang)).toEqual(['python', 'text', 'python', 'text']);
    expect(codeBlocks[0].text).toBe(scriptBody('thermal_detect.py'));
    expect(codeBlocks[1].text).toBe(readFileSync(`${DIR}/results/detect_demo.txt`, 'utf8').trimEnd());
    expect(codeBlocks[2].text).toBe(scriptBody('pair.py'));
    expect(codeBlocks[3].text).toBe(readFileSync(`${DIR}/results/pair_demo.txt`, 'utf8').trimEnd());
  });
  it('the demo uses the functions of the text and never the normalize flag', () => {
    const demo = readFileSync(`${DIR}/detect_demo.py`, 'utf8');
    expect(demo).toContain('from thermal_detect import stretch, find_checkerboard, find_dots, pattern_contrast');
    expect(readFileSync(`${DIR}/pair_demo.py`, 'utf8')).toContain('from pair import solve_pair, to_visible');
    expect(codeBlocks[0].text).toContain('flags=0');
  });
});

describe('thermal guide: figure and form', () => {
  it('the figure is drawn from the saved runs', () => {
    const rows = thermalModelErrorRows(R.calibration);
    expect(rows.map((r) => r.px.map((v) => v.toFixed(2)))).toEqual([['sb'], ['sb_subpix9'], ['sb_2x'], ['dots20']].map(([k]) => ['base', 'blur3', 'contrast15'].map((c) => model(c, k))));
    const svg = thermalModelErrorFigureSvg(rows);
    expect(readFileSync('src/assets/guides/thermal-model-error-by-method.svg', 'utf8')).toBe(svg);
    for (const r of rows) for (const v of r.px) expect(svg).toContain(`>${v.toFixed(2)}</text>`);
    expect(rows[2].px.every((v) => v <= THERMAL_FIGURE_LIMIT) && rows[3].px.every((v) => v <= THERMAL_FIGURE_LIMIT)).toBe(true);
    expect(body.indexOf('thermal-model-error-by-method.svg')).toBeLessThan(body.indexOf('## The short version'));
  });
  it('says it is a simulation before the first heading and keeps the form', () => {
    expect(body.slice(0, body.indexOf('## '))).toContain('This page is a simulation');
    const title = /title: "(.*)"/.exec(front)![1];
    expect(title.endsWith('?')).toBe(true);
    expect(`${title} · Calib.Tools`.length).toBeLessThanOrEqual(60);
    expect(/description: "(.*)"/.exec(front)![1].length).toBeLessThanOrEqual(160);
    expect(md).not.toContain('—');
    const heads = [...body.matchAll(/^## (.*)$/gm)].map((h) => h[1]);
    expect(heads.indexOf('What we got wrong')).toBeGreaterThan(0);
    expect(heads.indexOf('What this test is not')).toBe(heads.indexOf('What we got wrong') + 1);
    for (const p of body.replace(/```[\s\S]*?```/g, '').split(/\n\s*\n/)) if (!p.trim().startsWith('|') && !p.trim().startsWith('![')) expect(p.trim().length, p.slice(0, 60)).toBeLessThanOrEqual(300);
  });
});
