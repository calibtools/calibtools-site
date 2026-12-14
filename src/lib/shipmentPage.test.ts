import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dayRange, longDay, shortDay, shortRange, STAGES, shipmentLookupHtml, shipmentRecordHtml, shipmentTitle, shipmentUnknownHtml, SHIPMENT_TITLE_SLOT } from './shipmentPage';
import { BOARD_SLOT_END, BOARD_SLOT_START, fillBoardShell } from './boardPage';
import { CONTACT_EMAIL } from './claims';
import { sample } from './shipmentRecord.test';

const ROOT = resolve(import.meta.dirname, '../..');
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/[\s ]+/g, ' ').trim();

describe('dates', () => {
  it('writes a day and a range the US way', () => {
    expect(text(longDay('2026-12-14'))).toBe('December 14, 2026');
    expect(text(dayRange('2026-12-26', '2026-12-29'))).toBe('December 26 to 29, 2026');
    expect(text(dayRange('2026-11-28', '2026-12-02'))).toBe('November 28 to December 2, 2026');
    expect(text(dayRange('2026-12-30', '2027-01-02'))).toBe('December 30, 2026 to January 2, 2027');
    expect(text(dayRange('2026-12-26', '2026-12-26'))).toBe('December 26, 2026');
    expect(text(shortRange('2026-12-26', '2026-12-29'))).toBe('Dec 26 to 29');
    expect(text(shortRange('2026-12-30', '2027-01-02'))).toBe('Dec 30 to Jan 2');
    expect(text(shortRange('2026-12-26', '2026-12-26'))).toBe('Dec 26');
    expect(text(shortDay('2026-12-14'))).toBe('Dec 14, 2026');
  });
});

describe('status page', () => {
  const html = shipmentRecordHtml(sample());
  const page = text(html);
  it('names the order and the day it was last updated', () => {
    expect(page).toContain('Shipment status Order CT-0000 Last updated January 5, 2026');
    expect(shipmentTitle(sample())).toBe('Order CT-0000 shipment status');
  });
  it('lists the shipments of the order in one table: number, contents with mode, estimated delivery', () => {
    expect(page).toContain('Shipment Contents Est. delivery 1 2 calibration boards, 1 crate Air freight Jan 12 to 14 2 4 board stands To be confirmed');
    expect((html.match(/>Shipment<\/th>/g) ?? []).length).toBe(1);
  });
  it('numbers each shipment on its card and tags how it travels', () => {
    expect(page).toContain('Shipment 1 of 2 Air freight 2 calibration boards, 1 crate');
    expect(page).toContain('Shipment 2 of 2 4 board stands');
  });
  it('draws each shipment as a card of its own, with an icon for how it travels', () => {
    expect((html.match(/<section class="flex flex-col border border-ink bg-sheet">/g) ?? []).length).toBe(2);
    expect((html.match(/<h2 class="h-display m-0 text-\[22px\]/g) ?? []).length).toBe(2);
    // two shipments, each with its icon in the overview and on its card; no script, no image file
    expect((html.match(/ viewBox="0 0 24 24"/g) ?? []).length).toBe(4);
    expect(html).not.toContain('<img');
    const first = html.indexOf('</section>');
    expect(first).toBeLessThan(html.indexOf('Shipment 2 of 2'));
  });
  it('picks the icon from the mode: plane for air, ship for sea, parcel for anything else', () => {
    const icon = (mode?: string): string => {
      const r = sample();
      r.shipments = [{ ...r.shipments[0], mode }];
      if (mode === undefined) delete r.shipments[0].mode;
      return /<path d="([^"]+)"/.exec(shipmentRecordHtml(r))?.[1] ?? '';
    };
    const air = icon('Air freight');
    const sea = icon('Sea freight');
    const parcel = icon('Courier');
    expect(new Set([air, sea, parcel]).size).toBe(3);
    expect(icon('Ocean freight')).toBe(sea);
    expect(icon(undefined)).toBe(parcel);
  });
  it('marks how many of the five steps are done', () => {
    expect(STAGES).toHaveLength(5);
    expect(page).toContain('2 calibration boards, 1 crate Picked up Departed Arrived Customs Delivered Status In transit');
    expect(html).toContain('aria-label="Progress: 2 of 5 steps done"');
    const firstCard = html.slice(html.indexOf('<section'), html.indexOf('</section>'));
    expect((firstCard.match(/border-ink bg-ink/g) ?? []).length).toBe(2);
    expect((firstCard.match(/border-line-strong bg-sheet/g) ?? []).length).toBe(3);
    // the second shipment has no stage: no marks on its card
    expect(html.slice(html.indexOf('Shipment 2 of 2'))).not.toContain('Picked up');
  });
  it('gives the facts and the history of each shipment as tables, the newest event first', () => {
    expect(page).toContain('Status In transit Est. delivery Jan 12 to 14, 2026 Destination Springfield, USA Next update Around Jan 7, 2026 Arrival at the destination airport Packages 2 crates 1 board each Size each about 97 × 90 × 87 cm 38 × 36 × 34 in Weight each about 110 kg 243 lb, gross History');
    expect(page).toContain("History Jan 5, 2026 Shenzhen Departed on the flight Jan 3, 2026 Shenzhen Arrived at the forwarder's facility Jan 3, 2026 Shenzhen Collected from our facility");
    expect((html.match(/<table /g) ?? []).length).toBe(5);
  });
  it('lists the packages with outer size and gross weight, metric first, and says "about" for estimates', () => {
    expect(page).toContain('Packages 2 crates 1 board each Size each about 97 × 90 × 87 cm 38 × 36 × 34 in Weight each about 110 kg 243 lb, gross History');
    const r = sample();
    r.shipments[0].packages = [{ count: 1, kind: 'crate', size_cm: [128.4, 67.4, 73.5], weight_kg: 300 }];
    const one = text(shipmentRecordHtml(r));
    expect(one).toContain('Packages 1 crate Size 128 × 67 × 74 cm 51 × 27 × 29 in Weight 300 kg 661 lb, gross History');
    expect(one).not.toContain('about 1');
    r.shipments[0].packages = [{ count: 2, kind: 'crate', size_cm: [97.2, 90.2, 86.9], approx: true }];
    r.shipments[0].weight_kg = 235;
    r.shipments[0].packing = [
      { package: 'Crate 1', item: 'Board <A>', qty: 16 },
      { package: 'Crate 1', item: 'Wrench', qty: 2 },
      { package: 'Crate 2', item: 'Board', qty: 16 },
    ];
    const packed = shipmentRecordHtml(r);
    expect(text(packed)).toContain('Total weight 235 kg 518 lb Packing list Package Contents Qty Crate 1 Board &lt;A&gt; 16 Wrench 2 Crate 2 Board 16 History');
    expect(packed).toContain('Board &lt;A&gt;');
    expect((packed.match(/>Crate 1</g) ?? []).length).toBe(1);
    expect(text(shipmentRecordHtml(r))).toContain('Packages 2 crates Size each about 97 × 90 × 87 cm 38 × 36 × 34 in Total weight 235 kg 518 lb Packing list');
    // the second shipment of the sample has no packages: no such table on its card
    expect(page.slice(page.indexOf('Shipment 2 of 2'))).not.toContain('Packages');
  });
  it('leaves out the lines a shipment has no value for', () => {
    const second = page.slice(page.indexOf('Shipment 2 of 2'));
    expect(second).toContain('Shipment 2 of 2 4 board stands Status At the forwarder (sea freight) History Jan 2, 2026 Handed to the forwarder');
    expect(second).not.toContain('Est. delivery');
    expect(second).not.toContain('Destination');
    expect(second).not.toContain('Next update');
    expect(page).not.toContain('Carrier');
  });
  it('an order with one shipment is not numbered and gets no line about several shipments', () => {
    const r = sample();
    r.shipments = [r.shipments[0]];
    const one = text(shipmentRecordHtml(r));
    expect(one).toContain('Last updated January 5, 2026 Shipment Air freight 2 calibration boards, 1 crate');
    // no overview table above the single card
    expect(one).not.toContain('Contents');
    expect(shipmentRecordHtml(r)).not.toContain('>Shipment</th>');
    expect(one).not.toContain('1 of 1');
  });
  it('shows the carrier and links the tracking number once there is one', () => {
    const r = sample();
    Object.assign(r.shipments[0], { carrier: 'UPS', tracking: '1Z0000000000000000', tracking_url: 'https://www.ups.com/track?tracknum=1Z0000000000000000' });
    const withCarrier = shipmentRecordHtml(r);
    expect(text(withCarrier)).toContain('Carrier UPS Tracking number 1Z0000000000000000');
    expect(withCarrier).toContain('rel="noopener noreferrer" href="https://www.ups.com/track?tracknum=1Z0000000000000000"');
    delete r.shipments[0].tracking_url;
    expect(shipmentRecordHtml(r)).not.toContain('ups.com');
  });
  it('gives the next update without a text when there is none', () => {
    const r = sample();
    delete r.shipments[0].next_text;
    expect(text(shipmentRecordHtml(r))).toContain('Next update Around Jan 7, 2026 Packages 2 crates');
  });
  it('says that estimates can move and where to write', () => {
    expect(page).toContain('Dates are estimates and can move with flights, sailings and customs.');
    expect(page).toContain(`Questions about this shipment: ${CONTACT_EMAIL}`);
  });
  it('escapes what it is given and carries no script', () => {
    expect(html).toContain('forwarder&#39;s');
    expect(html).not.toContain('<script');
  });
});

describe('unknown code page', () => {
  it('says there is no record, offers the form again and says where to write', () => {
    const html = shipmentUnknownHtml();
    const page = text(html);
    expect(page).toContain('No record for this shipment');
    expect(page).toContain('These details do not match');
    expect(page).toContain(CONTACT_EMAIL);
    expect(html).toContain('<form method="post" action="/t/"');
  });
});

describe('lookup page', () => {
  const html = shipmentLookupHtml();
  it('takes any of the three numbers in one field, with a plain form that needs no script', () => {
    expect(text(html)).toContain('Track a shipment Enter any one of these: the tracking number from our shipping email, the number of our quotation (the reference on your purchase order), or your order number. Tracking, quotation or order number ZIP or postal code of the delivery address Needed with a quotation or order number. Leave it empty with a tracking number. Track');
    expect(html).toContain('<label for="t-number"');
    expect(html).toMatch(/<input id="t-number" name="number" type="text" required[^>]*>/);
    expect((html.match(/<form /g) ?? []).length).toBe(1);
    expect((html.match(/<button type="submit"/g) ?? []).length).toBe(1);
    expect(html).not.toContain('<script');
    expect(text(html)).toContain(CONTACT_EMAIL);
  });
  it('is sent as a POST, so no number and no postal code is in an address, and the postal code may stay empty', () => {
    expect(html).toContain('<form method="post" action="/t/"');
    expect(html).toContain('<label for="t-postal"');
    const postal = /<input id="t-postal" name="postal" type="text"[^>]*>/.exec(html)?.[0] ?? '';
    expect(postal).not.toBe('');
    expect(postal).not.toContain('required');
  });
});

describe('shell', () => {
  const source = readFileSync(resolve(ROOT, 'src/pages/t/shell.astro'), 'utf8');
  it('holds the "no record" page in the slot, is not indexed and sends no referrer', () => {
    expect(source).toContain('<div id="board-slot" class="flex flex-col gap-5" set:html={shipmentUnknownHtml()} /><span id="board-slot-end" hidden></span>');
    expect(source).toContain('<title>{SHIPMENT_TITLE_SLOT}</title>');
    expect(source).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(source).toContain('<meta name="referrer" content="no-referrer" />');
  });
  it('carries no analytics, consent banner, cart or site navigation', () => {
    const markup = source.split('---').slice(2).join('---');
    for (const s of ['tags', 'Consent', 'Cart', 'Nav', 'Footer', 'Base', '<script']) expect(markup, s).not.toContain(s);
    expect(source).not.toMatch(/import .*(tags|Consent|Base|Nav|Footer)/);
  });
  it('a status replaces the "no record" page', () => {
    const shell = `<html><head><title>${SHIPMENT_TITLE_SLOT}</title></head><body>${BOARD_SLOT_START}${shipmentUnknownHtml()}${BOARD_SLOT_END}</body></html>`;
    const out = fillBoardShell(shell, 'Order CT-0000 shipment status', '<p>x</p>', SHIPMENT_TITLE_SLOT);
    expect(out).toContain('<title>Order CT-0000 shipment status · Calib.Tools</title>');
    expect(out).toContain(`${BOARD_SLOT_START}<p>x</p>${BOARD_SLOT_END}`);
    expect(out).not.toContain('No record for this shipment');
    // the board title is not in this shell, so filling it as a board page is refused
    expect(() => fillBoardShell(shell, 't', 'x')).toThrow();
  });
});

describe('keeping shipment addresses private', () => {
  it('robots.txt and the sitemap filter leave /t/ out, without touching /tools/ or /targets/', () => {
    const robots = readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8');
    expect(robots).toContain('Disallow: /t/\n');
    expect(robots).toContain('Disallow: /T/\n');
    expect(robots).not.toMatch(/Disallow: \/t\n|Disallow: \/to|Disallow: \/ta/);
    expect(readFileSync(resolve(ROOT, 'astro.config.mjs'), 'utf8')).toMatch(/NOINDEX_PATHS = \[[^\]]*'\/t\/'/);
  });
});
