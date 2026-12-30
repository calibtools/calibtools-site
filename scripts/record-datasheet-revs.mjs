#!/usr/bin/env node
/**
 * Datasheet revision record. One entry per document in docs/datasheets:
 * the revision, its date and a hash of the text below the front matter.
 *
 *   node scripts/record-datasheet-revs.mjs          record new revisions
 *   node scripts/record-datasheet-revs.mjs --check  exit 1 if anything is out of step
 *
 * A document whose text changed keeps its recorded hash until its revision
 * letter and date are raised and a row for the new revision is in its
 * revision history. The script never records new text under an old revision.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = resolve(ROOT, 'docs/datasheets');
const RECORD = resolve(DIR, 'revisions.json');

export function readDocuments(dir = DIR) {
  return readdirSync(dir)
    .filter((f) => /^CT-[A-Z]+-.+\.md$/.test(f))
    .sort()
    .map((f) => {
      const raw = readFileSync(resolve(dir, f), 'utf-8');
      const end = raw.indexOf('\n---', 3);
      const front = raw.slice(0, end);
      const body = raw.slice(end + 4).replace(/\r\n/g, '\n').trim();
      const field = (k) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(front)?.[1].trim() ?? '';
      const history = /## Revision history\n([\s\S]*?)(\n## |\n\*|$)/.exec(body)?.[1] ?? '';
      const historyRevs = [...history.matchAll(/^\|\s*([A-Z])\s*\|/gm)].map((m) => m[1]);
      return {
        code: field('code'), rev: field('rev'), date: field('date'), historyRevs,
        sha256: createHash('sha256').update(body).digest('hex'),
      };
    });
}

/** Problems that block a build; empty when every document matches its record. */
export function problems(docs, record) {
  const out = [];
  if (docs.length === 0) out.push('no datasheet documents found: the check did no work');
  for (const d of docs) {
    const r = record[d.code];
    if (!/^[A-Z]$/.test(d.rev)) out.push(`${d.code}: rev "${d.rev}" is not a single letter`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) out.push(`${d.code}: date "${d.date}" is not YYYY-MM-DD`);
    if (d.historyRevs.length > 0 && d.historyRevs[d.historyRevs.length - 1] !== d.rev) {
      out.push(`${d.code}: revision history ends at ${d.historyRevs[d.historyRevs.length - 1]}, front matter says ${d.rev}`);
    }
    if (!r) { out.push(`${d.code}: not in revisions.json (run scripts/record-datasheet-revs.mjs)`); continue; }
    if (r.sha256 !== d.sha256 && r.rev === d.rev) {
      out.push(`${d.code}: text changed under Rev ${d.rev}. Raise rev and date, add a revision-history row, then record it`);
    } else if (r.sha256 !== d.sha256 || r.rev !== d.rev || r.date !== d.date) {
      if (r.sha256 === d.sha256) out.push(`${d.code}: rev or date changed but the text did not`);
      else if (d.rev <= r.rev) out.push(`${d.code}: Rev ${d.rev} is not after the recorded Rev ${r.rev}`);
      else if (d.date < r.date) out.push(`${d.code}: date ${d.date} is before the recorded ${r.date}`);
      else out.push(`${d.code}: Rev ${d.rev} not recorded yet (run scripts/record-datasheet-revs.mjs)`);
    }
  }
  for (const code of Object.keys(record)) if (!docs.some((d) => d.code === code)) out.push(`${code}: recorded but the document is gone`);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const docs = readDocuments();
  const record = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, 'utf-8')) : {};
  if (process.argv.includes('--check')) {
    const p = problems(docs, record);
    if (p.length) { console.error(`[datasheet-revs] FAIL\n  ${p.join('\n  ')}`); process.exit(1); }
    console.log(`[datasheet-revs] OK — ${docs.length} documents match their recorded revision.`);
  } else {
    const next = { ...record };
    const blocked = [];
    for (const d of docs) {
      const r = record[d.code];
      if (!r || (r.sha256 !== d.sha256 && d.rev > r.rev && d.date >= r.date)) next[d.code] = { rev: d.rev, date: d.date, sha256: d.sha256 };
      else if (r.sha256 !== d.sha256) blocked.push(`${d.code}: text changed, rev ${d.rev} not raised above ${r.rev}`);
    }
    if (blocked.length) { console.error(`[datasheet-revs] not recorded\n  ${blocked.join('\n  ')}`); process.exit(1); }
    writeFileSync(RECORD, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`[datasheet-revs] recorded ${Object.keys(next).length} documents.`);
  }
}
