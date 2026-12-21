# Circle grids: which corner is point 0?

Question: which circle does `cv2.findCirclesGrid` return first, how does that change as the board
turns, and what does it do to `calibrateCamera` and `stereoCalibrate`?

Everything here is simulated. `lab.py` renders a circle grid through one invented camera (1280 × 960,
f 1000 px, k1 −0.15, k2 0.03, p1 0.0005, p2 −0.0003) pixel by pixel: every pixel is undistorted once,
its ray is cut with the board plane and the pattern is sampled analytically at 3 × 3 points per pixel,
then blurred by 0.8 px with 2 gray levels of noise. Five grids: symmetric 7 × 5 and 6 × 6 (30 mm pitch,
14 mm circles), asymmetric 4 × 11, 4 × 10 and 5 × 8 (20 mm pitch, 12 mm circles).

| File | What it does | Time |
|---|---|---|
| `lab.py` | camera, grids, renderer, the labelings a lattice allows, model error | — |
| `check_grid_order.py` | the reader script: homography test, row direction, pair agreement, `align_to_left` | — |
| `run_mono.py` | 72 views per grid, board rolled 0 to 355° in 5° steps, tilt ≤ 25°, 450–700 mm; names every detection; `calibrateCamera` as detected and relabeled → `results/mono.json` | ~1.5 min |
| `run_stereo.py` | right camera 100 mm to the right, 1° toe-in; 40 pairs per grid in three conditions (upright ±20°, board at 35–55°, right camera upside down); `stereoCalibrate` with the true intrinsics fixed, as detected and after the fix → `results/stereo.json` | ~5 min |
| `demo_images.py` | the 8 views and 8 pairs the reader script is run on in the guide | seconds |

Results (OpenCV 4.14.0): `results/mono.json`, `results/stereo.json`, `results/*.log`, and the two
`check_grid_order_*.txt` outputs quoted in the guide. The guide's figure is drawn from `mono.json` by
`pnpm guides:figures`; `src/lib/circleGridHalfTurnGuide.test.ts` recomputes every number in the guide
from these files.

Findings in one line each: a symmetric grid is numbered from the board corner nearest the image's
top-left (69 of 72 views), so the order changes every quarter turn, and every order is a pose, so one
camera is fine and a pair is not; an odd-row asymmetric grid is numbered the same way in all 72 views;
an even-row asymmetric grid is numbered from the offset row in about half the views, upright ones
included, and that order is not a pose (RMS 33 px, focal length 65–75 % long).

For the camera mounted upside down the right image points are turned half a turn before
`stereoCalibrate` and the result turned back: its starting guess averages the per-view rotations and
that average failed for a half-turn rig on one run even with correct points.

    python3 -m venv /tmp/cv4 && /tmp/cv4/bin/pip install "opencv-contrib-python<5" numpy
    cd docs/content/experiments/circle-grid-half-turn
    /tmp/cv4/bin/python run_mono.py results/mono.json
    /tmp/cv4/bin/python run_stereo.py results/stereo.json
    /tmp/cv4/bin/python demo_images.py /tmp/half-turn
    /tmp/cv4/bin/python check_grid_order.py 4 10 --asymmetric /tmp/half-turn/asym_4x10/upright
    /tmp/cv4/bin/python check_grid_order.py 7 5 /tmp/half-turn/sym_7x5/left /tmp/half-turn/sym_7x5/right --mount-deg 180
