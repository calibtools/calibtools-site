# cornerSubPix: how big should the window be?

Scripts and saved results behind `src/content/guides/cornersubpix-window-size.md`.
`src/lib/subpixWindowGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` is self-contained: the renderer, camera, board and poses of `../charuco-refine/lab.py` (1280 × 960, 1500 px of
focal length, k1 −0.12; a 10 × 7 board of 30 mm squares with a one-square white margin, whole in the frame, tilted 10 to
40°), rendered pixel by pixel through the true lens with 3 × 3 samples per pixel, then 0.8 px of sensor blur and 2 gray
levels of noise, with an optional uniform defocus disc. A second lens, `wide` (800 px, k1 −0.30, k2 0.08), curves the grid
lines. Only the plain checkerboard is rendered.

Readers: `raw` is `cv2.findChessboardCorners` (ADAPTIVE_THRESH | NORMALIZE_IMAGE), which since OpenCV 4.x ends with its own
`cornerSubPix` in a 5 × 5 window (15 iterations, 0.1 px; `calibinit.cpp`). `win3` … `win41` refine those corners with
`cornerSubPix` in a (2 h + 1) square window, h = 1, 2, 3, 5, 7, 10, 15, 20, to (40 iterations, 0.001 px). `win11-loose`
uses (30, 0.1 px); `win11-zero1` a zeroZone of (1, 1). `sb` is `findChessboardCornersSB` (NORMALIZE | EXHAUSTIVE | ACCURACY).

The Gaussian weight of the window (e^−(x/h)²) and the guard that returns the starting corner when the solution moves more
than the half-width were read from `modules/imgproc/src/cornersubpix.cpp` of OpenCV 4.x on 2027-01-01.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | 60 poses at 1.4 to 2 m (25 px squares in the median) behind discs of 0, 3 and 5 px; 80 poses at 0.7 to 1.25 m (42 px) behind 0, 5, 10 and 14 px; 60 poses at 0.45 to 0.65 m (73 px) behind 0, 10 and 20 px; 60 poses at 0.35 to 0.65 m through the wide lens (40 px), sharp. Every reader on every image. Keeps corners, not images; writes 20 sharp mid-band images to `/tmp/subpix-window/`. About 5 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `analyze.py` | Per band, disc and reader: the share of corners `cornerSubPix` returned unchanged, views with a corner RMS over 1 px, border and interior corner error, median move from `raw`. About 7 minutes (the npz is re-read per access). | `results/analysis.json`, `results/analyze.log` |
| `run.py` | 20 sessions of 20 views per band, disc and reader, the same draws for every reader of a band and disc; `cv2.calibrateCamera`, then the model compared with the true camera over the whole image. About 12 minutes. | `results/sessions.json`, `results/run.log` |
| `demo_images.py` | The first 20 mid-band poses behind a 10 px disc, to `/tmp/subpix-window-soft/`, for the check script. | — |
| `window_check.py` | The script printed in the guide: finds the board once, refines in each window, reports unchanged corners, movement, RMS and the model change from the previous window. | `results/window_check.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python pool.py > results/pool.log
    python analyze.py > results/analyze.log
    python run.py > results/run.log
    python demo_images.py
    python window_check.py /tmp/subpix-window-soft 9 6 30 --windows=5,11,15,21,31,41 > results/window_check.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`. The guide's figure is written by
`pnpm guides:figures` from `results/pool_summary.json`.

All of it is simulation. No real camera images are in this folder.
