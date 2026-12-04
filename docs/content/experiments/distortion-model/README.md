# Which OpenCV distortion model should you use?

Scripts and saved results behind `src/content/guides/opencv-distortion-model.md`.
`src/lib/distortionModelGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` holds the three lenses (each a radial function of the angle off axis: a one-term polynomial, a division model and an
equisolid-angle fisheye), the board, the renderer, the seven models under test and the model comparison. It stands on its own;
nothing is imported from the other experiment folders.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | Renders and detects 150 views per lens with the board anywhere in the frame, plus 100 views on the wide lens with the board near the middle; keeps corners, IDs and poses, not the images. Writes the first 24 views of each lens to `/tmp/distortion-model-<lens>/` for `model_check.py`. About 1 minute. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions of 20 views for each lens and each of the seven models, the same draws for every model; the last 30 views of each lens are held out. Model error over a grid of pixels out to where the corners reached (whole image, 60° and 75°), also split into bands of angle. About 1 minute. | `results/sessions.json`, `results/run.log` |
| `fisheye_flags.py` | `cv2.fisheye.calibrate` on the fisheye lens with and without `CALIB_RECOMPUTE_EXTRINSIC`, `CALIB_CHECK_COND` and `CALIB_USE_INTRINSIC_GUESS`, several initial guesses, the same 20 draws. About 2 minutes. | `results/fisheye_flags.json`, `results/fisheye_flags.log` |
| `model_check.py` | The script printed in the guide: calibrate a folder three ways, hold out a quarter of the images, report where the models disagree inside the covered area. | `results/model_check_{standard,wide,fisheye}.txt` |
| `summary.py` | Prints the tables of the guide. | — |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python pool.py
    python run.py
    python fisheye_flags.py
    python summary.py
    for l in standard wide fisheye; do python model_check.py /tmp/distortion-model-$l > results/model_check_$l.txt; done

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
