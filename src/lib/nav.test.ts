import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { headerGroups, footerGroups, designVerifyMega, targetsMega } from './nav';
import { tools } from './tools';

describe('header groups', () => {
  it('are Targets, Design & verify, Plumbline and Support; Applications sits inside Targets', () => {
    expect(headerGroups.map((g) => g.key)).toEqual(['targets', 'tools', 'plumbline', 'support']);
    expect(headerGroups.some((g) => g.label === 'Applications')).toBe(false);
    expect(headerGroups.find((g) => g.key === 'targets')!.sections).toContain('applications');
  });

  it('Targets has a "By application" column: pages that exist, then the overview', () => {
    expect(targetsMega.map((c) => c.heading)).toEqual(['By pattern', 'By material', 'By application', 'Accessories']);
    const items = targetsMega[2].items;
    expect(items.at(-1)).toEqual({ label: 'All applications', href: '/applications/' });
    for (const i of items.slice(0, -1)) {
      const slug = i.href.match(/^\/applications\/([a-z0-9-]+)\/$/)?.[1];
      expect(slug, i.href).toBeTruthy();
      expect(existsSync(`src/content/applications/${slug}.md`), i.href).toBe(true);
    }
  });
});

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
