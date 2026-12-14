import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { refocusFigureSvg, refocusRows } from './guideFigures';

/**
 * Every number in the refocus guide comes from the saved runs in docs/content/experiments/refocus/.
 * The tables, the figure and the numbers quoted in the text are recomputed here from the per-session results,
 * so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/refocus';
const md = readFileSync('src/content/guides/recalibrate-after-refocusing.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');

type Model = [number, number];
type Session = {
  far: { rms: number; fx: number; k1: number; model: Model };
  old_on_near: { rms: number; dz_pct_mean: number; model: Model; f_pct_off: number };
  touch_up: Record<string, { rms_all: number; f_pct_off: number; dz_pct_mean: number; model: Model }>;
  recalibrated: { rms: number; f_pct_off: number; k1: number; model: Model };
};
const S = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as {
  sessions: number; views: number; touch_up_views: number[]; k1: number;
  far: { focus_mm: number; f_px: number; z_range_mm: number[] }; near: { focus_mm: number; f_px: number; z_range_mm: number[] }; results: Session[];
};
const A = JSON.parse(readFileSync(`${DIR}/results/arithmetic.json`, 'utf8')) as {
  lenses_mm: number[]; pct: Record<string, number[]>;
  camera: { W: number; H: number; pitch_um: number; F_mm: number; f_px_far: number; f_px_near: number; focal_change_pct: number; corner_shift_px: number; fov_h_deg_far: number };
};
type BlurCase = { f_number: number | null; disc_px: number; sessions: { tried: number; detected: number; corner_err_px?: number; rms?: number; model?: Model }[] };
const B = JSON.parse(readFileSync(`${DIR}/results/blur.json`, 'utf8')) as { sessions: number; views: number; cases: BlurCase[] };
const G = JSON.parse(readFileSync(`${DIR}/results/gap.json`, 'utf8')) as { rows: { touch_vs_recal_covered: Model; pp_move_px: number }[] };
const P = JSON.parse(readFileSync(`${DIR}/results/shifted.json`, 'utf8')) as {
  pp_shift_px: number[]; sessions: number; results: { old_rms: number; touch_rms_all: number; recal_rms: number; touch_model: Model; recal_model: Model; touch_vs_recal_covered: Model; pp_move_px: number }[];
};
const check = readFileSync(`${DIR}/results/refocus_check_near.txt`, 'utf8').trim();

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const R = S.results;
const med = <T,>(pick: (r: Session) => T) => median(R.map(pick) as unknown as number[]);
const pct = (v: number, digits: number) => { const t = Math.abs(v).toFixed(digits); return (v < 0 ? '−' : '+') + t + ' %'; };

function table(firstHeader: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}

describe('the test as described', () => {
  it('camera, lens, focus distances and view counts', () => {
    expect(S.sessions).toBe(20); expect(S.views).toBe(20); expect(R).toHaveLength(20);
    expect(A.camera).toMatchObject({ W: 1280, H: 960, pitch_um: 3.45, F_mm: 8 });
    expect(flat).toContain(`${A.camera.W} × ${A.camera.H} px with ${A.camera.pitch_um} µm pixels behind an ${A.camera.F_mm} mm lens`);
    expect(flat).toContain(`a ${A.camera.fov_h_deg_far.toFixed(0)}° horizontal field`);
    expect(flat).toContain(`Focused at 1 m its focal length is ${A.camera.f_px_far.toFixed(1)} px; at 0.5 m it is ${A.camera.f_px_near.toFixed(1)} px, ${A.camera.focal_change_pct.toFixed(2)} % more`);
    expect(S.far.z_range_mm).toEqual([800, 1250]); expect(S.near.z_range_mm).toEqual([480, 650]);
    expect(flat).toContain('20 views with the lens focused at 1 m and the board 800 to 1250 mm away, tilted 5 to 40°');
    expect(flat).toContain('refocused to 0.5 m and 20 views were taken at 480 to 650 mm');
    expect(S.touch_up_views).toEqual([1, 3, 5]);
    expect(flat).toContain(`${A.camera.corner_shift_px.toFixed(1)} px for 0.8 % on a 1280 × 960 image`);
  });
});

describe('the thin-lens table', () => {
  it('matches arithmetic.json', () => {
    const rows = table('Lens');
    expect(rows.map((r) => r[0])).toEqual(A.lenses_mm.map((f) => `${f} mm`));
    for (const r of rows) {
      const f = r[0].replace(' mm', '');
      expect(r.slice(1)).toEqual(A.pct[f].map((p) => `${p.toFixed(1)} %`));
    }
    expect(flat).toContain('0.8 % for an 8 mm lens turned from 1 m to 0.5 m, 5.6 % for a 50 mm lens');
    expect(A.pct['8'][2].toFixed(1)).toBe('0.8'); expect(A.pct['50'][2].toFixed(1)).toBe('5.6');
  });
});

describe('after the refocus', () => {
  it('the table of repairs matches sessions.json', () => {
    const rows = table('Calibration used after refocusing to 0.5 m');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual(['The old one, as it is', med((r) => r.old_on_near.rms).toFixed(3), pct(med((r) => r.old_on_near.f_pct_off), 2), pct(med((r) => r.old_on_near.dz_pct_mean), 2),
      med((r) => r.old_on_near.model[0]).toFixed(2), med((r) => r.old_on_near.model[1]).toFixed(2)]);
    for (const [i, n] of S.touch_up_views.entries()) {
      const k = String(n);
      expect(rows[i + 1]).toEqual([`Focal length refitted from ${n} new ${n === 1 ? 'view' : 'views'}`, med((r) => r.touch_up[k].rms_all).toFixed(3), pct(med((r) => r.touch_up[k].f_pct_off), 3),
        pct(med((r) => r.touch_up[k].dz_pct_mean), 3), med((r) => r.touch_up[k].model[0]).toFixed(2), med((r) => r.touch_up[k].model[1]).toFixed(2)]);
    }
    expect(rows[4]).toEqual(['Full recalibration, 20 new views', med((r) => r.recalibrated.rms).toFixed(3), pct(med((r) => r.recalibrated.f_pct_off), 3), '—',
      med((r) => r.recalibrated.model[0]).toFixed(2), med((r) => r.recalibrated.model[1]).toFixed(2)]);
  });
  it('the numbers in the text', () => {
    const worst = med((r) => r.old_on_near.model[1]).toFixed(1), mean = med((r) => r.old_on_near.model[0]).toFixed(1);
    expect(flat).toContain(`The old calibration is ${worst} px wrong at the worst pixel and ${mean} px wrong on average`);
    expect(flat).toContain(`Before the refocus the same calibration was ${med((r) => r.far.model[1]).toFixed(2)} px wrong at worst`);
    expect(flat).toContain(`It rose from ${med((r) => r.far.rms).toFixed(3)} px before the refocus to ${med((r) => r.old_on_near.rms).toFixed(3)} px after`);
    expect(flat).toContain(`the model within ${med((r) => r.touch_up['1'].model[1]).toFixed(2)} px at the worst pixel, where the 20-view recalibration reached ${med((r) => r.recalibrated.model[1]).toFixed(2)} px`);
    expect(Math.abs(med((r) => r.touch_up['1'].f_pct_off))).toBeLessThan(0.01);
    expect(flat).toContain(`k1 of ${med((r) => r.recalibrated.k1).toFixed(4).replace('-', '−')} against ${med((r) => r.far.k1).toFixed(4).replace('-', '−')}, with ${String(S.k1).replace('-', '−')} the truth`);
    expect(Math.round(Math.abs(med((r) => r.old_on_near.dz_pct_mean)) / 100 * 500)).toBe(4);
    expect(flat).toContain('4 mm at 0.5 m');
  });
});

describe('the principal-point case and the gap', () => {
  it('shifted.json and gap.json', () => {
    expect(P.pp_shift_px).toEqual([4, -3]); expect(P.sessions).toBe(10); expect(P.results).toHaveLength(10);
    expect(flat).toContain('by 4 px right and 3 px up');
    const m = (f: (r: (typeof P.results)[0]) => number) => median(P.results.map(f));
    expect(flat).toContain(`from ${m((r) => r.old_rms).toFixed(3)} to ${m((r) => r.touch_rms_all).toFixed(3)} px, but left the model ${m((r) => r.touch_model[1]).toFixed(1)} px wrong at worst`);
    expect(flat).toContain(`${m((r) => r.pp_move_px).toFixed(1)} px from the old one, and reached ${m((r) => r.recal_model[1]).toFixed(2)} px`);
    const a = G.rows.map((r) => r.touch_vs_recal_covered[0]), b = P.results.map((r) => r.touch_vs_recal_covered[0]);
    expect(G.rows).toHaveLength(20);
    expect(flat).toContain(`the two differed by ${median(a).toFixed(3)} px on average, under 0.15 px in ${a.filter((x) => x < 0.15).length} of 20 sessions`);
    expect(flat).toContain(`by ${median(b).toFixed(2)} px, at or above 0.15 px in ${b.filter((x) => x >= 0.15).length} of 10`);
  });
});

describe('the aperture table', () => {
  it('matches blur.json', () => {
    expect(B.sessions).toBe(10); expect(B.views).toBe(20);
    const rows = table('Aperture');
    expect(rows).toHaveLength(B.cases.length);
    for (const [i, c] of B.cases.entries()) {
      const ok = c.sessions.filter((s) => s.rms !== undefined);
      expect(rows[i]).toEqual([c.f_number === null ? 'in focus' : `f/${c.f_number}`, `${c.disc_px.toFixed(1)} px`,
        `${c.sessions.reduce((t, s) => t + s.detected, 0)} of ${c.sessions.reduce((t, s) => t + s.tried, 0)}`,
        median(ok.map((s) => s.corner_err_px!)).toFixed(3), median(ok.map((s) => s.rms!)).toFixed(3), median(ok.map((s) => s.model![1])).toFixed(2)]);
    }
    const f14 = B.cases.find((c) => c.f_number === 1.4)!, f28 = B.cases.find((c) => c.f_number === 2.8)!;
    expect(flat).toContain(`At ${f14.disc_px.toFixed(1)} px the corners were ${median(f14.sessions.map((s) => s.corner_err_px!)).toFixed(3)} px off and the model ${median(f14.sessions.map((s) => s.model![1])).toFixed(1)} px`);
    expect(flat).toContain(`A ${f28.disc_px.toFixed(1)} px disc left the corner error at ${median(f28.sessions.map((s) => s.corner_err_px!)).toFixed(3)} px`);
  });
});

describe('the script and the figure', () => {
  it('the script in the guide is the one in the experiment folder, and its output is printed as saved', () => {
    const script = readFileSync(`${DIR}/refocus_check.py`, 'utf8').trim();
    expect(body).toContain('```python\n' + script + '\n```');
    expect(body).toContain('```text\n' + check + '\n```');
    const short = readFileSync(`${DIR}/arithmetic.py`, 'utf8');
    expect(short).toContain('F * s / (s - F)');
  });
  it('the figure is built from the saved sessions', () => {
    const rows = refocusRows(R, P.results);
    expect(rows.map((r) => r.rmsText)).toEqual([med((r) => r.far.rms).toFixed(3), med((r) => r.old_on_near.rms).toFixed(3), med((r) => r.touch_up['1'].rms_all).toFixed(3), med((r) => r.recalibrated.rms).toFixed(3), median(P.results.map((r) => r.touch_rms_all)).toFixed(3)]);
    const svg = readFileSync('src/assets/guides/refocus-rms-vs-model-error.svg', 'utf8');
    expect(svg).toBe(refocusFigureSvg(rows));
    for (const r of rows.slice(0, 4)) expect(flat).toContain(`${r.lensText} px`);
  });
  it('frontmatter', () => {
    const title = front.match(/^title: "(.*)"/m)![1], desc = front.match(/^description: "(.*)"/m)![1];
    expect(title.length).toBeLessThanOrEqual(46); expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect((front.match(/^  - q: /gm) ?? []).length).toBe(5);
  });
});
