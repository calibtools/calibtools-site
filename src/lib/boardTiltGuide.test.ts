import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { boardTiltFigureSvg, boardTiltRowsFromGuide } from './guideFigures';

/**
 * Every number in the board-tilt guide comes from the saved runs in docs/content/experiments/board-tilt/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/board-tilt';
const md = readFileSync('src/content/guides/calibration-board-tilt-angle.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type Session = { failed?: boolean; rms: number; model_mean: number; model_worst: number; fx: number; fy: number; k3: number; held_out_rms: number };
type Case = { views: string; n: number; flags: 'default' | 'fixed_k3_no_tangential'; sessions: Session[] };
type MixCase = { tilted: number; sessions: { rms: number; model_worst: number; fx: number }[] };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; held_out_views: number; pool_sizes: Record<string, number>; cases: Case[] };
const mix = JSON.parse(readFileSync(`${DIR}/results/mix.json`, 'utf8')) as { n: number; cases: MixCase[] };
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { bands: Record<string, { tried: number; detected: number; corner_rms_median_px: number; corner_worst_px: number }> };
const tiltedOut = readFileSync(`${DIR}/results/tilt_check_tilted.txt`, 'utf8').trim();
const flatOut = readFileSync(`${DIR}/results/tilt_check_flat.txt`, 'utf8').trim();

const BANDS = ['0-5', '5-15', '15-30', '30-45', '45-60', '60-70'];
const label = (b: string) => b.replace('-', ' to ') + '°';
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kase = (views: string, n = 20, flags: Case['flags'] = 'default') => {
  const c = data.cases.find((x) => x.views === views && x.n === n && x.flags === flags);
  expect(c, `${views} ${n} ${flags}`).toBeDefined();
  expect(c!.sessions).toHaveLength(20);
  expect(c!.sessions.every((s) => !s.failed)).toBe(true);
  return c!;
};
const med = (s: { [k: string]: unknown }[], key: string) => median(s.map((x) => x[key] as number));
const worseThan1 = (s: { model_worst: number }[]) => s.filter((x) => x.model_worst > 1).length;
const middleFx = (s: { fx: number }[]) => { const fx = s.map((x) => x.fx).sort((a, b) => a - b); return `${fx[5].toFixed(0)} to ${fx[14].toFixed(0)}`; };
const allFx = (s: { fx: number }[]) => { const fx = s.map((x) => x.fx).sort((a, b) => a - b); return `${fx[0].toFixed(0)} to ${fx[19].toFixed(0)}`; };

/** Rows of the markdown table whose header starts with the given cell. */
function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the numbers: one band of tilt per session', () => {
  const rows = table('Tilt');
  it('six bands and the mixed row', () => {
    expect(rows.map((r) => r[0])).toEqual([...BANDS.map(label), '5 to 45°, mixed']);
  });
  for (const r of rows) {
    it(r[0], () => {
      const band = r[0].startsWith('5 to 45') ? 'mixed-5-45' : BANDS[rows.indexOf(r)];
      const c = kase(band);
      expect(r[1]).toBe(med(c.sessions, 'rms').toFixed(3));
      expect(r[2]).toBe(band === 'mixed-5-45' ? '—' : pool.bands[band].corner_rms_median_px.toFixed(2));
      expect(r[3]).toBe(med(c.sessions, 'model_mean').toFixed(2));
      expect(r[4]).toBe(med(c.sessions, 'model_worst').toFixed(2));
      expect(r[5]).toBe(`${worseThan1(c.sessions)} of 20`);
      expect(r[6]).toBe(middleFx(c.sessions));
    });
  }
  it('text: RMS climbs from 0.089 to 0.274, corner error from 0.07 to 0.20', () => {
    expect(med(kase('0-5').sessions, 'rms').toFixed(3)).toBe('0.089');
    expect(med(kase('60-70').sessions, 'rms').toFixed(3)).toBe('0.274');
    const rms = BANDS.map((b) => med(kase(b).sessions, 'rms'));
    for (let i = 1; i < rms.length; i++) expect(rms[i]).toBeGreaterThanOrEqual(rms[i - 1]);
    expect(pool.bands['0-5'].corner_rms_median_px.toFixed(2)).toBe('0.07');
    expect(pool.bands['60-70'].corner_rms_median_px.toFixed(2)).toBe('0.20');
    expect(flat).toContain('from 0.089 to 0.274 px');
    expect(flat).toContain('from 0.07 to 0.20 px');
  });
  it('text: 15 to 60° within 0.7 to 0.8 px, mixed 0.5, flat 15 px, factor of twenty', () => {
    for (const b of ['15-30', '30-45', '45-60']) { const w = med(kase(b).sessions, 'model_worst'); expect(w).toBeGreaterThan(0.6); expect(w).toBeLessThan(0.8); }
    expect(med(kase('mixed-5-45').sessions, 'model_worst').toFixed(1)).toBe('0.5');
    expect(med(kase('0-5').sessions, 'model_worst').toFixed(0)).toBe('15');
    expect(Math.round(med(kase('0-5').sessions, 'model_worst') / med(kase('15-30').sessions, 'model_worst') / 10) * 10).toBe(20);
    expect(flat).toContain('0.66, 0.73 and 0.76 px');
    expect(flat).toContain('the worst camera by a factor of twenty');
  });
  it('text: 5 to 15° twice as bad as 15 to 30°, 14 of 20 over 1 px; 60 to 70° five times worse, 19 of 20', () => {
    const r = med(kase('5-15').sessions, 'model_worst') / med(kase('15-30').sessions, 'model_worst');
    expect(r).toBeGreaterThan(2); expect(r).toBeLessThan(2.5);
    expect(worseThan1(kase('5-15').sessions)).toBe(14);
    const s = med(kase('60-70').sessions, 'model_worst') / med(kase('15-30').sessions, 'model_worst');
    expect(Math.round(s)).toBe(5);
    expect(med(kase('60-70').sessions, 'model_worst').toFixed(2)).toBe('3.17');
    expect(worseThan1(kase('60-70').sessions)).toBe(19);
    expect(flat).toContain('five times the 15 to 30° band');
  });
  it('text: focal length within 1 px of 1500 for the middle sessions from 15 to 60°', () => {
    for (const b of ['15-30', '30-45', '45-60']) for (const s of [...kase(b).sessions].sort((a, c) => a.fx - c.fx).slice(5, 15)) expect(Math.abs(s.fx - 1500)).toBeLessThanOrEqual(1);
  });
});

describe('flat views: more images, fewer parameters', () => {
  const rows = table('Images, all under 5°');
  it('three rows', () => expect(rows.map((r) => `${r[0]} ${r[1]}`)).toEqual(['20 default', '60 default', '20 k3 and tangential fixed']));
  for (const r of rows) {
    it(`${r[0]} images, ${r[1]}`, () => {
      const c = kase('0-5', +r[0], r[1] === 'default' ? 'default' : 'fixed_k3_no_tangential');
      expect(r[2]).toBe(med(c.sessions, 'rms').toFixed(3));
      expect(r[3]).toBe(med(c.sessions, 'model_worst').toFixed(2));
      expect(r[4]).toBe(middleFx(c.sessions));
      expect(r[5]).toBe(allFx(c.sessions));
      if (r[1] !== 'default') expect(c.sessions.every((s) => s.k3 === 0)).toBe(true);
    });
  }
  it('text: 1462 to 3465 with twenty flat views, sixty still 4 px and a tail at 1701', () => {
    expect(allFx(kase('0-5').sessions)).toBe('1462 to 3465');
    expect(front).toContain('anywhere from 1462 to 3465 px');
    expect(med(kase('0-5', 60).sessions, 'model_worst').toFixed(0)).toBe('4');
    expect(allFx(kase('0-5', 60).sessions)).toMatch(/ to 1701$/);
    expect(flat).toContain('Sixty flat views were still 4 px wrong');
    expect(flat).toContain('the tail still reaches 1701');
    expect(+front.match(/drift by up to (\d+) %/)![1]).toBe(Math.round((3465 / 1500 - 1) * 10) * 10);
  });
  it('text: fixing k3 does nothing here', () => {
    expect(med(kase('0-5', 20, 'fixed_k3_no_tangential').sessions, 'model_worst')).toBeGreaterThan(5);
  });
});

describe('how many tilted views it takes', () => {
  const rows = table('Tilted images, of 20');
  it('nine counts, 20 images, 20 sessions each', () => {
    expect(mix.n).toBe(20);
    expect(rows.map((r) => +r[0])).toEqual(mix.cases.map((c) => c.tilted));
    expect(rows.map((r) => +r[0])).toEqual([0, 1, 2, 3, 4, 6, 8, 12, 20]);
    for (const c of mix.cases) expect(c.sessions).toHaveLength(20);
  });
  for (const r of rows) {
    it(`${r[0]} tilted`, () => {
      const c = mix.cases.find((x) => x.tilted === +r[0])!;
      expect(r[1]).toBe(med(c.sessions, 'model_worst').toFixed(2));
      expect(r[2]).toBe(`${worseThan1(c.sessions)} of 20`);
      expect(r[3]).toBe(middleFx(c.sessions));
      expect(r[4]).toBe(allFx(c.sessions));
    });
  }
  it('text: 60 px to 3 px with one tilted view, 1.1 with two, under 1 from six, 0.6 at twelve and twenty', () => {
    const w = (k: number) => med(mix.cases.find((x) => x.tilted === k)!.sessions, 'model_worst');
    expect(w(0).toFixed(0)).toBe('60'); expect(w(1).toFixed(0)).toBe('3'); expect(w(2).toFixed(1)).toBe('1.1');
    expect(w(6)).toBeLessThan(1); expect(w(6).toFixed(1)).toBe('0.8'); expect(w(12).toFixed(1)).toBe('0.6'); expect(w(20).toFixed(1)).toBe('0.6');
    expect(allFx(mix.cases[0].sessions)).toMatch(/ to 4434$/);
    expect(flat).toContain('had a median worst error of 60 px and a focal length as high as 4434');
    const fx1 = mix.cases.find((x) => x.tilted === 1)!.sessions.map((s) => s.fx).sort((a, b) => a - b);
    expect(Math.round(Math.max(Math.abs(fx1[5] - 1500), Math.abs(fx1[14] - 1500)))).toBe(6);
    const fx2 = mix.cases.find((x) => x.tilted === 2)!.sessions.map((s) => s.fx).sort((a, b) => a - b);
    expect(Math.round(Math.max(Math.abs(fx2[0] - 1500), Math.abs(fx2[19] - 1500)))).toBe(17);
    expect(flat).toContain('Two tilted views bring the worst session within 17 px');
  });
});

describe('one axis and steep views', () => {
  it('one axis: 1.07 px, 12 of 20, one session at 1539', () => {
    const c = kase('one-axis-20-40');
    expect(med(c.sessions, 'model_worst').toFixed(2)).toBe('1.07');
    expect(worseThan1(c.sessions)).toBe(12);
    expect(worseThan1(kase('15-30').sessions)).toBe(3);
    expect(allFx(c.sessions)).toMatch(/ to 1539$/);
    expect(flat).toContain('gave a worst model error of 1.07 px against 0.66 px');
    expect(flat).toContain('12 of 20 sessions were over 1 px against 3 of 20');
  });
  it('steep: 33 of 183 poses lost, worst corner 3.8 px, 42 % foreshortening, 36 px squares become 15', () => {
    const b = pool.bands['60-70'];
    expect(b.tried - b.detected).toBe(33); expect(b.tried).toBe(183);
    expect(b.corner_worst_px.toFixed(1)).toBe('3.8');
    expect(flat).toContain('gave up on 33 of 183 poses');
    expect(Math.round(Math.cos((65 * Math.PI) / 180) * 100)).toBe(42);
    const squareAtFarthest = (30 * 1500) / 1250;
    expect(Math.round(squareAtFarthest)).toBe(36);
    expect(Math.round(squareAtFarthest * Math.cos((65 * Math.PI) / 180))).toBe(15);
    for (const band of BANDS.slice(0, 5)) expect(pool.bands[band].tried).toBe(pool.bands[band].detected);
  });
  it('perspective: 10 % at 20°, about 1 % under 5°', () => {
    const ratio = (deg: number) => (1000 + 150 * Math.sin((deg * Math.PI) / 180)) / (1000 - 150 * Math.sin((deg * Math.PI) / 180));
    expect((ratio(20) - 1) * 100).toBeGreaterThan(10); expect((ratio(20) - 1) * 100).toBeLessThan(11);
    expect((ratio(2.5) - 1) * 100).toBeLessThan(1.5);
  });
});

describe('the script and its output', () => {
  it('the script in the guide is tilt_check.py', () => {
    const script = readFileSync(`${DIR}/tilt_check.py`, 'utf8').trim();
    expect(body).toContain('```python\n' + script + '\n```');
  });
  it('the two outputs are the saved ones', () => {
    expect(body).toContain('```text\n' + tiltedOut + '\n```');
    expect(body).toContain('```text\n' + flatOut + '\n```');
  });
  it('text: 12 % too long, halves 280 px apart against 3', () => {
    const fx = +flatOut.match(/fx ([\d.]+)/)![1];
    expect(Math.round((fx / 1500 - 1) * 100)).toBe(12);
    const [lo, hi] = flatOut.match(/fx ([\d.]+) to ([\d.]+)/)!.slice(1).map(Number);
    expect(Math.round((hi - lo) / 10) * 10).toBe(280);
    const [tlo, thi] = tiltedOut.match(/fx ([\d.]+) to ([\d.]+)/)!.slice(1).map(Number);
    expect(thi - tlo).toBeLessThan(3);
    expect(flatOut).toContain('RMS 0.091 px'); expect(tiltedOut).toContain('RMS 0.106 px');
    expect(flat).toContain('they disagree by 280 px');
  });
});

describe('the pool and the setup', () => {
  it('150 views per band, 120 drawn, 90 held out, OpenCV 4', () => {
    for (const b of [...BANDS, 'one-axis-20-40']) { expect(pool.bands[b].detected).toBe(150); expect(data.pool_sizes[b]).toBe(120); }
    expect(data.held_out_views).toBe(90);
    expect(data.opencv.startsWith('4.')).toBe(true);
    expect(flat).toContain('150 views per band');
    expect(flat).toContain('from the first 120 of that band');
    expect(flat).toContain('The last 30 views of the 5 to 15°, 15 to 30° and 30 to 45° bands are never drawn');
  });
});

describe('the figure', () => {
  const rows = boardTiltRowsFromGuide(md);
  it('six bands from the table, not the mixed row', () => {
    expect(rows.map((r) => r.label)).toEqual(BANDS.map((b) => `Tilted ${label(b)}`));
    expect(rows[0].lensText).toBe('14.86'); expect(rows[2].lensText).toBe('0.66'); expect(rows[5].rmsText).toBe('0.274');
  });
  it('the SVG on disk is what the table draws, and the alt text quotes its end points', () => {
    const svg = boardTiltFigureSvg(rows);
    expect(readFileSync('src/assets/guides/board-tilt-rms-vs-model-error.svg', 'utf8')).toBe(svg);
    for (const r of rows) { expect(svg).toContain(`>${r.rmsText}<`); expect(svg).toContain(`>${r.lensText}<`); }
    const alt = body.match(/!\[([^\]]+)\]\(\.\.\/\.\.\/assets\/guides\/board-tilt-rms-vs-model-error\.svg\)/)![1];
    expect(alt).toContain('from 0.089 to 0.274 px'); expect(alt).toContain('14.86 px'); expect(alt).toContain('0.66 px'); expect(alt).toContain('3.17 px');
  });
});
