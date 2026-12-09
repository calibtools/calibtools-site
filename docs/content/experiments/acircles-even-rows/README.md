# Asymmetric circle grids with an even number of rows

Question: does `cv2.findCirclesGrid` read an asymmetric circle grid from the generator when the
grid has an even number of rows?

Everything here is simulated. `render.ts` draws six grids with the site's own renderer (20 mm
lattice pitch) and writes the `opencv.json` the generator gives for each. `run.py` renders each
grid into 60 views of a known camera (1920 × 1440, focal length 1700 px, no distortion; tilt up to
30°; roll 0°, 180°, 90°, 270° and two random angles in turn; blur 0.8 px, noise 2 gray levels),
finds the grid with the pattern size from the `opencv.json`, and compares the returned circles, in
order, with where the board's object points are in the image. It then calibrates from all 60 views.

Result (OpenCV 5.0.0, `results/run.txt`):

| Rows | Views in the right order | Neither order | Focal length (true 1700 px) |
|---|---|---|---|
| 7, 9, 11 | 60 of 60 | 0 | 1699.7 to 1700.0 |
| 8 | 13 of 60 | 31 | 2368 |
| 10 (4 per row) | 14 of 60 | 34 | 2246 |
| 10 (5 per row) | 16 of 60 | 30 | 2019 |

The grid is found in every view; only the order is wrong, so nothing fails until the calibration
result is checked. A grid with an even number of rows looks the same after a half turn. The other
views with an even number of rows came back in the order of the board turned half a turn.

OpenCV 4.8.0, 4.10.0 and 4.12.0 give the same counts for every grid, and focal lengths within
0.1 px of the ones above (`results/run-opencv-4.8.txt`, `-4.10.txt`, `-4.12.txt`).

Not covered: OpenCV before 4.8, real photographs, `CALIB_CB_CLUSTERING`, other software.

    pnpm tsx docs/content/experiments/acircles-even-rows/render.ts /tmp/acircles
    python3 docs/content/experiments/acircles-even-rows/run.py /tmp/acircles
