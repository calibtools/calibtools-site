# ChArUco corners: refine with cornerSubPix?

Scripts and saved results behind `src/content/guides/charuco-corner-refinement.md`.
`src/lib/charucoRefineGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` is self-contained: the camera and poses of `../defocus/lab.py` (1280 × 960, 1500 px of focal length, k1 −0.12;
10 × 7 boards of 30 mm squares with a one-square white margin, whole in the frame, tilted 10 to 40°), four ChArUco boards
from DICT_6X6_250 with 15, 18, 22 and 25 mm markers (0.50, 0.60, 0.73 and 0.83 of a square) and a plain checkerboard,
rendered pixel by pixel through the true lens with 3 × 3 samples per pixel, then 0.8 px of sensor blur and 2 gray levels
of noise, with an optional uniform defocus disc. Point sampling (one ray per pixel, as `../defocus/lab.py` does) leaves an
aliased edge whose position error changes from pose to pose by 0.1 to 0.2 px; that is why this folder has its own renderer
and why its sharp corner errors are lower than the defocus guide's.

Readers, all starting from `cv2.aruco.CharucoDetector`: `default`; `accurate` (cornerRefinementMinAccuracy 0.001,
40 iterations); `default+subpix5/11/21` (a second `cornerSubPix` on the raw image, window half-size 2, 5, 10, to 0.001 px);
`masked+subpix11/21` (every detected marker filled white, grown by 1.5 px, then the same pass); `masked3+subpix21` (grown by
3 px). For the checkerboard: `checker-sb` (`findChessboardCornersSB`, NORMALIZE | EXHAUSTIVE | ACCURACY), `checker-legacy11`
and `checker-legacy21` (`findChessboardCorners` + `cornerSubPix`).

The window rule of the detector (half-size = distance to the nearest detected marker corner − 2 px, clamped to 1..10,
stopping at cornerRefinementMinAccuracy) was read from `modules/objdetect/src/aruco/charuco_detector.cpp` of OpenCV 4.x
on 2026-12-30; the contrib `aruco/src/charuco.cpp` of 4.5.5 has the same rule.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | 100 poses at 0.7 to 1.25 m (41 px squares in the median) behind discs of 0, 3 and 5 px, and 60 poses at 0.45 to 0.65 m (76 px) behind 0 and 10 px; every board rendered at every pose and read by every reader. Keeps corners and ids, not the images; writes 20 sharp images of the 22 mm board to `/tmp/charuco-refine/` for the check script. About 16 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions of 20 views per band, disc, board and reader that read at least 20 views, the same draws for every reader; `cv2.calibrateCamera`, then the model compared with the true camera over the whole image. About 17 minutes. | `results/sessions.json`, `results/run.log` |
| `refine_check.py` | The script printed in the guide: detector corners, markers painted out, `cornerSubPix` in 21 × 21, how far the corners moved, both calibrations and the gap between the two models. | `results/refine_check.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python pool.py > results/pool.log
    python run.py > results/run.log
    python refine_check.py /tmp/charuco-refine 10 7 30 22 DICT_6X6_250 > results/refine_check.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
