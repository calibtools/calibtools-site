---
title: "Out of focus: checkerboard or ChArUco?"
description: "Checkerboard. Three rendered boards of one size, defocused: the ChArUco readers gave up at a 7 to 10 px disc; a checkerboard calibrated within 0.7 px at 20 px."
date: 2026-12-28
updated: 2026-12-28
readingTime: "10 min"
keyRule: "A plain checkerboard. When the board has to sit away from the focus, a checkerboard keeps calibrating long after a ChArUco board stops being read. In our rendered test with 41 px squares the ChArUco reader lost views at a 5 px defocus disc and read nothing at 10 px, about 2.7 marker bits; cv2.findChessboardCornersSB read every view through a 28 px disc and the calibration stayed within 0.7 px to 20 px, half a square. A tuned ChArUco reader, with tryRefineMarkers and a full error-correction rate, bought one step, to 7 px. Reading a blurred ChArUco board as a checkerboard is not a rescue: the markers pull the corners 0.3 to 1 px. Do not turn the focus ring to fix it; that changes the camera you are calibrating."
related: ["calibration-working-distance", "recalibrate-after-refocusing", "charuco-vs-checkerboard-vs-aprilgrid", "corner-detection-troubleshooting", "calibration-target-size", "opencv-camera-calibration", "how-many-calibration-images", "charuco-corner-refinement", "cornersubpix-window-size"]
products: ["checkerboard-aluminum", "charuco-aluminum"]
sampleFiles: []
faq:
  - q: "Which calibration board works when the image is out of focus?"
    a: "A plain checkerboard. Its corners are crossings of long edges, and a symmetric blur does not move them; a ChArUco board also has to read the bits of its markers, which blur into each other first. In our rendered test with 41 px squares the ChArUco readers returned nothing beyond a 10 px defocus disc while cv2.findChessboardCornersSB read every view through 28 px and calibrated within 0.7 px to 20 px."
  - q: "How much defocus can a ChArUco board take?"
    a: "Count it in marker bits. The reader found nearly every view while the defocus disc was under about 1.4 bits wide, lost most views by 2 bits and all of them by 2.7, for both a 6 × 6 and a 4 × 4 dictionary and on 41 px and 74 px squares. The 4 × 4 dictionary has larger bits for the same marker, so it goes one step further; so does a tuned reader."
  - q: "Can I read a blurred ChArUco board as a checkerboard instead?"
    a: "cv2.findChessboardCorners will usually accept it, but the markers inside the white squares pull its refined corners off by 0.3 to 1 px in our test, and the calibration was 4 to 9 px wrong at its worst pixel. cv2.findChessboardCornersSB found only half the views. Use a real checkerboard, or bring the ChArUco board nearer the focus."
  - q: "Should I refocus the lens so the board is sharp?"
    a: "Not if the camera works at the old focus. Turning the focus ring changes the focal length in pixels, by 0.8 % for an 8 mm lens taken from 1 m to 0.5 m, and the calibration then belongs to the wrong camera. Stop the aperture down, move the board nearer the focus, or use a larger board or a checkerboard. If the work itself needs the new focus, refocus and calibrate there."
  - q: "How do I know how blurred my calibration images are?"
    a: "Measure the width of the black-to-white edges between neighboring corners. The script in this guide fits an error function across each edge and reports the 10 to 90 % rise in pixels and the defocus disc it corresponds to, then compares it with the square size and the marker bits. A 10 to 90 % width near a fifth of a square is where the ChArUco reader gives up on 41 px squares."
---

The camera is focused where it works, 2 m away, and a board that fills the frame there does not exist. So the board comes to 0.6 m, out of focus, and the question is which pattern to bring. Or the lens is wide open for light and the depth of field is a hand's width, and the same question comes up.

We rendered three boards of identical geometry, a checkerboard and two ChArUco boards, through one camera at the same poses, defocused them by a growing disc, read each with the readers OpenCV offers, and calibrated from what came back.

![Views read per reader and defocus disc, 41 px squares. ChArUco 6 × 6: 100 % at 0 and 3 px, 86 at 5, 19 at 7, 0 from 10. Tuned: 97 at 5, 85 at 7, 13 at 10. 4 × 4: 98, 53, 9. Checkerboard SB: 100 through 28 px; legacy 99 at 20, 80 at 28.](../../assets/guides/defocus-views-read-by-reader.svg)

All of it is simulation with a flat board, even light and a uniform defocus disc; the last section says what that leaves out. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the procedure this guide assumes.

The [working-distance guide](/calibacademy/calibration-working-distance/) is where this question came from: calibrate near, keep the focus where the camera works, and the board is blurred.

## The short answer

- A plain checkerboard. `cv2.findChessboardCornersSB` read every view through a 28 px disc on 41 px squares and the calibration stayed within 0.7 px of the true camera up to a 20 px disc, half a square.
- The ChArUco readers gave up between 5 and 10 px. In marker bits the rule held across dictionaries and board sizes: nearly every view under 1.4 bits of disc, most lost by 2, all by 2.7.
- A tuned ChArUco reader, with `tryRefineMarkers` and a full error-correction rate, bought one step: 85 % of the views at 7 px instead of 19 %. A 4 × 4 dictionary bought about the same.
- Reading a blurred ChArUco board with the checkerboard readers is not a rescue. The corners came back 0.3 to 1 px off and the models 3 to 9 px wrong.
- Do not refocus to fix it. Stop down, bring the board nearer the focus, use a larger board, or use a checkerboard. The [refocusing guide](/calibacademy/recalibrate-after-refocusing/) has what a turn of the ring costs.

## How much blur a wrong distance makes

A thin lens focused at distance s puts an object at distance z into a disc whose diameter is F² |z − s| / (N z (s − F)), with F the focal length and N the f-number. Divide by the pixel pitch for pixels.

The disc grows with the square of the focal length, so a 25 mm lens is in a different world from a 6 mm one.

| Lens | Focused at 1 m, board at 0.5 m, f/2.8 | f/8 | Focused at 2 m, board at 0.8 m, f/2.8 | f/8 |
|---|---|---|---|---|
| 6 mm | 3.7 px | 1.3 px | 2.8 px | 1.0 px |
| 8 mm | 6.7 px | 2.3 px | 5.0 px | 1.7 px |
| 12 mm | 15.1 px | 5.3 px | 11.2 px | 3.9 px |
| 16 mm | 26.9 px | 9.4 px | 20.0 px | 7.0 px |
| 25 mm | 66.4 px | 23.2 px | 49.1 px | 17.2 px |

Defocus disc on 3.45 µm pixels. The same arithmetic, for your own lens:

```python
def disc_px(focal_mm, pitch_um, focus_mm, board_mm, f_number):
    """Diameter of the defocus disc in pixels, thin lens."""
    c = (focal_mm ** 2 / f_number) * abs(board_mm - focus_mm) / (board_mm * (focus_mm - focal_mm))
    return c / (pitch_um / 1000.0)

for lens in (6, 8, 12, 16, 25):
    print(f"{lens} mm: f/2.8 {disc_px(lens, 3.45, 1000, 500, 2.8):.1f} px, f/8 {disc_px(lens, 3.45, 1000, 500, 8):.1f} px")
```

The board of the test has 30 mm squares and 22 mm markers; at 1 m through a 1500 px focal length a square is 45 px, a marker 33 px, and a bit of a 6 × 6 marker 4.1 px, with its border, or 5.5 px for a 4 × 4 marker. Those are the units the thresholds below are counted in.

## The test

The camera is 1280 × 960 px with a 1500 px focal length and one radial distortion term. Three 10 × 7 boards of 30 mm squares, 300 × 210 mm with a one-square white margin, were rendered pixel by pixel through it.

They are a plain checkerboard, a ChArUco board with 22 mm markers from a 6 × 6 dictionary, and the same board with a 4 × 4 dictionary. The 54 inner corners are at the same places on all three.

One hundred poses, whole in the image, tilted 10 to 40° about a random axis, anywhere in the frame, 0.7 to 1.25 m away, so the squares are 24 to 60 px and 41 px in the median. Sixty more poses at 0.45 to 0.65 m, 74 px squares.

Every board was rendered at every pose, then blurred by a uniform disc of 0, 3, 5, 7, 10, 14, 20 or 28 px, plus the 0.8 px of the sensor and two gray levels of noise.

Five readers: `cv2.aruco.CharucoDetector` with default parameters on each ChArUco board; the same on the 6 × 6 board with `tryRefineMarkers`, `errorCorrectionRate` 1.0, a wider adaptive threshold window and a finer perspective removal.

For the checkerboard, `cv2.findChessboardCornersSB` with the exhaustive and accuracy flags, and `cv2.findChessboardCorners` with `cornerSubPix` in an 11 × 11 window, the legacy pair.

Each reader then calibrated 20 sessions of 20 views drawn from the views it had read, the same draws for every reader, and each calibration was compared with the true camera over the whole image after the best rotation between them was removed.

## Which reader still finds the board

| Disc | Share of a square | ChArUco 6 × 6 | ChArUco 6 × 6, tuned | ChArUco 4 × 4 | Checkerboard, SB | Checkerboard, legacy |
|---|---|---|---|---|---|---|
| 0 px | 0 % | 100 (54) | 98 (54) | 100 (54) | 100 (54) | 100 (54) |
| 3 px | 7 % | 100 (54) | 99 (54) | 100 (54) | 100 (54) | 100 (54) |
| 5 px | 12 % | 86 (33) | 97 (54) | 98 (41) | 100 (54) | 100 (54) |
| 7 px | 17 % | 19 (39) | 85 (54) | 53 (21) | 100 (54) | 100 (54) |
| 10 px | 25 % | 0 | 13 (54) | 9 (14) | 100 (54) | 100 (54) |
| 14 px | 34 % | 0 | 0 | 0 | 100 (54) | 100 (54) |
| 20 px | 49 % | 0 | 0 | 0 | 100 (54) | 99 (54) |
| 28 px | 69 % | 0 | 0 | 0 | 100 (54) | 80 (54) |

Views read out of 100, with the median number of corners returned in brackets; the board has 54. "Share of a square" is the disc over the 41 px median square.

The ChArUco reader lost views at 5 px, and the views it kept came back with 33 corners instead of 54. At 7 px it read 19 views; at 10 px none. The markers are 30 px here and a 6 × 6 bit is 3.7 px, so the reader gave out between 1.4 and 2.7 bits of disc.

The [detection guide](/calibacademy/corner-detection-troubleshooting/) found the same limit for Gaussian blur, half a bit of standard deviation, which is what a disc of two bits amounts to.

The 4 × 4 dictionary has 5.0 px bits on the same 30 px marker and went one step further, 53 % at 7 px. The tuned reader did better than that, 85 % at 7 px with every corner, and still 13 % at 10 px, where the default reader had nothing.

The checkerboard readers did not notice. Both found all 54 corners in every view through 14 px, a third of a square; `findChessboardCornersSB` went on through 28 px, more than two thirds of a square, where the legacy reader began to miss views and took seconds to give up on each.

## What the blur does to the calibration

Reading the board is one thing; where the corners land is another. The table has the corner error against the true corners, the reprojection RMS and the model error at the worst pixel for each reader at each disc it read at least twenty views.

| Disc | Reader | Views read | Corner error | RMS | Model error, worst |
|---|---|---|---|---|---|
| 0 px | ChArUco 6 × 6 | 100 | 0.094 | 0.112 | 1.18 |
| 3 px | ChArUco 6 × 6 | 100 | 0.094 | 0.107 | 0.67 |
| 5 px | ChArUco 6 × 6 | 86 | 0.115 | 0.103 | 0.87 |
| 7 px | ChArUco 6 × 6, tuned | 85 | 0.133 | 0.137 | 1.74 |
| 7 px | ChArUco 4 × 4 | 53 | 0.143 | 0.131 | 1.82 |
| 0 px | Checkerboard, SB | 100 | 0.049 | 0.051 | 0.63 |
| 5 px | Checkerboard, SB | 100 | 0.055 | 0.048 | 0.55 |
| 10 px | Checkerboard, SB | 100 | 0.070 | 0.051 | 0.51 |
| 14 px | Checkerboard, SB | 100 | 0.100 | 0.050 | 0.60 |
| 20 px | Checkerboard, SB | 100 | 0.242 | 0.059 | 0.68 |
| 28 px | Checkerboard, SB | 100 | 0.893 | 0.132 | 2.53 |
| 0 px | Checkerboard, legacy | 100 | 0.040 | 0.072 | 0.58 |
| 10 px | Checkerboard, legacy | 100 | 0.046 | 0.064 | 0.31 |
| 14 px | Checkerboard, legacy | 100 | 0.062 | 0.073 | 0.50 |
| 20 px | Checkerboard, legacy | 99 | 0.196 | 0.206 | 3.55 |
| 28 px | Checkerboard, legacy | 80 | 1.516 | 1.830 | 20.92 |

Medians over 20 sessions of 20 views; corner error is the median over the views read, in px. Model error is the distance between the solved camera and the true one at the worst pixel of the image.

The checkerboard corners held. `findChessboardCornersSB` found them to 0.05 px when sharp and still to 0.10 px through a 14 px disc; the model stayed between 0.5 and 0.7 px all the way to 20 px, within the scatter of the sharp case.

Only at 28 px did it reach 2.5 px. The reprojection RMS did not move until 28 px either.

The legacy reader was as good up to 14 px and then came apart: at 20 px its corners were 0.2 px off and the model 3.55 px; at 28 px the corners were 1.5 px off and the model 21 px, with an RMS of 1.8 px that at least said so.

Its 11 × 11 window is smaller than the blurred corner by then. Past a third of a square, use the SB reader.

The ChArUco corners were coarser from the start. On the same views, sharp, the ChArUco reader placed them at 0.094 px against 0.049 for the SB reader, and the twenty-view models followed, 1.18 against 0.63 px. The blur that the marker reader survived did not change that much; the views it lost did.

The tuned reader's 85 views at 7 px calibrated to 1.74 px, worse than any checkerboard case through 20 px. It reads the board; it does not make the corners better.

## The larger board

The same discs on the near board, 74 px squares and 54 px markers, 6.8 px per bit.

| Disc | Share of a square | ChArUco 6 × 6 | ChArUco 6 × 6, tuned | ChArUco 4 × 4 | Checkerboard, SB | Checkerboard, legacy | SB model error, worst |
|---|---|---|---|---|---|---|---|
| 0 px | 0 % | 60 | 59 | 60 | 60 | 60 | 0.18 |
| 10 px | 14 % | 56 | 59 | 60 | 60 | 60 | 0.17 |
| 20 px | 27 % | 0 | 2 | 0 | 60 | 59 | 0.44 |
| 28 px | 38 % | 0 | 0 | 0 | 60 | 54 | 0.92 |
| 40 px | 54 % | 0 | 0 | 0 | 0 | 14 | — |

Views read out of 60. The last column is the median model error of the SB calibration.

The thresholds moved with the marker. The ChArUco reader read 56 of 60 views at 10 px, 1.5 bits, and none at 20 px, 3 bits, the same rule as on the small board one step up.

The SB reader read everything through 28 px and calibrated to 0.92 px; at 40 px it found nothing, while the legacy reader still found 14 views, with corners 1.9 px off.

Doubling the squares roughly doubles the disc either board can take, which is the whole case for a larger board when the camera cannot be focused on it.

## What the tuned reader did

Each setting alone on the 6 × 6 board, at the two discs where the default reader was losing views.

| Reader setting | 5 px disc | 7 px disc |
|---|---|---|
| Default | 81 (38) | 18 (40) |
| tryRefineMarkers | 97 (54) | 47 (54) |
| errorCorrectionRate 1.0 | 96 (50) | 45 (26) |
| perspectiveRemovePixelPerCell 8, margin 0.3 | 92 (45) | 30 (21) |
| adaptiveThreshWinSizeMax 73 | 83 (37) | 20 (33) |
| polygonalApproxAccuracyRate 0.05 | 81 (38) | 18 (40) |
| All of the above | 97 (54) | 79 (54) |

Views read out of 100, median corners in brackets. A separate render of the same poses, so the default row differs a little from the first table.

`tryRefineMarkers` is the one to switch on: once a few markers are read, it projects the rest of the board from them and recovers the corners the bit reader could not, which is why its views come back complete.

Raising `errorCorrectionRate` to 1.0 admits markers with more wrong bits, and the two together carry most of the gain. None of it reached 10 px.

## A ChArUco board read as a checkerboard

A ChArUco board is a checkerboard with markers in its white squares, and the checkerboard readers will often accept it, blurred or not. We tried that on the 6 × 6 board.

| Disc | Legacy reader | Corner error | Model error, worst | SB reader | Corner error | Model error, worst |
|---|---|---|---|---|---|---|
| 0 px | 100 | 0.476 | 4.76 | 67 | 0.146 | 4.72 |
| 5 px | 100 | 0.279 | 3.58 | 64 | 0.154 | 3.14 |
| 7 px | 100 | 0.633 | 8.85 | 59 | 0.167 | 3.14 |
| 10 px | 100 | 1.000 | 8.91 | 53 | 0.325 | 2.25 |
| 14 px | 96 | 1.524 | 22.14 | 45 | 0.669 | 5.36 |

Views read out of 100; corner error and model error as above.

The legacy reader found the board in every view and placed the corners 0.3 to 1.5 px off: the marker is 4 mm from the corner, inside the 11 × 11 refinement window, and pulls it.

The SB reader placed the corners it found better but found the board in about half the views, and its models were 2 to 5 px wrong too. Neither is a calibration; a ChArUco board that is too blurred for its markers is too blurred, full stop.

## A check you can run

Put the calibration images in a folder and run this with the board's square count. It runs the checkerboard readers, and the ChArUco reader if you give the square, marker and dictionary, measures the width of the black-to-white edges, and says where that sits against the thresholds above.

```python
"""How blurred is the board in your images, and which reader still finds it?

    python blur_check.py images/ cols rows [square_mm marker_mm dict]

cols and rows count the squares of the board (10 7 for ours). With the last three arguments the folder is read as a
ChArUco board as well (DICT_6X6_250 for ours); without them only the checkerboard readers run. For each image it prints
which readers found the board, the square size in pixels and the width of the black-to-white edges, measured between
neighboring corners: the 10 to 90 % rise in pixels and the Gaussian sigma that gives it. Then a summary against the
thresholds we measured on rendered boards.
"""
import sys, glob, warnings, numpy as np, cv2
from scipy.optimize import curve_fit
from scipy.special import erf
warnings.simplefilter("ignore")                # curve_fit warns about the covariance on perfect fits

def edge_segments(corners, pattern, rim):
    """Pairs of neighboring corners whose joining segment lies on a black-to-white edge. Inner edges on a checkerboard;
    on a ChArUco board the white squares hold markers, so the rim of the board is used, one square outward from the
    outer corners, where black squares meet the white margin."""
    c = corners.reshape(pattern[1], pattern[0], 2)
    if not rim:
        return [(c[r, k], c[r, k + 1]) for r in range(pattern[1]) for k in range(pattern[0] - 1)]
    top, bottom = 2 * c[0] - c[1], 2 * c[-1] - c[-2]; left, right = 2 * c[:, 0] - c[:, 1], 2 * c[:, -1] - c[:, -2]
    return [(line[k], line[k + 1]) for line in (top, bottom, left, right) for k in range(len(line) - 1)]

def edge_width(img, corners, pattern, rim=False, half=14):
    """Median 10-90 % rise width of the black-to-white edges, in pixels, from an error-function fit across each edge."""
    s = np.arange(-half, half + 0.5, 0.5); widths = []
    for a, b in edge_segments(corners, pattern, rim):
        mid = (a + b) / 2; d = b - a; d /= np.linalg.norm(d); nrm = np.array([-d[1], d[0]])
        xy = mid[None, :] + s[:, None] * nrm[None, :]
        prof = cv2.remap(img.astype(np.float32), xy[:, 0].astype(np.float32).reshape(-1, 1), xy[:, 1].astype(np.float32).reshape(-1, 1), cv2.INTER_LINEAR).ravel()
        try:
            p, _ = curve_fit(lambda x, lo, hi, x0, sg: lo + (hi - lo) * 0.5 * (1 + erf((x - x0) / (abs(sg) * np.sqrt(2)))),
                             s, prof, p0=(prof.min(), prof.max(), 0.0, 2.0), maxfev=2000)
        except RuntimeError:
            continue
        if abs(p[1] - p[0]) > 60 and abs(p[2]) < half * 0.6: widths.append(2.563 * abs(p[3]))
    return float(np.median(widths)) if widths else float("nan"), len(widths)

def square_px(corners, pattern):
    c = corners.reshape(pattern[1], pattern[0], 2)
    return float(np.median(np.linalg.norm(np.diff(c, axis=1), axis=2)))

def main(folder, cols, rows, square=None, marker=None, dict_name=None):
    pattern = (cols - 1, rows - 1)
    det = None
    if dict_name:
        board = cv2.aruco.CharucoBoard((cols, rows), square, marker, cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, dict_name)))
        det = cv2.aruco.CharucoDetector(board); n_all = (cols - 1) * (rows - 1)
    files = sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg"))
    rows_out = []
    for f in files:
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        ok_sb, c_sb = cv2.findChessboardCornersSB(img, pattern, cv2.CALIB_CB_NORMALIZE_IMAGE | cv2.CALIB_CB_EXHAUSTIVE | cv2.CALIB_CB_ACCURACY)
        ok_old, c_old = cv2.findChessboardCorners(img, pattern, cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        n_ch = 0
        if det is not None:
            cc, ci, _, _ = det.detectBoard(img)
            n_ch = 0 if ci is None else len(ci)
        full = c_sb if ok_sb else (c_old if ok_old else None)
        readers = ", ".join([s for s, ok in (("SB", ok_sb), ("legacy", ok_old), (f"ChArUco {n_ch}/{n_all}" if det is not None else "", n_ch >= 6)) if ok and s])
        if full is None and det is not None and n_ch == n_all and ci is not None and np.array_equal(ci.ravel(), np.arange(n_all)):
            full = cc
        if full is None:
            print(f"{f}: no reader found the whole board" + (f" (ChArUco {n_ch} corners)" if det is not None else "")); rows_out.append((f, readers, None, None)); continue
        full = full.reshape(-1, 2).astype(np.float32)
        sq = square_px(full, pattern); w, n = edge_width(img, full, pattern, rim=dict_name is not None)
        rows_out.append((f, readers, sq, w))
        print(f"{f}: {readers or 'nothing'}; square {sq:.0f} px; edge 10-90 % width {w:.1f} px (sigma {w / 2.563:.1f} px) from {n} edges")
    good = [r for r in rows_out if r[3] is not None and np.isfinite(r[3])]
    if not good: print("no image gave an edge width; the board was not found whole in any of them"); return
    sq = np.median([r[2] for r in good]); w = np.median([r[3] for r in good])
    disc = 4 * np.sqrt(max((w / 2.563) ** 2 - 0.8 ** 2, 0.0))             # a disc of diameter d has the spread of a Gaussian of d/4
    n_sb = sum(1 for r in rows_out if "SB" in r[1]); n_old = sum(1 for r in rows_out if "legacy" in r[1])
    print(f"\n{len(good)} of {len(files)} images measured: squares {sq:.0f} px, edge width {w:.1f} px, a defocus disc of about {disc:.0f} px, {disc / sq * 100:.0f} % of a square")
    if det is not None:
        bit = marker / square * sq / (int(dict_name.split("_")[1][0]) + 2); n_ch = sum(1 for r in rows_out if "ChArUco" in r[1])
        print(f"markers {marker / square * sq:.0f} px, {bit:.1f} px per bit; the disc is {disc / bit:.1f} bits wide")
        print(f"ChArUco reader: {n_ch} of {len(files)} images. On rendered boards it read nearly every view with the disc under 1.4 bits, lost most by 2 and all by 2.7")
        if n_ch < len(files) and (n_sb or n_old):
            print("the checkerboard readers see this board but the markers pull their corners 0.3 to 1 px: do not calibrate a ChArUco board from them")
    else:
        print(f"findChessboardCornersSB: {n_sb} of {len(files)} images; findChessboardCorners: {n_old} of {len(files)}")
        print("on rendered boards SB read every view and calibrated within 0.7 px up to a disc of half a square, and read none at 40 px; the legacy reader degraded past a third of a square")
    if disc / sq > 0.5: print("the disc is wider than half a square: stop down, move the board nearer the focus, or use a larger board; do not refocus the camera to fix it")
    elif det is not None and disc / bit > 1.4: print("too blurred for the marker reader and not for a checkerboard: stop down, bring the board nearer the focus, or calibrate with a checkerboard of the same size")
    else: print("the blur is within what the readers tolerated in our test")

if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0], int(a[1]), int(a[2]), *([float(a[3]), float(a[4]), a[5]] if len(a) > 5 else []))
```

On eight rendered views of the ChArUco board behind a 10 px disc it printed this:

```text
/tmp/defocus/charuco/view_00.png: legacy; square 31 px; edge 10-90 % width 7.3 px (sigma 2.9 px) from 26 edges
/tmp/defocus/charuco/view_01.png: SB, legacy; square 48 px; edge 10-90 % width 7.3 px (sigma 2.8 px) from 26 edges
/tmp/defocus/charuco/view_02.png: SB, legacy; square 46 px; edge 10-90 % width 7.2 px (sigma 2.8 px) from 26 edges
/tmp/defocus/charuco/view_03.png: legacy; square 38 px; edge 10-90 % width 7.2 px (sigma 2.8 px) from 26 edges
/tmp/defocus/charuco/view_04.png: SB, legacy; square 43 px; edge 10-90 % width 7.3 px (sigma 2.9 px) from 26 edges
/tmp/defocus/charuco/view_05.png: SB, legacy; square 50 px; edge 10-90 % width 7.1 px (sigma 2.8 px) from 26 edges
/tmp/defocus/charuco/view_06.png: legacy; square 36 px; edge 10-90 % width 7.2 px (sigma 2.8 px) from 26 edges
/tmp/defocus/charuco/view_07.png: SB, legacy; square 46 px; edge 10-90 % width 7.3 px (sigma 2.8 px) from 26 edges

8 of 8 images measured: squares 44 px, edge width 7.2 px, a defocus disc of about 11 px, 25 % of a square
markers 32 px, 4.0 px per bit; the disc is 2.7 bits wide
ChArUco reader: 0 of 8 images. On rendered boards it read nearly every view with the disc under 1.4 bits, lost most by 2 and all by 2.7
the checkerboard readers see this board but the markers pull their corners 0.3 to 1 px: do not calibrate a ChArUco board from them
too blurred for the marker reader and not for a checkerboard: stop down, bring the board nearer the focus, or calibrate with a checkerboard of the same size
```

The edge width comes out the same on the checkerboard rendered behind the same disc, 7.4 px, so the measure does not care which board it is looking at.

The disc it infers, 11 px, assumes a sharp sensor behind the lens; a soft lens or a Bayer filter adds to the width, so take it as an upper bound on the defocus.

A width of 7 px is a fifth of a 41 px square, and that is where the ChArUco reader stops and the checkerboard carries on.

## What we expected and did not find

- **That the 4 × 4 dictionary would go much further.** Its bits are a third larger, and it went one step further, not three. The marker has to be read as a whole, not bit by bit, and the whole marker blurs at its edges first.
- **That the SB reader's corners would be as good as the legacy reader's when sharp.** They were not quite: 0.049 against 0.040 px. The legacy reader won while the blur fitted inside its window and lost badly once it did not.
- **That reading the blurred ChArUco board as a checkerboard would be a usable fallback.** The legacy reader read it every time, but the markers sit 4 mm from the corners and drag them 0.3 to 1 px. The RMS said 0.4 to 0.9 px; the model was 4 to 9 px wrong.
- **That the tuned reader would move the calibration, not only the detection.** It read 85 views at 7 px where the default read 19, and calibrated to 1.74 px from them, no better than the default on the views it had.

## What to do

- Decide the focus and aperture from the work, and leave them. Then choose the board for the blur you get, not the other way round.
- If the board is at a different distance from the focus, compute the disc from the table or the function above. Under about 1.4 marker bits a ChArUco board is fine; from 2 bits it is not, and a checkerboard of the same size is, through half a square.
- Use `cv2.findChessboardCornersSB` on a blurred checkerboard. The legacy reader is as accurate to a third of a square and slow and wrong beyond it.
- If it has to be ChArUco, switch on `tryRefineMarkers` and raise `errorCorrectionRate`; that buys one step. Do not read the blurred ChArUco board with the checkerboard readers.
- Stopping down two stops halves the disc; a board twice the size halves it again in square units. Both are cheaper than a refocus.
- If the camera must be refocused for the job, calibrate at the new focus and treat the old calibration as gone.
- Run the script above on the images before calibrating, and compare the edge width with the square size.

## What this test is not

- **Simulation.** Rendered images, a flat board, even light, a uniform disc for the defocus. A real lens blurs more at the edges of the field than in the middle, its disc is not uniform, and a Bayer sensor adds its own softening. The thresholds are where the readers stopped on clean images; on real ones they come earlier.
- **One camera, one board family.** A 1500 px focal length on a 1280 × 960 sensor and 10 × 7 boards of 30 mm squares at 41 and 74 px. Count the thresholds in bits and in squares, not in pixels, to carry them over.
- **Two pose sets.** One hundred and sixty poses, with twenty sessions drawn from each. Enough to see 0 % against 100 %, and 0.6 px against 1.2; not enough to rank 0.51 against 0.60.
- **OpenCV's readers at one version, default parameters except where stated.** Another detector, or a larger refinement window for the legacy reader, moves the checkerboard numbers; the marker limit is the markers'.
- **Defocus only.** Motion blur is directional and moves corners along its direction; this test says nothing about it. The [board stillness guide](/calibacademy/how-still-calibration-board/) does.

The scripts and the saved results are in our repository under `docs/content/experiments/defocus/`.

## Common problems

| Symptom | Likely cause | What to do |
|---|---|---|
| ChArUco board found in some views, with 20 to 40 corners instead of all | Defocus disc of 1.5 to 2 marker bits | Stop down, bring the board nearer the focus, or switch on tryRefineMarkers; a checkerboard of the same size reads through it |
| ChArUco board not found at all, image looks only slightly soft | Disc over about 2.5 bits; the bits have merged | Larger board or markers, or a checkerboard; do not refocus unless the work needs the new focus |
| Checkerboard found, calibration poor, RMS over 0.2 px | Legacy reader on a blur wider than its window | Use cv2.findChessboardCornersSB, or stop down |
| Checkerboard not found by the SB reader, found by the legacy one | Disc near or over half a square | Not a usable image; the legacy corners are 1 to 2 px off |
| ChArUco board found by cv2.findChessboardCorners, calibration several px wrong | The markers pull the refined corners | Do not calibrate a ChArUco board as a checkerboard |
| Board sharp in the middle of the image, soft at the edges | Field curvature or a tilted lens | Those views still calibrate if the SB reader reads them; the check script reports the width per image |

## Next steps

- [Must you calibrate at the working distance?](/calibacademy/calibration-working-distance/) for why the board may sit away from the focus in the first place.
- [Do you need to recalibrate after refocusing?](/calibacademy/recalibrate-after-refocusing/) for what the focus ring changes and what the aperture does not.
- [ChArUco vs checkerboard vs AprilGrid](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/) for the other things that decide between the patterns.
- [Why your board is not detected](/calibacademy/corner-detection-troubleshooting/) for marker size, tilt, exposure and glare.
- A [checkerboard on aluminum](/targets/checkerboard-aluminum/) at 400 × 300 mm has 40 mm squares that stay readable through more defocus than any marker; a [ChArUco board](/targets/charuco-aluminum/) is the one to pick when views may be partial and the focus is right.
