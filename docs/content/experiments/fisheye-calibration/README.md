# How to calibrate a fisheye camera in OpenCV

Scripts and saved results behind `src/content/guides/fisheye-camera-calibration-opencv.md`.
`src/lib/fisheyeGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` holds the lens (an equisolid-angle fisheye, r = 2 f sin(θ/2), 480 px, 167° across a 1280 × 960 image), the board,
the renderer, the three kinds of view, the calibration call and the band-by-band model comparison. It stands on its own;
nothing is imported from the other experiment folders.

| File | What it does | Result file |
|---|---|---|
| `pool.py` | Renders and detects 150 views each with the board in the middle third of the frame, the whole board anywhere in the frame, and the board partly out of the frame (12 corners or more); keeps corners, IDs and poses, not the images. Writes the first 24 partial views to `/tmp/fisheye-calibration/` for `calib_fisheye.py`. About 2 minutes. | `results/pool.npz`, `results/pool_summary.json`, `results/pool.log` |
| `run.py` | 20 sessions of 20 views from each pool and from the two pools alternated, `cv2.fisheye` with 4 terms, plus 2 terms and no `CALIB_RECOMPUTE_EXTRINSIC` on the whole-board pool; the same draws for every case; the last 30 views of the whole and partial pools held out. Model error at the worst point in four bands of angle off axis out to 84°. About 10 seconds. | `results/sessions.json`, `results/run.log` |
| `undistort.py` | `estimateNewCameraMatrixForUndistortRectify` for five pairs of balance and fov_scale with the median session: new focal length, angle kept to the edge and the corner, share of valid output pixels, pixels per degree in the middle. | `results/undistort.json`, `results/undistort.log` |
| `formats.py` | Projects 2000 rays by the equidistant formula and by `cv2.fisheye.projectPoints`; writes the median session as a Kalibr camchain and a ROS CameraInfo yaml. | `results/formats.json`, `results/camchain.yaml`, `results/camera_info.yaml`, `results/formats.log` |
| `calib_fisheye.py` | The script printed in the guide: calibrate a folder with `cv2.fisheye`, hold out a quarter, count corners by angle, write a camchain. | `results/calib_fisheye.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2, scipy and pyyaml.

    python pool.py
    python run.py
    python undistort.py
    python formats.py
    (cd /tmp && python /path/to/calib_fisheye.py /tmp/fisheye-calibration > /path/to/results/calib_fisheye.txt)

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
