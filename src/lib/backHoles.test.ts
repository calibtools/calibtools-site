/**
 * Rear mounting holes: what the product pages and datasheets say has to match the standard in
 * backHoles.ts, on every aluminum board and for every catalog size.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BACK_HOLE_BOARD_SIZES,
  BACK_HOLE_DATASHEET_ROW,
  BACK_HOLE_SENTENCE,
  backHoleCenters,
  backHoleGroups,
} from './backHoles';
import { ALUMINUM_SIZES } from './boardSizes';

const ROOT = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf-8');

const PAGES = ['checkerboard', 'charuco', 'aprilgrid', 'halcon', 'circlegrid'].map(
  (p) => `src/content/products/${p}-aluminum.md`,
);
const SHEETS = ['CHT', 'CHA', 'APR', 'HAL', 'CIR'].map((c) => `docs/datasheets/CT-DS-${c}-A.md`);

describe('back holes: the standard', () => {
  it('covers the same sizes as the catalog', () => {
    expect(BACK_HOLE_BOARD_SIZES.map(([w, h]) => `${w} × ${h}`)).toEqual(ALUMINUM_SIZES.map((s) => s.label));
  });

  it('gives four holes below 400 × 300 and eight from there up', () => {
    expect(BACK_HOLE_BOARD_SIZES.map(([w, h]) => backHoleCenters(w, h).length)).toEqual([4, 4, 8, 8, 8]);
    expect(backHoleGroups(300, 200).map((g) => g.id)).toEqual(['A']);
    expect(backHoleGroups(400, 300).map((g) => g.id)).toEqual(['A', 'B']);
  });

  it('keeps every hole centered on the board and at least 25 mm from an edge', () => {
    for (const [w, h] of BACK_HOLE_BOARD_SIZES) {
      const holes = backHoleCenters(w, h);
      expect(holes.reduce((s, p) => s + p.x, 0), `${w} × ${h}`).toBe(0);
      expect(holes.reduce((s, p) => s + p.y, 0), `${w} × ${h}`).toBe(0);
      for (const p of holes) {
        expect(w / 2 - Math.abs(p.x), `${w} × ${h}`).toBeGreaterThanOrEqual(25);
        expect(h / 2 - Math.abs(p.y), `${w} × ${h}`).toBeGreaterThanOrEqual(25);
      }
    }
  });
});

describe('back holes: copy', () => {
  it.each(PAGES)('%s carries the sentence and no older wording', (p) => {
    const text = read(p);
    expect(text).toContain(BACK_HOLE_SENTENCE);
    expect(text).not.toMatch(/has four M4 threaded holes/);
    expect(text).not.toMatch(/rear inserts/);
  });

  it.each(SHEETS)('%s has the mounting row', (p) => {
    const text = read(p);
    expect(text).toContain(`| Mounting | ${BACK_HOLE_DATASHEET_ROW} |`);
    expect(text).not.toMatch(/rear inserts/);
  });

  it('no page or datasheet claims a display-mount standard', () => {
    for (const p of [...PAGES, ...SHEETS]) expect(read(p), p).not.toMatch(/VESA/i);
  });
});
