# Line-scan camera guide: the simulation

Behind `src/content/guides/line-scan-camera-calibration.md`. Simulation only, no real camera or conveyor.

- `lab.py`: the camera (4096 px, 35 mm lens, 490 mm above the belt, barrel distortion, 3 degree tilt, 1.5 degree skew), the scanned
  checkerboard and the static strip.
- `linescan.py`: the functions shown in the guide; run as a script it reads `strip_static.png` and `scan.png`.
  `demo.py` writes both files from the simulation and runs it; output in `results/demo.txt`.
- `run.py`: every row. `python -u run.py 0 2` and `python -u run.py 1 2` in two shells, then `python run.py merge`, then
  `python run.py strip` (adds the strip and the normalize-flag rows). About 8 minutes on two cores. The per-task files are not kept.
- `summary.py`: prints all rows (saved as `results/summary.txt`).

Run with OpenCV 5.1.0, numpy and scipy. `src/lib/lineScanGuide.test.ts` recomputes every number of the guide from `results/results.json`.
