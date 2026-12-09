"""Calibrations from views in one band of tilt, 20 sessions each. Run: python run.py  (about 3 minutes)"""
import json, os, sys, time, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "image-count"))
from lab import *
P = np.load("results/pool.npz", allow_pickle=True)
BAND = P["band"]
SESSIONS = 20
OBJ = BOARD.getChessboardCorners().astype(np.float32)
HOLD = 30                                               # the last 30 views of each band are never drawn; they are the held-out set
pools = {}; held = []
for name in dict.fromkeys(BAND.tolist()):
    idx = np.where(BAND == name)[0]
    if len(idx) <= HOLD + 20: pools[name] = idx; continue        # a sparse band keeps all its views
    pools[name], h = idx[:-HOLD], idx[-HOLD:]
    if name in ("5-15", "15-30", "30-45"): held.extend(h.tolist())
held = np.array(held)
mixed = np.concatenate([pools[b] for b in ("5-15", "15-30", "30-45")])

def solve(idx, flags=0):
    obj = [OBJ[P["ids"][i]] for i in idx]; img = [P["corners"][i].astype(np.float32) for i in idx]
    try:
        rms, K2, d2, _, _ = cv2.calibrateCamera(obj, img, (W, H), None, None, flags=flags)
    except cv2.error:
        return dict(failed=True)
    mean, worst = model_error(K2, d2)
    e = []
    for h in held:
        o, p = OBJ[P["ids"][h]], P["corners"][h].astype(np.float32)
        ok, r, t = cv2.solvePnP(o, p, K2, d2)
        q = cv2.projectPoints(o, r, t, K2, d2)[0].reshape(-1, 2)
        e.append(np.linalg.norm(q - p, axis=1))
    e = np.concatenate(e)
    d = d2.ravel()
    return dict(rms=float(rms), model_mean=mean, model_worst=worst, fx=float(K2[0, 0]), fy=float(K2[1, 1]),
                cx=float(K2[0, 2]), cy=float(K2[1, 2]), k1=float(d[0]), k2=float(d[1]), p1=float(d[2]), p2=float(d[3]), k3=float(d[4]),
                held_out_rms=float(np.sqrt(np.mean(e ** 2))), held_out_max=float(e.max()))

CASES = [(b, 20, 0) for b in pools] + [("0-5", 60, 0), ("5-15", 60, 0), ("mixed-5-45", 20, 0), ("0-5", 20, cv2.CALIB_FIX_K3 | cv2.CALIB_ZERO_TANGENT_DIST)]
out = {"opencv": cv2.__version__, "true": dict(fx=1500.0, fy=1500.0, cx=640.0, cy=480.0, k1=-0.12), "held_out_views": int(len(held)),
       "pool_sizes": {k: int(len(v)) for k, v in pools.items()}, "cases": []}
t0 = time.time()
for band, n, fl in CASES:
    pool = mixed if band == "mixed-5-45" else pools[band]
    if len(pool) < n: print("skip", band, n, "pool", len(pool)); continue
    case = dict(views=band, n=n, flags="fixed_k3_no_tangential" if fl else "default", sessions=[])
    for s in range(SESSIONS):
        rng = np.random.default_rng(sum(ord(ch) for ch in band) * 1000 + n * 10 + s)
        idx = rng.choice(pool, n, replace=False)
        case["sessions"].append(solve(idx, fl))
    out["cases"].append(case)
    ok = [c for c in case["sessions"] if not c.get("failed")]
    print(band, n, case["flags"], f"{time.time()-t0:.0f}s", "solved", len(ok),
          "median worst", f"{np.median([c['model_worst'] for c in ok]):.2f}" if ok else "-",
          "fx", f"{np.median([c['fx'] for c in ok]):.1f}" if ok else "-", flush=True)
json.dump(out, open("results/sessions.json", "w"), indent=1)
