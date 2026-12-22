import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf-8');

describe('old collection addresses', () => {
  const lines = read('public/_redirects').split('\n').filter((l) => l.startsWith('/targets/') && l.includes('/targets/collection/'));
  it('each old address redirects with and without the trailing slash', () => {
    expect(lines).toHaveLength(10);
    for (const from of ['ceramic-glass', 'lidar-image-quality', 'composite', 'mounts']) {
      expect(lines.some((l) => l.startsWith(`/targets/${from}/ `))).toBe(true);
      expect(lines.some((l) => l.startsWith(`/targets/${from} `))).toBe(true);
    }
  });
  it('every redirect lands on a collection that exists', () => {
    for (const l of lines) {
      const [, to, code] = l.split(' ');
      expect(code).toBe('301');
      const handle = to.replace('/targets/collection/', '').replace(/\/$/, '');
      expect(existsSync(resolve(__dirname, '../content/collections', `${handle}.md`))).toBe(true);
    }
  });
});

describe('robots.txt', () => {
  it('keeps crawlers out of /cdn-cgi/ and leaves pages open', () => {
    const robots = read('public/robots.txt');
    expect(robots).toContain('Disallow: /cdn-cgi/');
    expect(robots).toContain('Allow: /\n');
  });
});

describe('application pages are linked from the products they list', () => {
  it('the product page builds an Applications group from the applications collection', () => {
    const page = read('src/pages/targets/[handle].astro');
    expect(page).toContain("getCollection('applications')");
    expect(page).toContain("title: 'Applications', items: relatedApplications");
  });
});
