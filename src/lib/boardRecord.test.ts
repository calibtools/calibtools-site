import { describe, it, expect } from 'vitest';
import { boardCode, boardLocator, boardRecordProblem, KDF_ITERATIONS, openBoardRecord, sealBoardRecord, type BoardRecord } from './boardRecord';

// Made-up codes and values. Real codes are never written into this repository.
const CODE = 'TESTB0ARD001';
const OTHER = 'TESTB0ARD002';
export const sample = (): BoardRecord => ({
  v: 1, sn: '0000-1-03', board: 3, boards: 16, set: 1, sets: 2,
  pattern: { name: 'ChArUco 12 × 9', dict: 'DICT_5X5_1000', square_mm: 60, marker_mm: 45, id_from: 198, id_to: 251, board_long_mm: 800, board_short_mm: 600, top_left: 'black' },
  measured: { pitch_x_mm: 59.981, pitch_y_mm: 60.004, corner_rms_mm: 0.045 },
  usage: 'The nominal 60.000 mm can be used as it is.',
});

describe('key derivation', () => {
  it('stays small enough for the CPU time of a Pages Function', () => {
    // 100,000 took about 35 ms and brought every record page down under a burst of requests (2026-12-14)
    expect(KDF_ITERATIONS).toBeLessThanOrEqual(5_000);
    expect(KDF_ITERATIONS).toBeGreaterThanOrEqual(1_000);
  });
});

describe('board code', () => {
  it('takes 12 characters in either case and gives capitals', () => {
    expect(boardCode('TESTB0ARD001')).toBe('TESTB0ARD001');
    expect(boardCode('testb0ard001')).toBe('TESTB0ARD001');
    expect(boardCode(' TestB0ard001 ')).toBe('TESTB0ARD001');
  });
  it('refuses other lengths and the letters that are never printed (I, L, O, U)', () => {
    for (const bad of ['', 'TESTB0ARD00', 'TESTB0ARD0011', 'TESTBOARD001', 'TESTB0ARDI01', 'TESTB0ARDL01', 'TESTB0ARDU01', 'TESTB0ARD-01', '../../../etc', 'shell']) {
      expect(boardCode(bad), bad).toBeNull();
    }
  });
});

describe('sealed record', () => {
  it('opens with its own code and gives the record back', async () => {
    const { handle, payload } = await sealBoardRecord(CODE, sample());
    const { handle: again, key } = await boardLocator(CODE);
    expect(again).toBe(handle);
    expect(handle).toMatch(/^b[0-9a-f]{32}$/);
    expect(await openBoardRecord(payload, key)).toEqual(sample());
  });
  it('shows neither the code nor the content', async () => {
    const { handle, payload } = await sealBoardRecord(CODE, sample());
    for (const text of [handle, payload]) {
      expect(text.toUpperCase()).not.toContain(CODE);
      expect(text).not.toContain('0000-1-03');
      expect(text).not.toContain('ChArUco');
    }
  });
  it('does not open with another code, and not after a change', async () => {
    const { handle, payload } = await sealBoardRecord(CODE, sample());
    const other = await boardLocator(OTHER);
    expect(other.handle).not.toBe(handle);
    expect(await openBoardRecord(payload, other.key)).toBeNull();
    const { key } = await boardLocator(CODE);
    const cut = payload.slice(0, -3) + (payload.endsWith('AAA') ? 'BBB' : 'AAA');
    expect(await openBoardRecord(cut, key)).toBeNull();
    expect(await openBoardRecord('not a payload', key)).toBeNull();
  });
  it('two seals of one record differ, so a stored payload says nothing about equal boards', async () => {
    const a = await sealBoardRecord(CODE, sample());
    const b = await sealBoardRecord(CODE, sample());
    expect(a.handle).toBe(b.handle);
    expect(a.payload).not.toBe(b.payload);
  });
});

describe('record check', () => {
  it('passes the sample, with and without measured values', () => {
    expect(boardRecordProblem(sample())).toBeNull();
    const bare = sample();
    delete bare.measured;
    delete bare.usage;
    expect(boardRecordProblem(bare)).toBeNull();
  });
  it('passes a board named by a letter, a board outside a set, and a target described by lines only', () => {
    const lettered = sample();
    delete lettered.board;
    delete lettered.boards;
    lettered.title = 'Board A';
    expect(boardRecordProblem(lettered)).toBeNull();
    const single = sample();
    delete single.set;
    delete single.sets;
    expect(boardRecordProblem(single)).toBeNull();
    expect(boardRecordProblem({ v: 1, sn: '0000-01', title: 'Glass checkerboard', details: [['Squares', '14 × 11'], ['Square', '3.000 mm']] })).toBeNull();
  });
  it('names what is wrong', async () => {
    const cases: [string, (r: any) => void][] = [
      ['sn', (r) => { r.sn = '<b>'; }],
      ['board / boards', (r) => { r.board = 17; }],
      ['board / boards', (r) => { delete r.boards; }],
      ['title or board', (r) => { delete r.board; delete r.boards; }],
      ['title', (r) => { r.title = '<b>'; }],
      ['set / sets', (r) => { delete r.sets; }],
      ['pattern or details', (r) => { delete r.pattern; delete r.measured; delete r.usage; }],
      ['measured', (r) => { delete r.pattern; r.details = [['Squares', '14 × 11']]; }],
      ['details', (r) => { r.details = [['Squares', '<i>']]; }],
      ['details', (r) => { r.details = []; }],
      ['pattern.portrait', (r) => { r.pattern.portrait = 'yes'; }],
      ['set / sets', (r) => { r.set = 0; }],
      ['pattern.dict', (r) => { r.pattern.dict = 'DICT 5X5'; }],
      ['pattern.marker_mm', (r) => { r.pattern.marker_mm = 60; }],
      ['pattern.id_from / id_to', (r) => { delete r.pattern.id_to; }],
      ['pattern.board size', (r) => { r.pattern.board_short_mm = 900; }],
      ['measured.pitch_x_mm', (r) => { r.measured.pitch_x_mm = 719.76; }],
      ['measured.pitch_y_mm', (r) => { r.measured.pitch_y_mm = null; }],
      ['measured.corner_rms_mm', (r) => { r.measured.corner_rms_mm = 7; }],
      ['usage', (r) => { delete r.measured; }],
    ];
    for (const [problem, spoil] of cases) {
      const r = sample();
      spoil(r);
      expect(boardRecordProblem(r), problem).toBe(problem);
      await expect(sealBoardRecord(CODE, r)).rejects.toThrow();
    }
  });
});
