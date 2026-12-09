import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { distortionModelFigureSvg, distortionModelRows, DISTORTION_MODEL_FIGURE_ROWS, type DistortionModelCase } from './guideFigures';

/**
 * Every number in the distortion-model guide comes from the saved runs in docs/content/experiments/distortion-model/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/distortion-model';
const md = readFileSync('src/content/guides/opencv-distortion-model.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type Session = { failed?: boolean; rms: number; held_out_rms: number; model_mean: number; model_worst: number; band_worst: Record<string, number | null>; fx: number; needed_guess?: boolean };
type Case = Omit<DistortionModelCase, 'sessions'> & { sessions: Session[] };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; sessions: number; views: number; held_out_views: number; theta_cap_deg: Record<string, number>; cases: Case[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { lenses: Record<string, { f_px: number; fov_h_deg: number; z_range_mm: number[] }>; pools: Record<string, { tried: number; detected: number; corner_rms_median_px: number; theta_max_deg: number }> };
const flags = JSON.parse(readFileSync(`${DIR}/results/fisheye_flags.json`, 'utf8')) as { true_fx: number; trials: { name: string; failed: number; rms: number[]; fx: number[] }[] };
const checks = Object.fromEntries(['standard', 'wide', 'fisheye'].map((l) => [l, readFileSync(`${DIR}/results/model_check_${l}.txt`, 'utf8').trim()]));

const MODELS = ['k1', 'k1k2', 'default5', 'rational8', 'prism12', 'tilted14', 'fisheye4'];
const NAMES = ['k1 only', 'k1, k2', 'default', 'rational', 'thin prism', 'tilted', 'fisheye'];
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (lens: string, model: string, placement = 'everywhere') => {
  const c = data.cases.find((x) => x.lens === lens && x.model === model && x.placement === placement);
  expect(c, `${lens} ${model} ${placement}`).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  expect(c!.sessions.every((s) => !s.failed), `${lens} ${model}: no failed session`).toBe(true);
  return c!;
};
const med = (c: Case, key: keyof Session) => median(c.sessions.map((s) => s[key] as number));
const bandMed = (c: Case, band: string) => median(c.sessions.map((s) => s.band_worst[band]!));
const over1 = (c: Case) => c.sessions.filter((s) => s.model_worst > 1).length;
const big = (v: number) => (v > 1000 ? 'over 1000' : v.toFixed(2));

function table(firstHeader: string, after = ''): string[][] {
  const lines = body.slice(body.indexOf(after)).split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader + after).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test as described', () => {
  it('sessions, views, held-out views', () => {
    expect(data.sessions).toBe(20); expect(data.views).toBe(20); expect(data.held_out_views).toBe(30);
    expect(flat).toContain('20 sessions draw 20 views at random from the first 120'); expect(flat).toContain('The last 30 views of each lens are held out');
  });
  it('the lens table', () => {
    const rows = table('Lens');
    expect(rows.map((r) => r[1])).toEqual(['standard', 'wide', 'fisheye'].map((l) => `${pool.lenses[l].f_px.toFixed(0)} px`));
    expect(rows.map((r) => r[2])).toEqual(['standard', 'wide', 'fisheye'].map((l) => `${Math.round(pool.lenses[l].fov_h_deg)}°`));
  });
  it('distances, detections and reach', () => {
    const z = (l: string) => `${pool.lenses[l].z_range_mm[0]} to ${pool.lenses[l].z_range_mm[1]} mm`;
    expect(flat).toContain(`${z('standard')} for the standard lens, ${z('wide')} for the wide lens, ${z('fisheye')} for the fisheye`);
    const p = pool.pools;
    expect(flat).toContain(`the detector read ${p['standard/everywhere'].detected} of ${p['standard/everywhere'].tried} standard and wide views and ${p['fisheye/everywhere'].detected} of ${p['fisheye/everywhere'].tried} fisheye views`);
    expect(p['wide/everywhere'].detected).toBe(150); expect(p['wide/everywhere'].tried).toBe(150);
    expect(flat).toContain(`reach ${Math.round(p['standard/everywhere'].theta_max_deg)}° off axis on the standard lens, ${Math.round(p['wide/everywhere'].theta_max_deg)}° on the wide lens and ${Math.round(p['fisheye/everywhere'].theta_max_deg)}° on the fisheye`);
    expect(flat).toContain(`keeps the board near the middle, reaching ${Math.round(p['wide/middle'].theta_max_deg)}°`);
    expect(data.theta_cap_deg).toEqual({ standard: 90, wide: 60, fisheye: 75 });
  });
});

describe('the numbers: standard lens', () => {
  const rows = table('Model', '### Standard lens');
  it('seven models', () => expect(rows.map((r) => r[0])).toEqual(NAMES));
  rows.forEach((r, i) => it(r[0], () => {
    const c = kase('standard', MODELS[i]);
    expect(r[1]).toBe(String(c.terms));
    expect(r[2]).toBe(med(c, 'rms').toFixed(3)); expect(r[3]).toBe(med(c, 'held_out_rms').toFixed(3));
    expect(r[4]).toBe(med(c, 'model_worst').toFixed(2)); expect(r[5]).toBe(`${over1(c)} of 20`);
  }));
  it('the text', () => {
    const d = med(kase('standard', 'default5'), 'model_worst'), k1 = med(kase('standard', 'k1'), 'model_worst');
    expect(flat).toContain(`On our 47° lens it was within ${d.toFixed(2)} px at the worst point`);
    expect(flat).toContain(`${med(kase('standard', 'rational8'), 'model_worst').toFixed(2)} to ${med(kase('standard', 'prism12'), 'model_worst').toFixed(2)} px, because the extra terms fitted noise`);
    expect(flat).toContain(`The 2-term and 5-term models are within ${(d - k1).toFixed(2)} px of it`);
    expect(Math.max(...MODELS.map((m) => med(kase('standard', m), 'rms')))).toBeLessThan(0.1035);
    expect(Math.min(...MODELS.map((m) => med(kase('standard', m), 'rms')))).toBeGreaterThanOrEqual(0.1015);
  });
});

describe('the numbers: wide-angle lens', () => {
  const rows = table('Model', '### Wide-angle lens');
  rows.forEach((r, i) => it(r[0], () => {
    const c = kase('wide', MODELS[i]);
    expect(r[1]).toBe(String(c.terms));
    expect(r[2]).toBe(med(c, 'rms').toFixed(3)); expect(r[3]).toBe(med(c, 'held_out_rms').toFixed(3));
    expect(r[4]).toBe(med(c, 'model_worst').toFixed(2)); expect(r[5]).toBe(`${over1(c)} of 20`); expect(r[6]).toBe(med(c, 'fx').toFixed(1));
  }));
  it('the text', () => {
    const d = kase('wide', 'default5'), k1 = kase('wide', 'k1'), r8 = kase('wide', 'rational8'), f = kase('wide', 'fisheye4');
    expect(Math.round((med(k1, 'fx') / 600 - 1) * 100)).toBe(9);
    expect(flat).toContain(`reports an RMS of ${med(k1, 'rms').toFixed(2)} px, which is a visible warning`);
    expect(Math.abs(med(d, 'fx') / 600 - 1) * 100).toBeLessThan(0.1);
    expect(flat).toContain(`it reports ${med(d, 'rms').toFixed(3)} px, a number most people would accept`);
    expect(flat).toContain(`is ${med(d, 'model_worst').toFixed(2)} px off at the image edge`);
    expect(flat).toContain(`the default model is ${bandMed(d, '0-15').toFixed(2)} px wrong out to 15°, ${bandMed(d, '15-30').toFixed(2)} px to 30°, ${bandMed(d, '30-45').toFixed(2)} px to 45° and ${bandMed(d, '45-60').toFixed(2)} px from 45 to 60°`);
    expect(flat).toContain(`The rational model brings the edge to ${med(r8, 'model_worst').toFixed(2)} px`);
    expect(flat).toContain(`${med(f, 'model_worst').toFixed(2)} px, with ${20 - over1(f)} of 20 sessions under 1 px`);
    expect(med(kase('wide', 'prism12'), 'model_worst') - med(r8, 'model_worst')).toBeCloseTo(0.5, 0);
    expect(flat).toContain(`The RMS moved from ${med(d, 'rms').toFixed(3)} to ${med(r8, 'rms').toFixed(3)} px`);
  });
});

describe('the numbers: fisheye lens', () => {
  const rows = table('Model', '### Fisheye lens');
  rows.forEach((r, i) => it(r[0], () => {
    const c = kase('fisheye', MODELS[i]);
    expect(r[1]).toBe(String(c.terms));
    expect(r[2]).toBe(med(c, 'rms').toFixed(3)); expect(r[3]).toBe(med(c, 'held_out_rms').toFixed(3));
    expect(r[4]).toBe(bandMed(c, '45-60').toFixed(2)); expect(r[5]).toBe(big(med(c, 'model_worst'))); expect(r[6]).toBe(med(c, 'fx').toFixed(1));
  }));
  it('the text', () => {
    const d = kase('fisheye', 'default5'), r8 = kase('fisheye', 'rational8'), f = kase('fisheye', 'fisheye4');
    expect(Math.round((med(d, 'fx') / 480 - 1) * 100)).toBe(8);
    expect(med(d, 'rms')).toBeCloseTo(1.0, 1);
    expect(flat).toContain(`${bandMed(d, '0-15').toFixed(2)} px at the worst point within 15° of the axis, ${bandMed(d, '45-60').toFixed(2)} px out to 60°`);
    for (const m of ['k1', 'k1k2', 'default5']) expect(bandMed(kase('fisheye', m), '60-75')).toBeGreaterThan(1000);
    expect(flat).toContain(`fits the fisheye to ${bandMed(r8, '45-60').toFixed(2)} px out to 60° and ${med(r8, 'model_worst').toFixed(2)} px out to 75°`);
    expect(flat).toContain(`worse at the edge, ${med(kase('fisheye', 'prism12'), 'model_worst').toFixed(2)} and ${med(kase('fisheye', 'tilted14'), 'model_worst').toFixed(2)} px`);
    expect(flat).toContain(`The fisheye model fits best, ${med(f, 'model_worst').toFixed(2)} px at the worst point out to 75°, and no session was over 1 px`);
    expect(over1(f)).toBe(0); expect(over1(r8)).toBe(14);
    expect(flat).toContain(`Its RMS is the same as the rational model's, ${med(f, 'rms').toFixed(3)} against ${med(r8, 'rms').toFixed(3)} px`);
    expect(front).toContain(`with ${over1(r8)} of 20 sessions over 1 px`);
    expect(f.sessions.filter((s) => s.needed_guess).length).toBe(9);
  });
});

describe('cv2.fisheye.calibrate flags', () => {
  const trial = (name: string) => { const t = flags.trials.find((x) => x.name === name); expect(t, name).toBeDefined(); return t!; };
  it('the assertion and the guess', () => {
    expect(trial('recompute+skew, no guess').failed).toBe(9);
    expect(trial('recompute+skew+check_cond, no guess').failed).toBe(15);
    for (const t of flags.trials.filter((x) => x.name.startsWith('guess'))) expect(t.failed, t.name).toBe(0);
    expect(flags.trials.filter((x) => x.name.startsWith('guess f=')).map((x) => x.name)).toContain('guess f=380, recompute+skew');
    expect(flags.trials.filter((x) => x.name.startsWith('guess f=')).map((x) => x.name)).toContain('guess f=560, recompute+skew');
    expect(flat).toContain('stopped 9 of our 20 sessions with `fabs(norm_u1) > 0`');
    expect(flat).toContain('we tried focal lengths from 380 to 560 px and principal points up to 10 px off, and all 20 sessions ran every time');
    expect(flat).toContain('With `CALIB_CHECK_COND` added instead, 15 of 20 stopped');
  });
  it('without CALIB_RECOMPUTE_EXTRINSIC', () => {
    const t = trial('skew only, no guess');
    expect(t.failed).toBe(0);
    expect(flat).toContain(`with an RMS between ${Math.min(...t.rms).toFixed(0)} and ${Math.max(...t.rms).toFixed(0)} px and a focal length of ${Math.min(...t.fx).toFixed(0)} to ${Math.max(...t.fx).toFixed(0)} px against a true ${flags.true_fx.toFixed(0)}`);
    expect(Math.round((Math.min(...t.fx) / flags.true_fx - 1) * 100)).toBe(10); expect(Math.round((Math.max(...t.fx) / flags.true_fx - 1) * 100)).toBe(37);
  });
});

describe('the board kept in the middle', () => {
  const rows = table('Model', '## The model does not rescue poor coverage');
  rows.forEach((r, i) => it(r[0], () => {
    const c = kase('wide', MODELS[i], 'middle');
    expect(r[1]).toBe(String(c.terms));
    expect(r[2]).toBe(med(c, 'rms').toFixed(3)); expect(r[3]).toBe(med(c, 'held_out_rms').toFixed(3)); expect(r[4]).toBe(med(c, 'model_worst').toFixed(2));
  }));
  it('the text', () => {
    const rms = MODELS.slice(1).map((m) => med(kase('wide', m, 'middle'), 'rms').toFixed(3));
    expect(new Set(rms).size).toBe(1); expect(flat).toContain(`Six of the seven models report the same RMS, ${rms[0]} px, lower than the ${med(kase('wide', 'rational8'), 'rms').toFixed(3)} px`);
    expect(flat).toContain(`The rational model extrapolates least badly, ${med(kase('wide', 'rational8', 'middle'), 'model_worst').toFixed(2)} px`);
    expect(flat).toContain(`is ${med(kase('wide', 'fisheye4', 'middle'), 'model_worst').toFixed(0)} px off`);
    expect(flat).toContain(`give the default model ${med(kase('wide', 'default5', 'middle'), 'held_out_rms').toFixed(3)} px and the one-term model ${med(kase('wide', 'k1', 'middle'), 'held_out_rms').toFixed(1)} px, against ${med(kase('wide', 'default5'), 'held_out_rms').toFixed(2)} and ${med(kase('wide', 'k1'), 'held_out_rms').toFixed(2)} px`);
    const worst = MODELS.map((m) => med(kase('wide', m, 'middle'), 'model_worst'));
    expect(flat).toContain(`by ${Math.min(...worst).toFixed(0)} to ${Math.max(...worst).toFixed(0)} px`);
  });
});

describe('the script and its output', () => {
  it('the script in the guide is model_check.py', () => {
    const code = body.match(/```python\n([\s\S]*?)```/)![1];
    expect(code).toBe(readFileSync(`${DIR}/model_check.py`, 'utf8'));
  });
  it('the three outputs are the saved ones', () => {
    const outs = [...body.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1].trim());
    expect(outs).toEqual([checks.standard, checks.wide, checks.fisheye]);
  });
  it('the text reads the outputs', () => {
    expect(checks.wide).toContain('5 vs 8 terms 2.61 px'); expect(flat).toContain('a 2.6 px disagreement between two of the models');
    expect(checks.fisheye).toMatch(/8 terms \(rational\)\s+RMS 0\.192 px\s+held-out RMS 1\.773 px/);
    expect(flat).toContain('the rational model fits them to 0.19 px and the held-out images to 1.77 px');
  });
});

describe('the figure', () => {
  const rows = distortionModelRows(data.cases);
  it('seven rows in the stated order, numbers from the sessions', () => {
    expect(rows.map((r) => r.label)).toEqual(DISTORTION_MODEL_FIGURE_ROWS.map((r) => r.label));
    for (const r of rows) {
      const spec = DISTORTION_MODEL_FIGURE_ROWS.find((x) => x.label === r.label)!; const c = kase(spec.lens, spec.model);
      expect(r.rmsText).toBe(med(c, 'rms').toFixed(3)); expect(r.lensText).toBe(big(med(c, 'model_worst')));
    }
  });
  it('the committed SVG matches', () => {
    expect(readFileSync('src/assets/guides/distortion-model-rms-vs-model-error.svg', 'utf8')).toBe(distortionModelFigureSvg(rows));
  });
  it('the alt text', () => {
    expect(flat).toContain(`model error runs from ${rows[0].lensText} px for the standard lens to ${rows[4].lensText} px for that pair`);
  });
});

describe('frontmatter and front numbers', () => {
  it('title and description lengths', () => {
    expect(front.match(/title: "(.*)"/)![1].length).toBeLessThanOrEqual(46);
    const d = front.match(/description: "(.*)"/)![1].length; expect(d).toBeGreaterThanOrEqual(120); expect(d).toBeLessThanOrEqual(160);
  });
  it('key rule and FAQ', () => {
    const d = kase('wide', 'default5'), r8 = kase('wide', 'rational8'), fd = kase('fisheye', 'default5');
    expect(front).toContain(`the default model was ${med(d, 'model_worst').toFixed(1)} px off at the worst point and 8 terms were ${med(r8, 'model_worst').toFixed(1)} px`);
    expect(front).toContain(`${Math.round(bandMed(fd, '0-15'))} px wrong in the middle of the image`);
    expect(front).toContain(`to get from ${med(d, 'model_worst').toFixed(1)} px to ${med(r8, 'model_worst').toFixed(1)} px`);
    expect(front).toContain(`it was worse, ${med(kase('standard', 'rational8'), 'model_worst').toFixed(2)} px against ${med(kase('standard', 'default5'), 'model_worst').toFixed(2)}`);
    expect(front).toContain(`${med(kase('wide', 'default5', 'middle'), 'model_worst').toFixed(0)} px for the default, ${med(kase('wide', 'rational8', 'middle'), 'model_worst').toFixed(0)} px for the rational model, ${med(kase('wide', 'fisheye4', 'middle'), 'model_worst').toFixed(0)} px for the fisheye model`);
  });
  it('OpenCV version', () => {
    expect(data.opencv).toBe('4.14.0'); expect(flat).toContain('OpenCV 4.14.0 stopped 9 of our 20 sessions');
  });
});
