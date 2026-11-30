import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAYMENT_CARD_OR_TRANSFER, paymentRowProblem } from './orderTerms';

const row = (v: string): [string, string][] => [['Incoterms', 'DAP'], ['Payment', v]];

describe('payment row of a quotation', () => {
  it('accepts the standing sentence, alone or followed by terms of the offer', () => {
    expect(paymentRowProblem(row(PAYMENT_CARD_OR_TRANSFER))).toBeNull();
    expect(paymentRowProblem(row(`${PAYMENT_CARD_OR_TRANSFER} 50% with the order, 50% before shipment.`))).toBeNull();
  });

  it('rejects other wording, a missing row and a doubled row', () => {
    expect(paymentRowProblem(row('Bank transfer only'))).toMatch(/PAYMENT_CARD_OR_TRANSFER/);
    expect(paymentRowProblem([['Incoterms', 'DAP']])).toMatch(/exactly one/);
    expect(paymentRowProblem([...row(PAYMENT_CARD_OR_TRANSFER), ['payment', PAYMENT_CARD_OR_TRANSFER]])).toMatch(/exactly one/);
  });

  it('rejects anything that looks like an account or routing number', () => {
    expect(paymentRowProblem(row(`${PAYMENT_CARD_OR_TRANSFER} Account 123456789.`))).toMatch(/account or routing/);
  });

  it('the standing sentence offers card and both transfer kinds and carries no number', () => {
    expect(PAYMENT_CARD_OR_TRANSFER).toMatch(/ACH/);
    expect(PAYMENT_CARD_OR_TRANSFER).toMatch(/wire transfer/);
    expect(PAYMENT_CARD_OR_TRANSFER).not.toMatch(/\d/);
    expect(PAYMENT_CARD_OR_TRANSFER).toMatch(/^Card or bank transfer/);
  });

  it('the sample offer follows it', () => {
    const sample = JSON.parse(readFileSync(new URL('../../docs/offers/sample-offer.json', import.meta.url), 'utf8'));
    expect(paymentRowProblem(sample.terms.deliveryPayment)).toBeNull();
  });
});
