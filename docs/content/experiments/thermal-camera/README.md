# Thermal camera guide: the simulation

Behind `src/content/guides/thermal-camera-geometric-calibration.md`. Simulation only, no real thermal camera.

- `lab.py`: the camera (640 x 512, focal length 765 px), the heated plate (checkerboard or dots), rendering, the detectors, model error.
- `run.py`: every row. `python run.py 0 2` and `python run.py 1 2` in two shells, then `python run.py merge` writes `results/results.json`.
  The per-task files that `merge` reads are not kept; rerun to get them back. About 12 minutes on two cores.
- `summary.py`: prints all rows from `results/results.json` (saved as `results/summary.txt`).
- `thermal_detect.py`, `pair.py`: the functions shown in the guide. `detect_demo.py` and `pair_demo.py` run them; their output is
  `results/detect_demo.txt` and `results/pair_demo.txt`.

A board counts as found when every returned point is within 3 px of its true projection; otherwise it is counted as wrong.
Run with OpenCV 5.1.0, numpy and scipy. `src/lib/thermalCameraGuide.test.ts` recomputes every number of the guide from `results/results.json`.
