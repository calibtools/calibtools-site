import { describe, it, expect, vi, afterEach } from 'vitest';
import { onRequestGet } from './[[path]]';
import { onRequest as middleware, shouldCount } from '../_middleware';
import { sealBoardRecord } from '../../src/lib/boardRecord';
import { BOARD_SLOT_START, BOARD_SLOT_END, BOARD_TITLE_SLOT, boardUnknownHtml } from '../../src/lib/boardPage';
import { CONTACT_EMAIL } from '../../src/lib/claims';
import { sample } from '../../src/lib/boardRecord.test';

// Made-up codes. Real codes are never written into this repository.
const CODE = 'TESTB0ARD001';
const UNKNOWN = 'TESTB0ARD999';

const assets = (shell = true) => ({
  fetch: async (input: Request | string) => {
    const path = new URL(String(input)).pathname;
    if (path === '/offer-config.json') return new Response(JSON.stringify({ domain: 'shop.example', token: 'tok' }));
    if (path === '/b/shell/' && shell) return new Response(`<html><head><title>${BOARD_TITLE_SLOT}</title><link rel="canonical" href="https://calib.tools/b/shell/"></head><body>${BOARD_SLOT_START}${boardUnknownHtml()}${BOARD_SLOT_END}</body></html>`);
    return new Response('', { status: 404 });
  },
});

async function stubShop(ok = true) {
  const { handle, payload } = await sealBoardRecord(CODE, sample());
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const asked = JSON.parse(String(init?.body)).variables.handle;
    calls.push(asked);
    if (!ok) return new Response('', { status: 502 });
    return new Response(JSON.stringify({ data: { metaobject: asked === handle ? { field: { value: payload } } : null } }));
  }));
  return calls;
}

const get = (path: string, env: object = { ASSETS: assets() }) => onRequestGet({ request: new Request(`https://calib.tools${path}`), env, params: {} } as any);

afterEach(() => vi.unstubAllGlobals());

describe('GET /b/<code>', () => {
  it('shows the record of the board', async () => {
    await stubShop();
    const res = await get(`/b/${CODE}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    // no-transform keeps Cloudflare from adding its analytics beacon to the page
    expect(res.headers.get('Cache-Control')).toBe('private, no-store, no-transform');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    const html = await res.text();
    expect(html).toContain('<title>Board 0000-1-03 · Calib.Tools</title>');
    expect(html).toContain('S/N 0000-1-03');
    expect(html).toContain('59.981 mm');
    expect(html).not.toContain(CODE);
    expect(html).not.toContain('canonical');
  });
  it('takes the code in small letters and with a closing slash', async () => {
    await stubShop();
    for (const path of [`/b/${CODE.toLowerCase()}`, `/b/${CODE}/`, `/b/${CODE.toLowerCase()}/`]) expect((await get(path)).status, path).toBe(200);
  });
  it('/B/<code>, as the label spells it, opens the same page', async () => {
    await stubShop();
    const next = vi.fn(async () => new Response('static', { status: 200 }));
    const res = await middleware({ request: new Request(`https://calib.tools/B/${CODE}`, { headers: { Accept: 'text/html' } }), env: { ASSETS: assets() }, params: {}, next, waitUntil: () => {} } as any);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('S/N 0000-1-03');
    expect(next).not.toHaveBeenCalled();
  });
  it('a code without a record gets its own page with status 404', async () => {
    const calls = await stubShop();
    const res = await get(`/b/${UNKNOWN}`);
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).toContain('No record for this board');
    expect(html).toContain(CONTACT_EMAIL);
    expect(html).not.toContain('0000-1-03');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Cache-Control')).toContain('no-transform');
    expect(calls).toHaveLength(1);
  });
  it('anything that is not a code is answered without asking the shop', async () => {
    const calls = await stubShop();
    for (const path of ['/b/', '/b/shell/', '/b/TESTBOARD001', `/b/${CODE}/extra`, '/b/short', `/b/${CODE}.json`]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).toContain('No record for this board');
    }
    expect(calls).toHaveLength(0);
  });
  it('says so when the shop does not answer, instead of "no record"', async () => {
    await stubShop(false);
    const res = await get(`/b/${CODE}`);
    expect(res.status).toBe(503);
    expect(await res.text()).toContain('cannot be loaded right now');
  });
  it('answers 503 when the shell is missing', async () => {
    await stubShop();
    expect((await get(`/b/${CODE}`, { ASSETS: assets(false) })).status).toBe(503);
  });
});

describe('page-view counter', () => {
  it('never counts a board address, which would store its code', () => {
    for (const path of [`/b/${CODE}`, `/B/${CODE}`, `/b/${CODE}/`]) {
      const req = new Request(`https://calib.tools${path}`, { headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0' } });
      expect(shouldCount(req, 200), path).toBe(false);
    }
  });
});
