/**
 * Shipment records: the status page of an order on its way to the customer (/t/<code>).
 *
 * Works like the board records (src/lib/boardRecord.ts): a record is stored encrypted (AES-256-GCM) in a
 * Shopify metaobject, here of type shipment_doc, and both the metaobject handle and the key are derived
 * from the 12-character code in the address. The codes are stored nowhere: not in this repository, not in
 * the build, not in the shop. A record is written by hand from what the forwarder reports. A shipment may
 * also name its order at a forwarder (`feed`); the forwarder's steps are then added when the page is opened
 * (src/lib/forwarderFeed.ts).
 * A record holds what the customer may read and, in `feed`, the one reference that is never shown: no
 * recipient, no street address, no amount. A field the format does not know is refused, so none of these
 * can be stored by accident.
 */
import { storefrontConfig, type OfferDocEnv } from './offerDoc';
import { b64url, boardCode, fromB64url, hex, KDF_ITERATIONS, utf8 } from './boardRecord';
import { feedRefProblem, type FeedEnv, type FeedRef } from './forwarderFeed';

export type ShipmentEnv = OfferDocEnv & FeedEnv;

/**
 * A shipment code is what the customer knows as the Calib.Tools tracking number. Same alphabet and length as a
 * board code; written in groups of four ("TEST-SH1P-MT01") it is read with or without the hyphens or spaces.
 */
export function shipmentCode(text: string): string | null {
  return boardCode(text.replace(/[\s-]/g, ''));
}

/** The tracking number as it is written for a customer: three groups of four. `code` must have passed shipmentCode. */
export function trackingNumber(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * A new random code: 12 characters, 60 bits. Never one that reads as a quotation number without its hyphens
 * ("QT2026112101"), so the one field of the lookup form can tell the two apart.
 */
export function newShipmentCode(): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const code = Array.from(bytes, (b) => CODE_ALPHABET[b & 31]).join('');
    if (!/^QT20\d{8}$/.test(code)) return code;
  }
}

export interface ShipmentEvent {
  /** Local date at the place, YYYY-MM-DD. */
  date: string;
  place?: string;
  text: string;
}

/** What a shipment is packed in: so the receiver knows what arrives and what it takes to unload it. */
export interface ShipmentPackage {
  /** How many packages of this kind. */
  count: number;
  /** What the package is, in the singular: "crate", "carton", "pallet". */
  kind: string;
  /** What is in one of them, for example "16 boards each". */
  contents?: string;
  /** Outer size of one package in centimeters: length, width, height. */
  size_cm: [number, number, number];
  /** Gross weight of one package in kilograms, when it was weighed by the piece. */
  weight_kg?: number;
  /** True while size and weight are estimates; the page then writes them with "about". */
  approx?: boolean;
}

/** One line of the packing list: what is in which package, and how many. */
export interface PackingLine {
  /** The package as it is marked on the outside, for example "Crate 1". */
  package: string;
  /** The item, with the detail that tells it apart ("Calibration board, 800 × 600 × 15 mm"). */
  item: string;
  /** How many. */
  qty: number;
}

export interface Shipment {
  /** What this shipment is, for example "32 calibration boards, 2 crates". */
  title: string;
  /** Where it is now, in a few words. */
  status: string;
  /** How it travels, shown as a tag and an icon on the shipment: "Air freight", "Sea freight", "Courier". */
  mode?: string;
  /**
   * How many of the five steps are done (shipmentPage STAGES: picked up, departed, arrived, customs, delivered),
   * 1 to 5; drawn as the row of progress marks. Left out, the card has no marks.
   */
  stage?: number;
  /** Estimated delivery, a range of days. Left out together while there is no estimate. */
  eta_from?: string;
  eta_to?: string;
  /** City and state or country, never a street address. */
  destination?: string;
  /**
   * When this page is expected to change next, to the day and as an estimate ("around"), with what is expected
   * then, for example "Flight departure". The text is optional; without a day there is no text.
   */
  next_date?: string;
  next_text?: string;
  /** The packages of this shipment, with size and gross weight. */
  packages?: ShipmentPackage[];
  /** Weight of the whole shipment in kilograms as the forwarder booked it in. */
  weight_kg?: number;
  /** The packing list: the lines of one package after each other. */
  packing?: PackingLine[];
  /** What has happened, oldest first. */
  events: ShipmentEvent[];
  /** The carrier that delivers, once known, with its tracking number and the address of its tracking page. */
  carrier?: string;
  tracking?: string;
  tracking_url?: string;
  /** Our order at a forwarder whose reports are added to `events` when the page is opened. Never shown. */
  feed?: FeedRef;
}

export interface ShipmentRecord {
  v: 1;
  /** Order number, for example "CT-1005". */
  order: string;
  /** Day the record was last written, YYYY-MM-DD. */
  updated: string;
  shipments: Shipment[];
}

const isText = (s: unknown, max: number): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= max && !/[<>&"\\\u0000-\u001f]/.test(s);

/** A calendar day that exists, written YYYY-MM-DD. */
export function isDay(s: unknown): s is string {
  if (typeof s !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const unknownKey = (o: object, allowed: string[]): string | null => Object.keys(o).find((k) => !allowed.includes(k)) ?? null;

/** What is wrong with a record, or null. A record with a problem is never stored and never shown. */
export function shipmentRecordProblem(r: any): string | null {
  if (!r || typeof r !== 'object' || r.v !== 1) return 'not a version 1 record';
  const extra = unknownKey(r, ['v', 'order', 'updated', 'shipments']);
  if (extra) return `unknown field "${extra}"`;
  if (typeof r.order !== 'string' || !/^[0-9A-Z][0-9A-Z-]{2,23}$/.test(r.order)) return 'order';
  if (!isDay(r.updated)) return 'updated';
  if (!Array.isArray(r.shipments) || r.shipments.length === 0 || r.shipments.length > 8) return 'shipments';
  for (const [i, s] of r.shipments.entries()) {
    const at = `shipments[${i}]`;
    if (!s || typeof s !== 'object') return at;
    const extraS = unknownKey(s, ['title', 'status', 'mode', 'stage', 'eta_from', 'eta_to', 'destination', 'next_date', 'next_text', 'packages', 'weight_kg', 'packing', 'events', 'carrier', 'tracking', 'tracking_url', 'feed']);
    if (extraS) return `${at}: unknown field "${extraS}"`;
    if (!isText(s.title, 60)) return `${at}.title`;
    if (!isText(s.status, 60)) return `${at}.status`;
    if (s.mode !== undefined && !isText(s.mode, 20)) return `${at}.mode`;
    if (s.stage !== undefined && !(Number.isInteger(s.stage) && s.stage >= 1 && s.stage <= 5)) return `${at}.stage: a whole number from 1 to 5`;
    if ((s.eta_from === undefined) !== (s.eta_to === undefined)) return `${at}.eta_from / eta_to`;
    if (s.eta_from !== undefined && (!isDay(s.eta_from) || !isDay(s.eta_to) || s.eta_to < s.eta_from)) return `${at}.eta_from / eta_to`;
    if (s.destination !== undefined && !isText(s.destination, 40)) return `${at}.destination`;
    if (s.next_date !== undefined && (!isDay(s.next_date) || s.next_date < r.updated)) return `${at}.next_date: a day on or after "updated"`;
    if (s.next_text !== undefined && (s.next_date === undefined || !isText(s.next_text, 60))) return `${at}.next_text`;
    if (s.packages !== undefined) {
      if (!Array.isArray(s.packages) || s.packages.length === 0 || s.packages.length > 10) return `${at}.packages`;
      for (const [k, p] of s.packages.entries()) {
        const where = `${at}.packages[${k}]`;
        if (!p || typeof p !== 'object') return where;
        const extraP = unknownKey(p, ['count', 'kind', 'contents', 'size_cm', 'weight_kg', 'approx']);
        if (extraP) return `${where}: unknown field "${extraP}"`;
        if (!Number.isInteger(p.count) || p.count < 1 || p.count > 99) return `${where}.count`;
        if (!isText(p.kind, 20) || !/^[a-z][a-z ]*$/.test(p.kind)) return `${where}.kind: small letters, singular ("crate")`;
        if (p.contents !== undefined && !isText(p.contents, 40)) return `${where}.contents`;
        if (!Array.isArray(p.size_cm) || p.size_cm.length !== 3 || !p.size_cm.every((n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 1500)) return `${where}.size_cm: three numbers in centimeters`;
        if (p.weight_kg !== undefined && (typeof p.weight_kg !== 'number' || !Number.isFinite(p.weight_kg) || p.weight_kg <= 0 || p.weight_kg > 30000)) return `${where}.weight_kg`;
        if (p.approx !== undefined && typeof p.approx !== 'boolean') return `${where}.approx`;
      }
    }
    if (s.weight_kg !== undefined && (typeof s.weight_kg !== 'number' || !Number.isFinite(s.weight_kg) || s.weight_kg <= 0 || s.weight_kg > 100000)) return `${at}.weight_kg`;
    if (s.packing !== undefined) {
      if (!Array.isArray(s.packing) || s.packing.length === 0 || s.packing.length > 40) return `${at}.packing`;
      for (const [k, l] of s.packing.entries()) {
        const where = `${at}.packing[${k}]`;
        if (!l || typeof l !== 'object') return where;
        const extraL = unknownKey(l, ['package', 'item', 'qty']);
        if (extraL) return `${where}: unknown field "${extraL}"`;
        if (!isText(l.package, 20)) return `${where}.package`;
        if (!isText(l.item, 80)) return `${where}.item`;
        if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 9999) return `${where}.qty`;
      }
    }
    if (!Array.isArray(s.events) || s.events.length === 0 || s.events.length > 40) return `${at}.events`;
    let last = '';
    for (const [k, e] of s.events.entries()) {
      const where = `${at}.events[${k}]`;
      if (!e || typeof e !== 'object') return where;
      const extraE = unknownKey(e, ['date', 'place', 'text']);
      if (extraE) return `${where}: unknown field "${extraE}"`;
      if (!isDay(e.date)) return `${where}.date`;
      if (e.date < last) return `${where}: events must be listed oldest first`;
      if (e.date > r.updated) return `${where}: dated after "updated"; an event that has not happened is not listed`;
      last = e.date;
      if (e.place !== undefined && !isText(e.place, 40)) return `${where}.place`;
      if (!isText(e.text, 120)) return `${where}.text`;
    }
    if (s.feed !== undefined && feedRefProblem(s.feed)) return `${at}.feed: ${feedRefProblem(s.feed)}`;
    if ((s.tracking === undefined) !== (s.carrier === undefined)) return `${at}.carrier / tracking`;
    if (s.carrier !== undefined && !isText(s.carrier, 30)) return `${at}.carrier`;
    if (s.tracking !== undefined && (typeof s.tracking !== 'string' || !/^[0-9A-Za-z][0-9A-Za-z -]{3,39}$/.test(s.tracking))) return `${at}.tracking`;
    if (s.tracking_url !== undefined) {
      if (s.tracking === undefined) return `${at}.tracking_url without tracking`;
      if (typeof s.tracking_url !== 'string' || s.tracking_url.length > 200 || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[A-Za-z0-9\/?=_.,:%+~#-]*$/.test(s.tracking_url)) return `${at}.tracking_url`;
    }
  }
  return null;
}

/** Its own salt, so a board code and a shipment code never share a key. Iterations: see KDF_ITERATIONS. */
const KDF = { name: 'PBKDF2', hash: 'SHA-256', salt: utf8('calib.tools/t/v2'), iterations: KDF_ITERATIONS } as const;

/** Metaobject handle and AES key of a code. `code` must have passed shipmentCode. */
export async function shipmentLocator(code: string): Promise<{ handle: string; key: CryptoKey }> {
  const material = await crypto.subtle.importKey('raw', utf8(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(KDF, material, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { handle: `t${hex(bits.slice(0, 16))}`, key };
}

/** Encrypt a record for storage. Throws when the record has a problem. */
export async function sealShipmentRecord(code: string, record: ShipmentRecord): Promise<{ handle: string; payload: string }> {
  const problem = shipmentRecordProblem(record);
  if (problem) throw new Error(`shipment record ${typeof record?.order === 'string' ? record.order : ''}: ${problem}`);
  const { handle, key } = await shipmentLocator(code);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8(JSON.stringify(record)));
  return { handle, payload: `t1.${b64url(iv)}.${b64url(new Uint8Array(ct))}` };
}

/** Decrypt a stored payload. Null when it was sealed for another code, was altered, or is not a valid record. */
export async function openShipmentRecord(payload: string, key: CryptoKey): Promise<ShipmentRecord | null> {
  const parts = payload.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 't1') return null;
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(parts[1]) }, key, fromB64url(parts[2]));
    const record = JSON.parse(new TextDecoder().decode(pt));
    return shipmentRecordProblem(record) ? null : (record as ShipmentRecord);
  } catch {
    return null;
  }
}

/**
 * Looking a shipment up by reference: the quotation number ("QT-20261121-01", the number a purchase order
 * refers to) or the order number as on the invoice ("CT-1005"), together with the
 * postal code of the delivery address. Both numbers run in sequence, so the number alone would open anyone's
 * page; the postal code is what only the customer and we know. The pair leads to a small sealed pointer that
 * holds the code of the status page and nothing else. Neither the order number nor the postal code is stored
 * in the clear: both go into the key, as the code does for the page itself.
 */
export function orderNumber(text: string): string | null {
  const t = text.toUpperCase().replace(/[\s#]/g, '');
  const m = /^(?:([A-Z]{2})-?)?(\d{3,8})$/.exec(t);
  return m ? `${m[1] ?? 'CT'}-${m[2]}` : null;
}

/**
 * The number of our quotation, which a customer's purchase order usually carries as its reference:
 * "QT-20261121-01". A revision written after it ("Rev J") is left out, since every revision of a quotation
 * leads to the same order.
 */
export function quotationNumber(text: string): string | null {
  const t = text.toUpperCase().replace(/[\s,;]*-?\s*\bREV(ISION)?\.?\s*[A-Z0-9]{1,2}\s*$/, '').replace(/[\s#]/g, '');
  const m = /^QT-?(20\d{6})-?(\d{2})$/.exec(t);
  return m ? `QT-${m[1]}-${m[2]}` : null;
}

/** What a customer may type as the reference of an order: the quotation number or the order number. */
export function referenceNumber(text: string): string | null {
  return quotationNumber(text) ?? orderNumber(text);
}

/** Postal code as typed, reduced to letters and digits; a US ZIP+4 counts as its first five digits. */
export function postalCode(text: string): string | null {
  const t = text.toUpperCase().replace(/[\s-]/g, '');
  if (!/^[0-9A-Z]{3,10}$/.test(t)) return null;
  return /^\d{9}$/.test(t) ? t.slice(0, 5) : t;
}

const ORDER_KDF = { name: 'PBKDF2', hash: 'SHA-256', salt: utf8('calib.tools/t/order/v2'), iterations: KDF_ITERATIONS } as const;

/** Handle and key of the pointer for an order number and postal code. Both must have passed their checks. */
export async function orderLocator(order: string, postal: string): Promise<{ handle: string; key: CryptoKey }> {
  const material = await crypto.subtle.importKey('raw', utf8(`${order}|${postal}`), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(ORDER_KDF, material, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { handle: `o${hex(bits.slice(0, 16))}`, key };
}

/** The sealed pointer from an order number and postal code to the code of the status page. */
export async function sealOrderPointer(order: string, postal: string, code: string): Promise<{ handle: string; payload: string }> {
  if (referenceNumber(order) !== order || postalCode(postal) !== postal || shipmentCode(code) !== code) throw new Error('order pointer: reference number, postal code or code not in its checked form');
  const { handle, key } = await orderLocator(order, postal);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8(JSON.stringify({ v: 1, code })));
  return { handle, payload: `o1.${b64url(iv)}.${b64url(new Uint8Array(ct))}` };
}

/** The code a pointer leads to. Null when it was sealed for other details, was altered, or does not hold a code. */
export async function openOrderPointer(payload: string, key: CryptoKey): Promise<string | null> {
  const parts = payload.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'o1') return null;
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(parts[1]) }, key, fromB64url(parts[2]));
    const pointer = JSON.parse(new TextDecoder().decode(pt));
    return pointer && pointer.v === 1 && typeof pointer.code === 'string' && shipmentCode(pointer.code) === pointer.code ? pointer.code : null;
  } catch {
    return null;
  }
}

export type OrderLookup = { status: 'ok'; code: string } | { status: 'not-found' } | { status: 'unavailable' };

export type ShipmentLookup = { status: 'ok'; record: ShipmentRecord } | { status: 'not-found' } | { status: 'unavailable' };

const QUERY = `query($handle: String!) { metaobject(handle: { type: "shipment_doc", handle: $handle }) { field(key: "payload") { value } } }`;

/** The stored payload under a handle: the text, null when there is none, or 'unavailable' when the shop did not answer. */
async function storedPayload(env: ShipmentEnv, origin: string, handle: string): Promise<string | null | 'unavailable'> {
  const cfg = await storefrontConfig(env, origin);
  if (!cfg) return 'unavailable';
  let res: Response;
  try {
    res = await fetch(`https://${cfg.domain}/api/2025-07/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': cfg.token },
      body: JSON.stringify({ query: QUERY, variables: { handle } }),
    });
  } catch {
    return 'unavailable';
  }
  if (!res.ok) return 'unavailable';
  const body = (await res.json().catch(() => null)) as any;
  if (!body || body.errors) return 'unavailable';
  const payload = body.data?.metaobject?.field?.value;
  return typeof payload === 'string' ? payload : null;
}

/** Looks a code up in the shop. `code` must have passed shipmentCode. */
export async function lookupShipment(env: ShipmentEnv, origin: string, code: string): Promise<ShipmentLookup> {
  const { handle, key } = await shipmentLocator(code);
  const payload = await storedPayload(env, origin, handle);
  if (payload === 'unavailable') return { status: 'unavailable' };
  if (payload === null) return { status: 'not-found' };
  const record = await openShipmentRecord(payload, key);
  return record ? { status: 'ok', record } : { status: 'not-found' };
}

/** Looks an order number with its postal code up in the shop. Both must have passed their checks. */
export async function lookupOrder(env: ShipmentEnv, origin: string, order: string, postal: string): Promise<OrderLookup> {
  const { handle, key } = await orderLocator(order, postal);
  const payload = await storedPayload(env, origin, handle);
  if (payload === 'unavailable') return { status: 'unavailable' };
  if (payload === null) return { status: 'not-found' };
  const code = await openOrderPointer(payload, key);
  return code ? { status: 'ok', code } : { status: 'not-found' };
}
