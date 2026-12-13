/**
 * Board records for /b/<code> (QR code on the back label of a custom board).
 *
 *   npx tsx scripts/board-records.ts seal <rows.json> <batch.json> <out-folder>
 *   npx tsx scripts/board-records.ts demo <CODE> <out-folder>
 *
 * `seal` reads the per-board rows (.json or a plain .csv: token, sn, set, board, id_from, id_to and, when
 * measured, pitch_x_mm, pitch_y_mm, corner_rms_mm) and the batch file (what all boards of the batch share:
 * boards and sets when they are numbered, title, pattern, details, usage), checks every record and writes to
 * <out-folder>:
 *   records.json     [{ handle, payload }]: ciphertext only, safe to pass on
 *   upsert-N.graphql Admin API mutations (metaobjectUpsert, type board_doc), 8 records each
 * Running it again for the same boards gives the same handles, so sending the mutations again replaces the
 * stored records. The rows file holds the real codes: it stays outside the repository, and so does the
 * output folder (the script refuses a folder inside the repository).
 * `demo` writes one made-up record for a made-up code, for the preview environment.
 * See docs/boards/README.md.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { boardCode, sealBoardRecord, type BoardRecord } from '../src/lib/boardRecord';

const ROOT = resolve(import.meta.dirname, '..');
const [cmd, a, b, c] = process.argv.slice(2);
const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};

/** A plain comma-separated table with a header line and no quoted fields, as the label scripts write it. */
function csvRows(text: string): Record<string, string>[] {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (text.includes('"')) fail('rows: quoted fields are not supported in a .csv; use .json');
  const keys = head.split(',');
  return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [keys[i], v])));
}

function outFolder(path: string | undefined): string {
  if (!path) fail('usage: board-records.ts seal <rows.json> <batch.json> <out-folder> | demo <CODE> <out-folder>');
  const out = resolve(path!);
  if (out === ROOT || out.startsWith(ROOT + sep)) fail('the output folder must be outside the repository');
  mkdirSync(out, { recursive: true });
  return out;
}

function write(out: string, sealed: { handle: string; payload: string }[]) {
  writeFileSync(resolve(out, 'records.json'), JSON.stringify(sealed, null, 1));
  for (let i = 0; i < sealed.length; i += 8) {
    const part = sealed.slice(i, i + 8);
    const body = part
      .map((r, k) => `  r${i + k}: metaobjectUpsert(handle: { type: "board_doc", handle: "${r.handle}" }, metaobject: { fields: [{ key: "payload", value: "${r.payload}" }] }) { metaobject { handle } userErrors { field message } }`)
      .join('\n');
    writeFileSync(resolve(out, `upsert-${i / 8 + 1}.graphql`), `mutation {\n${body}\n}\n`);
  }
}

if (cmd === 'seal') {
  if (!a || !b) fail('usage: board-records.ts seal <rows.json> <batch.json> <out-folder>');
  const rows = (a.endsWith('.csv') ? csvRows(readFileSync(a, 'utf8')) : JSON.parse(readFileSync(a, 'utf8'))) as any[];
  const batch = JSON.parse(readFileSync(b, 'utf8')) as any;
  const out = outFolder(c);
  if (!Array.isArray(rows) || rows.length === 0) fail('rows: expected a list of boards');
  const codes = new Set<string>();
  const sns = new Set<string>();
  const sealed: { handle: string; payload: string }[] = [];
  for (const row of rows) {
    const code = boardCode(String(row.token ?? ''));
    if (!code) fail(`row ${row.sn}: the token is not a board code`);
    if (codes.has(code!) || sns.has(row.sn)) fail(`row ${row.sn}: code or serial number appears twice`);
    codes.add(code!);
    sns.add(row.sn);
    const measured = ['pitch_x_mm', 'pitch_y_mm', 'corner_rms_mm'].filter((k) => row[k] !== undefined && row[k] !== null && row[k] !== '');
    if (measured.length !== 0 && measured.length !== 3) fail(`row ${row.sn}: measured values are incomplete (${measured.join(', ')})`);
    const num = (v: unknown): number | undefined => (v === undefined || v === null || v === '' ? undefined : Number(v));
    // A batch with `boards` numbers its boards (Board 03 / 16); one with `title` names them ("Board {board}").
    const title = batch.title ? String(batch.title).replaceAll('{board}', String(row.board ?? '')) : undefined;
    const record: BoardRecord = {
      v: 1,
      sn: row.sn,
      ...(title ? { title } : {}),
      ...(batch.boards !== undefined ? { board: num(row.board), boards: batch.boards } : {}),
      ...(batch.sets !== undefined ? { set: num(row.set), sets: batch.sets } : {}),
      ...(batch.pattern ? { pattern: { ...batch.pattern, ...(num(row.id_from) !== undefined ? { id_from: num(row.id_from), id_to: num(row.id_to) } : {}) } } : {}),
      ...(batch.details ? { details: batch.details } : {}),
      ...(measured.length === 3 ? { measured: { pitch_x_mm: Number(row.pitch_x_mm), pitch_y_mm: Number(row.pitch_y_mm), corner_rms_mm: Number(row.corner_rms_mm) }, ...(batch.usage ? { usage: batch.usage } : {}) } : {}),
    };
    sealed.push(await sealBoardRecord(code!, record));
  }
  if (new Set(sealed.map((r) => r.handle)).size !== sealed.length) fail('two boards got the same handle');
  write(out, sealed);
  const withValues = rows.filter((r) => r.pitch_x_mm !== undefined && r.pitch_x_mm !== null && r.pitch_x_mm !== '').length;
  console.log(`${sealed.length} records sealed (${withValues} with measured values): ${[...sns].sort().join(' ')}`);
  console.log(`written to ${out}: records.json, ${Math.ceil(sealed.length / 8)} upsert file(s)`);
} else if (cmd === 'demo') {
  const code = boardCode(a ?? '');
  if (!code) fail('demo: give a 12-character code (digits and capitals without I, L, O, U)');
  const out = outFolder(b);
  const record: BoardRecord = {
    v: 1, sn: '0000-1-03', board: 3, boards: 16, set: 1, sets: 2,
    pattern: { name: 'ChArUco 12 × 9', dict: 'DICT_5X5_1000', square_mm: 60, marker_mm: 45, id_from: 198, id_to: 251, board_long_mm: 800, board_short_mm: 600, top_left: 'black' },
    measured: { pitch_x_mm: 59.981, pitch_y_mm: 60.004, corner_rms_mm: 0.045 },
    usage: 'Made-up values for testing the page.',
  };
  write(out, [await sealBoardRecord(code!, record)]);
  console.log(`demo record for ${code} written to ${out}`);
} else {
  fail('usage: board-records.ts seal <rows.json> <batch.json> <out-folder> | demo <CODE> <out-folder>');
}
