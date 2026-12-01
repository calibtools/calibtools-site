import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tools } from './tools';
import { getProductFaq } from './faq';

/**
 * Guards for the "duplicate page" findings of 2026-12-01 (Search Console: Google chose a different canonical).
 * The measured overlap itself is printed by scripts/check-duplicate-content.mjs after a build.
 */
describe('pages that were near-copies of each other', () => {
  it('product pages do not repeat the general FAQ; they link to /faq/', () => {
    for (const handle of ['nir-calibration-target', 'thermal-calibration-target', 'charuco-composite', 'charuco-ceramic']) expect(getProductFaq(handle)).toEqual([]);
    const page = readFileSync('src/pages/targets/[handle].astro', 'utf8');
    expect(page).toContain('faqItems.length === 0');
    expect(page).toContain('<a href="/faq/"');
    const general = readFileSync('src/lib/faq-groups.ts', 'utf8');
    for (const q of ['What tolerances can I expect?', 'Can I order a custom pattern or size?', 'Is it compatible with OpenCV?']) expect(general).toContain(q);
  });
  it('/tools/ says something the home page does not: one step, input and output per tool', () => {
    const page = readFileSync('src/pages/tools/index.astro', 'utf8');
    const order = /const ORDER = \[(.*?)\]/.exec(page)![1].split(',').map((s) => s.trim().replace(/'/g, ''));
    expect([...order].sort()).toEqual(tools.map((t) => t.key).sort());
    for (const t of tools) { expect(t.step.length).toBeGreaterThan(5); expect(t.input.length).toBeGreaterThan(10); expect(t.output.length).toBeGreaterThan(10); }
    expect(readFileSync('src/pages/index.astro', 'utf8')).not.toContain('t.step');
  });
  it('the converter is described as what its page says it is', () => {
    const convert = tools.find((t) => t.key === 'convert')!;
    expect(`${convert.body} ${convert.input} ${convert.output}`).not.toMatch(/intrinsics|COLMAP|camera_info/);
    expect(readFileSync('src/content/tools/convert.md', 'utf8')).toContain('not camera matrices or distortion coefficients');
  });
});
