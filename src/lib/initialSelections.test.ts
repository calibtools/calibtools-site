import { describe, it, expect } from 'vitest';
import { initialSelections, type Product } from './shopify';

const v = (id: number, size: string, dict: string) => ({
  id: `gid://shopify/ProductVariant/${id}`,
  selectedOptions: [{ name: 'Size', value: size }, { name: 'Dictionary', value: dict }],
});
const product = {
  options: [
    { name: 'Size', values: ['200×150', '800×600'] },
    { name: 'Dictionary', values: ['DICT_6X6_250', 'DICT_5X5_100'] },
  ],
  variants: [v(111, '200×150', 'DICT_6X6_250'), v(222, '800×600', 'DICT_5X5_100')],
} as unknown as Product;

describe('initialSelections', () => {
  it('starts from the first variant', () => {
    expect(initialSelections(product, '')).toEqual({ Size: '200×150', Dictionary: 'DICT_6X6_250' });
  });
  it('selects the variant named by ?variant= (Google Shopping links)', () => {
    expect(initialSelections(product, '?variant=222')).toEqual({ Size: '800×600', Dictionary: 'DICT_5X5_100' });
  });
  it('also accepts the full Shopify variant id, raw or URL-encoded (links our tables used to carry)', () => {
    const want = { Size: '800×600', Dictionary: 'DICT_5X5_100' };
    expect(initialSelections(product, '?variant=gid://shopify/ProductVariant/222')).toEqual(want);
    expect(initialSelections(product, `?variant=${encodeURIComponent('gid://shopify/ProductVariant/222')}`)).toEqual(want);
    expect(initialSelections(product, '?variant=gid://shopify/ProductVariant/22').Size).toBe('200×150');
  });
  it('every link the purchase table writes lands on its own variant', async () => {
    const { variantUrl } = await import('./productJsonLd');
    for (const variant of product.variants) {
      const url = variantUrl('/targets/x/', variant.id);
      expect(url).toMatch(/\?variant=\d+$/);
      const sel = initialSelections(product, url.slice(url.indexOf('?')));
      expect(sel).toEqual(Object.fromEntries(variant.selectedOptions.map((o) => [o.name, o.value])));
    }
    const { readFileSync } = await import('node:fs');
    const table = readFileSync(new URL('../islands/PurchaseTable.tsx', import.meta.url), 'utf-8');
    expect(table).not.toContain('?variant=${encodeURIComponent(');
    expect(table.match(/variantUrl\(product\.url, v\.id\)/g)?.length).toBe(2);
  });
  it('ignores an unknown or malformed variant id', () => {
    expect(initialSelections(product, '?variant=999').Size).toBe('200×150');
    expect(initialSelections(product, '?variant=22').Size).toBe('200×150');
    expect(initialSelections(product, '?variant=abc').Size).toBe('200×150');
  });
  it('still honors per-option params, which win over ?variant=', () => {
    expect(initialSelections(product, '?size=800x600').Size).toBe('800×600');
    expect(initialSelections(product, '?variant=222&dictionary=DICT_6X6_250'))
      .toEqual({ Size: '800×600', Dictionary: 'DICT_6X6_250' });
  });
});
