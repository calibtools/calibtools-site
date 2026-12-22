/**
 * The two pages of /b/<code>: the record of one board, and "no record for this code".
 * Pure text in, HTML out; the function puts the result into the static shell (src/pages/b/shell.astro).
 * No customer, factory or personal name is part of a record, and none is written here.
 */
import { CONTACT_EMAIL } from './claims';
import type { BoardRecord } from './boardRecord';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NBSP = ' ';
const mm = (value: number, digits: number): string => `${value.toFixed(digits)}${NBSP}mm`;
const size = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const two = (n: number, of: number): string => String(n).padStart(Math.max(2, String(of).length), '0');

const row = (label: string, value: string, note = ''): string =>
  `<div class="flex items-baseline justify-between gap-4 border-b border-line py-1.5">` +
  `<dt class="text-[14px] text-ink-muted">${esc(label)}${note ? `<span class="block text-[13px] text-ink-soft">${esc(note)}</span>` : ''}</dt>` +
  `<dd class="m-0 shrink-0 text-right font-mono text-[15px] tabular-nums text-ink">${esc(value)}</dd></div>`;

const section = (label: string, rows: string[]): string =>
  `<section class="flex flex-col gap-2"><h2 class="eyebrow m-0">${esc(label)}</h2><dl class="m-0 border-t border-line-strong">${rows.join('')}</dl></section>`;

const contact = (lead: string): string =>
  `<p class="m-0 text-[14px] text-ink-muted">${esc(lead)} <a class="text-brand-text underline underline-offset-[3px]" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>`;

export function boardTitle(record: BoardRecord): string {
  return `Board ${record.sn}`;
}

const boardSize = (p: NonNullable<BoardRecord['pattern']>): string => {
  const [a, b] = p.portrait ? [p.board_short_mm, p.board_long_mm] : [p.board_long_mm, p.board_short_mm];
  return `${size(a)}${NBSP}×${NBSP}${size(b)}${NBSP}mm`;
};

/** The record of one board. */
export function boardRecordHtml(record: BoardRecord): string {
  const heading = record.title !== undefined ? esc(record.title) : `Board ${two(record.board!, record.boards!)}${NBSP}/${NBSP}${record.boards}`;
  const numbered = record.title !== undefined && record.board !== undefined ? `Board ${two(record.board, record.boards!)}${NBSP}/${NBSP}${record.boards} · ` : '';
  const inSet = record.set !== undefined ? `Set ${record.set}${NBSP}/${NBSP}${record.sets} · ` : '';
  const parts = [
    `<header class="flex flex-col gap-2"><p class="eyebrow m-0">Board record</p><span class="block h-[3px] w-10 bg-brand"></span>` +
      `<h1 class="h-display m-0 text-[28px] leading-tight">${heading}</h1>` +
      `<p class="m-0 font-mono text-[15px] text-ink">${numbered}${inSet}S/N${NBSP}${esc(record.sn)}</p></header>`,
  ];
  const p = record.pattern;
  if (p) {
    const pattern = [row('Type', p.name)];
    if (p.dict) pattern.push(row('Dictionary', p.dict));
    pattern.push(row('Square', mm(p.square_mm, 1)));
    if (p.marker_mm !== undefined) pattern.push(row('Marker', mm(p.marker_mm, 1)));
    if (p.id_from !== undefined && p.id_to !== undefined) pattern.push(row('Marker IDs', `${p.id_from}–${p.id_to}`));
    pattern.push(row('Board', boardSize(p)));
    if (p.top_left) pattern.push(row('Top-left square', p.top_left));
    for (const [label, value] of record.details ?? []) pattern.push(row(label, value));
    parts.push(section('Pattern', pattern));
  } else {
    parts.push(section('Specification', (record.details ?? []).map(([label, value]) => row(label, value))));
  }
  const m = record.measured;
  if (m && p) {
    // X runs across the board as it is used: along the short side of a board that stands on a short side.
    const [xSide, ySide] = p.portrait ? [p.board_short_mm, p.board_long_mm] : [p.board_long_mm, p.board_short_mm];
    parts.push(
      section('Measured on this board', [
        row('Square pitch X', mm(m.pitch_x_mm, 3), `along the ${size(xSide)}${NBSP}mm side`),
        row('Square pitch Y', mm(m.pitch_y_mm, 3), `along the ${size(ySide)}${NBSP}mm side`),
        row('Corner position', `${mm(m.corner_rms_mm, 3)} RMS`, 'against the grid at measured pitch'),
      ]),
    );
    if (record.usage) parts.push(`<p class="m-0 text-[14px] text-ink">${esc(record.usage)}</p>`);
  }
  parts.push(contact('Questions about this board:'));
  return parts.join('');
}

/** A code that has no record. Says so in the page's own words, with the address to write to. */
export function boardUnknownHtml(): string {
  return (
    `<header class="flex flex-col gap-2"><p class="eyebrow m-0">Board record</p><span class="block h-[3px] w-10 bg-brand"></span>` +
    `<h1 class="h-display m-0 text-[28px] leading-tight">No record for this board</h1></header>` +
    `<p class="m-0 text-[16px] text-ink">This address does not match a board we have a record for. If you scanned the code on the back label of a board, send us a photo of the label and we will look it up.</p>` +
    contact('Write to')
  );
}

/** Shown when the record cannot be read right now (the shop did not answer). */
export function boardUnavailableHtml(): string {
  return (
    `<header class="flex flex-col gap-2"><p class="eyebrow m-0">Board record</p><span class="block h-[3px] w-10 bg-brand"></span>` +
    `<h1 class="h-display m-0 text-[28px] leading-tight">The record cannot be loaded right now</h1></header>` +
    `<p class="m-0 text-[16px] text-ink">Please try again in a few minutes.</p>` +
    contact('If it keeps happening, write to')
  );
}

/** The shell page holds the "no record" page between these two marks; a record takes its place. */
export const BOARD_SLOT_START = '<div id="board-slot" class="flex flex-col gap-5">';
export const BOARD_SLOT_END = '</div><span id="board-slot-end" hidden></span>';
export const BOARD_TITLE_SLOT = 'No record for this board · Calib.Tools';

/** The build's page check wants a canonical link on every built page; a board page is sent without it. */
export const BOARD_SHELL_URL = 'https://calib.tools/b/shell/';
export function servedShell(shell: string): string {
  return shell.replace(/<link rel="canonical"[^>]*>/, '');
}

/** Puts a page into the shell (`titleSlot`: the title the shell was built with; the shipment pages have their own). Throws when the shell has lost its slot, so a broken shell cannot go out blank. */
export function fillBoardShell(shell: string, title: string, html: string, titleSlot: string = BOARD_TITLE_SLOT): string {
  const from = shell.indexOf(BOARD_SLOT_START);
  const to = shell.indexOf(BOARD_SLOT_END);
  const head = `<title>${titleSlot}</title>`;
  if (from < 0 || to < from || !shell.includes(head)) throw new Error('board shell: slot missing');
  return (shell.slice(0, from) + BOARD_SLOT_START + html + shell.slice(to)).replace(head, `<title>${esc(title)} · Calib.Tools</title>`);
}
