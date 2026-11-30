# Corner detection: what stops a board from being found

Everything behind the guide `corner-detection-troubleshooting`. All of it is simulation: one 10 x 7 board with 25 mm
squares (ChArUco with 18 mm DICT_6X6_250 markers, a plain checkerboard, a grid of AprilTag 36h11 tags) is rendered
through a known 1920 x 1440 camera and spoiled one way at a time. OpenCV 5.1.0.

| File | What it does |
|---|---|
| `lab.py` | The boards, the renderer (levels, exposure, blur, noise, glare spot), the poses and the counting |
| `run.py` | Every table of the guide: 139 rows, 100 views each. Two processes, about 30 minutes |
| `summary.py` | Prints the tables from `results/rows.json` into `results/summary.txt` |
| `definition.py` | The detector told about a different board than the printed one (`results/definition.json`; `definition-4.8.0.json` is the same script on OpenCV 4.8.0) |
| `diagnose.py` | Reader script: counts, marker size, gray levels for one image |
| `diagnose_demo.py` | Runs it on four rendered views (`results/diagnose.txt`) |
| `sweep.py`, `sweep_demo.py` | Reader script that tries every dictionary, and its output on one view (`results/sweep.txt`) |
| `slow_no.py` | How long `findChessboardCorners` takes to give up on a full frame (`results/slow_no.json`) |

    pip install numpy opencv-python-headless==5.1.0.95
    python run.py 0 2 & python run.py 1 2 ; python run.py merge
    python summary.py > results/summary.txt

`run.py` keeps its progress in `results/part0.json` and `part1.json` and skips rows that are already there; delete them
to start over. The checkerboard detectors are given the part of the image around the board (60 px margin), because the
classic detector needs about a minute to give up on a full frame; the ChArUco and AprilTag detectors get the full frame.
The numbers in the guide are recomputed from `results/` by `src/lib/cornerDetectionGuide.test.ts`.
