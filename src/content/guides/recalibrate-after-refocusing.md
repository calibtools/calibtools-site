---
title: "Do you need to recalibrate after refocusing?"
description: "Refocusing changes the focal length in pixels: 0.8 % for an 8 mm lens turned from 1 m to 0.5 m. We measured what the old calibration gets wrong, and the fix."
date: 2026-12-14
updated: 2026-12-14
readingTime: "8 min"
keyRule: "Yes, after refocusing; usually not after changing the aperture. Focusing moves the lens, so the focal length in pixels changes: 0.8 % for an 8 mm lens turned from 1 m to 0.5 m, 5.6 % for a 50 mm lens. In our rendered sessions the old calibration then measured every distance 0.8 % short while its reprojection error barely moved. One new view and a focal-length-only refit put the model back within 0.4 px; a full recalibration was no better. If the refit and a full recalibration disagree by more than 0.15 px where the board was, the principal point moved too and the full one wins. Stopping down changed nothing here: a board 6.7 px out of focus calibrated as well as a sharp one."
related: ["opencv-camera-calibration", "reprojection-error", "how-many-calibration-images", "calibration-target-size", "stereo-camera-calibration", "opencv-distortion-model", "corner-detection-troubleshooting", "calibration-board-tilt-angle", "temperature-calibration-drift", "calibration-working-distance", "checkerboard-vs-charuco-out-of-focus"]
products: ["checkerboard-aluminum", "charuco-aluminum"]
sampleFiles: []
faq:
  - q: "Does refocusing a lens change the camera calibration?"
    a: "Yes. Focusing moves the lens, or part of it, away from the sensor, and the focal length in pixels grows with that distance. For a lens moved as a unit the change is (1 + m2) / (1 + m1), with m the magnification at each focus: 0.4 % for an 8 mm lens turned from 2 m to 1 m, 0.8 % from 1 m to 0.5 m, 5.6 % for a 50 mm lens from 1 m to 0.5 m. Internal-focus lenses follow a different curve and can also move the principal point."
  - q: "How much does an outdated calibration cost after refocusing?"
    a: "In our rendered test, an 8 mm lens refocused from 1 m to 0.5 m, the old calibration was 6.4 px wrong at the image corner and every distance solved from a single view came out 0.8 % short: 4 mm at 0.5 m. A stereo depth built on it would be off by the same fraction. The reprojection error rose from 0.028 to 0.042 px, which nobody would notice."
  - q: "Do I need a full recalibration after refocusing, or can I fix the focal length?"
    a: "In our test, one new view of the board and a cv2.calibrateCamera call that keeps everything except the focal length brought the model from 6.4 px wrong to 0.4 px, the same as a full 20-view recalibration. That holds when only the focus changed. When the refocus also moved the principal point by 5 px, the refit left 1.4 px of error and only the full recalibration fixed it. The script in the guide tells the two cases apart."
  - q: "Do I need to recalibrate after changing the aperture?"
    a: "Usually not. On a centered lens the aperture does not move the image; it changes depth of field, brightness and the blur of what is out of focus. In our test a board blurred by a 6.7 px disc, the f/2.8 case, calibrated as well as a sharp one, and 13.5 px, the f/1.4 case, was still within 0.7 px. Real lenses can shift focus slightly when stopped down and vignette more when opened; if the aperture changes the work, check with the script rather than assume."
  - q: "Should I calibrate at the working distance or at the focus distance?"
    a: "At the focus setting the camera will use, with the board wherever it is still detected. The calibration belongs to the lens position, not to the board distance. If the board is out of focus at the working distance, stop down or accept the blur before you turn the focus ring: in our test blur up to about 10 px cost less than 0.2 px of model error, while a 0.8 % focal-length change cost 6 px."
---

A camera was calibrated with the lens focused at one distance. The job then moves closer, the focus ring is turned, and the question is whether the calibration still holds. The same question comes up for the aperture.

We rendered a checkerboard through a lens with a known projection at two focus settings, calibrated at the first, and used that calibration at the second. Then we tried the cheapest repairs and a full recalibration.

![RMS beside the worst lens-model error for five cases. The RMS stays near 0.02 to 0.04 px; the model error is 0.46 px before the refocus, 6.42 px after it with the old calibration, 0.41 px after a one-view focal refit, 0.42 px recalibrated.](../../assets/guides/refocus-rms-vs-model-error.svg)

The left bars are what the calibration report shows. The right bars are how far the solved camera is from the true one at the worst pixel, which no report shows.

All of it is simulation with one lens modeled as a thin lens; the last section says what that leaves out. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the procedure this guide assumes.

## The short answer

- Refocusing changes the focal length in pixels, by a fraction you can compute before you take a single image: 0.8 % for an 8 mm lens turned from 1 m to 0.5 m, 5.6 % for a 50 mm lens.
- The old calibration then measures every distance short or long by that fraction, and its reprojection error does not say so.
- One new view and a focal-length-only refit repaired it as well as a full recalibration did, unless the principal point had moved too.
- The aperture did not change the geometry. A board 6.7 px out of focus calibrated as well as a sharp one.

## Why focusing changes the focal length

A lens focused at a distance s forms its image at v = F s / (s − F) behind it, with F the lens's focal length. The nearer the subject, the farther the image, and the camera's focal length in pixels is v divided by the pixel pitch.

A lens that focuses by moving as a unit therefore changes its pixel focal length by (1 + m2) / (1 + m1), where m = F / (s − F) is the magnification at each setting. The distortion, a function of the ray angle, stays; so does the principal point.

| Lens | ∞ to 2 m | 2 m to 1 m | 1 m to 0.5 m | 0.5 m to 0.3 m |
|---|---|---|---|---|
| 6 mm | 0.3 % | 0.3 % | 0.6 % | 0.8 % |
| 8 mm | 0.4 % | 0.4 % | 0.8 % | 1.1 % |
| 12 mm | 0.6 % | 0.6 % | 1.2 % | 1.7 % |
| 16 mm | 0.8 % | 0.8 % | 1.7 % | 2.3 % |
| 25 mm | 1.3 % | 1.3 % | 2.6 % | 3.6 % |
| 35 mm | 1.8 % | 1.8 % | 3.8 % | 5.3 % |
| 50 mm | 2.6 % | 2.6 % | 5.6 % | 8.0 % |

Change of the focal length in pixels when a unit-focusing lens is turned between the two distances. Multiply by the distance from the principal point to the image corner to get the shift there: 6.5 px for 0.8 % on a 1280 × 960 image.

```python
F, s1, s2 = 8.0, 1000.0, 500.0           # mm: lens focal length, old and new focus distance
v = lambda s: F * s / (s - F)              # image distance behind the lens
print(f"focal length in pixels changes by {(v(s2) / v(s1) - 1) * 100:+.2f} %")
```

Internal-focus lenses move one group instead of the whole lens. Their focal length still changes with focus, by a different amount and sometimes in the other direction, and a group that travels slightly off axis also moves the principal point.

The table gives the size of the effect, not its value for your lens.

## The test

The camera is 1280 × 960 px with 3.45 µm pixels behind an 8 mm lens with one radial distortion term, a 31° horizontal field. Focused at 1 m its focal length is 2337.5 px; at 0.5 m it is 2356.5 px, 0.81 % more.

The board is a checkerboard with 11 × 8 squares of 15 mm, rendered pixel by pixel through the true lens and found with `cv2.findChessboardCorners` and `cornerSubPix`.

Each of 20 sessions calibrated from 20 views with the lens focused at 1 m and the board 800 to 1250 mm away, tilted 5 to 40°. Then the lens was refocused to 0.5 m and 20 views were taken at 480 to 650 mm.

On those new views we used the old calibration as it was, refitted its focal length only from 1, 3 or 5 of them, and recalibrated from all 20. Each result was compared with the true lens over the whole image, after the best rotation between them was removed.

## What the old calibration gets wrong

| Calibration used after refocusing to 0.5 m | RMS | Focal length | Solved distance | Model error, mean | Worst |
|---|---|---|---|---|---|
| The old one, as it is | 0.042 | −0.81 % | −0.81 % | 3.51 | 6.42 |
| Focal length refitted from 1 new view | 0.020 | −0.007 % | −0.007 % | 0.14 | 0.41 |
| Focal length refitted from 3 new views | 0.020 | −0.003 % | −0.004 % | 0.13 | 0.42 |
| Focal length refitted from 5 new views | 0.020 | +0.008 % | +0.008 % | 0.11 | 0.35 |
| Full recalibration, 20 new views | 0.020 | −0.000 % | — | 0.05 | 0.42 |

Medians over 20 sessions. RMS and model errors in px. "Solved distance" is the distance to the board from `cv2.solvePnP` against the true one.

The old calibration is 6.4 px wrong at the worst pixel and 3.5 px wrong on average, which is the 0.81 % of the table above spread over the image. Before the refocus the same calibration was 0.46 px wrong at worst.

Every distance solved from a single view is 0.81 % short, 4 mm at 0.5 m, because a smaller focal length puts the same board nearer. A stereo pair carries the same fraction into its depth.

The reprojection error does not give it away. It rose from 0.028 px before the refocus to 0.042 px after, with poses solved per view, because the poses absorb almost all of the scale change. A checkerboard that looks a little nearer is still a checkerboard.

## The focal-length refit

`cv2.calibrateCamera` can keep every parameter but the focal length. Starting from the old matrix with `CALIB_USE_INTRINSIC_GUESS`, fix the principal point, the aspect ratio and all distortion terms:

```python
import cv2
flags = (cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_PRINCIPAL_POINT | cv2.CALIB_FIX_ASPECT_RATIO
         | cv2.CALIB_FIX_K1 | cv2.CALIB_FIX_K2 | cv2.CALIB_FIX_K3 | cv2.CALIB_FIX_TANGENT_DIST)
rms, K_new, dist_new, _, _ = cv2.calibrateCamera(obj_pts, img_pts, (W, H), K_old.copy(), dist_old.copy(), flags=flags)
```

One new view was enough. The refitted focal length was within 0.01 % of the truth and the model within 0.41 px at the worst pixel, where the 20-view recalibration reached 0.42 px. Three and five views gave the same.

That works because, in this model, the refocus changed one number. The distortion coefficients found at 0.5 m were the same as at 1 m: k1 of −0.0996 against −0.1002, with −0.1 the truth.

## When the refit is not enough

We then moved the principal point of the refocused lens by 4 px right and 3 px up, as a focusing group that travels slightly off axis would, and ran the same 10 sessions.

The refit still brought the RMS down, from 0.044 to 0.027 px, but left the model 1.4 px wrong at worst. The full recalibration found the new principal point, 4.7 px from the old one, and reached 0.47 px.

The two cases can be told apart without knowing the truth: compare the refitted model with a full recalibration over the part of the image the board covered.

With only the focus changed, the two differed by 0.047 px on average, under 0.15 px in 19 of 20 sessions. With the principal point moved, by 0.32 px, at or above 0.15 px in 10 of 10.

## A check you can run

Save the old calibration, refocus, take 15 to 20 views of a checkerboard, and run this. It prints how the old calibration does on the new images, how much the focal length moved, and whether anything else did.

```python
"""Did refocusing change the camera? Compare an existing calibration with images taken after the lens was refocused.

    python refocus_check.py calib.yml images/ 10 7 15

calib.yml is an OpenCV FileStorage file with camera_matrix and distortion_coefficients (cv2.FileStorage writes it);
a .npz with K and dist works too. The folder holds checkerboard images taken after the change; 10 7 are the inner
corners per row and column, 15 the square size in mm. Prints the reprojection error of the old calibration, the
focal length change a focal-only refit asks for, and how far a full recalibration differs from that refit.
"""
import sys, glob, numpy as np, cv2

def load_calib(path):
    if path.endswith(".npz"):
        z = np.load(path); return z["K"].astype(np.float64), z["dist"].astype(np.float64).ravel()
    fs = cv2.FileStorage(path, cv2.FILE_STORAGE_READ)
    K = fs.getNode("camera_matrix").mat(); d = fs.getNode("distortion_coefficients").mat()
    fs.release(); return K.astype(np.float64), d.astype(np.float64).ravel()

def pnp_rms(objs, imgs, K, d):
    res = []
    for o, p in zip(objs, imgs):
        ok, rv, tv = cv2.solvePnP(o, p, K, d, flags=cv2.SOLVEPNP_ITERATIVE)
        q = cv2.projectPoints(o, rv, tv, K, d)[0].reshape(-1, 2)
        res.append(((q - p) ** 2).sum(1))
    return float(np.sqrt(np.concatenate(res).mean()))

def model_gap(box, K_a, d_a, K_b, d_b, step=20):
    """Mean and worst pixel difference between two camera models over the part of the image the board covered
    (box = x0, y0, x1, y1), after the best rotation between them. Outside that area neither model is held by data."""
    from scipy.optimize import least_squares
    px = np.array([(x, y) for y in np.arange(box[1], box[3], step) for x in np.arange(box[0], box[2], step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2)
    rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        R, _ = cv2.Rodrigues(w)
        return (cv2.projectPoints(rays @ R.T, np.zeros(3), np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def main(calib, folder, cols, rows, square):
    K, d = load_calib(calib)
    pattern = (cols, rows)
    obj = np.array([[j * square, i * square, 0] for i in range(rows) for j in range(cols)], np.float32)
    objs, imgs, size = [], [], None
    files = sorted(glob.glob(f"{folder}/*.png") + glob.glob(f"{folder}/*.jpg"))
    for f in files:
        g = cv2.imread(f, cv2.IMREAD_GRAYSCALE); size = (g.shape[1], g.shape[0])
        ok, c = cv2.findChessboardCorners(g, pattern, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        if not ok: continue
        c = cv2.cornerSubPix(g, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-4))
        objs.append(obj); imgs.append(c.reshape(-1, 2).astype(np.float32))
    print(f"{len(imgs)} of {len(files)} images with the board found")
    if len(imgs) < 3: print("need at least 3"); return
    rms_old = pnp_rms(objs, imgs, K, d)
    print(f"old calibration on the new images: RMS {rms_old:.3f} px (fx {K[0, 0]:.1f})")

    flags = (cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_PRINCIPAL_POINT | cv2.CALIB_FIX_ASPECT_RATIO
             | cv2.CALIB_FIX_K1 | cv2.CALIB_FIX_K2 | cv2.CALIB_FIX_K3 | cv2.CALIB_FIX_TANGENT_DIST)
    rms_t, K_t, d_t, _, _ = cv2.calibrateCamera(objs, imgs, size, K.copy(), d.copy(), flags=flags)
    scale = (K_t[0, 0] / K[0, 0] - 1) * 100
    print(f"focal length only, everything else kept: fx {K_t[0, 0]:.1f} ({scale:+.2f} %), RMS {rms_t:.3f} px")
    print(f"a distance measured with the old calibration is off by about {-scale:+.2f} % of itself")

    if len(imgs) >= 10:
        rms_n, K_n, d_n, _, _ = cv2.calibrateCamera(objs, imgs, size, None, None)
        allp = np.vstack(imgs); box = [*allp.min(0), *allp.max(0)]
        mean_gap, worst_gap = model_gap(box, K_t, d_t.ravel(), K_n, d_n.ravel())
        pp = np.hypot(K_n[0, 2] - K[0, 2], K_n[1, 2] - K[1, 2])
        print(f"full recalibration on these images: fx {K_n[0, 0]:.1f}, principal point moved {pp:.1f} px, RMS {rms_n:.3f} px")
        print(f"full recalibration and focal-only refit differ by {mean_gap:.2f} px on average, {worst_gap:.2f} px at worst, where the board was")
        print("  under 0.15 px on average: the focal-only refit is enough.  more: the principal point or the distortion moved too; keep the full recalibration.")
    else:
        print("fewer than 10 images: no full recalibration to compare with. Take 15 to 20 and run again.")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), float(sys.argv[5]))
```

On the 20 rendered views of session 0, with the calibration made at 1 m:

```text
20 of 20 images with the board found
old calibration on the new images: RMS 0.046 px (fx 2336.0)
focal length only, everything else kept: fx 2356.9 (+0.89 %), RMS 0.020 px
a distance measured with the old calibration is off by about -0.89 % of itself
full recalibration on these images: fx 2356.5, principal point moved 0.8 px, RMS 0.020 px
full recalibration and focal-only refit differ by 0.05 px on average, 0.16 px at worst, where the board was
  under 0.15 px on average: the focal-only refit is enough.  more: the principal point or the distortion moved too; keep the full recalibration.
```

The refit asks for 0.89 % here against the 0.81 % of the thin lens because the 1 m calibration of this session had landed 1.5 px low on the focal length. The refit corrects that too.

## And the aperture?

On a centered lens, the aperture does not move the image. It sets the depth of field, the brightness and the size of the blur disc for anything out of focus. The geometric question is therefore not the aperture itself but the blur it leaves on the board.

We kept the lens focused at 0.5 m, put the board back at 0.8 to 1.25 m, and blurred each rendered view with the disc the thin lens predicts for each f-number. 10 sessions of 20 views each.

| Aperture | Blur disc | Boards found | Corner error | RMS | Model error, worst |
|---|---|---|---|---|---|
| in focus | 0.0 px | 200 of 200 | 0.026 | 0.030 | 0.20 |
| f/16 | 1.2 px | 200 of 200 | 0.024 | 0.028 | 0.17 |
| f/8 | 2.4 px | 200 of 200 | 0.021 | 0.025 | 0.17 |
| f/5.6 | 3.4 px | 200 of 200 | 0.021 | 0.024 | 0.20 |
| f/4 | 4.7 px | 200 of 200 | 0.021 | 0.023 | 0.24 |
| f/2.8 | 6.7 px | 200 of 200 | 0.022 | 0.025 | 0.30 |
| f/2 | 9.4 px | 200 of 200 | 0.029 | 0.032 | 0.33 |
| f/1.4 | 13.5 px | 200 of 200 | 0.046 | 0.051 | 0.71 |

Medians over 10 sessions, px. "Corner error" is the detected corner against the true one.

Up to a 7 px disc, nothing happened: `cornerSubPix` finds the saddle point of a symmetrically blurred corner as well as a sharp one. At 13.5 px the corners were 0.046 px off and the model 0.7 px, still a tenth of what the refocus cost.

So when the board is soft at the working distance, stop down or leave it soft rather than turn the focus ring.

Real lenses add two things the model does not: a focus shift when stopped down, which is a small refocus, and vignetting when opened wide, which is a lighting problem. Both are worth the check above if the aperture changes between calibration and use.

## What we expected and did not find

- **That the reprojection error would show the refocus.** It rose from 0.028 to 0.042 px. The solved poses took the scale change; the board just came out a little nearer.
- **That the refit would need several views.** One was as good as five, and as good as a full recalibration. The focal length is well pinned by a single tilted view once nothing else is free.
- **That blur would hurt before it did.** A 6.7 px disc left the corner error at 0.022 px. Blur was the wrong thing to worry about.

## What to do

- Calibrate at the focus setting the camera will use. If the board is out of focus there, stop down or take the blur, up to about 10 px of disc.
- After any turn of the focus ring, take one tilted view of a board and refit the focal length with the flags above, or take 15 to 20 and run the check. Save the result as a new calibration; do not edit the old file by the thin-lens percentage, which is right in size and not in value.
- If the check reports more than 0.15 px of disagreement where the board was, or the principal point moved by more than a few px, keep the full recalibration.
- Changing the aperture alone is not a reason to recalibrate. Changing it by a lot, on a lens that shifts focus when stopped down, is a reason to run the check.
- Lock both rings once the calibration is made, and note the settings in the calibration file.

## What this test is not

- **Simulation.** Rendered images, flat board, even light, no glare. The refocus is a thin lens moved as a unit, which changes exactly one number. An internal-focus lens changes the focal length by a different amount, can change its distortion a little, and can move the principal point; our principal-point case is a stand-in for that, not a measurement of it.
- **One lens, one field of view.** 8 mm on 3.45 µm pixels, a 31° field. Longer lenses change more per focus step, as the table shows; wider ones change less and carry more distortion that a refocus might also touch.
- **Blur as a uniform disc.** Real defocus is softer at the edge and not round off axis. The corner error under blur is a best case; the finding that it is small next to the refocus error should survive.
- **Twenty sessions, ten for the aperture and the principal-point case.** Enough to see 6 px against 0.4 px. Not enough to rank 0.41 against 0.42.

The scripts and the saved results are in our repository under `docs/content/experiments/refocus/`.

## Common problems

| Symptom | Likely cause | What to do |
|---|---|---|
| Distances from a single view are a constant fraction off | Focus changed since calibration | Refit the focal length from one view, or recalibrate |
| Stereo depth scaled by a constant factor after a lens adjustment | Both cameras refocused | Recalibrate the pair; the baseline is found again from the new intrinsics |
| Low RMS, wrong measurements | The poses absorbed a focal-length change | Run the check; do not read the RMS as proof of a valid calibration |
| The refit and the full recalibration disagree | The principal point or the distortion moved too | Keep the full recalibration |
| Board out of focus at the working distance | Depth of field too small | Stop down before you refocus; blur to 10 px cost little here |
| Calibration drifts with no ring touched | Focus by motor or temperature | Lock the lens, or refit the focal length as part of the routine |

## Next steps

- [How do you calibrate a camera with OpenCV?](/calibacademy/opencv-camera-calibration/) for the full procedure the refit starts from.
- [Which OpenCV distortion model should you use?](/calibacademy/opencv-distortion-model/) for what the fixed terms mean.
- [What does the reprojection error tell you?](/calibacademy/reprojection-error/) for why the RMS stayed low here.
- A [checkerboard](/targets/checkerboard-aluminum/) or [ChArUco board](/targets/charuco-aluminum/) sized for the working distance; the [target size guide](/calibacademy/calibration-target-size/) says which.
