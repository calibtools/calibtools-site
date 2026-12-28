---
code: CT-DS-APR-A
title: AprilGrid Calibration Target, Aluminum Plate
type: datasheet
rev: A
date: 2026-10-29
status: draft
family: APR
material: P
---

AprilGrid uses AprilTag 36h11 markers arranged in a regular grid. It is the standard target for Kalibr camera–IMU calibration and is also supported by the OpenCV ArUco module (`cv2.aruco.DICT_APRILTAG_36h11`). Each tag carries a unique ID, so partially visible boards still yield usable detections — useful at field edges where distortion is greatest.

## Ordering

| Part number | Size (W × H) | Tags (rows × cols) | Tag / gap | Markers |
|---|---|---|---|---|
| CT-APR-A-200X150-T36 | 200 × 150 mm | 4 × 6 | 25 / 7.5 mm | 24 |
| CT-APR-A-300X200-T36 | 300 × 200 mm | 5 × 7 | 30 / 9 mm | 35 |
| CT-APR-A-400X300-T36 | 400 × 300 mm | 6 × 8 | 35 / 10.5 mm | 48 |
| CT-APR-A-600X400-T36 | 600 × 400 mm | 6 × 10 | 45 / 13.5 mm | 60 |
| CT-APR-A-800X600-T36 | 800 × 600 mm | 9 × 12 | 50 / 15 mm | 108 |

Dictionary: AprilTag 36h11. Tag spacing ratio 0.3 (gap = 0.3 × tag side). IDs start at 0 at the bottom-left tag and run left to right, then upward, as Kalibr numbers them; the origin is the bottom-left tag corner, x right, y up. Kalibr `tagSpacing` parameter equals the gap divided by the tag side (0.3). Other grid sizes or spacing ratios: custom order (CUS).

Pattern area is centered on the board. White margin left/right · top/bottom: 200 × 150: 6.25 · 13.75 mm; 300 × 200: 18 · 7 mm; 400 × 300: 23.25 · 18.75 mm; 600 × 400: 14.25 · 31.25 mm; 800 × 600: 17.5 · 15 mm. The label line (part number, pattern summary, batch number, revision) and a 100 mm scale bar are printed in the margin.

## Specifications

### Geometry

| | |
|---|---|
| Feature position tolerance | ±0.3 mm + 0.2 mm/m (any tag center to nominal grid, at 20 °C) |
| Tag pitch, mean | ±0.05 mm |
| Tag-to-gap ratio | 0.3 |
| Edge radius | R6 mm |

### Physical

| | |
|---|---|
| Substrate | 6061-T651 precision aluminum plate, 6 mm |
| Weight | 16.2 kg/m² (300 × 200: ≈ 1.0 kg · 800 × 600: ≈ 7.8 kg) |
| Pattern | Direct UV print, matte, black on white; optical density ≥ 1.6 |
| Flatness | ≤ 0.5 mm per meter, board supported on three points |
| Mounting | M4 threaded holes on the rear, centered: 4 on 100 × 100 mm (every size), 4 more on 200 × 100 mm (400 × 300 and larger); blind, screw engagement max. 3.5 mm; ¼″ fixture CT-ACC-M-FIX1416 for boards up to 600 × 400 mm |

### Environment

| | |
|---|---|
| Operating temperature | −50 to +80 °C |
| Thermal expansion | ≈ 24 µm/(m·°C) |
| Storage | −20 to +60 °C, dry |
| Outdoor lifetime | up to 3 years (UV-stable print) |
| Cleaning | water or ≤ 70 % isopropyl alcohol, soft cloth |

### Deliverables

| | |
|---|---|
| Measurement | Every board is measured before it ships (dimensional, flatness, visual) |
| Files | `.opencv.json`, `.kalibr.yaml`, `.dxf` |
| Documents | this datasheet, CT-UM-GEN user manual |
| Lead time | Made to order · ships in 2–3 weeks |
| Options | Logo print (-L) · hard case (CT-ACC-M-CSE400) · custom NRE |

## Compliance and customs

RoHS-compliant materials. HS 9031 80. Not a toy; not for food contact.

## Revision history

| Rev | Date | Change |
|---|---|---|
| A | 2026-10 | First issue, planning values |

*Specifications subject to change; current revision at calib.tools/targets/aprilgrid-aluminum/*
