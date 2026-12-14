/**
 * Board records: what the QR code on the back label of a custom board opens (/b/<code>).
 *
 * A record is stored encrypted (AES-256-GCM) in a Shopify metaobject of type board_doc. Both the
 * metaobject handle and the key are derived from the 12-character code printed on the label, so a
 * list of the metaobjects shows ciphertext under handles that say nothing, and the codes themselves
 * are stored nowhere: not in this repository, not in the build, not in the shop.
 * Runs on Web Crypto (Cloudflare Workers, browsers, Node 20+).
 */
import { storefrontConfig, type OfferDocEnv } from './offerDoc';

export type BoardEnv = OfferDocEnv;

/** Codes use digits and capital letters without I, L, O and U, so a printed code cannot be misread. */
const CODE_RE = /^[0-9A-HJKMNP-TV-Z]{12}$/;

/** The code as printed (capitals), or null when the text is not a board code. Case does not matter. */
export function boardCode(text: string): string | null {
  const code = text.trim().toUpperCase();
  return CODE_RE.test(code) ? code : null;
}

export interface BoardPattern {
  /** Pattern name with its size in squares, for example "ChArUco 12 × 9". */
  name: string;
  dict?: string;
  square_mm: number;
  marker_mm?: number;
  id_from?: number;
  id_to?: number;
  /** Board outline, long side first. */
  board_long_mm: number;
  board_short_mm: number;
  /** The board is used standing on a short side; its size is then written short side first, as on its label. */
  portrait?: boolean;
  top_left?: 'black' | 'white';
}

export interface BoardMeasured {
  /** Measured square pitch along the long side and along the short side. */
  pitch_x_mm: number;
  pitch_y_mm: number;
  /** Corner positions against a grid at the measured pitch, RMS. */
  corner_rms_mm: number;
}

export interface BoardRecord {
  v: 1;
  sn: string;
  /** Heading of the page when the board is not one of a numbered run, for example "Board A" or "Glass checkerboard". */
  title?: string;
  /** Number of the board in its run, with the size of the run. Left out together when `title` says what it is. */
  board?: number;
  boards?: number;
  /** Left out together for a board that is not part of a set. */
  set?: number;
  sets?: number;
  /** Left out for a target that is not a marker or square pattern on a board; `details` then describes it. */
  pattern?: BoardPattern;
  /** Further lines of the specification as [label, value], shown as they are. */
  details?: [string, string][];
  /** Left out for a board that has no measurement yet; the page then shows no measured values. */
  measured?: BoardMeasured;
  /** One or two sentences on how to use the measured values, shown under them. */
  usage?: string;
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 9999;
const isSize = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100000;
const isId = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 100000;
const isText = (s: unknown, max: number): s is string => typeof s === 'string' && s.length > 0 && s.length <= max && !/[<>&"']/.test(s);

/** What is wrong with a record, or null. A record with a problem is never stored and never shown. */
export function boardRecordProblem(r: any): string | null {
  if (!r || typeof r !== 'object' || r.v !== 1) return 'not a version 1 record';
  if (!isText(r.sn, 24) || !/^[0-9A-Z-]+$/.test(r.sn)) return 'sn';
  if (r.title !== undefined && !isText(r.title, 40)) return 'title';
  if ((r.board === undefined) !== (r.boards === undefined)) return 'board / boards';
  if (r.board !== undefined && (!isCount(r.board) || !isCount(r.boards) || r.board > r.boards)) return 'board / boards';
  if (r.board === undefined && r.title === undefined) return 'title or board';
  if ((r.set === undefined) !== (r.sets === undefined)) return 'set / sets';
  if (r.set !== undefined && (!isCount(r.set) || !isCount(r.sets) || r.set > r.sets)) return 'set / sets';
  const p = r.pattern;
  if (p === undefined && r.details === undefined) return 'pattern or details';
  if (p !== undefined) {
    if (!p || typeof p !== 'object') return 'pattern';
    if (!isText(p.name, 40)) return 'pattern.name';
    if (p.dict !== undefined && (!isText(p.dict, 40) || !/^[A-Za-z0-9_]+$/.test(p.dict))) return 'pattern.dict';
    if (!isSize(p.square_mm)) return 'pattern.square_mm';
    if (p.marker_mm !== undefined && (!isSize(p.marker_mm) || p.marker_mm >= p.square_mm)) return 'pattern.marker_mm';
    if ((p.id_from === undefined) !== (p.id_to === undefined)) return 'pattern.id_from / id_to';
    if (p.id_from !== undefined && (!isId(p.id_from) || !isId(p.id_to) || p.id_to < p.id_from)) return 'pattern.id_from / id_to';
    if (!isSize(p.board_long_mm) || !isSize(p.board_short_mm) || p.board_short_mm > p.board_long_mm) return 'pattern.board size';
    if (p.portrait !== undefined && typeof p.portrait !== 'boolean') return 'pattern.portrait';
    if (p.top_left !== undefined && p.top_left !== 'black' && p.top_left !== 'white') return 'pattern.top_left';
  }
  if (r.details !== undefined) {
    if (!Array.isArray(r.details) || r.details.length === 0 || r.details.length > 10) return 'details';
    for (const line of r.details) {
      if (!Array.isArray(line) || line.length !== 2 || !isText(line[0], 30) || !isText(line[1], 40)) return 'details';
    }
  }
  const m = r.measured;
  if (m !== undefined) {
    if (!m || typeof m !== 'object' || p === undefined) return 'measured';
    // A measured pitch more than 2 % away from the nominal square is a mix-up, not a measurement.
    for (const k of ['pitch_x_mm', 'pitch_y_mm'] as const) {
      if (!isSize(m[k]) || Math.abs(m[k] / p.square_mm - 1) > 0.02) return `measured.${k}`;
    }
    if (typeof m.corner_rms_mm !== 'number' || !(m.corner_rms_mm >= 0) || m.corner_rms_mm > p.square_mm / 10) return 'measured.corner_rms_mm';
  }
  if (r.usage !== undefined && (!isText(r.usage, 300) || m === undefined)) return 'usage';
  return null;
}

export const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const b64url = (bytes: Uint8Array): string => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64url = (s: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
export const utf8 = (s: string): Uint8Array<ArrayBuffer> => new Uint8Array(new TextEncoder().encode(s).slice().buffer);

/**
 * Iterations a key derivation may use on the site. One derivation of 384 bits runs twice this many HMAC rounds
 * and has to fit, with the rest of the request, into the CPU time a Pages Function gets (10 ms on the free plan).
 * The first version used 100,000 (about 35 ms): single requests passed, a few dozen in a minute did not, and
 * Cloudflare then answered every record page with "Worker exceeded resource limits" (2026-12-14). 2,000 is about
 * 1 ms. A code has 60 random bits, so the iterations were never what keeps a copied list of records closed.
 */
export const KDF_ITERATIONS = 2_000;

/** Salt "v2": records sealed under "v1" (100,000 iterations) were sealed again under this one. */
const KDF = { name: 'PBKDF2', hash: 'SHA-256', salt: utf8('calib.tools/b/v2'), iterations: KDF_ITERATIONS } as const;

/** Metaobject handle and AES key of a code. `code` must have passed boardCode. */
export async function boardLocator(code: string): Promise<{ handle: string; key: CryptoKey }> {
  const material = await crypto.subtle.importKey('raw', utf8(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(KDF, material, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { handle: `b${hex(bits.slice(0, 16))}`, key };
}

/** Encrypt a record for storage. Throws when the record has a problem. */
export async function sealBoardRecord(code: string, record: BoardRecord): Promise<{ handle: string; payload: string }> {
  const problem = boardRecordProblem(record);
  if (problem) throw new Error(`board record ${record?.sn ?? ''}: ${problem}`);
  const { handle, key } = await boardLocator(code);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8(JSON.stringify(record)));
  return { handle, payload: `b1.${b64url(iv)}.${b64url(new Uint8Array(ct))}` };
}

/** Decrypt a stored payload. Null when it was sealed for another code, was altered, or is not a valid record. */
export async function openBoardRecord(payload: string, key: CryptoKey): Promise<BoardRecord | null> {
  const parts = payload.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'b1') return null;
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(parts[1]) }, key, fromB64url(parts[2]));
    const record = JSON.parse(new TextDecoder().decode(pt));
    return boardRecordProblem(record) ? null : (record as BoardRecord);
  } catch {
    return null;
  }
}

export type BoardLookup = { status: 'ok'; record: BoardRecord } | { status: 'not-found' } | { status: 'unavailable' };

const QUERY = `query($handle: String!) { metaobject(handle: { type: "board_doc", handle: $handle }) { field(key: "payload") { value } } }`;

/** Looks a code up in the shop. `code` must have passed boardCode. */
export async function lookupBoard(env: BoardEnv, origin: string, code: string): Promise<BoardLookup> {
  const cfg = await storefrontConfig(env, origin);
  if (!cfg) return { status: 'unavailable' };
  const { handle, key } = await boardLocator(code);
  let res: Response;
  try {
    res = await fetch(`https://${cfg.domain}/api/2025-07/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': cfg.token },
      body: JSON.stringify({ query: QUERY, variables: { handle } }),
    });
  } catch {
    return { status: 'unavailable' };
  }
  if (!res.ok) return { status: 'unavailable' };
  const body = (await res.json().catch(() => null)) as any;
  if (!body || body.errors) return { status: 'unavailable' };
  const payload = body.data?.metaobject?.field?.value;
  if (typeof payload !== 'string') return { status: 'not-found' };
  const record = await openBoardRecord(payload, key);
  return record ? { status: 'ok', record } : { status: 'not-found' };
}
