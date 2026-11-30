"""Two things the guide quotes that the sessions do not record. Run after pool.py and check_stereo.py: python extra.py
1. Where the corners of each kind of pair lie: the share in the outer 10 % band of the image, and the common-corner counts.
2. The true error of the calibrations the reader script makes from the 20 saved pairs and from its ten random halves."""
import json, sys, glob, numpy as np, cv2
from lab import *
P = np.load("results/pool.npz", allow_pickle=True)
out = {"outer_band_share": {}, "corner_x_range": {}}
for k in ("both", "partial", "middle"):
    idx = np.where(P["kind"] == k)[0]
    cl = np.vstack([P["corners_l"][i] for i in idx]); cr = np.vstack([P["corners_r"][i] for i in idx])
    outer = lambda c: float(np.mean((c[:, 0] < 0.1 * W) | (c[:, 0] > 0.9 * W) | (c[:, 1] < 0.1 * H) | (c[:, 1] > 0.9 * H)))
    out["outer_band_share"][k] = dict(left=outer(cl), right=outer(cr))
    out["corner_x_range"][k] = dict(left=[float(cl[:, 0].min()), float(cl[:, 0].max())], right=[float(cr[:, 0].min()), float(cr[:, 0].max())])
out["true_angle_deg"] = float(np.degrees(np.linalg.norm(cv2.Rodrigues(R_TRUE)[0])))
out["hfov_deg"] = float(2 * np.degrees(np.arctan(W / 2 / LEFT.K[0, 0])))
out["mm_per_px_disparity"] = {"1000": 1000.0 ** 2 / (LEFT.K[0, 0] * BASELINE_TRUE), "3000": 3000.0 ** 2 / (LEFT.K[0, 0] * BASELINE_TRUE)}

# the reader script's calibrations, measured against the truth
src = open("check_stereo.py").read().split("full = calibrate")[0]
def truth_of(folder):
    sys.argv = ["check_stereo.py", folder]
    g = {}; exec(src, g)
    tosol = lambda cal: dict(K1=cal[1], d1=cal[2], K2=cal[3], d2=cal[4], R=cal[5], T=cal[6])
    full = g["calibrate"](range(len(g["pairs"])))
    rng = np.random.default_rng(0); halves = []
    for _ in range(10):
        half = rng.choice(len(g["pairs"]), len(g["pairs"]) // 2, replace=False)
        halves.append(stereo_error(tosol(g["calibrate"](half)))["range_worst"])
    return dict(pairs=len(g["pairs"]), full_range_worst_1m=stereo_error(tosol(full))["range_worst"], halves_range_worst_1m_max=float(max(halves)))
out["check_script"] = {"20": truth_of("/tmp/stereo-session"), "8": truth_of("/tmp/stereo8")}
json.dump(out, open("results/extra.json", "w"), indent=1)
print(json.dumps(out, indent=1))
