# Does temperature change camera calibration?

Scripts and saved results behind `src/content/guides/temperature-calibration-drift.md`.
`src/lib/temperatureGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` holds the camera (an 8 mm lens on 3.45 µm pixels, 1280 × 960, 2337.5 px of focal length, one radial term),
with the focal length scaled and the principal point shifted to stand for a temperature change, the 11 × 8 checkerboard
with an optional true size larger than its object points, the pixel-by-pixel renderer, the detector, the calibration
with the focal-length-only flags, the pose check and the model comparison. It stands on its own.

| File | What it does | Result file |
|---|---|---|
| `arithmetic.py` | Expansion table: seven materials per 10 K, on a 400 mm board and on a distance of 1 m; the aluminum-barrel floor on the focal length. Instant. | `results/arithmetic.json`, `results/arithmetic.txt` |
| `drift.py` | 20 sessions: calibrate from 20 views, then the camera drifts (focal length +0.05 to +1 %, principal point moved 2.5 px, or both), 12 views each; the old calibration as it is, a focal-only refit from 3 views, a recalibration from 12. About 4 minutes. | `results/drift.json`, `results/drift.log` |
| `board.py` | The board truly larger than its file says by 0, 0.05, 0.2 and 1 %; 10 sessions of 20 views each. About 1 minute. | `results/board.json`, `results/board.log` |
| `warmup.py` | Camera and board fixed, one frame a minute for an hour while the focal length rises 0.3 % and the principal point moves 1.8 px (time constant 12 min), and a steady run with nothing drifting. Frames to `/tmp/temperature/warmup/` and `/tmp/temperature/steady/`. About 30 s. | `results/warmup.json` |
| `warmup_check.py` | The script printed in the guide: scale and shift of each frame against the first, the scatter, when the scale settled. | `results/warmup_check.txt`, `results/warmup_check_steady.txt` |
| `summary.py` | Prints the tables of the guide. | `results/summary.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python arithmetic.py > results/arithmetic.txt
    python drift.py > results/drift.log
    python board.py > results/board.log
    python warmup.py
    python warmup_check.py /tmp/temperature/warmup 10 7 > results/warmup_check.txt
    python warmup_check.py /tmp/temperature/steady 10 7 > results/warmup_check_steady.txt
    python summary.py > results/summary.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
