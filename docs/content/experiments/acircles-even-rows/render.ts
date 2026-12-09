// Draws asymmetric circle grids with the site's own renderer and writes each one as a PNG plus
// the opencv.json the generator gives for it. Run from the repository root:
//   pnpm tsx docs/content/experiments/acircles-even-rows/render.ts <output folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { renderPatternSvg, type PatternSpec } from '../../../../src/lib/patterns';
import { opencvJson } from '../../../../src/lib/exportConfig';

const out = process.argv[2] ?? '/tmp/acircles';
mkdirSync(out, { recursive: true });
const PX = 8; // pixels per mm
const MARGIN = 30; // mm of white around the lattice
for (const [rows, cols] of [[7, 10], [8, 10], [9, 8], [10, 8], [10, 10], [11, 8]] as const) {
  const s = { type: 'Asymmetric circles', rows, cols, square: 20, marker: 0, dict: '', paper: 'A3', startId: 0, scaleBar: false } as PatternSpec;
  const w = cols * 20 + 2 * MARGIN, h = rows * 20 + 2 * MARGIN;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * PX}" height="${h * PX}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>${renderPatternSvg(s, MARGIN, MARGIN)}</svg>`;
  writeFileSync(`${out}/a_${rows}x${cols}.png`, new Resvg(svg).render().asPng());
  writeFileSync(`${out}/a_${rows}x${cols}.json`, opencvJson(s));
}
