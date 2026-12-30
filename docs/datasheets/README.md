# Datasheets

Markdown source files for product datasheets and common documents.
`scripts/build-datasheets.mjs` renders each `.md` (except this README) to PDF
using pdf-lib with the Geist font family.

## Front matter

```yaml
---
code: CT-DS-CHA-A        # document code — used as filename
title: ChArUco aluminum calibration target
type: datasheet           # datasheet | manual | note | service
rev: A
date: 2026-10-24
status: draft             # draft | released
family: CHA               # SKU prefix (first segment) — for product matching
material: P               # SKU material code (second segment)
---
```

## Revisions

When the text of a document changes, raise `rev` to the next letter, set `date` to the day of the change and add a row
to its revision history. Then run `node scripts/record-datasheet-revs.mjs`. `docs/datasheets/revisions.json` records
the revision, date and text hash of every document; a test and `--check` fail when text changes under an old revision.

## Conventions

- One file per product family × material combination for datasheets.
- Common documents (user manual, inspection report template, pattern files note)
  go in `common/`.
- Images: reference pattern renders from the generator module with relative paths
  like `../../src/assets/patterns/charuco-6x6-250.svg`. The build script will
  embed them.
- Tables: Markdown pipe tables. Numeric columns are right-aligned in the PDF.
- Status `draft` renders a "DRAFT" watermark on the PDF.
- `[CHECK]` markers render with a yellow highlight in the PDF.
- Part numbers follow CT-{family}-{material}-{WWWHHH}-{PPPP}.
- ILAC certificate references: "ILAC-MRA certificate issued by an accredited
  third-party laboratory, available as CT-SVC-CERT-ILAC".
