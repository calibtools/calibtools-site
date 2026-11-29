# Line-item pictures for order emails

A line in a Shopify order email shows the product's own picture. A custom line has none, and the
notification templates then left an empty frame. These four drawings fill that place (owner decision
2026-11-30: a line never shows an empty frame).

| File | Used for |
|---|---|
| `line-item-target.png` | Targets: checkerboard, ChArUco, AprilGrid, dots, radar targets |
| `line-item-stand.png` | Stands, arms, mounts, frames |
| `line-item-crate.png` | Crates, cases, packing |
| `line-item-part.png` | Everything else: services, parts, fees |

They are served from `https://calib.tools/brand/email/` (PNG, 240 px, shown at 60 to 120 px; mail clients
do not draw SVG). The sources are the `li-*.svg` files here: a white sheet with a hairline border and
bracket corners, a 40 × 40 glyph in ink #141414 and red #E60012 as in DESIGN.md's tool glyphs.
`li-target.svg` reuses `public/icons/tools/generator.svg`. To redraw one:

    rsvg-convert -w 240 li-stand.svg -o ../../../public/brand/email/line-item-stand.png

## How a template picks one
1. The line has a picture: use it.
2. The line has a property `_kind` (`target`, `stand`, `crate`, `part`): use that drawing. Properties
   whose name starts with `_` are not listed to the customer.
3. Otherwise match the title: stand, arm, mount, bracket → stand; crate, case, packing → crate;
   target, board, charuco, checkerboard, aprilgrid, apriltag, dot → target. Stand is tested first, so
   "Target stand" is a stand.
4. Otherwise `part`.

The Liquid for this lives in the Shopify notification templates (Settings → Notifications), not in this repository.
