import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dayRange, longDay, shipmentLookupHtml, shipmentRecordHtml, shipmentTitle, shipmentUnknownHtml, SHIPMENT_TITLE_SLOT } from './shipmentPage';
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
  });
});

describe('status page', () => {
  const page = text(shipmentRecordHtml(sample()));
  it('names the order and the day it was last updated', () => {
    expect(page).toContain('Shipment status Order CT-0000 Last updated January 5, 2026');
    expect(shipmentTitle(sample())).toBe('Order CT-0000 shipment status');
  });
  it('gives each shipment its status, estimate and destination, and the newest event first', () => {
    expect(page).toContain('2 calibration boards, 1 crate Status In transit Estimated delivery January 12 to 14, 2026 Destination Springfield, USA Next update Around January 7, 2026 Arrival at the destination airport');
    expect(page).toContain("January 5, 2026 · Shenzhen Departed on the flight January 3, 2026 · Shenzhen Arrived at the forwarder's facility January 3, 2026 · Shenzhen Collected from our facility");
  });
  it('leaves out the lines a shipment has no value for', () => {
    const second = page.slice(page.indexOf('4 board stands'));
    expect(second).toContain('4 board stands Status At the forwarder (sea freight) January 2, 2026 Handed to the forwarder');
    expect(second).not.toContain('Estimated delivery');
    expect(second).not.toContain('Destination');
    expect(second).not.toContain('Next update');
    expect(page).not.toContain('Carrier');
  });
  it('shows the carrier and links the tracking number once there is one', () => {
    const r = sample();
    Object.assign(r.shipments[0], { carrier: 'UPS', tracking: '1Z0000000000000000', tracking_url: 'https://www.ups.com/track?tracknum=1Z0000000000000000' });
    const html = shipmentRecordHtml(r);
    expect(text(html)).toContain('Carrier UPS Tracking number 1Z0000000000000000');
    expect(html).toContain('rel="noopener noreferrer" href="https://www.ups.com/track?tracknum=1Z0000000000000000"');
    delete r.shipments[0].tracking_url;
    expect(shipmentRecordHtml(r)).not.toContain('ups.com');
  });
  it('gives the next update without a text when there is none', () => {
    const r = sample();
    delete r.shipments[0].next_text;
    expect(text(shipmentRecordHtml(r))).toContain('Next update Around January 7, 2026 January 5, 2026 · Shenzhen');
  });
  it('says that estimates can move and where to write', () => {
    expect(page).toContain('Estimated dates can move');
    expect(page).toContain('the day given for the next update is an estimate too');
    expect(page).toContain(`Questions about this shipment: ${CONTACT_EMAIL}`);
  });
  it('escapes what it is given and carries no script', () => {
    const html = shipmentRecordHtml(sample());
    expect(html).toContain('forwarder&#39;s');
    expect(html).not.toContain('<script');
  });
});

describe('unknown code page', () => {
  it('says there is no record, offers both forms again and says where to write', () => {
    const html = shipmentUnknownHtml();
    const page = text(html);
    expect(page).toContain('No record for this shipment');
    expect(page).toContain('These details do not match');
    expect(page).toContain(CONTACT_EMAIL);
    expect(html).toContain('<form method="get" action="/t/"');
    expect(html).toContain('<form method="post" action="/t/"');
  });
});

describe('lookup page', () => {
  const html = shipmentLookupHtml();
  it('asks for the tracking number with a plain form that needs no script', () => {
    expect(text(html)).toContain('Track a shipment Enter the tracking number from our shipping email, or the number of our quotation with the postal code we deliver to. Calib.Tools tracking number Track');
    expect(html).toContain('<form method="get" action="/t/"');
    expect(html).toContain('<label for="t-number"');
    expect(html).toMatch(/<input id="t-number" name="n" type="text" required[^>]*>/);
    expect(html).toContain('<button type="submit"');
    expect(html).not.toContain('<script');
    expect(text(html)).toContain(CONTACT_EMAIL);
  });
  it('also asks for the quotation or order number with the postal code, sent as a POST so neither is in an address', () => {
    expect(text(html)).toContain('Or use your quotation number Quotation number (the reference on your purchase order) or order number ZIP or postal code of the delivery address Track');
    expect(html).toContain('<form method="post" action="/t/"');
    expect(html).toContain('<label for="t-order"');
    expect(html).toMatch(/<input id="t-order" name="order" type="text" required[^>]*>/);
    expect(html).toContain('<label for="t-postal"');
    expect(html).toMatch(/<input id="t-postal" name="postal" type="text" required[^>]*>/);
    expect((html.match(/<button type="submit"/g) ?? []).length).toBe(2);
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
