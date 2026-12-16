---
title: "Stereo fisheye calibration: what matters?"
description: "cv2.fisheye.stereoCalibrate on a rendered 167° pair: equal corner counts, the flags, where the board goes, and why stereoRectify can return a focal length of 0."
date: 2026-12-16
updated: 2026-12-16
readingTime: "11 min"
keyRule: "cv2.fisheye.stereoCalibrate needs the same number of points in every pair, so ChArUco corners have to be cut to a common count or the call stops with an assertion. With that done, 20 pairs of a board spread over both images put depth 1 m away within 2.2 mm out to 45° off axis; 5 pairs gave 8.6 mm. Letting the stereo step refine the intrinsics beat fixing them (2.2 against 3.2 mm). A board held in the middle was fine within 45° and meters wrong beyond; the held-out row check caught it, the RMS did not. cv2.fisheye.stereoRectify returned a focal length of 0.001 px in 5 of 20 sessions; a projection matrix chosen by angle works every time."
related: ["stereo-camera-calibration", "fisheye-camera-calibration-opencv", "opencv-distortion-model", "how-many-calibration-images", "in-cabin-850-940nm-camera-calibration", "kalibr-camera-imu-calibration", "reprojection-error"]
products: ["charuco-composite", "multi-camera-target"]
sampleFiles: []
faq:
  - q: "Why does cv2.fisheye.stereoCalibrate fail with an assertion from matrix_wrap.cpp?"
    a: "It wants the same number of points in every pair. cv2.stereoCalibrate and cv2.fisheye.calibrate take views of different sizes; the fisheye stereo call does not, and 20 of 20 sessions that handed over ChArUco pairs as they came stopped with !fixedSize() from matrix_wrap.cpp. Keep the same count in every pair: the smallest common count picked evenly along the board, or only pairs in which both cameras found every corner."
  - q: "Should I fix the intrinsics in cv2.fisheye.stereoCalibrate?"
    a: "Not when the pairs cover both images. Intrinsics from cv2.fisheye.calibrate on the same views and then CALIB_FIX_INTRINSIC gave a depth 1 m away that was 3.2 mm wrong at worst within 45° of the axis; passing them as a guess with CALIB_USE_INTRINSIC_GUESS | CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW and letting the stereo step refine them gave 2.2 mm, and the angle between the cameras was right to 0.025° instead of 0.066°."
  - q: "How many pairs does a stereo fisheye calibration need?"
    a: "Twenty pairs with the board spread over both images and tilted 10 to 40° put depth 1 m away within 2.2 mm out to 45° off axis and 10 mm out to 65°; five pairs gave 8.6 and 86 mm, forty gave 2.0 and 4.3 mm. The baseline was right to 0.05 mm from five pairs on. What improves with more pairs is the lens model and the angle between the cameras."
  - q: "Why does cv2.fisheye.stereoRectify return P1 and P2 with a focal length of 0?"
    a: "It sizes the output from the four midpoints of the image border through each solved polynomial, 84° off axis on our lens, where no corner went. cv2.fisheye.undistortPoints did not converge there in 5 of 20 sessions and returned its failure value of about −10⁶, so the focal length came out as 0.001 px; in one more session the principal point landed 9600 px outside the frame. Build P1 and P2 yourself from the angle you want to keep and use OpenCV's R1 and R2."
  - q: "Can I calibrate a fisheye stereo pair with the ordinary cv2.stereoCalibrate?"
    a: "Not on a 167° lens. The 5-term model gave an RMS of 1.5 px, a baseline 6.7 mm long, an angle between the cameras 4.3° wrong and a depth 1 m away that was 263 mm off at worst within 45° of the axis, against 2.2 mm through cv2.fisheye. The distortion-model guide covers where the dividing line is for a given lens."
---

We rendered one ChArUco board through two 167° fisheye lenses with known projections, 120 mm apart and toed in 1.5°, and calibrated the pair 340 times with `cv2.fisheye.stereoCalibrate`.

The sessions ran with 5 to 40 pairs, with the intrinsics fixed or refined, with the board in the middle, running out of the frame, at one distance, or moving between the two exposures.

Then we triangulated a grid of points 1 m away through each result and compared with the truth, rectified each result with `cv2.fisheye.stereoRectify`, and ran the check script at the end on 20 rendered pairs.

![Worst depth error 1 m away, out to 65° off axis, for nine ways of calibrating one fisheye pair: 5 pairs 85.6 mm, 20 pairs 10.4 mm, 40 pairs 4.3 mm, board held in the middle 6998 mm, board moved 1 mm 43.7 mm, 5-term model 541 mm.](../../assets/guides/stereo-fisheye-depth-error-by-session.svg)

All of it is simulation with one pair of invented lenses and one board. The last section says what that leaves out.

The [stereo guide](/calibacademy/stereo-camera-calibration/) covers the ordinary-lens case and the [fisheye guide](/calibacademy/fisheye-camera-calibration-opencv/) one fisheye on its own; this page is about what changes when there are two.

## The short answer

`cv2.fisheye.stereoCalibrate` wants the same number of points in every pair. Hand it ChArUco pairs with 19 corners in one and 54 in the next and it stops with an assertion. Cut every pair to one count first; the section below compares four ways of doing that.

With that done, 20 pairs with the board spread over both images put depth 1 m away within 2.2 mm out to 45° off axis and 10 mm out to 65°. Five pairs gave 8.6 and 86 mm, forty gave 2.0 and 4.3 mm.

The baseline was right to 0.05 mm from five pairs on; what improves with more pairs is the angle between the cameras and the lens models.

Letting the stereo step refine the intrinsics beat fixing them: 2.2 mm against 3.2, and 0.025° against 0.066° on the angle between the cameras. Pairs in which both cameras found every corner were the most accurate in the middle, 1.3 mm, and the least far-reaching, 62° against 66°.

The board held in the middle third of the frame gave 5.2 mm within 45° and seven meters beyond, because no corner went past 50° and the model there is a guess. The RMS was 0.184 px, lower than the good sessions. The held-out row check said 2.3 px against 0.21.

`cv2.fisheye.stereoRectify` returned a focal length of 0.001 px in 5 of 20 sessions and an unusable principal point in a sixth. It sizes the output from the image border, 84° off axis, where no corner went.

A projection matrix chosen by the angle you want to keep worked in every session; the script at the end builds one.

## The test

- **Cameras.** Two 1280 × 960 px equisolid-angle fisheyes, r = 2 f sin(θ/2), 167° across the image, focal lengths 480 and 476 px, principal points a few pixels apart. That projection is not an OpenCV model, so no fit is exact by construction. The right camera sits 120.0 mm to the right, toed in 1.5°, rolled 0.3°, offset 1 mm in height and 2 mm in depth.
- **Board.** A 10 × 7 ChArUco board, 30 mm squares, 22 mm markers, DICT_6X6_250, 300 to 600 mm from the left camera. In the shop it is the [ChArUco board](/targets/charuco-composite/).
- **Images.** Every pixel of each camera is traced through its true lens onto the board; 0.8 px blur and 2 gray levels of noise are added. Corners come from OpenCV's `CharucoDetector`; views with fewer than 12 corners are dropped. Across the pool the worst corner was 1.47 px from the truth, at the edge of the image circle; in 58 % of the pairs every corner was within 0.5 px.
- **Pairs.** 300 "spread" pairs: whole board in both images, tilted 10 to 40°, anywhere in the overlap; the two cameras had 43 corners in common at the median and 5 at the least. 60 "middle" pairs: board centre within the middle third of the left frame. 150 "partial" pairs: the board runs out of at least one image, 12 corners or more still in each. 100 pairs at one distance, 420 to 480 mm.
- **Solver.** Per camera `cv2.fisheye.calibrate` on its own views with `CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW | CALIB_USE_INTRINSIC_GUESS`, then `cv2.fisheye.stereoCalibrate` on the common corners, cut to the smallest count in the session, with the same flags, so that the stereo step refines the intrinsics. Where a row says otherwise, that is the only change. 60 spread pairs are never drawn; they are the held-out set.
- **Sessions.** For each condition, 20 sessions draw their pairs at random from the pool. The numbers below are medians over the 20.

Because the true pair is known, we can measure what a real session cannot. We take points 1 m from the left camera on a grid over the left image, out to 65° off its axis, project them through the true cameras, and triangulate the pixel pairs with the solved model.

"Depth error" is how far the triangulated point is from the left camera compared with the truth; a hidden rotation of the whole pair cannot change that distance. "Worst" is the worst grid point.

The two bands are 0 to 45° and 45 to 65° off the left axis; the corners reached 61 to 69° in the spread sessions, so the second band is the edge of what the data covered.

For scale: in the middle of the image, one pixel of disparity is 17 mm at 1 m with this baseline and lens. An error of 0.025° in the angle between the cameras is 0.2 px there.

## The same number of points in every pair

`cv2.stereoCalibrate` and `cv2.fisheye.calibrate` take views of different sizes. `cv2.fisheye.stereoCalibrate` does not: in OpenCV 4.14 all 20 sessions that handed over the pairs as they came stopped with `!fixedSize()` from `matrix_wrap.cpp`.

A checkerboard never meets this, because every view has every corner; a ChArUco board meets it in most pairs.

Four ways of getting to one count, 20 spread pairs each:

| How the counts were made equal | Points per pair | Pairs used | RMS (px) | Angle error (°) | Depth 1 m, worst, 0 to 45° (mm) | 45 to 65° (mm) |
|---|---|---|---|---|---|---|
| Smallest common count, picked evenly along the board | 17 | 19 | 0.191 | 0.025 | 2.2 | 10.4 |
| Smallest common count, the first corners by ID | 16 | 20 | 0.193 | 0.042 | 2.8 | 9.5 |
| 30 points per pair, pairs with fewer dropped | 30 | 15 | 0.189 | 0.022 | 1.8 | 15.0 |
| Only pairs in which both cameras found every corner | 54 | 20 | 0.162 | 0.010 | 1.3 | 20.1 |

Picking the kept corners evenly along the board beat taking the first n by ID, 2.2 against 2.8 mm, because the first corners by ID sit on one side of the board. Keeping 30 points and dropping the five thinnest pairs was slightly better still in the middle.

The all-corner pairs are the most accurate in the middle, 1.3 mm, with an angle between the cameras right to 0.010°. They are also the pairs in which the board sat furthest from the edge: 62° reach against 66°, and 20 mm at 45 to 65°.

On this lens 85 of the 300 spread pairs had every corner in both images.

So there are two usable recipes. Cut every pair to the smallest common count, picked evenly, and take 20 or more pairs; or take only all-corner pairs and make sure some of them still reach the edge. Mixing is fine: the count is per session, not per board.

## How many pairs

| Pairs | Points per pair | Corners reached | RMS (px) | Baseline error (mm) | Angle error (°) | Depth 1 m, worst, 0 to 45° (mm) | 45 to 65° (mm) | Rectified rows, held-out (px) |
|---|---|---|---|---|---|---|---|---|
| 5 | 24 | 61° | 0.203 | −0.05 | 0.069 | 8.6 | 85.6 | 0.476 |
| 10 | 18 | 63° | 0.184 | −0.01 | 0.046 | 3.9 | 10.8 | 0.243 |
| 20 | 17 | 66° | 0.191 | +0.01 | 0.025 | 2.2 | 10.4 | 0.215 |
| 40 | 12 | 69° | 0.187 | +0.04 | 0.020 | 2.0 | 4.3 | 0.210 |

The baseline is right to 0.05 mm from five pairs on; it comes from the square size, as in the ordinary stereo test. The angle between the cameras and the lens models are what improve, and both show in the 45 to 65° band: 86 mm with five pairs, 4.3 mm with forty.

The points-per-pair column is the price of the common count: more pairs means a thinner pair somewhere in the draw, so 40 pairs kept 12 points each. They still won, because 40 × 12 is more than 20 × 17 and because 40 pairs reach further.

"Rectified rows" is the RMS row difference of matching corners on the 60 held-out pairs after rectification with the solved model at a fixed output focal length. Through the true lenses fitted to OpenCV's four-term form it is 0.207 px; the 20- and 40-pair sessions are within 0.01 px of that floor.

## Fixing or refining the intrinsics

| Intrinsics in the stereo step | RMS (px) | Angle error (°) | Depth 1 m, worst, 0 to 45° (mm) | 45 to 65° (mm) | Rectified rows, held-out (px) |
|---|---|---|---|---|---|
| Refined, with the mono result as the guess | 0.191 | 0.025 | 2.2 | 10.4 | 0.215 |
| Fixed to the mono result (CALIB_FIX_INTRINSIC) | 0.196 | 0.066 | 3.2 | 10.6 | 0.223 |
| Fixed; R and T from cv2.stereoCalibrate on undistorted points | 0.001 | 0.077 | 7.0 | 17.2 | 0.231 |
| Refined, without CALIB_RECOMPUTE_EXTRINSIC | 0.187 | 0.028 | 2.4 | 8.2 | 0.214 |
| cv2.stereoCalibrate with the 5-term model | 1.516 | 4.260 | 262.9 | 540.9 | not rectified |

Refining won, as it did with ordinary lenses: the angle between the cameras came out 0.025° wrong against 0.066°.

The third row is the workaround that avoids the equal-count rule: undistort every corner to normalised coordinates and solve only R and T with the pinhole `stereoCalibrate`. It used every corner and was the worst of the three: the intrinsics stay fixed and the residual is in normalised units.

`CALIB_RECOMPUTE_EXTRINSIC` made no difference in the stereo step here, 2.4 against 2.2 mm, because the intrinsics it starts from were already solved with it.

In the single-camera step it is still the flag that matters; the [fisheye guide](/calibacademy/fisheye-camera-calibration-opencv/) has the 38 px RMS from leaving it out.

The last row is what happens when the lens is treated as an ordinary one. The RMS of 1.5 px is the only warning the report gives; the baseline came out 6.7 mm long, the angle 4.3° wrong and depth 1 m away a quarter of a meter off within 45° of the axis.

## Where the board was

| Pairs | Corners reached | RMS (px) | Angle error (°) | Depth 1 m, worst, 0 to 45° (mm) | 45 to 65° (mm) | Rectified rows, held-out (px) |
|---|---|---|---|---|---|---|
| 20, spread over both images | 66° | 0.191 | 0.025 | 2.2 | 10.4 | 0.215 |
| 20, board held in the middle | 50° | 0.184 | 0.064 | 5.2 | 6998.1 | 2.289 |
| 20, board partly out of frame | 66° | 0.173 | 0.051 | 9.5 | 10.0 | 0.292 |
| 20, at one distance | 59° | 0.207 | 0.027 | 3.1 | 66.8 | 0.336 |
| 20, board moved 1 mm between shots | 65° | 0.357 | 0.243 | 16.8 | 43.7 | 0.459 |
| 20, board moved 3 mm between shots | 69° | 0.893 | 0.628 | 40.0 | 137.8 | 1.107 |

The board held in the middle has the lowest RMS of the first four rows and a model that is seven meters wrong at 45 to 65°, because no corner went past 50° and the polynomial beyond is extrapolation.

The held-out rows say it, 2.3 px against 0.21, and so does the corner count by angle that the script prints.

Pairs in which the board ran out of one image did not help here, unlike with ordinary lenses: 9.5 mm within 45°. They reached no further out, 66° either way, and had 13 common corners per pair after the cut against 17, from 25 at the median before it.

They do no harm mixed in with whole-board pairs; they are not a shortcut to the edge.

One distance, 420 to 480 mm, left the far band at 67 mm and the baseline 0.13 mm long. Two distances are cheap; take them.

A board that moved 1 mm between the left and right exposure cost 17 mm within 45°, and the RMS shows it: 0.357 px against 0.19. At 3 mm, 0.89 px and 40 mm.

With a fisheye at 300 to 600 mm, 1 mm on the board is a third of a pixel, which is why the stereo RMS doubles while the single-camera RMS does not move.

## Rectifying a fisheye pair

`cv2.fisheye.stereoRectify` returns `R1, R2, P1, P2, Q`. The rotations were fine in every session; the projection matrices were not.

The function sizes the output by sending the four midpoints of the image border through each solved model with `cv2.fisheye.undistortPoints`, then taking the smaller focal length of the two cameras and the average principal point.

On this lens the border is 84° off axis and no corner went past 72°, so the polynomial there is extrapolation.

In 5 of 20 twenty-pair sessions `undistortPoints` did not converge at a border point within its default 10 iterations and returned its failure value of about −10⁶; the focal length came out as 0.001 px.

In a sixth session it converged to a wrong point and the principal point landed 9600 px outside the frame. 14 of 20 sessions gave a rectified image that was filled.

On the median usable session, and with a projection matrix built by hand from the angle to keep across the output width:

| Projection | New focal length (px) | Kept, either side of the axis | Valid output pixels | Middle, px per degree |
|---|---|---|---|---|
| OpenCV, balance 0 | 274.2 | 66° | 100 % | 4.8 |
| OpenCV, balance 0.5 | 159.0 | 76° | 86 % | 2.8 |
| OpenCV, balance 1 | 37.4 | 87° | 51 % | 0.7 |
| By hand, keep 45° | 640.0 | 45° | 100 % | 11.2 |
| By hand, keep 60° | 369.5 | 60° | 100 % | 6.4 |
| By hand, keep 70° | 232.9 | 70° | 97 % | 4.1 |

The fisheye image has 8.4 px per degree in the middle. OpenCV's balance 0 keeps 66° either side at 4.8 px per degree, which is a reasonable answer when it arrives. The hand-made matrix gives the same kind of output every time, from the angle you choose, and `balance` and `fov_scale` are not needed.

The recipe: take `R1` and `R2` from `cv2.fisheye.stereoRectify`, set `f = (width / 2) / tan(keep)`, put the principal point in the middle, and write `P2[0, 3] = f · tx`, where `tx` is the first element of `R2 · T`.

Keep the angle inside where your corners reached; 60° on this lens. The script below does it when OpenCV's focal length comes back below 1 px.

## A check you can run

The script calibrates a folder of left and right ChArUco images with `cv2.fisheye`, cuts the pairs to a common count, refines the pair, holds out the last quarter for the row check, counts corners by angle, and writes the matrices.

Images are named `left_00.png`, `right_00.png` and so on. Edit the board line for yours. It needs numpy and opencv-contrib-python 4.7 or later.

```python
import sys, glob, numpy as np, cv2
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float64)
FE = cv2.fisheye
crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)

def find(path):
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    found = (ci.ravel(), cc.reshape(-1, 2).astype(np.float64)) if ci is not None and len(ci) >= 12 else None
    return (img.shape[1], img.shape[0]), found

pairs = []                                                   # (ids_l, corners_l, ids_r, corners_r) of pairs that both cameras saw
for lf in sorted(glob.glob(folder + "/left_*.png")):
    size, l = find(lf); _, r = find(lf.replace("left_", "right_"))
    if l is not None and r is not None: pairs.append(l + r)
n_test = max(2, len(pairs) // 4)
train, test = pairs[:-n_test], pairs[-n_test:]
print(f"{len(pairs)} pairs with 12 or more corners in both images: {len(train)} to calibrate, {n_test} held out")

# 1. Each camera on its own, every corner it saw. cv2.fisheye.calibrate takes views of different sizes.
flags = FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS
f0 = max(size) / np.pi
intr = []
for side in (0, 2):
    K = np.array([[f0, 0, size[0] / 2 - 0.5], [0, f0, size[1] / 2 - 0.5], [0, 0, 1]]); D = np.zeros((4, 1))
    o = [obj_all[p[side]].reshape(-1, 1, 3) for p in train]; c = [p[side + 1].reshape(-1, 1, 2) for p in train]
    rms, K, D, _, _ = FE.calibrate(o, c, size, K, D, flags=flags, criteria=crit)
    intr.append((K, D)); print(f"camera {side // 2}: RMS {rms:.3f} px, fx {K[0, 0]:.1f}, cx {K[0, 2]:.1f}, cy {K[1, 2]:.1f}")

# 2. The corners both cameras saw, cut to the same count in every pair, because cv2.fisheye.stereoCalibrate wants that.
common = []
for idl, cl, idr, cr in train:
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    common.append((obj_all[com], cl[ia], cr[ib]))
n = min(len(o) for o, _, _ in common)
pick = lambda x: x[np.linspace(0, len(x) - 1, n).round().astype(int)]
o = [pick(x[0]).reshape(-1, 1, 3) for x in common]; a = [pick(x[1]).reshape(-1, 1, 2) for x in common]; b = [pick(x[2]).reshape(-1, 1, 2) for x in common]
print(f"common corners per pair {min(len(x[0]) for x in common)} to {max(len(x[0]) for x in common)}; {n} kept in every pair, {n * len(o)} in all")

# 3. The pair, intrinsics refined together with R and T.
(K1, D1), (K2, D2) = intr
rms, K1, D1, K2, D2, R, T, _, _ = FE.stereoCalibrate(o, a, b, K1, D1, K2, D2, size, flags=flags, criteria=crit)
axes = np.degrees(np.arccos(np.clip(R[2, 2], -1, 1)))
print(f"stereo RMS {rms:.3f} px, baseline {np.linalg.norm(T):.2f} mm, angle between the optical axes {axes:.2f} deg, fx {K1[0, 0]:.1f} / {K2[0, 0]:.1f}")

# 4. Held-out pairs: after rectification with this model, matching corners should sit on the same row.
R1, R2, P1, P2, Q = FE.stereoRectify(K1, D1, K2, D2, size, R, T, flags=cv2.CALIB_ZERO_DISPARITY, newImageSize=size, balance=0.0, fov_scale=1.0)
if P1[0, 0] < 1:
    # The solved polynomial folds over before the image border, so OpenCV could not pick a focal length. Pick one: keep 60 deg either side.
    f = (size[0] / 2) / np.tan(np.deg2rad(60)); cx, cy = size[0] / 2 - 0.5, size[1] / 2 - 0.5
    tx = float((R2 @ T.reshape(3))[0])
    P1 = np.array([[f, 0, cx, 0], [0, f, cy, 0], [0, 0, 1, 0]]); P2 = np.array([[f, 0, cx, f * tx], [0, f, cy, 0], [0, 0, 1, 0]])
    Q = np.array([[1, 0, 0, -cx], [0, 1, 0, -cy], [0, 0, 0, f], [0, 0, -1 / tx, 0]])
    print("stereoRectify returned a focal length below 1 px: the model cannot be inverted at the image border; using a hand-made P that keeps 60 deg either side")
rows = []
for idl, cl, idr, cr in test:
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    yl = FE.undistortPoints(cl[ia].reshape(-1, 1, 2), K1, D1, R=R1, P=P1).reshape(-1, 2)[:, 1]
    yr = FE.undistortPoints(cr[ib].reshape(-1, 1, 2), K2, D2, R=R2, P=P2).reshape(-1, 2)[:, 1]
    rows.append(yl - yr)
rows = np.concatenate(rows)
print(f"held-out row difference after rectification: RMS {np.sqrt(np.mean(rows ** 2)):.3f} px, worst {np.abs(rows).max():.2f} px on {n_test} pairs")

# 5. How far off axis the corners reached, through the solved left model.
allc = np.vstack([p[1] for p in pairs]).reshape(-1, 1, 2)
und = FE.undistortPoints(allc, K1, D1).reshape(-1, 2)
theta = np.degrees(np.arctan(np.hypot(und[:, 0], und[:, 1])))
print(f"corners reached {theta.max():.1f} deg off the left axis; rectified image at balance 0: f {P1[0, 0]:.1f} px, "
      f"{np.degrees(np.arctan(P1[0, 2] / P1[0, 0])):.0f} deg either side of the axis")
for lo, hi in [(0, 30), (30, 60), (60, 75), (75, 90)]:
    k = int(((theta > lo) & (theta <= hi)).sum())
    print(f"  {lo:2d} to {hi:2d} deg: {k:5d} corners" + ("   <- none here: the pair is a guess in this band" if k == 0 else ""))
fs = cv2.FileStorage("stereo-fisheye.yml", cv2.FILE_STORAGE_WRITE)
for name, m in (("K1", K1), ("D1", D1), ("K2", K2), ("D2", D2), ("R", R), ("T", T), ("R1", R1), ("R2", R2), ("P1", P1), ("P2", P2), ("Q", Q)): fs.write(name, m)
fs.release(); print("wrote stereo-fisheye.yml")
```

On the first 20 rendered spread pairs:

```text
20 pairs with 12 or more corners in both images: 15 to calibrate, 5 held out
camera 0: RMS 0.176 px, fx 479.8, cx 640.3, cy 479.8
camera 1: RMS 0.205 px, fx 475.1, cx 645.4, cy 477.3
common corners per pair 12 to 54; 12 kept in every pair, 180 in all
stereo RMS 0.190 px, baseline 120.05 mm, angle between the optical axes 1.48 deg, fx 480.7 / 476.9
stereoRectify returned a focal length below 1 px: the model cannot be inverted at the image border; using a hand-made P that keeps 60 deg either side
held-out row difference after rectification: RMS 0.159 px, worst 0.66 px on 5 pairs
corners reached 67.6 deg off the left axis; rectified image at balance 0: f 369.5 px, 60 deg either side of the axis
   0 to 30 deg:   467 corners
  30 to 60 deg:   471 corners
  60 to 75 deg:     8 corners
  75 to 90 deg:     0 corners   <- none here: the pair is a guess in this band
wrote stereo-fisheye.yml
```

The true baseline is 120.02 mm and the true angle 1.50°. Fifteen pairs, cut to 12 points each because one pair had only 12 in common, got both to within 0.05 mm and 0.05°.

This is one of the sessions in which OpenCV's rectification came back empty, and the hand-made matrix carried on. The band count is the line to read: eight corners between 60 and 75°, so the model past 60° rests on little.

## What we expected and did not find

- **That ChArUco pairs could go in as they came.** They cannot. Every one of 20 sessions stopped with an assertion until the pairs had the same number of points.
- **That partly visible boards would help, as they did with ordinary lenses.** They reached no further out and had fewer common corners after the cut, 9.5 mm against 2.2 within 45°.
- **That `cv2.fisheye.stereoRectify` would rectify.** Its rotations did; its projection matrices failed in 6 of 20 sessions, with a focal length of 0.001 px or a principal point 9600 px out of frame.
- **That the workaround through the pinhole `stereoCalibrate` on undistorted points would match fixed intrinsics.** It used every corner and came out worse, 7.0 against 3.2 mm.

## What to do

- Take 20 or more pairs with the whole board in both images, tilted 10 to 40°, moved out to where the detector stops finding it, at two distances. On a fisheye the partly visible pairs are not the way to the edge.
- Cut every pair to the smallest common corner count, picked evenly along the board, or keep only pairs with every corner in both images if enough of them reach the edge.
- Calibrate each camera with `cv2.fisheye.calibrate` first, then pass the results as a guess to `cv2.fisheye.stereoCalibrate` with `CALIB_USE_INTRINSIC_GUESS | CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW` and let it refine them.
- Check `P1[0, 0]` from `cv2.fisheye.stereoRectify`. If it is not a sensible focal length, build `P1` and `P2` from the angle you want to keep and OpenCV's `R1`, `R2`.
- Run the held-out row check and read the corner count by angle. A band with no corners is a band where the depth is a guess, and the RMS will not say so.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, infinite depth of field, cameras that do not move during the session. A real fisheye pair at 300 to 600 mm has a depth-of-field problem at the edges that this test does not.
- **One pair of invented lenses.** An equisolid-angle projection is a short series in the angle, so four terms fit it well inside the covered area. A real lens may extrapolate worse beyond the corners, and the rectification failure may come sooner or later than 84°.
- **One baseline and one overlap.** 120 mm with 167° lenses, so almost everything is in both images. A wider baseline or a pair looking outward leaves less overlap for the board, and the all-corner recipe may run out of pairs there.
- **One kind of movement.** The board moved by a random 1 or 3 mm between exposures, with no motion blur and a global shutter.
- **Twenty sessions per condition.** Enough to tell 2.2 mm from 8.6 mm. Not enough to rank 2.0 against 2.2.

The scripts and the saved results are in our repository under `docs/content/experiments/stereo-fisheye/`.
