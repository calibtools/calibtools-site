import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { lookupIndex, normalizePartNumber, partNumberIndex, resolvePartNumber } from './partNumberLookup';

const csv = readFileSync(resolve(__dirname, '../../data/part-numbers.csv'), 'utf-8');
const index = partNumberIndex(csv);
const rows = csv.trim().split('\n').slice(1).map((l) => l.split(','));

describe('part number lookup (home page box)', () => {
  it('indexes active part numbers only', () => {
    expect(Object.keys(index).length).toBe(rows.filter((r) => r[1] === 'active').length);
    expect(index['CT-SVC-CERT-ILAC']).toBeUndefined(); // draft
  });

  it('sends every active part number to its own product page', () => {
    for (const r of rows.filter((x) => x[1] === 'active')) {
      const href = resolvePartNumber(r[0], index);
      expect(href, r[0]).toBeTruthy();
      expect(href!.startsWith(`/targets/${index[r[0]]}/`), `${r[0]} → ${href}`).toBe(true);
    }
  });

  it('preselects the variant for stock pattern targets', () => {
    expect(resolvePartNumber('CT-CHA-A-400X300-D5', index)).toBe('/targets/charuco-aluminum/?size=400%C3%97300&dictionary=DICT_5X5_100');
    expect(resolvePartNumber('CT-CHT-A-200X150-C', index)).toBe('/targets/checkerboard-aluminum/?size=200%C3%97150&pattern=Coarse');
    expect(resolvePartNumber('CT-HAL-A-300X200-STD', index)).toBe('/targets/halcon-aluminum/?size=300x200');
    expect(resolvePartNumber('CT-ACC-M-FIX1416', index)).toBe('/targets/mounting-fixture/');
  });

  it('still finds the fixture by the part number it was sold under before the rename', () => {
    expect(index['CT-ACC-M-FIX1416']).toBe('mounting-fixture');
    expect(index['CT-ACC-M-FIX14']).toBeUndefined();
    const all = lookupIndex(csv);
    expect(resolvePartNumber('CT-ACC-M-FIX14', all)).toBe('/targets/mounting-fixture/');
    expect(resolvePartNumber('acc-m-fix14', all)).toBe('/targets/mounting-fixture/');
    expect(resolvePartNumber('CT-ACC-M-FIX1416', all)).toBe('/targets/mounting-fixture/');
  });

  it('no product page, datasheet or manual still names the fixture CT-ACC-M-FIX14', () => {
    const roots = ['src/content/products', 'docs/datasheets', 'docs/datasheets/common'];
    const hits: string[] = [];
    for (const dir of roots) {
      for (const f of readdirSync(resolve(process.cwd(), dir))) {
        if (!f.endsWith('.md')) continue;
        const text = readFileSync(resolve(process.cwd(), dir, f), 'utf-8');
        if (/CT-ACC-M-FIX14(?!16)/.test(text)) hits.push(`${dir}/${f}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('is forgiving about case, spaces and the multiplication sign', () => {
    expect(normalizePartNumber('  ct-cha-a-400×300-d5 ')).toBe('CT-CHA-A-400X300-D5');
    expect(resolvePartNumber('ct-cha-a 400 x 300 d5', index)).toBe(resolvePartNumber('CT-CHA-A-400X300-D5', index));
    expect(resolvePartNumber('CHA-A-400X300-D5', index)).toBe(resolvePartNumber('CT-CHA-A-400X300-D5', index));
  });

  it('accepts a part number without the variant when the size is unambiguous about the product', () => {
    expect(resolvePartNumber('CT-CHA-A-400X300', index)).toBe('/targets/charuco-aluminum/?size=400x300');
    expect(resolvePartNumber('CT-APR-A-600X400', index)).toBe('/targets/aprilgrid-aluminum/?size=600x400');
  });

  it('returns nothing for unknown or empty input', () => {
    expect(resolvePartNumber('', index)).toBeUndefined();
    expect(resolvePartNumber('CT-CHA-A-999X999-D5', index)).toBeUndefined();
    expect(resolvePartNumber('<script>', index)).toBeUndefined();
    expect(resolvePartNumber('CT-SVC-CERT-ILAC', index)).toBeUndefined();
  });
});
