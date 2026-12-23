import { describe, it, expect } from 'vitest';
import { headerGroups, footerGroups, designVerifyMega } from './nav';
import { tools } from './tools';

describe('Design & verify menu', () => {
  const group = headerGroups.find((g) => g.key === 'tools')!;

  it('is named "Design & verify" and opens two columns, Design and Verify', () => {
    expect(group.label).toBe('Design & verify');
    expect(group.columns).toBe(designVerifyMega);
    expect(designVerifyMega.map((c) => c.heading)).toEqual(['Design', 'Verify']);
  });

  it('lists every tool once, with the title and address from tools.ts', () => {
    const items = designVerifyMega.flatMap((c) => c.items);
    expect(items).toHaveLength(tools.length);
    for (const t of tools) expect(items).toContainEqual({ label: t.title, href: t.href });
  });

  it('puts the generator first under Design and the checks under Verify', () => {
    expect(designVerifyMega[0].items.map((i) => i.href)).toEqual(['/tools/generator/', '/tools/fov/', '/tools/wizard/', '/tools/convert/']);
    expect(designVerifyMega[1].items.map((i) => i.href)).toEqual(['/tools/check/', '/tools/quality/', '/tools/capture/']);
  });

  it('ends with one link to the overview page', () => {
    expect(group.footer).toEqual({ label: 'All online apps', href: '/tools/' });
  });

  it('no header or footer heading is the bare word "Tools"', () => {
    expect(headerGroups.some((g) => g.label === 'Tools')).toBe(false);
    expect(footerGroups.some((g) => g.heading === 'Tools')).toBe(false);
    expect(footerGroups.some((g) => g.heading === 'Design & verify')).toBe(true);
  });
});
