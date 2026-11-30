import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * The corner-detection guide. Every number is recomputed from the saved rows in
 * docs/content/experiments/corner-detection/results/ (139 rows of 100 rendered views, plus the definition table);
 * the scripts in the text are the files that were run and their output is the saved output.
 */
const DIR = 'docs/content/experiments/corner-detection';
const md = readFileSync('src/content/guides/corner-detection-troubleshooting.md', 'utf8');
const front = md.slice(0, md.indexOf('---', 4));
const body = md.slice(md.indexOf('---', 4) + 3);
const flat = body.replace(/\s+/g, ' ');
type Row = { name: string; views: number; markers?: number; markers_total?: number; corners?: number; corners_in_image?: number; corners_wrong?: number;
  views_complete?: number; views_third?: number; classic?: number; sb?: number; classic_wrong?: number; sb_wrong?: number };
const saved = JSON.parse(readFileSync(`${DIR}/results/rows.json`, 'utf8')) as { opencv: string; views_per_row: number; rows: Row[] };
const R = new Map(saved.rows.map((r) => [r.name, r]));
const row = (n: string) => { const r = R.get(n); if (!r) throw new Error(`no row ${n}`); return r; };
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(0)} %`;
const cor = (n: string) => pct(row(n).corners!, row(n).corners_in_image!);
const mk = (n: string) => pct(row(n).markers!, row(n).markers_total!);
const thousands = (v: number) => v.toLocaleString('en-US');

/** Cells of the first table after a heading or a sentence, header and rule rows left out. */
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

describe('corner detection guide: the run behind it', () => {
  it('is 139 rows of 100 views on OpenCV 5.1', () => {
    expect(saved.rows).toHaveLength(139);
    expect(saved.views_per_row).toBe(100);
    expect(saved.opencv.startsWith('5.1')).toBe(true);
    for (const r of saved.rows) expect(r.views).toBe(100);
    expect(flat).toContain('Each row of each table is 100 views');
    expect(flat).toContain('with OpenCV 5.1 and default settings');
  });

  it('says up front that it is a simulation and ends with what the test is not', () => {
    expect(body.trimStart().startsWith('**This page is a simulation.**')).toBe(true);
    expect(body.indexOf('## What we got wrong')).toBeGreaterThan(0);
    expect(body.indexOf('## What this test is not')).toBeGreaterThan(body.indexOf('## What we got wrong'));
  });
});

describe('corner detection guide: size and tilt', () => {
  const bits = ['1.5', '2.0', '2.5', '3.0', '4.0', '5.5'], tilts = ['0-5', '20-30', '40-50', '55-65'];

  it('the table is the saved result', () => {
    const t = tableAfter('### Too small, too tilted');
    expect(t).toHaveLength(bits.length);
    t.forEach((cells, i) => {
      expect(cells[0]).toBe(bits[i]);
      expect(cells[1]).toBe(String(Math.round((+bits[i] * 8 * 25) / 18)));
      expect(cells.slice(2)).toEqual(tilts.map((tl) => cor(`size/bit${bits[i]}/tilt${tl}`).replace(' %', '')));
    });
  });

  it('the sentences around it quote it', () => {
    const r3 = row('size/bit3.0/tilt0-5'), r25 = row('size/bit2.5/tilt0-5');
    expect(flat).toContain(`The 100 at 3 px square-on is ${thousands(r3.corners!)} of ${thousands(r3.corners_in_image!)} corners, and ${r3.views_complete} of the 100 views were complete. At 2.5 px only ${r25.views_complete} views were complete.`);
    expect(flat).toContain(`At 3 px per marker bit, ${cor('size/bit3.0/tilt0-5')} of the corners were found square-on and ${cor('size/bit3.0/tilt55-65')} at 55 to 65° of tilt. At 4 px per bit it was ${cor('size/bit4.0/tilt0-5')} and ${cor('size/bit4.0/tilt55-65')}.`);
    expect(flat).toContain(`went from ${cor('usual/bit2.5')} to ${cor('sharp/bit2.5')} at 2.5 px per bit and from ${cor('usual/bit2.0')} to ${cor('sharp/bit2.0')} at 2 px`);
  });

  it('wrong corners: the count and where they are', () => {
    const size = saved.rows.filter((r) => r.name.startsWith('size/'));
    const total = size.reduce((a, r) => a + r.corners!, 0), wrong = size.reduce((a, r) => a + r.corners_wrong!, 0);
    expect(flat).toContain(`Of ${thousands(total)} corners in the size test, ${wrong} were more than 2 px from their true place, all at 55 to 65° of tilt.`);
    for (const r of size) if (r.corners_wrong! > 0) expect(r.name.endsWith('tilt55-65')).toBe(true);
  });

  it('AprilTag and marker shares', () => {
    const tags = ['1.5', '2.0', '2.5', '3.0', '4.0'].map((b) => mk(`tag/bit${b}`));
    expect(flat).toContain(`${tags[0]} of the tags at 1.5 px per bit, ${tags[1]} at 2 px, ${tags[2]} at 2.5 px, ${tags[3]} at 3 px and ${tags[4]} at 4 px`);
    const m = ['1.5', '2.0', '2.5', '3.0'].map((b) => mk(`usual/bit${b}`));
    expect(flat).toContain(`ChArUco markers at the first four of those sizes: ${m[0]}, ${m[1]}, ${m[2]} and ${m[3]}.`);
  });
});

describe('corner detection guide: settings and dictionaries', () => {
  it('the settings table', () => {
    const t = tableAfter('### Settings that bring small markers back');
    const bits = ['2.5', '2.0', '1.5', '1.2'];
    expect(t).toHaveLength(4);
    t.forEach((cells, i) => {
      expect(cells[0]).toBe(bits[i]);
      expect(cells.slice(1)).toEqual(['default', 'upscale', 'refine', 'relaxed'].map((h) => cor(`rescue/bit${bits[i]}/${h}`).replace(' %', '')));
    });
    expect(flat).toContain('Corners found, in percent, tilt 0 to 35°.');
    [0].forEach(() => {
    });
  });

  it('the relaxed settings in the text are the ones that were run, and they added no wrong corner', () => {
    const run = readFileSync(`${DIR}/run.py`, 'utf8');
    const block = codeBlocks.find((b) => b.text.includes('p.minMarkerPerimeterRate = 0.01'))!.text;
    for (const [k, v] of [['minMarkerPerimeterRate', '0.01'], ['adaptiveThreshWinSizeMin', '3'], ['adaptiveThreshWinSizeMax', '43'], ['adaptiveThreshWinSizeStep', '4'],
      ['perspectiveRemovePixelPerCell', '10'], ['perspectiveRemoveIgnoredMarginPerCell', '0.2'], ['errorCorrectionRate', '0.8']]) {
      expect(block).toContain(`p.${k} = ${v}`);
      expect(run.slice(run.indexOf('def relaxed'), run.indexOf('def charuco_row'))).toContain(`p.${k} = ${v}`);
    }
    for (const b of ['1.2', '1.5', '2.0', '2.5']) expect(row(`rescue/bit${b}/relaxed`).corners_wrong).toBe(0);
    expect(flat).toContain('None of the corners they added was wrong.');
  });

  it('one setting at a time', () => {
    expect(flat).toContain(`the smaller perimeter limit alone gave ${cor('rescue/bit2.0/perimeter')}, the threshold windows alone ${cor('rescue/bit2.0/window')}, the two cell settings alone ${cor('rescue/bit2.0/cell')}, the error correction rate alone ${cor('rescue/bit2.0/ecc')}. All of them gave ${cor('rescue/bit2.0/relaxed')}.`);
  });

  it('the dictionary table and the bit sizes next to it', () => {
    const t = tableAfter('A dictionary with fewer bits on the same squares');
    const sq = [20, 24, 28, 34];
    t.forEach((cells, i) => {
      expect(cells[0]).toBe(`${sq[i]} px`);
      expect(cells.slice(1)).toEqual(['6x6', '5x5', '4x4'].map((n) => cor(`dict/${n}/sq${sq[i]}`)));
    });
    expect(flat).toContain(`a 4×4 marker has bits of ${((24 * 0.72) / 6).toFixed(1)} px and a 6×6 marker bits of ${((24 * 0.72) / 8).toFixed(1)} px`);
  });
});

describe('corner detection guide: blur, contrast, exposure', () => {
  it('blur on the markers', () => {
    const t = tableAfter('### Blur');
    const sig = ['0.8', '1.5', '2.0', '3.0', '4.0'];
    expect(t.map((c) => c[0])).toEqual(['3.0', '5.5']);
    expect(t[0].slice(1)).toEqual(sig.map((s) => cor(`blur/bit3.0/s${s}`).replace(' %', '')));
    expect(t[1].slice(1)).toEqual(sig.map((s) => cor(`blur/bit5.5/s${s}`).replace(' %', '')));
    expect(flat).toContain('Corners found, in percent. The columns are the blur of the lens in pixels');
    expect(flat).toContain('Share of the corners that were found, in percent, by marker size and tilt.');
  });

  it('blur on the checkerboard', () => {
    const t = tableAfter('With more blur it is still found');
    ['3.0', '6.0', '9.0', '12.0'].forEach((s, i) => {
      const r = row(`blur/checker/s${s}`);
      expect(t[i][0]).toBe(`${+s} px`);
      expect(t[i][1]).toBe(i === 0 ? `${r.classic} found, ${r.classic_wrong} with a corner off` : `${r.classic} found, ${r.classic_wrong} off`);
      expect(t[i][2]).toBe(`${r.sb} found, ${r.sb_wrong} off`);
    });
    expect(row('blur/checker/s3.0').classic).toBe(100);
  });

  it('flat contrast', () => {
    const t = tableAfter('### Flat contrast');
    [[30, 200], [100, 140], [110, 130], [115, 125], [118, 122]].forEach(([b, w], i) => {
      const c = row(`flat/checker/${b}-${w}`);
      expect(t[i][0]).toBe(`${b} to ${w}`);
      expect(t[i][1]).toBe(String(w - b));
      expect(t[i][2]).toBe(cor(`flat/${b}-${w}`));
      expect(t[i][3].replace(' of 100', '')).toBe(String(c.classic));
      expect(t[i][4].replace(' of 100', '')).toBe(String(c.sb));
    });
    expect(flat).toContain(`SB still found the board at a span of 4, with a corner off in ${row('flat/checker/118-122').sb_wrong} of the 100 views`);
    expect(flat).toContain('"classic" in the tables is `findChessboardCorners` followed by `cornerSubPix`, and "SB" is `findChessboardCornersSB`');
  });

  it('exposure', () => {
    const t = tableAfter('### Exposure');
    const gains = ['0.1', '0.2', '0.5', '1.0', '1.5', '2.0', '4.0', '7.0'];
    gains.forEach((g, i) => {
      const c = row(`gain/checker/${g}`);
      expect(t[i][0]).toBe(`×${+g}`);
      const white = 200 * +g;
      expect(t[i][1]).toBe(`${Math.round(30 * +g)}, ${white > 255 ? 'clipped' : Math.round(white)}`);
      expect(t[i][2]).toBe(cor(`gain/${g}`));
      expect(c.classic).toBe(100); expect(c.sb).toBe(100);
    });
    const c7 = row('gain/checker/7.0');
    expect(flat).toContain(`with a corner off in all ${c7.classic_wrong} views for the classic one and in ${c7.sb_wrong} for SB`);
    const lost2 = 100 - Math.round((100 * row('gain/2.0').corners!) / row('gain/2.0').corners_in_image!);
    expect(flat).toContain(`Twice too bright lost ${lost2} % of the corners; four times lost all.`);
    expect(row('gain/4.0').corners).toBe(0);
    expect(row('gain/0.2').corners! / row('gain/0.2').corners_in_image!).toBeGreaterThan(0.99);
  });
});

describe('corner detection guide: glare, edges, margins, small checkerboards', () => {
  it('the glare table', () => {
    const t = tableAfter('### A glare spot');
    [0, 20, 40, 80, 120].forEach((g, i) => {
      const c = row(`glare/checker/${g}`);
      expect(t[i][0]).toBe(g === 0 ? 'None' : `${g} px`);
      expect(t[i][1]).toBe(cor(`glare/${g}`));
      const cell = (found: number, off: number, long: boolean) => (g === 0 ? `${found} of 100` : found === 0 ? '0' : `${found}, of which ${off}${long ? ' with a corner off' : ' off'}`);
      expect(t[i][2]).toBe(cell(c.classic!, c.classic_wrong!, true));
      expect(t[i][3]).toBe(cell(c.sb!, c.sb_wrong!, false));
    });
    const g20 = row('glare/20');
    expect(flat).toContain(`Of the ${thousands(g20.corners!)} corners it returned with the 20 px spot, ${g20.corners_wrong} were wrong.`);
    expect(flat).toContain(`The ChArUco board kept ${cor('glare/40')} and ${cor('edge/charuco')} of its corners.`);
  });

  it('off the edge', () => {
    const e = row('edge/charuco'), c = row('edge/checker');
    expect(flat).toContain(`returned ${cor('edge/charuco')} of the corners that were inside, and ${e.views_third} of the 100 views kept at least a third of the board`);
    expect(c.classic).toBe(0); expect(c.sb).toBe(0);
  });

  it('the margin table', () => {
    const t = tableAfter('The checkerboard also depends on what surrounds it');
    ['white', 'none-dark', 'none-gray'].forEach((k, i) => {
      const c = row(`margin/${k}`);
      expect(t[i][1].replace(' of 100', '')).toBe(String(c.classic));
      expect(t[i][2]).toBe(String(c.sb));
    });
    expect(flat).toContain(`missed ${100 - row('margin/white').sb!} views when the margin was there`);
  });

  it('small checkerboards', () => {
    const t = tableAfter('### How small can a checkerboard be?');
    const r6 = row('checker/sq6'), r8 = row('checker/sq8'), r10 = row('checker/sq10');
    expect(t[0]).toEqual(['6 px', `${r6.classic} of 100, all ${r6.classic_wrong} with a corner off`, `${r6.sb}, ${r6.sb_wrong} off`]);
    expect(r6.classic).toBe(r6.classic_wrong);
    expect(t[1]).toEqual(['8 px', `${r8.classic}, ${r8.classic_wrong} off`, `${r8.sb}, ${r8.sb_wrong} off`]);
    expect(t[2]).toEqual(['10 px', String(r10.classic), String(r10.sb)]);
    expect(r10.classic_wrong! + r10.sb_wrong!).toBe(0);
    for (const s of [12, 16, 24]) { const r = row(`checker/sq${s}`); expect([r.classic, r.sb, r.classic_wrong, r.sb_wrong]).toEqual([100, 100, 0, 0]); }
    expect(t[3]).toEqual(['12 px and larger', '100', '100']);
  });

  it('how long the classic detector takes to say no', () => {
    const s = JSON.parse(readFileSync(`${DIR}/results/slow_no.json`, 'utf8')).rows as Record<string, { found: boolean; seconds: number }>;
    for (const v of Object.values(s)) expect(v.found).toBe(false);
    expect(flat).toContain(`took ${s['full frame'].seconds.toFixed(0)} s to return false. On the part of the frame around the board it took ${s['crop around the board'].seconds} s, and \`findChessboardCornersSB\` took ${s['SB, full frame'].seconds} s on the full frame.`);
    expect(s['full frame'].seconds).toBeGreaterThan(100 * s['crop around the board'].seconds);
  });
});

describe('corner detection guide: the board description', () => {
  const def = JSON.parse(readFileSync(`${DIR}/results/definition.json`, 'utf8')).rows as { name: string; markers: number; corners: number }[];
  const get = (n: string) => { const r = def.find((x) => x.name.startsWith(n)); if (!r) throw new Error(n); return [String(r.markers), String(r.corners)]; };
  const t = tableAfter('## 3. The board description is wrong');

  it('every line of the table is a saved line', () => {
    const lines: [string, string[]][] = [
      ['10 × 7, DICT_6X6_250, as printed', ['10 x 7, DICT_6X6_250']], ['DICT_6X6_1000 or DICT_6X6_50', ['DICT_6X6_1000', 'DICT_6X6_50']],
      ['DICT_5X5_250 or DICT_7X7_250', ['DICT_5X5_250', 'DICT_7X7_250']], ['DICT_4X4_250', ['DICT_4X4_250']],
      ['(7, 10): columns and rows swapped', ['(7, 10)']], ['9 × 7 or 11 × 7: wrong column count', ['9 x 7', '11 x 7']],
      ['10 × 6: one row too few', ['10 x 6']], ['10 × 8: one row too many', ['10 x 8: one row too many']],
      ['Square 30 mm, or marker 15 mm', ['square 30 mm', 'square 25 mm, marker 15 mm']], ['The image is mirrored', ['image mirrored']],
      ['The image is inverted', ['image inverted (white']], ['Inverted, with `detectInvertedMarker = True`', ['image inverted, detectInvertedMarker']],
      ['The print has a 2-bit marker border', ['print has 2 border cells, detector expects 1']], ['2-bit border, with `markerBorderBits = 2`', ['print has 2 border cells, markerBorderBits']],
      ['10 × 8 print in the old layout, detector not told', ['10 x 8 legacy print, detector not told']], ['The same, with `setLegacyPattern(True)`', ['10 x 8 legacy print, setLegacyPattern']],
      ['10 × 8 print in the current layout, `setLegacyPattern(True)`', ['10 x 8 current print']], ['10 × 7 print in the old layout, detector not told', ['10 x 7 legacy print']],
    ];
    expect(t).toHaveLength(lines.length);
    lines.forEach(([label, keys], i) => {
      expect(t[i][0]).toBe(label);
      for (const k of keys) expect(t[i].slice(1)).toEqual(get(k));
    });
  });

  it('the 4.8.0 run differs in one line only', () => {
    const old = JSON.parse(readFileSync(`${DIR}/results/definition-4.8.0.json`, 'utf8')) as { opencv: string; rows: typeof def };
    expect(old.opencv).toBe('4.8.0');
    const diff = def.filter((r, i) => r.markers !== old.rows[i].markers || r.corners !== old.rows[i].corners).map((r) => r.name);
    expect(diff).toEqual(['DICT_4X4_250']);
    expect(old.rows.find((r) => r.name === 'DICT_4X4_250')!.markers).toBe(0);
    expect(flat).toContain('The same script on OpenCV 4.8.0 gave the same counts, except 0 markers in the DICT_4X4_250 line.');
  });
});

describe('corner detection guide: the scripts and their output', () => {
  it('the two reader scripts in the text are the files that were run', () => {
    expect(codeBlocks.some((b) => b.lang === 'python' && b.text === scriptBody('diagnose.py'))).toBe(true);
    expect(codeBlocks.some((b) => b.lang === 'python' && b.text === scriptBody('sweep.py'))).toBe(true);
  });

  it('their printed output is the saved output', () => {
    expect(codeBlocks.some((b) => b.lang === 'text' && b.text === readFileSync(`${DIR}/results/diagnose.txt`, 'utf8').trimEnd())).toBe(true);
    expect(codeBlocks.some((b) => b.lang === 'text' && b.text === readFileSync(`${DIR}/results/sweep.txt`, 'utf8').trimEnd())).toBe(true);
  });
});

describe('corner detection guide: what we got wrong, and the form of the page', () => {
  it('the corrections quote the results', () => {
    expect(flat).toContain(`At 2 px per bit ${cor('size/bit2.0/tilt0-5')} were found square-on.`);
    expect(flat).toContain(`At 2.5 px they took the corners found from ${cor('rescue/bit2.5/default')} to ${cor('rescue/bit2.5/relaxed')} and ${cor('rescue/bit2.5/upscale')}.`);
    expect(flat).toContain(`4×4 markers gave ${cor('dict/4x4/sq24')} of the corners where 6×6 gave ${cor('dict/6x6/sq24')}`);
    expect(flat).toContain(`a span of 20 gave ${cor('flat/110-130')} of the corners. A span of 40 was enough.`);
    expect(flat).toContain(`${cor('size/bit5.5/tilt55-65')} of the corners were found and ${row('size/bit5.5/tilt55-65').views_complete} of 100 views were complete`);
    expect(flat).toContain(`${mk('tag/bit2.0')} of the tags at 2 px per bit; ${mk('tag/bit2.5')} at 2.5 px.`);
    expect(row('glare/checker/40').classic! + row('glare/checker/40').sb!).toBe(0);
  });

  it('the answers under the page quote the results', () => {
    expect(front).toContain(`took the corners found from ${cor('rescue/bit2.5/default')} to ${cor('rescue/bit2.5/relaxed')} at 2.5 px per bit and from ${cor('rescue/bit2.0/default')} to ${cor('rescue/bit2.0/relaxed')} at 2 px. Upscaling 2× took ${cor('rescue/bit2.5/default')} to ${cor('rescue/bit2.5/upscale')}.`);
    expect(row('rescue/bit1.5/relaxed').corners! + row('rescue/bit1.5/upscale').corners! + row('rescue/bit1.5/refine').corners! + row('rescue/bit1.5/default').corners!).toBe(0);
    expect(100 - Math.round((100 * row('size/bit2.5/tilt0-5').corners!) / row('size/bit2.5/tilt0-5').corners_in_image!)).toBeGreaterThanOrEqual(19);
  });

  it('title, description, paragraphs and dashes', () => {
    const title = front.match(/^title: "(.*)"$/m)![1], description = front.match(/^description: "(.*)"$/m)![1];
    expect(title.endsWith('?')).toBe(true);
    expect(`${title} · Calib.Tools`.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(md).not.toContain('—');
    const prose = body.replace(/```[\s\S]*?```/g, '').split(/\n\s*\n/).filter((p) => !p.trimStart().startsWith('|') && !p.trimStart().startsWith('![')).flatMap((p) => (p.trimStart().startsWith('- ') ? p.split(/\n(?=- )/) : [p]));
    for (const p of prose) expect(p.trim().length, p.slice(0, 60)).toBeLessThanOrEqual(300);
  });
});
