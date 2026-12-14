# Do you need to recalibrate after refocusing?

Scripts and saved results behind `src/content/guides/recalibrate-after-refocusing.md`.
`src/lib/refocusGuide.test.ts` recomputes every number in the guide from the files in `results/`.

`lab.py` holds the thin-lens focus model (an 8 mm lens on 3.45 µm pixels, 1280 × 960, one radial term, focal
length in pixels from the image distance at each focus setting, an optional principal-point shift), the 11 × 8
checkerboard, the pixel-by-pixel renderer with an optional defocus disc, the detector, the calibration with the
focal-length-only flags, the pose check and the model comparison. It stands on its own.

| File | What it does | Result file |
|---|---|---|
| `arithmetic.py` | The thin-lens table: focal-length change in % for seven lenses and four focus steps, the test camera's numbers, the blur disc per f-number. Instant. | `results/arithmetic.json`, `results/arithmetic.txt` |
| `sessions.py` | 20 sessions: calibrate at 1 m focus, refocus to 0.5 m, use the old calibration as it is, refit the focal length from 1, 3, 5 new views, recalibrate from 20. About 2 minutes. | `results/sessions.json`, `results/sessions.log` |
| `gap.py` | From sessions.json: the focal-only refit against the full recalibration over the whole image and over the area the board covered. | `results/gap.json`, `results/gap.txt` |
| `shifted.py` | The same with the refocused lens's principal point moved 4 px right and 3 px up, 10 sessions. About 1 minute. | `results/shifted.json`, `results/shifted.log` |
| `blur.py` | Lens focused at 0.5 m, board at 0.8 to 1.25 m, blurred by the disc of each f-number; 10 sessions of 20 views per f-number. About 3 minutes. | `results/blur.json`, `results/blur.log` |
| `make_images.py` | Writes the 1 m calibration to `/tmp/refocus/far.yml` and 20 refocused views to `/tmp/refocus/near/` for the script below. | — |
| `refocus_check.py` | The script printed in the guide: old calibration on new images, focal-only refit, full recalibration and the gap between the two. | `results/refocus_check_near.txt` |
| `summary.py` | Prints the tables of the guide. | `results/summary.txt` |

The results were made with opencv-contrib-python 4.14.0, numpy 2 and scipy.

    python arithmetic.py > results/arithmetic.txt
    python sessions.py
    python gap.py > results/gap.txt
    python shifted.py
    python blur.py
    python make_images.py
    python refocus_check.py /tmp/refocus/far.yml /tmp/refocus/near 10 7 15 > results/refocus_check_near.txt
    python summary.py > results/summary.txt

Run the scripts from this folder without `-I`, so that they find `lab.py`.

All of it is simulation. No real camera images are in this folder.
