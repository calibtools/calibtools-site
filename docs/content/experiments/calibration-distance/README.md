# Must you calibrate at the working distance?

Scripts and saved results behind `src/content/guides/calibration-working-distance.md`.
`src/lib/workingDistanceGuide.test.ts` recomputes every number in the guide from the files in `results/`.

The camera, board, renderer, detector and model comparison are imported from `../image-count/lab.py`
(1280 × 960, 1500 px of focal length, k1 −0.12; a 10 × 7 ChArUco board with 30 mm squares and 22 mm markers,
DICT_6X6_250, rendered pixel by pixel through the true lens).

| File | What it does | Result file |
|---|---|---|
| `arithmetic.py` | Square, marker and pixels per marker bit against distance for this camera and board. Instant. | `results/arithmetic.json` |
| `pool.py` | Renders and detects the board, whole in the frame and tilted 10 to 40°, in bands of distance (0.45 to 0.65, 0.7 to 1.25, 0.95 to 1.05, 1.4 to 2, 2.2 to 2.8 m), the far band kept within 8 % of the image center, and the mid and near bands through 1.5, 2 and 3 px of blur. Keeps corners, ids and poses, not the images; writes 20 near and 20 far images to `/tmp/calibration-distance/` for the check script. About 3.5 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions per case: 20 views from one band (10 and 40 for some), `cv2.calibrateCamera`, the model compared with the true camera over the whole image, and `cv2.solvePnP` on 30 held-out views in each of the near, mid and far bands (pose RMS, solved distance against the true one, position error of the board center). About 4 minutes. | `results/sessions.json`, `results/run.log` |
| `distance_check.py` | The script printed in the guide: calibrate from two folders, compare the models, apply each to the other's views. | `results/distance_check.txt`, `results/distance_check_reverse.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python arithmetic.py
    python pool.py > results/pool.log
    python run.py > results/run.log
    python distance_check.py /tmp/calibration-distance/near /tmp/calibration-distance/far > results/distance_check.txt
    python distance_check.py /tmp/calibration-distance/far /tmp/calibration-distance/near > results/distance_check_reverse.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
