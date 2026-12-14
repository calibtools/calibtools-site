/**
 * The pages of /t/<code>: the status of an order on its way, and "no record for this code".
 * Pure text in, HTML out; the function puts the result into the static shell (src/pages/t/shell.astro).
 * A record holds no forwarder, recipient, street address or amount, and none is written here.
 */
import { CONTACT_EMAIL } from './claims';
import type { Shipment, ShipmentRecord } from './shipmentRecord';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const NBSP = ' ';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const parts = (day: string): { y: number; m: number; d: number } => ({ y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) });

/** "December 14, 2026" */
export function longDay(day: string): string {
  const { y, m, d } = parts(day);
  return `${MONTHS[m - 1]}${NBSP}${d}, ${y}`;
}

/** "December 26 to 29, 2026", "December 30, 2026 to January 2, 2027", or one day when both are the same. */
export function dayRange(from: string, to: string): string {
  if (from === to) return longDay(from);
  const a = parts(from);
  const b = parts(to);
  if (a.y === b.y && a.m === b.m) return `${MONTHS[a.m - 1]}${NBSP}${a.d} to ${b.d}, ${a.y}`;
  if (a.y === b.y) return `${MONTHS[a.m - 1]}${NBSP}${a.d} to ${MONTHS[b.m - 1]}${NBSP}${b.d}, ${a.y}`;
  return `${longDay(from)} to ${longDay(to)}`;
}

const row = (label: string, value: string): string =>
  `<div class="flex items-baseline justify-between gap-4 border-b border-line py-1.5">` +
  `<dt class="text-[14px] text-ink-muted">${esc(label)}</dt>` +
  `<dd class="m-0 text-right text-[15px] text-ink">${value}</dd></div>`;

const contact = (lead: string): string =>
  `<p class="m-0 text-[14px] text-ink-muted">${esc(lead)} <a class="text-brand-text underline underline-offset-[3px]" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>`;

const header = (heading: string, line = ''): string =>
  `<header class="flex flex-col gap-2"><p class="eyebrow m-0">Shipment status</p><span class="block h-[3px] w-10 bg-brand"></span>` +
  `<h1 class="h-display m-0 text-[28px] leading-tight">${heading}</h1>${line}</header>`;

/**
 * One shipment of the order, as a card of its own: an order that leaves in several shipments (boards by air,
 * stands by sea) has to read as several things at a glance. The strip on top numbers the shipment and names how
 * it travels; the title and the status are the two largest lines of the card.
 */
function shipmentHtml(s: Shipment, index: number, count: number): string {
  const rows: string[] = [];
  if (s.eta_from !== undefined && s.eta_to !== undefined) rows.push(row('Estimated delivery', esc(dayRange(s.eta_from, s.eta_to))));
  if (s.destination !== undefined) rows.push(row('Destination', esc(s.destination)));
  if (s.next_date !== undefined) rows.push(row('Next update', `Around ${esc(longDay(s.next_date))}${s.next_text !== undefined ? `<span class="block text-[13px] text-ink-muted">${esc(s.next_text)}</span>` : ''}`));
  if (s.carrier !== undefined && s.tracking !== undefined) {
    const number = `<span class="font-mono tabular-nums">${esc(s.tracking)}</span>`;
    const linked = s.tracking_url !== undefined ? `<a class="text-brand-text underline underline-offset-[3px]" rel="noopener noreferrer" href="${esc(s.tracking_url)}">${number}</a>` : number;
    rows.push(row('Carrier', esc(s.carrier)), row('Tracking number', linked));
  }
  // newest first: the last thing that happened is what the reader came for
  const events = [...s.events]
    .reverse()
    .map(
      (e) =>
        `<li class="flex flex-col gap-0.5 border-t border-line py-2">` +
        `<span class="font-mono text-[13px] tabular-nums text-ink-muted">${esc(longDay(e.date))}${e.place !== undefined ? ` · ${esc(e.place)}` : ''}</span>` +
        `<span class="text-[15px] text-ink">${esc(e.text)}</span></li>`,
    )
    .join('');
  const label = count > 1 ? `Shipment ${index + 1} of ${count}` : 'Shipment';
  const mode = s.mode !== undefined ? `<span class="shrink-0 border border-ink px-2 py-0.5 font-mono text-[12px] font-medium uppercase tracking-[0.04em] text-ink">${esc(s.mode)}</span>` : '';
  return (
    `<section class="flex flex-col border border-ink bg-sheet">` +
    `<div class="flex items-center justify-between gap-3 border-b border-ink bg-ground-alt px-4 py-2">` +
    `<p class="m-0 font-mono text-[13px] font-semibold uppercase tracking-[0.04em] text-ink">${label}</p>${mode}</div>` +
    `<div class="flex flex-col gap-3 px-4 pb-2 pt-4">` +
    `<h2 class="h-display m-0 text-[22px] leading-tight">${esc(s.title)}</h2>` +
    `<div class="flex flex-col gap-0.5"><p class="m-0 text-[13px] text-ink-muted">Status</p>` +
    `<p class="m-0 text-[19px] font-semibold leading-snug text-ink">${esc(s.status)}</p></div>` +
    (rows.length > 0 ? `<dl class="m-0 border-t border-line-strong">${rows.join('')}</dl>` : '') +
    `<div class="flex flex-col"><h3 class="eyebrow m-0 pb-2">History</h3><ol class="m-0 list-none p-0">${events}</ol></div>` +
    `</div></section>`
  );
}

export function shipmentTitle(record: ShipmentRecord): string {
  return `Order ${record.order} shipment status`;
}

/** The status of one order: one block per shipment. */
export function shipmentRecordHtml(record: ShipmentRecord): string {
  return [
    header(`Order ${esc(record.order)}`, `<p class="m-0 font-mono text-[15px] text-ink">Last updated ${esc(longDay(record.updated))}</p>`),
    ...(record.shipments.length > 1
      ? [`<p class="m-0 text-[15px] text-ink">This order travels as ${record.shipments.length} separate shipments. Each one has its own status and dates.</p>`]
      : []),
    ...record.shipments.map((s, i) => shipmentHtml(s, i, record.shipments.length)),
    `<p class="m-0 text-[14px] text-ink-muted">Estimated dates can move with flights, sailings and customs. This page is updated when a shipment reaches its next step; the day given for the next update is an estimate too.</p>`,
    contact('Questions about this shipment:'),
  ].join('');
}

/**
 * The form that finds a shipment: one field for any of the three numbers a customer may have, and the postal
 * code of the delivery address. Our tracking number (the code of the status page, written in three groups of
 * four in our emails) is random and opens the page on its own. The number of our quotation (the reference a
 * purchase order carries) and the order number run in sequence, so they need the postal code with them.
 * A plain form without script, sent as a POST so that no number and no postal code ends up in an address.
 */
const lookupForms = (): string =>
  `<form method="post" action="/t/" class="flex flex-col gap-2">` +
  `<label for="t-number" class="label">Tracking, quotation or order number</label>` +
  `<input id="t-number" name="number" type="text" required maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" class="input font-mono uppercase" />` +
  `<label for="t-postal" class="label mt-2">ZIP or postal code of the delivery address</label>` +
  `<input id="t-postal" name="postal" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" class="input font-mono uppercase" />` +
  `<p class="m-0 text-[13px] text-ink-muted">Needed with a quotation or order number. Leave it empty with a tracking number.</p>` +
  `<div class="mt-2"><button type="submit" class="btn-md btn-primary">Track</button></div></form>`;

/** /t/ without a number: where a tracking, quotation or order number is typed in. */
export function shipmentLookupHtml(): string {
  return (
    header('Track a shipment') +
    `<p class="m-0 text-[16px] text-ink">Enter any one of these: the tracking number from our shipping email, the number of our quotation (the reference on your purchase order), or your order number.</p>` +
    lookupForms() +
    contact('Neither at hand? Write to')
  );
}

/** Details that have no record. Says so in the page's own words, with the fields to try again and the address to write to. */
export function shipmentUnknownHtml(): string {
  return (
    header('No record for this shipment') +
    `<p class="m-0 text-[16px] text-ink">These details do not match a shipment we have a record for. Check them against our shipping email or our quotation and try again.</p>` +
    lookupForms() +
    contact('If it still does not open, write to')
  );
}

/** Shown when the record cannot be read right now (the shop did not answer). */
export function shipmentUnavailableHtml(): string {
  return header('The status cannot be loaded right now') + `<p class="m-0 text-[16px] text-ink">Please try again in a few minutes.</p>` + contact('If it keeps happening, write to');
}

export const SHIPMENT_TITLE_SLOT = 'No record for this shipment · Calib.Tools';
/** The build's page check wants a canonical link on every built page; a shipment page is sent without it. */
export const SHIPMENT_SHELL_URL = 'https://calib.tools/t/shell/';
