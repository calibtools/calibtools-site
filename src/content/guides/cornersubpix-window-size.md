---
title: "cornerSubPix: how big should the window be?"
description: "Window half-width at least the blur and side under a square: 21 × 21 reached 0.024 px on rendered corners, 11 × 11 gave up behind 14 px of blur."
date: 2027-01-01
updated: 2027-01-01
readingTime: "9 min"
keyRule: "Size the cornerSubPix window from two pixel counts, not from habit. Its half-width has to be at least the blur diameter in the image, or it hands the starting corner back unchanged: behind a 10 px defocus disc the usual 11 × 11 window left checkerboard corners 0.33 px off and 21 × 21 brought them to 0.036 px in our rendered test. The whole window has to stay under the smallest square in the image, or it locks onto the wrong point: 41 × 41 on 25 px squares put corners half a square off in more than half the views and the focal length at 806 instead of 1500. Between those limits wider is a little better, 0.031 px at 11 × 11 and 0.022 at 31 × 31 on sharp 42 px squares; the stopping criteria hardly matter."
related: ["charuco-corner-refinement", "checkerboard-vs-charuco-out-of-focus", "corner-detection-troubleshooting", "reprojection-error", "opencv-camera-calibration", "calibration-target-size", "how-many-calibration-images"]
products: ["checkerboard-aluminum", "charuco-aluminum"]
sampleFiles: []
faq:
  - q: "What window size should I use for cv2.cornerSubPix?"
    a: "One whose half-width is at least the blur in the image and whose full side is smaller than the smallest square. On sharp 42 px squares in our rendered test 11 × 11 gave 0.031 px, 21 × 21 0.024 and 31 × 31 0.022; behind a 10 px defocus disc 11 × 11 gave 0.33 px and 21 × 21 0.036. At 41 × 41 on 25 px squares corners jumped half a square in 33 of 60 views. With squares of 40 px or more and a reasonably sharp image, 21 × 21 is a good default."
  - q: "Is 11 × 11 too small for cornerSubPix?"
    a: "Not for sharp images: it was 0.031 px against 0.022 for the widest safe window on 42 px squares. It is too small as soon as the image is soft. Behind a 10 px defocus disc it left the corners 0.33 px off, and behind 14 px it returned every starting corner unchanged, because cornerSubPix discards a solution that moves more than the half-width and gives the input back."
  - q: "Why did cornerSubPix not move my corners at all?"
    a: "It gave up. When the refined position is more than the half-width away from the starting point, cornerSubPix returns the starting point unchanged and says nothing. In our test that happened to 99 to 100 % of the corners when the window's half-width was under the blur diameter: 5 × 5 behind a 5 px disc, 11 × 11 behind 14 px, 15 × 15 behind 20 px. Corners that come back on exact half-pixel values are the sign. Widen the window."
  - q: "Can the cornerSubPix window be larger than a square?"
    a: "No. The grid lines run straight through a checkerboard corner, so a window that sees the neighboring corners does no harm on its own, and 31 × 31 on 25 px squares was still 0.023 px. But once the window covers a whole square in each direction there is a second solution at the square's center: 41 × 41 on 25 px squares moved corners 10 to 15 px in 33 of 60 views, and the calibration came out with a focal length of 806 instead of 1500 at an RMS of 5 px."
  - q: "Do the termination criteria of cornerSubPix matter?"
    a: "Much less than the window. The usual (30 iterations, 0.1 px) and a tight (40, 0.001 px) criterion gave 0.030 and 0.031 px in the same 11 × 11 window on sharp 42 px squares, and the same 0.33 px behind a 10 px disc. The zeroZone parameter, which masks the center of the window, changed the sharp figure from 0.031 to 0.027 px. Choose the window first."
---

`cv2.cornerSubPix` takes a window size, and almost every calibration script copies the same one: `(11, 11)`, sometimes `(5, 5)`. The window decides how many pixels of edge each corner is fitted to, so it decides the corner accuracy.

Outside a certain range it decides whether the refinement works at all.

We rendered a checkerboard through a known camera at three distances and behind four amounts of defocus, found it once with `cv2.findChessboardCorners`, and refined the same corners with `cornerSubPix` in windows from 3 × 3 to 41 × 41.

Then we compared every corner with where it truly was and calibrated from each set.

![Checkerboard corner error by cornerSubPix window. Sharp 42 px squares: 0.086 px unrefined, 0.031 at 11 × 11, 0.024 at 21 × 21, 0.022 at 31 × 31. Behind a 10 px disc: 0.328 at 11 × 11, 0.036 at 21 × 21; behind 14 px 0.764 and 0.067.](../../assets/guides/subpix-window-corner-error.svg)

All of it is simulation with a flat board and even light; the last section says what that leaves out. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the procedure this guide assumes.

The [ChArUco refinement guide](/calibacademy/charuco-corner-refinement/) covers the same question for boards with markers, where the window has a third limit.

## The short answer

- The half-width of the window has to be at least the blur diameter in the image. Behind a 10 px defocus disc on 42 px squares, 11 × 11 left the corners 0.33 px off, 15 × 15 0.065 and 21 × 21 0.036; behind 14 px, 21 × 21 gave 0.067 and 31 × 31 0.036.
- A window that is too small for the blur does not fail loudly. `cornerSubPix` discards a solution that moves more than the half-width and returns the starting point unchanged: 99 to 100 % of the corners behind a 14 px disc in 11 × 11, and behind a 20 px disc in 15 × 15.
- The whole window has to stay under the smallest square. At 41 × 41 on 25 px squares corners jumped 10 to 15 px to the center of a square in 33 of 60 views, the RMS was 5 px and the focal length 806 instead of 1500. 31 × 31 on the same squares was 0.023 px.
- Between those limits, wider is a little better. On sharp 42 px squares: 0.070 px at 5 × 5, 0.031 at 11 × 11, 0.024 at 21 × 21, 0.022 at 31 × 31; `findChessboardCorners` alone is 0.086.
- The stopping criteria hardly matter. (30, 0.1 px) and (40, 0.001 px) gave 0.030 and 0.031 px in 11 × 11, and the same 0.33 px behind the 10 px disc.
- For squares of 40 px or more and an image that is reasonably sharp, 21 × 21 is a good default. The check script below tells you where your images sit.

## What the window does

`cornerSubPix` treats a corner as the point where every gray-level gradient in a window around it is perpendicular to the line from that point to the gradient's pixel. It solves a 2 × 2 system for that point, moves there, and repeats until the step is under the criterion.

That is `cornersubpix.cpp` in OpenCV 4.x.

Two details of the code set the limits in this guide. The pixels are weighted by a Gaussian that falls to e⁻¹ at the window's edge, so the window's half-width is roughly the radius the corner is fitted to.

And after the iteration, if the result is more than the half-width away from the starting point in x or y, the function puts the starting point back.

A third detail explains the first row of every table. `findChessboardCorners` itself ends with a `cornerSubPix` pass in a 5 × 5 window, 15 iterations, 0.1 px, since OpenCV 4.x. Its output is already refined a little, and a 5 × 5 pass after it gains almost nothing.

The blurred image of a corner is a saddle: flat at the middle, with the gradients of use out at a radius of about the blur diameter. A window that ends inside the flat part has almost nothing to fit, the 2 × 2 solution lands far away, and the guard hands the starting corner back.

A checkerboard's grid lines run straight through each corner, so the neighboring corners inside a wide window sit on the same lines and do not pull the fit.

What does pull it is a square's center: once the window covers a whole square in each direction, the center of that square satisfies the same equations, and the iteration can land there.

## The test

The camera is 1280 × 960 px with a 1500 px focal length and one radial distortion term. The board is 10 × 7 squares of 30 mm with a one-square white margin, so 54 inner corners, whole in the image, tilted 10 to 40° about a random axis, anywhere in the frame.

Three distance bands: 1.4 to 2 m, where the squares are 20 to 32 px and 25 px in the median, 60 poses; 0.7 to 1.25 m, 28 to 61 px and 42 px in the median, 80 poses; 0.45 to 0.65 m, 48 to 99 px and 73 px in the median, 60 poses.

A fourth band of 60 poses at 0.35 to 0.65 m through a wider lens, 800 px of focal length with k1 −0.30 and k2 0.08, so that the grid lines curve visibly, 40 px squares in the median.

Every pose was rendered through the true lens, three by three samples per pixel, then 0.8 px of sensor blur and two gray levels of noise. The mid band was rendered again behind uniform defocus discs of 5, 10 and 14 px, the far band behind 3 and 5 px, the near band behind 10 and 20 px.

Each image was read once with `findChessboardCorners`, which found the board in every image. Its corners were then refined with `cornerSubPix` in windows of 3, 5, 7, 11, 15, 21, 31 and 41 px on a side, with a criterion of 40 iterations and 0.001 px.

Two more readers used the 11 × 11 window with (30, 0.1 px) and with a `zeroZone` of (1, 1). `findChessboardCornersSB` read the same images for comparison.

Each corner was compared with its true projection. Each reader then calibrated 20 sessions of 20 views, the same draws for every reader of a band, and each calibration was compared with the true camera over the whole image after the best rotation between them was removed.

## Corner error by window, sharp images

Median over the views of the per-view RMS distance to the true corners.

| Window | 25 px squares | 42 px squares | 73 px squares | 40 px, wide lens |
|---|---|---|---|---|
| `findChessboardCorners` alone | 0.089 | 0.086 | 0.098 | 0.091 |
| 3 × 3 | 0.143 | 0.147 | 0.136 | 0.149 |
| 5 × 5 | 0.075 | 0.070 | 0.067 | 0.072 |
| 7 × 7 | 0.048 | 0.044 | 0.039 | 0.045 |
| 11 × 11 | 0.033 | 0.031 | 0.028 | 0.033 |
| 15 × 15 | 0.026 | 0.026 | 0.024 | 0.029 |
| 21 × 21 | 0.025 | 0.024 | 0.022 | 0.027 |
| 31 × 31 | 0.023 | 0.022 | 0.021 | 0.028 |
| 41 × 41 | 3.224 | 0.022 | 0.020 | 0.034 |
| `findChessboardCornersSB` | 0.067 | 0.044 | 0.042 | 0.057 |

From 7 × 7 up the error falls slowly with the window, as more edge pixels go into each fit, and it is nearly the same at all three square sizes; the window is counted in pixels of edge, not in squares.

3 × 3 is worse than no refinement at all: 96 % of its corners came back unchanged, and the few that moved, moved badly. 5 × 5 is what `findChessboardCorners` has already done, so it changes little.

41 × 41 on the far band is the other limit. The window is 1.6 squares wide in the median view, and in 33 of the 60 views the corners moved 10 to 15 px, to the centers of the squares, with a few more views losing part of their corners.

The limit is a band, not a line: views with squares between 23 and 26 px went either way. On 42 and 73 px squares the same window was fine.

The wide lens curves the grid lines, and it did not matter: 0.027 px at 21 × 21 against 0.024 through the normal lens. Its 41 × 41 figure is the small-square views again, 25 px at the near end of that band, not the curvature.

## When the image is soft

The same medians behind a uniform defocus disc, with the share of corners that `cornerSubPix` returned unchanged in brackets where it is not zero.

| Window | 42 px, 5 px disc | 42 px, 10 px disc | 42 px, 14 px disc | 73 px, 20 px disc |
|---|---|---|---|---|
| `findChessboardCorners` alone | 0.441 | 0.648 | 0.752 | 0.945 |
| 5 × 5 | 0.579 (89 %) | 0.658 (99 %) | 0.781 (99 %) | 0.945 (100 %) |
| 7 × 7 | 0.101 | 0.675 (99 %) | 0.752 (100 %) | 0.945 (100 %) |
| 11 × 11 | 0.036 | 0.328 | 0.764 (100 %) | 0.945 (100 %) |
| 15 × 15 | 0.026 | 0.065 | 0.451 | 0.945 (100 %) |
| 21 × 21 | 0.020 | 0.036 | 0.067 | 0.705 |
| 31 × 31 | 0.016 | 0.025 | 0.036 | 0.066 |
| 41 × 41 | 0.015 | 0.021 | 0.029 | 0.044 |
| `findChessboardCornersSB` | 0.049 | 0.062 | 0.094 | 0.236 |

Read down each column and the same pattern repeats one row later for each step of blur. The window whose half-width is about two thirds of the disc is the first usable one, 0.065 to 0.067 px; the one whose half-width equals the disc gets to 0.036 to 0.044; the next one is as good as sharp.

Below that the corners are left where `findChessboardCorners` put them, 0.4 to 0.9 px off, and mostly at exact half-pixel positions, because its own 5 × 5 pass gave up too. The 100 % cells are the guard in the source handing the input back; nothing in the return value says so.

A little blur also helps the widest windows: behind a 5 px disc 41 × 41 reached 0.015 px, the best figure in the test, because the blur removed the last of the rendering's edge aliasing.

That is not a reason to blur calibration images; a 10 px disc is already where the `CharucoDetector` stops reading markers, in the [defocus guide](/calibacademy/checkerboard-vs-charuco-out-of-focus/).

## What it does to the calibration

Twenty sessions of twenty views, the same draws for every window; the median session's RMS and its model error at the worst pixel of the image.

| Window | 42 px sharp, RMS | Model error, worst | 42 px, 10 px disc, RMS | Model error, worst | 25 px sharp, RMS | Model error, worst |
|---|---|---|---|---|---|---|
| `findChessboardCorners` alone | 0.084 px | 0.43 px | 0.672 px | 5.12 px | 0.087 px | 1.55 px |
| 5 × 5 | 0.067 px | 0.34 px | 0.686 px | 4.90 px | 0.074 px | 1.07 px |
| 11 × 11 | 0.030 px | 0.14 px | 0.378 px | 2.15 px | 0.034 px | 0.37 px |
| 15 × 15 | 0.027 px | 0.15 px | 0.063 px | 0.45 px | 0.029 px | 0.54 px |
| 21 × 21 | 0.025 px | 0.14 px | 0.035 px | 0.20 px | 0.026 px | 0.49 px |
| 31 × 31 | 0.023 px | 0.11 px | 0.024 px | 0.15 px | 0.048 px | 0.83 px |
| 41 × 41 | 0.023 px | 0.30 px | 0.036 px | 0.24 px | 5.128 px | 388.52 px |

The model follows the corners where the corners are honest. Sharp 42 px squares: 0.43 px at the worst pixel without refinement, 0.14 at 11 × 11, 0.11 at 31 × 31. Behind the 10 px disc the 11 × 11 window that most scripts use leaves 2.2 px at the worst pixel, and 21 × 21 brings it to 0.20.

The far band's model errors are larger throughout because a board at 1.4 to 2 m covers less of the frame; the [working distance guide](/calibacademy/calibration-working-distance/) has that effect on its own.

The two window limits show in the RMS. At 41 × 41 on 25 px squares the RMS is 5 px and the focal length 806: wrong beyond missing.

At 31 × 31 on the same band one view in sixty had a corner jump, the RMS doubled to 0.048 and the worst pixel to 0.83. That is how the failure looks when it is rare: not in the median corner, in the worst session.

On 42 px squares, whose smallest views are 28 px, 41 × 41 doubled the worst pixel in the same way, 0.30 against 0.11 at 31 × 31.

## A check you can run

Put the calibration images in a folder and run this with the board's inner corners and square size. It finds the board once per image, refines the same corners in each window, and prints how many came back unchanged, how far the rest moved, and how much the calibration changed.

```python
"""Which cornerSubPix window fits your images? Finds the checkerboard in every image once, refines the same corners in each
window, and reports how many corners came back unchanged (cornerSubPix gave up), how far the rest moved, and how much the
calibration changes from window to window.
Usage: python window_check.py <folder> <cols> <rows> <square_mm> [--windows 5,11,21,31]
cols x rows = inner corners. Needs opencv-python, numpy and scipy."""
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares

args = [a for a in sys.argv[1:] if not a.startswith("--")]
folder, cols, rows, square = args[0], int(args[1]), int(args[2]), float(args[3])
wins = [5, 11, 21, 31]
for a in sys.argv[1:]:
    if a.startswith("--windows="): wins = [int(w) for w in a.split("=")[1].split(",")]
obj = np.array([(c * square, r * square, 0) for r in range(rows) for c in range(cols)], np.float32)
crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)

found = []; size = None
for f in sorted(glob.glob(folder + "/*")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    if img is None: continue
    size = img.shape[::-1]
    ok, c = cv2.findChessboardCorners(img, (cols, rows), cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: print(f"{f}: board not found"); continue
    c = c.reshape(-1, 2)
    pitch = np.median(np.linalg.norm(np.diff(c.reshape(rows, cols, 2), axis=1), axis=2))
    found.append((img, c, pitch))
if len(found) < 5: sys.exit("fewer than 5 images with the board")
pitches = np.array([p for _, _, p in found])
print(f"{len(found)} images, square pitch {pitches.min():.0f} to {pitches.max():.0f} px (median {np.median(pitches):.0f})")
print("window  wider than a square      unchanged corners  median move from raw  calib RMS  model change from previous")

def model_gap(K1, d1, K2, d2, step=40):
    """Mean and worst pixel difference between two camera models over the image, after the best rotation between them."""
    xs = np.arange(step / 2, size[0], step); ys = np.arange(step / 2, size[1], step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    n = cv2.undistortPoints(px.reshape(-1, 1, 2), K1, d1).reshape(-1, 2); rays = np.hstack([n, np.ones((len(n), 1))])
    resid = lambda w: (cv2.projectPoints(rays, w, np.zeros(3), K2, d2)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return e.mean(), e.max()

prev = None
for w in wins:
    half = (w - 1) // 2
    refined = []; unchanged = 0; moves = []
    for img, c, pitch in found:
        r = cv2.cornerSubPix(img, c.reshape(-1, 1, 2).copy(), (half, half), (-1, -1), crit).reshape(-1, 2)
        d = np.linalg.norm(r - c, axis=1)
        unchanged += int((d == 0).sum()); moves.extend(d[d > 0])
        refined.append(r)
    rms, K, dist, _, _ = cv2.calibrateCamera([obj] * len(refined), refined, size, None, None)
    too_wide = f"{'yes' if w > pitches.min() else 'no':3s} ({w / pitches.min():.2f} of the smallest)"
    gap = "" if prev is None else "%.2f px mean, %.2f worst" % model_gap(*prev, K, dist)
    print(f"{w:2d}x{w:<2d}  {too_wide:26s}  {100 * unchanged / (len(refined) * len(obj)):5.1f} %            "
          f"{np.median(moves) if moves else 0:5.2f} px              {rms:.3f}      {gap}")
    prev = (K, dist)
print("Read it this way: a window where corners come back unchanged is too small for the blur in these images; the first\n"
      "window after which the model stops changing by more than about 0.1 px is wide enough; a window wider than the\n"
      "smallest square can lock onto the wrong point, so stop before it.")
```

On 20 of the test's mid-band views rendered behind a 10 px disc:

```text
20 images, square pitch 29 to 60 px (median 44)
window  wider than a square      unchanged corners  median move from raw  calib RMS  model change from previous
 5x5   no  (0.17 of the smallest)   98.9 %             0.97 px              0.713      
11x11  no  (0.38 of the smallest)    0.0 %             0.53 px              0.395      0.59 px mean, 8.66 worst
15x15  no  (0.52 of the smallest)    0.0 %             0.39 px              0.062      0.26 px mean, 2.68 worst
21x21  no  (0.73 of the smallest)    0.0 %             0.39 px              0.035      0.15 px mean, 0.65 worst
31x31  yes (1.08 of the smallest)    0.0 %             0.39 px              0.024      0.02 px mean, 0.20 worst
41x41  yes (1.42 of the smallest)    0.0 %             0.39 px              0.038      0.13 px mean, 0.44 worst
Read it this way: a window where corners come back unchanged is too small for the blur in these images; the first
window after which the model stops changing by more than about 0.1 px is wide enough; a window wider than the
smallest square can lock onto the wrong point, so stop before it.
```

The columns tell the story in order: 5 × 5 gave up on 99 % of the corners; 11 × 11 moved them, but the model still changed by 0.26 px when the window grew to 15 × 15; from 21 × 21 the model settles, and 31 × 31 is already wider than the smallest square here.

So 21 × 21 is the answer for this set, and on sharper images it would be too.

## What we expected and did not find

- **That a window wider than a square would always fail.** It did not. 31 × 31 on 20 to 32 px squares was 0.023 px in the median view, because the grid lines through a corner continue straight through its neighbors. The failure came one step later, when the window covered a whole square in each direction, and then it was total.
- **That curved lines would hurt the wide windows.** Through the wide lens, k1 −0.30 at 800 px, 31 × 31 was 0.028 px against 0.027 at 21 × 21. The curvature inside a 31 px window is a small fraction of a pixel; the small squares at the near end of that band mattered more.
- **That the border corners would suffer in wide windows.** With a one-square white margin around the pattern they did not: border and interior corners were within 0.003 px of each other in every condition where the window worked. A board without that margin was not tested.
- **That tighter criteria would help.** (40, 0.001 px) against the usual (30, 0.1 px) changed the sharp 11 × 11 figure from 0.030 to 0.031 px, and nothing behind the blur. The window is the lever.

## What to do

- Measure two pixel counts in your images: the smallest square, from the corner spacing, and the blur, from the width of a black-to-white edge. The defocus guide's script measures the second one.
- Choose a window whose half-width is at least the blur diameter and whose side is under the smallest square. On 40 px squares that leaves 11 × 11 to 31 × 31 when sharp, and 21 × 21 or wider behind a 10 px disc; on 25 px squares nothing over 21 × 21.
- Take 21 × 21 as the default when the squares are 40 px or more and the image is reasonably sharp. 11 × 11 costs 0.007 px when sharp and a third of a pixel behind a 10 px blur.
- Check the output for corners that did not move. `cornerSubPix` returns the input when it gives up, without any signal; the script above counts them.
- If the images are so soft that the required window would exceed a square, the answer is not a bigger window. Refocus, stop down, or move the board nearer so the squares grow; the [working distance](/calibacademy/calibration-working-distance/) and [target size](/calibacademy/calibration-target-size/) guides have those trade-offs.
- On a ChArUco board the window has a third limit, the markers; the [ChArUco refinement guide](/calibacademy/charuco-corner-refinement/) has it.

## What this test is not

- **Simulation.** Rendered images, a flat board, even light, a sharp print with 0.8 px of sensor blur and uniform defocus discs. A real lens is softer at the edge of the field than in the center, and motion blur is directional; the thresholds will move a little, the two limits will not.
- **One camera, one board.** A 1500 px focal length on 1280 × 960, 10 × 7 squares of 30 mm with a one-square margin, at 25, 42 and 73 px; one wider lens. Count your own windows in pixels of blur and pixels of square.
- **One detector.** `cv2.findChessboardCorners` as the starting point, OpenCV 4.14, with the guard and the weighting read from its 4.x source. `findChessboardCornersSB` does its own refinement and is in the tables only for comparison.
- **Two hundred and sixty poses, twenty sessions of twenty.** Enough to separate 0.031 from 0.022 px and 0.33 from 0.036; not enough to rank 0.022 against 0.024.
- **No board without a margin, no board edge against a dark background.** A window that reaches past the pattern into something other than white was not tested.

The scripts and the saved results are in our repository under `docs/content/experiments/subpix-window/`.

## Common problems

| Symptom | Likely cause | What to do |
|---|---|---|
| Corners on exact half-pixel values after refinement | Window half-width under the blur; cornerSubPix gave the input back | Widen the window until the unchanged share in the check script is zero |
| RMS near 0.4 px on a board that looks fine | Soft images and an 11 × 11 window | 21 × 21 or wider; measure the blur |
| RMS of several pixels, absurd focal length | Window wider than the smallest square; corners locked onto square centers | Window under the smallest square; or bring the board nearer |
| RMS doubled after widening the window | A few views with small squares, one corner jumping each | Check the smallest square across the set, not the median |
| Refinement changed nothing on sharp images | 5 × 5 window, which findChessboardCorners has already applied | 11 × 11 or wider |
| Good corners, calibration still off at the image edge | Coverage, not corner accuracy | Views in the corners of the frame; see the image count guide |

## Next steps

- [ChArUco corners: refine with cornerSubPix?](/calibacademy/charuco-corner-refinement/) for the same window on a board with markers, where the detector limits it for you.
- [Out of focus: checkerboard or ChArUco?](/calibacademy/checkerboard-vs-charuco-out-of-focus/) for how much blur each pattern reads through and a script that measures the blur in your images.
- [Why your board is not detected](/calibacademy/corner-detection-troubleshooting/) for the detection step before any refinement.
- [What does reprojection error tell you?](/calibacademy/reprojection-error/) for why the RMS understates a corner gain and what to look at instead.
- A [checkerboard on aluminum](/targets/checkerboard-aluminum/) with 25 mm squares gives 40 px squares at about 0.9 m with a 1500 px lens, where 21 × 21 is the default and 31 × 31 still safe.
