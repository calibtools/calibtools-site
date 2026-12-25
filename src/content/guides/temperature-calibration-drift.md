---
title: "Does temperature change camera calibration?"
description: "A warming camera changes its focal length in pixels. We measured what a 0.1 to 1 % drift costs, why the RMS hides it, and how to see it with a fixed board."
date: 2026-12-23
updated: 2026-12-23
readingTime: "9 min"
keyRule: "Yes, by a fraction that depends on the camera, and the calibration report will not tell you. In our rendered sessions a 0.5 % focal-length drift left the reprojection error at 0.028 px while every single-view distance came out 0.5 % short and the model was 3.9 px wrong at the image corner. Drift under 0.1 % was inside the calibration's own 0.4 px and not worth touching. A 2.5 px principal-point move cost nothing in the intrinsics and 0.06° in every pose. The board's own expansion only scales distances: 0.023 % per 10 K for aluminum. Measure your camera's drift with a fixed board and the script below, calibrate after the same warm-up, and refit the focal length from three views when the scale has moved."
related: ["recalibrate-after-refocusing", "opencv-camera-calibration", "reprojection-error", "aluminum-ceramic-or-glass", "stereo-camera-calibration", "how-still-calibration-board", "hand-eye-calibration-opencv", "how-many-calibration-images", "calibration-working-distance"]
products: ["checkerboard-aluminum", "charuco-ceramic"]
sampleFiles: []
faq:
  - q: "Does camera calibration change with temperature?"
    a: "Yes. The distance from lens to sensor, the refractive index of the glass and the seat of the lens in its mount all move with temperature, so the focal length in pixels and the principal point drift. How much depends on the camera; a lens in an aluminum barrel moves at least 0.023 % per 10 K from the barrel alone, and plastic elements move more. The board expands too, but that only scales distances."
  - q: "How much does a focal-length drift cost?"
    a: "In our rendered test the model error at the image corner was 0.8 px for 0.1 %, 1.9 px for 0.25 %, 3.9 px for 0.5 % and 7.7 px for 1 %, in each case the drift times the 800 px from the center to the corner. Every distance solved from a single view was short by the same fraction: 0.5 % is 5 mm at 1 m. Below 0.1 % the error was inside the calibration's own scatter of about 0.4 px."
  - q: "Will the reprojection error show that the camera has drifted?"
    a: "No. In our test the RMS stayed at 0.028 px through a 0.5 % drift and reached 0.033 px at 1 %. The pose solved for each view absorbs a change of scale, and the images of a flat board are consistent with the old model either way. Only a reference the camera cannot adjust to, such as a known distance or a second camera, shows it."
  - q: "Should I warm up the camera before calibrating?"
    a: "Yes, for as long as it will have warmed up in use, and then calibrate at that state. The script in this guide watches a fixed board and reports when the image scale stops changing; in our rendered example with a 12 minute time constant the scale was within 10 % of its final value after 27 minutes. If the camera runs cold in use, calibrate cold."
  - q: "Does the calibration board expand with temperature?"
    a: "Yes, and only the distances are affected. An aluminum board grows 0.023 % per 10 K, 0.09 mm on a 400 mm board, and the intrinsics calibrated from it did not change in our test; every distance came out short by the same 0.023 %. A glass or ceramic board moves a third of that. For a stereo rig the baseline scales by the same fraction."
---

A camera was calibrated on the bench and runs warm in a housing, or was calibrated in summer and measures in winter. The focal length in pixels is not the same number at both temperatures, and nothing in the calibration tells you by how much.

We rendered a checkerboard through a camera with a known projection, calibrated it, then drifted its focal length and principal point by amounts a temperature change can produce and used the old calibration. We also expanded the board, and wrote a check that watches a fixed board during warm-up.

![RMS beside the worst model error, six cases. RMS 0.028 to 0.033 px throughout; model error 0.36 px on its own views, 0.80 after a 0.1 % focal drift, 1.95 after 0.25 %, 3.87 after 0.5 %, 7.67 after 1 %, 0.61 after 0.5 % refitted.](../../assets/guides/temperature-rms-vs-model-error.svg)

The left bars are what the calibration report shows. The right bars are how far the solved camera is from the true one at the worst pixel, which no report shows.

All of it is simulation with a pinhole camera and one radial term; the last section says what that leaves out. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the procedure this guide assumes.

## The short answer

- Temperature changes the focal length in pixels and can move the principal point. The size depends on the camera and is yours to measure; the arithmetic below gives the floor.
- A drifted calibration measures every distance short or long by the drift fraction and is the drift times 800 px wrong at the corner of a 1280 × 960 image. Its RMS does not move.
- Below 0.1 % the error was inside the calibration's own scatter and no repair improved it. From 0.25 % up, a focal-length-only refit from three views brought it back.
- A 2.5 px principal-point move changed nothing in the intrinsics and turned every pose by 0.06°.
- The board's own expansion only scales distances, by 0.023 % per 10 K for aluminum.

## Where temperature gets in

The focal length in pixels is the lens-to-sensor distance divided by the pixel pitch. That distance is set by the lens barrel and the mount, and metal expands: an aluminum barrel grows 0.023 % per 10 K, which is the same fraction on the focal length and 0.18 px at the image corner.

The glass changes its refractive index with temperature as well, which moves the focus and the focal length; plastic elements move several times more than glass. Lens makers call the sum the thermal focus shift.

It can be larger than the barrel term and in either direction, so the barrel is a floor, not an estimate.

The principal point moves when the lens shifts sideways in its mount, or the sensor on its board. A few micrometers is a pixel. The sensor itself, silicon, expands by a tenth of what aluminum does and can be ignored.

The board expands too. For a flat board the change is uniform, so the pattern stays the same shape at a different scale:

| Material | Expansion | Per 10 K | 400 mm board | Distance at 1 m |
|---|---|---|---|---|
| Aluminum alloy | 23 ppm/K | 0.023 % | 0.092 mm | 0.23 mm |
| Stainless steel | 16 ppm/K | 0.016 % | 0.064 mm | 0.16 mm |
| Soda-lime glass | 9 ppm/K | 0.009 % | 0.036 mm | 0.09 mm |
| Alumina ceramic | 7 ppm/K | 0.007 % | 0.028 mm | 0.07 mm |
| Borosilicate glass | 3.3 ppm/K | 0.003 % | 0.013 mm | 0.03 mm |
| Fused silica | 0.5 ppm/K | 0.001 % | 0.002 mm | 0.00 mm |
| Rigid PVC | 60 ppm/K | 0.060 % | 0.240 mm | 0.60 mm |

Rounded handbook values for the linear expansion coefficient. The last column is the error of a distance measured at 1 m with a board that was measured 10 K away from where it is used.

```python
cte_ppm_per_k, dt_k, board_mm = 23.0, 10.0, 400.0      # aluminum, 10 K warmer, 400 mm board
frac = cte_ppm_per_k * dt_k * 1e-6
print(f"the board is {frac * 100:.3f} % larger: {frac * board_mm:.3f} mm over its length, {frac * 1000:.2f} mm on a distance of 1 m")
```

## The test

The camera is 1280 × 960 px with 3.45 µm pixels behind an 8 mm lens with one radial distortion term, 2337.5 px of focal length. The board is a checkerboard with 11 × 8 squares of 15 mm, rendered pixel by pixel through the true camera and found with `cv2.findChessboardCorners` and `cornerSubPix`.

Each of 20 sessions calibrated from 20 views with the board 800 to 1250 mm away, tilted 5 to 40°. Then the camera drifted: its focal length grew by 0.05, 0.1, 0.25, 0.5 or 1 %, or its principal point moved 2 px right and 1.5 px up, or both. Twelve views were taken through the drifted camera.

On those views we used the old calibration as it was, refitted its focal length only from three of them, and recalibrated from all twelve. Each result was compared with the true camera over the whole image, after the best rotation between them was removed.

## What a drifted calibration gets wrong

| Drift since the calibration | RMS | Solved distance | Model error, mean | Worst | Worst, refit 3 views | Worst, recalibrated 12 views |
|---|---|---|---|---|---|---|
| Focal length +0.05 % | 0.028 | −0.04 % | 0.21 | 0.42 | 0.74 | 0.66 |
| Focal length +0.1 % | 0.030 | −0.09 % | 0.42 | 0.80 | 0.64 | 0.57 |
| Focal length +0.25 % | 0.028 | −0.24 % | 1.07 | 1.95 | 0.42 | 0.57 |
| Focal length +0.5 % | 0.028 | −0.49 % | 2.14 | 3.87 | 0.61 | 0.40 |
| Focal length +1 % | 0.033 | −0.98 % | 4.26 | 7.67 | 0.58 | 0.62 |
| Principal point moved 2.5 px | 0.028 | +0.01 % | 0.12 | 0.44 | 0.90 | 0.39 |
| Focal length +0.25 % and principal point moved 2.5 px | 0.027 | −0.24 % | 1.07 | 2.07 | 0.86 | 0.42 |

Medians over 20 sessions. RMS and model errors in px. "Solved distance" is the distance to the board from `cv2.solvePnP` against the true one. The calibration on its own views had an RMS of 0.028 px and was 0.36 px wrong at worst.

The worst-pixel error is the drift fraction times the 800 px from the image center to its corner: 0.8 px for 0.1 %, 3.9 px for 0.5 %, 7.7 px for 1 %. A distance solved from a single view is short by the drift fraction, 5 mm at 1 m for 0.5 %. A stereo pair carries the same fraction into its depth.

The reprojection error does not give it away. It stayed at 0.028 px through 0.5 % and rose to 0.033 px at 1 %, because the pose solved for each view absorbs a change of scale. The board just comes out a little nearer.

Below 0.1 % there was nothing to repair. The old calibration was 0.42 px wrong at worst, a refit from three views 0.74 px and a recalibration from twelve 0.66 px: all within the scatter of a calibration from this many views. A drift that small is paid for with more views, not with a repair.

From 0.25 % up the repair of the [refocusing guide](/calibacademy/recalibrate-after-refocusing/) works here too: three new views and a `cv2.calibrateCamera` call that keeps everything but the focal length brought the model to 0.4 to 0.6 px, the same as the full recalibration.

## The principal point

A principal point moved by 2.5 px cost nothing in the table: 0.44 px at worst, the same as no drift. A shift of the principal point looks almost exactly like a rotation of the camera by the shift over the focal length, here 2.5 / 2337.5 rad, 0.061°, and the comparison removes the best rotation.

So do all the poses. Every `solvePnP` result, every stereo extrinsic and every hand-eye calibration taken after the shift is turned by 0.061°, which moves a point 1 m away sideways by 1.07 mm. The intrinsics are fine; the camera is pointing somewhere else, by a little.

The full recalibration from twelve views did report the move, 3.4 px against a true 2.5, but it reported 1.4 to 2.1 px for the cases where the principal point had not moved at all. With twelve views a 2.5 px shift is at the edge of what the calibration resolves.

A fixed board resolves it in one frame; see the check below.

## The board's own expansion

We rendered the board 0.05 %, 0.2 % and 1 % larger than its object points said and calibrated from 20 views, 10 sessions each.

| Board larger than its file says | RMS | Focal length | Solved distance | Model error, worst |
|---|---|---|---|---|
| +0 % | 0.031 | +0.006 % | +0.005 % | 0.24 |
| +0.05 % | 0.031 | +0.012 % | −0.037 % | 0.31 |
| +0.2 % | 0.030 | −0.020 % | −0.213 % | 0.44 |
| +1 % | 0.030 | −0.008 % | −1.002 % | 0.22 |

Medians over 10 sessions. "Focal length" is the calibrated value against the true one.

The intrinsics do not care. The focal length, the distortion and the model error are the same at +1 % as at +0 %, because a board of unknown size still calibrates a camera; only the scale of the world is set by the square size.

Every distance then comes out short by the board's excess, and for a stereo pair the baseline comes out short by the same fraction.

For an aluminum board 20 K away from where it was measured, that is 0.05 %: 0.5 mm at 1 m. Whether that matters depends on the job; a glass or ceramic board brings it below 0.02 %, and so does noting the temperature and scaling the square size.

## A check you can run

Fix the camera and a checkerboard so that neither can move, start the camera cold, and save a frame every minute for an hour. Run this on the folder. It fits each frame to the first by a scale about the image center and a shift, and prints both over time.

```python
"""Is the camera still warming up? Watch a fixed checkerboard with a fixed camera and track the image scale and shift.

    python warmup_check.py frames/ 10 7 [minutes_per_frame]

frames/ holds images taken in order (sorted by file name) while neither the camera nor the board moved; 10 7 are the
inner corners per row and column. For every frame the corners are compared with the first frame by a scale about the
image center and a shift. A growing scale is the focal length in pixels growing (or the board moving, which it must
not); a shift is the principal point moving (or the camera turning). Prints the curve and when it settled.
"""
import sys, glob, numpy as np, cv2

def corners(path, pattern):
    g = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    ok, c = cv2.findChessboardCorners(g, pattern, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: return None, g.shape
    c = cv2.cornerSubPix(g, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-4))
    return c.reshape(-1, 2).astype(np.float64), g.shape

def scale_and_shift(p0, p, center):
    """Least squares for p = s (p0 - center) + center + d: returns s - 1 in ppm, d in px, residual RMS in px."""
    q0 = p0 - center; q = p - center
    A = np.zeros((2 * len(p), 3)); b = q.ravel()
    A[0::2, 0] = q0[:, 0]; A[1::2, 0] = q0[:, 1]; A[0::2, 1] = 1; A[1::2, 2] = 1
    x, *_ = np.linalg.lstsq(A, b, rcond=None)
    res = (A @ x - b).reshape(-1, 2)
    return (x[0] - 1) * 1e6, x[1:], float(np.sqrt((res ** 2).sum(1).mean()))

def main(folder, cols, rows, minutes=1.0):
    pattern = (cols, rows)
    files = sorted(glob.glob(f"{folder}/*.png") + glob.glob(f"{folder}/*.jpg"))
    p0, shape = corners(files[0], pattern)
    if p0 is None: print("board not found in the first frame"); return
    center = np.array([shape[1] / 2, shape[0] / 2])
    radius = np.hypot(*center)
    rows_out = []
    for i, f in enumerate(files):
        p, _ = corners(f, pattern)
        if p is None: continue
        ppm, d, res = scale_and_shift(p0, p, center)
        rows_out.append((i * minutes, ppm, d[0], d[1], res))
    print(f"{len(rows_out)} of {len(files)} frames with the board found; scale and shift against the first frame")
    print("  min   scale ppm   shift x px   shift y px   fit RMS px")
    for t, ppm, dx, dy, res in rows_out[::max(1, len(rows_out) // 12)]:
        print(f"{t:5.0f}   {ppm:+9.0f}   {dx:+10.2f}   {dy:+10.2f}   {res:9.3f}")
    final = np.mean([r[1] for r in rows_out[-5:]]); shift_final = np.mean([[r[2], r[3]] for r in rows_out[-5:]], 0)
    steps = np.diff([r[1] for r in rows_out])
    noise = float(1.4826 * np.median(np.abs(steps - np.median(steps))) / np.sqrt(2))     # frame-to-frame scatter, robust to the drift itself
    total = final - rows_out[0][1]
    print(f"\nover the run the scale changed by {total:+.0f} ppm ({total / 1e4:+.3f} %), the image shifted by ({shift_final[0]:+.2f}, {shift_final[1]:+.2f}) px")
    print(f"frame-to-frame scatter of the scale: {noise:.0f} ppm; a change under about three times that is not resolved")
    if abs(total) > 3 * max(noise, 1):
        settled = next((t for t, ppm, *_ in rows_out if all(abs(ppm2 - final) < 0.1 * abs(total) for t2, ppm2, *_ in rows_out if t2 >= t)), None)
        print(f"the scale was within 10 % of its final value from {settled:.0f} min on; calibrate after that, or after the same warm-up")
        print(f"a calibration taken at 0 min measures distances {-total / 1e4:+.3f} % off at the end, and is {abs(total) * 1e-6 * radius:.2f} px off at the image corner")
    else:
        print("no scale change beyond the scatter: the focal length held over this run")
    if np.hypot(*shift_final) > 0.3:
        print(f"the {np.hypot(*shift_final):.2f} px shift is a principal point move or a camera turn; either one moves every measured point sideways")

if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]) if len(sys.argv) > 4 else 1.0)
```

We rendered such a run: the board 1 m away and tilted 15°, one frame a minute for 60 minutes, while the focal length rose by 0.3 % and the principal point moved 1.8 px along a first-order curve with a 12 minute time constant.

```text
61 of 61 frames with the board found; scale and shift against the first frame
  min   scale ppm   shift x px   shift y px   fit RMS px
    0          +0        +0.00        +0.00       0.000
    5       +1023        +0.51        -0.34       0.028
   10       +1671        +0.85        -0.57       0.024
   15       +2112        +1.07        -0.71       0.024
   20       +2451        +1.22        -0.81       0.023
   25       +2632        +1.31        -0.87       0.024
   30       +2756        +1.38        -0.92       0.025
   35       +2834        +1.42        -0.94       0.024
   40       +2891        +1.45        -0.96       0.024
   45       +2935        +1.46        -0.98       0.023
   50       +2951        +1.48        -0.98       0.022
   55       +2979        +1.49        -0.99       0.021
   60       +2978        +1.49        -0.99       0.024

over the run the scale changed by +2977 ppm (+0.298 %), the image shifted by (+1.49, -0.99) px
frame-to-frame scatter of the scale: 22 ppm; a change under about three times that is not resolved
the scale was within 10 % of its final value from 27 min on; calibrate after that, or after the same warm-up
a calibration taken at 0 min measures distances -0.298 % off at the end, and is 2.38 px off at the image corner
the 1.79 px shift is a principal point move or a camera turn; either one moves every measured point sideways
```

The fitted scale followed the true one within 28 ppm at every frame, 10 ppm on average, from a single 70-corner board. A second run with nothing drifting scattered by 8 ppm and never left ±23 ppm, so a change of 0.01 % is visible in principle.

Your own floor will be set by vibration, flicker and air, and the script prints it.

The scale is the focal length and the board distance together, and the shift is the principal point and the camera's pointing together. The script cannot separate them; the fixture must, which is why nothing may move. A board on a tripod and a camera on a desk will show you the desk.

When the scale has settled, calibrate. When it has moved since the last calibration by more than the step you care about, take three tilted views and refit the focal length as in the [refocusing guide](/calibacademy/recalibrate-after-refocusing/), or recalibrate.

## What we expected and did not find

- **That the reprojection error would move.** It did not, up to 1 %. We expected at least a hint from the radial term, which does not scale with the focal length; the poses covered it.
- **That the principal point would show in the intrinsics.** A 2.5 px shift cost 0.44 px, the same as no shift, because it is a rotation to everything but the distortion center. It shows in the poses instead.
- **That small drifts would be worth repairing.** At 0.05 and 0.1 % the repairs were no better than leaving the calibration alone. The floor was the calibration's own scatter, about 0.4 px from 12 to 20 views.

## What to do

- Decide what fraction of a distance you can afford, and compare it with what the warm-up check measures on your camera. 0.1 % is 1 mm at 1 m and 0.8 px at the corner of a 1280 × 960 image.
- Warm the camera up for as long as it will have warmed up in use, then calibrate. If it runs cold in use, calibrate cold. Note the temperature, or the warm-up time, in the calibration file.
- If the scale moves by more than you can afford between the states the camera works in, refit the focal length from three views at each state, or recalibrate, and keep one calibration per state.
- If the shift moves, treat every extrinsic as moving with it: redo the hand-eye or stereo calibration at the working temperature, and check the poses, not the RMS.
- Use a board whose expansion you can neglect or correct: 0.023 % per 10 K for aluminum, a third of that for glass and ceramic. Scale the square size by the measured temperature when the distance matters.
- Choose a metal barrel over a plastic one, and a lens whose thermal focus shift the maker states, when the camera has to hold a calibration across a wide range.

## What this test is not

- **Simulation.** Rendered images, a flat board, even light. Temperature is represented by what it does to the pinhole model, a scaled focal length and a shifted principal point. A real lens also changes its distortion a little, defocuses, and may do all of it unevenly across the field; our numbers are the floor for a given drift, not a thermal model of any camera.
- **One camera, one field of view.** 8 mm on 3.45 µm pixels, a 31° field. A wider lens puts more of the drift into the distortion terms; a longer lens has more pixels per degree and shows the same fraction as more pixels.
- **Drift as a step.** The sessions compare two states. The warm-up run is one curve with one time constant chosen to look like a camera, not measured on one.
- **Twenty sessions, ten for the board.** Enough to see 3.9 px against 0.4 px. Not enough to rank 0.40 against 0.42.

The scripts and the saved results are in our repository under `docs/content/experiments/temperature/`.

## Common problems

| Symptom | Likely cause | What to do |
|---|---|---|
| Distances drift during the first half hour after power-up | The camera is warming up | Run the warm-up check; calibrate after the scale settles, and start the job after the same warm-up |
| Measurements differ between morning and afternoon, same calibration | Ambient temperature moved the focal length | Measure the drift with the check; keep one calibration per state, or refit the focal length from three views |
| Low RMS, distances a constant fraction off | The poses absorbed a focal-length change | Do not read the RMS as proof; compare against a known distance or run the check |
| Stereo depth scaled by a constant factor in a hot cabinet | Both cameras drifted, or the baseline mount expanded | Recalibrate the pair at the working temperature |
| Hand-eye or camera-to-world poses turned by a small angle | The principal point moved | Redo the extrinsic calibration warm; a 2.5 px shift is 0.06° at 2340 px |
| An aluminum board measured in a cool lab used outdoors in the sun | Board expansion | Scale the square size by 23 ppm/K, or use a glass or ceramic board |

## Next steps

- [Do you need to recalibrate after refocusing?](/calibacademy/recalibrate-after-refocusing/) for the focal-length refit and its check, which apply to a drifted camera as they do to a refocused one.
- [Aluminum, ceramic or glass](/calibacademy/aluminum-ceramic-or-glass/) for what the board's flatness and tolerance do, next to its expansion.
- [What does the reprojection error tell you?](/calibacademy/reprojection-error/) for why the RMS stayed put here.
- [Stereo camera calibration: what matters?](/calibacademy/stereo-camera-calibration/) for how a scale error reaches the baseline and the depth.
- A [checkerboard on aluminum](/targets/checkerboard-aluminum/) for the warm-up check, or a [ChArUco board on ceramic](/targets/charuco-ceramic/) where the board's own expansion has to stay small.
