---
title: "Why is my calibration board not detected?"
description: "ChArUco, checkerboard or AprilGrid not detected? Simulated limits for marker size, tilt, blur, exposure and glare, and the setup errors that return no corners."
date: 2026-11-09
updated: 2026-11-30
readingTime: "14 min"
keyRule: "Count markers and corners separately. Most markers but no corners means the board description is wrong. Few or no markers means the image, the dictionary or the detector settings."
related: ["opencv-camera-calibration", "calibration-target-size", "charuco-vs-checkerboard-vs-aprilgrid", "multi-board-marker-ids", "thermal-camera-geometric-calibration", "in-cabin-850-940nm-camera-calibration", "calibration-software-target-compatibility", "circle-grid-center-bias", "calibration-working-distance", "checkerboard-vs-charuco-out-of-focus", "charuco-corner-refinement", "cornersubpix-window-size"]
products: ["charuco-aluminum", "checkerboard-aluminum", "aprilgrid-aluminum"]
sampleFiles: []
faq:
  - q: "How many pixels does a ChArUco marker need?"
    a: "In our simulation with OpenCV defaults, a 6×6 marker needed 3 px per bit to be read in nearly every square-on view, and 4 px per bit to stay complete up to 50° of tilt. At 2.5 px per bit a fifth of the corners were already missing square-on, and at 2 px almost all. A 6×6 marker is 8 bits across with its border."
  - q: "Markers are detected but the corner count is zero. Why?"
    a: "The board description does not match the print. The usual causes are a wrong column count, columns and rows swapped, or a board with an even number of rows drawn in the layout OpenCV used before 4.6. Check the (columns, rows) order and try board.setLegacyPattern(True)."
  - q: "Do detector settings or upscaling help with small markers?"
    a: "Between 2 and 2.5 px per bit, yes. In our test a set of relaxed settings took the corners found from 68 % to 99 % at 2.5 px per bit and from 2 % to 48 % at 2 px. Upscaling 2× took 68 % to 91 %. At 1.5 px per bit nothing we tried returned a single corner."
  - q: "Why does the checkerboard survive conditions that break ChArUco?"
    a: "A checkerboard corner is the crossing of two long edges; a marker bit is a small square that has to be read on its own. In our test the checkerboard was still found in nearly every view with 10 px squares, with heavy blur and with almost no contrast. It was lost whenever a glare spot or the image edge hid part of it."
  - q: "Why does the detector find the board in one frame and not the next?"
    a: "Look at what changed. Blur of half a marker bit is enough to lose the markers, so focus hunting or a moving board will do it. So will exposure that clips the white squares, and a tilt that takes a 3 px bit past about 40°. Lock exposure and focus and hold the board still."
---

**This page is a simulation.** One 10 × 7 board is rendered through a known camera and spoiled one way at a time: smaller, tilted, blurred, flat, overexposed, with a glare spot, off the image edge. Each row of each table is 100 views. No real camera was used.

![Share of ChArUco corners found at six marker sizes and four tilts, 100 views each. At 3 px per bit: 100 % square-on, 29 % at 55 to 65°. At 2 px per bit: 2 % and 0 %.](../../assets/guides/charuco-corners-by-size-and-tilt.svg)

What came out, with OpenCV 5.1 and default settings:

- **Marker size and tilt decide together.** At 3 px per marker bit, 100 % of the corners were found square-on and 29 % at 55 to 65° of tilt. At 4 px per bit it was 100 % and 67 %.
- **Below 2 px per bit there is nothing to recover.** Between 2 and 2.5 px, relaxed settings brought back most corners. They are listed below.
- **Blur of half a bit loses the markers.** A third of a bit is fine.
- **Overexposure is worse than darkness.** Twice too bright lost 13 % of the corners; four times lost all. Five times too dark lost almost none.
- **A checkerboard is all or nothing.** A glare spot 40 px in radius, or an edge of the image, and it is not found at all. The ChArUco board kept 81 % and 78 % of its corners.
- **Almost no corner came back wrong.** Of 66,149 corners in the size test, 11 were more than 2 px from their true place, all at 55 to 65° of tilt.

If the detector returns the same wrong counts on every image, sharp or not, skip to [the board description](#3-the-board-description-is-wrong).

## 1. Read the counts first

A ChArUco detector returns two things: the markers it decoded and the chessboard corners it placed between them. Treat them as two tests.

| Markers | Corners | Meaning |
|---|---|---|
| None | None | The image, the dictionary, the border width, or a mirrored or inverted image |
| Most or all | None | The board description: column count, row and column order, or the old layout |
| Some | Some | The image is marginal: markers too small, blur, tilt, glare, clipping |
| All | All | Detection is fine. If the calibration is poor, look elsewhere |

This script prints what you need for one image. Edit the four board lines to match your print.

```python
import sys
import cv2
import numpy as np

COLS, ROWS = 10, 7                 # squares across, squares down
SQUARE, MARKER = 25.0, 18.0        # mm
DICTIONARY = cv2.aruco.DICT_6X6_250

def report(gray):
    d = cv2.aruco.getPredefinedDictionary(DICTIONARY)
    board = cv2.aruco.CharucoBoard((COLS, ROWS), SQUARE, MARKER, d)
    ch_corners, ch_ids, mk_corners, mk_ids = cv2.aruco.CharucoDetector(board).detectBoard(gray)
    n_mk = 0 if mk_ids is None else len(mk_ids)
    n_ch = 0 if ch_ids is None else len(ch_ids)
    h, w = gray.shape
    print(f"image {w} x {h}")
    print(f"markers {n_mk} of {len(board.getIds())}, corners {n_ch} of {len(board.getChessboardCorners())}")
    if n_mk:
        sides = [np.linalg.norm(c[0][i] - c[0][(i + 1) % 4]) for c in mk_corners for i in range(4)]
        bits = d.markerSize + 2    # data bits plus one border bit on each side
        print(f"marker side {np.median(sides):.1f} px, shortest {min(sides):.1f} px, "
              f"{np.median(sides) / bits:.1f} px per bit (shortest {min(sides) / bits:.1f})")
        pts = np.concatenate(mk_corners).reshape(-1, 2).astype(np.float32)
        x, y, bw, bh = cv2.boundingRect(pts)
        roi = gray[y:y + bh, x:x + bw]
    else:
        roi = gray
        print("no marker decoded, so the lines below describe the whole image")
    lo, hi = np.percentile(roi, 5), np.percentile(roi, 95)
    print(f"gray levels: dark {lo:.0f}, bright {hi:.0f}, span {hi - lo:.0f}")
    print(f"pixels at 255: {100 * np.mean(roi == 255):.1f} %, at 0: {100 * np.mean(roi == 0):.1f} %")
    if n_mk > len(board.getIds()):
        print("more markers than this board has: the column or row count in this script is too small")
    elif n_mk >= len(board.getIds()) // 2 and n_ch == 0:
        print("most markers but no corners: check columns, rows, their order, and setLegacyPattern")
    return n_mk, n_ch

if __name__ == "__main__":
    report(cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE))
```

On four rendered views it prints this. The second view is the first board moved further away, the third is overexposed twice over, and in the fourth the script was told 9 columns.

```text
--- a good view (4 px per bit, tilt 20 to 30 degrees)
image 1920 x 1440
markers 35 of 35, corners 54 of 54
marker side 29.1 px, shortest 26.1 px, 3.6 px per bit (shortest 3.3)
gray levels: dark 28, bright 200, span 172
pixels at 255: 0.0 %, at 0: 0.0 %
--- the same board further away
image 1920 x 1440
markers 1 of 35, corners 0 of 54
marker side 17.2 px, shortest 15.8 px, 2.1 px per bit (shortest 2.0)
gray levels: dark 33, bright 199, span 166
pixels at 255: 0.0 %, at 0: 0.0 %
--- overexposed twice over
image 1920 x 1440
markers 32 of 35, corners 46 of 54
marker side 28.1 px, shortest 26.0 px, 3.5 px per bit (shortest 3.3)
gray levels: dark 58, bright 255, span 197
pixels at 255: 31.3 %, at 0: 0.0 %
--- the good view, detector told 9 columns
image 1920 x 1440
markers 35 of 31, corners 0 of 48
marker side 29.1 px, shortest 26.1 px, 3.6 px per bit (shortest 3.3)
gray levels: dark 28, bright 200, span 172
pixels at 255: 0.0 %, at 0: 0.0 %
more markers than this board has: the column or row count in this script is too small
```

Watch three lines: the shortest side in px per bit, the share of pixels at 255, and whether the marker count is higher than the board has.

## 2. The image does not carry the pattern

The test board is 10 × 7 squares of 25 mm with 18 mm DICT_6X6_250 markers. The camera is 1920 × 1440 with a 2250 px focal length and one radial distortion term. Each view has its own position in the image, its own tilt, and is turned by up to 45° in its plane.

Unless a table says otherwise, the lens blur is a Gaussian of 0.8 px, the noise is 2 gray levels, black prints at level 30 and white at 200, and the tilt is between 0 and 35°. A corner counts as wrong when it is more than 2 px from where it really is.

For the checkerboard, "classic" in the tables is `findChessboardCorners` followed by `cornerSubPix`, and "SB" is `findChessboardCornersSB`.

### Too small, too tilted

Share of the corners that were found, in percent, by marker size and tilt. A marker bit is the marker side divided by 8.

| Bit (px) | Square (px) | 0 to 5° | 20 to 30° | 40 to 50° | 55 to 65° |
|---|---|---|---|---|---|
| 1.5 | 17 | 0 | 0 | 0 | 0 |
| 2.0 | 22 | 2 | 0 | 0 | 0 |
| 2.5 | 28 | 81 | 63 | 21 | 1 |
| 3.0 | 33 | 100 | 98 | 78 | 29 |
| 4.0 | 44 | 100 | 100 | 99 | 67 |
| 5.5 | 61 | 100 | 100 | 100 | 85 |

The step is steep. Square-on, the board goes from nearly complete to nearly gone between 3 and 2 px per bit. Tilt moves the step: at 40 to 50° a 3 px bit behaves like a 2.5 px bit square-on.

The 100 at 3 px square-on is 5,380 of 5,400 corners, and 94 of the 100 views were complete. At 2.5 px only 14 views were complete.

A sharper lens helps a little. With 0.4 px of blur in place of 0.8 px, the corners found between 0 and 35° of tilt went from 70 % to 88 % at 2.5 px per bit and from 2 % to 14 % at 2 px.

AprilTag 36h11 tags, read with OpenCV's marker detector, stop at the same place: 0 % of the tags at 1.5 px per bit, 8 % at 2 px, 82 % at 2.5 px, 98 % at 3 px and 100 % at 4 px. ChArUco markers at the first four of those sizes: 0 %, 5 %, 80 % and 99 %.

**Fix:** move closer or use a larger board until the script prints at least 3 px per bit for the shortest side, 4 px if you tilt past 40°. The [target size guide](/calibacademy/calibration-target-size/) and the [FOV calculator](/tools/fov/) turn that into a board size.

### Settings that bring small markers back

Same views, four ways to run the detector. Corners found, in percent, tilt 0 to 35°. "2×" enlarges the image to twice its size with cubic interpolation first. "Refined" sets `tryRefineMarkers` in `CharucoParameters`.

| Bit (px) | Default | 2× | Refined | Relaxed |
|---|---|---|---|---|
| 2.5 | 68 | 91 | 91 | 99 |
| 2.0 | 2 | 5 | 12 | 48 |
| 1.5 | 0 | 0 | 0 | 0 |
| 1.2 | 0 | 0 | 0 | 0 |

The relaxed settings are these. None of the corners they added was wrong.

```python
import cv2

d = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250)
board = cv2.aruco.CharucoBoard((10, 7), 25.0, 18.0, d)

p = cv2.aruco.DetectorParameters()
p.minMarkerPerimeterRate = 0.01
p.adaptiveThreshWinSizeMin = 3
p.adaptiveThreshWinSizeMax = 43
p.adaptiveThreshWinSizeStep = 4
p.perspectiveRemovePixelPerCell = 10
p.perspectiveRemoveIgnoredMarginPerCell = 0.2
p.errorCorrectionRate = 0.8

detector = cv2.aruco.CharucoDetector(board)
detector.setDetectorParameters(p)
```

They work together, not one by one. At 2 px per bit the smaller perimeter limit alone gave 6 %, the threshold windows alone 2 %, the two cell settings alone 3 %, the error correction rate alone 4 %. All of them gave 48 %.

A dictionary with fewer bits on the same squares helps less than the bit count suggests. The columns are DICT_6X6_250, DICT_5X5_250 and DICT_4X4_250:

| Square | 6×6 | 5×5 | 4×4 |
|---|---|---|---|
| 20 px | 0 % | 0 % | 0 % |
| 24 px | 12 % | 27 % | 31 % |
| 28 px | 73 % | 78 % | 85 % |
| 34 px | 99 % | 97 % | 99 % |

At 24 px squares a 4×4 marker has bits of 2.9 px and a 6×6 marker bits of 2.2 px, yet most 4×4 corners were missing too. The marker as a whole has to be large enough, not only its bits.

### Blur

Corners found, in percent. The columns are the blur of the lens in pixels; the first row has 3 px bits, the second 5.5 px bits.

| Bit (px) | 0.8 | 1.5 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| 3.0 | 99 | 2 | 0 | 0 | 0 |
| 5.5 | 100 | 100 | 94 | 3 | 0 |

Counted in bits it is one rule: blur of about a third of a bit is fine (0.8 px on 3 px, 2 px on 5.5 px), blur of half a bit loses nearly everything (1.5 px on 3 px, 3 px on 5.5 px). Defocus, motion and a soft lens all count.

The checkerboard with 33 px squares was found by both detectors in all 100 views at 3 px of blur. With more blur it is still found, but look at where the corners land:

| Blur | Classic | SB |
|---|---|---|
| 3 px | 100 found, 0 with a corner off | 100 found, 0 off |
| 6 px | 100 found, 89 off | 100 found, 0 off |
| 9 px | 91 found, 90 off | 99 found, 0 off |
| 12 px | 78 found, 77 off | 94 found, 7 off |

"Off" means at least one corner of that view was more than 2 px from its true place. We refined with an 11 × 11 px window; a larger window may do better on a blurred image, and we did not test that.

**Fix:** refocus at the working distance, shorten the exposure and add light, hold the board still, and stop the lens down a step or two.

### Flat contrast

Here the print's black and white come out closer and closer together, around a middle gray, with nothing clipped. The noise stays at 2 gray levels.

| Black to white | Span | ChArUco corners | Classic | SB |
|---|---|---|---|---|
| 30 to 200 | 170 | 100 % | 100 of 100 | 100 of 100 |
| 100 to 140 | 40 | 100 % | 100 | 100 |
| 110 to 130 | 20 | 6 % | 100 | 100 |
| 115 to 125 | 10 | 0 % | 57 | 100 |
| 118 to 122 | 4 | 0 % | 0 | 100 |

The markers need a span of about 40 gray levels at this noise; the script prints the span. The checkerboard detectors go much further, and SB still found the board at a span of 4, with a corner off in 2 of the 100 views.

### Exposure

The same scene, exposed too little or too much. At ×1 black is at 30 and white at 200, so white starts to clip at about ×1.3. The checkerboard column is the number of views in which both detectors found the board.

| Factor | Black, white | ChArUco | Checkerboard |
|---|---|---|---|
| ×0.1 | 3, 20 | 0 % | 100 of 100 |
| ×0.2 | 6, 40 | 100 % | 100 |
| ×0.5 | 15, 100 | 100 % | 100 |
| ×1 | 30, 200 | 100 % | 100 |
| ×1.5 | 45, clipped | 100 % | 100 |
| ×2 | 60, clipped | 87 % | 100 |
| ×4 | 120, clipped | 0 % | 100 |
| ×7 | 210, clipped | 0 % | 100, see below |

Too dark costs almost nothing until the pattern sinks into the noise. Too bright costs early: once white clips, the bright areas spread into the dark bits and the markers stop decoding.

At ×7 both checkerboard detectors still report the board, with a corner off in all 100 views for the classic one and in 5 for SB.

**Fix:** lock auto-exposure and set it so that the script's "pixels at 255" line reads 0. Dark is safer than bright.

### A glare spot

A saturated disc with a soft edge, somewhere on the board. The board is at 4 px per bit, so a square is 44 px.

| Spot radius | ChArUco corners | Classic | SB |
|---|---|---|---|
| None | 100 % | 100 of 100 | 100 of 100 |
| 20 px | 91 % | 31, of which 25 with a corner off | 28, of which 18 off |
| 40 px | 81 % | 0 | 0 |
| 80 px | 58 % | 0 | 0 |
| 120 px | 34 % | 0 | 0 |

The ChArUco board loses the corners under and around the spot and keeps the rest. Of the 4,921 corners it returned with the 20 px spot, 9 were wrong.

The checkerboard is lost once the spot hides a corner. When it was still found with the small spot, most of those views had a corner in the wrong place.

**Fix:** move the light or the board until the reflection is off the pattern, light from two sides, and use a matte board.

### Off the image edge, and the white margin

With 40 to 80 % of the corners inside the image, the ChArUco detector returned 78 % of the corners that were inside, and 91 of the 100 views kept at least a third of the board. Neither checkerboard detector found the board in any of the 100 views.

The checkerboard also depends on what surrounds it:

| Around the checkerboard | Classic | SB |
|---|---|---|
| 10 mm white margin, dark background | 100 of 100 | 85 |
| No margin, dark background | 0 | 100 |
| No margin, gray background | 2 | 100 |

The classic detector needs the white margin. The SB detector does not, and missed 15 views when the margin was there against a dark background. If one of them fails on your board, try the other.

### How small can a checkerboard be?

| Square | Classic | SB |
|---|---|---|
| 6 px | 43 of 100, all 43 with a corner off | 69, 0 off |
| 8 px | 90, 2 off | 99, 1 off |
| 10 px | 97 | 100 |
| 12 px and larger | 100 | 100 |

A plain checkerboard is found at a third of the size the ChArUco board needs. That is its strength, next to the two things it cannot do: be partly hidden, and tell you which corner is which.

One more thing about the classic detector. On one full 1920 × 1440 frame it could not read, `findChessboardCorners` took 75 s to return false. On the part of the frame around the board it took 0.1 s, and `findChessboardCornersSB` took 0.3 s on the full frame.

## 3. The board description is wrong

These failures look the same on every image, so lighting will not help. Each line is one sharp, square-on view of the 10 × 7 board, and what the detector returned when it was told something else.

| The detector is told | Markers | Corners |
|---|---|---|
| 10 × 7, DICT_6X6_250, as printed | 35 | 54 |
| DICT_6X6_1000 or DICT_6X6_50 | 35 | 54 |
| DICT_5X5_250 or DICT_7X7_250 | 0 | 0 |
| DICT_4X4_250 | 1 | 0 |
| (7, 10): columns and rows swapped | 35 | 0 |
| 9 × 7 or 11 × 7: wrong column count | 35 | 0 |
| 10 × 6: one row too few | 35 | 45 |
| 10 × 8: one row too many | 35 | 54 |
| Square 30 mm, or marker 15 mm | 35 | 54 |
| The image is mirrored | 0 | 0 |
| The image is inverted | 0 | 0 |
| Inverted, with `detectInvertedMarker = True` | 35 | 54 |
| The print has a 2-bit marker border | 0 | 0 |
| 2-bit border, with `markerBorderBits = 2` | 35 | 54 |
| 10 × 8 print in the old layout, detector not told | 40 | 0 |
| The same, with `setLegacyPattern(True)` | 40 | 63 |
| 10 × 8 print in the current layout, `setLegacyPattern(True)` | 40 | 0 |
| 10 × 7 print in the old layout, detector not told | 35 | 54 |

The same script on OpenCV 4.8.0 gave the same counts, except 0 markers in the DICT_4X4_250 line. That single marker is a false reading.

### The wrong dictionary

A dictionary with another bit count decodes nothing. A dictionary of the same family works, larger or smaller, as long as it holds the IDs on the board: the first markers are shared. If you do not know what was printed, try them all:

```python
import sys
import cv2

def sweep(gray):
    hits = []
    for name in sorted(n for n in dir(cv2.aruco) if n.startswith("DICT_")):
        d = cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, name))
        _, ids, _ = cv2.aruco.ArucoDetector(d).detectMarkers(gray)
        if ids is not None and len(ids) >= 4:
            ids = sorted(int(i) for i in ids.ravel())
            hits.append((name, len(ids), ids[0], ids[-1]))
            print(f"{name}: {len(ids)} markers, ids {ids[0]} to {ids[-1]}")
    if not hits:
        print("no dictionary decodes four markers or more")
    return hits

if __name__ == "__main__":
    sweep(cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE))
```

On the test view it prints:

```text
DICT_6X6_100: 35 markers, ids 0 to 34
DICT_6X6_1000: 35 markers, ids 0 to 34
DICT_6X6_250: 35 markers, ids 0 to 34
DICT_6X6_50: 35 markers, ids 0 to 34
```

That narrows it to the family. Boards from the [ChArUco generator](/tools/generator/charuco/) state the dictionary in the file name and in the exported `.opencv.json`.

### Columns, rows and their order

`CharucoBoard` takes `(columns, rows)`. With the two swapped, or the column count off by one, every marker still decodes, because its ID is valid. The detector then finds those IDs in places the description does not allow and returns no corners at all.

The row count is forgiving. One row too many changes nothing, and one row too few returns the corners of the rows it knows.

Square and marker sizes do not affect detection. If detection is fine and every calibrated distance is off by the same factor, look there.

### The old layout

OpenCV 4.6 changed which squares carry the markers. On a board with an even number of rows the two layouts differ; on a board with an odd number they are the same, which is why this comes and goes between board sizes. The sign is every marker found and no corner.

```python
import sys
import cv2

d = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250)
gray = cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE)
for legacy in (False, True):
    board = cv2.aruco.CharucoBoard((10, 8), 25.0, 18.0, d)
    board.setLegacyPattern(legacy)
    _, ch_ids, _, mk_ids = cv2.aruco.CharucoDetector(board).detectBoard(gray)
    print(f"legacy={legacy}: markers {0 if mk_ids is None else len(mk_ids)}"
          f"  corners {0 if ch_ids is None else len(ch_ids)}")
```

The flag cuts both ways: set on a board drawn in the current layout, it also returns no corners. Write the right value next to the board file.

### Border, mirrored and inverted images

Markers printed with a two-bit black border need `markerBorderBits = 2`. A mirrored image decodes nothing; flip it back with `cv2.flip(img, 1)`. White markers on black need `detectInvertedMarker = True`. All three are in the table above.

## 4. Checkerboard checks

The pattern size is the number of **inner corners**, `(columns − 1, rows − 1)` for a board counted in squares: `(9, 6)` for the 10 × 7 board.

A checkerboard with an even number of squares both ways looks the same turned by 180°, so the corner order can flip between frames. Use one odd and one even count, such as 10 × 7 or the 9 × 6 default of the [checkerboard generator](/tools/generator/checkerboard/).

Run both detectors when one fails. From the tables above: the classic one needs the white margin and is slow to give up; the SB one copes without a margin, with less contrast and with more blur. Neither copes with a hidden corner.

## 5. AprilGrid checks

Kalibr's AprilGrid uses AprilTag 36h11 tags, 8 bits across with the border, and the size limits above apply: plan for 3 px per bit or more. Kalibr has its own tag detector, which we did not run; the numbers here are OpenCV's detector on the same tags.

Check the YAML against the print: `tagCols` and `tagRows` count tags, `tagSize` is the tag edge in meters, and `tagSpacing` is the gap between tags divided by the tag size. The [Kalibr guide](/calibacademy/kalibr-camera-imu-calibration/) covers the file.

For a quick look at an AprilGrid image, run the dictionary script above; `DICT_APRILTAG_36h11` should decode every tag you can see.

## 6. Before you calibrate

Run the script on every image and look at three numbers:

- the shortest marker side, in px per bit: 3 or more, 4 if the board is tilted past 40°;
- pixels at 255: none;
- the span between dark and bright: 40 gray levels or more.

Views with few corners are not wrong, only thin. In this test a returned corner was almost never in the wrong place, so there is no need to throw away a view because part of the board is missing.

The browser [detection check](/tools/check/) reads the markers of a ChArUco, ArUco or AprilGrid board in a photo with OpenCV, without uploading it, and the [quality analyzer](/tools/quality/) flags blur and exposure across a whole set.

## What we got wrong

The first version of this page gave one number per condition, each from a single square-on view. With 100 varied views per row, several of its statements do not hold.

- **"All corners are found down to about 2 px per bit."** At 2 px per bit 2 % were found square-on. It takes 3 px for a nearly complete board, and 4 px to keep it through 50° of tilt.
- **"Relaxed settings and upscaling recover nothing."** True at 1.5 px per bit and below. At 2.5 px they took the corners found from 68 % to 99 % and 91 %.
- **"Use a dictionary with fewer bits."** On 24 px squares, 4×4 markers gave 31 % of the corners where 6×6 gave 12 %. Better, and still mostly missing.
- **"17 gray levels of span still gave 50 of 54 corners."** With 2 gray levels of noise, a span of 20 gave 6 % of the corners. A span of 40 was enough.
- **"The board is still complete at 60° with 5.4 px bits."** At 55 to 65° and 5.5 px bits, 85 % of the corners were found and 73 of 100 views were complete.
- **"32 of 36 AprilTags at 2 px per bit."** 8 % of the tags at 2 px per bit; 82 % at 2.5 px.
- **"An underexposed image returns no corners."** Five times too dark returned all of them. Too bright is the costly side.
- **"The classic detector copes with glare the SB detector rejects."** Neither found the board once a 40 px spot was on it.

## What this test is not

- **Not real images.** The blur is a Gaussian, the noise is even, and the print has no gloss, no curl and no shadow across it. Real limits will be somewhat worse.
- **One camera size.** The image is 1920 × 1440. The detector's smallest accepted marker is set as a share of the image size, so a much larger or smaller image moves the limits in px per bit.
- **Clean surroundings.** The board sits on plain gray. We did not check whether the relaxed settings read markers that are not there in a cluttered scene.
- **One thing at a time.** Each table changes one factor. Small and blurred and tilted together is worse than any row here.
- **OpenCV's detectors only.** Kalibr, MATLAB and other tools read the same patterns with their own code and have their own limits.
- **The checkerboard detectors saw a crop.** To keep the run short they were given the part of the image around the board, with a 60 px margin.

## Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| No markers, no corners, the image looks fine | Wrong dictionary family, border width, or a mirrored image | Run the dictionary script; set `markerBorderBits`; flip the image |
| Most markers, no corners | Column count, (columns, rows) order, or the old layout | Check the description; try `setLegacyPattern(True)` |
| More markers than the board has | The description has too few columns or rows | Count the squares on the print |
| Corners vanish in tilted views only | Bits under 3 to 4 px | Larger markers or less tilt |
| Corners vanish in some frames of a sequence | Motion blur, or exposure that clips white | Lock exposure and focus; hold the board still |
| Markers at 2 to 2.5 px per bit | Too small for the default settings | The relaxed settings above, or move closer |
| Checkerboard lost, ChArUco on the same view fine | The board touches the image edge, or glare | Use ChArUco for edge views; move the light |
| Checkerboard found by one detector only | White margin (classic needs it) or low contrast | Use the one that finds it and look at the drawn corners |
| `findChessboardCorners` hangs for a minute | It is giving up on a large frame | Crop to the board, or use `findChessboardCornersSB` |
| Detection fine, every distance off by one factor | Square size entered wrong | Measure the print |

## Next steps

- [Camera calibration with OpenCV](/calibacademy/opencv-camera-calibration/): the full pipeline once every frame detects.

- [How big should your target be?](/calibacademy/calibration-target-size/): turn the pixels per bit into a board size.

- [ChArUco vs checkerboard vs AprilGrid](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/): what the trade-offs above mean for the pattern you pick.

- Several boards in one scene: [give each board its own marker IDs](/calibacademy/multi-board-marker-ids/) so the detector cannot confuse them.
