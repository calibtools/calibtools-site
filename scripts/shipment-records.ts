/**
 * Shipment records for /t/<code> (status page of an order on its way to the customer).
 *
 *   npx tsx scripts/shipment-records.ts new-code
 *   npx tsx scripts/shipment-records.ts seal <code | code-file> <shipment.json> <out-folder> [postal-code [quotation-number]]
 *   npx tsx scripts/shipment-records.ts demo <CODE> <out-folder>
 *
 * `new-code` prints a new random code. Keep it outside the repository.
 * `seal` reads one record (order, updated, shipments; see docs/shipments/README.md), checks it and writes to
 * <out-folder>:
 *   record.json      { handle, payload }: ciphertext only, safe to pass on
 *   upsert.graphql   the Admin API mutation (metaobjectUpsert, type shipment_doc)
 *   variables.json   its variables
 *   customer.txt     the tracking number as written for the customer, and the two addresses (holds the code)
 * With the postal code of the delivery address as a fourth argument it also writes
 *   variables-order.json   variables for the same mutation: the pointer that lets the customer look the
 *                          shipment up by order number and postal code (docs/shipments/README.md)
 * and, with the quotation number as a fifth argument,
 *   variables-quotation.json   the same pointer for the quotation number (the reference on the customer's PO)
 * A pointer depends on the number, the postal code and the code only, so it is sent once per order and
 * again only when one of the three changes.
 * and prints one summary line. The same code always gives the same handle, so sending the mutation again
 * replaces the stored record: that is how a status is updated. The code is given on the command line or as a
 * file that holds nothing but the code; the code, the record file and the output folder stay outside the
 * repository (the script refuses an output folder inside it).
 * Needs nothing but Node and the installed packages: no environment variable, no key file, no login.
 * `demo` writes one made-up record for a made-up code, for the preview environment.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { newShipmentCode, orderNumber, postalCode, quotationNumber, sealOrderPointer, sealShipmentRecord, shipmentCode, shipmentRecordProblem, trackingNumber, type ShipmentRecord } from '../src/lib/shipmentRecord';

const ROOT = resolve(import.meta.dirname, '..');
const USAGE = 'usage: shipment-records.ts new-code | seal <code | code-file> <shipment.json> <out-folder> [postal-code [quotation-number]] | demo <CODE> <out-folder>';
const [cmd, a, b, c, d, e] = process.argv.slice(2);
const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};

const MUTATION = `mutation ShipmentUpsert($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
  metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
    metaobject { handle updatedAt }
    userErrors { field message }
  }
}
`;

function outFolder(path: string | undefined): string {
  if (!path) fail(USAGE);
  const out = resolve(path!);
  if (out === ROOT || out.startsWith(ROOT + sep)) fail('the output folder must be outside the repository');
  mkdirSync(out, { recursive: true });
  return out;
}

/** The code itself, or the content of a file that holds only the code. */
function readCode(arg: string | undefined): string {
  if (!arg) fail(USAGE);
  const direct = shipmentCode(arg!);
  if (direct) return direct;
  if (!existsSync(arg!)) fail('the first argument is neither a code (12 characters: digits and capitals without I, L, O, U) nor a file');
  const file = resolve(arg!);
  if (file === ROOT || file.startsWith(ROOT + sep)) fail('the code file must be outside the repository');
  const code = shipmentCode(readFileSync(file, 'utf8'));
  if (!code) fail('the code file does not hold a code');
  return code!;
}

async function write(out: string, code: string, record: ShipmentRecord, postalArg?: string, quotationArg?: string) {
  const sealed = await sealShipmentRecord(code, record);
  writeFileSync(resolve(out, 'record.json'), JSON.stringify(sealed, null, 1));
  writeFileSync(resolve(out, 'upsert.graphql'), MUTATION);
  writeFileSync(
    resolve(out, 'variables.json'),
    JSON.stringify({ handle: { type: 'shipment_doc', handle: sealed.handle }, metaobject: { fields: [{ key: 'payload', value: sealed.payload }] } }, null, 1),
  );
  // what goes into the email to the customer; holds the code, so it stays in the output folder
  writeFileSync(resolve(out, 'customer.txt'), `Tracking number: ${trackingNumber(code)}\nTrack it at: https://calib.tools/t/\nDirect link: https://calib.tools/t/${code}\n`);
  const latest = record.shipments.map((s) => `${s.title}: ${s.events[s.events.length - 1].date} ${s.events[s.events.length - 1].text} [${s.status}]`).join(' | ');
  const sha = createHash('sha256').update(sealed.payload).digest('hex').slice(0, 16);
  console.log(`order ${record.order}, updated ${record.updated}, ${record.shipments.length} shipment(s): ${latest}`);
  console.log(`handle ${sealed.handle}, payload ${sealed.payload.length} characters, sha256 ${sha}`);
  console.log(`written to ${out}: record.json, upsert.graphql, variables.json, customer.txt`);
  if (postalArg !== undefined) {
    const order = orderNumber(record.order);
    const postal = postalCode(postalArg);
    if (!order || order !== record.order) fail(`order lookup: "${record.order}" is not an order number a customer can type (two letters, a hyphen, 3 to 8 digits)`);
    if (!postal) fail('order lookup: the fourth argument is not a postal code');
    const pointer = await sealOrderPointer(order!, postal!, code);
    writeFileSync(
      resolve(out, 'variables-order.json'),
      JSON.stringify({ handle: { type: 'shipment_doc', handle: pointer.handle }, metaobject: { fields: [{ key: 'payload', value: pointer.payload }] } }, null, 1),
    );
    console.log(`order lookup: ${order} with postal code ${postal}, handle ${pointer.handle}; written variables-order.json (send it with the same upsert.graphql)`);
    if (quotationArg !== undefined) {
      const quotation = quotationNumber(quotationArg);
      if (!quotation) fail('quotation lookup: the fifth argument is not a quotation number (QT-YYYYMMDD-NN, with or without a revision)');
      const second = await sealOrderPointer(quotation!, postal!, code);
      writeFileSync(
        resolve(out, 'variables-quotation.json'),
        JSON.stringify({ handle: { type: 'shipment_doc', handle: second.handle }, metaobject: { fields: [{ key: 'payload', value: second.payload }] } }, null, 1),
      );
      console.log(`quotation lookup: ${quotation} with postal code ${postal}, handle ${second.handle}; written variables-quotation.json (send it with the same upsert.graphql)`);
    }
  }
}

if (cmd === 'new-code') {
  console.log(newShipmentCode());
} else if (cmd === 'seal') {
  if (!a || !b) fail(USAGE);
  const code = readCode(a);
  const record = JSON.parse(readFileSync(b, 'utf8')) as ShipmentRecord;
  const problem = shipmentRecordProblem(record);
  if (problem) fail(`${b}: ${problem}`);
  await write(outFolder(c), code, record, d, e);
} else if (cmd === 'demo') {
  const code = shipmentCode(a ?? '');
  if (!code) fail('demo: give a 12-character code (digits and capitals without I, L, O, U)');
  const record: ShipmentRecord = {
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
        packages: [{ count: 1, kind: 'crate', contents: '2 boards', size_cm: [97, 90, 87], weight_kg: 42 }],
        next_date: '2026-01-07',
        next_text: 'Arrival at the destination airport',
        events: [
          { date: '2026-01-03', place: 'Shenzhen', text: 'Collected from our facility' },
          { date: '2026-01-05', place: 'Shenzhen', text: 'Departed on the flight' },
        ],
      },
    ],
  };
  await write(outFolder(b), code!, record, '00000', 'QT-20260101-01');
} else {
  fail(USAGE);
}
