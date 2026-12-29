# Out of focus: checkerboard or ChArUco?

Scripts and saved results behind `src/content/guides/checkerboard-vs-charuco-out-of-focus.md`.
`src/lib/defocusGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` is self-contained: a 1280 × 960 camera with 1500 px of focal length and k1 −0.12 (the camera of
`../image-count/lab.py`), three 10 × 7 boards of 30 mm squares with a one-square white margin (a plain checkerboard,
a ChArUco board with 22 mm markers from DICT_6X6_250, the same from DICT_4X4_100), rendered pixel by pixel through
the true lens, then blurred by a uniform defocus disc of chosen diameter, 0.8 px of sensor blur and 2 gray levels of
noise. Five readers: `cv2.aruco.CharucoDetector` default and tuned (tryRefineMarkers, errorCorrectionRate 1.0,
adaptiveThreshWinSizeMax 73, perspectiveRemovePixelPerCell 8 with margin 0.3, polygonalApproxAccuracyRate 0.05),
`cv2.findChessboardCornersSB` (NORMALIZE_IMAGE | EXHAUSTIVE | ACCURACY) and `cv2.findChessboardCorners`
(ADAPTIVE_THRESH | NORMALIZE_IMAGE) with `cornerSubPix` in an 11 × 11 window.

| File | What it does | Result file |
|---|---|---|
| `arithmetic.py` | Defocus disc in pixels for 6 to 25 mm lenses on 3.45 µm pixels at f/2.8 and f/8, focused at 1 m with the board at 0.5 m and focused at 2 m with the board at 0.8 m; pixel sizes of the boards. Instant. | `results/arithmetic.json` |
| `pool.py` | 100 poses at 0.7 to 1.25 m and 60 at 0.45 to 0.65 m (whole board, tilted 10 to 40°, anywhere in the frame); every board rendered at every pose behind discs of 0, 3, 5, 7, 10, 14, 20 and 28 px (near band 0, 10, 20, 28, 40) and read by every reader. Keeps corners and ids, not the images; writes 20 checkerboard and 20 ChArUco images behind a 10 px disc to `/tmp/defocus/` for the check script (the guide shows the first 8). About 10 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions of 20 views per band, disc and reader that read at least 20 views, the same draws for every reader; `cv2.calibrateCamera`, then the model compared with the true camera over the whole image. About 2 minutes. | `results/sessions.json`, `results/run.log` |
| `as_checker.py` | The 6 × 6 ChArUco board at the mid-band poses read by the two checkerboard readers at 0, 5, 7, 10, 14 and 20 px, with calibrations. About 5 minutes. | `results/as_checker.json`, `results/as_checker.log` |
| `tuned_ablation.py` | Each tuned setting of the ChArUco reader on its own, and all together, at 5 and 7 px on the mid-band poses. About 1 minute. | `results/tuned_ablation.json`, `results/tuned_ablation.log` |
| `blur_check.py` | The script printed in the guide: readers that find the board, edge width from an error-function fit, the inferred disc against the thresholds. | `results/blur_check_charuco.txt`, `results/blur_check_checker.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python arithmetic.py
    python pool.py > results/pool.log
    python run.py > results/run.log
    python as_checker.py > results/as_checker.log
    python tuned_ablation.py > results/tuned_ablation.log
    ls /tmp/defocus/charuco | tail -n +9 | sed 's|^|/tmp/defocus/charuco/|' | xargs rm; ls /tmp/defocus/checker | tail -n +9 | sed 's|^|/tmp/defocus/checker/|' | xargs rm
    python blur_check.py /tmp/defocus/charuco 10 7 30 22 DICT_6X6_250 > results/blur_check_charuco.txt
    python blur_check.py /tmp/defocus/checker 10 7 > results/blur_check_checker.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
