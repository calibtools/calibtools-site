---
title: "Which OpenCV distortion model should you use?"
description: "OpenCV's 1 to 14 term models and cv2.fisheye fitted to three rendered lenses. Five terms were 6 px off on a 108° lens and useless on a fisheye; 8 fixed it."
date: 2026-12-04
updated: 2026-12-04
readingTime: "9 min"
keyRule: "For a lens up to about 60° across, the default five terms are enough and extra terms only add noise. From about 90° on, pass CALIB_RATIONAL_MODEL: on our 108° lens the default model was 5.6 px off at the worst point and 8 terms were 0.9 px. For a fisheye use cv2.fisheye with CALIB_RECOMPUTE_EXTRINSIC: the default pinhole model was 1 px in RMS and 29 px wrong in the middle of the image. Whatever the model, it is only right where the board was; the choice does not rescue a session that kept the board in the middle."
related: ["opencv-camera-calibration", "reprojection-error", "calibration-target-size", "how-many-calibration-images", "calibration-board-tilt-angle", "corner-detection-troubleshooting", "fisheye-camera-calibration-opencv", "recalibrate-after-refocusing", "stereo-fisheye-calibration"]
products: ["charuco-composite"]
sampleFiles: []
faq:
  - q: "How many distortion coefficients do I need in OpenCV?"
    a: "It depends on the lens, not on the accuracy you want. In our rendered test a 47° lens was within 0.4 px with the default five terms and no better with 14; a 108° lens needed CALIB_RATIONAL_MODEL (8 terms) to get from 5.6 px to 0.9 px; a 167° fisheye needed cv2.fisheye. Start with the default, and move up only when the rational model disagrees with it by more than a pixel inside the area your corners covered."
  - q: "Is the rational model better than the default?"
    a: "Only when the lens needs it. On our 108° lens it cut the worst model error from 5.6 to 0.9 px, and on the fisheye from thousands of pixels to 1.5 px. On the 47° lens it was worse, 0.69 px against 0.37, because the three extra terms fitted noise. The reprojection error cannot tell you which case you are in: it was 0.103 px for both on the 47° lens."
  - q: "When should I use cv2.fisheye instead of cv2.calibrateCamera?"
    a: "When the lens is wider than about 100° across, or when the rational pinhole model and the fisheye model disagree on your images. On our 167° fisheye the fisheye model was within 0.4 px at the worst point and the best pinhole model within 1.5 px, with 14 of 20 sessions over 1 px. On the 108° lens the fisheye model also did best, 0.53 px."
  - q: "Why does cv2.fisheye.calibrate fail with an assertion error?"
    a: "In OpenCV 4.14 the call with CALIB_RECOMPUTE_EXTRINSIC stopped with 'fabs(norm_u1) > 0' in 9 of our 20 fisheye sessions. Passing CALIB_USE_INTRINSIC_GUESS with any plausible camera matrix, even OpenCV's own default of focal length = image width / π, made all 20 run. Without CALIB_RECOMPUTE_EXTRINSIC the call always returned, but with an RMS of 87 to 439 px and a focal length 10 to 37 % too long."
  - q: "Does a better distortion model fix poor image coverage?"
    a: "No. With the board kept in the middle of the frame on our 108° lens, every model had the same RMS of 0.121 px, and every model was wrong at the edges: 231 px for the default, 18 px for the rational model, 98 px for the fisheye model. The model is only right where corners were. Six held-out images near the edges showed the problem; the calibration report did not."
---

We rendered one ChArUco board through three lenses with known projections, a 47° standard lens, a 108° wide-angle lens and a 167° fisheye, and calibrated each with every distortion model OpenCV offers.

That is 1, 2, 5, 8, 12 and 14 terms of the pinhole model and the 4-term fisheye model, 20 sessions of 20 views per lens and model. Then we compared each result with the truth.

![RMS beside the worst lens-model error for seven pairs of lens and model. The RMS stays near 0.1 to 0.18 px except for the fisheye through 5 terms; the model error runs from 0.37 px for the standard lens to over 1000 px for that pair.](../../assets/guides/distortion-model-rms-vs-model-error.svg)

The left bars are what the calibration report shows. The right bars are how far the solved camera is from the true one at the worst point of the image, which no report shows.

All of this is simulation with one board and three invented lenses. The last section says what that leaves out.

## The short answer

Pick the model by the field of view of the lens.

Up to about 60° across, use the default: `cv2.calibrateCamera` with no flags, five terms. On our 47° lens it was within 0.37 px at the worst point. One or two terms were as good.

The 8, 12 and 14 term models were worse on that lens, 0.69 to 0.80 px, because the extra terms fitted noise. The RMS was 0.102 to 0.103 px for all of them.

From about 90° on, pass `cv2.CALIB_RATIONAL_MODEL`. On our 108° lens the default model was 5.64 px off at the image edge and the rational model 0.90 px. The RMS moved from 0.168 to 0.143 px, which is not a difference anyone would act on. The fisheye model fitted this lens best of all, 0.53 px.

For a fisheye, use `cv2.fisheye.calibrate` with `CALIB_RECOMPUTE_EXTRINSIC` and `CALIB_FIX_SKEW`. On our 167° lens the default pinhole model had an RMS of 1 px, a focal length 8 % too long and was 29 px wrong in the middle of the image.

The rational model got that lens to 1.53 px, the fisheye model to 0.38 px.

Whatever the model, it is only right where the board was. Kept in the middle of the frame on the 108° lens, every model reported the same RMS of 0.121 px and every model was wrong at the edges, by 18 to 237 px.

## The test

- **Image.** 1280 × 960 px for all three lenses.
- **Lenses.** Each is a radial function of the angle between a ray and the optical axis. None is defined through an OpenCV model, so no fit is exact by construction, except that the standard lens is a plain one-term polynomial, the lens of the [image-count guide](/calibacademy/how-many-calibration-images/).

| Lens | Focal length | Across the image | Projection |
|---|---|---|---|
| Standard | 1500 px | 47° | tan θ with one radial term, k1 = −0.12 |
| Wide-angle | 600 px | 108° | division model, λ = −0.2, strong barrel |
| Fisheye | 480 px | 167° | equisolid-angle, r = 2f sin(θ/2); the image corners are outside the image circle |

- **Board.** A 10 × 7 ChArUco board, 30 mm squares, 22 mm markers, DICT_6X6_250, the [ChArUco board](/targets/charuco-composite/) of the shop. It is held closer to the wider lenses so that the squares stay 25 px or more: 700 to 1250 mm for the standard lens, 330 to 600 mm for the wide lens, 260 to 480 mm for the fisheye.
- **Images.** Every pixel is traced through the true lens onto the board, 0.8 px blur and 2 gray levels of noise are added. Corners come from OpenCV's `CharucoDetector`.
- **Views.** 150 per lens, the whole board in the image, tilted 10 to 40°, anywhere in the frame; the detector read 150 of 150 standard and wide views and 150 of 219 fisheye views. The detected corners reach 26° off axis on the standard lens, 61° on the wide lens and 75° on the fisheye. One more pool of 100 views on the wide lens keeps the board near the middle, reaching 36°.
- **Sessions.** For each lens, 20 sessions draw 20 views at random from the first 120; the same draws are used for every model. The last 30 views of each lens are held out.
- **Models.** Seven: `CALIB_FIX_K2 | CALIB_FIX_K3 | CALIB_ZERO_TANGENT_DIST` (1 term), `CALIB_FIX_K3 | CALIB_ZERO_TANGENT_DIST` (2), no flags (5), `CALIB_RATIONAL_MODEL` (8), with `CALIB_THIN_PRISM_MODEL` (12), with `CALIB_TILTED_MODEL` (14), and `cv2.fisheye.calibrate` with `CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW` (4).

Because the true lens is known, we can measure what a real session cannot: where the true lens and the solved lens put the same ray, over a grid of pixels, after rotating one camera to best match the other. mrcal calls this [model differencing](https://mrcal.secretsauce.net/differencing.html).

The grid runs as far off axis as the detected corners did: the whole image for the two narrower lenses, 75° for the fisheye.

The numbers below are medians over the 20 sessions. "Held out" is the RMS on the 30 views the session never saw, with each view's pose solved from the calibrated model. "Worse than 1 px" counts sessions whose worst-point error was above 1 px.

## The numbers

### Standard lens, 47°

| Model | Terms | RMS (px) | Held out (px) | Model error, worst (px) | Worse than 1 px |
|---|---|---|---|---|---|
| k1 only | 1 | 0.103 | 0.108 | 0.30 | 0 of 20 |
| k1, k2 | 2 | 0.103 | 0.108 | 0.31 | 0 of 20 |
| default | 5 | 0.103 | 0.108 | 0.37 | 2 of 20 |
| rational | 8 | 0.102 | 0.109 | 0.69 | 9 of 20 |
| thin prism | 12 | 0.102 | 0.109 | 0.80 | 8 of 20 |
| tilted | 14 | 0.102 | 0.109 | 0.78 | 6 of 20 |
| fisheye | 4 | 0.103 | 0.108 | 0.60 | 4 of 20 |

Every model fits this lens to a tenth of a pixel in RMS and the held-out views agree. The differences are in the column the report does not show: the three models with 8 or more terms are twice as far from the truth as the default.

Twenty views of 54 corners are not enough data to pin down eight rational terms, so the extra ones take the shape of the noise.

The true lens has one term, so the 1-term model is exact here by construction. The 2-term and 5-term models are within 0.08 px of it. There is no cost to the default on a lens like this, and a small one to anything above it.

### Wide-angle lens, 108°

| Model | Terms | RMS (px) | Held out (px) | Model error, worst (px) | Worse than 1 px | Focal length |
|---|---|---|---|---|---|---|
| k1 only | 1 | 0.872 | 0.962 | 78.77 | 20 of 20 | 654.1 |
| k1, k2 | 2 | 0.345 | 0.371 | 56.18 | 20 of 20 | 607.0 |
| default | 5 | 0.168 | 0.176 | 5.64 | 20 of 20 | 600.3 |
| rational | 8 | 0.143 | 0.153 | 0.90 | 9 of 20 | 600.0 |
| thin prism | 12 | 0.143 | 0.154 | 1.37 | 11 of 20 | 600.0 |
| tilted | 14 | 0.143 | 0.154 | 1.35 | 12 of 20 | 600.0 |
| fisheye | 4 | 0.143 | 0.153 | 0.53 | 1 of 20 | 600.1 |

The true focal length is 600 px. The one-term model gets it 9 % wrong and reports an RMS of 0.87 px, which is a visible warning. 

The default model is the dangerous one: it reports 0.168 px, a number most people would accept, with a focal length within 0.1 % of the truth, and is 5.64 px off at the image edge.

Where the error sits matters. Split by angle off axis, the default model is 0.41 px wrong out to 15°, 0.91 px to 30°, 1.39 px to 45° and 5.64 px from 45 to 60°. A session that only ever looks at the middle of such an image would never notice.

The rational model brings the edge to 0.90 px. The thin-prism and tilted terms add nothing on a lens with no decentering, and cost about half a pixel.

The fisheye model, whose radial function is a polynomial in the angle rather than in the tangent, follows a strong barrel lens most closely: 0.53 px, with 19 of 20 sessions under 1 px.

### Fisheye lens, 167°

| Model | Terms | RMS (px) | Held out (px) | Model error, worst to 60° (px) | Model error, worst to 75° (px) | Focal length |
|---|---|---|---|---|---|---|
| k1 only | 1 | 2.717 | 3.422 | 176.67 | over 1000 | 657.8 |
| k1, k2 | 2 | 1.614 | 2.327 | 133.94 | over 1000 | 566.3 |
| default | 5 | 0.999 | 1.537 | 60.84 | over 1000 | 520.4 |
| rational | 8 | 0.181 | 0.147 | 0.24 | 1.53 | 480.0 |
| thin prism | 12 | 0.183 | 0.149 | 0.45 | 4.52 | 480.1 |
| tilted | 14 | 0.182 | 0.148 | 0.49 | 3.68 | 480.1 |
| fisheye | 4 | 0.180 | 0.147 | 0.17 | 0.38 | 480.0 |

The true focal length is 480 px. The default model reports an RMS of 1 px, which is poor but not absurd, and it is wrong everywhere: 28.86 px at the worst point within 15° of the axis, 60.84 px out to 60°.

In the outer band, 60 to 75°, the polynomial in tan θ folds over and the error runs to thousands of pixels. The focal length is 8 % too long.

The rational model is a different matter. Its radial function is a ratio of two polynomials, which can stay finite where a single polynomial cannot, and it fits the fisheye to 0.24 px out to 60° and 1.53 px out to 75°.

If you have to stay with `cv2.calibrateCamera` on a fisheye, this is the flag. The 12 and 14 term models were worse at the edge, 4.52 and 3.68 px.

The fisheye model fits best, 0.38 px at the worst point out to 75°, and no session was over 1 px. Its RMS is the same as the rational model's, 0.180 against 0.181 px: the report cannot tell the two apart, and the held-out views cannot either.

## Two things about cv2.fisheye.calibrate

**Pass `CALIB_RECOMPUTE_EXTRINSIC`.** Without it, on this lens, the call returned without error in all 20 sessions, with an RMS between 87 and 439 px and a focal length of 529 to 658 px against a true 480. The RMS makes this failure impossible to miss, but the call does not warn.

**It may stop with an assertion.** With `CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW` and no initial guess, OpenCV 4.14.0 stopped 9 of our 20 sessions with `fabs(norm_u1) > 0` from `fisheye.cpp`. Dropping views with few corners did not help. Adding `CALIB_USE_INTRINSIC_GUESS` with any plausible matrix did: we tried focal lengths from 380 to 560 px and principal points up to 10 px off, and all 20 sessions ran every time, including OpenCV's own default values, image width / π and the image center. With `CALIB_CHECK_COND` added instead, 15 of 20 stopped.

The script at the end of this guide does the retry for you.

## The model does not rescue poor coverage

The second pool on the wide lens keeps the board near the middle of the image, never more than 36° off axis, and the models are judged out to 60° as before.

| Model | Terms | RMS (px) | Held out (px) | Model error, worst (px) |
|---|---|---|---|---|
| k1 only | 1 | 0.155 | 10.824 | 224.73 |
| k1, k2 | 2 | 0.121 | 1.912 | 236.88 |
| default | 5 | 0.121 | 1.946 | 230.59 |
| rational | 8 | 0.121 | 0.322 | 17.65 |
| thin prism | 12 | 0.121 | 0.376 | 23.92 |
| tilted | 14 | 0.121 | 0.426 | 27.29 |
| fisheye | 4 | 0.121 | 1.352 | 98.15 |

Six of the seven models report the same RMS, 0.121 px, lower than the 0.143 px of the sessions that covered the frame. All seven are wrong where the board never went.

The rational model extrapolates least badly, 17.65 px, and the fisheye model, best when the frame was covered, is 98 px off. A better model does not make up for missing corners, and the report cannot show that they are missing.

The held-out views can. Thirty views that reach the edges give the default model 1.946 px and the one-term model 10.8 px, against 0.18 and 0.96 px when the session had covered the frame. That is why the script below holds out a quarter of your images.

Where to put the board is the subject of the [target-size guide](/calibacademy/calibration-target-size/): corners in every part of the image, including the corners of the image.

## A check you can run

The script calibrates a folder of ChArUco images three ways, default, rational and fisheye, holds out the last quarter of the images, and reports where the three models disagree inside the area your corners covered.

Two models that agree to half a pixel are both fine. Where they part ways, the one with more terms is usually the one to trust, and the held-out RMS says whether it has overfitted.

Edit the board line for yours. It needs numpy, scipy and opencv-contrib-python 4.7 or later.

```python
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float64)

views = []
for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    if ci is not None and len(ci) >= 6:
        views.append((obj_all[ci.ravel()], cc.reshape(-1, 2).astype(np.float64)))
W, H = img.shape[1], img.shape[0]
n_test = max(3, len(views) // 4)
train, test = views[:-n_test], views[-n_test:]
print(f"{len(views)} images with corners: {len(train)} to calibrate, {n_test} held out")

crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
def fit_pinhole(flags):
    rms, K, d, _, _ = cv2.calibrateCamera([o.astype(np.float32) for o, _ in train], [c.astype(np.float32) for _, c in train], (W, H), None, None, flags=flags, criteria=crit)
    return rms, K, d
def fit_fisheye():
    o3 = [o.reshape(-1, 1, 3) for o, _ in train]; c3 = [c.reshape(-1, 1, 2) for _, c in train]
    flags = cv2.fisheye.CALIB_RECOMPUTE_EXTRINSIC | cv2.fisheye.CALIB_FIX_SKEW
    K0 = np.array([[max(W, H) / np.pi, 0, W / 2 - 0.5], [0, max(W, H) / np.pi, H / 2 - 0.5], [0, 0, 1]]); D0 = np.zeros((4, 1))
    try:
        rms, K, d, _, _ = cv2.fisheye.calibrate(o3, c3, (W, H), K0.copy(), D0.copy(), flags=flags, criteria=crit)
    except cv2.error:                                   # OpenCV 4.14 asserts on some sets of views without a guess
        rms, K, d, _, _ = cv2.fisheye.calibrate(o3, c3, (W, H), K0.copy(), D0.copy(), flags=flags | cv2.fisheye.CALIB_USE_INTRINSIC_GUESS, criteria=crit)
    return rms, K, d

def project(kind, pts, r, t, K, d):
    if kind == "fisheye":
        return cv2.fisheye.projectPoints(pts.reshape(-1, 1, 3), r, t, K, d)[0].reshape(-1, 2)
    return cv2.projectPoints(pts, r, t, K, d)[0].reshape(-1, 2)
def rays(kind, px, K, d):
    p = px.reshape(-1, 1, 2)
    n = (cv2.fisheye.undistortPoints(p, K, d) if kind == "fisheye" else cv2.undistortPoints(p, K, d)).reshape(-1, 2)
    v = np.hstack([n, np.ones((len(n), 1))]); return v / np.linalg.norm(v, axis=1, keepdims=True)
def held_out(kind, K, d):
    se, n = 0.0, 0
    for o, c in test:
        v = rays(kind, c, K, d)
        _, r, t = cv2.solvePnP(o, v[:, :2] / v[:, 2:], np.eye(3), None)
        p = project(kind, o, r, t, K, d); se += ((p - c) ** 2).sum(); n += len(c)
    return np.sqrt(se / n)

models = {"5 terms (default)": ("pinhole",) + fit_pinhole(0),
          "8 terms (rational)": ("pinhole",) + fit_pinhole(cv2.CALIB_RATIONAL_MODEL),
          "fisheye (4 terms)": ("fisheye",) + fit_fisheye()}
for name, (kind, rms, K, d) in models.items():
    print(f"{name:20s} RMS {rms:.3f} px   held-out RMS {held_out(kind, K, d):.3f} px   fx {K[0, 0]:.1f}")

# Where two models disagree, inside the area the corners covered.
allc = np.vstack([c for _, c in views]); cx, cy = allc.mean(0); reach = np.hypot(allc[:, 0] - cx, allc[:, 1] - cy).max()
g = np.array([(x, y) for y in np.arange(20, H, 40) for x in np.arange(20, W, 40)], np.float64)
g = g[np.hypot(g[:, 0] - cx, g[:, 1] - cy) <= reach]
def disagreement(a, b):
    ka, _, Ka, da = models[a]; kb, _, Kb, db = models[b]
    v = rays(ka, g, Ka, da)
    def resid(w):
        R, _ = cv2.Rodrigues(w); p = project(kb, v @ R.T, np.zeros(3), np.zeros(3), Kb, db); p[~np.isfinite(p)] = 1e4
        return (p - g).ravel()
    e = least_squares(resid, np.zeros(3), method="lm")
    return np.linalg.norm(resid(e.x).reshape(-1, 2), axis=1).max()
d58 = disagreement("5 terms (default)", "8 terms (rational)"); d8f = disagreement("8 terms (rational)", "fisheye (4 terms)")
print(f"worst disagreement inside the covered area: 5 vs 8 terms {d58:.2f} px, 8 terms vs fisheye {d8f:.2f} px")
if d58 < 0.5 and d8f < 0.5:
    print("The three models agree to half a pixel. The default 5 terms are enough for this lens.")
elif d8f < 0.5:
    print("5 terms are not enough; 8 terms and the fisheye model agree. Use CALIB_RATIONAL_MODEL, or cv2.fisheye if the lens is wider than about 100 degrees.")
else:
    print("The models disagree. Prefer the one with the lowest held-out RMS, and add views near the edges and corners of the image.")
```

On 24 rendered views through the standard lens:

```text
24 images with corners: 18 to calibrate, 6 held out
5 terms (default)    RMS 0.111 px   held-out RMS 0.122 px   fx 1499.7
8 terms (rational)   RMS 0.111 px   held-out RMS 0.123 px   fx 1499.7
fisheye (4 terms)    RMS 0.111 px   held-out RMS 0.122 px   fx 1499.8
worst disagreement inside the covered area: 5 vs 8 terms 0.19 px, 8 terms vs fisheye 0.18 px
The three models agree to half a pixel. The default 5 terms are enough for this lens.
```

Through the wide-angle lens:

```text
24 images with corners: 18 to calibrate, 6 held out
5 terms (default)    RMS 0.136 px   held-out RMS 0.138 px   fx 599.3
8 terms (rational)   RMS 0.133 px   held-out RMS 0.135 px   fx 600.4
fisheye (4 terms)    RMS 0.133 px   held-out RMS 0.133 px   fx 600.1
worst disagreement inside the covered area: 5 vs 8 terms 2.61 px, 8 terms vs fisheye 0.30 px
5 terms are not enough; 8 terms and the fisheye model agree. Use CALIB_RATIONAL_MODEL, or cv2.fisheye if the lens is wider than about 100 degrees.
```

Three RMS values within 0.003 px of each other, and a 2.6 px disagreement between two of the models. The disagreement is the number to read.

Through the fisheye:

```text
24 images with corners: 18 to calibrate, 6 held out
5 terms (default)    RMS 0.907 px   held-out RMS 1.323 px   fx 521.8
8 terms (rational)   RMS 0.192 px   held-out RMS 1.773 px   fx 480.3
fisheye (4 terms)    RMS 0.192 px   held-out RMS 0.161 px   fx 480.2
worst disagreement inside the covered area: 5 vs 8 terms 297.83 px, 8 terms vs fisheye 118.17 px
The models disagree. Prefer the one with the lowest held-out RMS, and add views near the edges and corners of the image.
```

With only 18 images the rational model fits them to 0.19 px and the held-out images to 1.77 px, worse than the default: eight terms overfitted the edge of a fisheye from too few views. The fisheye model, with four, did not. The held-out column is what separates them; the RMS column is identical.

## What we expected and did not find

- **That more terms would never hurt.** On the 47° lens, 8 to 14 terms doubled the model error, from 0.37 to 0.69 to 0.80 px, with the same RMS.
- **That the pinhole model would be hopeless on a fisheye.** The rational model reached 1.53 px out to 75° off axis, and 0.24 px out to 60°. The default model was hopeless; the rational one was not.
- **That the fisheye model would only suit a fisheye.** It fitted the 108° wide-angle lens best of all, 0.53 px against 0.90 for the rational model.
- **That `cv2.fisheye.calibrate` would run or fail cleanly.** It stopped with an assertion in 9 of 20 sessions, and ran in all of them once given an initial guess it did not need the value of.

## What to do

- Up to about 60° across: the default. Do not add flags.
- 90° and wider: `CALIB_RATIONAL_MODEL`. Try `cv2.fisheye` as well and keep whichever has the lower held-out RMS.
- Fisheye: `cv2.fisheye.calibrate` with `CALIB_RECOMPUTE_EXTRINSIC | CALIB_FIX_SKEW`; on an assertion, add `CALIB_USE_INTRINSIC_GUESS`. If a downstream tool only accepts the pinhole model, use the rational one and expect a pixel or two at the edge.
- Whatever the model, cover the image, corners included, and hold out a quarter of the images. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the view plan.
- Run the script above. Half a pixel of disagreement between the models is noise; more is the lens asking for a different model, or for views where it has none.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, infinite depth of field. A real fisheye at 300 mm has a depth-of-field problem at the edges that this test does not.
- **Three invented lenses.** A real lens is not exactly a one-term polynomial, a division model or an equisolid projection. The thresholds, about 60° and about 90°, come from these three and should be read as a decade, not a degree.
- **Twenty views of one board.** More views would let the 8 to 14 term models fit the 47° lens better, and fewer, as the 18-view fisheye run showed, would make them worse. The ranking between the lenses would not change.
- **Perfect centering.** The principal point sits at the image center and the lens has no decentering, so the tangential, thin-prism and tilted terms had nothing to find. A lens with a tilted sensor may need them; this test cannot say.
- **No real tool chain.** Kalibr, ROS and other tools have their own models and flags, and a model that is right in OpenCV has to be written in their convention. We did not run them.

The scripts and the saved results are in our repository under `docs/content/experiments/distortion-model/`.
