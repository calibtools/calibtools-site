---
title: "ChArUco corners: refine with cornerSubPix?"
description: "Not on the raw image. Paint the markers white, then refine in a 21 × 21 window: rendered ChArUco corners went from 0.05 to 0.024 px, as good as a checkerboard."
date: 2026-12-30
updated: 2026-12-30
readingTime: "9 min"
keyRule: "Do not run cornerSubPix on the raw image after the ChArUco detector. The detector already refines each corner in a window that stops short of the nearest marker, which is why its corners on a board with 0.73 markers per square came out at 0.050 px against 0.023 for a checkerboard in our rendered test. A second pass in a larger window pulls the corners toward the markers, 0.24 px at 0.73 and 0.54 at 0.83. Paint the detected markers white first, then refine in a 21 × 21 window: 0.024 px for every marker size, the same as the checkerboard. If you change nothing else, set cornerRefinementMinAccuracy to 0.001; the default 0.1 stops the detector's own refinement early."
related: ["checkerboard-vs-charuco-out-of-focus", "charuco-vs-checkerboard-vs-aprilgrid", "corner-detection-troubleshooting", "reprojection-error", "opencv-camera-calibration", "calibration-target-size", "how-many-calibration-images", "cornersubpix-window-size"]
products: ["charuco-aluminum", "charuco-ceramic"]
sampleFiles: []
faq:
  - q: "Should I run cornerSubPix after cv2.aruco.CharucoDetector?"
    a: "Not on the raw image. The detector already runs cornerSubPix on every chessboard corner, in a window it shrinks to stay clear of the nearest marker. A second pass in a larger window sees the marker and pulls the corner toward it: 0.24 px off at 0.73 markers per square and 0.54 at 0.83 in our rendered test. Paint the detected markers white first, then refine; or leave the detector's corners alone."
  - q: "Why are ChArUco corners less accurate than checkerboard corners?"
    a: "Because of the window. A checkerboard corner can be refined in a 21 × 21 window; a ChArUco corner only in one that stops 2 px short of the nearest marker corner, so 11 × 11 at 0.73 markers per square on 41 px squares and 5 × 5 at 0.83. Smaller windows average less noise. With the markers painted out and the same 21 × 21 window the ChArUco corners were as accurate as the checkerboard's, 0.024 against 0.023 px."
  - q: "Does the marker size change the corner accuracy?"
    a: "Yes, through that window. On 41 px squares the detector's corners were 0.033 px off at 0.50 markers per square, 0.053 at 0.60, 0.050 at 0.73 and 0.056 at 0.83, and the worst corner at 0.83 was 1.5 px. After painting out the markers all four were 0.023 to 0.028 px. Smaller markers also mean fewer pixels per bit, so they stop being read sooner at distance or out of focus."
  - q: "What does cornerRefinementMinAccuracy do for ChArUco boards?"
    a: "It is the stopping criterion of the detector's own cornerSubPix, 0.1 px by default. Setting it to 0.001 took the corner error from 0.053 to 0.037 px at 0.60 markers per square and from 0.050 to 0.036 at 0.73 in our test, without any second pass. It does not widen the window, so at 0.83 it changed little."
  - q: "Does a more accurate corner change the calibration?"
    a: "In our rendered test, yes, by about as much as the corners improved. With 20 views the worst pixel of the camera model was 0.63 px off for the detector's corners at 0.73 markers per square and 0.24 px after painting out the markers and refining in 21 × 21; at 0.83, 0.66 and 0.23. A second pass on the raw image in 21 × 21 put the model 2.1 and 4.5 px off. Views, tilt and coverage still move the model more than the corner does."
---

The ChArUco detector in OpenCV hands back corners that are good to a few hundredths of a pixel, and a plain checkerboard read with a 21 × 21 refinement window is better still. A common fix is to run `cv2.cornerSubPix` on the ChArUco corners afterwards. On the raw image that makes them worse.

We rendered four ChArUco boards that differ only in marker size and read them with `cv2.aruco.CharucoDetector` as it comes, with its refinement tightened, with a second `cornerSubPix` pass in three window sizes, and with the markers painted white before that pass.

Then we compared every corner with where it truly was, and calibrated from each set.

![ChArUco corner error at 0.50 to 0.83 markers per square. Detector: 0.033, 0.053, 0.050, 0.056 px. Second cornerSubPix, 21 × 21: 0.033, 0.063, 0.239, 0.541. Markers painted out, then 21 × 21: 0.023 to 0.028. Checkerboard, same window: 0.023.](../../assets/guides/charuco-refine-corner-error.svg)

All of it is simulation with a flat board and even light; the last section says what that leaves out. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the procedure this guide assumes.

The question came out of the [defocus guide](/calibacademy/checkerboard-vs-charuco-out-of-focus/), where the sharp ChArUco corners were twice as far from the truth as the checkerboard's on the same geometry.

## The short answer

- Do not run `cornerSubPix` on the raw image after the detector. In a 21 × 21 window the corners moved 0.24 px toward the markers at 0.73 markers per square and 0.54 px at 0.83; an 11 × 11 window helped up to 0.73 and hurt at 0.83.
- The detector's corners are already refined. Their error, 0.033 to 0.056 px on 41 px squares, is set by the window it allows itself: as wide as the gap to the nearest marker corner, less 2 px, and never more than 10 px each way.
- Paint the detected markers white, then refine in a 21 × 21 window. The corners came to 0.023 to 0.028 px for all four marker sizes, the checkerboard figure with the same window, and the worst corner dropped from 1.5 to 0.24 px at 0.83.
- The cheap change is `cornerRefinementMinAccuracy = 0.001`. The default 0.1 px stops the detector's own refinement early; tightening it took 0.053 to 0.037 px at 0.60 and 0.050 to 0.036 at 0.73.
- The calibration follows the corner. With 20 views the worst pixel of the model went from 0.63 to 0.24 px at 0.73 markers per square and from 0.66 to 0.23 at 0.83; the raw 21 × 21 pass put it 2.1 and 4.5 px off.

## What the detector does with a corner

`CharucoDetector.detectBoard` finds the markers, fits a homography from them, projects the chessboard corners through it, and then refines each projected corner with `cornerSubPix`. That is in `charuco_detector.cpp` of OpenCV 4.x.

The window it uses is not fixed. For each corner it measures the distance to the nearest corner of the nearest detected marker, subtracts 2 px, and uses that as the half-width, between 1 and 10. The comment in the source says why: to avoid erroneous displacements to marker corners.

The stopping criterion is the one meant for marker corners: `cornerRefinementMaxIterations`, 30, and `cornerRefinementMinAccuracy`, 0.1 px. `cornerSubPix` stops when a step is under that figure, so a tenth of a pixel is where it stops caring.

For a square of s pixels and a marker ratio m, the gap from the chessboard corner to the marker corner is (1 − m) s / 2 along each axis, so the nearest marker corner is (1 − m) s / √2 away.

| Marker / square | Gap at 41 px squares | Nearest marker corner | Detector's window | At 76 px squares |
|---|---|---|---|---|
| 0.50 | 10.2 px | 14.4 px | 21 × 21 | 21 × 21 |
| 0.60 | 8.1 px | 11.5 px | 19 × 19 | 21 × 21 |
| 0.73 | 5.4 px | 7.7 px | 11 × 11 | 21 × 21 |
| 0.83 | 3.4 px | 4.8 px | 5 × 5 | 13 × 13 |

The same arithmetic, for your own board:

```python
import math

def detector_window(square_px, marker_ratio):
    """Side of the cornerSubPix window cv2.aruco.CharucoDetector allows itself, OpenCV 4.x."""
    gap = (1 - marker_ratio) * square_px / 2            # chessboard corner to marker edge, along one axis
    nearest = gap * math.sqrt(2)                        # to the nearest marker corner
    half = min(10, max(1, int(nearest - 2)))
    return 2 * half + 1, gap

for marker_mm in (15, 18, 22, 25):                      # in 30 mm squares
    for square_px in (40.6, 75.7):
        side, gap = detector_window(square_px, marker_mm / 30)
        print(f"{marker_mm} mm markers, {square_px:.0f} px squares: gap {gap:.1f} px, window {side} x {side}")
```

A checkerboard corner has no such limit, and the usual 11 × 11 window is itself a conservative choice; 21 × 21 was better here on every view that was sharp.

## The test

The camera is 1280 × 960 px with a 1500 px focal length and one radial distortion term. Four 10 × 7 ChArUco boards of 30 mm squares with a one-square white margin, from `DICT_6X6_250`, with 15, 18, 22 and 25 mm markers: 0.50, 0.60, 0.73 and 0.83 of a square.

A plain checkerboard of the same geometry for comparison.

One hundred poses, whole in the image, tilted 10 to 40° about a random axis, anywhere in the frame, 0.7 to 1.25 m away, so the squares are 24 to 60 px and 41 px in the median. Sixty more poses at 0.45 to 0.65 m, 76 px squares.

Every board was rendered at every pose through the true lens, three by three samples per pixel, then 0.8 px of sensor blur and two gray levels of noise; some conditions add a uniform defocus disc of 3, 5 or 10 px.

The readers all start from `cv2.aruco.CharucoDetector`: as it comes; with `cornerRefinementMinAccuracy` 0.001 and 40 iterations; and its corners followed by `cornerSubPix` on the raw image in a 5 × 5, 11 × 11 or 21 × 21 window.

The last two readers take its corners and run `cornerSubPix` in an 11 × 11 or 21 × 21 window of a copy of the image in which every detected marker has been filled white, grown by 1.5 px.

For the checkerboard, `cv2.findChessboardCornersSB` with the exhaustive and accuracy flags, and `cv2.findChessboardCorners` with `cornerSubPix` in 11 × 11 and in 21 × 21.

Each corner was compared with its true projection. Each reader then calibrated 20 sessions of 20 views drawn from the views it had read, the same draws for every reader, and each calibration was compared with the true camera over the whole image after the best rotation between them was removed.

## Corner error by reader and marker size

Median over the views of the per-view RMS distance to the true corners, sharp images, 41 px squares; the worst single corner in brackets.

| Reader | 0.50 | 0.60 | 0.73 | 0.83 |
|---|---|---|---|---|
| Detector as it comes | 0.033 (0.26) | 0.053 (0.24) | 0.050 (0.26) | 0.056 (1.50) |
| Detector, 0.001 px accuracy | 0.030 (0.24) | 0.037 (0.26) | 0.036 (0.14) | 0.051 (1.89) |
| Then cornerSubPix 5 × 5 | 0.069 (0.18) | 0.067 (0.19) | 0.068 (0.20) | 0.068 (0.25) |
| Then cornerSubPix 11 × 11 | 0.030 (0.08) | 0.030 (0.08) | 0.034 (0.46) | 0.072 (0.33) |
| Then cornerSubPix 21 × 21 | 0.033 (0.89) | 0.063 (1.36) | 0.239 (1.93) | 0.541 (3.74) |
| Markers painted out, 11 × 11 | 0.030 (0.08) | 0.030 (0.08) | 0.030 (0.09) | 0.035 (0.23) |
| Markers painted out, 21 × 21 | 0.023 (0.07) | 0.023 (0.07) | 0.024 (0.07) | 0.028 (0.24) |

The checkerboard on the same poses: `findChessboardCornersSB` 0.043 (0.35), the legacy reader with 11 × 11 0.031 (0.08), with 21 × 21 0.023 (0.07).

Three things to read off. The detector's own corners follow its window: 5 × 5 at 0.83 gives 0.056 px with a 1.5 px outlier, 11 × 11 at 0.73 gives 0.050, and even 21 × 21 at 0.50 gives 0.033, not the 0.023 of the same window with the markers painted out.

The rule measures to the marker's corner, on the diagonal. Along the axes the marker's edge is nearer by √2, 10 px at 0.50 on 41 px squares, so the last pixels of a 21 × 21 window already see it.

A second pass on the raw image in a window larger than the detector's is where the markers come in. At 0.73 the 21 × 21 window reaches the marker's black border and the corner slides 0.24 px toward it; at 0.83 half a pixel.

With the markers painted out the window can be as wide as on a checkerboard, and the result is the checkerboard's: 0.023 to 0.028 px, the worst corner under a quarter pixel, at every marker size.

At 76 px squares the detector's windows are 21 × 21 for the three smaller markers and 13 × 13 at 0.83, and the numbers close up: 0.022, 0.022, 0.037 and 0.052 px as it comes, 0.022 for all four after painting out.

## What it does to the calibration

Twenty sessions of twenty views for every reader, the same draws for all of them; the median session's model error at the worst pixel of the image, after the best rotation between the solved and the true camera.

| Reader, model error at the worst pixel | 0.50 | 0.60 | 0.73 | 0.83 |
|---|---|---|---|---|
| Detector as it comes | 0.26 px | 0.47 px | 0.63 px | 0.66 px |
| Detector, 0.001 px accuracy | 0.28 px | 0.46 px | 0.32 px | 0.45 px |
| Then cornerSubPix 11 × 11 | 0.29 px | 0.26 px | 0.25 px | 0.57 px |
| Then cornerSubPix 21 × 21 | 0.40 px | 1.04 px | 2.14 px | 4.49 px |
| Markers painted out, 21 × 21 | 0.19 px | 0.26 px | 0.24 px | 0.23 px |

The checkerboard on the same draws: SB reader 0.65 px, the legacy reader with 11 × 11 0.36, with 21 × 21 0.24.

The model follows the corners. At 0.73 markers per square the worst pixel went from 0.63 to 0.24 px, at 0.83 from 0.66 to 0.23, the same factor as the corner error, and the painted-out ChArUco board calibrated as well as the checkerboard with the same window.

The raw 21 × 21 pass is the one that does damage: 2.1 px at 0.73 and 4.5 px at 0.83, with an RMS of 0.26 and 0.50 px that would at least show something was wrong.

For the 0.73 board, the usual one, all three figures:

| Reader, 0.73 markers | RMS | Model error, mean | Model error, worst |
|---|---|---|---|
| Detector as it comes | 0.047 px | 0.15 px | 0.63 px |
| Detector, 0.001 px accuracy | 0.037 px | 0.12 px | 0.32 px |
| Then cornerSubPix 11 × 11 | 0.039 px | 0.08 px | 0.25 px |
| Then cornerSubPix 21 × 21 | 0.262 px | 0.44 px | 2.14 px |
| Markers painted out, 11 × 11 | 0.031 px | 0.11 px | 0.26 px |
| Markers painted out, 21 × 21 | 0.025 px | 0.07 px | 0.24 px |
| Checkerboard, SB reader | 0.041 px | 0.15 px | 0.65 px |
| Checkerboard, 21 × 21 | 0.025 px | 0.08 px | 0.24 px |

The RMS halves and so does the model error; the two move together here because every view is sharp and whole, and the corner is the only thing that changed between the rows.

## When the image is soft

Painting out a marker that has been blurred leaves a gray rim where its border was, unless the paint is grown to cover it. A grow of 1.5 px covered the sharp renders and a 3 px disc; at a 5 px disc it no longer did, and 3 px of grow was needed.

| Condition, 0.73 markers | Detector as it comes | Painted out 1.5 px, 21 × 21 | Painted out 3 px, 21 × 21 |
|---|---|---|---|
| Sharp, 41 px squares | 0.050 | 0.024 | 0.025 |
| 3 px disc, 41 px squares | 0.060 | 0.025 | 0.024 |
| 5 px disc, 41 px squares | 0.094 | 0.055 | 0.028 |
| 10 px disc, 76 px squares | 0.054 | 0.049 | 0.040 |

The grow cannot exceed the gap. At 0.83 markers per square on 41 px squares the gap is 3.4 px, and 3 px of grow reached the black squares: 0.193 px, worse than the detector's own 0.056. Keep the grow under half the gap; the check script below says when it is not.

A soft image also moves the 11 × 11 window the wrong way: behind a 10 px disc the corners refined in it were 0.33 px off, for the checkerboard's legacy reader as much as for the painted ChArUco board, while 21 × 21 stayed at 0.04. The window has to be wider than the blur.

## A check you can run

Put the calibration images in a folder and run this with the board's geometry. It reads each image with the detector, paints out the markers, refines the corners in a 21 × 21 window, reports how far they moved, and calibrates from both sets.

```python
"""Refine ChArUco corners with the markers painted out, and see what it changes. For a folder of images of one board:

    python refine_check.py images/ [cols rows square_mm marker_mm dict] [--half 10] [--grow 1.5]

Defaults are our 10 x 7 board with 30 mm squares, 22 mm markers, DICT_6X6_250. For every image the script runs
cv2.aruco.CharucoDetector, paints each detected marker white (grown by --grow pixels), runs cv2.cornerSubPix on the
detector's corners in a (2 half + 1) square window of the painted image, and prints how far the corners moved. Then it
calibrates from both sets of corners and prints both calibrations and the distance between the two camera models.
"""
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares

CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)

def paint_markers(img, marker_corners, grow_px):
    """A copy of the image with every detected marker filled white, each quad pushed out by grow_px."""
    out = img.copy()
    for q in marker_corners:
        q = q.reshape(4, 2); d = q - q.mean(0)
        q2 = q + d / np.linalg.norm(d, axis=1, keepdims=True) * grow_px * np.sqrt(2)
        cv2.fillConvexPoly(out, np.round(q2 * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
    return out

def refine(img, corners, marker_corners, half, grow_px):
    painted = paint_markers(img, marker_corners, grow_px)
    c = cv2.cornerSubPix(painted, corners.reshape(-1, 1, 2).copy(), (half, half), (-1, -1), CRIT)
    return c.reshape(-1, 2).astype(np.float32)

def model_gap(size, K_a, d_a, K_b, d_b, step=40):
    """Mean and worst pixel difference between two camera models over the whole image, after the best rotation between them."""
    px = np.array([(x, y) for y in np.arange(step / 2, size[1], step) for x in np.arange(step / 2, size[0], step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2); rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        return (cv2.projectPoints(rays, w, np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def main(folder, cols=10, rows=7, square=30.0, marker=22.0, dict_name="DICT_6X6_250", half=10, grow_px=1.5):
    board = cv2.aruco.CharucoBoard((cols, rows), square, marker, cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, dict_name)))
    det = cv2.aruco.CharucoDetector(board); obj_all = board.getChessboardCorners().astype(np.float32)
    gap_mm = (square - marker) / 2
    before, after, objs, shifts, sq_px = [], [], [], [], []
    for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        cc, ci, mc, mi = det.detectBoard(img)
        if ci is None or len(ci) < 6: print(f"{f}: board not read"); continue
        cc = cc.reshape(-1, 2).astype(np.float32); ids = ci.ravel()
        rc = refine(img, cc, mc, half, grow_px)
        d = np.linalg.norm(rc - cc, axis=1)
        px = np.median([np.linalg.norm(q.reshape(4, 2)[0] - q.reshape(4, 2)[1]) for q in mc]) * square / marker   # square size in pixels
        sq_px.append(px); shifts.append(d)
        print(f"{f}: {len(ids)} corners, square {px:.0f} px, gap {gap_mm * px / square:.1f} px, moved median {np.median(d):.3f} max {d.max():.2f} px")
        before.append(cc); after.append(rc); objs.append(obj_all[ids])
    if len(objs) < 6: print(f"need at least 6 readable images, found {len(objs)}"); return
    size = (img.shape[1], img.shape[0]); px = float(np.median(sq_px)); gap = gap_mm * px / square
    if half > 0.4 * px: print(f"window half-size {half} is over 40 % of a {px:.0f} px square: use --half {int(0.4 * px)} or less")
    if grow_px > gap / 2: print(f"--grow {grow_px} is over half the {gap:.1f} px gap between marker and square edge: the paint reaches the black squares, use --grow {max(0.5, gap / 2 - 0.25):.1f} or less")
    d = np.concatenate(shifts)
    print(f"{len(objs)} images: corners moved median {np.median(d):.3f} px, 90 % under {np.percentile(d, 90):.3f}, max {d.max():.2f}")
    r0, K0, d0, _, _ = cv2.calibrateCamera(objs, before, size, None, None)
    r1, K1, d1, _, _ = cv2.calibrateCamera(objs, after, size, None, None)
    for name, r, K, dd in (("detector corners ", r0, K0, d0), ("refined corners  ", r1, K1, d1)):
        print(f"{name}: RMS {r:.3f} px, fx {K[0,0]:.1f} fy {K[1,1]:.1f}, c ({K[0,2]:.1f}, {K[1,2]:.1f}), k1 {dd.ravel()[0]:+.4f}")
    mean, worst = model_gap(size, K0, d0, K1, d1)
    print(f"the two camera models differ by {mean:.2f} px on average and {worst:.2f} px at the worst pixel, after the best rotation between them")
    if r1 < 0.8 * r0: print("the refined corners fit the model much better: the detector's corners were the larger part of your residual")
    elif r1 <= r0: print("the refined corners fit a little better; the gain is in the corner noise, which the RMS only partly shows")
    else: print("the refined corners fit worse: check that the paint does not reach the black squares (grow) and that the window stays inside the squares (half)")

if __name__ == "__main__":
    args = sys.argv[1:]; opts = {}
    for k in ("--half", "--grow"):
        if k in args:
            i = args.index(k); opts[k] = args[i + 1]; del args[i:i + 2]
    folder, *rest = args
    pos = [int(rest[0]), int(rest[1]), float(rest[2]), float(rest[3])] + rest[4:5] if rest else []
    main(folder, *pos, half=int(opts.get("--half", 10)), grow_px=float(opts.get("--grow", 1.5)))
```

On 20 rendered views of the 0.73 board it printed this:

```text
/tmp/charuco-refine/view_00.png: 54 corners, square 30 px, gap 4.0 px, moved median 0.026 max 0.09 px
/tmp/charuco-refine/view_01.png: 54 corners, square 47 px, gap 6.3 px, moved median 0.035 max 0.12 px
/tmp/charuco-refine/view_02.png: 54 corners, square 44 px, gap 5.8 px, moved median 0.025 max 0.09 px
/tmp/charuco-refine/view_03.png: 54 corners, square 37 px, gap 4.9 px, moved median 0.025 max 0.12 px
/tmp/charuco-refine/view_04.png: 54 corners, square 41 px, gap 5.5 px, moved median 0.026 max 0.10 px
/tmp/charuco-refine/view_05.png: 54 corners, square 49 px, gap 6.6 px, moved median 0.035 max 0.12 px
/tmp/charuco-refine/view_06.png: 54 corners, square 35 px, gap 4.7 px, moved median 0.022 max 0.11 px
/tmp/charuco-refine/view_07.png: 54 corners, square 45 px, gap 6.0 px, moved median 0.036 max 0.13 px
/tmp/charuco-refine/view_08.png: 54 corners, square 25 px, gap 3.3 px, moved median 0.026 max 0.08 px
/tmp/charuco-refine/view_09.png: 54 corners, square 40 px, gap 5.3 px, moved median 0.026 max 0.12 px
/tmp/charuco-refine/view_10.png: 54 corners, square 40 px, gap 5.3 px, moved median 0.032 max 0.13 px
/tmp/charuco-refine/view_11.png: 54 corners, square 35 px, gap 4.7 px, moved median 0.017 max 0.09 px
/tmp/charuco-refine/view_12.png: 54 corners, square 35 px, gap 4.7 px, moved median 0.030 max 0.11 px
/tmp/charuco-refine/view_13.png: 54 corners, square 38 px, gap 5.1 px, moved median 0.023 max 0.09 px
/tmp/charuco-refine/view_14.png: 54 corners, square 37 px, gap 4.9 px, moved median 0.028 max 0.15 px
/tmp/charuco-refine/view_15.png: 54 corners, square 35 px, gap 4.6 px, moved median 0.027 max 0.16 px
/tmp/charuco-refine/view_16.png: 54 corners, square 35 px, gap 4.7 px, moved median 0.029 max 0.10 px
/tmp/charuco-refine/view_17.png: 54 corners, square 40 px, gap 5.3 px, moved median 0.022 max 0.08 px
/tmp/charuco-refine/view_18.png: 54 corners, square 41 px, gap 5.4 px, moved median 0.019 max 0.10 px
/tmp/charuco-refine/view_19.png: 54 corners, square 31 px, gap 4.1 px, moved median 0.021 max 0.12 px
20 images: corners moved median 0.026 px, 90 % under 0.068, max 0.16
detector corners : RMS 0.047 px, fx 1499.4 fy 1499.4, c (640.7, 479.8), k1 -0.1203
refined corners  : RMS 0.027 px, fx 1500.1 fy 1500.1, c (639.9, 480.0), k1 -0.1201
the two camera models differ by 0.21 px on average and 0.88 px at the worst pixel, after the best rotation between them
the refined corners fit the model much better: the detector's corners were the larger part of your residual
```

The corners moved by a few hundredths of a pixel, which is the size of the gain; the two camera models differ by less than a pixel at the worst point of the image. The RMS does not show the whole of it, because the RMS is dominated by the views with the largest residuals, not by the typical corner.

If the script says the paint reaches the black squares or the window is over 40 % of a square, follow its suggestion; both errors are larger than the one you are fixing.

## What we expected and did not find

- **That tightening `cornerRefinementMinAccuracy` would do nothing.** It did a fair part of the job at 0.60 and 0.73, 0.053 to 0.037 px and 0.050 to 0.036, because the default 0.1 px stops the iteration after a step or two. At 0.83 the 5 × 5 window was the limit, not the stopping rule.
- **That an 11 × 11 second pass on the raw image would be safe.** It was at 0.50 to 0.73, and at 0.83 it reached the marker: 0.072 px against 0.056 as it comes.
- **That a 3 px grow would always be safer than 1.5 px.** It was in the soft images and not on the 0.83 board, where it crossed into the black squares.
- **That a few hundredths of a pixel in the corners would vanish in the calibration.** They did not. With 20 views the worst pixel of the model tracked the corner error: 0.63 px for the detector's corners at 0.73 and 0.24 px after painting out, the same ratio as the corners themselves.

## What to do

- Leave the detector's corners alone, or set `cornerRefinementMinAccuracy` to 0.001 and `cornerRefinementMaxIterations` to 40 in the `DetectorParameters` you give it. That alone recovers about half of the difference to a checkerboard at the usual marker sizes.
- If the corners matter at the hundredth of a pixel, paint the detected markers white with `cv2.fillConvexPoly`, grown by 1.5 px, and run `cornerSubPix` on that image in a 21 × 21 window with a 0.001 px criterion. The script above does it.
- Never run `cornerSubPix` on the raw image of a ChArUco board in a window larger than the detector's. At 0.73 markers per square that is anything over 11 × 11 on 41 px squares.
- Keep the window under 40 % of a square and the grow under half the gap between marker and square edge; widen the grow when the images are soft.
- When ordering or generating a board, 0.5 to 0.6 markers per square gives the detector a full window on its own; the price is fewer pixels per bit, so the markers stop being read sooner at distance or out of focus. The [defocus guide](/calibacademy/checkerboard-vs-charuco-out-of-focus/) has those limits.
- The corner is one part of the budget. Views, tilt, coverage and board stillness each cost more than the difference between 0.05 and 0.024 px; the [image count](/calibacademy/how-many-calibration-images/) and [reprojection error](/calibacademy/reprojection-error/) guides have the numbers.

## What this test is not

- **Simulation.** Rendered images, a flat board, even light, a sharp print with 0.8 px of sensor blur. A real print has softer edges, a real lens is softer at the edge of the field, and a Bayer sensor adds its own blur; the absolute figures move, the ordering of the readers should not.
- **One camera, one dictionary, one board family.** A 1500 px focal length on 1280 × 960, `DICT_6X6_250`, 10 × 7 boards of 30 mm squares at 41 and 76 px. Count the windows in pixels of gap, not in marker size, to carry them over.
- **OpenCV's detector at one version, 4.14, with the window rule read from its 4.x source.** An earlier contrib `interpolateCornersCharuco` used the same rule; another library refines differently.
- **One hundred and sixty poses, twenty sessions of twenty.** Enough to separate 0.05 from 0.024 px and 0.24 from 0.03; not enough to rank 0.023 against 0.025.
- **Sharp and uniformly defocused images only.** Motion blur, glare on the markers and a bent board are in the [stillness](/calibacademy/how-still-calibration-board/) and [detection](/calibacademy/corner-detection-troubleshooting/) guides.

The scripts and the saved results are in our repository under `docs/content/experiments/charuco-refine/`.

## Common problems

| Symptom | Likely cause | What to do |
|---|---|---|
| RMS rose after adding cornerSubPix to a ChArUco pipeline | The window reached the markers | Remove the pass, or paint the markers out before it |
| A few corners 1 to 2 px off on an otherwise good board | Large markers, 5 × 5 detector window, one noisy corner | Paint out and refine in 21 × 21; or a board with 0.5 to 0.6 markers per square |
| Painted-out refinement made things worse | Grow larger than half the gap, or window over 40 % of a square | Reduce the grow; reduce the window; the check script prints both limits |
| Refinement helps when sharp, hurts on soft images | Window narrower than the blur, or grow narrower than the blurred border | Window wider than the defocus disc; grow by half the disc |
| ChArUco RMS 0.1 px, checkerboard RMS 0.05 px, same camera | The detector's window at 0.7 to 0.8 markers per square | Expected; refine as above if it matters, and compare models, not RMS |
| Corners fine, calibration still off at the image edge | Coverage, not corner noise | Views in the corners of the frame; see the image count guide |

## Next steps

- [Out of focus: checkerboard or ChArUco?](/calibacademy/checkerboard-vs-charuco-out-of-focus/) for where this question came from and what the markers need to be read at all.
- [ChArUco vs checkerboard vs AprilGrid](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/) for the other things that decide between the patterns.
- [What is a good reprojection error?](/calibacademy/reprojection-error/) for why the RMS understates a corner gain and what to look at instead.
- [Why your board is not detected](/calibacademy/corner-detection-troubleshooting/) for marker size, tilt, exposure and glare.
- A [ChArUco board on aluminum](/targets/charuco-aluminum/) or [on ceramic](/targets/charuco-ceramic/) has 0.72 to 0.76 markers per square, where the detector's window is 11 × 11 at 41 px squares and 21 × 21 from 64 px; the painted-out refinement brings either to the checkerboard figure.
