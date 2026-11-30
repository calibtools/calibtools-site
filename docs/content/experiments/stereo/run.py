"""Stereo calibrations drawn from the rendered pool, 20 sessions per case. Run: python run.py  (about 10 minutes)"""
import json, time, numpy as np, cv2
from lab import *
P = np.load("results/pool.npz", allow_pickle=True)
kind = P["kind"]
idx = {k: np.where(kind == k)[0] for k in ("both", "middle", "partial", "near")}
HELD = idx["both"][-60:]; DRAW = idx["both"][:-60]        # 60 pairs kept out of every session for the epipolar check
SHIFTABLE = DRAW[DRAW < 200]                              # pairs that also have the moved-board right images
SESSIONS = 20
OBJ32 = OBJ.astype(np.float32)
CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 100, 1e-6)

def views(i, side, right_key="corners_r"):
    ids = P["ids_l"][i] if side == "l" else P["ids_r" + right_key[9:]][i]
    c = P["corners_l"][i] if side == "l" else P[right_key][i]
    return np.asarray(ids), np.asarray(c, np.float32)

def mono_calib(obj_list, img_list):
    return cv2.calibrateCamera(obj_list, img_list, (W, H), None, None)[1:3]

def solve(pairs, method="joint", right_key="corners_r", square_scale=1.0, mono_n=20, rng=None):
    obj = OBJ32 * square_scale
    ol, il_, orr, ir_ = [], [], [], []              # per-camera views for the intrinsic initialisation
    o, a, b = [], [], []                            # common corners for the stereo step
    for i in pairs:
        idl, cl = views(i, "l"); idr, cr = views(i, "r", right_key)
        if len(idr) < 6: continue
        ol.append(obj[idl]); il_.append(cl); orr.append(obj[idr]); ir_.append(cr)
        com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
        if len(com) < 6: continue
        o.append(obj[com]); a.append(cl[ia]); b.append(cr[ib])
    if len(o) < 3: return dict(failed=True)
    if method == "fix_intrinsic_mono":
        pick = rng.choice(len(P["mono_left_ids"]), mono_n, replace=False)
        K1, d1 = mono_calib([obj[np.asarray(P["mono_left_ids"][j])] for j in pick], [np.asarray(P["mono_left_corners"][j], np.float32) for j in pick])
        pick = rng.choice(len(P["mono_right_ids"]), mono_n, replace=False)
        K2, d2 = mono_calib([obj[np.asarray(P["mono_right_ids"][j])] for j in pick], [np.asarray(P["mono_right_corners"][j], np.float32) for j in pick])
        flags = cv2.CALIB_FIX_INTRINSIC
    else:
        K1, d1 = mono_calib(ol, il_); K2, d2 = mono_calib(orr, ir_)
        flags = cv2.CALIB_FIX_INTRINSIC if method == "fix_intrinsic_pairs" else cv2.CALIB_USE_INTRINSIC_GUESS
    try:
        rms, K1, d1, K2, d2, R, T, E, F = cv2.stereoCalibrate(o, a, b, K1, d1, K2, d2, (W, H), flags=flags, criteria=CRIT)
    except cv2.error:
        return dict(failed=True)
    sol = dict(K1=K1, d1=d1, K2=K2, d2=d2, R=R, T=T.reshape(3))
    out = dict(rms=float(rms), pairs_used=len(o), fx1=float(K1[0, 0]), fx2=float(K2[0, 0]), **pair_error(sol))
    for z in (1000.0, 3000.0):
        e = stereo_error(sol, z); out.update({f"{k}_{int(z)}": v for k, v in e.items()})
    out["epipolar_held_out"] = epipolar(sol)
    return out

def epipolar(sol):
    """RMS row difference of matching corners after rectification with the solved model, on the held-out pairs."""
    R1, R2, P1, P2, _, _, _ = cv2.stereoRectify(sol["K1"], sol["d1"], sol["K2"], sol["d2"], (W, H), sol["R"], sol["T"], flags=0, alpha=-1)
    e = []
    for i in HELD:
        idl, cl = views(i, "l"); idr, cr = views(i, "r")
        com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
        yl = cv2.undistortPoints(cl[ia].reshape(-1, 1, 2), sol["K1"], sol["d1"], R=R1, P=P1).reshape(-1, 2)[:, 1]
        yr = cv2.undistortPoints(cr[ib].reshape(-1, 1, 2), sol["K2"], sol["d2"], R=R2, P=P2).reshape(-1, 2)[:, 1]
        e.append(yl - yr)
    e = np.concatenate(e)
    return float(np.sqrt(np.mean(e ** 2)))

CASES = [
    dict(name="pairs_5", pool="both", n=5), dict(name="pairs_10", pool="both", n=10), dict(name="pairs_20", pool="both", n=20), dict(name="pairs_40", pool="both", n=40),
    dict(name="fix_intrinsic_pairs", pool="both", n=20, method="fix_intrinsic_pairs"),
    dict(name="fix_intrinsic_mono", pool="both", n=20, method="fix_intrinsic_mono"),
    dict(name="middle", pool="middle", n=20),
    dict(name="partial", pool="partial", n=20),
    dict(name="one_distance", pool="near", n=20),
    dict(name="square_1pct_large", pool="both", n=20, square_scale=1.01),
    dict(name="moved_1mm", pool="shiftable", n=20, right_key="corners_r_shift1"),
    dict(name="moved_3mm", pool="shiftable", n=20, right_key="corners_r_shift3"),
]
pools = dict(idx, shiftable=SHIFTABLE); pools["both"] = DRAW
true_sol = dict(K1=LEFT.K, d1=LEFT.dist, K2=RIGHT.K, d2=RIGHT.dist, R=R_TRUE, T=T_TRUE)
out = {"opencv": cv2.__version__, "true": dict(baseline_mm=BASELINE_TRUE, fx1=1500.0, fx2=1485.0, toe_in_deg=1.5),
       "held_out_pairs": int(len(HELD)), "epipolar_true_model": epipolar(true_sol), "cases": []}
t0 = time.time()
for c in CASES:
    case = dict(c, sessions=[])
    for s in range(SESSIONS):
        rng = np.random.default_rng(1000 * len(out["cases"]) + s)
        pairs = rng.choice(pools[c["pool"]], c["n"], replace=False)
        case["sessions"].append(solve(pairs, c.get("method", "joint"), c.get("right_key", "corners_r"), c.get("square_scale", 1.0), rng=rng))
    out["cases"].append(case)
    ok = [x for x in case["sessions"] if not x.get("failed")]
    print(c["name"], f"{time.time()-t0:.0f}s", "solved", len(ok), "median rms %.3f base_err %.2f range1m %.2f range3m %.2f epi %.3f" % tuple(
        np.median([x[k] for x in ok]) for k in ("rms", "baseline_err", "range_worst_1000", "range_worst_3000", "epipolar_held_out")) if ok else "-", flush=True)
json.dump(out, open("results/sessions.json", "w"), indent=1)
