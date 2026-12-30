import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// @ts-expect-error plain .mjs script without types
import { readDocuments, problems } from '../../../scripts/record-datasheet-revs.mjs';

type Doc = { code: string; rev: string; date: string; historyRevs: string[]; sha256: string };
const record = JSON.parse(readFileSync(resolve(process.cwd(), 'docs/datasheets/revisions.json'), 'utf-8')) as Record<string, { rev: string; date: string; sha256: string }>;
const docs = readDocuments() as Doc[];

describe('datasheet revisions', () => {
  it('every document matches the revision recorded for it', () => {
    expect(docs.length).toBeGreaterThanOrEqual(10);
    expect(problems(docs, record)).toEqual([]);
  });

  it('text that changes under the same revision is refused', () => {
    const changed = docs.map((d, i) => (i === 0 ? { ...d, sha256: 'x'.repeat(64) } : d));
    const found = problems(changed, record) as string[];
    expect(found.length).toBe(1);
    expect(found[0]).toContain(`${docs[0].code}: text changed under Rev ${docs[0].rev}`);
  });

  it('a revision that goes backwards, or a history that stops short, is refused', () => {
    const b = docs.find((d) => d.rev === 'B')!;
    expect(b).toBeDefined();
    const back = docs.map((d) => (d === b ? { ...d, rev: 'A', sha256: 'y'.repeat(64), historyRevs: ['A'] } : d));
    expect((problems(back, record) as string[]).join(' ')).toContain('is not after the recorded Rev B');
    const short = docs.map((d) => (d === b ? { ...d, historyRevs: ['A'] } : d));
    expect((problems(short, record) as string[]).join(' ')).toContain('revision history ends at A');
  });

  it('a check that finds no documents fails instead of passing', () => {
    expect((problems([], {}) as string[])[0]).toContain('did no work');
  });
});
