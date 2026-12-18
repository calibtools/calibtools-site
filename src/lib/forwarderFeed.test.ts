import { describe, expect, it, vi } from 'vitest';
import { applyFeed, feedFromDetail, fetchFeed, FEED_TIMEOUT_MS, resetFeedTokens } from './forwarderFeed';
import { shipmentRecordProblem, type Shipment, type ShipmentRecord } from './shipmentRecord';
import { shipmentRecordHtml } from './shipmentPage';

// What the forwarder's interface answers for an air order that is in the export warehouse and booked on a
// flight (the shape of its "order detail" answer; the texts are the ones it writes).
const DETAIL = {
  code: '200',
  message: '成功',
  data: {
    orderBaseRsponse: { orderNo: 'NK000000001', clientNo: 'CT-0000-BOARDS', freightMethod: '4', orderStatus: '0' },
    logisticsTrackResponseList: [
      { date: '2026-01-06 15:40:00', content: '【CN】您的订单已预配，准备装车', contentEn: '【CN】Your order is provisioned and ready to be loaded.' },
      { date: '2026-01-05 16:08:00', content: '【CN】您的订单已在【上海仓】入仓成功，准备预配柜', contentEn: '【CN】Your goods has been successfully delivered into the 【Shanghai Warehouse】, and is ready to be loaded.' },
      { date: '2026-01-05 13:41:00', content: '【CN】您的订单已提交，请尽快安排货物送仓', contentEn: '【CN】Your order has been submitted.' },
    ],
  },
};

const track = (...lines: [string, string][]) => ({ code: '200', data: { orderBaseRsponse: { freightMethod: '4' }, logisticsTrackResponseList: lines.map(([date, content]) => ({ date, content, contentEn: 'Forwarder Co. text' })) } });

const SHIPMENT: Shipment = {
  title: '2 calibration boards',
  status: 'At the forwarder, Shenzhen',
  mode: 'Air freight',
  stage: 1,
  next_date: '2026-01-07',
  next_text: 'Flight departure',
  feed: { via: 'nk', ref: 'CT-0000-BOARDS' },
  events: [
    { date: '2026-01-03', place: 'Shenzhen', text: 'Collected from our facility' },
  ],
};
const RECORD: ShipmentRecord = { v: 1, order: 'CT-0000', updated: '2026-01-04', shipments: [SHIPMENT] };

describe('feedFromDetail: the forwarder\'s answer in our own words', () => {
  it('keeps what happened, oldest first, and leaves out the order being placed', () => {
    const feed = feedFromDetail(DETAIL)!;
    expect(feed.events).toEqual([
      { date: '2026-01-05', place: 'Shanghai', text: 'Arrived at the export warehouse' },
      { date: '2026-01-06', text: 'Booked on a flight' },
    ]);
    expect(feed.stage).toBe(1);
    expect(feed.status).toBe('Booked on a flight');
  });

  it('never passes on a text of the forwarder', () => {
    const all = JSON.stringify(feedFromDetail(DETAIL));
    expect(all).not.toMatch(/Warehouse|provisioned|submitted|【|订单|NK0|CT-0000-BOARDS/);
  });

  it('reads the steps of a whole journey', () => {
    const feed = feedFromDetail(track(
      ['2026-01-05 10:00:00', '您的订单已在【深圳仓】入仓成功'],
      ['2026-01-07 02:00:00', '航班已起飞'],
      ['2026-01-08 09:00:00', '货物已到港'],
      ['2026-01-09 09:00:00', '国外清关放行'],
      ['2026-01-10 09:00:00', '已安排卡车派送'],
      ['2026-01-12 15:00:00', '客户已签收'],
    ))!;
    expect(feed.events.map((e) => e.text)).toEqual(['Arrived at the export warehouse', 'Flight departed', 'Arrived in the destination country', 'Cleared customs', 'Out for delivery', 'Delivered']);
    expect(feed.stage).toBe(5);
    expect(feed.status).toBe('Delivered');
  });

  it('says ship for sea freight', () => {
    const d = track(['2026-01-07 02:00:00', '已开船']);
    d.data.orderBaseRsponse.freightMethod = '0';
    expect(feedFromDetail(d)!.events[0].text).toBe('Vessel departed');
  });

  it('leaves out a line it does not know, and a repeated step', () => {
    const feed = feedFromDetail(track(
      ['2026-01-05 10:00:00', '您的订单已在【上海仓】入仓成功'],
      ['2026-01-05 11:00:00', '某个没见过的说明'],
      ['2026-01-05 12:00:00', '您的订单已在【上海仓】入仓成功'],
    ))!;
    expect(feed.events).toHaveLength(1);
  });

  it('is null for an answer that is not an order: failed, cancelled, empty, or not this shape', () => {
    expect(feedFromDetail({ code: '500', message: '失败' })).toBeNull();
    expect(feedFromDetail({ code: '501', data: DETAIL.data })).toBeNull();
    expect(feedFromDetail({ code: '200', data: {} })).toBeNull();
    expect(feedFromDetail({ code: '200', data: { logisticsTrackResponseList: [{ date: 'soon', content: '已签收' }] } })).toBeNull();
    expect(feedFromDetail(null)).toBeNull();
    expect(feedFromDetail('<html>')).toBeNull();
  });
});

describe('applyFeed', () => {
  const feed = feedFromDetail(DETAIL)!;

  it('puts the forwarder\'s steps after our own, moves status and date on, and the record still passes', () => {
    const out = applyFeed(RECORD, [feed]);
    expect(out.updated).toBe('2026-01-06');
    expect(out.shipments[0].events.map((e) => e.text)).toEqual(['Collected from our facility', 'Arrived at the export warehouse', 'Booked on a flight']);
    expect(out.shipments[0].status).toBe('Booked on a flight');
    expect(out.shipments[0].next_text).toBe('Flight departure');
    expect(shipmentRecordProblem(out)).toBeNull();
  });

  it('drops the "next update" once the shipment is past the step the record was written at', () => {
    const departed = feedFromDetail(track(['2026-01-08 02:00:00', '航班已起飞']))!;
    const out = applyFeed(RECORD, [departed]);
    expect(out.shipments[0].stage).toBe(2);
    expect(out.shipments[0].next_date).toBeUndefined();
    expect(out.shipments[0].next_text).toBeUndefined();
    expect(shipmentRecordProblem(out)).toBeNull();
  });

  it('never moves a shipment back: a record written by hand that is further along stays', () => {
    const ahead: ShipmentRecord = { ...RECORD, updated: '2026-01-09', shipments: [{ ...SHIPMENT, stage: 3, status: 'In customs, Boston', next_date: undefined, next_text: undefined }] };
    const out = applyFeed(ahead, [feed]);
    expect(out.shipments[0].stage).toBe(3);
    expect(out.shipments[0].status).toBe('In customs, Boston');
    expect(out.updated).toBe('2026-01-09');
  });

  it('leaves a shipment without an answer as it was written', () => {
    expect(applyFeed(RECORD, [null])).toEqual(RECORD);
  });

  it('the page shows no reference of the forwarder', () => {
    const html = shipmentRecordHtml(applyFeed(RECORD, [feed]));
    expect(html).not.toMatch(/CT-0000-BOARDS|"nk"|feed/);
    expect(html).toContain('Booked on a flight');
    expect(shipmentRecordHtml(RECORD)).not.toMatch(/CT-0000-BOARDS/);
  });
});

describe('shipment record: the feed field', () => {
  it('takes a forwarder reference and refuses anything else in it', () => {
    expect(shipmentRecordProblem(RECORD)).toBeNull();
    const withFeed = (feed: unknown) => ({ ...RECORD, shipments: [{ ...SHIPMENT, feed }] });
    expect(shipmentRecordProblem(withFeed({ via: 'ups', ref: 'CT-0000-BOARDS' }))).toMatch(/feed/);
    expect(shipmentRecordProblem(withFeed({ via: 'nk', ref: 'short' }))).toMatch(/feed/);
    expect(shipmentRecordProblem(withFeed({ via: 'nk', ref: 'CT-0000-BOARDS', password: 'x' }))).toMatch(/feed/);
  });
});

// A forwarder that behaves like the real one: the sign-in wants JSON with account and password and answers
// code 500 otherwise; the order detail wants the token in a header and the order number in a JSON body.
function forwarder(opts: { detail?: unknown; slow?: boolean } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const headers = new Headers(init.headers);
    const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (opts.slow) await new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    if (init.method !== 'POST' || headers.get('Content-Type') !== 'application/json') return json({ code: '500', message: 'bad request' });
    const body = JSON.parse(String(init.body));
    if (url === 'https://api.usniuku.com/portal/api/1.0/openApi/login') {
      return body.account === 'ACC' && body.password === 'PW' ? json({ code: '200', data: { token: 'TOKEN-0001-first', refreshToken: '' } }) : json({ code: '500', message: '账号或密码错误' });
    }
    if (url === 'https://api.usniuku.com/portal/api/1.0/openApi/getFirstLegOrderDetail') {
      if (headers.get('token') !== 'TOKEN-0001-first') return json({ code: '401', message: 'token invalid' });
      return body.clientNo === 'CT-0000-BOARDS' ? json(opts.detail ?? DETAIL) : json({ code: '500', message: '订单不存在' });
    }
    return new Response('not found', { status: 404 });
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

const ENV = { NIUKU_ACCOUNT: 'ACC', NIUKU_PASSWORD: 'PW' };

describe('fetchFeed', () => {
  it('signs in, asks for the order, and signs in only once for the next order', async () => {
    resetFeedTokens();
    const f = forwarder();
    const feed = await fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, f.impl);
    expect(feed?.status).toBe('Booked on a flight');
    await fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, f.impl);
    expect(f.calls.filter((c) => c.url.endsWith('/login'))).toHaveLength(1);
    expect(f.calls).toHaveLength(3);
  });

  it('is null without the account settings, and then asks nobody', async () => {
    resetFeedTokens();
    const f = forwarder();
    expect(await fetchFeed({}, { via: 'nk', ref: 'CT-0000-BOARDS' }, f.impl)).toBeNull();
    expect(f.calls).toHaveLength(0);
  });

  it('is null for a wrong password, an unknown order, a cancelled order and an answer that is not JSON', async () => {
    resetFeedTokens();
    expect(await fetchFeed({ NIUKU_ACCOUNT: 'ACC', NIUKU_PASSWORD: 'no' }, { via: 'nk', ref: 'CT-0000-BOARDS' }, forwarder().impl)).toBeNull();
    resetFeedTokens();
    expect(await fetchFeed(ENV, { via: 'nk', ref: 'CT-9999-BOARDS' }, forwarder().impl)).toBeNull();
    resetFeedTokens();
    expect(await fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, forwarder({ detail: { code: '501', message: '已取消' } }).impl)).toBeNull();
    resetFeedTokens();
    expect(await fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, (async () => new Response('<html>busy</html>', { status: 502 })) as unknown as typeof fetch)).toBeNull();
  });

  it('gives up on a forwarder that does not answer in time', async () => {
    resetFeedTokens();
    vi.useFakeTimers();
    const pending = fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, forwarder({ slow: true }).impl);
    await vi.advanceTimersByTimeAsync(FEED_TIMEOUT_MS + 10);
    expect(await pending).toBeNull();
    vi.useRealTimers();
  });

  it('signs in again when the forwarder no longer takes the token it gave', async () => {
    resetFeedTokens();
    const f = forwarder();
    await fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, f.impl);
    const stale = (async (url: string, init: RequestInit) => {
      if (url.endsWith('/login')) return new Response(JSON.stringify({ code: '200', data: { token: 'TOKEN-0002-second' } }));
      const ok = new Headers(init.headers).get('token') === 'TOKEN-0002-second';
      return new Response(JSON.stringify(ok ? DETAIL : { code: '401', message: 'token invalid' }));
    }) as unknown as typeof fetch;
    expect((await fetchFeed(ENV, { via: 'nk', ref: 'CT-0000-BOARDS' }, stale))?.status).toBe('Booked on a flight');
  });
});
