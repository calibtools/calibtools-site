---
title: "Stereo camera calibration: what matters?"
description: "We calibrated a rendered stereo pair 240 times. Depth 1 m away was off by 12 mm with 5 pairs and 1.8 mm with 20; a board moved 1 mm between shots cost 13 mm."
date: 2026-11-30
updated: 2026-11-30
readingTime: "9 min"
keyRule: "Twenty pairs of a ChArUco board spread over both images put depth 1 m away within 2 mm; five pairs gave 12 mm. The baseline was right to 0.05 mm from five pairs on. What hurt most: the board held in the middle (123 mm), a board that moved 1 mm between the two exposures (13 mm, and the RMS shows it), and a square size entered 1 % wrong (1 % on every distance)."
related: ["opencv-camera-calibration", "how-many-calibration-images", "reprojection-error", "calibration-target-size", "multi-board-marker-ids", "hand-eye-calibration-opencv", "recalibrate-after-refocusing", "stereo-fisheye-calibration", "circle-grid-half-turn", "temperature-calibration-drift"]
products: ["charuco-aluminum", "multi-camera-target"]
sampleFiles: []
faq:
  - q: "How many image pairs does stereo calibration need?"
    a: "In our rendered sessions, five pairs left depth 1 m away off by 12 mm at the worst point of the image, ten by 4 mm, twenty by under 2 mm, forty by 1.2 mm. The baseline length was within 0.05 mm from five pairs on. Twenty pairs spread over both images is where the gain slowed down."
  - q: "Does the board have to be fully visible in both cameras?"
    a: "Not with a ChArUco board. Pairs in which the board ran out of one or both images, with 11 to 50 corners common to both, gave a better result than pairs with the whole board inside: 1.1 mm against 1.8 mm at 1 m. The cut-off views put corners near the image edges, where the lens model needs them."
  - q: "Should I calibrate each camera first and fix the intrinsics for the stereo step?"
    a: "In our test it was worse. Fixing intrinsics from the same pairs gave 2.6 mm at 1 m against 1.8 mm when stereoCalibrate was allowed to refine them, and 36 mm against 15 mm at 3 m. Fixing intrinsics from a separate twenty-image session per camera was no better. Let the stereo step refine the intrinsics it was given."
  - q: "What does a stereo RMS of 0.1 px mean for depth?"
    a: "On its own, little. Our sessions reported 0.10 to 0.12 px whether depth 1 m away was off by 1 mm or by 123 mm. The RMS did rise when the board moved between the two exposures: 0.47 px for 1 mm of movement, 1.5 px for 3 mm. A stereo RMS well above your single-camera RMS points at synchronisation, not at the lens."
  - q: "How do I check a stereo calibration without a known object?"
    a: "Rectify held-out pairs and look at the row difference of matching corners: 0.12 px in our good sessions, 0.36 px when the board had only been held in the middle, 0.46 px when it moved 1 mm between exposures. Then calibrate on random halves of your pairs and see how far a point 1 m away moves between them. The script in the guide does both."
---

We rendered a ChArUco board in front of two cameras with known lenses and a known baseline, calibrated the pair with OpenCV's `stereoCalibrate` under twelve conditions, twenty sessions each, and measured how far the depth it gives is from the truth.

![Worst depth error 1 m away for eight ways of calibrating one stereo pair: 5 pairs 12 mm, 20 pairs 1.8 mm, board partly out of frame 1.1 mm, board held in the middle 123 mm, board moved 1 mm between shots 13 mm, squares 1 % too large 12 mm.](../../assets/guides/stereo-depth-error-by-session.svg)

All of it is simulation with one pair of cameras and one board. The last section says what that leaves out.

## The short answer

Twenty pairs with the board spread over both images and tilted 10 to 40° put the depth of a point 1 m away within 1.8 mm everywhere in the image. Five pairs gave 12 mm, ten gave 4 mm, forty gave 1.2 mm.

The baseline length was right to 0.05 mm from five pairs on. What improves with more pairs is the lens model, and the lens model is where depth error comes from.

Three things cost more than too few pairs. The board held in the middle of both images, nearly square to the cameras: 123 mm at 1 m. The board moving 1 mm between the left and right exposure: 13 mm. The square size typed in 1 % too large: 1 % on every distance, 12 mm at 1 m.

The RMS from `stereoCalibrate` was 0.10 to 0.12 px in every session that was not synchronised wrong. It does not tell the 1 mm sessions from the 123 mm ones. It does catch the moving board: 0.47 px for 1 mm, 1.5 px for 3 mm.

Letting `stereoCalibrate` refine the intrinsics was better than fixing them, whether they came from the same pairs or from a separate session per camera. And a board that runs out of one image is not a lost pair: those pairs did better than the whole-board ones.

## The test

- **Cameras.** Two 1280 × 960 px cameras, focal lengths 1500 and 1485 px, one radial term each (k1 = −0.12 and −0.10), principal points a few pixels apart, as two units of the same model would be. The right camera sits 120.0 mm to the right, toed in 1.5°, rolled 0.3°, and offset by 1 mm in height and 2 mm in depth.
- **Board.** A 10 × 7 ChArUco board, 30 mm squares, 22 mm markers, DICT_6X6_250. In the shop it is the [ChArUco board](/targets/charuco-aluminum/).
- **Images.** Every pixel of each camera is traced through its true lens onto the board; 0.8 px blur and 2 gray levels of noise are added. Corners come from OpenCV's `CharucoDetector`. Across the pool the worst corner was 0.68 px from the truth; in 84 % of the pairs every corner was within 0.3 px.
- **Pairs.** 300 "spread" pairs: whole board in both images, long side 28 to 50 % of the image width square-on, tilted 10 to 40°, anywhere in the overlap. 60 "middle" pairs: near the center, tilted at most 8°. 200 "partial" pairs: the board runs out of at least one image, 40 % or more of its corners still inside. 100 pairs at one distance, 0.95 to 1.05 m.
- **Solver.** Per camera `calibrateCamera` on its own views, then `stereoCalibrate` on the corners common to both images with `CALIB_USE_INTRINSIC_GUESS`, so that the stereo step refines the intrinsics. Where a row says otherwise, that is the only change. 60 spread pairs are never drawn; they are the held-out set.
- **Sessions.** For each condition, 20 sessions draw their pairs at random from the pool. The numbers below are medians over the 20.

Because the true pair is known, we can measure what a real session cannot. We take points 1 m and 3 m in front of the left camera on a grid over the image, project them through the true cameras, and triangulate the pixel pairs with the solved model.

"Depth error" is how far the triangulated point is from the left camera compared with the truth; a hidden rotation of the whole pair cannot change that distance. "Worst" is the worst grid point; "typical" is the median grid point.

For scale: with this baseline and focal length, one pixel of disparity is 5.6 mm at 1 m and 50 mm at 3 m.

## How many pairs

| Pairs | RMS (px) | Baseline error (mm) | Angle error (°) | Depth error 1 m, worst (mm) | Depth error 3 m, worst (mm) | Sessions worse than 5 mm at 1 m | Rectified rows, held-out (px) |
|---|---|---|---|---|---|---|---|
| 5 | 0.107 | +0.05 | 0.19 | 12.1 | 105 | 18 of 20 | 0.14 |
| 10 | 0.114 | +0.05 | 0.07 | 4.3 | 47.5 | 9 of 20 | 0.12 |
| 20 | 0.111 | 0.00 | 0.07 | 1.8 | 15.5 | 2 of 20 | 0.12 |
| 40 | 0.110 | +0.01 | 0.04 | 1.2 | 10.7 | 0 of 20 | 0.12 |

The baseline is right from the start: 0.05 mm on 120 mm with five pairs. The angle between the cameras settles by ten pairs. The depth error keeps falling because the lens models keep improving, and a lens model that is 0.3 px wrong at an image corner is 1.7 mm of depth at 1 m and 15 mm at 3 m.

The RMS column does not move, and neither does the row check on held-out pairs. Both measure the fit at the corners that were seen. The [single-camera count](/calibacademy/how-many-calibration-images/) behaves the same way, for the same reason.

## Let the stereo step refine the intrinsics

| Intrinsics | RMS (px) | Depth error 1 m, worst (mm) | Depth error 3 m, typical (mm) | Depth error 3 m, worst (mm) |
|---|---|---|---|---|
| From the 20 pairs, refined by stereoCalibrate | 0.111 | 1.8 | 1.7 | 15.5 |
| From the 20 pairs, fixed (CALIB_FIX_INTRINSIC) | 0.116 | 2.6 | 9.4 | 36.3 |
| From a separate 20-image session per camera, fixed | 0.116 | 3.1 | 9.3 | 35.3 |

The usual advice is to calibrate each camera first and fix the intrinsics for the stereo step, and we expected the separate session to win, because its images cover each sensor on its own. It did not.

With the intrinsics fixed, a small focal-length error in one camera is left for the relative rotation to absorb, and at 3 m the typical depth error was five times higher.

The joint refinement has forty images and the rigid link between the cameras to work with. In this test that was worth more than the extra coverage of a separate session.

We did not test a separate session with more images, or a pair whose fields of view barely overlap, where fixing may be the only option.

## Where the board was

| Views, 20 pairs each | RMS (px) | Depth error 1 m, worst (mm) | Depth error 3 m, worst (mm) | Rectified rows, held-out (px) |
|---|---|---|---|---|
| Spread over both images, whole board inside | 0.111 | 1.8 | 15.5 | 0.12 |
| Spread, board partly out of one or both images | 0.104 | 1.1 | 11.2 | 0.12 |
| Held in the middle, nearly square to the cameras | 0.106 | 123 | 609 | 0.36 |
| Spread, all at one distance (0.95 to 1.05 m) | 0.102 | 1.9 | 22.1 | 0.12 |

The partial pairs had 11 to 50 corners common to both images, 30 on a typical pair, against 54 for the whole board. They still won, because a third of their corners lie in the outer 10 % of the image, where the whole-board pairs put 6 %.

With a ChArUco board every corner has an ID, so the common corners are matched without the whole board. A plain checkerboard loses the pair.

The middle pairs gave a baseline within 0.11 mm and an RMS like everyone else, and a depth error of 123 mm at 1 m. The row check on held-out pairs did show it, 0.36 px against 0.12.

That is the one case on this page where a check on image data tells you something, because the held-out boards go where the middle boards never went.

One distance is fine at that distance and worse away from it: 1.9 mm at 1 m, same as the spread set, 22 mm at 3 m instead of 15.5. Calibrate at the distances you will measure at, or at two.

## What the RMS does catch

| Condition, 20 spread pairs | RMS (px) | Baseline error (mm) | Depth error 1 m, typical (mm) | Depth error 1 m, worst (mm) | Rectified rows, held-out (px) |
|---|---|---|---|---|---|
| Square size entered 1 % too large | 0.110 | +1.22 | 10.4 | 12.2 | 0.12 |
| Board moved 1 mm between the two exposures | 0.471 | +0.29 | 2.1 | 13.0 | 0.46 |
| Board moved 3 mm between the two exposures | 1.483 | +0.50 | 6.3 | 43.7 | 1.23 |

The square size sets the scale of everything. Typed in 1 % too large, the baseline comes out 1 % long and every distance 1 % long, with no trace in the RMS or the row check.

Measure the squares on the board you hold, not the ones in the file you printed, as the [printed-target guide](/calibacademy/printed-target-costs-half-a-pixel/) shows.

The moving board is the one fault on this page that the RMS reports. In a stereo pair the two images must show the board in the same place; 1 mm of movement at 1 m is 1.5 px, and the solver cannot fit both.

If your stereo RMS is several times your single-camera RMS, look at the trigger before you look at the lens. Hardware sync, or a board on a stand, fixes it; the [board-motion guide](/calibacademy/how-still-calibration-board/) covers the single-camera side.

## A check you can run

The script below calibrates a stereo pair from a folder of `left_NN.png` and `right_NN.png` images of a ChArUco board, rectifies all pairs and reports the worst row difference. Then it calibrates on ten random halves and reports how far a point 1 m away moves between them.

Edit the board line for yours. It needs numpy and opencv-contrib-python 4.7 or later.

```python
import sys, glob, numpy as np, cv2
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float32)

def corners(path):
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    return (ci.ravel(), cc.reshape(-1, 2).astype(np.float32)) if ci is not None and len(ci) >= 6 else (None, None), img.shape[::-1]

pairs = []
for lf in sorted(glob.glob(folder + "/left_*.png")):
    (idl, cl), size = corners(lf); (idr, cr), _ = corners(lf.replace("left_", "right_"))
    if idl is None or idr is None: continue
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    if len(com) >= 6: pairs.append((obj_all[idl], cl, obj_all[idr], cr, obj_all[com], cl[ia], cr[ib]))
print(f"{len(pairs)} pairs with corners in both images")

def calibrate(subset):
    p = [pairs[i] for i in subset]
    _, K1, d1, _, _ = cv2.calibrateCamera([x[0] for x in p], [x[1] for x in p], size, None, None)
    _, K2, d2, _, _ = cv2.calibrateCamera([x[2] for x in p], [x[3] for x in p], size, None, None)
    rms, K1, d1, K2, d2, R, T, _, _ = cv2.stereoCalibrate([x[4] for x in p], [x[5] for x in p], [x[6] for x in p], K1, d1, K2, d2, size,
                                                         flags=cv2.CALIB_USE_INTRINSIC_GUESS)
    return rms, K1, d1, K2, d2, R, T.ravel()

def epipolar_rows(cal):
    """Per pair: worst row difference of matching corners after rectification, in pixels."""
    _, K1, d1, K2, d2, R, T = cal
    R1, R2, P1, P2, _, _, _ = cv2.stereoRectify(K1, d1, K2, d2, size, R, T, alpha=-1)
    worst = []
    for _, _, _, _, _, a, b in pairs:
        yl = cv2.undistortPoints(a.reshape(-1, 1, 2), K1, d1, R=R1, P=P1).reshape(-1, 2)[:, 1]
        yr = cv2.undistortPoints(b.reshape(-1, 1, 2), K2, d2, R=R2, P=P2).reshape(-1, 2)[:, 1]
        worst.append(np.abs(yl - yr).max())
    return np.array(worst)


def triangulate(cal, pl, pr):
    _, K1, d1, K2, d2, R, T = cal
    nl = cv2.undistortPoints(pl.reshape(-1, 1, 2), K1, d1).reshape(-1, 2).T; nr = cv2.undistortPoints(pr.reshape(-1, 1, 2), K2, d2).reshape(-1, 2).T
    X = cv2.triangulatePoints(np.hstack([np.eye(3), np.zeros((3, 1))]), np.hstack([R, T.reshape(3, 1)]), nl, nr)
    return (X[:3] / X[3]).T

full = calibrate(range(len(pairs)))
rms, K1, d1, K2, d2, R, T = full
ang = np.degrees(np.linalg.norm(cv2.Rodrigues(R)[0]))
print(f"all {len(pairs)} pairs: RMS {rms:.3f} px, baseline {np.linalg.norm(T):.2f} mm, cameras turned {ang:.2f} deg to each other, fx {K1[0,0]:.1f} / {K2[0,0]:.1f}")
rows = epipolar_rows(full)
print(f"rectified rows: worst {rows.max():.2f} px (pair {rows.argmax()}), median over pairs {np.median(rows):.2f} px")

# points 1 m from the left camera, as the full calibration sees them, re-measured by calibrations from random halves
xs, ys = np.meshgrid(np.arange(40, size[0], 80, dtype=np.float64), np.arange(40, size[1], 80, dtype=np.float64))
pl = np.stack([xs.ravel(), ys.ravel()], 1)
X = np.hstack([cv2.undistortPoints(pl.reshape(-1, 1, 2), K1, d1).reshape(-1, 2) * 1000.0, np.full((len(pl), 1), 1000.0)])
pr = cv2.projectPoints(X, cv2.Rodrigues(R)[0], T, K2, d2)[0].reshape(-1, 2)
keep = (pr[:, 0] > 0) & (pr[:, 0] < size[0]) & (pr[:, 1] > 0) & (pr[:, 1] < size[1]); X, pl, pr = X[keep], pl[keep], pr[keep]
rng = np.random.default_rng(0)
base, typical, worst, where = [], [], 0.0, None
for _ in range(10):
    half = rng.choice(len(pairs), len(pairs) // 2, replace=False)
    cal = calibrate(half)
    base.append(np.linalg.norm(cal[6]))
    e = np.abs(np.linalg.norm(triangulate(cal, pl, pr), axis=1) - np.linalg.norm(X, axis=1))
    typical.append(np.median(e))
    if e.max() > worst: worst, where = e.max(), pl[e.argmax()]
print(f"10 random halves: baseline {min(base):.2f} to {max(base):.2f} mm")
print(f"points 1 m away move by {max(typical):.1f} mm over most of the image, and by up to {worst:.0f} mm at pixel ({where[0]:.0f}, {where[1]:.0f})")
print("If the halves disagree by more than your depth budget, take more pairs; put the board where the worst pixel is.")
```

On 20 of our spread rendered pairs it printed:

```text
20 pairs with corners in both images
all 20 pairs: RMS 0.105 px, baseline 120.05 mm, cameras turned 1.57 deg to each other, fx 1500.3 / 1486.4
rectified rows: worst 0.38 px (pair 7), median over pairs 0.26 px
10 random halves: baseline 119.92 to 120.08 mm
points 1 m away move by 1.2 mm over most of the image, and by up to 78 mm at pixel (120, 40)
If the halves disagree by more than your depth budget, take more pairs; put the board where the worst pixel is.
```

On the first 8 of them:

```text
8 pairs with corners in both images
all 8 pairs: RMS 0.142 px, baseline 120.24 mm, cameras turned 1.38 deg to each other, fx 1502.1 / 1485.4
rectified rows: worst 0.50 px (pair 7), median over pairs 0.27 px
10 random halves: baseline 120.04 to 120.78 mm
points 1 m away move by 4.6 mm over most of the image, and by up to 130 mm at pixel (1240, 920)
If the halves disagree by more than your depth budget, take more pairs; put the board where the worst pixel is.
```

The true baseline is 120.02 mm and the true angle 1.53°. The halves agree on the baseline either way; they disagree on depth over most of the image by 1.2 mm with 20 pairs and 4.6 mm with 8, and at one image corner by far more.

That corner is where no board was. Against the truth, the full 20-pair calibration is 2.2 mm wrong there, and the worst of the ten-pair halves 77 mm: with few pairs the higher distortion terms run free where no corner holds them. The check finds that tail and names the pixel.

## What we expected and did not find

- **That the baseline would need many pairs.** It did not. 0.05 mm with five pairs. The baseline comes from the board's square size; everything that improves with more pairs is in the lenses.
- **That fixed intrinsics from a separate session would be best.** They were the worst of the three, 3.1 mm against 1.8 mm at 1 m and five times the typical error at 3 m.
- **That a board cut off by the image edge should be dropped.** Those pairs gave the best lens models on the page, 1.1 mm at 1 m.
- **That the row check would be as blind as the RMS.** For the board held in the middle it was not: 0.36 px against 0.12. It stayed blind to too few pairs, one distance and the wrong square size.

## What to do

- Take 20 or more pairs with the board spread over both images and tilted 20 to 40°, at two distances. Let the board run out of the image in some of them; with a ChArUco board those pairs count.
- Pass your single-camera intrinsics as a guess with `CALIB_USE_INTRINSIC_GUESS` and let `stereoCalibrate` refine them, unless the fields of view barely overlap.
- Trigger both cameras from one signal, or put the board on a stand. If the stereo RMS is several times the single-camera RMS, that is where to look.
- Measure the square size on the board. One percent there is one percent on every distance, and nothing in the report will show it.
- Run the halves check above and the row check on pairs you did not calibrate with. Keep the pixel it names in mind for the next session.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, cameras that do not move during the session. A real rig adds focus differences between the two lenses, glare on one side, and a baseline that changes with temperature. We did not model any of that.
- **One pair.** A 120 mm baseline with 46° lenses and a large overlap. A wide baseline with a small overlap leaves less of each sensor for the board, and the fixed-intrinsics result may come out differently there.
- **Simple lenses.** One radial term each, so the simplest model is the right one and the refinement has little to get wrong. Fisheye pairs were not tested.
- **One kind of movement.** The board moved by a random 1 or 3 mm between exposures, with no motion blur. A rolling shutter adds its own error, which we did not model.
- **Twenty sessions per condition.** Enough to tell 1.8 mm from 12 mm. Not enough to rank 1.1 mm against 1.2 mm.

The scripts and the saved results are in our repository under `docs/content/experiments/stereo/`.
