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

function shipmentHtml(s: Shipment): string {
  const rows = [row('Status', esc(s.status))];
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
        `<li class="flex flex-col gap-0.5 border-b border-line py-2">` +
        `<span class="font-mono text-[13px] tabular-nums text-ink-muted">${esc(longDay(e.date))}${e.place !== undefined ? ` · ${esc(e.place)}` : ''}</span>` +
        `<span class="text-[15px] text-ink">${esc(e.text)}</span></li>`,
    )
    .join('');
  return (
    `<section class="flex flex-col gap-2"><h2 class="eyebrow m-0">${esc(s.title)}</h2>` +
    `<dl class="m-0 border-t border-line-strong">${rows.join('')}</dl>` +
    `<ol class="m-0 list-none p-0">${events}</ol></section>`
  );
}

export function shipmentTitle(record: ShipmentRecord): string {
  return `Order ${record.order} shipment status`;
}

/** The status of one order: one block per shipment. */
export function shipmentRecordHtml(record: ShipmentRecord): string {
  return [
    header(`Order ${esc(record.order)}`, `<p class="m-0 font-mono text-[15px] text-ink">Last updated ${esc(longDay(record.updated))}</p>`),
    ...record.shipments.map(shipmentHtml),
    `<p class="m-0 text-[14px] text-ink-muted">Estimated dates can move with flights, sailings and customs. This page is updated when a shipment reaches its next step; the day given for the next update is an estimate too.</p>`,
    contact('Questions about this shipment:'),
  ].join('');
}

/**
 * The two ways to find a shipment, as plain forms without script.
 * By tracking number: the number is ours (the code of the status page), written in three groups of four in our
 * emails; the form asks /t/ for it. By reference: the number of our quotation (the one a purchase order refers
 * to) or the order number, together with the postal code of the delivery address; that form is sent as a POST,
 * so neither value ends up in an address.
 */
const lookupForms = (): string =>
  `<form method="get" action="/t/" class="flex flex-col gap-2">` +
  `<label for="t-number" class="label">Calib.Tools tracking number</label>` +
  `<div class="flex gap-2"><input id="t-number" name="n" type="text" required maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" class="input font-mono uppercase" />` +
  `<button type="submit" class="btn-md btn-primary shrink-0">Track</button></div></form>` +
  `<form method="post" action="/t/" class="flex flex-col gap-2 border-t border-line pt-5">` +
  `<p class="eyebrow m-0">Or use your quotation number</p>` +
  `<label for="t-order" class="label">Quotation number (the reference on your purchase order) or order number</label>` +
  `<input id="t-order" name="order" type="text" required maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="QT-XXXXXXXX-XX" class="input font-mono uppercase" />` +
  `<label for="t-postal" class="label">ZIP or postal code of the delivery address</label>` +
  `<div class="flex gap-2"><input id="t-postal" name="postal" type="text" required maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" class="input font-mono uppercase" />` +
  `<button type="submit" class="btn-md btn-secondary shrink-0">Track</button></div></form>`;

/** /t/ without a number: where a tracking number, or an order number with its postal code, is typed in. */
export function shipmentLookupHtml(): string {
  return (
    header('Track a shipment') +
    `<p class="m-0 text-[16px] text-ink">Enter the tracking number from our shipping email, or the number of our quotation with the postal code we deliver to.</p>` +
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
