# Stereo fisheye calibration: what matters?

Scripts and saved results behind `src/content/guides/stereo-fisheye-calibration.md`.
`src/lib/stereoFisheyeGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` holds the two lenses (equisolid-angle fisheyes, r = 2 f sin(θ/2), 480 and 476 px, about 167° across a 1280 × 960 image),
the pair (right camera 120 mm to the right, toed in 1.5°, rolled 0.3°), the board, the renderer, the kinds of pair, the calibration
calls, the depth-error judge and the rectification helpers. It stands on its own; nothing is imported from the other experiment folders.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | Renders and detects 300 whole-board pairs anywhere in the overlap, 60 with the board in the middle third of the left frame, 150 with the board running out of at least one image (12 corners or more in each), 100 at one distance (420 to 480 mm); for the first 200 whole-board pairs also the right image after the board moved 1 mm and 3 mm. Keeps corners, IDs and poses, not the images. Writes the first 20 whole-board pairs to `/tmp/stereo-fisheye-session/` for `check_stereo_fisheye.py`. About 6 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions per case: 5, 10, 20 and 40 pairs; views handed over with different corner counts (the assertion); intrinsics fixed, R and T from `cv2.stereoCalibrate` on normalised points, no `CALIB_RECOMPUTE_EXTRINSIC`; four ways of making the counts equal; board in the middle, partly out of frame, at one distance, moved between shots; `cv2.stereoCalibrate` with the 5-term model. The same draws for every case; the last 60 whole-board pairs held out for the row check. Range error 1 m away out to 65° off the left axis. About 2 minutes. | `results/sessions.json`, `results/run.log` |
| `rectify.py` | `cv2.fisheye.stereoRectify` for three values of balance on the median usable 20-pair session, a hand-made projection matrix for 45, 60 and 70° either side, the valid share of the rectified image, and how many sessions came back from OpenCV with a focal length of about 0. Seconds. | `results/rectify.json`, `results/rectify.log` |
| `check_stereo_fisheye.py` | The script printed in the guide: calibrate a folder of left/right ChArUco pairs with `cv2.fisheye`, hold out a quarter, rectify and measure the row difference, count corners by angle. | `results/check_stereo_fisheye.txt` |

The results were made with opencv-contrib-python 4.14.0 and numpy 2.

    python pool.py
    python run.py
    python rectify.py
    (cd /tmp && python /path/to/check_stereo_fisheye.py /tmp/stereo-fisheye-session > /path/to/results/check_stereo_fisheye.txt)

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
