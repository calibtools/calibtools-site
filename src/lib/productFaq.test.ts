import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * Product FAQ (2026-12-01): every product page answers questions about that product, from that page.
 * Guards: each page has its own questions, no two pages share a question or an answer, and every number in an
 * answer is on the product's own page unless the sentence says it comes from our simulation or test (a guide).
 */
const DIR = 'src/content/products';
type Qa = { q: string; a: string };
const pages = readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => {
  const src = readFileSync(`${DIR}/${f}`, 'utf8');
  const front = src.slice(0, src.indexOf('\n---', 4));
  const block = /\nfaq:\n((?: {2}- q: .*\n {4}a: .*\n?)+)/.exec(front + '\n')?.[1] ?? '';
  const faq: Qa[] = [...block.matchAll(/ {2}- q: (".*")\n {4}a: (".*")/g)].map((m) => ({ q: JSON.parse(m[1]), a: JSON.parse(m[2]) }));
  const own = src.replace(/\nfaq:\n(?: {2}- q: .*\n {4}a: .*\n?)+/, '\n');
  return { handle: f.replace('.md', ''), faq, own };
});
const withPage = pages.filter((p) => p.handle !== 'certificate-ilac');
const numbers = (s: string) => [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => m[0].replace(',', ''));
const fromGuide = /our (simulation|simulated|test)/i;

describe('product FAQ', () => {
  it('every product page has five to seven questions of its own', () => {
    expect(withPage.length).toBe(23);
    for (const p of withPage) { expect(p.faq.length, p.handle).toBeGreaterThanOrEqual(5); expect(p.faq.length, p.handle).toBeLessThanOrEqual(7); }
  });
  it('no question and no answer appears on two pages', () => {
    const seenQ = new Map<string, string>(), seenA = new Map<string, string>();
    for (const p of withPage) for (const { q, a } of p.faq) {
      const kq = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      expect(seenQ.get(kq), `"${q}" on ${p.handle} and ${seenQ.get(kq)}`).toBeUndefined(); seenQ.set(kq, p.handle);
      for (const sentence of a.split(/(?<=[.?!])\s+/).filter((x) => x.length > 60)) {
        expect(seenA.get(sentence) === undefined || seenA.get(sentence) === p.handle, `"${sentence}" on ${p.handle} and ${seenA.get(sentence)}`).toBe(true);
        seenA.set(sentence, p.handle);
      }
    }
  });
  it('every number in an answer is on the product page, or the sentence names our simulation or test', () => {
    for (const p of withPage) {
      const have = new Set(numbers(p.own));
      for (const { q, a } of p.faq) for (const sentence of a.split(/(?<=[.?!])\s+/)) {
        if (fromGuide.test(sentence)) continue;
        for (const n of numbers(sentence)) expect(have.has(n), `${p.handle}: "${n}" in "${sentence}" (${q})`).toBe(true);
      }
    }
  });
  it('answers are plain text of a readable length, in the house style', () => {
    for (const p of withPage) for (const { q, a } of p.faq) {
      expect(q.endsWith('?'), q).toBe(true);
      expect(a.length, q).toBeGreaterThanOrEqual(80); expect(a.length, q).toBeLessThanOrEqual(520);
      expect(a, q).not.toMatch(/—|\]\(|<\/?[a-z]/);
      expect(a, q).not.toMatch(/\b(millimetre|aluminium|colour|centre)\b/);
    }
  });
  it('the general FAQ stays on /faq/ and product pages link to it', () => {
    const page = readFileSync('src/pages/targets/[handle].astro', 'utf8');
    expect(page).toContain('productContent.data.faq.map');
    expect(page).toContain('<a href="/faq/"');
    expect(page).toContain('Questions about this product');
  });
});
