/**
 * The pages of /t/<code>: the status of an order on its way, and "no record for this code".
 * Pure text in, HTML out; the function puts the result into the static shell (src/pages/t/shell.astro).
 * A record holds no forwarder, recipient, street address or amount, and none is written here.
 */
import { CONTACT_EMAIL } from './claims';
import type { PackingLine, Shipment, ShipmentPackage, ShipmentRecord } from './shipmentRecord';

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

const contact = (lead: string): string =>
  `<p class="m-0 text-[14px] text-ink-muted">${esc(lead)} <a class="text-brand-text underline underline-offset-[3px]" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>`;

const header = (heading: string, line = ''): string =>
  `<header class="flex flex-col gap-2"><p class="eyebrow m-0">Shipment status</p><span class="block h-[3px] w-10 bg-brand"></span>` +
  `<h1 class="h-display m-0 text-[28px] leading-tight">${heading}</h1>${line}</header>`;

/** One cell of the tables on the page. */
const cell = 'border-b border-line py-2 align-top';

/** "Dec 14, 2026": the short form used inside the cards, where a full month name would wrap on a phone. */
export function shortDay(day: string): string {
  const { y, m, d } = parts(day);
  return `${MONTHS[m - 1].slice(0, 3)}${NBSP}${d}, ${y}`;
}

/** "Dec 26 to 29", "Dec 30 to Jan 2", for the overview table, where a full date would wrap. */
export function shortRange(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  const mon = (m: number): string => MONTHS[m - 1].slice(0, 3);
  if (from === to) return `${mon(a.m)}${NBSP}${a.d}`;
  return a.m === b.m && a.y === b.y ? `${mon(a.m)}${NBSP}${a.d} to ${b.d}` : `${mon(a.m)}${NBSP}${a.d} to ${mon(b.m)}${NBSP}${b.d}`;
}

/**
 * Line icons, drawn here so the page needs no file and no script. One per way of travelling; a shipment whose
 * mode names neither air nor sea gets the parcel.
 */
const ICON_PATHS = {
  air: 'M12 2.5 13.4 9.5 21 13.5V15.5L13.4 13.5 13 19 15.3 20.7V22L12 21 8.7 22V20.7L11 19 10.6 13.5 3 15.5V13.5L10.6 9.5Z',
  sea: 'M3 15.5H21L18.6 20.5H5.4ZM6.5 15.5V11.5H17.5V15.5M9.5 11.5V7.5H14.5V11.5M12 7.5V4',
  parcel: 'M4 8 12 4 20 8V16L12 20 4 16ZM4 8 12 12 20 8M12 12V20',
} as const;

function modeIcon(mode: string | undefined, size = 20): string {
  const m = (mode ?? '').toLowerCase();
  const kind = /\bair\b|flight/.test(m) ? 'air' : /\bsea\b|ocean|ship/.test(m) ? 'sea' : 'parcel';
  return `<svg class="shrink-0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${ICON_PATHS[kind]}"/></svg>`;
}

/** The five steps every shipment goes through, in order. `stage` in a record counts how many are done. */
export const STAGES = ['Picked up', 'Departed', 'Arrived', 'Customs', 'Delivered'] as const;

/** The steps as a row of marks: done ones filled, the rest open, joined by a line. */
function stageTrack(stage: number): string {
  const cells = STAGES.map((name, i) => {
    const done = i < stage;
    const mark = `<span class="relative z-10 block h-3 w-3 border ${done ? 'border-ink bg-ink' : 'border-line-strong bg-sheet'}"></span>`;
    const line = i === 0 ? '' : `<span class="absolute right-1/2 top-[5px] h-px w-full ${done ? 'bg-ink' : 'bg-line-strong'}"></span>`;
    return `<li class="relative flex flex-col items-center gap-1.5">${line}${mark}<span class="text-center text-[11px] leading-tight ${done ? 'font-semibold text-ink' : 'text-ink-muted'}">${name}</span></li>`;
  }).join('');
  return `<ol class="m-0 grid list-none grid-cols-5 p-0" aria-label="Progress: ${stage} of ${STAGES.length} steps done">${cells}</ol>`;
}


/** Label and value as one line of a table. */
const fact = (label: string, value: string): string =>
  `<tr><th scope="row" class="${cell} w-[32%] whitespace-nowrap pr-2 text-left text-[14px] font-normal text-ink-muted">${esc(label)}</th><td class="${cell} text-[15px] text-ink">${value}</td></tr>`;

/**
 * The packages of a shipment as rows of the facts table: how many of what, outer size, gross weight. Centimeters
 * and kilograms first, inches and pounds under them, since the receiver plans a lift gate or a forklift from
 * these numbers.
 */
function packageFacts(packages: ShipmentPackage[]): string[] {
  const sub = (t: string): string => `<span class="block text-[13px] text-ink-muted">${t}</span>`;
  return packages.flatMap((p) => {
    const about = p.approx ? 'about ' : '';
    const each = p.count > 1 ? ' each' : '';
    const cm = p.size_cm.map((n) => Math.round(n)).join(`${NBSP}×${NBSP}`);
    const inch = p.size_cm.map((n) => Math.round(n / 2.54)).join(`${NBSP}×${NBSP}`);
    return [
      fact('Packages', `${p.count}${NBSP}${esc(p.kind)}${p.count > 1 ? 's' : ''}${p.contents !== undefined ? sub(esc(p.contents)) : ''}`),
      fact(`Size${each}`, `<span class="tabular-nums">${about}${cm}${NBSP}cm</span>${sub(`${inch}${NBSP}in`)}`),
      ...(p.weight_kg !== undefined
        ? [fact(`Weight${each}`, `<span class="tabular-nums">${about}${Math.round(p.weight_kg)}${NBSP}kg</span>${sub(`${Math.round(p.weight_kg * 2.20462)}${NBSP}lb, gross`)}`)]
        : []),
    ];
  });
}

/** The packing list of a shipment as a table; the name of a package is written once, on its first line. */
function packingHtml(lines: PackingLine[]): string {
  const head = 'border-b border-line-strong pb-1.5 text-left font-mono text-[12px] font-medium uppercase tracking-[0.04em] text-ink-soft';
  const rows = lines
    .map(
      (l, i) =>
        `<tr><td class="${cell} w-[26%] whitespace-nowrap pr-2 text-[15px] font-semibold text-ink">${i === 0 || lines[i - 1].package !== l.package ? esc(l.package) : ''}</td>` +
        `<td class="${cell} pr-2 text-[15px] text-ink">${esc(l.item)}</td>` +
        `<td class="${cell} whitespace-nowrap text-right text-[15px] tabular-nums text-ink">${l.qty}</td></tr>`,
    )
    .join('');
  return (
    `<table class="m-0 w-full border-collapse"><caption class="eyebrow pb-2 text-left">Packing list</caption>` +
    `<thead><tr><th scope="col" class="${head} pr-2">Package</th><th scope="col" class="${head} pr-2">Contents</th><th scope="col" class="${head} text-right">Qty</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>`
  );
}

/**
 * One shipment of the order, as a card of its own: an order that leaves in several shipments (boards by air,
 * stands by sea) has to read as several things at a glance. The strip on top carries the icon of how it
 * travels, its number and the mode; under the title come the progress marks, a table of the facts (the packages with size and gross
 * weight among them) and a table of what has happened, newest first.
 */
function shipmentHtml(s: Shipment, index: number, count: number): string {
  const facts = [fact('Status', `<strong class="font-semibold">${esc(s.status)}</strong>`)];
  if (s.eta_from !== undefined && s.eta_to !== undefined) facts.push(fact('Est. delivery', esc(`${shortRange(s.eta_from, s.eta_to)}, ${s.eta_to.slice(0, 4)}`)));
  if (s.destination !== undefined) facts.push(fact('Destination', esc(s.destination)));
  if (s.next_date !== undefined) facts.push(fact('Next update', `Around ${esc(shortDay(s.next_date))}${s.next_text !== undefined ? `<span class="block text-[13px] text-ink-muted">${esc(s.next_text)}</span>` : ''}`));
  if (s.packages !== undefined) facts.push(...packageFacts(s.packages));
  if (s.weight_kg !== undefined) facts.push(fact('Total weight', `<span class="tabular-nums">${Math.round(s.weight_kg)}${NBSP}kg</span><span class="block text-[13px] text-ink-muted">${Math.round(s.weight_kg * 2.20462)}${NBSP}lb</span>`));
  if (s.carrier !== undefined && s.tracking !== undefined) {
    const number = `<span class="font-mono tabular-nums">${esc(s.tracking)}</span>`;
    const linked = s.tracking_url !== undefined ? `<a class="text-brand-text underline underline-offset-[3px]" rel="noopener noreferrer" href="${esc(s.tracking_url)}">${number}</a>` : number;
    facts.push(fact('Carrier', esc(s.carrier)), fact('Tracking number', linked));
  }
  // newest first: the last thing that happened is what the reader came for
  const events = [...s.events]
    .reverse()
    .map(
      (e) =>
        `<tr><td class="${cell} w-[32%] whitespace-nowrap pr-2 font-mono text-[13px] tabular-nums text-ink-muted">${esc(shortDay(e.date))}${e.place !== undefined ? `<span class="block font-sans text-[13px]">${esc(e.place)}</span>` : ''}</td>` +
        `<td class="${cell} text-[15px] text-ink">${esc(e.text)}</td></tr>`,
    )
    .join('');
  const label = count > 1 ? `Shipment ${index + 1} of ${count}` : 'Shipment';
  const mode = s.mode !== undefined ? `<span class="shrink-0 border border-ink px-2 py-0.5 font-mono text-[12px] font-medium uppercase tracking-[0.04em] text-ink">${esc(s.mode)}</span>` : '';
  return (
    `<section class="flex flex-col border border-ink bg-sheet">` +
    `<div class="flex items-center justify-between gap-3 border-b border-ink bg-ground-alt px-3 py-2 text-ink sm:px-4">` +
    `<p class="m-0 flex items-center gap-2 font-mono text-[13px] font-semibold uppercase tracking-[0.04em]">${modeIcon(s.mode)}${label}</p>${mode}</div>` +
    `<div class="flex flex-col gap-4 px-3 pb-3 pt-4 sm:px-4">` +
    `<h2 class="h-display m-0 text-[22px] leading-tight">${esc(s.title)}</h2>` +
    (s.stage !== undefined ? stageTrack(s.stage) : '') +
    `<table class="m-0 w-full border-collapse border-t border-line-strong"><tbody>${facts.join('')}</tbody></table>` +
    (s.packing !== undefined ? packingHtml(s.packing) : '') +
    `<table class="m-0 w-full border-collapse"><caption class="eyebrow pb-2 text-left">History</caption><tbody class="border-t border-line-strong">${events}</tbody></table>` +
    `</div></section>`
  );
}

/** The shipments of an order side by side in one table: which is which, what is in it, when it is due. */
function overviewHtml(record: ShipmentRecord): string {
  const head = 'border-b border-line-strong pb-1.5 text-left font-mono text-[12px] font-medium uppercase tracking-[0.04em] text-ink-soft';
  const rows = record.shipments
    .map(
      (s, i) =>
        `<tr><td class="${cell} whitespace-nowrap pr-3 text-ink"><span class="flex items-center gap-2 font-mono text-[14px] font-semibold">${modeIcon(s.mode, 18)}${i + 1}</span></td>` +
        `<td class="${cell} pr-3 text-[15px] text-ink">${esc(s.title)}${s.mode !== undefined ? `<span class="block text-[13px] text-ink-muted">${esc(s.mode)}</span>` : ''}</td>` +
        `<td class="${cell} whitespace-nowrap text-[15px] text-ink">${s.eta_from !== undefined && s.eta_to !== undefined ? esc(shortRange(s.eta_from, s.eta_to)) : '<span class="text-ink-muted">To be confirmed</span>'}</td></tr>`,
    )
    .join('');
  return (
    `<table class="m-0 w-full border-collapse"><thead><tr><th scope="col" class="${head} pr-3">Shipment</th><th scope="col" class="${head} pr-3">Contents</th><th scope="col" class="${head}">Est. delivery</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>`
  );
}

export function shipmentTitle(record: ShipmentRecord): string {
  return `Order ${record.order} shipment status`;
}

/** The status of one order: one block per shipment. */
export function shipmentRecordHtml(record: ShipmentRecord): string {
  return [
    header(`Order ${esc(record.order)}`, `<p class="m-0 font-mono text-[15px] text-ink">Last updated ${esc(longDay(record.updated))}</p>`),
    ...(record.shipments.length > 1 ? [overviewHtml(record)] : []),
    ...record.shipments.map((s, i) => shipmentHtml(s, i, record.shipments.length)),
    `<p class="m-0 text-[13px] text-ink-muted">Dates are estimates and can move with flights, sailings and customs.</p>`,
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
