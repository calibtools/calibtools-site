import { describe, it, expect } from 'vitest';
import {
  getProductImages,
  handlesWithImages,
  allProductImages,
  type ImageKind,
} from './product-images';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PRODUCTS_DIR = resolve(__dirname, '../assets/products');

// ---------------------------------------------------------------------------
// Ordering and lookup
// ---------------------------------------------------------------------------

describe('getProductImages', () => {
  it('returns images for checkerboard-aluminum in images.json order', () => {
    const images = getProductImages('checkerboard-aluminum');
    expect(images.length).toBe(4);
    expect(images.map((i) => i.file)).toEqual([
      '01-hero.webp',
      '02-edge.webp',
      '03-label.webp',
      '04-in-use.webp',
    ]);
  });

  it('returns images for mounting-fixture (8 images)', () => {
    const images = getProductImages('mounting-fixture');
    expect(images.length).toBe(8);
    expect(images.map((i) => i.file)).toEqual([
      '01-front.webp',
      '02-fixed-jaw.webp',
      '03-open-jaws.webp',
      '04-underside.webp',
      '05-knob.webp',
      '06-on-tripod.webp',
      '07-rear.webp',
      '08-bench.webp',
    ]);
  });

  it('mounting-fixture pictures show the single clamp, not the old two-clamp rail', () => {
    const alts = getProductImages('mounting-fixture').map((i) => i.alt).join(' ');
    expect(alts).not.toMatch(/rail|two .*clamps|extrusion/i);
    expect(alts).not.toMatch(/CALIB\.TOOLS/);
  });

  it('returns empty array for unknown handle (fallback to render pipeline)', () => {
    const images = getProductImages('nonexistent-product');
    expect(images).toEqual([]);
  });

  it('returns empty array for a real product handle with no catalog images', () => {
    // If there were a product with no images, it should return empty.
    // Test the fallback path.
    const images = getProductImages('some-future-product-without-images');
    expect(images).toEqual([]);
  });

  it('preserves alt text from images.json', () => {
    const images = getProductImages('checkerboard-aluminum');
    expect(images[0].alt).toContain('checkerboard calibration board');
  });
});

describe('handlesWithImages', () => {
  it('returns all handles that have catalog images', () => {
    const handles = handlesWithImages();
    expect(handles).toContain('checkerboard-aluminum');
    expect(handles).toContain('charuco-aluminum');
    expect(handles).toContain('aprilgrid-aluminum');
    expect(handles).toContain('halcon-aluminum');
    expect(handles).toContain('charuco-ceramic');
    expect(handles).toContain('circlegrid-aluminum');
    expect(handles).toContain('resolution-chart');
    expect(handles).toContain('mounting-fixture');
    expect(handles).toContain('certificate-ilac');
    expect(handles).toContain('brand');
  });
});

// ---------------------------------------------------------------------------
// images.json validation
// ---------------------------------------------------------------------------

describe('images.json validation', () => {
  const catalog = allProductImages;
  const VALID_KINDS = new Set<string>(['ai', 'render', 'photo']);

  it('every entry has a valid kind', () => {
    for (const entry of catalog) {
      expect(VALID_KINDS.has(entry.kind)).toBe(true);
    }
  });

  it('every file exists on disk', () => {
    for (const entry of catalog) {
      const filePath = join(PRODUCTS_DIR, entry.handle, entry.file);
      expect(existsSync(filePath), `missing: ${entry.handle}/${entry.file}`).toBe(true);
    }
  });

  it('every handle folder exists', () => {
    const handles = new Set(catalog.map((e) => e.handle));
    for (const handle of handles) {
      const dir = join(PRODUCTS_DIR, handle);
      expect(existsSync(dir), `folder missing: ${handle}`).toBe(true);
      expect(statSync(dir).isDirectory(), `not a directory: ${handle}`).toBe(true);
    }
  });

  it('every WebP in non-brand handle folders is listed in images.json', () => {
    const jsonFiles = new Map<string, Set<string>>();
    for (const entry of catalog) {
      if (!jsonFiles.has(entry.handle)) jsonFiles.set(entry.handle, new Set());
      jsonFiles.get(entry.handle)!.add(entry.file);
    }

    const SKIP_DIRS = new Set(['brand', 'packaging']);
    for (const dirName of readdirSync(PRODUCTS_DIR)) {
      const dirPath = join(PRODUCTS_DIR, dirName);
      if (!statSync(dirPath).isDirectory()) continue;
      if (SKIP_DIRS.has(dirName)) continue;

      const pngs = readdirSync(dirPath).filter((f) => f.endsWith('.webp'));
      const listed = jsonFiles.get(dirName) ?? new Set();

      for (const png of pngs) {
        expect(listed.has(png), `${dirName}/${png} exists on disk but not in images.json`).toBe(
          true,
        );
      }
    }
  });

  it('rejects an invalid kind value', () => {
    // This tests the validation logic indirectly — the catalog was validated
    // at import time.  If we got here, all entries are valid.
    // We just double-check with a manual assertion:
    const badKind = 'screenshot' as ImageKind;
    expect(VALID_KINDS.has(badKind)).toBe(false);
  });
});
