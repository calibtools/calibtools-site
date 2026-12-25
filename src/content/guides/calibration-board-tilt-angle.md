---
title: "How much tilt does a calibration board need?"
description: "We calibrated a rendered camera from boards tilted 0 to 70°. Flat views let the focal length drift by up to 130 %; 15 to 60° gave a lens model within 0.8 px."
date: 2026-12-02
updated: 2026-12-02
readingTime: "8 min"
keyRule: "Tilt the board 15 to 45° in most views, about both axes. Views under 5° cannot separate the focal length from the distance: twenty of them put the focal length anywhere from 1462 to 3465 px, with the lowest RMS of the whole test. Two tilted views among twenty flat ones pin the focal length; six bring the lens model under 1 px. Past 60° the corners get worse and so does the model."
related: ["how-many-calibration-images", "opencv-camera-calibration", "reprojection-error", "how-still-calibration-board", "calibration-target-size", "corner-detection-troubleshooting", "opencv-distortion-model", "recalibrate-after-refocusing", "calibration-working-distance"]
products: ["charuco-aluminum"]
sampleFiles: []
faq:
  - q: "How much should I tilt the calibration board?"
    a: "In our rendered sessions, 20 views tilted 15 to 30°, 30 to 45° or 45 to 60° all gave a lens model within 0.7 to 0.8 px at the worst point of the image, and 20 views mixed over 5 to 45° gave 0.5 px. Views under 5° gave 15 px; views at 60 to 70° gave 3 px. Aim for 15 to 45°, and vary it."
  - q: "What happens if the board faces the camera in every image?"
    a: "The focal length is not pinned down. A flat board looks the same when the focal length and the distance grow together. Twenty flat views in our test put the focal length anywhere from 1462 to 3465 px against a true 1500, and the lens model was off by 15 to 60 px at the image corners. The RMS was 0.089 px, the lowest of the whole test."
  - q: "How many tilted images do I need among flat ones?"
    a: "Two. With 2 views tilted 15 to 30° among 18 flat ones, the middle sessions put the focal length within 3 px of the truth and the worst model error fell from 60 px to 1.1 px. Six tilted views brought it to 0.8 px, and 12 to 0.6 px, the same as 20 tilted views."
  - q: "Can the board be tilted too far?"
    a: "Yes. At 60 to 70° our detector lost one view in six, the corners it did find were 0.20 px off instead of 0.07, and the lens model was 3.2 px wrong at the worst point, five times the 15 to 30° band. The far edge of the board shrinks until the squares are a few pixels wide."
  - q: "Does the reprojection error show that the board was too flat?"
    a: "No, it shows the opposite. Flat views gave the lowest RMS of the test, 0.089 px, with the worst lens model. The RMS rose with tilt, to 0.27 px at 60 to 70°, because foreshortened corners are harder to locate. Check the tilt of your images directly; the script in this guide prints it."
---

We rendered a ChArUco board in front of a camera with a known lens, kept the views in bands of tilt from 0 to 70°, calibrated from 20 views of each band, and compared each result with the truth. Twenty sessions per band. Then we mixed flat and tilted views to see how many tilted ones it takes.

![Reprojection error beside the worst lens-model error for six bands of tilt. The RMS bars grow from 0.089 to 0.274 px with tilt; the lens-model bars start at 14.86 px under 5°, drop to 0.66 px at 15 to 30°, and rise to 3.17 px at 60 to 70°.](../../assets/guides/board-tilt-rms-vs-model-error.svg)

The left bars are what the calibration report shows. They point the wrong way: the flattest views have the lowest RMS and the worst camera. The right bars are how wrong the camera model is, which no report shows.

All of this is simulation with one camera and one board. The last section says what that leaves out.

## The short answer

Tilt the board 15 to 45° in most of your views. In our test, 20 views tilted 15 to 30°, 30 to 45° or 45 to 60° all gave a lens model within 0.7 to 0.8 px at the worst point of the image, and the focal length within 1 px of the truth. Mixing tilts from 5 to 45° did a little better, 0.5 px.

Views under 5° are the problem. Twenty of them put the focal length anywhere from 1462 to 3465 px against a true 1500. The lens model was 15 px wrong at the median session and far worse in the tail. Sixty flat views were still 4 px wrong.

You do not need many tilted views to fix this. Two views tilted 15 to 30° among eighteen flat ones brought the focal length within 3 px and the worst model error to 1.1 px. Six brought it under 1 px.

Past 60° the trend turns. Corners on the far edge of the board are foreshortened into a few pixels, the detector drops one view in six, and the model error rises to 3 px.

## The test

- **Camera.** 1280 × 960 px, focal length 1500 px, one radial distortion term (k1 = −0.12). The same camera as in the [image-count guide](/calibacademy/how-many-calibration-images/).
- **Board.** A 10 × 7 ChArUco board, 30 mm squares, 22 mm markers, DICT_6X6_250. In the shop it is the [ChArUco board](/targets/charuco-aluminum/).
- **Images.** Every pixel is traced through the true lens onto the board, 0.8 px blur and 2 gray levels of noise are added. Corners come from OpenCV's `CharucoDetector`.
- **Views.** Six bands of tilt about a random axis in the board plane: 0 to 5°, 5 to 15°, 15 to 30°, 30 to 45°, 45 to 60° and 60 to 70°. 150 views per band, the whole board in the image, its long side 28 to 50 % of the image width, anywhere in the frame. One more band of 150 views tilted 20 to 40° about the vertical image axis only.
- **Sessions.** For each band, 20 sessions draw 20 views at random from the first 120 of that band and run `calibrateCamera` with default flags. The last 30 views of the 5 to 15°, 15 to 30° and 30 to 45° bands are never drawn; they are the held-out set.

Because the true camera is known, we can measure what a real session cannot: where the true lens and the solved lens put the same ray, across the whole image, after rotating one camera to best match the other. mrcal calls this [model differencing](https://mrcal.secretsauce.net/differencing.html).

The numbers below are medians over the 20 sessions. "Corner error" is the median RMS distance between detected and true corners over the band's views. "Worse than 1 px" counts sessions whose worst-point error was above 1 px.

"Focal length, middle sessions" is the 6th to the 15th of the 20 values; the true value is 1500.

## The numbers

| Tilt | RMS (px) | Corner error (px) | Model error, mean (px) | Model error, worst (px) | Worse than 1 px | Focal length, middle sessions |
|---|---|---|---|---|---|---|
| 0 to 5° | 0.089 | 0.07 | 8.44 | 14.86 | 18 of 20 | 1500 to 1636 |
| 5 to 15° | 0.096 | 0.08 | 0.77 | 1.55 | 14 of 20 | 1500 to 1503 |
| 15 to 30° | 0.096 | 0.08 | 0.25 | 0.66 | 3 of 20 | 1499 to 1500 |
| 30 to 45° | 0.123 | 0.10 | 0.24 | 0.73 | 6 of 20 | 1500 to 1501 |
| 45 to 60° | 0.171 | 0.13 | 0.26 | 0.76 | 5 of 20 | 1499 to 1500 |
| 60 to 70° | 0.274 | 0.20 | 0.99 | 3.17 | 19 of 20 | 1501 to 1506 |
| 5 to 45°, mixed | 0.108 | — | 0.18 | 0.50 | 4 of 20 | 1499 to 1500 |

Read the second column against the fifth. The RMS climbs with tilt, from 0.089 to 0.274 px, because a foreshortened corner is harder to locate: the corner error climbs with it, from 0.07 to 0.20 px.

The lens model does the opposite until 60°. The band with the best report has the worst camera by a factor of twenty.

The three bands from 15 to 60° are the same within noise: 0.66, 0.73 and 0.76 px. The mixed band is best, at 0.50 px, because its views differ from each other in more ways. The 5 to 15° band is twice as bad as the band above it, and 14 of its 20 sessions were over 1 px.

## Why flat views cannot find the focal length

A board square to the camera projects to a scaled copy of itself. Move it twice as far away and double the focal length, and the image does not change. One flat view cannot tell the two apart, and twenty flat views in different places barely help, because each carries the same ambiguity.

What breaks it is perspective: a tilted board's near edge is larger in the image than its far edge, and the ratio depends on the distance alone, not on the focal length. At 20° the two edges of our 300 mm board differ by about 10 % in size. Under 5°, by about 1 %, which the corner noise swallows.

| Images, all under 5° | Flags | RMS (px) | Model error, worst (px) | Focal length, middle sessions | Focal length, all sessions |
|---|---|---|---|---|---|
| 20 | default | 0.089 | 14.86 | 1500 to 1636 | 1462 to 3465 |
| 60 | default | 0.091 | 4.27 | 1496 to 1510 | 1487 to 1701 |
| 20 | k3 and tangential fixed | 0.089 | 9.45 | 1488 to 1586 | 1462 to 1808 |

Sixty flat views narrow the focal length but do not fix it; the tail still reaches 1701. Fixing k3 and the tangential terms, which helped with few images in the [image-count guide](/calibacademy/how-many-calibration-images/), does nothing here: the missing information is not about distortion.

The flat result also swings between draws. Another 20 sessions from the same pool, drawn for the next table, had a median worst error of 60 px and a focal length as high as 4434. A calibration from flat views is not merely imprecise; it is unpredictable.

## How many tilted views it takes

Twenty views, of which the first k are tilted 15 to 30° and the rest are under 5°:

| Tilted images, of 20 | Model error, worst (px) | Worse than 1 px | Focal length, middle sessions | Focal length, all sessions |
|---|---|---|---|---|
| 0 | 60.35 | 20 of 20 | 1523 to 1721 | 1468 to 4434 |
| 1 | 3.24 | 17 of 20 | 1496 to 1506 | 1478 to 2268 |
| 2 | 1.06 | 11 of 20 | 1497 to 1500 | 1483 to 1504 |
| 3 | 1.04 | 11 of 20 | 1497 to 1500 | 1492 to 1504 |
| 4 | 1.20 | 13 of 20 | 1498 to 1502 | 1494 to 1505 |
| 6 | 0.79 | 7 of 20 | 1499 to 1500 | 1497 to 1503 |
| 8 | 0.86 | 5 of 20 | 1499 to 1501 | 1496 to 1506 |
| 12 | 0.62 | 4 of 20 | 1499 to 1501 | 1495 to 1502 |
| 20 | 0.62 | 6 of 20 | 1499 to 1500 | 1498 to 1501 |

One tilted view cuts the worst error from 60 px to 3 px and brings the middle sessions within 6 px of the true focal length. Two tilted views bring the worst session within 17 px. From six tilted views on the result is within noise of twenty.

The flat views are not wasted once the focal length is pinned: they still carry the distortion information from wherever they sit in the frame. But they cannot do the pinning. If a session has to include flat views, for a fixture that only allows them, say, add a handful of tilted ones.

## Tilt about both axes

The band tilted 20 to 40° about the vertical image axis only, so the board is always foreshortened left to right and never top to bottom, gave a worst model error of 1.07 px against 0.66 px for the same tilts about random axes; 12 of 20 sessions were over 1 px against 3 of 20.

One session's focal length ran to 1539.

Tilting about one axis constrains the camera less than tilting about two. Lean the board left and right in some views and toward and away from the camera in others.

## Where the steep views go wrong

At 60 to 70° the detector gave up on 33 of 183 poses, and the views it did read had a corner error of 0.20 px, with the worst corner 3.8 px off.

The far edge of a board at 65° is foreshortened to 42 % of its square-on width; squares of 36 px become 15, and each marker bit inside them about a pixel and a half.

The model error at 60 to 70° was 3.17 px, five times the 15 to 30° band. Nineteen of twenty sessions were over 1 px. Steep views add little that 45° views did not give, and they bring bad corners with them.

The [detection guide](/calibacademy/corner-detection-troubleshooting/) has the pixel counts a marker needs.

## A check you can run

The calibration itself tells you how tilted each board was: the rotation it solves for each view. The script below calibrates a folder of ChArUco images, prints the tilt of every view, counts the flat ones, and compares the focal length of ten random halves.

Edit the board line for yours. It needs numpy and opencv-contrib-python 4.7 or later. The halves check is explained in the [image-count guide](/calibacademy/how-many-calibration-images/).

```python
import sys, glob, numpy as np, cv2
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float32)

views = []
for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    if ci is not None and len(ci) >= 6:
        views.append((f.rsplit("/", 1)[-1], obj_all[ci.ravel()], cc.reshape(-1, 2).astype(np.float32)))
size = img.shape[1], img.shape[0]
print(f"{len(views)} images with corners")

def calibrate(subset):
    rms, K, d, rvecs, _ = cv2.calibrateCamera([views[i][1] for i in subset], [views[i][2] for i in subset], size, None, None)
    return rms, K, d, rvecs

rms, K, d, rvecs = calibrate(range(len(views)))
print(f"all images: RMS {rms:.3f} px, fx {K[0,0]:.1f}, fy {K[1,1]:.1f}")

tilts = []
for (name, _, _), r in zip(views, rvecs):
    R, _ = cv2.Rodrigues(r)
    tilt = np.degrees(np.arccos(abs(R[2, 2])))          # angle between the board normal and the camera axis
    tilts.append(tilt)
tilts = np.array(tilts)
print(f"tilt per image: min {tilts.min():.0f}, median {np.median(tilts):.0f}, max {tilts.max():.0f} degrees")
print(f"images under 10 degrees: {int((tilts < 10).sum())}, 10 to 50 degrees: {int(((tilts >= 10) & (tilts <= 50)).sum())}, over 50 degrees: {int((tilts > 50).sum())}")

rng = np.random.default_rng(0)
fx = []
for _ in range(10):
    half = rng.choice(len(views), len(views) // 2, replace=False)
    _, Kh, _, _ = calibrate(half)
    fx.append(Kh[0, 0])
print(f"10 random halves: fx {min(fx):.1f} to {max(fx):.1f}")
if (tilts >= 10).sum() < 10:
    print("Fewer than ten images are tilted 10 degrees or more. The focal length is not pinned down; retake with the board tilted 15 to 45 degrees.")
else:
    print("Enough tilted images. If the halves still disagree on fx by more than you can accept, add views in the parts of the image the board has not reached.")
```

On 24 of our rendered views tilted 15 to 30° it printed:

```text
24 images with corners
all images: RMS 0.106 px, fx 1498.0, fy 1498.0
tilt per image: min 16, median 24, max 29 degrees
images under 10 degrees: 0, 10 to 50 degrees: 24, over 50 degrees: 0
10 random halves: fx 1497.5 to 1500.3
Enough tilted images. If the halves still disagree on fx by more than you can accept, add views in the parts of the image the board has not reached.
```

On 24 views under 5°:

```text
24 images with corners
all images: RMS 0.091 px, fx 1684.7, fy 1684.7
tilt per image: min 0, median 3, max 5 degrees
images under 10 degrees: 24, 10 to 50 degrees: 0, over 50 degrees: 0
10 random halves: fx 1439.5 to 1720.5
Fewer than ten images are tilted 10 degrees or more. The focal length is not pinned down; retake with the board tilted 15 to 45 degrees.
```

The flat set has the better RMS and a focal length 12 % too long. The halves give it away: they disagree by 280 px. The tilted set's halves agree to within 3 px.

One caution on the tilt it prints: with flat views the solved rotation is as uncertain as the rest, so a flat set can print a few degrees more or less than the truth. Under 10° in the printout means under 10° in the world, give or take a few degrees, and that is enough to act on.

## What we expected and did not find

- **That more tilt would always be better.** It was not. 15 to 30°, 30 to 45° and 45 to 60° were the same within noise, and 60 to 70° was five times worse.
- **That the RMS would be worst for the flat views.** It was best for them, 0.089 px, and rose with tilt to 0.274 px. The report rewards the views that tell the solver the least.
- **That sixty flat views would be enough.** They were still 4 px wrong, with one session at a focal length of 1701.

## What to do

- Tilt the board 15 to 45° in most views, about both axes, and vary it from view to view. The [camera calibration guide](/calibacademy/opencv-camera-calibration/) has the view plan.
- If some views have to be flat, make sure at least six are not.
- Stop short of 60°. If the far squares look small on screen, they are.
- Run the script above. If it reports fewer than ten tilted images, or the halves disagree on the focal length by more than you can accept, retake.
- Do not read a low RMS as a good sign. Here it was the sign of a flat board.

## What this test is not

- **Simulation.** Rendered images, one lens, flat board, even light, infinite depth of field. A real board tilted 45° at close range runs out of focus at one edge; the far edge is also darker and smaller. The steep bands are kinder here than in a real session.
- **One lens, a simple one.** The true distortion has a single radial term. A wide-angle lens with strong higher-order terms may ask for more views at the frame edges rather than more tilt.
- **One board and one detector.** A 10 × 7 ChArUco board at 28 to 50 % of the image width. A board that fills more of the frame carries more perspective per view and may do better at small tilts; a finer pattern will fail earlier at steep ones.
- **Twenty sessions per band.** Enough to see 15 px against 0.7 px. Not enough to rank 0.66 against 0.73.

The scripts and the saved results are in our repository under `docs/content/experiments/board-tilt/`.
