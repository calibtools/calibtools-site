/**
 * Forwarder feed: what a forwarder's own interface reports about a shipment, put in our words.
 *
 * A shipment of a status page (src/lib/shipmentRecord.ts) may name a forwarder order in its `feed` field. When
 * the page is opened, that order is asked for at the forwarder and its steps are added to the ones written by
 * hand. The customer's tracking number, the address of the page and the record in the shop stay as they are.
 * Nothing the forwarder writes is shown: each of its lines is matched to a step we know and worded here; a line
 * that matches nothing is left out. Neither the forwarder nor its reference reaches the page.
 * Any failure (no account set, no answer in time, an answer we cannot read, a cancelled order) leaves the
 * record as it was written.
 *
 * Forwarder "nk": https://api.usniuku.com, sign-in with the account in NIUKU_ACCOUNT and NIUKU_PASSWORD (set
 * in the Pages project, never in this repository), then the order detail by our order number at the forwarder.
 */
import { isDay, type Shipment, type ShipmentEvent, type ShipmentRecord } from './shipmentRecord';

export interface FeedRef {
  /** Which forwarder. */
  via: 'nk';
  /** Our order number at that forwarder: 7 to 15 capitals, digits and hyphens. */
  ref: string;
}

export interface FeedEnv {
  NIUKU_ACCOUNT?: string;
  NIUKU_PASSWORD?: string;
}

export interface Feed {
  /** What has happened, oldest first, in our words. */
  events: ShipmentEvent[];
  /** Steps done, as in Shipment.stage. */
  stage: number;
  /** The latest step, as the status line. */
  status: string;
}

export function feedRefProblem(f: any): string | null {
  if (!f || typeof f !== 'object') return 'an object';
  if (Object.keys(f).some((k) => k !== 'via' && k !== 'ref')) return 'only "via" and "ref"';
  if (f.via !== 'nk') return 'via: "nk"';
  if (typeof f.ref !== 'string' || !/^[0-9A-Z][0-9A-Z-]{6,14}$/.test(f.ref)) return 'ref: 7 to 15 capitals, digits and hyphens';
  return null;
}

type Kind = 'collected' | 'warehouse' | 'booked' | 'export' | 'departed' | 'arrived' | 'inspection' | 'cleared' | 'terminal' | 'out' | 'delivered';

/** Steps done once a line of this kind is there (1 picked up, 2 departed, 3 arrived, 4 through customs, 5 delivered). */
const STAGE: Record<Kind, number> = { collected: 1, warehouse: 1, booked: 1, export: 1, departed: 2, arrived: 3, inspection: 3, cleared: 4, terminal: 4, out: 4, delivered: 5 };

const TEXT: Record<Kind, [air: string, sea: string]> = {
  collected: ['Collected', 'Collected'],
  warehouse: ['Arrived at the export warehouse', 'Arrived at the export warehouse'],
  booked: ['Booked on a flight', 'Booked on a vessel'],
  export: ['Cleared export customs', 'Cleared export customs'],
  departed: ['Flight departed', 'Vessel departed'],
  arrived: ['Arrived in the destination country', 'Arrived in the destination country'],
  inspection: ['Held for a customs inspection', 'Held for a customs inspection'],
  cleared: ['Cleared customs', 'Cleared customs'],
  terminal: ['Collected for delivery', 'Collected for delivery'],
  out: ['Out for delivery', 'Out for delivery'],
  delivered: ['Delivered', 'Delivered'],
};

/**
 * The forwarder's lines by what they say, first match wins. Read from its Chinese text, which is the one it
 * writes itself. Order matters: a release before the inspection it ends, delivery before collection.
 */
const PATTERNS: [RegExp, Kind | null][] = [
  [/已提交|新订单/, null],
  [/签收/, 'delivered'],
  [/派送|送货中|已预约|改约|重约/, 'out'],
  [/国内查验放行|报关放行|国内报关/, 'export'],
  [/清关放行|查验放行|清关完成/, 'cleared'],
  [/查验/, 'inspection'],
  [/提柜|卸柜|目的.{0,4}提货|已提货出/, 'terminal'],
  [/抵港|到港|抵达|落地|卸船/, 'arrived'],
  [/起飞|开船|开航|离港|装船/, 'departed'],
  // "入仓成功，准备预配柜" is the arrival at the warehouse, not the booking
  [/入仓成功|已入仓|货物入仓/, 'warehouse'],
  [/预配|配舱|订舱/, 'booked'],
  [/提货|揽收/, 'collected'],
];

const CITIES: Record<string, string> = { 上海: 'Shanghai', 深圳: 'Shenzhen', 广州: 'Guangzhou', 宁波: 'Ningbo', 义乌: 'Yiwu', 厦门: 'Xiamen', 青岛: 'Qingdao', 东莞: 'Dongguan', 佛山: 'Foshan', 香港: 'Hong Kong' };

function kindOf(content: string): Kind | null {
  for (const [pattern, kind] of PATTERNS) if (pattern.test(content)) return kind;
  return null;
}

/** The forwarder's order detail as a feed, or null when it is not a live order we can read. */
export function feedFromDetail(answer: any): Feed | null {
  if (!answer || typeof answer !== 'object' || String(answer.code) !== '200') return null;
  const data = answer.data;
  const lines = data?.logisticsTrackResponseList;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 200) return null;
  const sea = ['0', '1'].includes(String(data?.orderBaseRsponse?.freightMethod ?? '')) ? 1 : 0;

  const read: { at: string; kind: Kind; place?: string }[] = [];
  for (const line of lines) {
    const at = typeof line?.date === 'string' ? line.date : '';
    const content = typeof line?.content === 'string' ? line.content : '';
    if (!isDay(at.slice(0, 10))) return null;
    const kind = kindOf(content);
    if (!kind) continue;
    const city = kind === 'warehouse' ? Object.keys(CITIES).find((c) => content.includes(c)) : undefined;
    read.push({ at, kind, ...(city ? { place: CITIES[city] } : {}) });
  }
  read.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  const events: ShipmentEvent[] = [];
  const seen = new Set<Kind>();
  let latest: Kind | null = null;
  for (const r of read) {
    if (seen.has(r.kind)) continue;
    seen.add(r.kind);
    events.push({ date: r.at.slice(0, 10), ...(r.place ? { place: r.place } : {}), text: TEXT[r.kind][sea] });
    if (!latest || STAGE[r.kind] >= STAGE[latest]) latest = r.kind;
  }
  if (!latest) return null;
  return { events, stage: STAGE[latest], status: TEXT[latest][sea] };
}

/**
 * The record with what the forwarders reported: `feeds[i]` belongs to `record.shipments[i]`, null where there
 * was no answer. Our own events stay; the forwarder's come after them. A shipment is never moved back.
 */
export function applyFeed(record: ShipmentRecord, feeds: (Feed | null)[]): ShipmentRecord {
  let updated = record.updated;
  const shipments = record.shipments.map((s, i): Shipment => {
    const feed = feeds[i];
    if (!feed) return s;
    const lastOwn = s.events[s.events.length - 1]?.date ?? '';
    const known = new Set(s.events.map((e) => e.text));
    const added = feed.events.filter((e) => e.date >= lastOwn && !known.has(e.text));
    if (added.length === 0) return s;
    const events = [...s.events, ...added].slice(-40);
    const last = events[events.length - 1].date;
    if (last > updated) updated = last;
    const stage = s.stage ?? 1;
    if (feed.stage < stage) return { ...s, events };
    const next: Shipment = { ...s, events, status: feed.status, stage: feed.stage };
    if (feed.stage > stage) {
      delete next.next_date;
      delete next.next_text;
    }
    return next;
  });
  // "next update" is never before the day the page was last brought up to date
  return { ...record, updated, shipments: shipments.map((s) => (s.next_date !== undefined && s.next_date < updated ? { ...s, next_date: undefined, next_text: undefined } : s)).map(strip) };
}

function strip(s: Shipment): Shipment {
  const out = { ...s };
  if (out.next_date === undefined) delete out.next_date;
  if (out.next_text === undefined) delete out.next_text;
  return out;
}

/**
 * How long the forwarder may take for all of it; the page is not held up longer. Measured from the Pages
 * network on 2026-12-18: about 0.5 s with a kept token, 2 to 3 s when it has to sign in first.
 */
export const FEED_TIMEOUT_MS = 4000;

const BASE = 'https://api.usniuku.com/portal/api/1.0/openApi';

// The forwarder's token is good for 24 hours. Kept in memory for half of that, so a page opened shortly after
// another does not sign in again. Per account, and gone with the worker; stored nowhere.
let tokens = new Map<string, { token: string; until: number }>();
export function resetFeedTokens(): void {
  tokens = new Map();
}

async function post(fetchImpl: typeof fetch, path: string, body: unknown, signal: AbortSignal, token?: string): Promise<any> {
  const res = await fetchImpl(`${BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'calib.tools shipment status', ...(token ? { token } : {}) },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) return null;
  return JSON.parse(await res.text());
}

async function signIn(env: FeedEnv, fetchImpl: typeof fetch, signal: AbortSignal): Promise<string | null> {
  const answer = await post(fetchImpl, 'login', { account: env.NIUKU_ACCOUNT, password: env.NIUKU_PASSWORD }, signal);
  const token = String(answer?.code) === '200' ? answer?.data?.token : null;
  if (typeof token !== 'string' || token.length < 8) return null;
  tokens.set(env.NIUKU_ACCOUNT!, { token, until: Date.now() + 12 * 3600 * 1000 });
  return token;
}

/** Why a feed was or was not there, for the Server-Timing header of the page: never a text of the forwarder. */
export type FeedOutcome = 'ok' | 'no-account' | 'sign-in' | 'answer' | 'timeout' | 'error';

/** Asks the forwarder for one order. Null on any failure; never throws. `note` is told how it went. */
export async function fetchFeed(env: FeedEnv, ref: FeedRef, fetchImpl: typeof fetch = fetch, note: (o: FeedOutcome, detail?: string) => void = () => {}): Promise<Feed | null> {
  if (!env.NIUKU_ACCOUNT || !env.NIUKU_PASSWORD || feedRefProblem(ref)) {
    note('no-account');
    return null;
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FEED_TIMEOUT_MS);
  try {
    const kept = tokens.get(env.NIUKU_ACCOUNT);
    let token = kept && kept.until > Date.now() ? kept.token : await signIn(env, fetchImpl, abort.signal);
    if (!token) {
      note('sign-in');
      return null;
    }
    let answer = await post(fetchImpl, 'getFirstLegOrderDetail', { clientNo: ref.ref }, abort.signal, token);
    if (kept && token === kept.token && String(answer?.code) !== '200' && String(answer?.code) !== '501') {
      // the kept token may have been withdrawn: one fresh sign-in, one more try
      tokens.delete(env.NIUKU_ACCOUNT);
      token = await signIn(env, fetchImpl, abort.signal);
      if (!token) {
        note('sign-in');
        return null;
      }
      answer = await post(fetchImpl, 'getFirstLegOrderDetail', { clientNo: ref.ref }, abort.signal, token);
    }
    const feed = feedFromDetail(answer);
    // the forwarder's own code only (a few characters), to tell a refused request from an answer we cannot read
    note(feed ? 'ok' : 'answer', String(answer?.code ?? 'none').replace(/[^0-9A-Za-z]/g, '').slice(0, 8));
    return feed;
  } catch (e) {
    note(abort.signal.aborted ? 'timeout' : 'error');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The record as the page shows it: with the forwarders' reports where a shipment names one. */
export async function withFeeds(env: FeedEnv, record: ShipmentRecord, fetchImpl: typeof fetch = fetch, notes: string[] = []): Promise<ShipmentRecord> {
  if (!record.shipments.some((s) => s.feed)) return record;
  const feeds = await Promise.all(record.shipments.map((s) => (s.feed ? fetchFeed(env, s.feed, fetchImpl, (o, detail) => notes.push(detail ? `${o}-${detail}` : o)) : null)));
  return applyFeed(record, feeds);
}
