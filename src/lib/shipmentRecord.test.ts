import { describe, it, expect } from 'vitest';
import { boardLocator } from './boardRecord';
import { isDay, newShipmentCode, openOrderPointer, openShipmentRecord, orderLocator, orderNumber, postalCode, quotationNumber, referenceNumber, sealOrderPointer, sealShipmentRecord, shipmentCode, shipmentLocator, shipmentRecordProblem, trackingNumber, type ShipmentRecord } from './shipmentRecord';

// Made-up codes and values. Real codes are never written into this repository.
const CODE = 'TESTSH1PMT01';
const OTHER = 'TESTSH1PMT02';
export const sample = (): ShipmentRecord => ({
  v: 1,
  order: 'CT-0000',
  updated: '2026-01-05',
  shipments: [
    {
      title: '2 calibration boards, 1 crate',
      status: 'In transit',
      mode: 'Air freight',
      stage: 2,
      eta_from: '2026-01-12',
      eta_to: '2026-01-14',
      destination: 'Springfield, USA',
      packages: [{ count: 2, kind: 'crate', contents: '1 board each', size_cm: [97.2, 90.2, 86.9], weight_kg: 110, approx: true }],
      next_date: '2026-01-07',
      next_text: 'Arrival at the destination airport',
      events: [
        { date: '2026-01-03', place: 'Shenzhen', text: 'Collected from our facility' },
        { date: '2026-01-03', place: 'Shenzhen', text: "Arrived at the forwarder's facility" },
        { date: '2026-01-05', place: 'Shenzhen', text: 'Departed on the flight' },
      ],
    },
    { title: '4 board stands', status: 'At the forwarder (sea freight)', events: [{ date: '2026-01-02', text: 'Handed to the forwarder' }] },
  ],
});

describe('shipment code', () => {
  it('is read like a board code', () => {
    expect(shipmentCode('testsh1pmt01')).toBe(CODE);
    for (const bad of ['', 'TESTSH1PMT0', 'TESTSHIPMT01', 'shell', '../../../etc']) expect(shipmentCode(bad), bad).toBeNull();
  });
  it('is written for a customer in three groups of four, and read back with hyphens or spaces', () => {
    expect(trackingNumber(CODE)).toBe('TEST-SH1P-MT01');
    for (const typed of ['TEST-SH1P-MT01', 'test-sh1p-mt01', ' TEST SH1P MT01 ', 'TESTSH1P-MT01']) expect(shipmentCode(typed), typed).toBe(CODE);
    for (const bad of ['TEST-SH1P-MT0', 'TEST-SH1P-MT011', 'TEST_SH1P_MT01', 'TEST/SH1P/MT01']) expect(shipmentCode(bad), bad).toBeNull();
  });
  it('a new code is valid and not the one before', () => {
    const codes = new Set(Array.from({ length: 50 }, () => newShipmentCode()));
    expect(codes.size).toBe(50);
    for (const code of codes) expect(shipmentCode(code)).toBe(code);
  });
});

describe('order number and postal code as typed', () => {
  it('reads an order number in the ways a customer writes it', () => {
    for (const typed of ['CT-1005', 'ct-1005', 'CT1005', ' ct 1005 ', '#CT-1005', '1005', '#1005']) expect(orderNumber(typed), typed).toBe('CT-1005');
    expect(orderNumber('AB-123')).toBe('AB-123');
    for (const bad of ['', 'CT-', 'CT-12', 'C-1005', 'CT-1005-A', 'CT-123456789', 'order 1005', '../1005']) expect(orderNumber(bad), bad).toBeNull();
  });
  it('reads a quotation number as written on a purchase order, with or without its revision', () => {
    for (const typed of ['QT-20261121-01', 'qt-20261121-01', 'QT2026112101', ' QT 20261121 01 ', 'QT-20261121-01 Rev J', 'QT-20261121-01 rev. j', 'QT-20261121-01, Rev J', 'QT-20261121-01-RevJ', 'QT-20261121-01 Revision J', '#QT-20261121-01 REV B']) {
      expect(quotationNumber(typed), typed).toBe('QT-20261121-01');
    }
    for (const bad of ['', 'QT-2026112-01', 'QT-20261121-1', 'QT-20261121-011', 'QT-19991121-01', 'Q-20261118-AXCG', 'PO-20261125-01', 'Rev J', 'CT-1005']) expect(quotationNumber(bad), bad).toBeNull();
  });
  it('takes either number as the reference of an order', () => {
    expect(referenceNumber('qt-20261121-01 rev j')).toBe('QT-20261121-01');
    expect(referenceNumber('ct1005')).toBe('CT-1005');
    expect(referenceNumber('nonsense')).toBeNull();
  });
  it('reads a postal code without spaces and hyphens, and a ZIP+4 as its first five digits', () => {
    expect(postalCode('02139')).toBe('02139');
    expect(postalCode(' 02139 ')).toBe('02139');
    expect(postalCode('02139-4307')).toBe('02139');
    expect(postalCode('021394307')).toBe('02139');
    expect(postalCode('sw1a 1aa')).toBe('SW1A1AA');
    expect(postalCode('8000')).toBe('8000');
    for (const bad of ['', '12', '12345678901', '02139!', '<b>']) expect(postalCode(bad), bad).toBeNull();
  });
});

describe('pointer from order number and postal code', () => {
  it('opens with the same pair and gives the code', async () => {
    const { handle, payload } = await sealOrderPointer('CT-0000', '00000', CODE);
    const { handle: again, key } = await orderLocator('CT-0000', '00000');
    expect(again).toBe(handle);
    expect(handle).toMatch(/^o[0-9a-f]{32}$/);
    expect(payload).toMatch(/^o1\./);
    expect(await openOrderPointer(payload, key)).toBe(CODE);
  });
  it('shows neither the order number, the postal code nor the code', async () => {
    const { handle, payload } = await sealOrderPointer('CT-0000', '00000', CODE);
    for (const text of [handle, payload]) {
      expect(text.toUpperCase()).not.toContain(CODE);
      expect(text).not.toContain('CT-0000');
      expect(text).not.toContain('00000');
    }
  });
  it('does not open with another order number, another postal code, or the key of the status page', async () => {
    const { handle, payload } = await sealOrderPointer('CT-0000', '00000', CODE);
    expect(await openOrderPointer(payload, (await orderLocator('CT-0001', '00000')).key)).toBeNull();
    expect(await openOrderPointer(payload, (await orderLocator('CT-0000', '00001')).key)).toBeNull();
    expect(await openOrderPointer(payload, (await shipmentLocator(CODE)).key)).toBeNull();
    expect((await orderLocator('CT-0001', '00000')).handle).not.toBe(handle);
    expect((await orderLocator('CT-0000', '00001')).handle).not.toBe(handle);
  });
  it('is not a status record, and a status record is not a pointer', async () => {
    const pointer = await sealOrderPointer('CT-0000', '00000', CODE);
    expect(await openShipmentRecord(pointer.payload, (await orderLocator('CT-0000', '00000')).key)).toBeNull();
    const record = await sealShipmentRecord(CODE, sample());
    expect(await openOrderPointer(record.payload, (await shipmentLocator(CODE)).key)).toBeNull();
  });
  it('works the same for a quotation number, under a handle of its own', async () => {
    const byOrder = await sealOrderPointer('CT-0000', '00000', CODE);
    const byQuotation = await sealOrderPointer('QT-20260101-01', '00000', CODE);
    expect(byQuotation.handle).not.toBe(byOrder.handle);
    expect(await openOrderPointer(byQuotation.payload, (await orderLocator('QT-20260101-01', '00000')).key)).toBe(CODE);
    expect(await openOrderPointer(byQuotation.payload, (await orderLocator('CT-0000', '00000')).key)).toBeNull();
  });
  it('is only sealed from checked values', async () => {
    await expect(sealOrderPointer('ct-0000', '00000', CODE)).rejects.toThrow();
    await expect(sealOrderPointer('QT-20260101-01 Rev A', '00000', CODE)).rejects.toThrow();
    await expect(sealOrderPointer('CT-0000', '00000-1234', CODE)).rejects.toThrow();
    await expect(sealOrderPointer('CT-0000', '00000', 'TEST-SH1P-MT01')).rejects.toThrow();
  });
});

describe('day', () => {
  it('takes days that exist and nothing else', () => {
    for (const ok of ['2026-12-14', '2028-02-29']) expect(isDay(ok), ok).toBe(true);
    for (const bad of ['2026-02-30', '2026-13-01', '26-12-14', '2026-12-14T00:00', '12/14/2026', '', 20261214, null]) expect(isDay(bad), String(bad)).toBe(false);
  });
});

describe('record check', () => {
  it('passes the sample', () => expect(shipmentRecordProblem(sample())).toBeNull());
  const broken: [string, (r: any) => void][] = [
    ['another version', (r) => (r.v = 2)],
    ['order with small letters', (r) => (r.order = 'ct-0000')],
    ['a day that does not exist', (r) => (r.updated = '2026-02-30')],
    ['no shipment', (r) => (r.shipments = [])],
    ['no title', (r) => delete r.shipments[0].title],
    ['markup in a text', (r) => (r.shipments[0].status = '<b>In transit</b>')],
    ['half an estimate', (r) => delete r.shipments[0].eta_to],
    ['an estimate that ends before it starts', (r) => (r.shipments[0].eta_to = '2026-01-10')],
    ['no events', (r) => (r.shipments[0].events = [])],
    ['a mode longer than a tag', (r) => (r.shipments[0].mode = 'Air freight, then by truck from the airport')],
    ['a stage that is not one of the five steps', (r) => (r.shipments[0].stage = 6)],
    ['a stage between two steps', (r) => (r.shipments[0].stage = 1.5)],
    ['a package weight given as text', (r) => (r.shipments[0].packages[0].weight_kg = '110')],
    ['a shipment weight of zero', (r) => (r.shipments[0].weight_kg = 0)],
    ['a packing line without a quantity', (r) => (r.shipments[0].packing = [{ package: 'Crate 1', item: 'Board' }])],
    ['an empty packing list', (r) => (r.shipments[0].packing = [])],
    ['a field a packing line does not have', (r) => (r.shipments[0].packing = [{ package: 'Crate 1', item: 'Board', qty: 1, value: 9 }])],
    ['a package size with two numbers', (r) => (r.shipments[0].packages[0].size_cm = [97, 90])],
    ['a package size given as text', (r) => (r.shipments[0].packages[0].size_cm = ['97', '90', '87'])],
    ['half a package', (r) => (r.shipments[0].packages[0].count = 0.5)],
    ['a package kind in the plural form with capitals', (r) => (r.shipments[0].packages[0].kind = 'Crates!')],
    ['a field a package does not have', (r) => (r.shipments[0].packages[0].consignee = 'x')],
    ['a next update before the day the record was written', (r) => (r.shipments[0].next_date = '2026-01-04')],
    ['a next update on a day that does not exist', (r) => (r.shipments[0].next_date = '2026-02-30')],
    ['what is expected next without a day for it', (r) => delete r.shipments[0].next_date],
    ['events not oldest first', (r) => r.shipments[0].events.reverse()],
    ['an event that has not happened', (r) => r.shipments[0].events.push({ date: '2026-01-06', text: 'Arrived' })],
    ['a tracking number without its carrier', (r) => (r.shipments[0].tracking = '1Z0000000000000000')],
    ['a tracking page that is not https', (r) => Object.assign(r.shipments[0], { carrier: 'UPS', tracking: '1Z0000000000000000', tracking_url: 'http://www.ups.com/track' })],
    ['a tracking page with a script address', (r) => Object.assign(r.shipments[0], { carrier: 'UPS', tracking: '1Z0000000000000000', tracking_url: 'javascript:alert(1)' })],
  ];
  for (const [name, change] of broken) {
    it(`refuses ${name}`, () => {
      const r = sample();
      change(r);
      expect(shipmentRecordProblem(r)).not.toBeNull();
    });
  }
  it('refuses any field the format does not know, so nothing private can be stored by accident', () => {
    for (const key of ['forwarder', 'forwarder_ref', 'consignee', 'recipient', 'phone', 'address', 'amount', 'customer']) {
      const top = { ...sample(), [key]: 'x' };
      expect(shipmentRecordProblem(top), key).toContain(key);
      const inShipment = sample();
      (inShipment.shipments[0] as any)[key] = 'x';
      expect(shipmentRecordProblem(inShipment), key).toContain(key);
      const inEvent = sample();
      (inEvent.shipments[0].events[0] as any)[key] = 'x';
      expect(shipmentRecordProblem(inEvent), key).toContain(key);
    }
  });
  it('takes a next update on the day the record was written, and one without a text', () => {
    const r = sample();
    r.shipments[0].next_date = r.updated;
    delete r.shipments[0].next_text;
    expect(shipmentRecordProblem(r)).toBeNull();
  });
  it('takes a carrier with its tracking number and page', () => {
    const r = sample();
    Object.assign(r.shipments[0], { carrier: 'UPS', tracking: '1Z0000000000000000', tracking_url: 'https://www.ups.com/track?tracknum=1Z0000000000000000' });
    expect(shipmentRecordProblem(r)).toBeNull();
  });
});

describe('sealed record', () => {
  it('opens with its own code and gives the record back', async () => {
    const { handle, payload } = await sealShipmentRecord(CODE, sample());
    const { handle: again, key } = await shipmentLocator(CODE);
    expect(again).toBe(handle);
    expect(handle).toMatch(/^t[0-9a-f]{32}$/);
    expect(payload).toMatch(/^t1\./);
    expect(await openShipmentRecord(payload, key)).toEqual(sample());
  });
  it('shows neither the code nor the content', async () => {
    const { handle, payload } = await sealShipmentRecord(CODE, sample());
    for (const text of [handle, payload]) {
      expect(text.toUpperCase()).not.toContain(CODE);
      expect(text).not.toContain('CT-0000');
      expect(text).not.toContain('Shenzhen');
    }
  });
  it('does not open with another code, when altered, or with the key of a board code', async () => {
    const { payload } = await sealShipmentRecord(CODE, sample());
    expect(await openShipmentRecord(payload, (await shipmentLocator(OTHER)).key)).toBeNull();
    expect(await openShipmentRecord(payload, (await boardLocator(CODE)).key)).toBeNull();
    const cut = payload.slice(0, -4) + (payload.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    expect(await openShipmentRecord(cut, (await shipmentLocator(CODE)).key)).toBeNull();
    expect(await openShipmentRecord('b1.x.y', (await shipmentLocator(CODE)).key)).toBeNull();
  });
  it('a board code and a shipment code that read the same lead to different records', async () => {
    expect((await shipmentLocator(CODE)).handle.slice(1)).not.toBe((await boardLocator(CODE)).handle.slice(1));
  });
  it('a record with a problem is not sealed', async () => {
    const r = sample();
    (r as any).consignee = 'x';
    await expect(sealShipmentRecord(CODE, r)).rejects.toThrow(/consignee/);
  });
});
