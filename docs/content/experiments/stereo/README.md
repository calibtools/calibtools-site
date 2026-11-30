# Stereo camera calibration: what matters?

Scripts and saved results behind `src/content/guides/stereo-camera-calibration.md`.
`src/lib/stereoGuide.test.ts` recomputes every number in the guide from the files in `results/`.

| File | What it does | Result file |
|---|---|---|
| `lab.py` | Two cameras with known lenses and a known baseline (120 mm, 1.5° toe-in), the ChArUco board, the renderer (every pixel traced through the true lens), the kinds of pair, and the error measures: baseline and angle error, depth error at 1 m and 3 m over a grid of points. numpy, scipy and OpenCV only. | |
| `pool.py` | Renders and detects 300 spread pairs, 60 pairs with the board in the middle, 200 pairs with the board partly out of frame, 100 pairs at one distance, and 100 single-camera views per camera; for 200 of the spread pairs also the right image with the board moved 1 mm and 3 mm. Keeps corners, IDs and poses, not the images. Writes the first 20 spread pairs to `/tmp/stereo-session/` for `check_stereo.py`. About 3 minutes. | `results/pool.npz`, `results/pool_summary.json` |
| `run.py` | 20 sessions for each of 12 conditions: 5, 10, 20 and 40 pairs; intrinsics fixed from the pairs or from a separate session; board in the middle, partly out of frame, at one distance; square size 1 % too large; board moved 1 mm and 3 mm between exposures. 60 spread pairs are held out for the rectified-row check. About 4 minutes. | `results/sessions.json` |
| `check_stereo.py` | The script printed in the guide: calibrate a pair from a folder of `left_NN.png` / `right_NN.png`, rectified-row check, ten random halves. | `results/check_stereo_20.txt`, `results/check_stereo_8.txt` |
| `extra.py` | Corner positions per kind of pair, the true angle and field of view, mm per pixel of disparity, and the true error of the calibrations `check_stereo.py` makes. | `results/extra.json` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python pool.py
    python run.py
    python check_stereo.py /tmp/stereo-session > results/check_stereo_20.txt
    mkdir /tmp/stereo8 && cp /tmp/stereo-session/*_0[0-7].png /tmp/stereo8/
    python check_stereo.py /tmp/stereo8 > results/check_stereo_8.txt
    python extra.py

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
