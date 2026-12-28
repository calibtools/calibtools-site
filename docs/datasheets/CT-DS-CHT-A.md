---
code: CT-DS-CHT-A
title: Checkerboard Calibration Target, Aluminum Plate
type: datasheet
rev: A
date: 2026-10-24
status: draft
family: CHT
material: P
---

The classic pattern: highest corner localisation accuracy of any planar target when the whole board is in view. Supported by every calibration toolchain. Choose Fine for more corners per image (higher-resolution cameras, shorter distances) or Coarse for low-resolution or long-distance setups.

## Ordering

| Part number | Size (W × H) | Fine (F): squares · size | Coarse (C): squares · size |
|---|---|---|---|
| CT-CHT-A-200X150-{F\|C} | 200 × 150 mm | 7 × 10 · 18 mm | 5 × 7 · 25 mm |
| CT-CHT-A-300X200-{F\|C} | 300 × 200 mm | 9 × 14 · 20 mm | 7 × 10 · 25 mm |
| CT-CHT-A-400X300-{F\|C} | 400 × 300 mm | 11 × 15 · 25 mm | 8 × 11 · 35 mm |
| CT-CHT-A-600X400-{F\|C} | 600 × 400 mm | 12 × 18 · 30 mm | 9 × 14 · 40 mm |
| CT-CHT-A-800X600-{F\|C} | 800 × 600 mm | 13 × 18 · 42 mm | 11 × 15 · 50 mm |

Inner corners = (rows − 1) × (cols − 1). Odd × even square counts are used so the pattern has a unique orientation (one black and one white corner square along each edge). Other grids: custom order (CUS) or generate at `calib.tools/tools/generator/` and order as custom.

## Specifications

### Geometry

| | |
|---|---|
| Feature position tolerance | ±0.3 mm + 0.2 mm/m (any corner to nominal grid, at 20 °C) |
| Square pitch, mean | ±0.05 mm |
| Orthogonality | ±0.02° |
| Edge radius | R6 mm |

### Physical

| | |
|---|---|
| Substrate | 6061-T651 precision aluminum plate, 6 mm |
| Weight | 16.2 kg/m² |
| Pattern | Direct UV print, matte, black on white; optical density ≥ 1.6 |
| Flatness | ≤ 0.5 mm per meter, three-point support |
| Mounting | M4 threaded holes on the rear, centered: 4 on 100 × 100 mm (every size), 4 more on 200 × 100 mm (400 × 300 and larger); blind, screw engagement max. 3.5 mm; ¼″ fixture CT-ACC-M-FIX1416 for boards up to 600 × 400 mm |

### Environment

| | |
|---|---|
| Operating temperature | −50 to +80 °C |
| Thermal expansion | ≈ 24 µm/(m·°C) |
| Outdoor lifetime | up to 3 years |

### Deliverables

Measured before it ships · `.opencv.json`, `.kalibr.yaml`, `.ros2.yaml`, `.halcon.txt`, `.dxf` · CT-UM-GEN manual · Made to order · ships in 2–3 weeks · Options: -L logo, CT-ACC-M-CSE400 case, custom NRE.

## Compliance and customs

RoHS-compliant materials. HS 9031 80.

## Revision history

| Rev | Date | Change |
|---|---|---|
| A | 2026-10 | First issue, planning values |
