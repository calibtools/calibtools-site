import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CONTACT_EMAIL } from './claims';
import { BOARD_SLOT_START, BOARD_SLOT_END, BOARD_TITLE_SLOT, boardRecordHtml, boardTitle, boardUnknownHtml, fillBoardShell } from './boardPage';
import { sample } from './boardRecord.test';

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/ /g, ' ').replace(/\s+/g, ' ');
const ROOT = resolve(import.meta.dirname, '../..');

describe('board record page', () => {
  const page = text(boardRecordHtml(sample()));
  it('says which board it is', () => {
    expect(page).toContain('Board 03 / 16');
    expect(page).toContain('Set 1 / 2 · S/N 0000-1-03');
    expect(boardTitle(sample())).toBe('Board 0000-1-03');
  });
  it('lists the pattern', () => {
    for (const s of ['Type ChArUco 12 × 9', 'Dictionary DICT_5X5_1000', 'Square 60.0 mm', 'Marker 45.0 mm', 'Marker IDs 198–251', 'Board 800 × 600 mm', 'Top-left square black']) expect(page).toContain(s);
  });
  it('gives the values measured on this board, to a micrometer', () => {
    expect(page).toContain('Square pitch X along the 800 mm side 59.981 mm');
    expect(page).toContain('Square pitch Y along the 600 mm side 60.004 mm');
    expect(page).toContain('Corner position against the grid at measured pitch 0.045 mm RMS');
    expect(page).toContain('The nominal 60.000 mm can be used as it is.');
    expect(page).toContain(CONTACT_EMAIL);
  });
  it('gives no verdict and nothing that was not measured', () => {
    for (const s of [/pass/i, /certif/i, /accredit/i, /traceab/i, /within tolerance/i, /°C/, /download/i]) expect(page).not.toMatch(s);
  });
  it('shows no measured section for a board without values', () => {
    const bare = sample();
    delete bare.measured;
    delete bare.usage;
    const html = text(boardRecordHtml(bare));
    expect(html).toContain('Board 03 / 16');
    expect(html).not.toContain('Measured');
    expect(html).not.toContain('pitch');
  });
  it('writes record text as text', () => {
    const r = sample();
    r.pattern!.name = 'A & B';
    expect(boardRecordHtml(r)).toContain('A &amp; B');
  });
});

describe('other kinds of board', () => {
  it('a board named by a letter keeps its set and serial number', () => {
    const r = sample();
    delete r.board;
    delete r.boards;
    r.title = 'Board A';
    const page = text(boardRecordHtml(r));
    expect(page).toContain('Board record Board A Set 1 / 2 · S/N 0000-1-03');
    expect(page).not.toMatch(/Board \d+ \/ \d+/);
  });
  it('a board outside a set shows no set, and a portrait board gives its size short side first', () => {
    const r = sample();
    delete r.set;
    delete r.sets;
    r.boards = 3;
    r.pattern!.portrait = true;
    delete r.measured;
    delete r.usage;
    const page = text(boardRecordHtml(r));
    expect(page).toContain('Board 03 / 3 S/N 0000-1-03');
    expect(page).not.toContain('Set ');
    expect(page).toContain('Board 600 × 800 mm');
  });
  it('on a portrait board pitch X runs along the short side and pitch Y along the long side', () => {
    const r = sample();
    r.pattern!.portrait = true;
    const page = text(boardRecordHtml(r));
    expect(page).toContain('Square pitch X along the 600 mm side 59.981 mm');
    expect(page).toContain('Square pitch Y along the 800 mm side 60.004 mm');
  });
  it('a target described by lines only lists them under Specification', () => {
    const page = text(boardRecordHtml({ v: 1, sn: '0000-01', title: 'Glass checkerboard', details: [['Squares', '14 × 11'], ['Square', '3.000 mm']] }));
    expect(page).toContain('Board record Glass checkerboard S/N 0000-01 Specification Squares 14 × 11 Square 3.000 mm Questions');
    expect(page).not.toContain('Pattern');
  });
  it('extra lines follow the pattern list', () => {
    const r = sample();
    r.details = [['Base', '5 mm aluminum']];
    expect(text(boardRecordHtml(r))).toContain('Top-left square black Base 5 mm aluminum');
  });
});

describe('unknown code page', () => {
  it('says there is no record and where to write', () => {
    const page = text(boardUnknownHtml());
    expect(page).toContain('No record for this board');
    expect(page).toContain(CONTACT_EMAIL);
  });
});

describe('shell', () => {
  const source = readFileSync(resolve(ROOT, 'src/pages/b/shell.astro'), 'utf8');
  it('holds the "no record" page in the slot, is not indexed and sends no referrer', () => {
    expect(source).toContain('<div id="board-slot" class="flex flex-col gap-5" set:html={boardUnknownHtml()} /><span id="board-slot-end" hidden></span>');
    expect(source).toContain('<title>{BOARD_TITLE_SLOT}</title>');
    expect(source).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(source).toContain('<meta name="referrer" content="no-referrer" />');
  });
  it('carries no analytics, consent banner, cart or site navigation', () => {
    const markup = source.split('---').slice(2).join('---');
    for (const s of ['tags', 'Consent', 'Cart', 'Nav', 'Footer', 'Base', '<script']) expect(markup, s).not.toContain(s);
    expect(source).not.toMatch(/import .*(tags|Consent|Base|Nav|Footer)/);
  });
  it('a record replaces the "no record" page, and a shell without its slot is refused', () => {
    const shell = `<html><head><title>${BOARD_TITLE_SLOT}</title></head><body>${BOARD_SLOT_START}${boardUnknownHtml()}${BOARD_SLOT_END}</body></html>`;
    const out = fillBoardShell(shell, 'Board 0000-1-03', '<p>x</p>');
    expect(out).toContain('<title>Board 0000-1-03 · Calib.Tools</title>');
    expect(out).toContain(`${BOARD_SLOT_START}<p>x</p>${BOARD_SLOT_END}`);
    expect(out).not.toContain('No record for this board');
    expect(() => fillBoardShell('<html></html>', 't', 'x')).toThrow();
  });
});

describe('keeping board addresses private', () => {
  it('robots.txt and the sitemap filter leave /b/ out', () => {
    const robots = readFileSync(resolve(ROOT, 'public/robots.txt'), 'utf8');
    expect(robots).toContain('Disallow: /b/\n');
    expect(robots).toContain('Disallow: /B/\n');
    expect(readFileSync(resolve(ROOT, 'astro.config.mjs'), 'utf8')).toMatch(/NOINDEX_PATHS = \[[^\]]*'\/b\/'/);
  });
});
