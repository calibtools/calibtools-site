# Board records (/b/<code>)

The back label of a custom board carries a QR code that spells `HTTPS://CALIB.TOOLS/B/<CODE>`.
The page shows which board it is, its pattern and, when the board was measured, its own values.

## How it works

- `functions/b/[[path]].ts` answers `/b/<code>`; `functions/_middleware.ts` passes `/B/<code>` to it. Codes are
  12 characters (digits and capitals without I, L, O, U) and are read in either case.
- A record is a Shopify metaobject of type `board_doc` with one field, `payload`. Its handle and the key that
  opens the payload are both derived from the code (`src/lib/boardRecord.ts`), so the shop holds ciphertext
  under handles that say nothing. No code and no record is in this repository or in the build.
- The page is drawn by `src/lib/boardPage.ts` into the shell `src/pages/b/shell.astro`, which as built is the
  "no record for this board" page. No navigation, cart or analytics tag: a tag would send the address away.
- `/b/` is not counted by the page-view counter, is not in the sitemap, is disallowed in robots.txt, and is
  sent with `noindex`, `no-store`, `no-transform` and `no-referrer`. `no-transform` is what keeps Cloudflare
  from adding its Web Analytics beacon to the page; check after a change that the open page has no script.

## CPU time

Opening a record derives its handle and key from the code (PBKDF2). That has to fit into the CPU time of a Pages
Function: `KDF_ITERATIONS` in `src/lib/boardRecord.ts` is 2,000 (about 1 ms). The first version used 100,000
(about 35 ms); a few dozen requests in a minute then made Cloudflare answer every record page with "Worker
exceeded resource limits". Changing the iterations or the salt changes every handle and key, so all records have
to be sealed again and sent before such a change is merged. Do not test the live pages with bursts of requests.

## One-time setup in Shopify

Metaobject definition `board_doc`: one field `payload` (multi-line text), Storefront access "read".

## Adding or replacing records

The rows file and the output folder hold or derive from real codes. Keep both outside the repository.

    npx tsx scripts/board-records.ts seal <rows.json> <batch.json> <out-folder>

- Rows (`.json`, or a plain `.csv` with a header line): one entry per board with `token`, `sn`, `set`, `board`,
  `id_from`, `id_to` and, when measured, `pitch_x_mm`, `pitch_y_mm`, `corner_rms_mm`. Other fields are ignored.
- `batch.json`: what the boards share. Three shapes are in use:
  - a numbered run in sets: `{ "sets": 2, "boards": 16, "pattern": { "name": "ChArUco 12 × 9", "dict":
    "DICT_5X5_1000", "square_mm": 60, "marker_mm": 45, "board_long_mm": 800, "board_short_mm": 600,
    "top_left": "black" }, "usage": "…" }` gives "Board 03 / 16", "Set 1 / 2";
  - boards named by a letter: `{ "sets": 2, "title": "Board {board}", "pattern": { … } }` gives "Board A";
  - a target that is not a marker pattern on a board: `{ "title": "Glass checkerboard", "details":
    [["Squares", "14 × 11"], ["Square", "3.000 mm"]] }`, without `pattern`.
  `"portrait": true` in `pattern` writes the board size short side first, as on the label of a board that
  stands on a short side. On such a board
  `pitch_x_mm` is the pitch along the short side (across the board) and `pitch_y_mm` the pitch along the long side. `details` may also follow a `pattern`; its lines are added to the pattern list.
- The script checks every record and stops at the first problem; nothing is filled in from a sample.
- Send each `upsert-N.graphql` to the Admin API (any client with `write_metaobjects`). The same board always
  gets the same handle, so sending again after a re-measurement replaces the stored record.

Check afterwards: open three codes (once as `/b/…`, once as `/B/…`) and one code that does not exist.

## Testing without real codes

    npx tsx scripts/board-records.ts demo TESTB0ARD001 <out-folder>

writes one made-up record for a made-up code.
