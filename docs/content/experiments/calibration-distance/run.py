"""Calibrations from views in one band of distance, 20 sessions each, judged over the whole image and on held-out
views at three working distances. Run: python run.py  (about 3 minutes)"""
import json, os, sys, time, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "image-count"))
from lab import *
P = np.load("results/pool.npz", allow_pickle=True)
BAND = P["band"]
SESSIONS = 20
OBJ = BOARD.getChessboardCorners().astype(np.float32)
HOLD = 30                                   # the last 30 views of the near, mid and far bands are never drawn; they are the held-out sets
HELD_BANDS = ("near-450-650", "mid-700-1250", "far-1400-2000")
pools = {}; held = {}
for name in dict.fromkeys(BAND.tolist()):
    idx = np.where(BAND == name)[0]
    if name in HELD_BANDS: pools[name], held[name] = idx[:-HOLD], idx[-HOLD:]
    else: pools[name] = idx
mixed = np.concatenate([pools[b] for b in HELD_BANDS])

def pose_errors(idx, K2, d2):
    """On held-out views: reprojection RMS of the solved pose, the solved distance to the board center against the true
    one (in %), and the position error of the board center in mm."""
    e, dist, pos = [], [], []
    c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0.0])
    for h in idx:
        o, p = OBJ[P["ids"][h]], P["corners"][h].astype(np.float32)
        ok, r, t = cv2.solvePnP(o, p, K2, d2)
        q = cv2.projectPoints(o, r, t, K2, d2)[0].reshape(-1, 2)
        e.append(np.linalg.norm(q - p, axis=1))
        Rt, _ = cv2.Rodrigues(P["rvec"][h]); c_true = Rt @ c_board + P["tvec"][h]
        Rs, _ = cv2.Rodrigues(r); c_sol = Rs @ c_board + t.ravel()
        dist.append((np.linalg.norm(c_sol) / np.linalg.norm(c_true) - 1) * 100)
        pos.append(np.linalg.norm(c_sol - c_true))
    e = np.concatenate(e); e = np.where(np.isfinite(e), e, 1e6)       # a projection that overflowed counts as a million pixels off
    return dict(rms=float(np.sqrt(np.mean(e ** 2))), max=float(e.max()), dist_pct_median=float(np.median(dist)),
                dist_pct_worst=float(np.max(np.abs(dist))), pos_mm_median=float(np.median(pos)), pos_mm_worst=float(np.max(pos)))

def solve(idx, flags=0):
    obj = [OBJ[P["ids"][i]] for i in idx]; img = [P["corners"][i].astype(np.float32) for i in idx]
    try:
        rms, K2, d2, _, _ = cv2.calibrateCamera(obj, img, (W, H), None, None, flags=flags)
    except cv2.error:
        return dict(failed=True)
    if not np.isfinite(rms) or not np.all(np.isfinite(K2)) or not np.all(np.isfinite(d2)):
        return dict(failed=True, reason="non-finite result")                 # happened in the 2.2 to 2.8 m band
    mean, worst = model_error(K2, d2)
    d = d2.ravel()
    out = dict(rms=float(rms), model_mean=mean, model_worst=worst, fx=float(K2[0, 0]), fy=float(K2[1, 1]),
               cx=float(K2[0, 2]), cy=float(K2[1, 2]), k1=float(d[0]), k2=float(d[1]), p1=float(d[2]), p2=float(d[3]), k3=float(d[4]),
               corners=int(sum(len(P["ids"][i]) for i in idx)), z_min=float(min(P["z"][i] for i in idx)), z_max=float(max(P["z"][i] for i in idx)))
    for b in HELD_BANDS: out["held_" + b.split("-")[0]] = pose_errors(held[b], K2, d2)
    return out

CASES = [(b, 20, 0) for b in pools] + [("mixed-near-mid-far", 20, 0), ("near-450-650", 10, 0), ("far-1400-2000", 10, 0), ("far-1400-2000", 40, 0),
                                       ("very-far-2200-2800", 20, cv2.CALIB_FIX_K3 | cv2.CALIB_ZERO_TANGENT_DIST)]
out = {"opencv": cv2.__version__, "true": dict(fx=1500.0, fy=1500.0, cx=640.0, cy=480.0, k1=-0.12), "held_out_views": {b: int(len(held[b])) for b in HELD_BANDS},
       "pool_sizes": {k: int(len(v)) for k, v in pools.items()}, "cases": []}
t0 = time.time()
for band, n, fl in CASES:
    pool = mixed if band == "mixed-near-mid-far" else pools[band]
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
          "fx", f"{np.median([c['fx'] for c in ok]):.1f}" if ok else "-",
          "held near/mid/far dist%", " ".join(f"{np.median([c['held_'+k]['dist_pct_median'] for c in ok]):+.3f}" for k in ("near", "mid", "far")) if ok else "-", flush=True)
json.dump(out, open("results/sessions.json", "w"), indent=1)
