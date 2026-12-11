"""The center offset itself, from results/pool.npz: every circle of every pattern, binned by its size in the image and
by the board's tilt, pooled over the five circle sizes; and the overall numbers per pattern. Writes results/bias.json.
A few seconds."""
import json, numpy as np, cv2
from lab import *

pool = np.load("results/pool.npz")
bias = {"opencv": cv2.__version__, "size_bins_px": [0, 15, 25, 35, 60], "tilt_bins_deg": [0, 10, 20, 30, 45], "cells": [], "overall": {}}
for lname, lens in LENSES.items():
    allrows = []
    for pattern in PATTERNS[1:]:
        key = f"{lname}/{pattern}"; diam = pattern_diam(pattern)
        det, tru, exp_, tilt, rvec, tvec = (pool[f"{key}/{f}"] for f in ["det", "truth", "expected", "tilt", "rvec", "tvec"])
        rows = []
        for v in range(len(det)):
            rim = rim_points(diam); R, _ = cv2.Rodrigues(rvec[v])
            px = lens.project((rim.reshape(-1, 3) @ R.T) + tvec[v]).reshape(rim.shape[0], rim.shape[1], 2)
            x, y = px[..., 0], px[..., 1]
            area = np.abs((x * np.roll(y, -1, 1) - np.roll(x, -1, 1) * y).sum(1) / 2)
            size = 2 * np.sqrt(area / np.pi)                                 # diameter of a circle of the same area, px
            off = np.linalg.norm(exp_[v] - tru[v], axis=1)                   # the geometric offset
            meas = np.linalg.norm(det[v] - tru[v], axis=1)                   # what the detector got wrong
            rows.append(np.c_[size, np.full(len(size), tilt[v]), off, meas])
        rows = np.concatenate(rows); allrows.append(rows)
        bias["overall"][key] = {"n": int(len(rows)), "size_px_median": float(np.median(rows[:, 0])),
            "size_px_range": [float(rows[:, 0].min()), float(rows[:, 0].max())], "offset_median_px": float(np.median(rows[:, 2])),
            "offset_max_px": float(rows[:, 2].max()), "measured_median_px": float(np.median(rows[:, 3])), "measured_max_px": float(rows[:, 3].max())}
    rows = np.concatenate(allrows)
    for a, b in zip(bias["size_bins_px"][:-1], bias["size_bins_px"][1:]):
        for ta, tb in zip(bias["tilt_bins_deg"][:-1], bias["tilt_bins_deg"][1:]):
            m = (rows[:, 0] >= a) & (rows[:, 0] < b) & (rows[:, 1] >= ta) & (rows[:, 1] < tb)
            bias["cells"].append({"lens": lname, "size_px": [a, b], "tilt_deg": [ta, tb], "n": int(m.sum()),
                                  "offset_median_px": float(np.median(rows[m, 2])), "offset_max_px": float(rows[m, 2].max()),
                                  "measured_median_px": float(np.median(rows[m, 3]))})
json.dump(bias, open("results/bias.json", "w"), indent=1)
for c in bias["cells"]:
    print(f"{c['lens']} {c['size_px'][0]}-{c['size_px'][1]} px {c['tilt_deg'][0]}-{c['tilt_deg'][1]}°: n {c['n']} median {c['offset_median_px']:.3f} max {c['offset_max_px']:.3f}")
for k, v in bias["overall"].items():
    print(f"{k}: circles {v['size_px_range'][0]:.0f} to {v['size_px_range'][1]:.0f} px; offset median {v['offset_median_px']:.3f} max {v['offset_max_px']:.3f} px; detector median {v['measured_median_px']:.3f} max {v['measured_max_px']:.3f} px")
