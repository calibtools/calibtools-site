---
title: "How do you calibrate a ToF depth camera?"
description: "A simulated time-of-flight camera in OpenCV: intrinsics from the amplitude image, a flat-board depth check, an error table, and what the check cannot see."
date: 2026-11-18
updated: 2026-11-30
readingTime: "14 min"
keyRule: "Take the board's position from the amplitude image and the intrinsics, never from the depth channel; then the depth channel can be checked against it. In our simulation a table of that check at 0.25 m steps cut a depth error of up to 29.5 mm to 3.0 mm."
related: ["opencv-camera-calibration", "charuco-vs-checkerboard-vs-aprilgrid", "calibration-target-size", "reprojection-error", "thermal-camera-geometric-calibration", "lidar-camera-calibration", "in-cabin-850-940nm-camera-calibration"]
products: ["depth-camera-target", "nir-calibration-target", "charuco-composite"]
sampleFiles: []
faq:
  - q: "Which image do I calibrate a ToF camera on?"
    a: "The amplitude (or IR) image. It is an ordinary grayscale image formed through the same lens as the depth map, so its intrinsics apply to every depth pixel. Stretch the 16-bit frame to 8 bits and run the usual ChArUco detection. In our simulation 20 views gave the focal length within 0.14 % in each of 8 runs."
  - q: "Why is the depth of a checkerboard not flat?"
    a: "Pixels on the black-white edges mix two returns, and many ToF cameras report dark surfaces further away than bright ones. In our simulation, black squares that read 10 mm further moved the median over the whole board by 3.4 mm and the median over the white areas by 0.9 mm. Use the pattern for the position and the white areas for the depth."
  - q: "How big does the ChArUco board need to be for a ToF camera?"
    a: "Size it by the markers. On our simulated 640 × 480 camera, 4 × 4 markers 22 px wide were all found and markers 16 px wide were not found at all with default settings. 60 mm markers reached 1.25 m; for checks to 2.5 m we used 120 mm markers on a 1120 × 800 mm board."
  - q: "Is the depth my camera reports a radial distance or a Z value?"
    a: "It depends on the SDK and the output mode, and it matters: treating a radial distance as Z turned a flat board at 1 m into a 218 mm bowl in our simulation. Point the camera square at a wall and compare the center pixel with a corner pixel. Equal values mean Z; a corner that reads further means radial."
  - q: "Can a flat-board check find a multipath error?"
    a: "Only if you reproduce the geometry. Multipath comes from light that bounces off another surface before it returns, so a board alone in open space shows none. Our simulation has no multipath in it. A two-return formula gives 9 to 119 mm for 10 % of indirect light at 20 MHz, depending on the extra path."
---

A time-of-flight camera returns two things per pixel: an amplitude value, which is an ordinary image of the scene under its own infrared light, and a distance. The amplitude image calibrates like any camera. The distance has errors of its own, and the usual calibration does nothing about them.

This page is a simulation. We rendered amplitude and depth for a 640 × 480 ToF camera whose lens and depth errors we set ourselves, then tried to get them back with OpenCV and a flat ChArUco board. No real camera was used.

![Depth error of the simulated camera over distance: the error put in, and the error read from a flat board](../../assets/guides/tof-depth-error-by-distance.svg)

The line is the depth error we put into the simulation. Each dot is what the board check read, with the board's position taken from the amplitude image only.

## The short version

- **Calibrate on the amplitude image.** 20 views of a ChArUco board gave a model error of 0.59 px. Model error is the largest distance, over the image, between where the true camera and the solved one put the same ray.

- **Move the board to the edges of the frame.** With the board kept near the middle the model error was 1.69 px, and the RMS was lower (0.061 against 0.076 px).

- **Do not keep the top 8 bits.** That conversion lost far views: 12 of 20 were used, and the worst of 8 runs was 12.67 px off.

- **The board check reads the depth error.** From 0.5 to 2.5 m it stayed within 4.2 mm of the true error of the same pixels, while that error swung from 11.3 to 29.2 mm.

- **A table beats a line.** Uncorrected, the largest error at nine new distances was 29.5 mm. Offset and scale left 8.6 mm, a table at 0.25 m steps 3.0 mm.

- **The depth convention is the largest mistake available.** Radial distance treated as Z bent a flat board at 1 m by 218 mm; ignoring the lens distortion bent it by 33.8 mm.

## What goes wrong, and in which channel

Image geometry: the lens has a focal length and distortion like any other, and the point cloud is only as straight as those numbers.

Depth: a constant offset from the delay in the electronics, a scale term, a periodic "wiggling" error with distance that comes from the modulation waveform, a shift with the brightness of the surface, and multipath from light that arrives twice.

The first three are the camera's and can be tabulated. The last two are the scene's.

Both channels share the lens, so the amplitude image tells you where the board is in space. The whole check rests on that: the board's position comes from the pattern and the intrinsics, not from the depth values, and the depth values can then be judged against it.

## The test

A 640 × 480 sensor behind a 460 px lens (about 70° horizontal field of view) with barrel distortion (k1 −0.26, k2 0.085, k3 −0.012). A white surface at 1 m gives about 8000 counts of amplitude, falling with the square of the distance and towards the image edge.

The depth channel reports radial distance with a +15 mm offset, a 0.3 % scale error and an 8 mm wiggling error with a 1.875 m period. Its noise is 3 mm on a white surface at 1 m and grows as the amplitude falls. Where two surfaces share a pixel, the pixel reports a value in between.

The board is a 7 × 5 ChArUco board with 80 mm squares and 60 mm markers from the 4 × 4 dictionary, 560 × 400 mm plus a 30 mm white border. For the depth checks we doubled it: 160 mm squares, 120 mm markers, 1120 × 800 mm. A gray wall stands 0.8 m behind the board.

Every calibration row is 8 runs of 20 views at 0.5 to 1.3 m, tilted up to 35°, with OpenCV 5.1.0 and its default lens model. The scripts and the saved results are in our repository under `docs/content/experiments/tof-depth/`.

## 1. Get the right data out of the camera

This section is general practice. None of it was simulated.

Switch off what the SDK does to the depth before it reaches you: spatial and temporal filters, flying-pixel removal, the vendor's own offset table if it can be disabled, and any amplitude threshold that blanks dark pixels. You want raw distance and raw amplitude from the same exposure.

Find out whether the distance is radial (along the ray) or Z (along the optical axis). SDKs differ, and section 5 shows what the wrong choice costs. A quick test is a wall square to the camera: if a corner pixel reads further than the center pixel, the value is radial.

Let the camera reach its working temperature and keep the integration time fixed for the whole session. The offset of a ToF core can move with both.

Save the amplitude as 16-bit, not as the 8-bit preview.

## 2. Intrinsics from the amplitude image

The amplitude frame has a wide dynamic range: a board at 0.5 m is 16 times brighter than the same board at 2 m. It has to become 8 bits for the ChArUco detector. Seven ways of doing the calibration, 8 runs each:

| Case | RMS (px) | Focal, worst (%) | Model (px) |
|---|---|---|---|
| Top 8 bits | 0.073 | 0.42 | 1.74 |
| Min to max | 0.073 | 0.22 | 0.57 |
| Percentile stretch | 0.076 | 0.14 | 0.59 |
| Stretch, no corner refinement | 0.088 | 0.28 | 0.51 |
| Stretch, board near the middle | 0.061 | 0.12 | 1.69 |
| Stretch, a quarter of the light | 0.084 | 0.20 | 0.39 |
| Stretch, 2 px of lens blur | 0.149 | 0.58 | 3.70 |

RMS and Model are medians of the 8 runs; Focal is the largest focal length error in any run. "Stretch" maps the 1st to 99th percentile of the frame to 0 to 255.

Three things to take from it.

The top 8 bits are the conversion to avoid. Far views came out too dark to detect, so a run used 12 of its 20 views in the median, and the worst run had a model error of 12.67 px. Min to max and the percentile stretch were level (0.57 and 0.59 px).

Where the board is matters more than how the frame is converted. In the "near the middle" row the board's center stayed within a quarter of the image size of the image center. The model error was 1.69 px against 0.59 px, with the lowest RMS in the table.

Blur is what stops detection. With 2 px of lens blur a run kept 7 of its 20 views in the median, and only 3 of 8 runs had the 8 views we required. Most ToF lenses are fixed-focus; if the board is outside the focus range, move it.

How far the 60 mm markers reach, 40 views per distance, the board tilted up to 20°:

| Distance (m) | Marker (px) | Default | Relaxed |
|---|---|---|---|
| 0.5 | 55 | 40 / 17.0 | 40 / 17.0 |
| 0.75 | 37 | 40 / 17.0 | 40 / 17.0 |
| 1 | 27 | 40 / 16.9 | 40 / 17.0 |
| 1.25 | 22 | 40 / 15.8 | 40 / 17.0 |
| 1.5 | 18 | 32 / 11.2 | 40 / 14.3 |
| 1.75 | 16 | 0 / 5.8 | 5 / 8.2 |
| 2 | 14 | 0 / 1.4 | 0 / 2.3 |
| 2.5 | 11 | 0 / 0.0 | 0 / 0.0 |

Cells are views with 8 or more corners, of 40, and the mean number of markers read, of 17. A 4 × 4 marker with its border is 6 bits wide, so 18 px per marker is 3 px per bit.

"Relaxed" is `adaptiveThreshWinSizeMax = 53`, `perspectiveRemovePixelPerCell = 8` and `minMarkerPerimeterRate = 0.01`. It brought back every view at 1.5 m and 5 of 40 at 1.75 m. At 2 m nothing helped.

Size the board by its markers: 22 px per marker worked with default settings, 18 px lost views, 16 px lost all of them. The [ChArUco generator](/tools/generator/charuco/) prints the marker size for any square and ratio you set.

## 3. Check the depth against the board

Hold the board flat to the camera, detect the pattern in the amplitude frame, and solve its position with `solvePnP` and the intrinsics from section 2. Every pixel on the board now has an expected radial distance: the point where its ray meets the board plane.

The difference between the camera's depth and that expectation is the depth error of the pixel. These are the functions for sections 2 to 5:

```python
import cv2
import numpy as np

def to8(amp16, lo=1, hi=99):
    """Map the lo..hi percentile range of a 16-bit amplitude frame to 0..255."""
    a, b = np.percentile(amp16, [lo, hi])
    return np.clip((amp16.astype(np.float32) - a) * 255 / max(b - a, 1), 0, 255).astype(np.uint8)

def calibrate_amplitude(frames16, board, detector, min_corners=8):
    """Intrinsics from a list of 16-bit amplitude frames of a ChArUco board. Returns RMS, K, dist and the views used."""
    obj_all = board.getChessboardCorners()
    obj_points, img_points = [], []
    for amp16 in frames16:
        corners, ids, _, _ = detector.detectBoard(to8(amp16))
        if ids is None or len(ids) < min_corners:
            continue
        obj_points.append(obj_all[ids.ravel()]); img_points.append(corners)
    rms, K, dist, _, _ = cv2.calibrateCamera(obj_points, img_points, frames16[0].shape[::-1], None, None)
    return rms, K, dist, len(obj_points)

def pixel_rays(K, dist, shape):
    """Unit ray of every pixel through the calibrated model, shape (h * w, 3)."""
    h, w = shape
    uv = np.indices((h, w))[::-1].reshape(2, -1).T.astype(np.float64).reshape(-1, 1, 2)
    n = cv2.undistortPoints(uv, K, dist).reshape(-1, 2)
    rays = np.hstack([n, np.ones((len(n), 1))])
    return rays / np.linalg.norm(rays, axis=1, keepdims=True)

def depth_check(amp16, depth_mm, detector, board, border_mm, K, dist, min_corners=8):
    """Median depth error (mm) on the white areas of a flat board. depth_mm is the radial distance per pixel.
    Returns None when the board is not found."""
    corners, ids, _, _ = detector.detectBoard(to8(amp16))
    if ids is None or len(ids) < min_corners:
        return None
    obj = board.getChessboardCorners()[ids.ravel()]
    ok, rvec, tvec = cv2.solvePnP(obj, corners, K, dist)
    n = cv2.Rodrigues(rvec)[0][:, 2]                               # board normal in camera coordinates
    h, w = depth_mm.shape
    rays = pixel_rays(K, dist, (h, w))
    expected = ((n @ tvec.ravel()) / (rays @ n)).reshape(h, w)     # radial distance to the board plane

    # board outline with its white border, projected with the pose and shrunk by 6 px
    cols, rows = board.getChessboardSize(); s = board.getSquareLength(); B = border_mm
    outline = np.array([[-B, -B, 0], [cols * s + B, -B, 0], [cols * s + B, rows * s + B, 0], [-B, rows * s + B, 0]])
    proj, _ = cv2.projectPoints(outline, rvec, tvec, K, dist)
    mask = np.zeros((h, w), np.uint8)
    cv2.fillConvexPoly(mask, cv2.convexHull(proj.astype(np.float32)).astype(np.int32), 1)
    mask = cv2.erode(mask, np.ones((13, 13), np.uint8)).astype(bool)
    white = mask & (amp16 > np.percentile(amp16[mask], 60))

    err = depth_mm - expected
    med = float(np.median(err[white]))
    return dict(distance_mm=float(np.median(expected[white])), error_mm=med,
                noise_mm=float(1.4826 * np.median(np.abs(err[white] - med))), pixels=int(white.sum()),
                rvec=rvec, tvec=tvec, white=white, whole=mask, expected=expected)

def apply_table(depth_mm, table):
    """Subtract the error measured at each distance. table: rows of (reported distance mm, depth error mm), ascending.
    Outside the table np.interp holds the end values: do not use the result there."""
    table = np.asarray(table, np.float64)
    return depth_mm - np.interp(depth_mm, table[:, 0], table[:, 1])

def to_points(depth_mm, K, dist, depth_is_z=False):
    """Point cloud (h, w, 3) in mm. depth_is_z=True when the SDK reports Z along the optical axis, not the radial distance."""
    rays = pixel_rays(K, dist, depth_mm.shape)
    if depth_is_z:
        rays = rays / rays[:, 2:3]
    return (rays * depth_mm.reshape(-1, 1)).reshape(*depth_mm.shape, 3)
```

`demo.py` runs them on simulated frames: a calibration, eight checks with the large board, then a table tried on a new capture.

```text
19 views  RMS 0.066 px  fx 460.2  fy 460.2  cx 319.9  cy 240.0  (true 460.0 460.0 320.0 240.0)
board at 817 mm: depth error +15.4 mm, noise 4.1 mm (1 sigma), 104928 px   [put into the simulation: +15.9 mm]
board at 1069 mm: depth error +11.2 mm, noise 4.4 mm (1 sigma), 69534 px   [put into the simulation: +11.3 mm]
board at 1317 mm: depth error +11.3 mm, noise 5.0 mm (1 sigma), 48356 px   [put into the simulation: +11.3 mm]
board at 1558 mm: depth error +15.8 mm, noise 5.8 mm (1 sigma), 34956 px   [put into the simulation: +16.1 mm]
board at 1800 mm: depth error +22.6 mm, noise 6.5 mm (1 sigma), 26232 px   [put into the simulation: +23.1 mm]
board at 2044 mm: depth error +27.9 mm, noise 7.2 mm (1 sigma), 20224 px   [put into the simulation: +28.5 mm]
board at 2285 mm: depth error +28.7 mm, noise 8.2 mm (1 sigma), 16028 px   [put into the simulation: +29.2 mm]
board at 2535 mm: depth error +24.6 mm, noise 8.9 mm (1 sigma), 13004 px   [put into the simulation: +25.2 mm]
a new capture at 1625 mm, tilted: +19.6 mm before the table, +0.3 mm after
```

The same check with each of the 8 calibrations, the large board square to the camera:

| Distance (m) | Read (mm) | Put in (mm) | Noise (mm) |
|---|---|---|---|
| 0.5 | +22.0 | +21.7 | 2.8 |
| 0.75 | +15.8 | +15.8 | 4.1 |
| 1 | +11.6 | +11.3 | 4.3 |
| 1.25 | +11.7 | +11.3 | 5.0 |
| 1.5 | +16.6 | +16.0 | 5.8 |
| 1.75 | +23.6 | +23.1 | 6.5 |
| 2 | +28.7 | +28.4 | 7.2 |
| 2.25 | +29.6 | +29.2 | 8.1 |
| 2.5 | +26.3 | +25.3 | 9.1 |
| 2.75 | +18.9 | +19.6 | 10.3 |
| 3 | +16.2 | +16.3 | 12.1 |

Read is the median depth error from the check, Put in is the error the simulation added at that distance, Noise is the 1 σ spread over the white pixels. All three are medians of the captures in which the board was found.

The check follows the wiggling curve. The error is not a constant: it swings from 11.3 to 29.2 mm between 0.5 and 2.5 m.

What separates Read from the truth is the board's solved position. It was off by 0.6 mm at 0.5 m and 2.9 mm at 2.5 m in the median. With the true camera in place of the solved one, the check was within 0.6 mm at every distance up to 2.5 m.

That is the focal length at work. Our calibrations had focal length errors up to 0.14 %, and a board the solver puts 0.1 % too close makes the depth look 0.1 % too long: 2 mm at 2 m.

The 3 m row is the one to distrust. The 120 mm markers were 18 px wide there, the board was found in 6 of 8 captures, and the worst capture was 8.2 mm from the truth.

Use the white areas only. We gave the black squares an extra 10 mm and ran the check at 1 m on the whole board and on its white areas. The median over the whole board moved by 3.4 mm, the median over the white areas by 0.9 mm.

Dark pixels are also noisier: 13.2 mm on the darkest quarter of the board against 3.6 mm on the white areas.

## 4. Offset, scale and a distance table

For each calibration we took ten checks from 0.5 to 2.75 m and turned them into a correction two ways: a line (offset and scale), and a table with linear interpolation (`apply_table` above).

Then we tried both on nine new captures at distances between the table points, with the board tilted up to 10°, and compared the corrected depth with the true distance:

| Correction | Largest (mm) | RMS (mm) |
|---|---|---|
| None | 29.5 | 21.2 |
| Offset and scale (a line) | 8.6 | 5.0 |
| Table at 0.25 m steps | 3.0 | 1.9 |

Largest is the biggest remaining error among the nine distances, RMS their root mean square; both are medians of the 8 calibrations. The worst calibration left 3.4 mm with the table.

A line cannot fit the wiggling, and the wiggling also spoils the line. The fitted scale was 1.0050 in the median against the true 1.003, because a line through one and a bit periods of a sine comes out tilted.

The focal length adds to that: across the 8 calibrations the scale ran from 1.0036 to 1.0061, lowest where the focal length came out longest.

Apply the table to each pixel by its own reported distance, not to the frame by its mean distance. Outside the table's range, do not use the corrected depth.

Step the table at a quarter of the wiggling period or finer. Ours was 1.875 m and the 0.25 m steps are well inside that. A first coarse sweep shows you the period of your camera.

## 5. From depth to a point cloud

The point cloud is the depth value placed along the pixel's ray, and the ray comes from the calibrated model (`to_points` above).

For a flat board at 1 m, we measured the bow of the resulting points as the spread of the medians of 40 × 40 px bins after a plane fit over the white areas:

| Conversion | Bow (mm) |
|---|---|
| Calibrated focal length and distortion | 4.3 |
| Calibrated focal length, distortion ignored | 33.8 |
| Datasheet focal length (480 px), distortion ignored | 44.9 |
| Calibrated model, radial distance treated as Z | 217.9 |

The 4.3 mm that remains with the calibrated model is noise and mixed pixels: the true camera model gave 4.0 mm.

Many SDKs do this conversion for you with their own factory intrinsics. The board check in section 3 tells you whether those are good enough.

## 6. Multipath and reflectance

Our simulation has no multipath. What follows is a formula, not a test.

A continuous-wave ToF camera measures the phase of the returned modulation. If a second copy of the light arrives after bouncing off a floor, a wall or the inside of a box, the two returns add as phasors and the phase moves.

```python
import numpy as np

def multipath_error_mm(d_m, indirect_fraction, extra_path_m, f_mod_hz):
    """Two returns added as phasors: the direct one from d_m, and a weaker one that travelled extra_path_m further in total."""
    unamb = 299792458.0 / (2 * f_mod_hz)            # unambiguous range in m
    k = 2 * np.pi / unamb
    phasor = np.exp(1j * k * d_m) + indirect_fraction * np.exp(1j * k * (d_m + extra_path_m / 2))
    return ((np.angle(phasor) / k) % unamb - d_m) * 1000

if __name__ == "__main__":
    paths = (0.2, 0.5, 1.0, 2.0, 4.0)
    for f in (20e6, 100e6):
        print(f"{f / 1e6:.0f} MHz, direct return at 1 m; extra path " + "  ".join(f"{p:>4} m" for p in paths))
        for frac in (0.02, 0.05, 0.10, 0.20):
            print(f"  {frac * 100:>3.0f} % indirect light       " + "  ".join(f"{multipath_error_mm(1.0, frac, p, f):>+6.0f}" for p in paths) + "  mm")
```

```text
20 MHz, direct return at 1 m; extra path  0.2 m   0.5 m   1.0 m   2.0 m   4.0 m
    2 % indirect light           +2      +5     +10     +18     +24  mm
    5 % indirect light           +5     +12     +23     +43     +60  mm
   10 % indirect light           +9     +23     +44     +83    +119  mm
   20 % indirect light          +17     +41     +82    +156    +239  mm
100 MHz, direct return at 1 m; extra path  0.2 m   0.5 m   1.0 m   2.0 m   4.0 m
    2 % indirect light           +2      +4      +4      -4      +4  mm
    5 % indirect light           +5     +10     +11     -11     +11  mm
   10 % indirect light           +9     +20     +22     -22     +22  mm
   20 % indirect light          +16     +37     +45     -45     +45  mm
```

At 100 MHz the error is smaller and changes sign with the extra path, because it scales with the modulation wavelength.

Do the board check in open space, with nothing bright within a meter beside or behind the board. Then put the board where the camera will work, a bin, a corner, next to a conveyor, and run the same check. The difference is the multipath of that scene, and no table from the lab removes it.

The board that checks depth should be white, matte and uniform where you measure; the pattern is for the position. A board with an [NIR-uniform finish](/targets/nir-calibration-target/) keeps the pattern readable at 850 and 940 nm.

## Checks

Before you trust a depth table:

- **Coverage of the intrinsics.** Corners in every part of the frame, the image corners included. A low RMS does not show it; the "near the middle" row had the lowest.

- **Markers at the far end.** 22 px or more with default detector settings. Print the marker width in pixels from the farthest capture.

- **White areas only.** If the depth error of a board changes when you mask the black squares, the camera shifts with reflectance.

- **Flatness.** A board square to the camera, turned into points, should bow by no more than the noise. A bowl that grows towards the image corners is the distortion model; one of 100 mm or more is the depth convention.

- **A capture the table has not seen.** Check at a distance between two table points. In our runs the table left 3.0 mm there.

## What we got wrong

The first version of this page, from November 18, was written from single runs that we did not keep. Rerun with saved results, five of its statements do not hold.

- **"Any sensible conversion gives the focal length within 0.1 %."** Keeping the top 8 bits was in that list. Here it lost 8 of 20 views in the median and its worst run was 12.67 px off.

- **It said nothing about where the board goes.** That was the largest effect in the intrinsics table: 1.69 px with the board near the middle, 0.59 px with it moved to the edges.

- **"The scale carries the focal length error."** Most of the scale error of the fitted line comes from fitting a line through the wiggling. The focal length adds a smaller part.

- **"The median over the whole board moved by 6 mm."** With black squares 10 mm further it moved by 3.4 mm here. The advice to use the white areas stands.

- **A second `cornerSubPix` pass "made things worse".** We did not run that again and have removed it.

It also named an OpenCV version that does not exist.

## What this test is not

- **Not a real camera.** No temperature drift, no fixed-pattern noise, no change with integration time, no multipath, no flying-pixel filter. Section 1 and the multipath formula are not tests.

- **A depth error we chose.** Offset, scale and one sine. A real wiggling curve has more than one harmonic, and the error can differ from pixel to pixel.

- **One camera.** 640 × 480, 70° field of view, one modulation behavior. The marker sizes in section 2 scale with resolution and lens.

- **Reflectance as a single number.** The 10 mm on black squares is an assumption to test the mask, not a property of any camera.

- **Open space.** One board and a wall 0.8 m behind it.

## Common problems

| What you see | Likely cause | What to do |
|---|---|---|
| Board not found beyond a certain distance | Markers under about 20 px | Larger markers, or a second board for the far range |
| Board found near, not far, even with large markers | Lens blur at that distance | Move the board into the focus range |
| Depth error of the board changes with the mask | Black squares in the mask | White areas only |
| Flat board is a bowl in the point cloud | Distortion ignored or datasheet focal length | Calibrated intrinsics in the conversion |
| Bowl of 100 mm or more | Radial distance converted as Z, or the reverse | Check the convention with a wall square to the camera |
| Error swings up and down with distance | Wiggling | Table at a quarter of the period or finer |
| Table does not reproduce the next day | Temperature or exposure changed | Warm-up, fixed integration time |
| Depth right in the lab, wrong in the cell | Multipath from the cell's surfaces | Repeat the board check in place |

## Next steps

- [How do you calibrate a camera with OpenCV?](/calibacademy/opencv-camera-calibration/): the full intrinsics pipeline that section 2 condenses.

- [ChArUco, checkerboard or AprilGrid: which one?](/calibacademy/charuco-vs-checkerboard-vs-aprilgrid/): why a ChArUco board survives a partial view at 0.5 m and a checkerboard does not.

- [How big should your calibration target be?](/calibacademy/calibration-target-size/): square and marker size for a given sensor, lens and distance.

- [How do you calibrate a thermal camera?](/calibacademy/thermal-camera-geometric-calibration/): its last section pairs two cameras with `stereoCalibrate`; the same step aligns a ToF camera with a color camera.

- Our [depth camera targets](/targets/depth-camera-target/) pair a ChArUco board with an NIR-uniform finish; tell us the sensor, lens and working range and we size the markers for the far end.
