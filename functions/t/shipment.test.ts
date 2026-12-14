import { describe, it, expect, vi, afterEach } from 'vitest';
import { onRequestGet, onRequestPost } from './[[path]]';
import { onRequest as middleware, shouldCount, wantsMarkdown } from '../_middleware';
import { sealOrderPointer, sealShipmentRecord } from '../../src/lib/shipmentRecord';
import { sealBoardRecord } from '../../src/lib/boardRecord';
import { BOARD_SLOT_START, BOARD_SLOT_END } from '../../src/lib/boardPage';
import { SHIPMENT_TITLE_SLOT, shipmentUnknownHtml } from '../../src/lib/shipmentPage';
import { CONTACT_EMAIL } from '../../src/lib/claims';
import { sample } from '../../src/lib/shipmentRecord.test';
import { sample as boardSample } from '../../src/lib/boardRecord.test';

// Made-up codes. Real codes are never written into this repository.
const CODE = 'TESTSH1PMT01';
const UNKNOWN = 'TESTSH1PMT99';

const assets = (shell = true) => ({
  fetch: async (input: Request | string) => {
    const path = new URL(String(input)).pathname;
    if (path === '/offer-config.json') return new Response(JSON.stringify({ domain: 'shop.example', token: 'tok' }));
    if (path === '/t/shell/' && shell) return new Response(`<html><head><title>${SHIPMENT_TITLE_SLOT}</title><link rel="canonical" href="https://calib.tools/t/shell/"></head><body>${BOARD_SLOT_START}${shipmentUnknownHtml()}${BOARD_SLOT_END}</body></html>`);
    return new Response('', { status: 404 });
  },
});

async function stubShop(ok = true) {
  const { handle, payload } = await sealShipmentRecord(CODE, sample());
  const pointer = await sealOrderPointer('CT-0000', '00000', CODE);
  const byQuotation = await sealOrderPointer('QT-20260101-01', '00000', CODE);
  const stored: Record<string, string> = { [handle]: payload, [pointer.handle]: pointer.payload, [byQuotation.handle]: byQuotation.payload };
  const calls: { handle: string; query: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push({ handle: body.variables.handle, query: body.query });
    if (!ok) return new Response('', { status: 502 });
    const value = stored[body.variables.handle];
    return new Response(JSON.stringify({ data: { metaobject: value ? { field: { value } } : null } }));
  }));
  return calls;
}

const post = (fields: Record<string, string>, path = '/t/', env: object = { ASSETS: assets() }) =>
  onRequestPost({ request: new Request(`https://calib.tools${path}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() }), env, params: {} } as any);

const get = (path: string, env: object = { ASSETS: assets() }) => onRequestGet({ request: new Request(`https://calib.tools${path}`), env, params: {} } as any);

afterEach(() => vi.unstubAllGlobals());

describe('GET /t/<code>', () => {
  it('shows the status of the order', async () => {
    const calls = await stubShop();
    const res = await get(`/t/${CODE}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    // no-transform keeps Cloudflare from adding its analytics beacon to the page
    expect(res.headers.get('Cache-Control')).toBe('private, no-store, no-transform');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    const html = await res.text();
    expect(html).toContain('<title>Order CT-0000 shipment status · Calib.Tools</title>');
    expect(html).toContain('Order CT-0000');
    expect(html).toContain('Departed on the flight');
    expect(html).not.toContain(CODE);
    expect(html).not.toContain('canonical');
    expect(html).not.toContain('<script');
    expect(calls[0].query).toContain('type: "shipment_doc"');
  });
  it('takes the code in small letters and with a closing slash', async () => {
    await stubShop();
    for (const path of [`/t/${CODE.toLowerCase()}`, `/t/${CODE}/`, `/t/${CODE.toLowerCase()}/`]) expect((await get(path)).status, path).toBe(200);
  });
  it('/T/<code> opens the same page', async () => {
    await stubShop();
    const next = vi.fn(async () => new Response('static', { status: 200 }));
    const res = await middleware({ request: new Request(`https://calib.tools/T/${CODE}`, { headers: { Accept: 'text/html' } }), env: { ASSETS: assets() }, params: {}, next, waitUntil: () => {} } as any);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Order CT-0000');
    expect(next).not.toHaveBeenCalled();
  });
  it('a code without a record gets its own page with status 404', async () => {
    const calls = await stubShop();
    const res = await get(`/t/${UNKNOWN}`);
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).toContain('No record for this shipment');
    expect(html).toContain(CONTACT_EMAIL);
    expect(html).not.toContain('CT-0000');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Cache-Control')).toContain('no-transform');
    expect(calls).toHaveLength(1);
  });
  it('anything that is not a code is answered without asking the shop', async () => {
    const calls = await stubShop();
    for (const path of ['/t/shell/', '/t/TESTSHIPMT01', `/t/${CODE}/extra`, '/t/short', `/t/${CODE}.json`, '/t/?n=', '/t/?n=nonsense', '/t/?n=TESTSHIPMT01']) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).toContain('No record for this shipment');
    }
    expect(calls).toHaveLength(0);
  });
  it('/t/ on its own is the page where the tracking number is typed in', async () => {
    const calls = await stubShop();
    for (const path of ['/t/', '/t']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      const html = await res.text();
      expect(html).toContain('<title>Track a shipment · Calib.Tools</title>');
      expect(html).toContain('<form method="post" action="/t/"');
      expect(html).not.toContain('<script');
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
      expect(res.headers.get('Cache-Control')).toBe('private, no-store, no-transform');
    }
    expect(calls).toHaveLength(0);
  });
  it('a typed tracking number leads to its page, however it was typed', async () => {
    const calls = await stubShop();
    for (const typed of ['TEST-SH1P-MT01', 'test-sh1p-mt01', 'TESTSH1PMT01', ' test sh1p mt01 ']) {
      const res = await get(`/t/?n=${encodeURIComponent(typed)}`);
      expect(res.status, typed).toBe(303);
      expect(res.headers.get('Location'), typed).toBe(`/t/${CODE}`);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store, no-transform');
      expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    }
    // the redirect itself does not ask the shop; the page it leads to does
    expect(calls).toHaveLength(0);
    expect((await get('/t/TEST-SH1P-MT01')).status).toBe(200);
  });
  it('a board record stored under the asked handle is not shown as a shipment', async () => {
    // a payload sealed as a board record does not open as a shipment record, whatever handle it sits under
    const board = await sealBoardRecord(CODE, boardSample());
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { metaobject: { field: { value: board.payload } } } }))));
    expect((await get(`/t/${CODE}`)).status).toBe(404);
  });
  it('says so when the shop does not answer, instead of "no record"', async () => {
    await stubShop(false);
    const res = await get(`/t/${CODE}`);
    expect(res.status).toBe(503);
    expect(await res.text()).toContain('cannot be loaded right now');
  });
  it('answers 503 when the shell is missing', async () => {
    await stubShop();
    expect((await get(`/t/${CODE}`, { ASSETS: assets(false) })).status).toBe(503);
  });
});

describe('POST /t/ with a quotation or order number and the postal code of the delivery address', () => {
  it('leads to the status page of the order, however the two were typed', async () => {
    await stubShop();
    for (const fields of [{ number: 'QT-20260101-01', postal: '00000' }, { number: 'qt-20260101-01 Rev J', postal: '00000' }, { number: 'QT2026010101', postal: '00000-1234' }, { number: 'CT-0000', postal: '00000' }, { number: ' ct0000 ', postal: '00000-1234' }, { number: '#0000', postal: ' 00000 ' }]) {
      const res = await post(fields);
      expect(res.status, JSON.stringify(fields)).toBe(303);
      expect(res.headers.get('Location')).toBe(`/t/${CODE}`);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store, no-transform');
      expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    }
  });
  it('the number alone, a wrong postal code or a wrong number open nothing, and the answer is the same', async () => {
    await stubShop();
    const answers: string[] = [];
    for (const fields of [{ number: 'QT-20260101-01', postal: '00001' }, { number: 'QT-20260101-02', postal: '00000' }, { number: 'QT-20260101-01' }, { number: 'CT-0000', postal: '00001' }, { number: 'CT-0001', postal: '00000' }, { number: 'CT-0000', postal: '' }, { number: 'CT-0000' }, { postal: '00000' }, { number: 'nonsense', postal: '00000' }] as Record<string, string>[]) {
      const res = await post(fields);
      expect(res.status, JSON.stringify(fields)).toBe(404);
      expect(res.headers.get('Location')).toBeNull();
      const html = await res.text();
      expect(html).toContain('No record for this shipment');
      expect(html).not.toContain('CT-0000');
      answers.push(html);
    }
    expect(new Set(answers).size).toBe(1);
  });
  it('a tracking number in the same field leads to its page, with or without a postal code, without asking the shop', async () => {
    const calls = await stubShop();
    for (const fields of [{ number: 'TEST-SH1P-MT01' }, { number: 'test sh1p mt01', postal: '' }, { number: 'TESTSH1PMT01', postal: '99999' }] as Record<string, string>[]) {
      const res = await post(fields);
      expect(res.status, JSON.stringify(fields)).toBe(303);
      expect(res.headers.get('Location')).toBe(`/t/${CODE}`);
    }
    expect(calls).toHaveLength(0);
  });
  it('a quotation number typed without hyphens is not taken for a tracking number', async () => {
    await stubShop();
    const alone = await post({ number: 'QT2026010101' });
    expect(alone.status).toBe(404);
    const withPostal = await post({ number: 'QT2026010101', postal: '00000' });
    expect(withPostal.headers.get('Location')).toBe(`/t/${CODE}`);
  });
  it('asks the shop only for a pair that can be one', async () => {
    const calls = await stubShop();
    await post({ number: 'nonsense', postal: '00000' });
    await post({ number: 'CT-0000', postal: '!' });
    await post({ number: 'x'.repeat(5000), postal: '00000' });
    expect(calls).toHaveLength(0);
    await post({ number: 'CT-0000', postal: '00000' });
    expect(calls).toHaveLength(1);
    expect(calls[0].handle).toMatch(/^o[0-9a-f]{32}$/);
  });
  it('is answered at /t/ only, and says so when the shop does not answer', async () => {
    await stubShop();
    expect((await post({ number: 'CT-0000', postal: '00000' }, `/t/${CODE}`)).status).toBe(404);
    await stubShop(false);
    const res = await post({ number: 'CT-0000', postal: '00000' });
    expect(res.status).toBe(503);
    expect(await res.text()).toContain('cannot be loaded right now');
  });
  it('a body that is not a form gets the "no record" page', async () => {
    await stubShop();
    const res = await onRequestPost({ request: new Request('https://calib.tools/t/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"number":"CT-0000","postal":"00000"}' }), env: { ASSETS: assets() }, params: {} } as any);
    expect(res.status).toBe(404);
  });
});

describe('page-view counter and Markdown version', () => {
  it('never counts a shipment address, which would store its code', () => {
    for (const path of [`/t/${CODE}`, `/T/${CODE}`, `/t/${CODE}/`]) {
      const req = new Request(`https://calib.tools${path}`, { headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0' } });
      expect(shouldCount(req, 200), path).toBe(false);
    }
  });
  it('still counts /tools/ and /targets/, which only start with the same letter', () => {
    for (const path of ['/tools/', '/targets/']) {
      const req = new Request(`https://calib.tools${path}`, { headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0' } });
      expect(shouldCount(req, 200), path).toBe(true);
      expect(wantsMarkdown(new Request(`https://calib.tools${path}`, { headers: { Accept: 'text/markdown' } })), path).toBe(true);
    }
  });
});
