---
title: "How to calibrate a fisheye camera in OpenCV"
description: "cv2.fisheye step by step on a rendered 167° lens: the flags that matter, where the board has to go, what balance does to undistortion, and the Kalibr yaml."
date: 2026-12-09
updated: 2026-12-09
readingTime: "10 min"
keyRule: "Calibrate a fisheye with cv2.fisheye.calibrate and CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW | CALIB_USE_INTRINSIC_GUESS, and get the whole board out to the edge of the image circle in some views. On our rendered 167° lens, views that kept the board in the middle gave an RMS of 0.151 px and a model that was 31 px wrong at 60 to 75° off axis; views across the frame gave 0.167 px and 0.33 px. Half-visible boards did not reach further out and halved the corner count. Without CALIB_RECOMPUTE_EXTRINSIC the RMS was 38 px. OpenCV's four coefficients are Kalibr's equidistant and ROS's equidistant, in the same order."
related: ["opencv-distortion-model", "opencv-camera-calibration", "calibration-target-size", "how-many-calibration-images", "kalibr-camera-imu-calibration", "reprojection-error", "corner-detection-troubleshooting", "stereo-fisheye-calibration"]
products: ["charuco-composite"]
sampleFiles: []
faq:
  - q: "Which flags should I pass to cv2.fisheye.calibrate?"
    a: "CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW | CALIB_USE_INTRINSIC_GUESS, with any plausible camera matrix as the guess. Without CALIB_RECOMPUTE_EXTRINSIC our 20 sessions returned an RMS of 38 px and a focal length 1 % short; with it, 0.167 px. The guess is there because OpenCV 4.14 can stop with an assertion without one; its value changed nothing in our runs, OpenCV's own default of image width / π included."
  - q: "Does the board have to reach the edge of a fisheye image?"
    a: "Yes, as far out as the detector still finds corners. Sessions whose corners stayed within 47° of the axis reported an RMS of 0.151 px and a model that was 1.8 px wrong at 30 to 60° and 31 px at 60 to 75°. Sessions that reached 73° reported 0.167 px and were within 0.33 px out to 75°. The report cannot tell the two apart; the held-out images could."
  - q: "Should I use images where the board is partly out of the frame?"
    a: "Only in addition to whole-board views. ChArUco allows it, but on our lens the half-visible boards reached no further out than whole boards, 73° against 75° at best, had 29 corners per view instead of 54, and gave a model three times worse at the edge, 2.75 px against 1.13 px. Mixed half and half, the result sat between the two."
  - q: "What does balance do in cv2.fisheye.estimateNewCameraMatrixForUndistortRectify?"
    a: "It picks the focal length of the pinhole output between the one that fills the frame and the one that keeps every pixel. On our 167° lens balance 0 kept 67° either side of the axis with no black corners and 4.8 px per degree in the middle, against 8.4 in the fisheye image; balance 1 kept 84° with 40 % of the output black and 1.3 px per degree. fov_scale divides the focal length again."
  - q: "How do I convert an OpenCV fisheye calibration to Kalibr or ROS?"
    a: "The model is the same polynomial in the angle off axis, theta_d = theta (1 + k1 theta² + k2 theta⁴ + k3 theta⁶ + k4 theta⁸). Kalibr takes it as camera_model pinhole, intrinsics [fu fv pu pv] and distortion_model equidistant with the four coefficients in order; ROS CameraInfo names it equidistant with the same four in D. We projected 2000 rays through both forms and the largest difference was 5e-13 px."
---

We rendered one ChArUco board through a 167° fisheye with a known projection and calibrated it with `cv2.fisheye` from three kinds of views: board in the middle of the frame, whole board anywhere in the frame, and board partly out of the frame.

Then we compared each result with the true lens, band by band from the axis out to the edge of the image, and ran the undistortion and the export to Kalibr and ROS on the result.

![RMS beside the worst lens-model error for six ways of calibrating the same fisheye. The RMS is 0.15 to 0.20 px for five of them and 38 px without CALIB_RECOMPUTE_EXTRINSIC; the model error runs from 0.34 px to 115 px.](../../assets/guides/fisheye-rms-vs-model-error.svg)

The left bars are what the calibration report shows. The right bars are how far the solved camera is from the true one at the worst point out to 84° off axis, which no report shows.

All of it is simulation with one board and one invented lens. The last section says what that leaves out. The [distortion-model guide](/calibacademy/opencv-distortion-model/) covers the question before this one, whether a lens needs `cv2.fisheye` at all.

## The procedure

1. **Detect.** Use a ChArUco board and `cv2.aruco.CharucoDetector`. Keep views with 12 or more corners. A checkerboard needs every corner in every view, which rules out the views near the edge that a fisheye needs most.

2. **Shape the arrays.** `cv2.fisheye.calibrate` wants object points as (N, 1, 3) float64 and image points as (N, 1, 2) float64, one array per view. The (N, 3) float32 arrays that `cv2.calibrateCamera` accepts raise an assertion here.

3. **Calibrate** with `CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW | CALIB_USE_INTRINSIC_GUESS` and any plausible `K` as the guess. The next section says why each flag is there.

4. **Hold out a quarter of the images** and reproject them with poses solved from the calibrated model. The held-out RMS is the one number that can show a model that fitted its own views and nothing else.

5. **Count corners by angle off axis.** Convert every corner with `cv2.fisheye.undistortPoints`, take `atan` of the radius, and bin. A band with no corners is a band where the model is a guess.

6. **Export.** Write `fx fy cx cy` and the four coefficients to the yaml of the tool that will use them. The layouts for Kalibr and ROS are at the end.

The script at the end of this guide does steps 1 to 6 for a folder of images.

## The flags

- **`CALIB_RECOMPUTE_EXTRINSIC`** re-solves every board pose in each iteration. Without it, on this lens, all 20 sessions returned without error with an RMS of 38 px and a focal length of 475 px against a true 480; the model was 3.4 px wrong within 30° of the axis and 9.8 px at the edge. With it, 0.167 px and 0.15 px.
- **`CALIB_FIX_SKEW`** holds the off-diagonal term of `K` at zero. Digital sensors have none, and the term otherwise soaks up noise.
- **`CALIB_USE_INTRINSIC_GUESS`** with any `K` of about the right size. OpenCV 4.14 stopped 9 of 20 sessions with `fabs(norm_u1) > 0` from `fisheye.cpp` without a guess; with one it ran every time, and the value, 380 to 560 px for a true 480, did not change the result. OpenCV's own default, image width / π, is fine.
- **`CALIB_CHECK_COND`** made the assertion more frequent in our runs, 15 of 20, and is best left off.
- **`CALIB_FIX_K3 | CALIB_FIX_K4`** fits two coefficients instead of four. On this lens, whose true projection is a short series in the angle, it extrapolated better beyond the corners, 0.34 px at 75 to 84° against 1.13 px, and was the same inside. A real lens may need all four; the held-out RMS decides.

## Where the board has to go

The three pools of views on the same lens, 20 sessions of 20 views each, judged out to 84° off axis, which is the middle of the left and right edges of the image.

| Views | Corners reached | Corners per session | RMS (px) | Held out (px) | 0 to 30° | 30 to 60° | 60 to 75° | 75 to 84° |
|---|---|---|---|---|---|---|---|---|
| Board in the middle | 47° | 1074 | 0.151 | 0.317 | 0.10 | 1.80 | 31.29 | 115.02 |
| Whole board, anywhere | 73° | 924 | 0.167 | 0.178 | 0.15 | 0.24 | 0.33 | 1.13 |
| Board partly out of frame | 71° | 580 | 0.196 | 0.183 | 0.36 | 0.46 | 0.63 | 2.75 |
| Half whole, half partial | 72° | 749 | 0.183 | 0.178 | 0.19 | 0.27 | 0.43 | 1.20 |

The numbers are medians over the sessions; the error columns are the worst point in each band. "Held out" is the RMS on 30 whole-board views the session never saw.

The sessions that kept the board in the middle have the lowest RMS of the four and the worst model: 1.8 px wrong between 30 and 60°, 31 px between 60 and 75°, 115 px at the edge. The focal length is right to 0.1 px. Nothing in the report says that two thirds of the image is unmodelled.

The held-out views say it, 0.317 px against 0.178, and on held-out views that were themselves near the edge, 0.875 px.

Whole-board views that reach 73° give a model within 0.33 px out to 75°, and 1.13 px in the last band, where no corner went. That last band is extrapolation, and the two-coefficient fit above shows how much the answer there depends on the model rather than on the data.

The half-visible boards were a surprise. ChArUco allows them, and on a fisheye they seem the obvious way to reach the edge. On this lens they did not reach further than whole boards, 73° against 75° at best, because the detector loses the compressed squares beyond about 75° either way.

What they did do was halve the corner count, 29 per view against 54, and the session had 580 corners instead of 924. The result was three times worse at the edge, 2.75 px, and worse in the middle too. Mixed half and half, the session landed between the two.

So the rule is: whole board, tilted 10 to 40°, moved out to where the detector stops finding it, in every direction. Partial views are allowed and they do not hurt much when mixed in, but they are not a shortcut to the edge.

## Undistorting a fisheye

A 167° lens cannot be undistorted to a pinhole image at full width: tan(83.5°) is 8.8, so a pixel at the edge would land 8.8 focal lengths from the centre. `cv2.fisheye.estimateNewCameraMatrixForUndistortRectify` picks a compromise with two parameters.

`balance` runs from 0, the focal length that fills the output with valid pixels, to 1, the focal length that keeps every input pixel. `fov_scale` divides the chosen focal length. With the median solved camera and a 1280 × 960 output:

| balance | fov_scale | New focal length (px) | Kept, to the side edge | Kept, to the corner | Valid output pixels | Middle, px per degree |
|---|---|---|---|---|---|---|
| 0 | 1 | 276.7 | 67° | 71° | 100 % | 4.8 |
| 0.5 | 1 | 174.4 | 75° | 78° | 89 % | 3.0 |
| 1 | 1 | 72.1 | 84° | 85° | 60 % | 1.3 |
| 0 | 0.5 | 553.5 | 49° | 55° | 100 % | 9.7 |
| 0 | 2 | 138.4 | 78° | 80° | 83 % | 2.4 |

The fisheye image has 8.4 px per degree in the middle. The balance-0 output has 4.8, so the middle of the scene loses about half its resolution to keep 67° either side with no black corners.

The balance-1 output keeps everything out to 84°, with 40 % of the frame black and 1.3 px per degree in the middle, a sixth of what the sensor recorded. Nothing between the two is free; the choice is what the downstream code needs.

For detection, tracking or stereo matching, undistort the points rather than the image, with `cv2.fisheye.undistortPoints`, and leave the pixels where the sensor put them. For a human viewer, balance 0 with `fov_scale` about 1 is the usual answer.

## The same numbers in Kalibr and ROS

OpenCV's fisheye model is θd = θ (1 + k1 θ² + k2 θ⁴ + k3 θ⁶ + k4 θ⁸), where θ is the angle between the ray and the axis, followed by the pinhole matrix. We projected 2000 rays out to 84° through that formula by hand and through `cv2.fisheye.projectPoints`; the largest difference was 5 × 10⁻¹³ px.

Kalibr calls the same thing `camera_model: pinhole` with `distortion_model: equidistant`. Its `intrinsics` are `[fu fv pu pv]`, that is `fx fy cx cy`, and its `distortion_coeffs` are the four coefficients in OpenCV's order. ROS CameraInfo names the model `equidistant` and takes the same four in `D`.

The camchain our script writes for the median session:

```yaml
cam0:
  camera_model: pinhole
  intrinsics: [479.547, 479.547, 639.959, 479.941]
  distortion_model: equidistant
  distortion_coeffs: [-0.040132, -0.002085, 0.001767, -0.000353]
  resolution: [1280, 960]
  rostopic: /cam0/image_raw
```

The true focal length is 480 px and the true centre (640, 480). The solved k1 of −0.040 sits next to the −1/24 = −0.0417 of the equisolid series, and the other three coefficients are where the fit put the remainder.

Two things to check when the numbers cross over. Kalibr's `pinhole-equi` with `--models` is this model; `pinhole-radtan` is OpenCV's default model, and the two sets of coefficients are not interchangeable. And `fu fv` go before `pu pv`, which is not the row order of `K`.

## A check you can run

The script calibrates a folder of ChArUco images with `cv2.fisheye`, holds out the last quarter, counts corners by angle off axis, and writes a Kalibr camchain. Edit the board line for yours. It needs numpy, pyyaml and opencv-contrib-python 4.7 or later.

```python
import sys, glob, numpy as np, cv2, yaml
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float64)
FE = cv2.fisheye

views = []
for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    if ci is not None and len(ci) >= 12:
        views.append((obj_all[ci.ravel()].reshape(-1, 1, 3), cc.reshape(-1, 1, 2).astype(np.float64)))
W, H = img.shape[1], img.shape[0]
n_test = max(3, len(views) // 4)
train, test = views[:-n_test], views[-n_test:]
print(f"{len(views)} images with 12 or more corners: {len(train)} to calibrate, {n_test} held out")

crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
flags = FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS
f0 = max(W, H) / np.pi                                  # OpenCV's own default; the value hardly matters
K = np.array([[f0, 0, W / 2 - 0.5], [0, f0, H / 2 - 0.5], [0, 0, 1]]); D = np.zeros((4, 1))
rms, K, D, rvecs, tvecs = FE.calibrate([o for o, _ in train], [c for _, c in train], (W, H), K, D, flags=flags, criteria=crit)
print(f"RMS {rms:.3f} px   fx {K[0, 0]:.1f}  fy {K[1, 1]:.1f}  cx {K[0, 2]:.1f}  cy {K[1, 2]:.1f}   D {np.round(D.ravel(), 5).tolist()}")

# Held-out RMS: pose from the calibrated model, then reprojection.
se, n = 0.0, 0
for o, c in test:
    und = FE.undistortPoints(c, K, D)
    _, r, t = cv2.solvePnP(o.reshape(-1, 3), und.reshape(-1, 2), np.eye(3), None)
    p, _ = FE.projectPoints(o, r, t, K, D)
    se += ((p - c) ** 2).sum(); n += len(c)
print(f"held-out RMS {np.sqrt(se / n):.3f} px on {n_test} images")

# How far off axis the corners reached, through the solved model, and how many landed in each band.
allc = np.vstack([c for _, c in views]).reshape(-1, 1, 2)
und = FE.undistortPoints(allc, K, D).reshape(-1, 2)
theta = np.degrees(np.arctan(np.hypot(und[:, 0], und[:, 1])))
mid_edge = FE.undistortPoints(np.array([[[0, K[1, 2]]]], np.float64), K, D).reshape(2)
print(f"corners reached {theta.max():.1f} deg off axis; the middle of the left edge is at {np.degrees(np.arctan(np.hypot(*mid_edge))):.1f} deg")
for lo, hi in [(0, 30), (30, 60), (60, 75), (75, 90)]:
    k = int(((theta > lo) & (theta <= hi)).sum())
    print(f"  {lo:2d} to {hi:2d} deg: {k:5d} corners" + ("   <- none here: the model is a guess in this band" if k == 0 else ""))

cam = {"cam0": {"camera_model": "pinhole", "intrinsics": [float(K[0, 0]), float(K[1, 1]), float(K[0, 2]), float(K[1, 2])],
                "distortion_model": "equidistant", "distortion_coeffs": [float(x) for x in D.ravel()], "resolution": [int(W), int(H)], "rostopic": "/cam0/image_raw"}}
yaml.safe_dump(cam, open("camchain-fisheye.yaml", "w"), sort_keys=False)
print("wrote camchain-fisheye.yaml (Kalibr pinhole-equi layout; the same four numbers go in a ROS CameraInfo with distortion_model equidistant)")
```

On 24 rendered views in which the board was always partly out of the frame:

```text
24 images with 12 or more corners: 18 to calibrate, 6 held out
RMS 0.224 px   fx 477.0  fy 476.9  cx 639.6  cy 479.9   D [-0.02401, -0.02332, 0.01394, -0.00293]
held-out RMS 0.228 px on 6 images
corners reached 70.4 deg off axis; the middle of the left edge is at 83.7 deg
   0 to 30 deg:     0 corners   <- none here: the model is a guess in this band
  30 to 60 deg:   650 corners
  60 to 75 deg:    69 corners
  75 to 90 deg:     0 corners   <- none here: the model is a guess in this band
wrote camchain-fisheye.yaml (Kalibr pinhole-equi layout; the same four numbers go in a ROS CameraInfo with distortion_model equidistant)
```

An RMS of 0.22 px, a held-out RMS that agrees, and a focal length 3 px short of the truth, because no corner was within 30° of the axis. The band count is the line to read. Add views in the middle and run it again.

## What we expected and did not find

- **That half-visible boards would reach the edge.** They reached 73°, whole boards 75°. The detector gives up on the compressed squares at about the same angle either way, and the half-visible views had half the corners.
- **That four coefficients would beat two.** Inside the covered area they were equal; beyond it the two-coefficient fit extrapolated better on this lens, 0.34 px against 1.13.
- **That the RMS would flag the board-in-the-middle sessions.** It was the lowest of all, 0.151 px, with a model 31 px wrong at 60 to 75°.
- **That the initial guess would matter.** Focal lengths from 380 to 560 px, and two wrong centres, gave the same result to 0.1 px. The guess only stops the assertion.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, infinite depth of field. A real fisheye at 300 mm has a depth-of-field problem at the edges that this test does not.
- **One invented lens.** An equisolid-angle projection is a short series in the angle, which is why two coefficients did so well. A real lens with a longer series may need all four, and may let the detector reach further or less far than 75°.
- **One board and one distance range.** A smaller board held closer would reach further out before the squares compress; the [target-size guide](/calibacademy/calibration-target-size/) covers that trade.
- **No real tool chain.** We checked the formula and the yaml layout against the Kalibr and ROS conventions, and we did not run either tool on these results.

The scripts and the saved results are in our repository under `docs/content/experiments/fisheye-calibration/`.
