/**
 * Terms that apply to orders, kept apart from claims.ts because that file feeds the datasheet PDFs
 * and a change there marks every PDF as stale.
 */
/**
 * Custom orders are final once paid (owner decision 2026-11-21). One sentence for the returns page,
 * the terms, the quotation PDF, the offer email (src/lib/offerEmail.ts) and the order page; the Shopify
 * draft-order invoice template, kept as a fallback, carries the same words typed in
 * (docs/offers/draft-order-invoice-offer.liquid).
 */
export const CUSTOM_ORDER_FINAL =
  'Custom targets are made to your specification, so an order can\u2019t be canceled, returned or exchanged once it is paid. A target that doesn\u2019t meet the agreed specification is repaired or replaced.';

/**
 * Damage caused by the customer is not a defect: repair is offered for a fee (owner decision 2026-11-21).
 * Goes with CUSTOM_ORDER_FINAL on the returns page, in the terms, on the quotation and on the order page.
 */
export const PAID_REPAIR =
  'Damage that happens in use or handling isn\u2019t covered. We can repair the target for a fee, and you pay the repair and shipping both ways.';

/**
 * Every detail of a custom order is in the quotation and confirmed with the customer before it is sent,
 * so paying the order accepts it (owner decision 2026-11-21). On the quotation, in the offer email and in the terms.
 */
export const PAYMENT_ACCEPTS_QUOTATION =
  'Paying the order confirms that you have checked this quotation and accept the specification in it.';

/**
 * Custom orders are paid by card or by bank transfer, as the customer chooses at checkout (owner decision
 * 2026-11-30, replacing "bank transfer only" of the same day: a first-time customer wants the protection of
 * a card, an institution can only pay an invoice by transfer). The value of the "Payment" row in a
 * quotation's delivery and payment terms starts with this sentence; terms that belong to one offer (a
 * deposit, a due date) follow it. Bank details are never written here or anywhere in the repository: the
 * customer reads them on the order confirmation.
 */
export const PAYMENT_CARD_OR_TRANSFER =
  'Card or bank transfer, as you choose at checkout. Bank transfer is ACH from the United States and wire transfer from other countries; the bank details are on the order confirmation, and bank charges are paid by the payer. Production starts when the payment is received.';

/** What is wrong with the "Payment" row of a quotation's terms, or null. Used by scripts/offer.ts for new offers only. */
export function paymentRowProblem(pairs: readonly (readonly [string, string])[]): string | null {
  const rows = pairs.filter(([label]) => label.trim().toLowerCase() === 'payment');
  if (rows.length !== 1) return 'terms.deliveryPayment needs exactly one "Payment" row';
  const value = rows[0][1];
  if (!value.startsWith(PAYMENT_CARD_OR_TRANSFER)) return 'the "Payment" row has to start with PAYMENT_CARD_OR_TRANSFER from src/lib/orderTerms.ts';
  if (/\d{6,}/.test(value)) return 'the "Payment" row must not carry an account or routing number';
  return null;
}

/**
 * The one person named on a quotation, and the title customers see (owner decision 2026-11-23:
 * "Technical Sales & Support"; the role covers pre-sales, quoting and after-sales).
 */
export const QUOTATION_SIGNATORY = { name: 'Kevin Lee', title: 'Technical Sales & Support' } as const;

/** What is wrong with a quotation's signatory, or null. Used by scripts/offer.ts for new offers only. */
export function signatoryProblem(signatory: { name?: string; title?: string } | undefined): string | null {
  if (!signatory) return null;
  if (signatory.name !== QUOTATION_SIGNATORY.name || signatory.title !== QUOTATION_SIGNATORY.title)
    return `signatory has to be "${QUOTATION_SIGNATORY.name}", ${QUOTATION_SIGNATORY.title} (QUOTATION_SIGNATORY in src/lib/orderTerms.ts)`;
  return null;
}
