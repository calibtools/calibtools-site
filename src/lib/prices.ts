/**
 * Canonical fallback prices — sourced from docs/pricing/2026-10-29-price-ladder.md (rev c).
 *
 * These are used ONLY when the Storefront API is unreachable (e.g. missing credentials
 * in CI or dev). The live site always reads prices from Shopify at build time.
 *
 * Currency: EUR, the working currency of the 2026-10-29 ladder. The store itself sells in USD; these
 * figures are shown only when a build cannot reach Shopify.
 */

export interface FallbackPrice {
  /** Ladder SKU, e.g. "CT-CHA-A-200X150". */
  sku: string;
  /** EUR amount as integer (all ladder prices are whole euros). */
  eur: number;
}

/** Price ladder — 2026-10-29 rev c; aluminum plate boards doubled 2026-12-22 (owner);
 * ChArUco 400 × 300 raised 2026-12-23 to sit above AprilGrid of the same size (owner). */
export const PRICE_LADDER: FallbackPrice[] = [
  // Checkerboard aluminum
  { sku: 'CT-CHT-A-200X150', eur: 242 },
  { sku: 'CT-CHT-A-300X200', eur: 254 },
  { sku: 'CT-CHT-A-400X300', eur: 296 },
  { sku: 'CT-CHT-A-600X400', eur: 414 },
  { sku: 'CT-CHT-A-800X600', eur: 616 },
  // ChArUco aluminum
  { sku: 'CT-CHA-A-200X150', eur: 272 },
  { sku: 'CT-CHA-A-300X200', eur: 282 },
  { sku: 'CT-CHA-A-400X300', eur: 468 },
  { sku: 'CT-CHA-A-600X400', eur: 476 },
  { sku: 'CT-CHA-A-800X600', eur: 642 },
  // AprilGrid aluminum
  { sku: 'CT-APR-A-200X150-T36', eur: 242 },
  { sku: 'CT-APR-A-300X200-T36', eur: 254 },
  { sku: 'CT-APR-A-400X300-T36', eur: 414 },
  { sku: 'CT-APR-A-600X400-T36', eur: 548 },
  { sku: 'CT-APR-A-800X600-T36', eur: 742 },
  // Circle grid aluminum (symmetric)
  { sku: 'CT-CIR-A-200X150-SYM', eur: 242 },
  { sku: 'CT-CIR-A-300X200-SYM', eur: 254 },
  { sku: 'CT-CIR-A-400X300-SYM', eur: 296 },
  { sku: 'CT-CIR-A-600X400-SYM', eur: 414 },
  { sku: 'CT-CIR-A-800X600-SYM', eur: 616 },
  // Asymmetric circle grid aluminum
  { sku: 'CT-CIR-A-200X150-ASY', eur: 242 },
  { sku: 'CT-CIR-A-300X200-ASY', eur: 254 },
  { sku: 'CT-CIR-A-400X300-ASY', eur: 284 },
  { sku: 'CT-CIR-A-600X400-ASY', eur: 414 },
  { sku: 'CT-CIR-A-800X600-ASY', eur: 616 },
  // HALCON aluminum
  { sku: 'CT-HAL-A-200X150-STD', eur: 296 },
  { sku: 'CT-HAL-A-300X200-STD', eur: 312 },
  { sku: 'CT-HAL-A-400X300-STD', eur: 334 },
  { sku: 'CT-HAL-A-600X400-STD', eur: 488 },
  { sku: 'CT-HAL-A-800X600-STD', eur: 666 },
  // ChArUco ceramic
  { sku: 'CT-CHA-C-110X85', eur: 797 },
  { sku: 'CT-CHA-C-150X100', eur: 1076 },
  { sku: 'CT-CHA-C-185X110', eur: 1306 },
  { sku: 'CT-CHA-C-230X140', eur: 1748 },
  // Fixture
  { sku: 'CT-ACC-M-FIX1416', eur: 336 },
  // Certificate
  { sku: 'CT-SVC-CERT-ILAC', eur: 276 },
];

/** Look up the minimum EUR price for a product handle. */
export function fallbackMinEur(handle: string): number {
  const prefixMap: Record<string, string> = {
    'checkerboard-aluminum': 'CT-CHT-A-',
    'charuco-aluminum': 'CT-CHA-A-',
    'charuco-ceramic': 'CT-CHA-C-',
    'aprilgrid-aluminum': 'CT-APR-A-',
    'circlegrid-aluminum': 'CT-CIR-A-',
    'halcon-aluminum': 'CT-HAL-A-',
    'mounting-fixture': 'CT-ACC-M-',
    'certificate-ilac': 'CT-SVC-',
  };
  const prefix = prefixMap[handle];
  if (!prefix) return 0;
  const matches = PRICE_LADDER.filter((p) => p.sku.startsWith(prefix));
  return matches.length > 0 ? Math.min(...matches.map((p) => p.eur)) : 0;
}
