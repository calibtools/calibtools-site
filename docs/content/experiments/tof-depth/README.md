# ToF depth camera guide: the simulation

Behind `src/content/guides/tof-depth-camera-calibration.md`. Simulation only, no real ToF camera, no multipath.

- `lab.py`: the camera (640 x 480, focal length 460 px, barrel distortion), the ChArUco boards, one exposure (amplitude and
  radial distance with offset, scale, a periodic error, amplitude-dependent noise and mixed pixels), the detectors, model error.
- `run.py`: every row; `python -u run.py` writes `results/results.json` (about 4 minutes).
- `summary.py`: prints all rows (saved as `results/summary.txt`).
- `tof_check.py`: the functions shown in the guide. `demo.py` runs them; output in `results/demo.txt`.
- `multipath.py`: the two-return formula and its table; output in `results/multipath.txt`. A formula, not part of the simulation.

Run with OpenCV 5.1.0, numpy and scipy. `src/lib/tofDepthGuide.test.ts` recomputes every number of the guide from `results/results.json`.
