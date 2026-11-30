---
title: "How do you calibrate a thermal camera?"
description: "A simulated 640 × 512 LWIR calibration in OpenCV: stretch the 14-bit frame, leave one flag off, and pick corners that do not bias the focal length."
date: 2026-11-16
updated: 2026-11-30
readingTime: "14 min"
keyRule: "Stretch the radiometric frame from its full bit depth, call findChessboardCornersSB without CALIB_CB_NORMALIZE_IMAGE on the image enlarged two times, or use a grid of 20 mm dots; in our simulation those two were the only choices that stayed near 1 px of model error."
related: ["opencv-camera-calibration", "corner-detection-troubleshooting", "calibration-target-size", "reprojection-error", "tof-depth-camera-calibration", "in-cabin-850-940nm-camera-calibration"]
products: ["thermal-calibration-target", "circlegrid-composite", "checkerboard-composite"]
sampleFiles: []
faq:
  - q: "Can I calibrate a thermal camera with a printed checkerboard?"
    a: "Not at room temperature. Ink and paper have almost the same emissivity, so the board radiates evenly and the pattern is invisible in the 8 to 14 µm band. The pattern needs an emissivity or temperature difference: a heated plate with low- and high-emissivity areas, or a board in front of a warm or cold background."
  - q: "Checkerboard or circle grid for a thermal camera?"
    a: "In our simulation a grid of 20 mm dots on a 40 mm pitch was the steadier choice: model error 0.73 px at full contrast, 0.79 px at 15 gray levels, and still found at 8 levels. A checkerboard matched it (0.66 px) only when findChessboardCornersSB ran on the image enlarged two times, and it was not found at 8 levels."
  - q: "Why does findChessboardCornersSB find nothing in my thermal image?"
    a: "Two causes showed up in our simulation. The frame was converted by keeping the top 8 bits, which left 5 gray levels of pattern: stretch the 16-bit frame instead. Or CALIB_CB_NORMALIZE_IMAGE was set: with a room 20 gray levels cooler than the plate it found 0 of 40 boards, and 40 of 40 without the flag."
  - q: "Does the softness of thermal edges bias the calibration?"
    a: "Blur alone did little: with a lens blur of 3 px the model error went from 0.66 to 1.03 px. What biased the focal length by 0.64 % was the detector's own corner estimate at 20 to 34 px per square. Enlarging the image two times before detection removed it."
  - q: "How do I get the extrinsics between a thermal and a visible camera?"
    a: "Use a board both cameras see, calibrate each camera on its own, then run stereoCalibrate with CALIB_FIX_INTRINSIC on the paired detections. In six simulated runs of 20 pairs, thermal pixels landed within 0.2 to 1.1 px of the right place on a 1600 × 1200 visible image."
---

A thermal camera does not see ink. It sees how much each surface radiates in the 8 to 14 µm band, and black ink on white paper radiates almost exactly like the paper around it. The checkerboard that calibrates every other camera in the building looks like a blank gray rectangle.

This page is a simulation. We rendered a heated plate through a 640 × 512 LWIR camera whose true parameters we know, ran the OpenCV detectors on it, and measured how far each calibration ended from the true camera. No real thermal camera was used.

![Model error of the solved camera for four ways of getting the points, in three conditions](../../assets/guides/thermal-model-error-by-method.svg)

Each bar is the median of 8 calibrations of 20 views. Model error is the largest distance, over the image, between where the true camera and the solved one put the same ray.

## The short version

- **Stretch from the full bit depth.** Keeping the top 8 bits of the 14-bit frame left 5 gray levels of pattern, and `findChessboardCornersSB` found 0 of 40 boards. After a percentile stretch of the 16-bit frame it found 38.

- **Leave `CALIB_CB_NORMALIZE_IMAGE` off.** With the room 20 gray levels cooler than the plate, the flag took the same detector from 40 of 40 boards to 0.

- **The detector's own corners biased the focal length.** At 20 to 34 px per square they gave +0.64 % and a model error of 3.04 px, with an RMS of 0.106 px that looked fine.

- **Enlarging the image two times removed the bias.** The same detector on the enlarged image gave −0.02 % and 0.66 px.

- **`cornerSubPix` is a fragile repair.** A 9 × 9 window fixed the bias at full contrast (0.91 px) and made things worse with a 3 px blur (25.02 px) and at 15 gray levels (5.92 px).

- **Dots held up best.** A grid of 20 mm dots stayed between 0.73 and 0.95 px in the three conditions of the figure, and was still found at 8 gray levels, where no checkerboard was.

## The test

The camera has 17 µm pixels and a 13 mm lens: about 45° of horizontal field of view, a focal length of 765 px and moderate barrel distortion. The plate carries 10 × 7 squares of 40 mm (9 × 6 inner corners), or 9 × 6 dots on a 40 mm pitch, with 20 mm of plain plate around the pattern.

Views are 0.9 to 1.5 m away and tilted up to 40°, which puts 20 to 34 px on a square. Every pixel is traced through the lens model onto the plate. The pattern is blurred twice: on the plate for heat spreading (1 mm sigma unless stated) and in the image for the lens (1.5 px unless stated).

Unless stated, the cool areas sit at 110 gray levels, the warm ones 60 levels above, the room behind the plate at 90, and the noise is 1.5 levels.

Detection rows have 40 views. A board counts as found when every returned point is within 3 px of its true place; a grid with a point further off counts as wrong.

Calibration rows are 8 runs of 20 views with `calibrateCamera` and its default lens model, OpenCV 5.1.0. The scripts and the saved results are in our repository under `docs/content/experiments/thermal-camera/`.

## 1. Make the pattern radiate

A surface's thermal signal depends on its temperature and emissivity; neighboring areas look different when either differs. A heated plate uses both: it is warmer than the room, and it pairs a high-emissivity surface (reads warm) with a low-emissivity one (reflects the cooler room, reads cool).

The do-it-yourself versions work for a few minutes. A board warmed with a hair dryer, foil and paint in front of a radiator, a printed board in the sun: all give contrast that fades or drifts between frames, and the low-emissivity squares mirror whatever warm object stands in front of them.

What matters for the calibration is the contrast in gray levels against the noise, not the temperature difference as such. This section is general practice; the simulation starts at the frame the camera delivers.

Before you capture, let the camera run for its warm-up time, trigger a flat-field (shutter) correction, and keep the board still while the core takes the next one. Frames taken during the correction are unusable.

## 2. Convert the radiometric frame

Most thermal cores deliver 14- or 16-bit frames. The simulated frame has 300 counts of pattern on a 7600 count background with 8 counts of noise. The pattern occupies a small part of the range, and the obvious conversion, keeping the top 8 bits, throws most of it away.

Cells are boards found of 40 and the median corner error in px. "Classic" is `findChessboardCorners` followed by `cornerSubPix` with a 9 × 9 window; "SB" is `findChessboardCornersSB`. Levels is the pattern contrast in gray levels after the conversion.

| Conversion | Levels | Classic | SB |
|---|---|---|---|
| Top 8 bits (`>> 6`) | 5 | 40 / 0.40 | 0 |
| Top 8, stretched | 183 | 39 / 0.40 | 40 / 0.11 |
| 16 bits, stretched | 188 | 38 / 0.15 | 38 / 0.10 |

The classic detector found the board at 5 gray levels, because it thresholds locally. Its corners were 0.40 px off, and a stretch after the rounding did not bring that back. Stretching from the original bit depth did (0.15 px).

These are the functions used for the rest of this page:

```python
import cv2
import numpy as np

def stretch(frame, lo=1, hi=99):
    """Map the lo..hi percentile range of a frame of any bit depth to 0..255."""
    a, b = np.percentile(frame, [lo, hi])
    return np.clip((frame.astype(np.float32) - a) * 255.0 / max(b - a, 1), 0, 255).astype(np.uint8)

def find_checkerboard(img8, pattern):
    """Inner corners (N, 2) in pixels of img8, or None. The search runs on the image enlarged two times."""
    big = cv2.resize(img8, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    ok, corners = cv2.findChessboardCornersSB(big, pattern, flags=0)       # no CALIB_CB_NORMALIZE_IMAGE
    return (corners.reshape(-1, 2) - 0.5) / 2 if ok else None

def find_dots(img8, pattern, warm_dots=False):
    """Dot centers (N, 2) of a symmetric grid, or None. Cool dots by default."""
    p = cv2.SimpleBlobDetector_Params()
    p.filterByArea = True; p.minArea = 20; p.maxArea = 20000
    p.filterByCircularity = False; p.filterByConvexity = False; p.filterByInertia = False
    p.minThreshold = 20; p.maxThreshold = 240; p.thresholdStep = 20
    p.blobColor = 255 if warm_dots else 0
    smooth = cv2.GaussianBlur(img8, (0, 0), 1.0)
    ok, centers = cv2.findCirclesGrid(smooth, pattern, flags=cv2.CALIB_CB_SYMMETRIC_GRID,
                                      blobDetector=cv2.SimpleBlobDetector_create(p))
    return centers.reshape(-1, 2) if ok else None

def pattern_contrast(img8, points):
    """95th minus 5th percentile of the gray levels inside the found pattern."""
    x0, y0 = np.floor(points.min(axis=0)).astype(int); x1, y1 = np.ceil(points.max(axis=0)).astype(int)
    roi = img8[max(y0, 0):y1, max(x0, 0):x1]
    return float(np.percentile(roi, 95) - np.percentile(roi, 5))
```

One simulated frame of each plate through them, run by `detect_demo.py`:

```text
checkerboard: top 8 bits found False, stretched found True
  contrast 5 gray levels in the top 8 bits, 187 after the stretch
  mean distance from the true points 0.04 px, worst 0.09 px
dot grid: top 8 bits found False, stretched found True
  contrast 4 gray levels in the top 8 bits, 164 after the stretch
  mean distance from the true points 0.10 px, worst 0.16 px
```

If the camera's own AGC already gives you an 8-bit stream, switch it to a fixed (linear) mode or lock it for the capture. An AGC that re-stretches every frame changes the gray levels around every edge from frame to frame.

## 3. Leave the normalize flag off

`CALIB_CB_NORMALIZE_IMAGE` equalizes the histogram before the search. Most of a thermal calibration frame is the room, so the histogram is the room's. We moved the room from 80 gray levels cooler than the cool squares to 120 levels warmer:

| Room (levels) | Flag off | Flag on |
|---|---|---|
| −80 | 38 / 0.09 | 0 |
| −20 | 40 / 0.10 | 0 |
| 0 | 39 / 0.10 | 30 / 0.32 |
| +30 | 40 / 0.10 | 40 / 0.10 |
| +60 | 40 / 0.10 | 36 / 0.34 |
| +120 | 40 / 0.09 | 0 |

With the flag on, `findChessboardCornersSB` worked only when the room sat between the warm and the cool squares. Without it the room did not matter. Where the flag still found boards, the corners were three times further off.

## 4. Contrast decides what is found

On the 8-bit frame as it is, with 1.5 levels of noise:

| Contrast (levels) | Classic | SB | Dots |
|---|---|---|---|
| 60 | 40 / 0.14 | 38 / 0.11 | 39 / 0.12 |
| 30 | 40 / 0.28 | 32 / 0.13 | 0 |
| 15 | 32 / 0.58 | 0 | 0 |
| 8 | 3 / 1.10 | 0 | 0 |
| 5 | 0 | 0 | 0 |

"Dots" is `find_dots` above. `findCirclesGrid` with its default blob detector did the same here: 39 boards at 60 levels and none below. At 8 levels the classic detector returned 24 more boards with a corner more than 3 px off.

After the percentile stretch, with SB also run on the image enlarged two times ("SB 2 ×", `find_checkerboard` above):

| Contrast (levels) | SB | SB 2 × | Dots |
|---|---|---|---|
| 60 | 38 / 0.10 | 36 / 0.05 | 39 / 0.10 |
| 30 | 40 / 0.11 | 39 / 0.07 | 39 / 0.11 |
| 15 | 38 / 0.14 | 39 / 0.13 | 39 / 0.14 |
| 8 | 0 | 0 | 38 / 0.23 |
| 5 | 0 | 0 | 1 / 0.38 |

The classic detector is left out of this table. The stretch changed it little: 40, 40, 33 and 7 boards at 60, 30, 15 and 8 levels.

The stretch adds no information; it puts the pattern where the thresholds expect it. It brought SB back at 30 and 15 levels and the tuned dots back down to 8. The default blob detector came back at 30 levels (39 boards) and not at 15.

At 8 levels the contrast is five times the noise, and no checkerboard detector gave usable corners. At 5 levels nothing did. A plate that holds its contrast is worth more than any setting on this page.

## 5. Blur and heat spreading

Lens blur at full contrast:

| Blur (px) | SB | SB 2 × | Dots |
|---|---|---|---|
| 0.7 | 39 / 0.11 | 38 / 0.04 | 40 / 0.11 |
| 1.5 | 39 / 0.13 | 38 / 0.05 | 40 / 0.11 |
| 2.5 | 39 / 0.17 | 38 / 0.10 | 40 / 0.11 |
| 4 | 37 / 0.22 | 0 | 19 / 0.13 |

Heat spreading in the plate, as a Gaussian on the plate itself:

| Sigma (mm) | SB | SB 2 × | Dots |
|---|---|---|---|
| 0 | 40 / 0.13 | 39 / 0.05 | 40 / 0.12 |
| 1 | 40 / 0.13 | 39 / 0.05 | 40 / 0.11 |
| 2 | 39 / 0.13 | 40 / 0.07 | 40 / 0.11 |
| 4 | 40 / 0.16 | 40 / 0.14 | 40 / 0.11 |
| 6 | 40 / 0.20 | 16 / 0.18 | 39 / 0.12 |

The dot centers did not care: 0.11 to 0.13 px in every row where the grid was found.

The classic detector is left out of both tables. Its `cornerSubPix` step fails on soft corners: 0.07 px of corner error at a 0.7 px blur, 0.56 px at 2.5 px. At 6 mm of spreading it returned 32 boards with a corner more than 3 px off, and 16 at a 4 px lens blur.

SB on the enlarged image had the smallest corner error up to a 2.5 px blur and 4 mm of spreading, then stopped finding boards. Past that, plain SB still found them. If your edges are that soft, fall back to plain SB and read the next section for what it costs.

## 6. Which points to give the solver

Twenty views at 1.5 px of lens blur and 60 levels of contrast, 8 runs:

| Points from | RMS (px) | Focal (%) | Model (px) |
|---|---|---|---|
| Classic | 0.149 | +0.04 | 0.99 |
| SB | 0.106 | +0.64 | 3.04 |
| SB, refined 9 × 9 | 0.147 | +0.07 | 0.91 |
| SB, refined 17 × 17 | 0.069 | +0.10 | 0.86 |
| SB 2 × | 0.047 | −0.02 | 0.66 |
| Dots, 20 mm | 0.070 | +0.07 | 0.73 |

"Refined" is `cornerSubPix` with that window after SB. Focal is the median error of the focal length, Model the median model error. The SB row has a lower RMS than the classic row and three times its model error. Its focal length was long in all 8 runs, by 0.21 to 1.13 %.

The same methods in harder conditions, median model error in px:

| Points from | Blur 3 px | 15 levels | 8 levels |
|---|---|---|---|
| Classic | 18.38 | 8.26 | 36.67 |
| SB | 4.10 | 1.85 | none |
| SB, refined 9 × 9 | 25.02 | 5.92 | none |
| SB, refined 17 × 17 | 1.73 | 3.40 | none |
| SB 2 × | 1.03 | 1.44 | none |
| Dots, 20 mm | 0.95 | 0.79 | 3.30 |

"None" means no board was found. The frames at 15 and 8 levels were stretched before detection, and `cornerSubPix` ran on the frame before the stretch.

`cornerSubPix` needs a window that fits the blur and enough contrast inside it. The 9 × 9 window moved corners by more than 3 px in 149 of 157 views at a 3 px blur. The 17 × 17 window survived the blur and was still noisy at 15 levels.

Dot size matters. With 30 mm dots on the 40 mm pitch, neighboring dots merged in the blob detector: 54 of the 141 views it returned at full contrast had a point more than 3 px off, and the median model error was 13.97 px. With those views removed it was 0.45 px. Keep dots at half the pitch.

One wrong grid is enough. In the 3 px blur row for 20 mm dots, one view of 145 came back with a wrong point; that run had an RMS of 1.42 px and a model error of 34.69 px. The other seven runs were under 2.3 px. Look at the error of each view before you accept a run.

## 7. Polarity

The plate in this test has cool squares or dots on a warm plate. With warm and cool swapped, SB found 40 of 40 boards (39 as built). The classic detector found 21 of 40 and returned 2 wrong ones; as built it found all 40.

`findCirclesGrid` looks for dark blobs by default. Looking for cool dots it found 40 of 40 as built and 0 with the plate swapped; with `blobColor = 255` (`warm_dots=True` above) it was the other way around, 0 and 40.

## 8. A thermal and a visible camera

For fusion you need the rigid transform between the thermal camera and a visible one. Use a plate both cameras see at once, whose warm and cool areas are also light and dark in the visible. Calibrate each camera on its own, then solve for the transform with the intrinsics fixed.

```python
import cv2
import numpy as np

def solve_pair(obj_points, pts_thermal, pts_visible, size_thermal, size_visible):
    """obj_points: list of (N, 3) float32 board points; pts_*: lists of (N, 1, 2) float32 detections of the same views."""
    _, K_t, d_t, _, _ = cv2.calibrateCamera(obj_points, pts_thermal, size_thermal, None, None)
    _, K_v, d_v, _, _ = cv2.calibrateCamera(obj_points, pts_visible, size_visible, None, None)
    rms, _, _, _, _, R, T, _, _ = cv2.stereoCalibrate(
        obj_points, pts_thermal, pts_visible, K_t, d_t, K_v, d_v, size_thermal,
        flags=cv2.CALIB_FIX_INTRINSIC,
        criteria=(cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 100, 1e-6))
    return dict(rms=rms, K_t=K_t, d_t=d_t, K_v=K_v, d_v=d_v, R=R, T=T.ravel())        # x_visible = R @ x_thermal + T

def to_visible(pixels_thermal, depth_mm, c):
    """Where thermal pixels (N, 2) land on the visible image for a scene depth_mm from the thermal camera."""
    n = cv2.undistortPoints(np.asarray(pixels_thermal, np.float64).reshape(-1, 1, 2), c["K_t"], c["d_t"]).reshape(-1, 2)
    X = np.hstack([n, np.ones((len(n), 1))]) * depth_mm
    return cv2.projectPoints(X, cv2.Rodrigues(c["R"])[0], c["T"], c["K_v"], c["d_v"])[0].reshape(-1, 2)
```

We put a 1600 × 1200 visible camera (focal length 1778 px) 60 mm to the right of the thermal one, turned 2° inward, and took 20 pairs at 0.9 to 1.3 m. One run through `pair_demo.py`:

```text
RMS 0.043 px  baseline 60.00 mm (true 60.00)  rotation 2.05 deg (true 2.00)
scene at  1 m: thermal pixels land within 0.20 px of the right place on the visible image
scene at  3 m: thermal pixels land within 0.25 px of the right place on the visible image
scene at 10 m: thermal pixels land within 0.29 px of the right place on the visible image
```

Over six such runs the translation came back within 0.16 to 1.72 mm and the rotation within 0.02 to 0.13°. The number that matters for an overlay is the last one: for a scene 10 m away, the worst of 25 thermal pixels landed 0.19 to 1.12 px from its right place on the visible image.

Both detections must list the corners in the same order. The demo sorts them with the known truth, which you do not have: draw the first corner in one pair of images and check that it is the same corner of the plate.

The thermal frame and the visible frame have to be taken at the same instant. If the cameras are not hardware-triggered, mount the plate and move nothing between the two exposures.

## Checks

Before you accept the calibration:

- **Pattern contrast on every converted frame.** Print `pattern_contrast` for each one. A frame that drifted during a flat-field correction shows up here.

- **RMS.** In our runs it was 0.047 to 0.070 px at full contrast and 0.105 to 0.140 px at 15 levels for the two methods that worked. A run above 0.3 px had low contrast or a wrong grid in it.

- **Each view's error.** One view several times worse than the rest is a wrong grid or a moved plate. Remove it and solve again.

- **Focal length against the lens.** A 13 mm lens on 17 µm pixels is 765 px. Our good runs were within 0.4 %. A result 0.5 to 1 % long with a low RMS is the plain SB bias of section 6.

- **fy/fx.** 1.000 for a square-pixel microbolometer. Our good runs returned it within 0.001.

- **Coverage.** Tilt the plate to 30 or 40° and put it in the corners of the frame. The corners of the image are where the distortion model is decided.

## What we got wrong

The first version of this page, from November 16, gave numbers we could not reproduce when we reran it with saved results. Four of its statements were wrong.

- **It passed `CALIB_CB_NORMALIZE_IMAGE` to `findChessboardCornersSB`.** In this run that flag found 0 of 40 boards whenever the room was cooler than the plate, which is the usual case for a heated target.

- **It said `cornerSubPix` with a 9 × 9 window "is not optional".** It helps at full contrast and a 1.5 px blur. At a 3 px blur or at 15 gray levels it was worse than leaving the corners alone.

- **It said the stretch brought every board back down to 3 gray levels.** With 1.5 levels of noise, no checkerboard was found at 8 levels or below, stretched or not.

- **It said the circle grid sat at 0.22 px of corner error and lost to the checkerboard.** Here the dots were at 0.11 px and were the steadiest method. The earlier figure counted grids with merged dots.

It also quoted an OpenCV version that does not exist. This version names the one that was run and keeps the results it was written from.

## What this test is not

- **Not a real camera.** No fixed-pattern noise, no drift between flat-field corrections, no reflections in the cool areas, no dead pixels. Real frames are worse than these at the same contrast.

- **Not a thermal model.** Heat spreading is a Gaussian blur on the plate, and the contrast is set in gray levels. Nothing here says what plate temperature gives 60 levels on your core.

- **One camera and one plate.** 640 × 512 pixels, 45° field of view, 40 mm squares at 0.9 to 1.5 m. With more pixels per square the plain SB bias may shrink; we did not test it.

- **One OpenCV version.** 5.1.0. Detector behavior changes between releases, the normalize flag included.

- **A whole-frame stretch.** The percentiles are taken over the full frame. A hot lamp or a cold window that fills more than 1 % of the frame will change what the stretch does.

## Common problems

| What you see | Likely cause | What to do |
|---|---|---|
| Board invisible or nearly uniform | Printed target at room temperature | Use a heated plate with emissivity contrast |
| Pattern visible to the eye, nothing found | Top 8 bits kept, or the normalize flag set | Stretch the 16-bit frame; call SB with `flags=0` |
| Found at close range only | Contrast near 15 gray levels | Raise the plate temperature, let it settle, stretch |
| Circle grid never found | Looking for cool dots on a plate with warm dots, or default blob settings | `blobColor = 255`; threshold step 20 with 1 px of smoothing |
| Focal length 0.5 to 1 % long, RMS fine | Plain SB corners at 20 to 34 px per square | Run SB on the image enlarged two times |
| RMS near 1 px in one run | One wrong grid | Check each view's error, remove the view |
| Some frames much worse than the rest | Flat-field correction during capture, or a warm object mirrored in the cool areas | Drop those frames; keep people and lamps out of the reflection |
| Overlay wrong by a board width | Corner order differs between the two cameras | Check the first corner in one pair, flip one list |

## Next steps

- [Camera calibration with OpenCV](/calibacademy/opencv-camera-calibration/): the full pipeline that sections 2 and 6 plug into.

- [Why is my calibration board not detected?](/calibacademy/corner-detection-troubleshooting/): the size, blur and tilt limits of the same detectors on a visible camera, also simulated.

- [How big should your target be?](/calibacademy/calibration-target-size/): size the plate for a 640 × 512 or 320 × 256 core.

- [What reprojection error tells you](/calibacademy/reprojection-error/): why an RMS of 0.106 px with a model error of 3.04 px is possible.

- Our [heated thermal target](/targets/thermal-calibration-target/) is built to your pattern and size; tell us the core, lens and working distance and we lay out the squares or dots for it.
