---
title: "Circle-grid center bias: how big is it?"
description: "The blob center of a circle is not the image of its center. We measured the offset on rendered circle grids, calibrated through it, and then took it out."
date: 2026-12-11
updated: 2026-12-11
readingTime: "8 min"
keyRule: "The center of a circle's blob is offset from the image of the circle's center once the board is tilted. On our rendered boards the offset grew with the square of the circle's size in the image: 0.004 px for 8 px circles, 0.10 px for 42 px circles, 0.5 px at worst. cv2.calibrateCamera absorbed most of it into the poses and reported an RMS of 0.008 px either way; what was left was a focal length 0.26 px short and a model 0.13 px wrong at the worst point. Three rounds of predicting the offset from the solution and subtracting it brought that to 0.04 px. Below 15 px across, the offset is under 0.01 px and not worth the work."
related: ["charuco-vs-checkerboard-vs-aprilgrid", "calibration-software-target-compatibility", "calibration-target-size", "reprojection-error", "opencv-camera-calibration", "corner-detection-troubleshooting", "calibration-board-tilt-angle", "circle-grid-half-turn"]
products: ["circlegrid-composite", "checkerboard-composite"]
sampleFiles: []
faq:
  - q: "Why is the center of a circle's blob not the image of the circle's center?"
    a: "A tilted circle projects to an ellipse, and the point where the circle's center lands is not the ellipse's center: the half of the circle nearer the camera is larger in the image, so the area centroid shifts toward it. A blob detector returns the area centroid. Lens distortion bends the outline again. On our rendered grids the detector matched the geometric centroid to 0.007 px, so the offset is in the geometry, not in the detector."
  - q: "How large is the circle-center offset in practice?"
    a: "It grows with the square of the circle's size in the image and roughly with the tilt. Rendered at 5 to 40° of tilt, circles 6 to 14 px across were off by 0.004 px in the median and 0.02 px at most; 28 to 69 px circles by 0.10 px in the median and 0.40 px at most. Boards at 40 to 60° took the worst case to 0.5 px."
  - q: "Does the offset show up in the reprojection error?"
    a: "No. The 20-view sessions on 28 to 69 px circles reported an RMS of 0.008 px with the offset in and 0.008 px with it out, and the held-out RMS agreed. The offset is smooth over the board, so the solved poses soak most of it up. What stayed in the camera was a focal length 0.26 px short and a model 0.08 px wrong on average and 0.13 px at the worst point."
  - q: "How do I take the circle-center offset out in OpenCV?"
    a: "Calibrate on the blob centers, then for every view project each circle's rim with cv2.projectPoints under the solved camera and pose, take the area centroid of the projected outline, and subtract its difference from the projected center out of the detected point. Calibrate again on the corrected points and repeat two more times. cv2.calibrateCamera has no option for this; the script in the guide does it in 40 lines."
  - q: "Should I use small circles to avoid the offset?"
    a: "Not below about 12 px across. At 6 to 14 px the offset was under 0.02 px but the centroid itself was noisier, 0.017 px against 0.007 px for large circles, and the calibration was worse than with 11 to 27 px circles. Between 12 and 25 px the offset and the noise are both small; above 25 px, take the offset out if the model has to be better than 0.1 px."
---

We rendered an asymmetric 4 × 11 circle grid with five circle sizes, and a checkerboard of the same footprint, through two lenses with known projections, 150 views each. For every circle we knew where its center really landed and compared that with the point `cv2.findCirclesGrid` returned.

Then we calibrated from those points, compared each solved camera with the true lens over the whole image, and ran the calibration again with the offset predicted from the solution and subtracted.

![RMS beside the worst lens-model error for a checkerboard and five circle sizes. The RMS falls from 0.069 to 0.008 px as the circles grow; the model error is 0.31 px for the checkerboard, 0.06 to 0.13 px for the circles, 0.04 once corrected.](../../assets/guides/circle-grid-rms-vs-model-error.svg)

The left bars are what the calibration report shows. The right bars are how far the solved camera is from the true one at the worst pixel, which no report shows.

All of it is simulation with one board layout and two invented lenses; the last section says what that leaves out. For the choice between circles and corners in general, see the [pattern comparison](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/).

## Why the center moves

A circle seen at an angle projects to an ellipse. The image of the circle's center is inside that ellipse, but not at its center: the half of the circle nearer the camera is larger in the image, so the ellipse's area centroid sits a little toward it.

`cv2.findCirclesGrid` finds each circle with `SimpleBlobDetector`, which returns the area centroid of the blob. Lens distortion then bends the outline, so the blob is not quite an ellipse and the centroid moves again.

We checked that this is the whole story. For every rendered circle we traced 256 points of its rim through the true lens, took the area centroid of that outline, and compared it with the detected point: 0.007 px apart in the mean for the largest circles, 0.017 px for the smallest.

The detector measures the centroid exactly; the centroid is what is off.

## How big it is

The grid has OpenCV's layout for a 4 × 11 asymmetric grid with a 30 mm row pitch, and circles of 6, 12, 18, 24 and 30 mm. Both lenses have a focal length of 1500 px on a 1280 × 960 image and the board was 700 to 1250 mm away, tilted 5 to 40°.

The offset between the geometric centroid and the true center, on the lens without distortion:

| Circle size in the image | Tilt 0 to 10° | 10 to 20° | 20 to 30° | 30 to 45° |
|---|---|---|---|---|
| Under 15 px | 0.001 | 0.003 | 0.006 | 0.008 |
| 15 to 25 px | 0.006 | 0.017 | 0.028 | 0.040 |
| 25 to 35 px | 0.016 | 0.040 | 0.062 | 0.089 |
| 35 to 60 px | 0.029 | 0.074 | 0.122 | 0.163 |

Medians in px over every circle in the bin. The largest single offset was 0.49 px, for a 70 px circle on a board tilted 37°.

Doubling the circle's size in the image multiplies the offset by four: 0.017 px for the 12 mm circles, 0.068 px for the 24 mm ones, over the same poses. More tilt adds roughly in proportion.

Boards at 40 to 60° of tilt, which had to stand further back to stay in the frame, moved the median for the 30 mm circles from 0.10 to 0.14 px and the worst case to 0.5 px.

The standard lens, with one radial term that pulls the image corners in by about 27 px, changed little: the same medians and a smaller worst case, 0.40 px against 0.49 px, because barrel distortion shrinks the outer half of each circle a little.

## What it does to a calibration

20 sessions of 20 views for each pattern, drawn from the same poses, with 30 further views held out. Medians over the sessions, on the standard lens:

| Pattern | Circles in the image | RMS (px) | Held out (px) | Focal length error (px) | Model error, mean (px) | Model error, worst (px) |
|---|---|---|---|---|---|---|
| Checkerboard, cornerSubPix | — | 0.069 | 0.073 | −0.27 | 0.085 | 0.31 |
| Circles 6 mm | 6 to 14 px | 0.018 | 0.021 | −0.09 | 0.023 | 0.08 |
| Circles 12 mm | 11 to 27 px | 0.013 | 0.014 | +0.03 | 0.017 | 0.06 |
| Circles 18 mm | 17 to 41 px | 0.010 | 0.011 | −0.13 | 0.035 | 0.09 |
| Circles 24 mm | 23 to 55 px | 0.009 | 0.010 | −0.14 | 0.043 | 0.13 |
| Circles 30 mm | 28 to 69 px | 0.008 | 0.009 | −0.26 | 0.078 | 0.13 |
| Circles 30 mm, offset taken out | 28 to 69 px | 0.008 | 0.009 | 0.00 | 0.012 | 0.04 |

The model error is the pixel difference between the solved camera and the true lens over a grid across the whole image, after the best rotation between the two is removed. The true focal length is 1500 px.

Three things to read off this table.

**The RMS cannot see the offset.** It falls as the circles grow, because a bigger blob has a steadier centroid, and it is the same to three decimals with the offset in or out. The held-out RMS is no better: the held-out views carry the same offset.

**Most of the offset goes into the poses.** The 30 mm circles carried 0.10 px of offset in the median and the model came out 0.078 px wrong in the mean. On the lens without distortion the same sessions were 0.13 px wrong in the mean and 0.27 px at worst, with the focal length 0.45 px short.

**Taking it out works.** Three rounds of correction removed 0.107 px per point in the median and left a model 0.012 px wrong in the mean and 0.04 px at worst, with the focal length right to 0.01 px. On the steep boards, 40 to 60°, the same correction took the worst error from 0.22 px to 0.03 px.

The checkerboard row is there for scale. In this render `cornerSubPix` placed corners 0.053 px off in the mean, and that noise left a model 0.31 px wrong at the worst point, more than any circle grid.

The [pattern comparison](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/) got 0.024 px from the same detector on a different render; the number depends on square size, blur and window.

## Taking the offset out

1. **Calibrate on the blob centers** as usual, keeping the per-view `rvecs` and `tvecs`.

2. **For every circle in every view, project its rim**: 128 points on the circle in board coordinates, through `cv2.projectPoints` with the solved camera and that view's pose.

3. **Take the area centroid** of the projected outline with the shoelace formula, and subtract the projected center from it. That difference is the offset the detector was bound to measure, under the current solution.

4. **Subtract the offset from each detected point** and calibrate again. Repeat from step 2 twice; in our runs the second and third rounds changed the result by less than 0.001 px.

5. **Compare the two cameras** over the image, not the two RMS values. Undistort a grid of pixels with each and look at how far the points moved.

`cv2.calibrateCamera` has no flag for this; the script below does it. It needs numpy and OpenCV 4.x.

```python
import glob, sys, numpy as np, cv2

folder, cols, rows, s, diam = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
obj = np.array([[(2 * j + i % 2) * s, i * s, 0] for i in range(rows) for j in range(cols)], np.float32)
rim = obj[:, None, :] + np.c_[np.cos(np.linspace(0, 2 * np.pi, 128, endpoint=False)) * diam / 2,
                              np.sin(np.linspace(0, 2 * np.pi, 128, endpoint=False)) * diam / 2, np.zeros(128)][None].astype(np.float32)

p = cv2.SimpleBlobDetector_Params(); p.minArea, p.maxArea, p.filterByColor, p.blobColor = 15, 40000, True, 0
det = cv2.SimpleBlobDetector_create(p)
imgs, size = [], None
for f in sorted(glob.glob(f"{folder}/*.png") + glob.glob(f"{folder}/*.jpg")):
    im = cv2.imread(f, cv2.IMREAD_GRAYSCALE); size = (im.shape[1], im.shape[0])
    ok, c = cv2.findCirclesGrid(im, (cols, rows), flags=cv2.CALIB_CB_ASYMMETRIC_GRID, blobDetector=det)
    if ok: imgs.append(c.reshape(-1, 2))
print(f"{len(imgs)} images with the grid")

def centroid(poly):
    x, y = poly[..., 0], poly[..., 1]; x1, y1 = np.roll(x, -1, -1), np.roll(y, -1, -1); cr = x * y1 - x1 * y; a = cr.sum(-1) / 2
    return np.stack([((x + x1) * cr).sum(-1) / (6 * a), ((y + y1) * cr).sum(-1) / (6 * a)], -1)

def offsets(K, d, rv, tv):
    """Predicted blob center minus projected circle center, per circle, from the current solution."""
    ell = cv2.projectPoints(rim.reshape(-1, 3), rv, tv, K, d)[0].reshape(len(obj), -1, 2)
    return centroid(ell) - cv2.projectPoints(obj, rv, tv, K, d)[0].reshape(-1, 2)

crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
rms0, K0, d0, rvs, tvs = cv2.calibrateCamera([obj] * len(imgs), imgs, size, None, None, criteria=crit)
K, d = K0, d0
for it in range(3):
    fixed = [im - offsets(K, d, rv, tv) for im, rv, tv in zip(imgs, rvs, tvs)]
    rms1, K, d, rvs, tvs = cv2.calibrateCamera([obj] * len(imgs), fixed, size, None, None, criteria=crit)
off = np.concatenate([offsets(K, d, rv, tv) for rv, tv in zip(rvs, tvs)])
mag = np.linalg.norm(off, axis=1)

u, v = np.meshgrid(np.arange(20, size[0], 40, dtype=np.float32), np.arange(20, size[1], 40, dtype=np.float32))
pts = np.stack([u.ravel(), v.ravel()], 1).reshape(-1, 1, 2)
a = cv2.undistortPoints(pts, K0, d0, P=K0).reshape(-1, 2); b = cv2.undistortPoints(pts, K, d, P=K0).reshape(-1, 2)
moved = np.linalg.norm(a - b, axis=1)

print(f"center offset taken out: mean {mag.mean():.3f} px, largest {mag.max():.3f} px")
print(f"raw blob centers:  RMS {rms0:.3f} px  fx {K0[0,0]:.1f}  fy {K0[1,1]:.1f}  cx {K0[0,2]:.1f}  cy {K0[1,2]:.1f}  k1 {d0[0,0]:+.4f}")
print(f"offset taken out:  RMS {rms1:.3f} px  fx {K[0,0]:.1f}  fy {K[1,1]:.1f}  cx {K[0,2]:.1f}  cy {K[1,2]:.1f}  k1 {d[0,0]:+.4f}")
print(f"undistortion moved by: mean {moved.mean():.3f} px, largest {moved.max():.3f} px over the image")
```

Run it as `python circle_center_check.py <folder> 4 11 30 30` for a 4 × 11 grid with a 30 mm pitch and 30 mm circles; the last two numbers are what your grid was printed with. On 30 rendered views of that grid on the standard lens:

```text
30 images with the grid
center offset taken out: mean 0.120 px, largest 0.395 px
raw blob centers:  RMS 0.008 px  fx 1499.7  fy 1499.7  cx 640.0  cy 480.0  k1 -0.1199
offset taken out:  RMS 0.017 px  fx 1500.0  fy 1500.0  cx 640.0  cy 480.0  k1 -0.1198
undistortion moved by: mean 0.112 px, largest 0.271 px over the image
```

The RMS went up, from 0.008 to 0.017 px, and the camera got better: the focal length moved from 0.3 px short to the true 1500 px, and the undistortion moved by up to 0.27 px.

The last line is the one to judge by. If it says a few hundredths of a pixel, the offset was not worth correcting on your images.

The correction assumes the printed circle diameter is right and the blob is the whole circle. A print whose dots came out 5 % larger than drawn, or a threshold that eats the edge of each dot, changes the predicted offset by about twice that share, 10 %, which is still far better than leaving it in.

## When it matters

- **Circles under 15 px across:** the offset is under 0.02 px, below the centroid noise. Leave it.
- **15 to 25 px:** up to 0.05 px at 30 to 45° of tilt. The model error it leaves is about what a good corner detector leaves anyway. Correct it if the camera matrix has to be stable to a tenth of a pixel between sessions.
- **25 px and above:** 0.05 to 0.5 px per point depending on tilt. The RMS will still read well. Correct it, or hold the board flatter at the cost of a weaker focal length, which the [tilt guide](/calibacademy/calibration-board-tilt-angle/) puts a number on.
- **Stereo and multi-camera rigs:** the two cameras see the same circle from different sides, so the offsets differ between them and go partly into the relative pose. The same correction applies per camera before `cv2.stereoCalibrate`.

Our [circle grid generator](/tools/generator/circles/) draws its default 4 × 11 grid at an 18 mm pitch with 10 mm circles. When that grid fills about 60 % of a 1280 × 960 frame, the circles are about 30 px across, which is where the offset starts to matter.

## What we expected and did not find

- **That the offset would be a bias in the focal length.** It mostly was not. With 0.10 px of offset per point, the focal length came out 0.26 px short on 1500, under 0.02 %. The poses absorbed the rest.
- **That the held-out RMS would catch it.** It did not, because the held-out views have the same offset. A held-out set shows overfitting, not a systematic error that every view shares.
- **That distortion would make the offset much larger.** On a lens with 27 px of barrel distortion at the corners it made the worst case smaller, 0.40 px against 0.49 px. A lens with pincushion distortion would do the opposite.
- **That small circles are the easy way out.** The 6 mm circles had next to no offset and still calibrated worse than the 12 mm ones, because their centroids were noisier.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, 0.8 px of blur and 2 gray levels of noise. A real print has edge ink spread and a real lens has a point spread function that both move the centroid in their own way.
- **One detector.** `SimpleBlobDetector` with the area-centroid it returns by default. An ellipse fit to the edge gives the ellipse's center, which has the same offset; a detector that fits the projected circle to the image geometrically does not, and we did not test one.
- **Two invented lenses.** Both at 1500 px focal length with a 46° field. Wider lenses put more of the offset into distortion terms, and a fisheye needs its own rim projection through `cv2.fisheye.projectPoints`.
- **One grid layout.** The 4 × 11 asymmetric grid at a 30 mm pitch; the offset per circle does not depend on the layout, but how much of it the poses absorb may.

The scripts and the saved results are in our repository under `docs/content/experiments/circle-grid-bias/`.
