---
title: "Must you calibrate at the working distance?"
description: "No. The lens does not know how far the board is. We calibrated a rendered camera at 0.5, 1 and 1.7 m and measured which calibration held best at each distance."
date: 2026-12-25
updated: 2026-12-25
readingTime: "9 min"
keyRule: "No. A pinhole camera's intrinsics do not depend on how far the board was, so calibrate where the board covers the most pixels and keep the focus where the camera works. In our rendered sessions the calibration from a board 0.45 to 0.65 m away was 0.14 px wrong at its worst pixel and measured distances at 1.7 m to within 0.004 %; the calibration from the same board at 1.4 to 2 m was 3.70 px wrong and measured 0.29 % short, at 1.7 m as much as at 0.5 m. The far board still has to visit the corners of the image: held in the middle it left the model unconstrained there. Out of focus is the one cost of calibrating nearer: a 2 px blur lost 39 % of the views to the marker reader, 3 px nearly all of them, on 43 px squares."
related: ["recalibrate-after-refocusing", "calibration-target-size", "how-many-calibration-images", "calibration-board-tilt-angle", "opencv-camera-calibration", "reprojection-error", "corner-detection-troubleshooting", "temperature-calibration-drift", "checkerboard-vs-charuco-out-of-focus"]
products: ["charuco-aluminum", "checkerboard-aluminum"]
sampleFiles: []
faq:
  - q: "Do I have to calibrate my camera at the distance it will work at?"
    a: "No. The focal length, principal point and distortion of a pinhole camera are the same whatever the board distance; only the focus setting changes them, so keep that where the camera works. In our rendered test the calibration taken with the board 0.45 to 0.65 m away was the most accurate one at every working distance we checked, 0.5, 1 and 1.7 m."
  - q: "Is it better to calibrate with the board close or far away?"
    a: "Close, as long as the whole board stays in the image and the camera stays focused enough to read it. Each square then covers more pixels, the corners come out more precisely, and each view constrains a larger part of the image. In our test the near calibration was 0.14 px wrong at its worst pixel, the mid one 0.60 px and the far one 3.70 px."
  - q: "Should the board distance vary between the calibration images?"
    a: "It helps a little and costs nothing. Views from 0.7 to 1.25 m and views all within 0.95 to 1.05 m gave almost the same result in our test, 0.60 against 0.72 px at the worst pixel; mixing near, mid and far views gave 0.46 px, better than the mid band alone but not as good as the near band alone. Tilt and placement in the frame matter more than distance."
  - q: "What happens when I calibrate at a different distance from the one the camera is focused on?"
    a: "The board is blurred. Calibration tolerates more blur than detection does: on 43 px squares a 1.5 px blur changed nothing, a 2 px blur lost 39 % of the views to the ChArUco marker reader and a 3 px blur lost 98 %. On 75 px squares a 3 px blur lost 3 %. If the board is too blurred to read, stop the aperture down, move the board nearer the focus, or use a larger board; do not refocus."
  - q: "Why was the calibration from the far board wrong even at the far distance?"
    a: "Because the error is in the model, not in the distance. Its 25 px squares gave corners five times noisier than the near board's, and twenty small boards left most of the image uncovered. The result was 0.29 % short on every distance, 10 mm at 1.7 m, with a reprojection error of 0.205 px that looked fine. Forty far views helped, to 2.40 px; twenty near views were better, at 0.14 px."
---

The camera will work with its subject 2 m away, and a board that fits the field at 2 m is small in the image. Or it works at 0.4 m and nobody wants the board filling the frame. Either way the question comes up: does the calibration have to be done at the working distance?

We rendered a ChArUco board through a camera with a known projection at three distances, calibrated from each, and used each calibration on views at all three. We also held the far board in the middle, blurred it as a wrong focus would, and wrote a check against views from the working distance.

![RMS beside the worst model error, six placements. RMS 0.045 to 0.208 px; model error 0.14 px from 0.45 to 0.65 m, 0.60 from 0.7 to 1.25 m, 3.70 from 1.4 to 2 m, 2.40 with 40 far views, 0.46 mixed, over 1000 with the far board mid-frame.](../../assets/guides/working-distance-rms-vs-model-error.svg)

The left bars are what the calibration report shows. The right bars are how far the solved camera is from the true one at the worst pixel, which no report shows.

All of it is simulation with a pinhole camera, one radial term and a fixed focus; the last section says what that leaves out. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the procedure this guide assumes.

## The short answer

- No. The intrinsics of a pinhole camera do not depend on the distance to the board. The near calibration was the best one at every working distance, including 1.7 m.
- Calibrate where the board covers the most pixels while staying whole in the image: large squares give precise corners, and each view holds down a large part of the image.
- Keep the focus where the camera works. A nearer board will be blurred; calibration tolerated 2 px of blur, the marker reader did not. If the board cannot be read, go nearer the focus or use a larger board, and do not refocus.
- A small far board must still visit the corners of the image. Kept in the middle it left the model unconstrained there, and the pose check caught it where the RMS did not.
- Varying the distance within a session changed little. Tilt and placement did more; see the [tilt guide](/calibacademy/calibration-board-tilt-angle/).

## Why distance is not in the model

A pinhole camera maps a direction to a pixel. Its focal length in pixels, principal point and distortion describe that map; a ray from 0.5 m and one from 2 m in the same direction land on the same pixel. The board's distance enters only the pose `cv2.calibrateCamera` solves per view and discards.

What distance changes is the image of the board: how many pixels a square covers, how precisely a corner can be found, and how much of the image one view touches. Those set the quality of the calibration, and they favor the near board.

The one way distance reaches the intrinsics is through focus. Refocusing nearer changes the focal length in pixels, by 0.8 % for an 8 mm lens taken from 1 m to 0.5 m; the [refocusing guide](/calibacademy/recalibrate-after-refocusing/) measures it.

So the focus stays where the camera works, and the board goes where it can be read.

| Board at | Square | Marker | Pixels per marker bit | Board width in the image |
|---|---|---|---|---|
| 0.5 m | 90.0 px | 66.0 px | 8.3 | 70 % |
| 0.75 m | 60.0 px | 44.0 px | 5.5 | 47 % |
| 1 m | 45.0 px | 33.0 px | 4.1 | 35 % |
| 1.5 m | 30.0 px | 22.0 px | 2.8 | 23 % |
| 2 m | 22.5 px | 16.5 px | 2.1 | 18 % |
| 2.5 m | 18.0 px | 13.2 px | 1.6 | 14 % |

The board of the test, 10 × 7 squares of 30 mm with 22 mm markers from a 6 × 6 dictionary, through a 1500 px focal length. A square covers the focal length times the square size over the distance.

```python
f_px, square_mm, marker_mm, bits = 1500.0, 30.0, 22.0, 8      # 6x6 dictionary plus a one-bit border each side
for z_mm in (500, 1000, 2000):
    sq, mk = f_px * square_mm / z_mm, f_px * marker_mm / z_mm
    print(f"{z_mm} mm: square {sq:.1f} px, marker {mk:.1f} px, {mk / bits:.1f} px per bit")
```

## The test

The camera is 1280 × 960 px with a 1500 px focal length and one radial distortion term. The board is a 10 × 7 ChArUco board with 30 mm squares and 22 mm markers, 300 × 210 mm, rendered pixel by pixel through the true camera and found with `cv2.aruco.CharucoDetector`.

The board was placed whole in the image, tilted 10 to 40° about a random axis, anywhere in the frame, in bands of distance: 0.45 to 0.65 m, 0.7 to 1.25 m, 0.95 to 1.05 m, 1.4 to 2 m and 2.2 to 2.8 m. A further band kept the far board within 8 % of the image center.

Each of 20 sessions drew 20 views from one band and calibrated. Each calibration was compared with the true camera over the whole image after the best rotation between them was removed, and used with `cv2.solvePnP` on 30 held-out views in each of the near, mid and far bands.

## The numbers

| Board distance | Square | Corner error | RMS | Model error, worst | Focal length, middle sessions | Solved distance at 1.7 m |
|---|---|---|---|---|---|---|
| 0.45 to 0.65 m | 74.7 px | 0.043 | 0.045 | 0.14 | 1499.9 to 1500.0 | +0.004 % |
| 0.7 to 1.25 m | 43.4 px | 0.082 | 0.096 | 0.60 | 1499.0 to 1499.8 | −0.047 % |
| 0.95 to 1.05 m | 43.0 px | 0.085 | 0.099 | 0.72 | 1498.5 to 1499.8 | −0.036 % |
| 1.4 to 2 m | 24.9 px | 0.211 | 0.205 | 3.70 | 1491.8 to 1500.4 | −0.292 % |
| 1.4 to 2 m, 40 views | 24.9 px | 0.211 | 0.208 | 2.40 | 1495.0 to 1499.8 | −0.130 % |
| Near, mid and far mixed | — | — | 0.140 | 0.46 | 1499.5 to 1500.1 | +0.003 % |
| 2.2 to 2.8 m | 18.8 px | 0.334 | 2.614 | 759.20 | 56 to 1665 | −45.6 % |

Medians over 20 sessions of 20 views unless stated. "Corner error" is the detector's RMS against the true corners in px. "Focal length" spans the middle ten sessions, true value 1500. "Solved distance" is from `cv2.solvePnP` on the held-out far views, against the true one.

The near board won everywhere. Its corners were found to 0.043 px against 0.082 at 1 m and 0.211 at 1.7 m, roughly in proportion to the square size, and each of its views covered a large part of the image. Twenty such views left the model 0.14 px wrong at the worst pixel.

The far board at 1.4 to 2 m was 3.70 px wrong with the same twenty views and the same procedure, and its focal length wandered over 1492 to 1500. Forty views brought it to 2.40 px. The near board with ten views was at 0.24 px.

Varying the distance did little. The band from 0.7 to 1.25 m and the band from 0.95 to 1.05 m came out alike, 0.60 against 0.72 px. Mixing all three bands gave 0.46 px, better than the mid band, worse than the near band on its own.

At 2.2 to 2.8 m the marker reader failed. Only 68 of 400 renders yielded a board at all, with a median of 10 corners each, and the calibrations from them were nonsense: focal lengths from 56 to 1665 px. This time the RMS said so, 2.6 px. Two pixels per marker bit is not enough.

## What it costs at the working distance

The question is not which calibration has the lowest number but which one measures correctly where the camera works. So each calibration was used to solve the pose of held-out views in all three bands, and the solved board center was compared with the true one.

| Calibration from | At 0.5 m | At 1 m | At 1.7 m | Distance error | Held-out RMS at 1.7 m |
|---|---|---|---|---|---|
| 0.45 to 0.65 m | 0.11 mm | 0.22 mm | 0.47 mm | +0.004 % | 0.184 |
| 0.7 to 1.25 m | 0.56 mm | 0.97 mm | 1.65 mm | −0.047 % | 0.184 |
| 1.4 to 2 m | 3.36 mm | 5.97 mm | 10.12 mm | −0.292 % | 0.185 |
| 1.4 to 2 m, 40 views | 2.22 mm | 3.98 mm | 6.71 mm | −0.130 % | 0.184 |
| Near, mid and far mixed | 0.26 mm | 0.48 mm | 0.87 mm | +0.003 % | 0.184 |
| 1.4 to 2 m, board kept in the middle | 12.17 mm | 37.76 mm | 39.31 mm | +0.441 % | 3.263 |

Median position error of the board center over 30 held-out views per band, medians over 20 sessions. "Distance error" is on the far held-out views. The last column is the reprojection RMS of the solved poses on those views.

The calibration from the far board was the worst one at the far distance. Its focal length, a few tenths of a percent low, puts every solved distance 0.29 % short, 10 mm at 1.7 m, and the same fraction at 0.5 m.

Calibrating at the working distance bought nothing: the error is in the model, and the model does not care where the board is.

The near calibration measured the far views to 0.47 mm and 0.004 %. Nothing about 1.7 m was in its twenty views; nothing needed to be.

The held-out RMS cannot tell them apart: 0.184 px for the near calibration, 0.185 for the far one. The detector's noise on 25 px squares is 0.21 px, and a wrong focal length hides in the solved distance. That is the [reprojection error](/calibacademy/reprojection-error/) doing what it always does.

The far board kept in the middle is the case the RMS does catch, once the views come from somewhere else. Its own RMS was 0.207 px and its focal length 1497 to 1506, but it had never seen the outer third of the image, where its model was off by hundreds of pixels.

On held-out views that reached the edges the RMS jumped to 3.3 px and the positions were off by centimeters.

## Out of focus

If the camera is focused at 2 m and the board is brought to 0.6 m, the board is blurred by an amount set by the aperture; the [refocusing guide](/calibacademy/recalibrate-after-refocusing/) has the arithmetic. We rendered the mid and near bands through extra blur and counted what came back.

| Board distance | Blur | Views read | Corners per view | RMS | Model error, worst |
|---|---|---|---|---|---|
| 0.7 to 1.25 m | 0.8 px | 180 of 180 | 54 | 0.096 | 0.60 |
| 0.7 to 1.25 m | 1.5 px | 150 of 158 | 50 | 0.095 | 0.46 |
| 0.7 to 1.25 m | 2 px | 150 of 245 | 34 | 0.103 | 0.65 |
| 0.7 to 1.25 m | 3 px | 9 of 400 | 10 | — | — |
| 0.45 to 0.65 m | 3 px | 150 of 154 | 37 | 0.053 | 0.29 |

Blur is the standard deviation of the Gaussian applied to the rendered image; 0.8 px is the sharp case used everywhere else. "Corners per view" is the median number the detector returned. Calibrations use 20 of the views that were read.

Calibration did not mind the blur. On the views that were read, 1.5 and 2 px of blur gave the same model error as the sharp board, 0.46 and 0.65 px against 0.60, because a blurred corner is still found to a tenth of a pixel when the squares are 43 px.

Detection minded a great deal. At 2 px of blur the marker reader rejected 39 % of the views and returned 34 corners instead of 54 from the ones it kept; at 3 px it read 9 views in 400. The markers of this board are 33 px at 1 m, 4 px per bit, and a 3 px blur smears the bits together.

The near board shrugged it off: 97 % of views read at 3 px of blur, because its markers are 55 px. A blur that stops the detector is cured by larger markers or a larger board, not by refocusing, which would change the camera you are calibrating.

A plain checkerboard has no bits to smear; in the refocusing guide's test one was found through 13.5 px of blur.

## A check you can run

Put the calibration images in one folder and a dozen tilted views of the same board from the working distance in another, and run this. It calibrates from each folder, compares the two camera models over the whole image, and applies each calibration to the other folder's views.

```python
"""Does a calibration taken at one distance hold at another? Calibrate from two folders of ChArUco images and compare.

    python distance_check.py calibration_images/ working_images/ [cols rows square_mm marker_mm dict]

The first folder holds the images you calibrated from, the second images of the same board at the distance the camera
works at (a dozen tilted views are enough). Defaults are our 10 x 7 board with 30 mm squares, 22 mm markers,
DICT_6X6_250. Prints, for each folder, the distances and the calibration it gives on its own; then how far the two
camera models are apart over the whole image, and the reprojection error of each calibration on the other folder's views.
"""
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares

def read_folder(folder, det, obj_all):
    views = []
    for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        cc, ci, _, _ = det.detectBoard(img)
        if ci is not None and len(ci) >= 6:
            views.append((obj_all[ci.ravel()], cc.reshape(-1, 2).astype(np.float32)))
    return views, (img.shape[1], img.shape[0])

def calibrate(views, size):
    rms, K, d, rvecs, tvecs = cv2.calibrateCamera([v[0] for v in views], [v[1] for v in views], size, None, None)
    return rms, K, d, np.array([np.linalg.norm(t) for t in tvecs])

def pnp_rms(views, K, d):
    res = []
    for o, p in views:
        ok, rv, tv = cv2.solvePnP(o, p, K, d)
        q = cv2.projectPoints(o, rv, tv, K, d)[0].reshape(-1, 2)
        res.append(((q - p) ** 2).sum(1))
    return float(np.sqrt(np.concatenate(res).mean()))

def model_gap(size, K_a, d_a, K_b, d_b, step=40):
    """Mean and worst pixel difference between two camera models over the whole image, after the best rotation between them."""
    px = np.array([(x, y) for y in np.arange(step / 2, size[1], step) for x in np.arange(step / 2, size[0], step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2); rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        return (cv2.projectPoints(rays, w, np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def main(folder_a, folder_b, cols=10, rows=7, square=30.0, marker=22.0, dict_name="DICT_6X6_250"):
    board = cv2.aruco.CharucoBoard((cols, rows), square, marker, cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, dict_name)))
    det = cv2.aruco.CharucoDetector(board); obj_all = board.getChessboardCorners().astype(np.float32)
    A, size = read_folder(folder_a, det, obj_all); B, _ = read_folder(folder_b, det, obj_all)
    if len(A) < 6 or len(B) < 6: print(f"need at least 6 readable images in each folder, found {len(A)} and {len(B)}"); return
    ra, Ka, da, za = calibrate(A, size); rb, Kb, db, zb = calibrate(B, size)
    for name, n, rms, K, z in (("calibration folder", len(A), ra, Ka, za), ("working folder", len(B), rb, Kb, zb)):
        print(f"{name}: {n} images, board corner {z.min():.0f} to {z.max():.0f} mm away, RMS {rms:.3f} px, fx {K[0,0]:.1f} fy {K[1,1]:.1f}, c ({K[0,2]:.1f}, {K[1,2]:.1f})")
    mean, worst = model_gap(size, Ka, da, Kb, db)
    print(f"the two camera models differ by {mean:.2f} px on average and {worst:.2f} px at the worst pixel, after the best rotation between them")
    print(f"focal length from the working folder over the calibration folder: {Kb[0,0] / Ka[0,0] * 100 - 100:+.2f} %")
    ab, ba = pnp_rms(B, Ka, da), pnp_rms(A, Kb, db)
    print(f"calibration from the calibration folder, applied to the working folder: RMS {ab:.3f} px (that folder's own calibration: {rb:.3f})")
    print(f"calibration from the working folder, applied to the calibration folder: RMS {ba:.3f} px (that folder's own calibration: {ra:.3f})")
    if ab <= 1.1 * rb: print("the calibration you have explains the working-distance views as well as a calibration from them would: keep it")
    else: print("the calibration you have fits the working-distance views worse than their own calibration: recalibrate, with the board nearer and tilted")
    if abs(Kb[0, 0] / Ka[0, 0] - 1) > 0.005 and ab <= 1.1 * rb:
        print("the focal lengths differ by over 0.5 % while both fit: the focus was probably changed between the folders; calibrate at the working focus")
    print("the folder whose squares cover more pixels usually gives the better model; the gap above says how far the other one is from it")

if __name__ == "__main__":
    a, b, *rest = sys.argv[1:]
    main(a, b, *([int(rest[0]), int(rest[1]), float(rest[2]), float(rest[3])] + rest[4:5] if rest else []))
```

On 20 rendered near views and 20 rendered far views it printed this:

```text
calibration folder: 20 images, board corner 448 to 752 mm away, RMS 0.041 px, fx 1500.0 fy 1500.0, c (640.0, 479.9)
working folder: 20 images, board corner 1334 to 2040 mm away, RMS 0.178 px, fx 1495.0 fy 1494.8, c (644.6, 473.7)
the two camera models differ by 1.30 px on average and 1.78 px at the worst pixel, after the best rotation between them
focal length from the working folder over the calibration folder: -0.33 %
calibration from the calibration folder, applied to the working folder: RMS 0.178 px (that folder's own calibration: 0.178)
calibration from the working folder, applied to the calibration folder: RMS 0.079 px (that folder's own calibration: 0.041)
the calibration you have explains the working-distance views as well as a calibration from them would: keep it
the folder whose squares cover more pixels usually gives the better model; the gap above says how far the other one is from it
```

The near calibration fits the far views exactly as well as their own calibration does, 0.178 px, so there is nothing at the far distance it has missed. The far calibration fits the near views at 0.079 px against their own 0.041: it is the worse model, and the 1.78 px gap is its error.

Run the other way round, the script says to recalibrate nearer.

The script cannot tell a wrong focal length from a wrong distance scale on its own; it reads the focus change off the focal-length ratio when both calibrations fit. A ratio of a percent with low RMS on both sides is a lens that was refocused between the folders.

## What we expected and did not find

- **That calibrating at the working distance would help at the working distance.** It did not. The far calibration was 0.29 % short at 1.7 m, exactly as short as at 0.5 m, because the error lives in the model.
- **That mixing distances would beat any single band.** It beat the mid band, 0.46 against 0.60 px, and lost to the near band on its own, 0.14 px. The near views were doing the work.
- **That blur would spoil the calibration before it spoiled detection.** The reverse. Calibration was unchanged through 2 px; the marker reader gave up between 2 and 3 px on 33 px markers.

## What to do

- Set the focus and aperture the camera will work with, and leave them. Note them in the calibration file.
- Bring the board as near as it can come while staying whole in the image and readable: the long side covering half to three quarters of the image width is a good place. Tilt it 15 to 45° and move it to every part of the frame, corners included.
- If the board blurs at that distance, use a larger board or larger markers rather than refocusing. A checkerboard reads through more blur than a ChArUco board.
- If only a small far board is possible, take more views, forty rather than twenty, and make sure they reach the edges of the image. Expect many times the model error of a near board; in our test forty far views were 2.40 px wrong against 0.14 for twenty near ones.
- Keep more than two pixels per marker bit, and aim for four. The band from 2.8 to 4 px per bit was read every time; at 1.6 to 2.1 the detector returned few corners or none, and a calibration from those views is not a calibration.
- Check the result with a dozen views from the working distance and the script above, not with the RMS of the calibration itself.

## What this test is not

- **Simulation.** Rendered images, a flat board, even light, a pinhole camera with one radial term. A real lens adds focus breathing, field curvature and a point spread function that is not Gaussian; our blur numbers are indicative, our distance numbers are the floor.
- **One camera, one board.** A 1500 px focal length on a 1280 × 960 sensor with a 300 × 210 mm board. Another board size moves every row of the first table; the pixel counts, not the meters, carry over.
- **Fixed focus throughout.** The test keeps the camera's focus constant across distances on purpose. A lens refocused between distances is a different camera; the refocusing guide covers that case.
- **One detector.** `cv2.aruco.CharucoDetector` with default parameters. Its blur tolerance is the marker reader's; a checkerboard detector or tuned parameters move the thresholds.
- **Twenty sessions.** Enough to see 3.70 px against 0.14. Not enough to rank 0.60 against 0.72.

The scripts and the saved results are in our repository under `docs/content/experiments/calibration-distance/`.

## Common problems

| Symptom | Likely cause | What to do |
|---|---|---|
| Distances at the working range come out a constant fraction off, RMS looks fine | A small board gave a focal length a few tenths of a percent wrong | Recalibrate with the board nearer and larger in the image; check with views from the working distance |
| Board not detected when brought nearer | Out of focus at the nearer distance; markers under about 3 px per bit after blur | Larger board or markers, smaller aperture; do not refocus |
| Board detected but only a handful of corners per view | Markers near 2 px per bit | Larger board, nearer board or longer focal length; a calibration from such views is unreliable |
| Good RMS, poses wildly wrong near the image edges | The board never reached the edges | Add views with the board in each corner; the far board must travel the whole frame |
| Calibrated near, measures short or long at the working distance by about 1 % | The lens was refocused between calibration and use | Calibrate at the working focus; see the refocusing guide |
| Two calibrations from different distances disagree by a pixel or two | The one with smaller squares is noisier | Keep the near one; the check script says which fits the other's views |

## Next steps

- [Do you need to recalibrate after refocusing?](/calibacademy/recalibrate-after-refocusing/) for what moving the focus does to the focal length, and the refit when it has been moved.
- [How big should a calibration target be?](/calibacademy/calibration-target-size/) for choosing a board that covers enough pixels at the distance you can use.
- [How much tilt does a calibration board need?](/calibacademy/calibration-board-tilt-angle/) for the other half of placing the board.
- [How many images does camera calibration need?](/calibacademy/how-many-calibration-images/) for what twenty views buy and forty add.
- A [ChArUco board on aluminum](/targets/charuco-aluminum/) at 400 × 300 mm fills the frame at a comfortable distance for most lenses; a [checkerboard](/targets/checkerboard-aluminum/) reads through more blur when the board has to stay far from the focus.
