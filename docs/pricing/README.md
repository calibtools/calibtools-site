# Pricing — rules, anchors, and regeneration

## Current state (2026-12-23)

Read this first; the sections below are the history of how the ladder was built.

- Catalog boards are 6 mm 6061-T651 aluminum plate. With the material change every aluminum plate board
  price was doubled in Shopify (owner decision 2026-12-22), so the calib.io anchor ("15–20 % above") and
  the composite figures below no longer describe the live prices.
- ChArUco 400 × 300 was raised from $348 to $518 on 2026-12-23 (owner): it sat below the AprilGrid board
  of the same size. Live ChArUco ladder: $302 / $314 / $518 / from $1,158 / from $2,018.
- The step from the small sizes to 600 × 400 and 800 × 600 is under review (owner, 2026-12-23). Do not
  derive a new price from the rules below without asking.
- The store is the source of prices. `src/lib/prices.ts` is the build fallback only.

## Large formats (owner decision 2026-11-21)

The rule below applies to 400 × 300 and smaller, ceramic and accessories. **600 × 400 and 800 × 600**
composite boards no longer follow calib.io: they are priced at the factory's retail price × 3
(6.8 CNY/USD, precise endings) and shown on the site as "From <price>" with a quote button, not in
the cart (`src/lib/largeFormat.ts`). Set in Shopify 2026-11-21:

| Size | Checkerboard, circle grid, AprilGrid, HALCON | ChArUco |
|---|---|---|
| 600 × 400 | $439 | $579 |
| 800 × 600 | $929 | $1,009 |

The monotonicity check below no longer holds across the 400 × 300 → 600 × 400 step, on purpose.
Recalculate when the factory's supply prices are agreed.

## Price rule

1. **Composite targets** (CHT-P, CHA-P): `target_EUR = calib.io_anchor × 1.175`,
   precise-rounded to avoid last digits 0/5/9, bounded `[anchor × 1.15, anchor × 1.20]`.
2. **Ceramic targets** (CHA-C):
   - 110×85 and 150×100 use the same ×1.175 rule from calib.io ceramic anchors
     (110×85 anchored to calib.io 100×75 — one size smaller).
   - 185×110 and 230×140 are extrapolated via a power-law fit:
     `€/cm² = 45.26 × area_cm²^(−0.3676)`, fitted through the two anchored points.
3. **USD conversion**: `EUR × ECB_rate`, precise-rounded (same digit rule).
4. **Precise-round**: round to nearest integer; if last digit ∈ {0, 5, 9}, nudge
   ±1–3 to the nearest digit in {1, 2, 3, 4, 6, 7, 8} within bounds.
5. **Monotonicity**: within each sized family, price-per-cm² must strictly decrease
   with area. The script flags (does not silently fix) any violation.

## Anchors

| Family | Anchor source | Date captured |
|--------|--------------|---------------|
| CHT-P (composite checkerboard) | calib.io `checkerboard.json` Alu/LDPE variants | 2026-10-29 |
| CHA-P (composite ChArUco) | calib.io `charuco-targets.json` Alu/LDPE variants | 2026-10-29 |
| CHA-C 110×85 | calib.io `charuco-targets.json` ceramic 100×75 (€680) | 2026-10-29 |
| CHA-C 150×100 | calib.io `charuco-targets.json` ceramic 150×100 (€915) | 2026-10-29 |
| CHA-C 185×110, 230×140 | Power-law extrapolation (no calib.io equivalent) | 2026-10-29 |
| ECB EUR/USD | 1.1133 (ECB daily XML feed) | 2026-10-28 |

Raw JSON snapshots are in `calib-io/2026-10-29/`.

## Owner overrides

These prices were set by owner decision, not derived from the rule:

| SKU | Decision | Rationale |
|-----|----------|-----------|
| CT-CHA-C-110085 (ceramic 110×85) | €797 / $887 | Avoid repeated-digit look of rule-derived €798/$888 |
| CT-ACC-A-FIX-14 (fixture) | €163 / $181 | Owner band €140–180; different construction from calib.io MNTFIX01 (€240) |
| CT-SVC-X-CERT-ILAC (certificate) | $307 / €276 | Anchored to Calibvision CNAS cert ≈$260/PN; owner markup to $307 |

## Store currency

The Shopify store currency is **USD**. The import CSV uses USD prices.
When/if the store switches to EUR via Shopify Markets, regenerate the CSV
with EUR prices and update this section.

## SKU mapping

Shopify variant SKUs differ from datasheet SKUs:

| Datasheet SKU | Shopify SKU pattern | Variants per size |
|---------------|--------------------|--------------------|
| CT-CHT-P-{size} | CHT-{size}-F, CHT-{size}-C | 2 (Fine/Coarse) |
| CT-CHA-P-{size} | CHA-{size}-6X6, -5X5, -4X4, -AT36 | 4 (dictionary) |
| CT-CHA-C-{size} | CHA-C-{size}-6X6, -5X5 | 2 (dictionary) |
| CT-ACC-A-FIX-14 | ACC-FIX-14 | 1 |
| CT-SVC-X-CERT-ILAC | SVC-CERT-ILAC | 1 |

CT-CHA-C-150100 (150×100 ceramic) was added to Shopify on 2026-10-29
via `add-ceramic-150100.csv`.

## Shopify product-import rule (learned 2026-10-29)

When importing a CSV for an **existing** handle with "Overwrite matching handles":
- The **first row** for that handle **must** carry the Title (and Body, Vendor, etc.).
- The CSV **must** include **all existing variants** for that handle.

Shopify replaces the entire variant set on overwrite. A CSV with only new or changed
variants will **delete** every variant not listed. A CSV without a Title row for the
handle is rejected outright.

`scripts/pricing.mjs` enforces this: any CSV it writes for an existing handle must
source full rows from the latest products export and fail if the handle has no Title row.

## Regeneration

```bash
# 1. Regenerate ladder + CSV from scripts/pricing.mjs
node scripts/pricing.mjs

# 2. Owner imports shopify-price-import-2026-10-29.csv into Shopify Admin
#    (Settings → Import, or Matrixify bulk editor)
```

## After import — what needs rebuilding

| Artefact | Carries a price literal? | Action needed |
|----------|-------------------------|---------------|
| Product pages (`/targets/[handle]`) | No — reads `priceFrom` from Shopify Storefront API at build time | Rebuild site (deploy hook is enough) |
| Collection pages | No — same Storefront API query | Rebuild site |
| JSON-LD (`Product` schema) | No — uses `priceMinAmount` from API | Rebuild site |
| OG images | No — no price in OG images | None |
| `src/lib/shopify.ts` FALLBACK_PRODUCTS | **Yes** — `priceFrom` / `priceMinAmount` for 5 products (lines ~504–539) | Update manually to match new "from" prices; these are only used when API credentials are missing |
| Datasheets (`docs/datasheets/*.md`) | No — no price literals | None |
| `src/lib/claims.ts` | No — no price literals | None |
| `src/islands/VariantPicker.tsx` | Has "free EU shipping over €150" threshold (not a product price) | Review if fixture/cert prices change the threshold decision |
| Customer docs sample data (`docs/design/customer-docs/_source/system/sample.json`) | Yes — sample invoice unit prices | Update if sample should reflect real prices |

**TL;DR**: after Shopify import, trigger a site rebuild (Netlify/Vercel deploy hook
or `pnpm build`). Optionally update the 5 fallback prices in `shopify.ts` for
dev-without-credentials parity.
