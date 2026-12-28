---
code: CT-DS-CHA-A
title: ChArUco Calibration Target, Aluminum Plate
type: datasheet
rev: A
date: 2026-10-24
status: draft
family: CHA
material: P
---

ChArUco combines a checkerboard with ArUco markers in the white squares. Markers identify each corner, so the board can be partly outside the image or partly occluded and still contribute corners — which is exactly where lens distortion is strongest. Native in OpenCV (`cv2.aruco.CharucoBoard`), supported by MATLAB and most multi-camera toolchains.

## Ordering

| Part number | Size (W × H) | Squares (rows × cols) | Square / marker | Dictionary | Corners | Markers |
|---|---|---|---|---|---|---|
| CT-CHA-A-200X150-{DICT} | 200 × 150 mm | 5 × 7 | 25 / 18 mm | see below | 24 | 17 |
| CT-CHA-A-300X200-{DICT} | 300 × 200 mm | 7 × 10 | 25 / 18 mm | | 54 | 35 |
| CT-CHA-A-400X300-{DICT} | 400 × 300 mm | 9 × 12 | 30 / 22 mm | | 88 | 54 |
| CT-CHA-A-600X400-{DICT} | 600 × 400 mm | 9 × 14 | 40 / 30 mm | | 104 | 63 |
| CT-CHA-A-800X600-{DICT} | 800 × 600 mm | 11 × 15 | 50 / 37 mm | | 140 | 82 |

`{DICT}`: `D6` = DICT_6X6_250 (default, most robust) · `D5` = DICT_5X5_100 · `D4` = DICT_4X4_50 (decodes at lower resolution, 50 markers: 200 × 150 and 300 × 200 mm only) · `T36` = AprilTag 36h11. Start ID 0, row-major over white squares, OpenCV ≥ 4.6 placement convention (`legacy_pattern: false`). Other grids, dictionaries or start IDs: custom order (CUS).

Pattern area is centered with a white margin ≥ ½ square on all sides. The margin carries the label line under the pattern (part number, pattern summary, batch number, revision) and a 100 mm scale bar above it.

## Specifications

### Geometry

| | |
|---|---|
| Feature position tolerance | ±0.3 mm + 0.2 mm/m (any corner to nominal grid, at 20 °C) |
| Square pitch, mean | ±0.05 mm |
| Orthogonality | ±0.02° |
| Marker-to-square ratio | 0.72–0.75 (see ordering table for per-size marker dimensions) |
| Edge radius | R6 mm |

### Physical

| | |
|---|---|
| Substrate | 6061-T651 precision aluminum plate, 6 mm |
| Weight | 16.2 kg/m² (300 × 200: ≈ 1.0 kg · 800 × 600: ≈ 7.8 kg) |
| Pattern | Direct UV print, matte, black on white; optical density ≥ 1.6 |
| Flatness | ≤ 0.5 mm per meter, board supported on three points |
| Rigidity (E·J) | ≈ 12 400 kN·cm²/m |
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
| Files | `.opencv.json`, `.ros2.yaml`, `.halcon.txt` (HALCON point tuple), `.dxf` |
| Documents | this datasheet, CT-UM-GEN user manual, CT-UM-CHA-A quick start |
| Lead time | Made to order · ships in 2–3 weeks |
| Options | Logo print (-L) · hard case (CT-ACC-M-CSE400) · custom NRE |

## Compliance and customs

RoHS-compliant materials. HS 9031 80. Not a toy; not for food contact.

## Revision history

| Rev | Date | Change |
|---|---|---|
| A | 2026-10 | First issue, planning values |

*Specifications subject to change; current revision at calib.tools/targets/charuco-aluminum/*
