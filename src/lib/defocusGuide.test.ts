import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { defocusFigureSvg, defocusRows, DEFOCUS_FIGURE_READERS, DEFOCUS_FIGURE_DISCS } from './guideFigures';

/**
 * Every number in the defocus guide comes from the saved runs in docs/content/experiments/defocus/.
 * The tables, the figure, the script output and the numbers quoted in the text are recomputed here from the per-view
 * and per-session results, so a number changed by hand in the guide fails.
 */
const DIR = 'docs/content/experiments/defocus';
const md = readFileSync('src/content/guides/checkerboard-vs-charuco-out-of-focus.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
const text = (front + body).replace(/\s+/g, ' ');

type Count = { read: number; of: number; corners_median: number | null; corner_rms_median_px: number | null };
type Band = { z_mm: [number, number]; poses: number; square_px_median: number; square_px_min: number; square_px_max: number; discs: Record<string, Record<string, Count>> };
type Session = { rms: number; fx: number; model_mean: number; model_worst: number };
type Case = { band: string; disc: number; det: string; read: number; of: number; sessions: Session[] };
type AsChecker = { disc: number; det: string; read: number; of: number; corner_rms_median_px: number | null; sessions: Session[] };
type Ablation = Record<string, Record<string, { read: number; corners_median: number | null }>>;
const pool = JSON.parse(readFileSync(`${DIR}/results/pool_summary.json`, 'utf8')) as { opencv: string; bands: Record<string, Band> };
const data = JSON.parse(readFileSync(`${DIR}/results/sessions.json`, 'utf8')) as { opencv: string; sessions: number; views: number; cases: Case[] };
const asChecker = JSON.parse(readFileSync(`${DIR}/results/as_checker.json`, 'utf8')) as { cases: AsChecker[] };
const ablation = JSON.parse(readFileSync(`${DIR}/results/tuned_ablation.json`, 'utf8')) as { poses: number; discs: Ablation };
const arith = JSON.parse(readFileSync(`${DIR}/results/arithmetic.json`, 'utf8')) as { pitch_um: number; lenses_mm: number[]; f_numbers: number[]; cases: { focus_mm: number; object_mm: number; lenses: { focal_mm: number; disc_px: number[] }[] }[]; boards: { z_mm: number; square_px: number; marker_px: number; bit_px_6x6: number; bit_px_4x4: number }[] };
const checkOut = readFileSync(`${DIR}/results/blur_check_charuco.txt`, 'utf8').trim();
const checkerOut = readFileSync(`${DIR}/results/blur_check_checker.txt`, 'utf8').trim();

const MID = 'mid-700-1250', NEAR = 'near-450-650';
const READERS = ['charuco6', 'charuco6-tuned', 'charuco4', 'checker-sb', 'checker-legacy'];
const LABEL: Record<string, string> = { 'charuco6': 'ChArUco 6 × 6', 'charuco6-tuned': 'ChArUco 6 × 6, tuned', 'charuco4': 'ChArUco 4 × 4', 'checker-sb': 'Checkerboard, SB', 'checker-legacy': 'Checkerboard, legacy' };
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const count = (band: string, disc: number, det: string) => { const c = pool.bands[band].discs[String(disc)]?.[det]; expect(c, `${band} ${disc} ${det}`).toBeDefined(); return c; };
const kase = (band: string, disc: number, det: string) => { const c = data.cases.find((x) => x.band === band && x.disc === disc && x.det === det); expect(c, `${band} ${disc} ${det}`).toBeDefined(); return c!; };
const med = (s: Session[], key: keyof Session) => median(s.map((x) => x[key]));
const worst = (band: string, disc: number, det: string) => { const c = kase(band, disc, det); expect(c.sessions).toHaveLength(20); return med(c.sessions, 'model_worst'); };
const sq = pool.bands[MID].square_px_median, sqNear = pool.bands[NEAR].square_px_median;
const bit6 = (sq * 22) / 30 / 8;

/** Rows of the markdown table whose header starts with the given cell. */
function table(firstHeader: string, secondHeader?: string): string[][] {
  const lines = body.split('\n'); const i = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`) && (!secondHeader || l.includes(`| ${secondHeader} |`)));
  expect(i, firstHeader).toBeGreaterThan(0);
  const rows: string[][] = [];
  for (let j = i + 2; j < lines.length && lines[j].startsWith('|'); j++) rows.push(lines[j].split('|').slice(1, -1).map((c) => c.trim()));
  return rows;
}
const cell = (c: Count) => (c.read ? `${c.read} (${c.corners_median!.toFixed(0)})` : '0');

describe('the arithmetic table', () => {
  const rows = table('Lens');
  it('five lenses, two focus cases, f/2.8 and f/8, 3.45 µm pixels', () => {
    expect(arith.pitch_um).toBe(3.45); expect(arith.f_numbers).toEqual([2.8, 8]);
    expect(arith.cases.map((c) => [c.focus_mm, c.object_mm])).toEqual([[1000, 500], [2000, 800]]);
    expect(rows.map((r) => r[0])).toEqual(arith.lenses_mm.map((f) => `${f} mm`));
    rows.forEach((r, i) => {
      const thin = (F: number, s: number, z: number, N: number) => ((F * F / N) * Math.abs(z - s)) / (z * (s - F)) / (3.45 / 1000);
      expect(r[1]).toBe(`${arith.cases[0].lenses[i].disc_px[0].toFixed(1)} px`); expect(r[2]).toBe(`${arith.cases[0].lenses[i].disc_px[1].toFixed(1)} px`);
      expect(r[3]).toBe(`${arith.cases[1].lenses[i].disc_px[0].toFixed(1)} px`); expect(r[4]).toBe(`${arith.cases[1].lenses[i].disc_px[1].toFixed(1)} px`);
      expect(arith.cases[0].lenses[i].disc_px[0]).toBeCloseTo(thin(arith.lenses_mm[i], 1000, 500, 2.8), 6);
    });
  });
  it('text: 45 px squares, 33 px markers, 4.1 and 5.5 px per bit at 1 m', () => {
    const b = arith.boards.find((x) => x.z_mm === 1000)!;
    expect(b.square_px.toFixed(0)).toBe('45'); expect(b.marker_px.toFixed(0)).toBe('33'); expect(b.bit_px_6x6.toFixed(1)).toBe('4.1'); expect(b.bit_px_4x4.toFixed(1)).toBe('5.5');
    expect(flat).toContain('a square is 45 px, a marker 33 px, and a bit of a 6 × 6 marker 4.1 px, with its border, or 5.5 px for a 4 × 4 marker');
  });
});

describe('the test as described', () => {
  it('bands, poses, squares', () => {
    expect(pool.bands[MID].z_mm).toEqual([700, 1250]); expect(pool.bands[MID].poses).toBe(100);
    expect(pool.bands[NEAR].z_mm).toEqual([450, 650]); expect(pool.bands[NEAR].poses).toBe(60);
    expect(sq.toFixed(0)).toBe('41'); expect(sqNear.toFixed(0)).toBe('74');
    expect(`${pool.bands[MID].square_px_min.toFixed(0)} to ${pool.bands[MID].square_px_max.toFixed(0)} px`).toBe('24 to 60 px');
    expect(flat).toContain('so the squares are 24 to 60 px and 41 px in the median. Sixty more poses at 0.45 to 0.65 m, 74 px squares.');
    expect(Object.keys(pool.bands[MID].discs).map(Number)).toEqual([0, 3, 5, 7, 10, 14, 20, 28]);
    expect(Object.keys(pool.bands[NEAR].discs).map(Number)).toEqual([0, 10, 20, 28, 40]);
    expect(data.sessions).toBe(20); expect(data.views).toBe(20);
    expect(((sq * 22) / 30).toFixed(0)).toBe('30'); expect(bit6.toFixed(1)).toBe('3.7'); expect(((sq * 22) / 30 / 6).toFixed(1)).toBe('5.0');
    expect(flat).toContain('The markers are 30 px here and a 6 × 6 bit is 3.7 px');
    expect(flat).toContain('The 4 × 4 dictionary has 5.0 px bits on the same 30 px marker');
  });
});

describe('which reader still finds the board', () => {
  const rows = table('Disc', 'Share of a square');
  it('eight discs', () => expect(rows.map((r) => r[0])).toEqual(DEFOCUS_FIGURE_DISCS.map((d) => `${d} px`)));
  for (const r of rows) {
    it(r[0], () => {
      const d = parseInt(r[0]);
      expect(r[1]).toBe(`${Math.round((d / sq) * 100)} %`);
      READERS.forEach((det, k) => expect(r[2 + k]).toBe(cell(count(MID, d, det))));
    });
  }
  it('text: 86 views and 33 corners at 5 px, 19 at 7, none at 10; 4 × 4 53 % at 7; tuned 85 % and 13 %', () => {
    expect(count(MID, 5, 'charuco6').read).toBe(86); expect(count(MID, 5, 'charuco6').corners_median).toBe(33);
    expect(count(MID, 7, 'charuco6').read).toBe(19); expect(count(MID, 10, 'charuco6').read).toBe(0);
    expect(count(MID, 7, 'charuco4').read).toBe(53); expect(count(MID, 7, 'charuco6-tuned').read).toBe(85); expect(count(MID, 7, 'charuco6-tuned').corners_median).toBe(54);
    expect(count(MID, 10, 'charuco6-tuned').read).toBe(13);
    expect(flat).toContain('lost views at 5 px, and the views it kept came back with 33 corners instead of 54. At 7 px it read 19 views; at 10 px none.');
    expect(flat).toContain('went one step further, 53 % at 7 px. The tuned reader did better than that, 85 % at 7 px with every corner, and still 13 % at 10 px');
    expect((5 / bit6).toFixed(1)).toBe('1.3'); expect((7 / bit6).toFixed(1)).toBe('1.9'); expect((10 / bit6).toFixed(1)).toBe('2.7');
    expect(text).toContain('under 1.4 bits'); expect(text).toContain('all by 2.7');
    for (const d of [0, 3, 5, 7, 10, 14, 20, 28]) expect(count(MID, d, 'checker-sb').read).toBe(100);
    for (const d of [0, 3, 5, 7, 10, 14]) expect(count(MID, d, 'checker-legacy').read).toBe(100);
    expect(count(MID, 20, 'checker-legacy').read).toBe(99); expect(count(MID, 28, 'checker-legacy').read).toBe(80);
  });
});

describe('what the blur does to the calibration', () => {
  const rows = table('Disc', 'Reader');
  it('sixteen rows, each a case with twenty sessions', () => {
    expect(rows).toHaveLength(16);
    for (const r of rows) {
      const d = parseInt(r[0]); const det = Object.keys(LABEL).find((k) => LABEL[k] === r[1])!; expect(det, r[1]).toBeDefined();
      const c = kase(MID, d, det); expect(c.sessions).toHaveLength(20);
      expect(r[2]).toBe(String(c.read));
      expect(r[3]).toBe(count(MID, d, det).corner_rms_median_px!.toFixed(3));
      expect(r[4]).toBe(med(c.sessions, 'rms').toFixed(3));
      expect(r[5]).toBe(med(c.sessions, 'model_worst').toFixed(2));
    }
  });
  it('text: SB 0.05 px sharp, 0.10 at 14 px, model 0.5 to 0.7 px to 20 px, 2.5 at 28; legacy 3.55 at 20 and 21 px at 28', () => {
    expect(count(MID, 0, 'checker-sb').corner_rms_median_px!.toFixed(2)).toBe('0.05'); expect(count(MID, 14, 'checker-sb').corner_rms_median_px!.toFixed(2)).toBe('0.10');
    const sb = [0, 3, 5, 7, 10, 14, 20].map((d) => worst(MID, d, 'checker-sb'));
    expect(Math.min(...sb)).toBeGreaterThanOrEqual(0.4); expect(Math.max(...sb)).toBeLessThanOrEqual(0.7);
    expect(worst(MID, 28, 'checker-sb').toFixed(1)).toBe('2.5');
    expect(worst(MID, 20, 'checker-legacy').toFixed(2)).toBe('3.55'); expect(worst(MID, 28, 'checker-legacy').toFixed(0)).toBe('21');
    expect(count(MID, 20, 'checker-legacy').corner_rms_median_px!.toFixed(1)).toBe('0.2'); expect(count(MID, 28, 'checker-legacy').corner_rms_median_px!.toFixed(1)).toBe('1.5');
    expect(med(kase(MID, 28, 'checker-legacy').sessions, 'rms').toFixed(1)).toBe('1.8');
    expect(flat).toContain('found them to 0.05 px when sharp and still to 0.10 px through a 14 px disc; the model stayed between 0.5 and 0.7 px all the way to 20 px');
    expect(flat).toContain('at 20 px its corners were 0.2 px off and the model 3.55 px; at 28 px the corners were 1.5 px off and the model 21 px, with an RMS of 1.8 px');
  });
  it('text: ChArUco corners 0.094 against 0.049, models 1.18 against 0.63; tuned 1.74 at 7 px', () => {
    expect(count(MID, 0, 'charuco6').corner_rms_median_px!.toFixed(3)).toBe('0.094'); expect(count(MID, 0, 'checker-sb').corner_rms_median_px!.toFixed(3)).toBe('0.049');
    expect(worst(MID, 0, 'charuco6').toFixed(2)).toBe('1.18'); expect(worst(MID, 0, 'checker-sb').toFixed(2)).toBe('0.63');
    expect(worst(MID, 7, 'charuco6-tuned').toFixed(2)).toBe('1.74');
    expect(flat).toContain('placed them at 0.094 px against 0.049 for the SB reader, and the twenty-view models followed, 1.18 against 0.63 px');
    expect(flat).toContain("The tuned reader's 85 views at 7 px calibrated to 1.74 px");
    expect(count(MID, 0, 'checker-legacy').corner_rms_median_px!.toFixed(3)).toBe('0.040');
    expect(flat).toContain('0.049 against 0.040 px');
  });
});

describe('the larger board', () => {
  const rows = table('Disc', 'SB model error, worst');
  it('five discs, reads per reader, SB model error', () => {
    expect(rows.map((r) => r[0])).toEqual(['0 px', '10 px', '20 px', '28 px', '40 px']);
    for (const r of rows) {
      const d = parseInt(r[0]);
      expect(r[1]).toBe(`${Math.round((d / sqNear) * 100)} %`);
      READERS.forEach((det, k) => expect(r[2 + k]).toBe(String(count(NEAR, d, det).read)));
      if (d === 40) { expect(r[7]).toBe('—'); expect(count(NEAR, 40, 'checker-sb').read).toBe(0); }
      else expect(r[7]).toBe(worst(NEAR, d, 'checker-sb').toFixed(2));
    }
  });
  it('text: 56 of 60 at 10 px, 1.5 bits; none at 20 px, 3 bits; SB 0.92 at 28; legacy 14 views at 40 px, corners 1.9 px off; 6.8 px per bit', () => {
    const bitNear = (sqNear * 22) / 30 / 8; expect(bitNear.toFixed(1)).toBe('6.8'); expect((10 / bitNear).toFixed(1)).toBe('1.5'); expect((20 / bitNear).toFixed(0)).toBe('3');
    expect(count(NEAR, 10, 'charuco6').read).toBe(56); expect(count(NEAR, 20, 'charuco6').read).toBe(0);
    expect(worst(NEAR, 28, 'checker-sb').toFixed(2)).toBe('0.92');
    expect(count(NEAR, 40, 'checker-legacy').read).toBe(14); expect(count(NEAR, 40, 'checker-legacy').corner_rms_median_px!.toFixed(1)).toBe('1.9');
    expect(((sqNear * 22) / 30).toFixed(0)).toBe('54');
    expect(flat).toContain('74 px squares and 54 px markers, 6.8 px per bit');
    expect(flat).toContain('read 56 of 60 views at 10 px, 1.5 bits, and none at 20 px, 3 bits');
    expect(flat).toContain('calibrated to 0.92 px; at 40 px it found nothing, while the legacy reader still found 14 views, with corners 1.9 px off');
  });
});

describe('what the tuned reader did', () => {
  const rows = table('Reader setting');
  const NAMES: Record<string, string> = { 'Default': 'default', 'tryRefineMarkers': 'tryRefineMarkers', 'errorCorrectionRate 1.0': 'errorCorrectionRate 1.0', 'perspectiveRemovePixelPerCell 8, margin 0.3': 'perspectiveRemovePixelPerCell 8, margin 0.3', 'adaptiveThreshWinSizeMax 73': 'adaptiveThreshWinSizeMax 73', 'polygonalApproxAccuracyRate 0.05': 'polygonalApproxAccuracyRate 0.05', 'All of the above': 'all of the above' };
  it('seven settings at 5 and 7 px, 100 poses', () => {
    expect(ablation.poses).toBe(100); expect(rows.map((r) => r[0])).toEqual(Object.keys(NAMES));
    for (const r of rows) {
      const a = ablation.discs['5'][NAMES[r[0]]], b = ablation.discs['7'][NAMES[r[0]]];
      expect(r[1]).toBe(`${a.read} (${a.corners_median!.toFixed(0)})`); expect(r[2]).toBe(`${b.read} (${b.corners_median!.toFixed(0)})`);
    }
    expect(ablation.discs['7']['tryRefineMarkers'].read).toBeGreaterThan(2 * ablation.discs['7']['default'].read);
    expect(ablation.discs['7']['tryRefineMarkers'].corners_median).toBe(54);
  });
});

describe('a ChArUco board read as a checkerboard', () => {
  const rows = table('Disc', 'Legacy reader');
  it('five discs, both readers', () => {
    expect(rows.map((r) => r[0])).toEqual(['0 px', '5 px', '7 px', '10 px', '14 px']);
    for (const r of rows) {
      const d = parseInt(r[0]);
      [['charuco6-as-checker-legacy', 1], ['charuco6-as-checker-sb', 4]].forEach(([det, k]) => {
        const c = asChecker.cases.find((x) => x.disc === d && x.det === det)!; expect(c, `${det} ${d}`).toBeDefined(); expect(c.of).toBe(100); expect(c.sessions).toHaveLength(20);
        expect(r[k as number]).toBe(String(c.read)); expect(r[(k as number) + 1]).toBe(c.corner_rms_median_px!.toFixed(3)); expect(r[(k as number) + 2]).toBe(med(c.sessions, 'model_worst').toFixed(2));
      });
    }
  });
  it('text: legacy corners 0.3 to 1.5 px off, models 4 to 9 px through 10 px; SB about half the views, 2 to 5 px', () => {
    const legacy = (d: number) => asChecker.cases.find((x) => x.disc === d && x.det === 'charuco6-as-checker-legacy')!;
    const sb = (d: number) => asChecker.cases.find((x) => x.disc === d && x.det === 'charuco6-as-checker-sb')!;
    const le = [0, 5, 7, 10, 14].map((d) => legacy(d).corner_rms_median_px!); expect(Math.min(...le)).toBeGreaterThanOrEqual(0.25); expect(Math.max(...le).toFixed(1)).toBe('1.5');
    const lm = [0, 5, 7, 10].map((d) => med(legacy(d).sessions, 'model_worst')); expect(Math.min(...lm)).toBeGreaterThanOrEqual(3.5); expect(Math.max(...lm)).toBeLessThanOrEqual(9);
    const lr = [0, 5, 7, 10].map((d) => med(legacy(d).sessions, 'rms')); expect(Math.min(...lr).toFixed(1)).toBe('0.3'); expect(Math.max(...lr).toFixed(1)).toBe('0.9');
    const sr = [0, 5, 7, 10, 14].map((d) => sb(d).read); expect(Math.min(...sr)).toBeGreaterThanOrEqual(45); expect(Math.max(...sr)).toBeLessThanOrEqual(67);
    const sm = [0, 5, 7, 10, 14].map((d) => med(sb(d).sessions, 'model_worst')); expect(Math.min(...sm)).toBeGreaterThanOrEqual(2); expect(Math.max(...sm)).toBeLessThanOrEqual(5.5);
    expect(flat).toContain('placed the corners 0.3 to 1.5 px off: the marker is 4 mm from the corner');
    expect(flat).toContain('found the board in about half the views, and its models were 2 to 5 px wrong too');
    expect(flat).toContain('The RMS said 0.4 to 0.9 px; the model was 4 to 9 px wrong.');
  });
});

describe('the figure', () => {
  const rows = defocusRows(pool.bands[MID].discs);
  it('five readers by eight discs, percentages of 100 views', () => {
    expect(rows.map((r) => r.label)).toEqual(DEFOCUS_FIGURE_READERS.map((r) => r[1]));
    rows.forEach((r, i) => expect(r.pct).toEqual(DEFOCUS_FIGURE_DISCS.map((d) => count(MID, d, READERS[i]).read)));
  });
  it('matches the committed SVG and the alt text', () => {
    const svg = readFileSync('src/assets/guides/defocus-views-read-by-reader.svg', 'utf8');
    expect(svg).toBe(defocusFigureSvg(rows, sq));
    const alt = body.match(/!\[([^\]]+)\]\(\.\.\/\.\.\/assets\/guides\/defocus-views-read-by-reader\.svg\)/)![1];
    expect(alt.length).toBeLessThanOrEqual(300);
    expect(alt).toContain(`ChArUco 6 × 6: 100 % at 0 and 3 px, ${rows[0].pct[2]} at 5, ${rows[0].pct[3]} at 7, 0 from 10`);
    expect(alt).toContain(`Tuned: ${rows[1].pct[2]} at 5, ${rows[1].pct[3]} at 7, ${rows[1].pct[4]} at 10`);
    expect(alt).toContain(`4 × 4: ${rows[2].pct[2]}, ${rows[2].pct[3]}, ${rows[2].pct[4]}`);
    expect(alt).toContain(`legacy ${rows[4].pct[6]} at 20, ${rows[4].pct[7]} at 28`);
  });
});

describe('the script and its output', () => {
  it('the script in the guide is the file in the experiment folder', () => {
    const file = readFileSync(`${DIR}/blur_check.py`, 'utf8').trim();
    expect(body).toContain('```python\n' + file + '\n```');
  });
  it('the printed output is the saved run, and the text quotes it', () => {
    expect(body).toContain('```text\n' + checkOut + '\n```');
    expect(checkOut).toContain('8 of 8 images measured: squares 44 px, edge width 7.2 px, a defocus disc of about 11 px, 25 % of a square');
    expect(checkOut).toContain('ChArUco reader: 0 of 8 images');
    expect(checkerOut).toContain('8 of 8 images measured: squares 44 px, edge width 7.4 px');
    expect(flat).toContain('rendered behind the same disc, 7.4 px');
    expect(flat).toContain('The disc it infers, 11 px');
    expect((7 / sq) < 0.2 && (7 / sq) > 0.15).toBe(true);
  });
});

describe('front matter', () => {
  it('title fits, description 120 to 160 characters, date, related guides exist', () => {
    const title = front.match(/^title: "(.*)"$/m)![1]; expect(title.length).toBeLessThanOrEqual(46);
    const desc = front.match(/^description: "(.*)"$/m)![1]; expect(desc.length).toBeGreaterThanOrEqual(120); expect(desc.length).toBeLessThanOrEqual(160);
    expect(front).toContain('date: 2026-12-28');
    for (const slug of JSON.parse(front.match(/^related: (\[.*\])$/m)![1]) as string[]) expect(() => readFileSync(`src/content/guides/${slug}.md`)).not.toThrow();
  });
  it('key rule and FAQ quote the saved numbers', () => {
    expect(front).toContain('lost views at a 5 px defocus disc and read nothing at 10 px, about 2.7 marker bits');
    expect(front).toContain('read every view through a 28 px disc and the calibration stayed within 0.7 px to 20 px');
    expect(text).toContain('85 % of the views at 7 px instead of 19 %'); expect(front).toContain('bought one step, to 7 px');
    expect(pool.opencv.startsWith('4.')).toBe(true); expect(data.opencv).toBe(pool.opencv);
  });
});
