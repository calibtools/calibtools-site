---
title: "How do you calibrate a line-scan camera?"
description: "A simulated 4096-pixel line-scan camera: scale, keystone and distortion along the line from a strip, then mm per line and skew from a scanned board."
date: 2026-11-20
updated: 2026-12-01
readingTime: "13 min"
keyRule: "Treat the two image axes separately. Along the line, the lens sets the scale and bends it; along the motion, the encoder sets the scale. In our simulation one scale left 3.75 mm of error across a 400 mm line, a keystone term 0.99 mm, and keystone with distortion 0.009 mm."
related: ["opencv-camera-calibration", "calibration-target-size", "composite-ceramic-or-glass", "corner-detection-troubleshooting", "printed-target-costs-half-a-pixel", "usaf-1951-lp-mm-table"]
products: ["line-scan-target", "checkerboard-composite", "grid-distortion-target"]
sampleFiles: []
faq:
  - q: "Can I calibrate a line-scan camera with cv2.calibrateCamera?"
    a: "No. The pinhole model assumes one projection center for the whole image, and a scanned image has one per line. Fit a separate model: a 1D projection with distortion along the line and a linear scale along the motion. The guide gives a nine-parameter version that fits with scipy."
  - q: "Do the squares in the scan have to come out square?"
    a: "Not for the calibration. The fit recovers the millimeters per line from the board. In our simulation it found 0.2, 0.1 and 0.05 mm per line to five digits in every one of 8 scans, with squares up to twice as wide as tall or twice as tall as wide."
  - q: "What target do I need for a line-scan camera?"
    a: "Two targets do two jobs. A strip with lines or dots at known pitch, laid along the scan line, gives scale, keystone and distortion along the line without moving anything. A flat checkerboard carried through the field by the transport adds the encoder scale and the skew between line and motion."
  - q: "Why does a part measure wider than it is, but not longer?"
    a: "Height. The scale along the line depends on the distance from the lens. In our 490 mm setup a board 20 mm above the calibration plane measured 312.7 mm wide for a true 300 mm, and 220.0 mm long for a true 220 mm. Calibrate at the height you measure, or scale the line axis by (H − h) / H."
  - q: "How do I tell encoder problems from lens problems?"
    a: "By direction. Lens errors vary along the line and repeat line after line; transport errors vary along the motion. Plot the residuals of the fit against u and against v: a curve against u is a missing lens term, a slope against v is the encoder scale, a wave against v is speed ripple."
---

A line-scan camera has one row of pixels. The image you work with is that row stacked thousands of times while the part moves past, so its two axes have nothing in common: one is made by a lens, the other by a conveyor and an encoder.

This page is a simulation. We rendered a 4096-pixel line-scan camera whose lens, tilt and skew we set ourselves, then got them back from a strip and from a scanned checkerboard. No real camera or conveyor was used.

![Position error along the line for three models of a strip: one scale, with keystone, and with keystone and distortion](../../assets/guides/line-scan-strip-residuals.svg)

Each curve is what one model leaves on the same strip capture. The sensor in the simulation is tilted 3°, which is the keystone, and the lens has barrel distortion.

## The short version

- **The pinhole model does not fit.** `cv2.calibrateCamera` assumes one projection center for the image; a scan has one per line. Use a model with separate terms for the line and for the motion.

- **Along the line you need three things.** One scale left 3.75 mm at worst across the 400 mm line. Adding keystone left 0.99 mm. Adding two distortion terms left 0.009 mm.

- **A strip gives them without moving anything.** 101 lines at a 4 mm pitch gave the scale at the center to 0.09825 mm per pixel for a true 0.09824.

- **A scanned checkerboard gives the rest.** In 8 of 8 scans the fit returned 0.10000 mm per line and a skew of 1.50°, the values we had set, with 0.0024 mm RMS.

- **Do not trust the nominal encoder value.** Fixing the millimeters per line 1 % too high left 1.16 mm on a 220 mm board, and the error grows with the length of the part.

- **Height changes one axis only.** A board 20 mm above the belt measured 312.7 mm wide for a true 300, and 220.0 mm long for a true 220.

## What has to be calibrated

| Axis | Set by | Parameters |
|---|---|---|
| Along the line (u) | Lens and mounting | mm per pixel, keystone, distortion |
| Along the motion (v) | Transport and encoder | mm per line, skew of the line |
| Height | Working distance | Scale along the line only |

Keystone is what you get when the sensor line is not parallel to the object plane: one end of the line is further from the lens than the other, and the scale drifts along the line. On a line-scan camera it is a 1D projective term.

Skew is the angle between the scan line and the direction square to the motion. A skewed line turns a rectangle into a parallelogram.

## The test

A 4096-pixel line behind a 35 mm lens with 7 µm pixels, 490 mm above a conveyor: 0.0982 mm per pixel at the center, 408 mm across. The lens has barrel distortion, the sensor is tilted 3° about the motion axis, and the line is skewed 1.5° from square to the motion.

The encoder triggers one line per 0.1 mm of travel. The scanned target is a checkerboard of 17 × 13 squares of 20 mm, 16 × 12 inner corners, placed at 4° to the belt. The static target is a strip with dark lines 1 mm wide every 4 mm.

Rendering is pixel by pixel through the true model, with a 0.8 px lens blur, illumination falling 15 % toward the ends of the line, and noise of 2 gray levels. Each row below is 8 scans or strip captures with different noise and board positions; numbers are medians.

Detection is `findChessboardCornersSB` in OpenCV 5.1.0, the fits are scipy. The scripts and the saved results are in our repository under `docs/content/experiments/line-scan/`.

## 1. Set up the capture

This section is general practice. None of it was simulated.

Focus and align first; calibration models what is left, it does not fix a soft end of the line. Lay the strip across the field and watch the live line: the edges should be equally sharp at both ends. A soft end means a tilted sensor or a misplaced object plane.

Get the exposure right on the brightest part of the target and keep it. The fit does not care about brightness, but the edge detector cares about saturation.

For the moving captures, trigger the lines from the encoder, not from a timer; section 5 shows what a timer costs. Record the encoder resolution you set, in millimeters per line, as the value the fit will check.

## 2. Along the line, with a static strip

A strip with features at known pitch, laid along the scan line, gives the along-line model with nothing moving. Average a few hundred lines of a static capture, find the edges of the dark lines, pair them into line centers, and fit.

The model for a pixel u is a 1D distortion polynomial followed by a 1D projective term. These are the functions for this page; the block at the end runs them on a strip capture and a scan.

```python
import cv2
import numpy as np
from scipy.optimize import least_squares

def strip_centers(profile):
    """Centers (px) of the dark lines in the averaged profile of a static strip. Edges are mid-level crossings
    with hysteresis: a crossing counts once the profile has gone 20 % of the contrast past the mid level."""
    lo, hi = np.percentile(profile, [5, 95])
    s = profile - 0.5 * (lo + hi); band = 0.2 * (hi - lo)
    edges, bright = [], s[0] > 0
    for j in range(1, s.size):
        if bright and s[j] < -band or not bright and s[j] > band:
            k = j - 1
            while k > 0 and np.sign(s[k]) == np.sign(s[j]):
                k -= 1                                    # back up to the crossing itself
            edges.append(k + s[k] / (s[k] - s[k + 1]))
            bright = not bright
    edges = np.array(edges[1:] if s[0] < 0 else edges)    # a profile that starts inside a dark line: drop its exit
    edges = edges[: edges.size // 2 * 2]
    return 0.5 * (edges[0::2] + edges[1::2])

def along_line(p, u, n, f0):
    """Pixel u -> mm along the line: 1D distortion (k1, k2), then a 1D projective term c (keystone)."""
    a, c, k1, k2 = p[:4]
    w = (u - n / 2) / f0
    w = w * (1 + k1 * w**2 + k2 * w**4)
    return a * w / (1 + c * w)

def fit_strip(centers, pitch_mm, n, f0, terms="full"):
    """terms: 'linear' (one scale), 'projective' (scale and keystone) or 'full' (with k1, k2)."""
    x_mm = np.arange(centers.size) * pitch_mm
    free = {"linear": [0], "projective": [0, 1], "full": [0, 1, 2, 3]}[terms]
    def model(q):
        p = np.zeros(4); p[free] = q[:-1]
        return along_line(p, centers, n, f0) + q[-1]
    start = [(x_mm[-1] - x_mm[0]) / (centers[-1] - centers[0]) * f0] + [0.0] * (len(free) - 1) + [0.0]
    fit = least_squares(lambda q: model(q) - x_mm, start, x_scale="jac")
    p = np.zeros(4); p[free] = fit.x[:-1]
    return dict(p=p, offset=fit.x[-1], residual_mm=model(fit.x) - x_mm, mm_per_px=p[0] / f0)

def to_board(p, u, v, n, f0):
    """Pixel (u, v) -> board mm. p = a, c, k1, k2, beta, gamma, mm per line, x0, y0;
    beta and gamma are the directions of the line and of the motion on the board."""
    s = along_line(p, u, n, f0)
    beta, gamma, p_mm, x0, y0 = p[4:]
    return (s * np.cos(beta) + p_mm * v * np.cos(gamma) + x0,
            s * np.sin(beta) + p_mm * v * np.sin(gamma) + y0)

def fit_scan(u, v, bx, by, n, f0, fixed_mm_per_line=None):
    """The nine-parameter model from corners (u, v) and their board coordinates (bx, by) in mm."""
    M = np.linalg.lstsq(np.stack([u, v, np.ones_like(u)], 1), np.stack([bx, by], 1), rcond=None)[0]
    p0 = np.array([np.hypot(*M[0]) * f0, 0, 0, 0, np.arctan2(M[0, 1], M[0, 0]),
                   np.arctan2(M[1, 1], M[1, 0]), np.hypot(*M[1]), M[2, 0], M[2, 1]])
    def full(q):
        return q if fixed_mm_per_line is None else np.r_[q[:6], fixed_mm_per_line, q[6:]]
    def resid(q):
        X, Y = to_board(full(q), u, v, n, f0)
        return np.concatenate([X - bx, Y - by])
    q0 = p0 if fixed_mm_per_line is None else np.delete(p0, 6)
    p = full(least_squares(resid, q0, x_scale="jac").x)
    r = np.hypot(*resid(p if fixed_mm_per_line is None else np.delete(p, 6)).reshape(2, -1))
    return dict(p=p, mm_per_px=p[0] / f0, mm_per_line=p[6], residual_mm=r,
                skew_deg=float(np.degrees(p[4] - p[5]) % 180 - 90))      # 0 when the line is square to the motion

def to_pixel(p, X, Y, n, f0):
    """Board mm -> pixel (u, v): to_board inverted."""
    a, c, k1, k2, beta, gamma, p_mm, x0, y0 = p
    A = np.array([[np.cos(beta), np.cos(gamma)], [np.sin(beta), np.sin(gamma)]])
    s, travel = np.linalg.solve(A, np.stack([np.ravel(X) - x0, np.ravel(Y) - y0]))
    w_hat = s / (a - c * s)                               # undo the 1D projective term
    w = w_hat.copy()
    for _ in range(10):                                   # undo the 1D distortion
        w = w_hat / (1 + k1 * w**2 + k2 * w**4)
    return (w * f0 + n / 2).reshape(np.shape(X)), (travel / p_mm).reshape(np.shape(X))

def rectify(scan, p, f0, grid_mm):
    """The scan resampled to square pixels of grid_mm, with the motion axis vertical."""
    rows, n = scan.shape
    gamma = p[5]
    e_m = np.array([np.cos(gamma), np.sin(gamma)]); e_a = np.array([e_m[1], -e_m[0]])
    cu, cv_ = np.meshgrid([0.0, n - 1.0], [0.0, rows - 1.0])
    XY = np.column_stack(to_board(p, cu.ravel(), cv_.ravel(), n, f0))
    pa, pm = XY @ e_a, XY @ e_m
    W, H = int((pa.max() - pa.min()) / grid_mm), int((pm.max() - pm.min()) / grid_mm)
    j, i = np.meshgrid(np.arange(W), np.arange(H))
    Xo, Yo = pa.min() + j * grid_mm, pm.min() + i * grid_mm
    mu, mv = to_pixel(p, Xo * e_a[0] + Yo * e_m[0], Xo * e_a[1] + Yo * e_m[1], n, f0)
    return cv2.remap(scan, mu.astype(np.float32), mv.astype(np.float32), cv2.INTER_LINEAR, borderValue=0)

if __name__ == "__main__":
    F0 = 35.0 / 0.007                 # nominal focal length in pixels: lens focal length / pixel pitch
    PITCH_MM = 4.0                    # pitch of the strip's dark lines
    CORNERS, SQUARE_MM = (16, 12), 20.0

    strip = cv2.imread("strip_static.png", cv2.IMREAD_UNCHANGED).astype(np.float64)
    profile, n = strip.mean(axis=0), strip.shape[1]          # average the lines of a static capture
    centers = strip_centers(profile)
    fit = fit_strip(centers, PITCH_MM, n, F0)
    spacing = np.diff(centers)
    print(f"strip: {centers.size} lines, {fit['mm_per_px']:.5f} mm/px at center, keystone c {fit['p'][1]:+.4f},"
          f" residual RMS {np.sqrt((fit['residual_mm']**2).mean()):.4f} mm")
    print(f"       pixels per pitch: {spacing[:5].mean():.1f} at one end, {spacing[-5:].mean():.1f} at the other")

    scan = cv2.imread("scan.png", cv2.IMREAD_GRAYSCALE)
    ok, pts = cv2.findChessboardCornersSB(scan, CORNERS, flags=0)
    assert ok, "board not found"
    u, v = pts.reshape(-1, 2).T.astype(np.float64)
    gx, gy = np.meshgrid(np.arange(1, CORNERS[0] + 1), np.arange(1, CORNERS[1] + 1))
    m = fit_scan(u, v, gx.ravel() * SQUARE_MM, gy.ravel() * SQUARE_MM, scan.shape[1], F0)
    print(f"scan:  {u.size} corners, RMS {np.sqrt((m['residual_mm']**2).mean()):.4f} mm, largest {m['residual_mm'].max():.4f} mm")
    print(f"       {m['mm_per_px']:.5f} mm/px at center, {m['mm_per_line']:.5f} mm per line, line skewed {m['skew_deg']:+.2f} deg")
    np.save("linescan_model.npy", m["p"])

    metric = rectify(scan, m["p"], F0, grid_mm=0.1)
    cv2.imwrite("scan_metric.png", metric)
    ok, q = cv2.findChessboardCornersSB(metric, CORNERS, flags=0)
    g = q.reshape(CORNERS[1], CORNERS[0], 2)
    dx = np.linalg.norm(np.diff(g, axis=1), axis=2) * 0.1
    dy = np.linalg.norm(np.diff(g, axis=0), axis=2) * 0.1
    ex, ey = g[0, -1] - g[0, 0], g[-1, 0] - g[0, 0]
    angle = np.degrees(np.arccos(ex @ ey / np.linalg.norm(ex) / np.linalg.norm(ey)))
    print(f"metric image {metric.shape[1]} x {metric.shape[0]} px: squares {dx.mean():.3f} mm across (spread {dx.std():.3f}),"
          f" {dy.mean():.3f} mm along the motion (spread {dy.std():.3f}), board axes at {angle:.2f} deg")
```

`demo.py` writes one simulated strip capture and one simulated scan and runs the file on them:

```text
strip: 101 lines, 0.09825 mm/px at center, keystone c -0.0519, residual RMS 0.0032 mm
       pixels per pitch: 40.9 at one end, 37.8 at the other
scan:  192 corners, RMS 0.0025 mm, largest 0.0062 mm
       0.09825 mm/px at center, 0.10000 mm per line, line skewed +1.50 deg
metric image 4077 x 3942 px: squares 20.000 mm across (spread 0.002), 20.000 mm along the motion (spread 0.002), board axes at 90.00 deg
true values: 0.09824 mm/px at center, 0.10000 mm per line, skew +1.50 deg
```

The three models on the strip, 8 captures:

| Along-line model | RMS (mm) | Largest (mm) | Center (mm/px) |
|---|---|---|---|
| One scale | 1.352 | 3.751 | 0.0991 |
| Scale and keystone | 0.396 | 0.985 | 0.0990 |
| Scale, keystone, k1 and k2 | 0.003 | 0.009 | 0.0982 |

The true scale at the center is 0.0982 mm per pixel. One scale is 0.8 % off, because it averages a line whose scale runs from 0.0979 mm at one end to 0.1067 mm at the other.

You can see that without a fit: the 4 mm pitch covered 40.9 px at one end of the line and 37.8 px at the other. That is the 3° tilt.

The nominal focal length F0 only scales the coefficients. On the scans of section 4, 3000 and 8000 px in place of 5000 gave the same 0.09824 mm per pixel and the same residual.

The strip does not need to be exactly along the line. At 2° to it the fit returned 0.09831 mm per pixel, 0.06 % more, with the same residual. What it has to be is straight and flat, with the right pitch.

## 3. Scan a flat board

The strip cannot see the second axis. For that, carry a flat 2D pattern through the field at production speed with encoder triggering, and keep the whole board in the line.

A checkerboard works: `findChessboardCornersSB` found it in every scan, and the corners were 0.032 px from their true places on average, 0.08 px at worst. We call it with `flags=0`. With `CALIB_CB_NORMALIZE_IMAGE` the same 8 scans gave 0.087 px.

The squares need not be square in the image. The same board at three encoder settings:

| Lines per square | Square in the image | mm per line | RMS (mm) |
|---|---|---|---|
| 100 | 2 × wider than tall | 0.20000 | 0.0089 |
| 200 | close to square | 0.10000 | 0.0024 |
| 400 | 2 × taller than wide | 0.05000 | 0.0021 |

How the board lies on the belt:

| Board to the belt | Corners (px) | RMS (mm) | Skew (°) |
|---|---|---|---|
| 0° | 0.082 | 0.0078 | +1.500 |
| 4° | 0.032 | 0.0024 | +1.500 |
| 15° | 0.032 | 0.0022 | +1.500 |

The skew came back the same at every angle. What changes is the corner detection: with the board's edges along the pixel rows and columns the corners were 2.5 times further off. Put the board at a few degrees to the belt.

The board has to be flat and lie in the plane you measure in; section 7 shows what height does. The [composite boards](/targets/checkerboard-composite/) stay flat, and the [substrate guide](/calibacademy/composite-ceramic-or-glass/) has the numbers.

## 4. Fit the model

Nine parameters map a pixel (u, v) to the board: the along-line terms of section 2 (a, c, k1, k2), the millimeters per line, the directions of the two image axes on the board (β for the line, γ for the motion), and an offset. The skew is β − γ − 90°. `fit_scan` above does it.

On 8 scans it returned 0.09824 mm per pixel at the center, 0.10000 mm per line and a skew of 1.50°, with 0.0024 mm RMS. The true values are 0.09824, 0.10000 and 1.50°.

What each term buys, on the same 192 corners:

| Model | Parameters | RMS (mm) | Largest (mm) |
|---|---|---|---|
| Two scales, skew, offset | 6 | 0.8500 | 2.2174 |
| With keystone | 7 | 0.1965 | 0.4615 |
| With keystone, k1 and k2 | 9 | 0.0024 | 0.0057 |
| Cubic in u instead | 10 | 0.0042 | 0.0111 |
| Quintic in u instead | 14 | 0.0024 | 0.0057 |

A quintic polynomial in u does as well as the physical model on this lens, and it fits with linear least squares. A cubic leaves 0.0042 mm, not quite twice the residual. Keep the keystone-and-distortion form if you want to read the tilt off a coefficient.

## 5. Encoder, speed and the motion axis

The fit treats the millimeters per line as unknown and finds it from the board; that is the encoder calibration. If you fix it at a nominal value that is slightly wrong:

| mm per line | RMS (mm) | Largest (mm) |
|---|---|---|
| Fitted | 0.0024 | 0.0057 |
| 0.5 % too high | 0.346 | 0.581 |
| 1 % too high | 0.691 | 1.160 |

The residual grows along the motion, so it also shows which axis is wrong. Over a 1 m part a 1 % encoder error is 10 mm.

Belt speed is not constant, which is why the lines have to be triggered from the encoder. With the lines on a timer and the speed varying ±2 % over a 50 mm period, the fit left 0.11 mm RMS, and the residuals along the motion swung by up to 0.17 mm.

That matches the arithmetic: the position amplitude of the ripple is 2 % of 50 mm divided by 2π, 0.16 mm. No static model removes it.

Trigger jitter is the small version: a random displacement of each line. With 0.3 line (0.03 mm) of jitter the RMS rose from 0.0024 to 0.022 mm.

Leaving the skew out would shear every part by sin(1.5°) of its length along the motion: 2.6 mm on a 100 mm part.

## 6. Rectify to a metric image

With the model you can measure in the raw scan by mapping points through `to_board`. For inspection tools that expect square pixels, `rectify` above inverts the model once and resamples the scan to a metric image with the motion axis vertical.

In the metric image of three scans the squares measured 20.000 mm across the line and 20.000 mm along the motion, with a spread of 0.002 mm, and the board's two axes met at 90.00°.

The board still sits at its 4° on the belt, which is right: the rectification removes the camera, not the part.

For a measurement tool, prefer mapping the measured points through `to_board` and skipping the resampling.

## 7. Objects above the belt

The along-line scale is set by the distance from the lens to the surface. A surface h above the calibration plane, at working distance H, is imaged larger by H / (H − h). The motion scale stays the same, so a tall part is stretched in one axis only.

| Height (mm) | Scale change (%) | Error on 300 mm (mm) |
|---|---|---|
| 5 | +1.0 | 3.1 |
| 10 | +2.1 | 6.2 |
| 20 | +4.3 | 12.8 |
| 50 | +11.4 | 34.1 |

The table is the formula for H = 490 mm. We checked the 20 mm row by raising the board in the simulation: the fit found 0.0942 mm per pixel in place of 0.0982, a ratio of 0.959 for a predicted 0.959. The millimeters per line and the skew did not move.

Measured with the belt calibration, the raised board came out 312.7 mm wide for a true 300.0 and 220.0 mm long for a true 220.0.

So calibrate with the board at the height of the surface you measure, or apply the factor (H − h) / H along the line per part. Parts of mixed height on one belt need the height from somewhere else; this calibration cannot supply it.

## Checks

Before you use the model:

- **The shape of the residuals.** A residual that curves against u is a missing lens term, one that grows with v is the encoder scale, one that waves with v is speed ripple, and scatter with no shape is noise or trigger jitter.

- **Scale at both ends.** Pixels per pitch at the left and right of the strip. A difference is keystone; ours was 40.9 against 37.8 px for a 3° tilt. If it is large, fix the mounting.

- **Encoder.** The fitted millimeters per line against the value you set. A difference is a wrong wheel diameter, slip on the wheel or a prescaler; in our scans the fit repeated to six digits.

- **Repeat the scan.** Two scans a minute apart should agree in the millimeters per line. If it wanders, the belt slips on the encoder wheel.

- **Height.** Measure a gauge block of known width at two heights. The ratio of the two widths should be (H − h₂) / (H − h₁).

## What we got wrong

The first version of this page, from November 20, was written from single runs that we did not keep. Rerun 8 times per row with saved results, four of its statements do not hold.

- **"Place the board at a few degrees so the fit can separate skew from the board's rotation."** The fit returned the same skew with the board at 0°, 4° and 15°. The angle helps for another reason: the corners are found more accurately.

- **"A plain threshold crossing doubled an edge and left 0.55 mm."** We could not reproduce it. On a single noisy line, crossings with and without the 20 % band both gave 101 lines and the same residual. The band stays in the code because it costs nothing.

- **"A cubic polynomial does as well as the physical model."** Here the cubic left 0.0042 mm against 0.0024 mm. A quintic matches.

- **The code passed `CALIB_CB_NORMALIZE_IMAGE`.** On these scans it put the corners 0.087 px off, against 0.032 px without it. It is no longer used.

The row for 800 lines per square is gone: we did not render that scan this time. The page also named an OpenCV version that does not exist.

## What this test is not

- **Not a real line.** No vibration, no belt wander sideways, no encoder slip, no rolling of the part. Section 1 is practice, not a test.

- **A flat world.** One object plane. A system that measures height itself, with two line-scan cameras or a laser line, needs the view plane and the motion solved in 3D, from a target with features at several heights.

- **One lens.** 35 mm, moderate barrel distortion, a 3° tilt. A wide lens with strong keystone may need more terms than k1 and k2.

- **Corners from a clean scan.** Motion blur along the travel is one line here. Long exposures at high speed smear the edges across the motion and were not rendered.

- **The noise test for the strip is mild.** A blurrier lens or a strip with low contrast may still need the hysteresis band.

## Common problems

| What you see | Likely cause | What to do |
|---|---|---|
| `calibrateCamera` fails or returns nonsense | Pinhole model on a scanned image | The line-scan model of section 4 |
| Scale differs between the ends of the line | Sensor tilted about the motion axis | Shim the mount; the keystone term handles the rest |
| Straight edges bend in the raw scan | Lens distortion | k1 and k2 along the line |
| Squares are rectangles | Line rate or encoder resolution | Trigger from the encoder; the fit measures mm per line |
| Squares are parallelograms | Line skewed to the motion | Turn the camera about its axis; the fit measures the rest |
| Wavy edges along the motion | Timer-triggered lines and speed ripple | Encoder triggering |
| Residual grows with v | Nominal mm per line used | Fit it |
| Part too wide but the right length | Surface above the calibration plane | Calibrate at that height, or scale by (H − h) / H |
| mm per line differs from day to day | Encoder wheel slips or belt tension changed | Fix the drive; recalibrate after maintenance |

## Next steps

- [How do you calibrate a camera with OpenCV?](/calibacademy/opencv-camera-calibration/): the area-camera pipeline, for the frame cameras on the same line.

- [How big should your calibration target be?](/calibacademy/calibration-target-size/): square size against sensor, lens and field.

- [Composite, ceramic or glass calibration board?](/calibacademy/composite-ceramic-or-glass/): what flatness, print tolerance and temperature of each board material do to the camera model.

- [Is a printed calibration target good enough?](/calibacademy/printed-target-costs-half-a-pixel/): what a paper board does to a fit.

- Our [line-scan strips](/targets/line-scan-target/) are chrome on glass with lines or dots at known pitch, 300 to 800 mm long; tell us the field width and the pixel count and we propose a pitch.
