"""Twenty images, of which k are tilted 15 to 30 degrees and the rest under 5 degrees. Run: python extra.py  (about 1 minute)"""
import json, os, sys, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "image-count"))
from lab import *
P = np.load("results/pool.npz", allow_pickle=True)
BAND = P["band"]; OBJ = BOARD.getChessboardCorners().astype(np.float32)
flat = np.where(BAND == "0-5")[0][:-30]; tilted = np.where(BAND == "15-30")[0][:-30]
out = {"opencv": cv2.__version__, "n": 20, "cases": []}
for k in (0, 1, 2, 3, 4, 6, 8, 12, 20):
    case = dict(tilted=k, sessions=[])
    for s in range(20):
        rng = np.random.default_rng(777_000 + 100 * k + s)
        idx = np.concatenate([rng.choice(tilted, k, replace=False), rng.choice(flat, 20 - k, replace=False)]).astype(int)
        rms, K2, d2, _, _ = cv2.calibrateCamera([OBJ[P["ids"][i]] for i in idx], [P["corners"][i].astype(np.float32) for i in idx], (W, H), None, None)
        mean, worst = model_error(K2, d2)
        case["sessions"].append(dict(rms=float(rms), model_mean=mean, model_worst=worst, fx=float(K2[0, 0])))
    out["cases"].append(case)
    fx = sorted(x["fx"] for x in case["sessions"])
    print(k, "tilted of 20:", "median worst", f"{np.median([x['model_worst'] for x in case['sessions']]):.2f}", "fx mid", f"{fx[5]:.0f}-{fx[14]:.0f}", "range", f"{fx[0]:.0f}-{fx[-1]:.0f}", ">1px", sum(x["model_worst"] > 1 for x in case["sessions"]), flush=True)
json.dump(out, open("results/mix.json", "w"), indent=1)
