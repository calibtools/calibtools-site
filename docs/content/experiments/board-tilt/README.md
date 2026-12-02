# How much tilt does a calibration board need?

Scripts and saved results behind `src/content/guides/calibration-board-tilt-angle.md`.
`src/lib/boardTiltGuide.test.ts` recomputes every number in the guide from the files in `results/`.

The camera, board, renderer and model comparison are imported from `../image-count/lab.py`.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | Renders and detects 150 views in each of six bands of tilt (0 to 5, 5 to 15, 15 to 30, 30 to 45, 45 to 60, 60 to 70 degrees) about a random axis, plus 150 views tilted 20 to 40 degrees about the vertical image axis only; keeps corners, IDs and poses, not the images. Writes the first 24 views of the 15 to 30 and 0 to 5 bands to `/tmp/board-tilt-session/` and `/tmp/board-tilt-session-flat/` for `tilt_check.py`. About 2 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions of 20 views from each band; 60 views from the 0 to 5 and 5 to 15 bands; 20 views mixed over 5 to 45 degrees; 20 flat views with `CALIB_FIX_K3 \| CALIB_ZERO_TANGENT_DIST`. The last 30 views of the 5 to 15, 15 to 30 and 30 to 45 bands are held out for the check. About 2 minutes. | `results/sessions.json`, `results/run.log` |
| `extra.py` | 20 views of which 0, 1, 2, 3, 4, 6, 8, 12 or 20 are tilted 15 to 30 degrees and the rest under 5; 20 sessions each. About 1 minute. | `results/mix.json` |
| `tilt_check.py` | The script printed in the guide: calibrate a folder, print the tilt of every view, count the flat ones, compare the focal length of ten random halves. | `results/tilt_check_tilted.txt`, `results/tilt_check_flat.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python pool.py
    python run.py
    python extra.py
    python tilt_check.py /tmp/board-tilt-session > results/tilt_check_tilted.txt
    python tilt_check.py /tmp/board-tilt-session-flat > results/tilt_check_flat.txt

Run the scripts from this folder without `-I`, so that they find `lab.py` next door.

All of it is simulation. No real camera images are in this folder.
