# Circle-grid center bias: how big is it?

Scripts and saved results behind `src/content/guides/circle-grid-center-bias.md`.
`src/lib/circleGridBiasGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` holds the two lenses (a pinhole and a one-term radial lens, both 1500 px on 1280 × 960), the asymmetric 4 × 11
circle grid at five circle sizes and the checkerboard of the same footprint, the pixel-by-pixel renderer, the detectors,
the geometric centroid of a projected circle, the calibration, the offset correction and the model comparison. It stands
on its own; nothing is imported from the other experiment folders.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | Renders and detects 150 views per lens and pattern, the same 150 poses for every pattern; keeps points, truth, expected centroids, tilt and poses, not the images. About 6 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `bias.py` | The offset itself: every circle binned by its size in the image and the board's tilt, pooled over the five circle sizes, plus the overall numbers per pattern. A few seconds. | `results/bias.json`, `results/bias.log` |
| `run.py` | 20 sessions of 20 views for each lens and pattern, the same draws for every pattern, the last 30 views held out; circle grids raw and with the offset taken out (three rounds). Model error over a grid across the whole image. About 3 minutes. | `results/sessions.json`, `results/run.log` |
| `steep.py` | 60 views of the 30 mm circles tilted 40 to 60° on each lens: the offset they carry and one calibration raw and corrected. About 1 minute. | `results/steep.json`, `results/steep.log` |
| `make_images.py` | Writes 30 views of the 30 mm grid on the standard lens to `/tmp/circle-grid-standard/` for the script below. | — |
| `circle_center_check.py` | The script printed in the guide: calibrate a folder of circle-grid images raw and with the offset taken out, and say how much the camera moved. | `results/circle_center_check_standard.txt` |
| `summary.py` | Prints the tables of the guide. | `results/summary.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python pool.py
    python bias.py
    python run.py
    python steep.py
    python make_images.py
    python circle_center_check.py /tmp/circle-grid-standard 4 11 30 30 > results/circle_center_check_standard.txt
    python summary.py > results/summary.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
