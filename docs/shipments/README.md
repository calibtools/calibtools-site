# Shipment status (/t/<code>)

A customer gets one Calib.Tools tracking number per order: the 12-character code, written in three groups of
four (`TEST-SH1P-MT01`). It opens the status page in two ways: typed into the field at `https://calib.tools/t/`
(with or without the hyphens, in either case), or as the direct link `https://calib.tools/t/<code>`. The same
page at `/t/` also takes the number of our quotation (`QT-20261121-01`, the reference a customer's purchase
order carries; a revision such as "Rev J" may be typed with it and is ignored) or the order number, together
with the ZIP or postal code of the delivery address. These numbers run in sequence, so the number alone opens
nothing. The
forwarder's own reference is never given to the customer. The page shows each shipment of the
order: what it is, where it is now, the estimated delivery, and what has happened so far. We write the
record by hand. A shipment can also name its order at a forwarder (`feed`, below); the page then adds that
forwarder's latest steps each time it is opened, in our own words.

## How it works

Built like the board records (docs/boards/README.md):

- `functions/t/[[path]].ts` answers `/t/<code>`; `functions/_middleware.ts` passes `/T/<code>` to it. Codes are
  12 characters (digits and capitals without I, L, O, U) and are read in either case. `/t/` alone is the page
  with the field (a plain form, no script); `/t/?n=<number>` answers with a redirect to `/t/<code>`.
  `/track` and `/tracking` lead to `/t/` (public/_redirects).
- The form at `/t/` has one field for any of the three numbers and one for the postal code, and is sent as a
  POST, so no number and no postal code is in an address. A tracking number needs no postal code.
  The pair is the key to a second sealed metaobject of the same type (handle `o…`, payload `o1.…`) that holds
  the code of the status page and nothing else; a match answers with a redirect to `/t/<code>`. One pointer
  per number: one for the quotation number, one for the order number. "QT-20261121-01", "qt 20261121-01 Rev J"
  and "QT2026112101" are read as the same quotation; "CT-1005", "ct1005", "#CT-1005" and "1005" as the same
  order; a postal code is read without spaces and hyphens,
  and a US ZIP+4 as its first five digits. A wrong pair gets the "no record" page, which does not say which of
  the two was wrong.
- A record is a Shopify metaobject of type `shipment_doc` with one field, `payload`. Its handle and the key
  that opens the payload are both derived from the code (`src/lib/shipmentRecord.ts`). No code and no record
  is in this repository or in the build.
- The page is drawn by `src/lib/shipmentPage.ts` into the shell `src/pages/t/shell.astro`, which as built is
  the "no record for this shipment" page. No navigation, cart or analytics tag.
- `/t/` is not counted by the page-view counter, is not in the sitemap, is disallowed in robots.txt, and is
  sent with `noindex`, `no-store`, `no-transform` and `no-referrer`. Check after a change that the open page
  has no script.

## What a record holds

    {
      "v": 1,
      "order": "CT-0000",
      "updated": "2026-01-05",
      "shipments": [
        {
          "title": "2 calibration boards, 1 crate",
          "status": "In transit",
          "mode": "Air freight",
          "stage": 2,
          "eta_from": "2026-01-12",
          "eta_to": "2026-01-14",
          "destination": "Springfield, USA",
          "next_date": "2026-01-07",
          "next_text": "Arrival at the destination airport",
          "events": [
            { "date": "2026-01-03", "place": "Shenzhen", "text": "Collected from our facility" },
            { "date": "2026-01-05", "place": "Shenzhen", "text": "Departed on the flight" }
          ],
          "carrier": "UPS",
          "tracking": "1Z0000000000000000",
          "tracking_url": "https://www.ups.com/track?tracknum=1Z0000000000000000"
        }
      ]
    }

- `events` are listed oldest first (the page shows the newest first) and hold only what has happened: an
  event dated after `updated` is refused. What is expected goes into `status` and the estimate.
- `eta_from` and `eta_to` come together or not at all; so do `carrier` and `tracking`. `destination`,
  `place` and `tracking_url` are optional.
- Each shipment is drawn as a card of its own, numbered "Shipment 1 of 2" when the order has more than one, and
  an order with several shipments gets a table above the cards (shipment, contents, estimated delivery).
  `mode` ("Air freight", "Sea freight", "Courier") is the tag on the card and picks its icon (plane, ship,
  parcel); set it whenever an order leaves in more than one shipment.
- `packages` lists what the shipment is packed in: `{ "count": 2, "kind": "crate", "contents": "16 boards each",
  "size_cm": [97.2, 90.2, 86.9], "weight_kg": 110, "approx": true }`. `size_cm` is the outer length, width
  and height of one package, `weight_kg` its gross weight; the page adds inches and pounds. Set `approx` while
  the numbers are estimates (the page then says "about") and take it out once the packed crates were measured.
- `weight_kg` on a shipment is the weight of the whole shipment as the forwarder booked it in ("Total weight").
  Use it when there is no weight by the piece, and leave `weight_kg` out of the packages then.
- `packing` is the packing list: lines of `{ "package": "Crate 1", "item": "Calibration board, 800 × 600 × 15 mm",
  "qty": 16 }`, the lines of one package after each other. Only what is in the package; no values or prices.
- `stage` is how many of the five steps are done: 1 picked up, 2 departed, 3 arrived in the destination
  country, 4 through customs, 5 delivered. It draws the row of progress marks; raise it with each update.
- `next_date` is the day we expect to update the page next, shown as "Next update: Around …", with
  `next_text` under it saying what is expected then. It is not before `updated`. Set it at every update, and
  leave it out once a shipment is delivered.
- `feed` names our order at a forwarder: `{ "via": "nk", "ref": "CT-0000-BOARDS" }`. It is sealed with the
  record and never shown. See "Steps from a forwarder" below.
- Any other field is refused. A record never holds the forwarder's name, a recipient, a street address, a
  phone number or an amount.

## Steps from a forwarder

For a shipment with a `feed`, the page asks the forwarder for that order when it is opened
(`src/lib/forwarderFeed.ts`) and adds what it reports after the events written by hand:

- The customer's tracking number, the address of the page and the lookup by quotation or order number do not
  change when a shipment moves to another forwarder; only the `feed` of the record does.
- Nothing the forwarder writes is shown. Each of its lines is matched to a step we know ("Arrived at the export
  warehouse", "Flight departed", "Cleared customs", "Delivered" …) and worded here; a line that matches nothing
  is left out. When a forwarder writes a step in words the list does not know yet, add the words to `PATTERNS`
  with a test.
- `status` and `stage` follow the forwarder once it is at or past the stage of the record, and the "next
  update" line goes when the shipment is past it. A shipment is never moved back. The estimated delivery, the
  packages and the packing list are always the ones of the record.
- If the forwarder does not answer within 2.5 seconds, answers with an error, or the order was cancelled there,
  the page shows the record as written. So keep writing the record by hand at the main steps; the feed fills
  in between.
- Forwarder `nk`: the account goes into the Pages project as `NIUKU_ACCOUNT` and `NIUKU_PASSWORD` (Settings,
  Variables and Secrets, both as secrets, production and preview), then a new deployment. Without them no
  forwarder is asked. `ref` is the customer order number of the booking at the forwarder (its "客户单号").

## One-time setup in Shopify

Metaobject definition `shipment_doc`: one field `payload` (multi-line text), Storefront access "read".

## Adding a status page, or updating one

Everything with a real code in it stays outside the repository: the code, the record file, the output.

1. A fresh copy of the repository is enough; no environment variable, key file or login is needed.

        git clone --depth 1 https://github.com/calibtools/calibtools-site && cd calibtools-site
        pnpm install --frozen-lockfile

2. For a new order, make a code once and keep it with the order:

        npx tsx scripts/shipment-records.ts new-code

3. Write or edit the record file (format above), then seal it:

        npx tsx scripts/shipment-records.ts seal TESTSH1PMT01 ../shipment.json ../shipment-out

   The first argument is the code, or a file that holds nothing but the code. The script checks the record,
   stops at the first problem, and prints the order, each shipment's latest event, and the length and hash of
   the ciphertext. `customer.txt` in the output folder holds the tracking number and the two addresses as they
   go into the email to the customer.

   Add the postal code of the delivery address as a fourth argument the first time (and again only if the
   order number, the postal code or the code changes):

        npx tsx scripts/shipment-records.ts seal TESTSH1PMT01 ../shipment.json ../shipment-out 00000

   That also writes `variables-order.json`, the pointer for the lookup by order number. With the quotation
   number as a fifth argument (`… 00000 QT-20260101-01`) it writes `variables-quotation.json` as well. The
   postal code is the one on the order's delivery address; it is not stored in the record and not shown on
   the page.

4. Send `upsert.graphql` with `variables.json` to the Admin API (any client with `write_metaobjects`). The
   same code always gives the same handle, so sending again replaces the stored record. When there is a
   `variables-order.json` or a `variables-quotation.json`, send the same mutation once more with each.

5. Open `https://calib.tools/t/<code>` and read the page against the record file. After sending a pointer,
   try the quotation number and the order number, each with the postal code, at `https://calib.tools/t/` once.

## Testing without real codes

    npx tsx scripts/shipment-records.ts demo TESTSH1PMT01 <out-folder>

writes one made-up record for a made-up code, and the pointers for order CT-0000 and quotation QT-20260101-01 with postal code 00000.
