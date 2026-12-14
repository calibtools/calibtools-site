/**
 * Cloudflare Pages Function: GET /t/<code> (and /T/<code>, in case the address is typed in capitals).
 *
 * Shows the shipment status of one order. The code is the Calib.Tools tracking number of the order; /t/ on its
 * own is the page where it is typed in, and /t/?n=<number> leads to /t/<code>. Built like /b/<code> (functions/b/[[path]].ts): the code is looked
 * up on request (src/lib/shipmentRecord.ts); no code and no record is part of the build. A code without a
 * record gets this feature's own "no record" page with status 404. Nothing is cached, nothing is indexed, no
 * address of a record leaves in a referrer, and the page goes out without any script.
 */
import { lookupShipment, shipmentCode, type ShipmentEnv } from '../../src/lib/shipmentRecord';
import { SHIPMENT_TITLE_SLOT, shipmentLookupHtml, shipmentRecordHtml, shipmentTitle, shipmentUnavailableHtml } from '../../src/lib/shipmentPage';
import { fillBoardShell, servedShell } from '../../src/lib/boardPage';

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  // no-transform: Cloudflare then leaves the page as it is and does not add its Web Analytics beacon, which
  // would report the address of the page, code included
  'Cache-Control': 'private, no-store, no-transform',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
};

export const onRequestGet: PagesFunction<ShipmentEnv> = async (ctx) => {
  const url = new URL(ctx.request.url);
  /** `html` null: the shell as it is, which is the "no record" page. */
  const page = async (status: number, title: string, html: string | null): Promise<Response> => {
    const shell = ctx.env.ASSETS ? await ctx.env.ASSETS.fetch(`${url.origin}/t/shell/`) : null;
    if (!shell || !shell.ok) return new Response('Temporarily unavailable', { status: 503, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } });
    const text = servedShell(await shell.text());
    return new Response(html === null ? text : fillBoardShell(text, title, html, SHIPMENT_TITLE_SLOT), { status, headers: HEADERS });
  };
  const unknown = () => page(404, '', null);

  // One path segment after /t/, with or without a closing slash; anything else is not a shipment address.
  const segments = url.pathname.split('/').filter(Boolean).slice(1);

  // /t/ on its own: the field for a tracking number. With ?n=<number> (the field, sent) it leads to the
  // page of that number; a number that cannot be one is answered like a number without a record.
  if (segments.length === 0) {
    const typed = url.searchParams.get('n');
    if (typed === null) return page(200, 'Track a shipment', shipmentLookupHtml());
    const asked = shipmentCode(typed);
    if (!asked) return unknown();
    return new Response(null, { status: 303, headers: { ...HEADERS, Location: `/t/${asked}` } });
  }
  const code = segments.length === 1 ? shipmentCode(segments[0]) : null;
  if (!code) return unknown();

  const found = await lookupShipment(ctx.env, url.origin, code);
  if (found.status === 'unavailable') return page(503, 'Shipment status', shipmentUnavailableHtml());
  if (found.status === 'not-found') return unknown();
  return page(200, shipmentTitle(found.record), shipmentRecordHtml(found.record));
};
