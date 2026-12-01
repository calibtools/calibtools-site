// Reports how much of each built page's main text also appears on another page (five-word shingles).
// Usage: node scripts/check-duplicate-content.mjs [--min 35] [--fail 45]   (run after a build)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : d; };
const MIN = arg('--min', 35), FAIL = arg('--fail', 101);
const sitemap = readdirSync('dist').filter((f) => /^sitemap.*\.xml$/.test(f)).map((f) => readFileSync(join('dist', f), 'utf8')).join('');
const urls = [...sitemap.matchAll(/<loc>https:\/\/calib\.tools(\/[^<]*)<\/loc>/g)].map((m) => m[1]);

function mainText(path) {
  const file = join('dist', path, 'index.html');
  try { statSync(file); } catch { return null; }
  const html = readFileSync(file, 'utf8');
  const main = /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? '';
  return main.replace(/<(script|style|svg|noscript|template)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').toLowerCase().replace(/[^a-z0-9µ°±.]+/g, ' ').trim();
}
const pages = [];
for (const u of [...new Set(urls)]) {
  const t = mainText(u); if (t === null) continue;
  const w = t.split(' '); const s = new Set();
  for (let i = 0; i + 5 <= w.length; i++) s.add(w.slice(i, i + 5).join(' '));
  pages.push({ u, words: w.length, s });
}
const rows = pages.map((a) => {
  let best = { u: '', pct: 0 };
  for (const b of pages) {
    if (a === b || a.s.size === 0) continue;
    let n = 0; for (const x of a.s) if (b.s.has(x)) n++;
    const pct = 100 * n / a.s.size; if (pct > best.pct) best = { u: b.u, pct };
  }
  return { u: a.u, words: a.words, like: best.u, pct: best.pct };
}).sort((x, y) => y.pct - x.pct);
console.log(`${pages.length} pages from the sitemap; share of each page's five-word runs found on its most similar page`);
for (const r of rows) if (r.pct >= MIN || r.words < 200) console.log(`${r.pct.toFixed(0).padStart(3)} %  ${String(r.words).padStart(5)} words  ${r.u}  ~  ${r.like}`);
const bad = rows.filter((r) => r.pct >= FAIL);
if (bad.length) { console.error(`${bad.length} page(s) at or above ${FAIL} %`); process.exit(1); }
