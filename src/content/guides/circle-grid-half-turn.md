---
title: "Circle grids: which corner is point 0?"
description: "cv2.findCirclesGrid numbers a symmetric grid from the image's top-left corner and an even-row asymmetric grid from the wrong row. Measured on rendered boards."
date: 2026-12-21
updated: 2026-12-21
readingTime: "9 min"
keyRule: "A symmetric circle grid is numbered from whichever of its four corners is nearest the top-left of the image, so the numbering changes every quarter turn of the board. Every one of those numberings is still a pose of the flat board, so one camera calibrates fine; a pair whose cameras number the board from different corners does not. An asymmetric grid with an odd number of rows is numbered the same way in every view. One with an even number of rows is numbered from the offset row in half the views, including the upright ones, and that numbering is not a pose: the RMS goes to 30 px and the focal length is wrong by half."
related: ["calibration-software-target-compatibility", "charuco-vs-checkerboard-vs-aprilgrid", "circle-grid-center-bias", "stereo-camera-calibration", "opencv-camera-calibration", "corner-detection-troubleshooting", "hand-eye-calibration-opencv"]
products: ["circlegrid-composite", "multi-camera-target"]
sampleFiles: []
faq:
  - q: "Why does my stereo calibration fail with a symmetric circle grid when each camera calibrates fine on its own?"
    a: "cv2.findCirclesGrid numbers a symmetric grid from the corner nearest the image's top-left. If the right camera is mounted turned, or the board is rolled near 45° so that perspective tips the choice, the two cameras number the board from different corners. Each view still solves to a valid pose of the flat board, so calibrateCamera is unaffected, but stereoCalibrate is told that point 0 is the same physical circle in both images and it is not. In our test one upside-down camera put the baseline 3.2 m off; two bad pairs out of 40 cost 3.6 mm and 0.3°."
  - q: "Does the numbering of a symmetric circle grid matter for a single camera?"
    a: "Not for the intrinsics. Over a full turn of the board our 7 × 5 grid came back in four different orders, 18 views each, and calibrateCamera gave an RMS of 0.015 px and the true focal length to 0.1 px with all of them mixed. It does matter for anything that uses the board's pose: hand-eye calibration, a camera-to-robot or camera-to-world transform, or several cameras solved against the same board. There the board frame flips between views without any sign in the reprojection error."
  - q: "Why does an asymmetric circle grid with an even number of rows give a huge reprojection error?"
    a: "With an even number of rows the first and last rows have different offsets, and the detector may start from the offset row and number it as the straight one. The result is not a rotation of the board: rows are swapped in pairs. Our 4 × 10 grid was numbered that way in 35 of 72 views, including every upright view, and calibrateCamera returned an RMS of 33 px with a focal length of 1649 px instead of 1000. A 4 × 11 grid, with an odd number of rows, was numbered the same way in all 72 views."
  - q: "How do I tell which numbering cv2.findCirclesGrid used?"
    a: "Fit a homography from the pattern's object points to the detected points under each candidate numbering and compare the residuals. On our rendered boards the correct numbering of an asymmetric grid fit to 0.6 px or better and the pair-swapped one to no better than 36 px, so the test is unambiguous. For a symmetric grid every rigid numbering fits equally well; the geometry cannot tell them apart, and you have to log the direction of the first row in the image, or tell the script how the cameras are mounted, as check_grid_order.py does."
  - q: "Which circle grid should I order for a stereo or multi-camera rig?"
    a: "An asymmetric grid with an odd number of rows, for example 4 × 11. It is the only layout in the test that every camera numbered the same way from every angle, upside down included, so the pairs went into stereoCalibrate without any reordering. A symmetric grid works if every camera is mounted the same way up and the board is never rolled past about 35°, and you check the pairs; a square symmetric grid also flips at 90°, so keep it off the list for pairs."
---

We rendered five circle grids through one invented lens, turned the board through a full circle, five degrees at a time, and asked which circle `cv2.findCirclesGrid` called point 0 in each view. Then we calibrated one camera, and a pair, from the points exactly as they came back.

The numbering is what the detector hands to `calibrateCamera` and `stereoCalibrate` as the correspondence between the board and the image. When it changes from view to view, or between the two cameras of a pair, the error it causes shows up in some results and not in others.

![Which corner the detector numbered first as five circle grids turn through 360°. Symmetric grids change corner every quarter turn; 4 × 11 never changes; 4 × 10 and 5 × 8 are numbered from the offset row, not a pose, for about half the turn.](../../assets/guides/circle-grid-half-turn-numbering.svg)

All of it is simulation; the last section says what that leaves out.

For what each calibration program expects of a circle grid, see the [compatibility guide](/calibacademy/calibration-software-target-compatibility/); for the choice between circles and corners, the [pattern comparison](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/).

## The short answer

- **Symmetric grid.** Point 0 is the board corner nearest the top-left of the image, in 69 of 72 views for the 7 × 5 grid. Roll the board past about 45° and the numbering starts from the next corner. The grid came back in four different orders over the turn, eight for a square grid.
- **Every one of those orders is a pose.** A flat board turned, or turned over, is still a valid pose, so a single camera calibrates correctly from any mix of them. Only the board frame flips, which matters for stereo, hand-eye and anything else that uses `rvec` and `tvec`.
- **Asymmetric grid, odd number of rows.** One numbering, 72 of 72 views, upside down included. The only grid in the test that a pair of cameras could use without reordering.
- **Asymmetric grid, even number of rows.** Numbered from the offset row in 35 of 72 views, among them every view with the board upright. That order is not a pose of the board: 33 px of RMS and a focal length of 1649 px instead of 1000 from a single camera.
- **Two cameras.** A right camera mounted upside down made every pair disagree on a symmetric grid: a baseline of 3.2 m instead of 100 mm. Two disagreeing pairs out of 40, from a board rolled near 45°, cost 3.6 mm and 0.3°. Reordering the right view to match the left fixed every case.

## The test

One camera: 1280 × 960, a focal length of 1000 px, two radial and two tangential distortion terms.

Five grids, each 140 to 200 mm across: symmetric 7 × 5 and 6 × 6 at a 30 mm pitch, asymmetric 4 × 11, 4 × 10 and 5 × 8 at a 20 mm pitch, written the way `findCirclesGrid` takes them, circles per row first.

Each view is rendered pixel by pixel: every pixel is undistorted once, its ray is cut with the board plane and the pattern is sampled at nine points per pixel, then blurred by 0.8 px with 2 gray levels of noise. The board is 450 to 750 mm away and tilted up to 25°, with the whole grid in the image.

For one camera, 72 views per grid with the board rolled 0, 5, 10 ... 355° about the optical axis.

Each detection is compared point by point with the true image of the object points under every numbering the lattice allows, and named: the canonical order, the board turned, the board mirrored, or rows swapped in pairs.

For two cameras, the right one has the same lens 100 mm to the right, toed in by 1°.

40 pairs per grid in three conditions: both cameras the same way up with the board rolled within ±20°; the same with the board rolled 35 to 55°; and the right camera mounted upside down with the board within ±20°.

`cv2.calibrateCamera` runs on all 72 views with OpenCV's object points, as a user would pass them. `cv2.stereoCalibrate` runs with the intrinsics fixed at the truth, so that only the numbering can move the result. Both then run again after the numbering has been corrected by the script at the end.

## How the detector numbers a grid

| Grid | Different orders seen | Numbered from the first corner | Another corner, still a pose | Not a pose |
|---|---|---|---|---|
| 7 × 5 symmetric | 4 | 18 | 54 | 0 |
| 6 × 6 symmetric | 4 | 18 | 54 | 0 |
| 4 × 11 asymmetric | 1 | 72 | 0 | 0 |
| 4 × 10 asymmetric | 4 | 19 | 18 | 35 |
| 5 × 8 asymmetric | 4 | 18 | 17 | 37 |

Views out of 72, the board rolled through a full turn in 5° steps.

For a symmetric grid the detector starts from whichever of the board's four corners is nearest the top-left of the image and runs along the direction you gave as the row.

With the board upright that is the canonical order; roll it past about 45° and the starting corner moves on. The 7 × 5 grid changed order at 50°, 140°, 230° and 320°.

A grid turned by half a turn is the same set of circles, and so is a grid mirrored, because a flat board mirrored is the board seen from behind.

Each of the four orders is therefore a rigid pose of the board, and `solvePnP` solved every one of the 72 views to 0.02 px or better with the canonical object points. Nothing in a single view says which corner was chosen.

The asymmetric grid with 11 rows has no such symmetry: its first and last rows both start at the left edge, and the detector found the same corner in all 72 views, including the ones where the board was upside down.

With 10 or 8 rows the first row starts at the edge and the last row is offset by half a pitch.

Seen from the far end the grid looks like an asymmetric grid that starts with an offset row, and the detector numbered it that way in about half the views: rows 0 and 1 swapped, 2 and 3 swapped, and so on, sometimes with the whole board turned as well.

That order is not a pose. The object point for row 0 lands on the circle of row 1, 20 mm away in two directions at once, and no rotation of the board explains it.

It happened in every view with the board within 40° of upright, 35 of 72 in all; the detector returned a pose only with the board rolled roughly a quarter turn either way.

## One camera

| Grid and numbering | RMS | Focal length | Largest per-view RMS |
|---|---|---|---|
| 7 × 5 symmetric, as detected | 0.015 px | 1000.0 px | 0.02 px |
| 6 × 6 symmetric, as detected | 0.015 px | 1000.0 px | 0.02 px |
| 4 × 11 asymmetric, as detected | 0.016 px | 1000.0 px | 0.02 px |
| 4 × 10 asymmetric, as detected | 32.8 px | 1648.5 px | 57.3 px |
| 5 × 8 asymmetric, as detected | 33.1 px | 1748.2 px | 57.5 px |
| 4 × 10 asymmetric, relabeled | 0.016 px | 999.9 px | 0.02 px |
| 5 × 8 asymmetric, relabeled | 0.016 px | 999.9 px | 0.02 px |

`cv2.calibrateCamera` on all 72 views of each grid; the true focal length is 1000 px.

The symmetric grids calibrate correctly with four numberings mixed through the session, because every numbering is a pose and `calibrateCamera` solves a pose per view.

The intrinsics do not know which corner the detector picked. The poses do: in 54 of 72 views the board frame points another way than the one you drew.

The even-row grids fail loudly. The views numbered from the offset row cannot be fit by any pose, so their per-view RMS is 36 to 58 px, the overall RMS is 33 px and the focal length comes out 65 to 75 % long.

This is the failure the [pattern comparison](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/) met with its first 10-row grid.

Relabeled by the homography test below, the same detections give the same result as the odd-row grid: 0.016 px and a focal length within 0.2 px.

## Two cameras

| Rig | Grid | Pairs numbered alike | Baseline error | Rotation error | RMS | After reordering |
|---|---|---|---|---|---|---|
| Same way up, board within ±20° | 7 × 5 symmetric | 40 of 40 | <0.01 mm | <0.001° | 0.02 px | <0.01 mm |
| Same way up, board within ±20° | 4 × 11 asymmetric | 40 of 40 | 0.01 mm | <0.001° | 0.02 px | 0.01 mm |
| Same way up, board within ±20° | 4 × 10 asymmetric | 40 of 40 | 6.15 mm | 0.912° | 42.34 px | <0.01 mm |
| Same way up, board at 35 to 55° | 7 × 5 symmetric | 38 of 40 | 3.62 mm | 0.335° | 13.54 px | <0.01 mm |
| Same way up, board at 35 to 55° | 6 × 6 symmetric | 34 of 40 | 98.46 mm | 8.969° | 29.24 px | <0.01 mm |
| Same way up, board at 35 to 55° | 4 × 11 asymmetric | 40 of 40 | <0.01 mm | <0.001° | 0.02 px | <0.01 mm |
| Right camera upside down | 7 × 5 symmetric | 0 of 40 | 3236.98 mm | 16.601° | 113.70 px | <0.01 mm |
| Right camera upside down | 6 × 6 symmetric | 0 of 40 | 1206.25 mm | 24.145° | 107.01 px | <0.01 mm |
| Right camera upside down | 4 × 11 asymmetric | 40 of 40 | <0.01 mm | <0.001° | 0.02 px | <0.01 mm |
| Right camera upside down | 4 × 10 asymmetric | 0 of 40 | 1436.66 mm | 126.941° | 85.75 px | 0.01 mm |

`cv2.stereoCalibrate` with the intrinsics fixed at the truth, 40 pairs, baseline 100 mm. Baseline error is the distance between the solved and the true right-camera position; the last column is the baseline error after `check_grid_order.py` has reordered the right view.

With both cameras the same way up and the board held within ±20° of upright, the symmetric grids are safe: both cameras pick the same corner in all 40 pairs, and the baseline comes out within 0.01 mm.

The 4 × 10 grid agrees with itself too, but on an order that is not a pose, and the baseline is 6 mm short.

Roll the board to where the detector changes corner and the two cameras no longer have to agree. Perspective differs slightly between them, so on 2 of 40 pairs one camera tipped over the 45° boundary and the other did not.

Those two pairs cost 3.6 mm of baseline and 0.3° of rotation, and raised the RMS to 13.5 px.

The square 6 × 6 grid has a boundary every 90° and three ways to be wrong; 6 of 40 pairs disagreed and the baseline came out 155 mm.

A right camera mounted upside down sees the board upside down, picks its own top-left corner, and disagrees with the left camera in every pair.

On the symmetric grids `stereoCalibrate` returned a baseline of 3.2 m and 1.3 m with an RMS over 100 px. The 4 × 11 grid did not care: 40 of 40 alike, baseline within 0.01 mm.

After reordering, every case in the table is back to within 0.01 mm and 0.001°, including the upside-down camera. The fix is a permutation of the points, nothing more; what it needs is to know which permutation, and for a symmetric grid the images alone cannot tell you.

## A check you can run

`check_grid_order.py` from our repository detects a folder of images, or two folders as pairs, and prints three things per image: how well OpenCV's own numbering fits a plane, which candidate numbering fits best, and the direction of the first row in the image.

The homography test behind it:

```python
import numpy as np, cv2

def candidate_labelings(cols, rows, asym):
    idx = np.arange(cols * rows).reshape(rows, cols)
    out = {'canonical': idx.ravel(), 'rot180': idx[::-1, ::-1].ravel()}
    if not asym:
        out['mirror_x'] = idx[:, ::-1].ravel(); out['mirror_y'] = idx[::-1, :].ravel()
    if asym and rows % 2 == 0:
        sw = idx.reshape(rows // 2, 2, cols)[:, ::-1, :].reshape(rows, cols)
        out['rows_swapped'] = sw.ravel(); out['rows_swapped_rot180'] = sw[::-1, ::-1].ravel()
    return out

def object_xy(cols, rows, asym):
    if asym:
        return np.array([[2 * j + i % 2, i] for i in range(rows) for j in range(cols)], np.float32)
    return np.array([[j, i] for i in range(rows) for j in range(cols)], np.float32)

def best_labeling(pts, cols, rows, asym):
    """pts: the (cols * rows, 2) array findCirclesGrid returned. Returns the name of the numbering
    whose planar fit is best, the fit of OpenCV's own numbering in px, and the permutation."""
    obj = object_xy(cols, rows, asym)
    fits = {}
    for name, perm in candidate_labelings(cols, rows, asym).items():
        Hm, _ = cv2.findHomography(obj[perm], pts, 0)
        p = cv2.perspectiveTransform(obj[perm].reshape(-1, 1, 2), Hm).reshape(-1, 2)
        fits[name] = float(np.sqrt(((p - pts) ** 2).sum(1).mean()))
    best = min(fits, key=fits.get)
    if fits['canonical'] <= fits[best] + 0.05:
        best = 'canonical'   # a tie: every rigid numbering of a symmetric grid fits the same
    return best, fits['canonical'], candidate_labelings(cols, rows, asym)[best]
```

On a distorted lens the plane fit is not zero even for the right numbering, up to 0.6 px on our rendered boards, because a homography has no distortion terms. The wrong numbering of an even-row grid fit to 36 px at best, so a threshold of a few pixels separates them with room to spare.

Run on eight views of the 4 × 10 grid held upright:

```text
OpenCV 4.14.0, grid 4 x 10, asymmetric  (even number of rows: the detector can number it from the offset row)
image         found  OpenCV order fits  best labeling   first row points  
view01.png    yes    36.34              rows_swapped    169               
view02.png    yes    41.02              rows_swapped    -160              
view03.png    yes    38.51              rows_swapped    -177              
view04.png    yes    39.12              rows_swapped    177               
view05.png    yes    41.09              rows_swapped    -161              
view06.png    yes    49.28              rows_swapped    166               
view07.png    yes    45.77              rows_swapped    166               
view08.png    yes    37.89              rows_swapped    -165              
labelings: {'rows_swapped': 8}
```

To reorder the points, apply the inverse of the permutation: `pts_fixed = pts[np.argsort(perm)]`, then pass `pts_fixed` to the calibration with the canonical object points.

For a symmetric grid the fit is the same under every numbering, so the script cannot tell a turned board from an upright one.

What it can do for a pair is compare the direction of the first row in the two images, given how the right camera is mounted. Eight pairs of the 7 × 5 grid, right camera upside down:

```text
OpenCV 4.14.0, grid 7 x 5, symmetric
image         found  OpenCV order fits  best labeling   first row points  pair
pair01.png    yes    0.21               canonical       -21               other corner: reorder right
pair02.png    yes    0.14               canonical       0                 other corner: reorder right
pair03.png    yes    0.23               canonical       -2                other corner: reorder right
pair04.png    yes    0.16               canonical       -8                other corner: reorder right
pair05.png    yes    0.24               canonical       -9                other corner: reorder right
pair06.png    yes    0.20               canonical       11                other corner: reorder right
pair07.png    yes    0.17               canonical       -8                other corner: reorder right
pair08.png    yes    0.23               canonical       3                 other corner: reorder right
labelings: {'canonical': 8} | pairs numbered from different corners: 8 of 8
```

Run without `--mount-deg 180` the same pairs read "numbered alike", because in image terms they are.

The script's `align_to_left` picks, among the rigid numberings of the right view, the one whose first row and first column point the way they do in the left image plus the mount angle. That is the reordering used in the table above.

## What we expected and did not find

- **That a symmetric grid would hurt a single camera.** It did not. Four numberings mixed through 72 views gave the same intrinsics as one numbering, to 0.1 px of focal length.
- **That an even-row asymmetric grid would be wrong only when turned.** The opposite: it was wrong in every upright view and right only with the board rolled 45 to 125°.
- **That cameras the same way up would always agree on a symmetric grid.** They did within ±20° of roll; near 45° perspective alone separated them on 2 pairs of 40, enough for 3.6 mm of baseline.
- **That `stereoCalibrate` would take the upside-down camera once the numbering was fixed.** Its starting guess averages the per-view rotations and that average failed for a half-turn rig on one run of 12 pairs even with correct points, so for that rig we turned the right image points half a turn first and turned the result back.

## What to do

- For one camera and the intrinsics only, any of the grids with the numbering corrected is fine; a symmetric grid is fine as it comes.
- For a pair, several cameras, hand-eye or any use of the board's pose, use an asymmetric grid with an odd number of rows. It was numbered from the same corner in every view and every camera, upside down included.
- If the asymmetric grid you have has an even number of rows, run the homography test on every detection and reorder the points, or expect half the views to be wrong, the upright ones first.
- If you must use a symmetric grid for a pair, mount both cameras the same way up, keep the board within about 35° of upright, and check every pair with the row-direction test. Keep square grids off the list; they add a flip at 90°.
- A per-view RMS of tens of pixels on some views and 0.02 px on others is the signature of a numbering that is not a pose. A low RMS everywhere says nothing about which corner was chosen.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, one invented lens with moderate distortion. The detector's corner rule was read from its behavior on these images, not from its source, and a real image with a tilted board near the 45° boundary may tip either way.
- **One detector.** `cv2.findCirclesGrid` on OpenCV 4.14 with its default blob detector and without `CALIB_CB_CLUSTERING`. Other programs number a grid by their own rules; the [compatibility guide](/calibacademy/calibration-software-target-compatibility/) lists what we found for each.
- **Five layouts.** Two symmetric and three asymmetric grids of 40 to 44 circles. Larger grids change nothing about the symmetry, but we did not run them.
- **One rig.** 100 mm of baseline with 1° of toe-in, and one mount angle for the turned camera. A camera mounted at 90° to the other behaves like the upside-down one on a square symmetric grid and like the upright one on a rectangular grid, in principle; we did not render it.
- **Intrinsics fixed in the stereo step.** So that the numbering alone moves the result. With intrinsics free the wrong numbering would move them too.

The scripts and the saved results are in our repository under `docs/content/experiments/circle-grid-half-turn/`.
