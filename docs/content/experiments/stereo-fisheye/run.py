"""Stereo fisheye calibrations drawn from the rendered pool, 20 sessions per case. Run: python run.py  (about 5 minutes)
Writes results/sessions.json and results/run.log."""
import json, time, numpy as np, cv2
from lab import *
P = np.load("results/pool.npz", allow_pickle=True)
kind = P["kind"]
idx = {k: np.where(kind == k)[0] for k in ("both", "middle", "partial", "near")}
HELD = idx["both"][-60:]; DRAW = idx["both"][:-60]        # 60 pairs kept out of every session for the row-difference check
SHIFTABLE = DRAW[DRAW < 200]                              # pairs that also have the moved-board right images
SESSIONS = 20
JOINT = FE.CALIB_USE_INTRINSIC_GUESS | FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW
PIN_CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)

def views(i, side, right_key="corners_r"):
    ids = P["ids_l"][i] if side == "l" else P["ids_r" + right_key[9:]][i]
    c = P["corners_l"][i] if side == "l" else P[right_key][i]
    return np.asarray(ids), np.asarray(c, np.float64)

def common_views(pairs, right_key="corners_r", square_scale=1.0):
    """Per-camera views for the intrinsics and matched common corners for the stereo step."""
    obj = OBJ * square_scale
    ol, il_, orr, ir_, o, a, b = [], [], [], [], [], [], []
    for i in pairs:
        idl, cl = views(i, "l"); idr, cr = views(i, "r", right_key)
        if len(idr) < 12: continue
        ol.append(obj[idl]); il_.append(cl); orr.append(obj[idr]); ir_.append(cr)
        com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
        if len(com) < 12: continue
        o.append(obj[com]); a.append(cl[ia]); b.append(cr[ib])
    return ol, il_, orr, ir_, o, a, b

def equalise(o, a, b, how="spread"):
    """cv2.fisheye.stereoCalibrate wants the same number of points in every view: keep n = the smallest common count,
    picked evenly along the board's corner order (spread) or the first n (first); or fix n at 30 and drop the pairs
    with fewer common corners (drop30)."""
    if how == "drop30":
        keep = [i for i, x in enumerate(o) if len(x) >= 30]
        o, a, b, how, n = [o[i] for i in keep], [a[i] for i in keep], [b[i] for i in keep], "spread", 30
    else:
        n = min(len(x) for x in o)
    def sub(x):
        if how == "first": return x[:n]
        i = np.linspace(0, len(x) - 1, n).round().astype(int); return x[i]
    return [sub(x) for x in o], [sub(x) for x in a], [sub(x) for x in b], n

HELD_PAIRS = []
for i in HELD:
    idl, cl = views(i, "l"); idr, cr = views(i, "r")
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    HELD_PAIRS.append((cl[ia], cr[ib]))

def finish(sol, rms, n_pairs, n_equal, corners, theta_reach, extra=None):
    out = dict(rms=float(rms), pairs_used=int(n_pairs), points_per_pair=int(n_equal), corners=int(corners), theta_reach_deg=float(theta_reach),
               fx1=float(sol["K1"][0, 0]), fx2=float(sol["K2"][0, 0]), D1=[float(x) for x in sol["D1"].ravel()], **pair_error(sol))
    out.update(stereo_error(sol))
    out["epipolar_held_out"], out["epipolar_unmapped_share"] = epipolar(sol, HELD_PAIRS)
    _, _, P1, _, _ = rectify(sol)
    out["opencv_rectify_f"] = float(P1[0, 0]) if np.isfinite(P1[0, 0]) else None
    out["invertible_to_deg"] = [invertible_to_deg(sol["K1"], sol["D1"], LEFT), invertible_to_deg(sol["K2"], sol["D2"], RIGHT)]
    out["border_failures"] = [border_failures(sol["K1"], sol["D1"]), border_failures(sol["K2"], sol["D2"])]
    out["sol"] = {k: np.asarray(v).ravel().tolist() for k, v in sol.items()}
    if extra: out.update(extra)
    return out

def solve(pairs, method="joint", right_key="corners_r", square_scale=1.0, sub="spread"):
    ol, il_, orr, ir_, o, a, b = common_views(pairs, right_key, square_scale)
    if len(o) < 3: return dict(failed=True, reason="fewer than 3 usable pairs")
    theta_reach = max(max(LEFT.theta_of(c).max() for c in a), max(RIGHT.theta_of(c).max() for c in b))
    try:
        if method == "pinhole":
            # cv2.stereoCalibrate with OpenCV's default 5-term model, as if the lens were not a fisheye.
            o32 = [x.astype(np.float32) for x in o]; a32 = [x.astype(np.float32) for x in a]; b32 = [x.astype(np.float32) for x in b]
            K1, d1 = cv2.calibrateCamera([x.astype(np.float32) for x in ol], [x.astype(np.float32) for x in il_], (W, H), None, None)[1:3]
            K2, d2 = cv2.calibrateCamera([x.astype(np.float32) for x in orr], [x.astype(np.float32) for x in ir_], (W, H), None, None)[1:3]
            rms, K1, d1, K2, d2, R, T, _, _ = cv2.stereoCalibrate(o32, a32, b32, K1, d1, K2, d2, (W, H), flags=cv2.CALIB_USE_INTRINSIC_GUESS, criteria=PIN_CRIT)
            # judged through the pinhole model: triangulate with cv2.undistortPoints
            nl = lambda p: cv2.undistortPoints(p.reshape(-1, 1, 2), K1, d1).reshape(-1, 2)
            nr = lambda p: cv2.undistortPoints(p.reshape(-1, 1, 2), K2, d2).reshape(-1, 2)
            X, pl, pr, th = grid_points(1000.0, 65)
            P1 = np.hstack([np.eye(3), np.zeros((3, 1))]); P2 = np.hstack([R, T.reshape(3, 1)])
            Xh = cv2.triangulatePoints(P1, P2, nl(pl).T, nr(pr).T); Y = (Xh[:3] / Xh[3]).T
            err = np.nan_to_num(np.abs(np.linalg.norm(Y, axis=1) - np.linalg.norm(X, axis=1)), nan=1e6, posinf=1e6)
            out = dict(rms=float(rms), pairs_used=len(o), points_per_pair=0, corners=int(sum(len(x) for x in o)), theta_reach_deg=float(theta_reach),
                       fx1=float(K1[0, 0]), fx2=float(K2[0, 0]), D1=[float(x) for x in d1.ravel()],
                       **pair_error(dict(R=R, T=T.reshape(3))), worst=float(err.max()), med=float(np.median(err)))
            for lo, hi in BANDS:
                k = (th > lo) & (th <= hi); out[f"worst_{lo}_{hi}"] = float(err[k].max()); out[f"med_{lo}_{hi}"] = float(np.median(err[k]))
            return out
        rms1, K1, D1 = mono_calibrate(ol, il_); rms2, K2, D2 = mono_calibrate(orr, ir_)
        if method == "varying_counts":
            # what happens when the views are handed over as they come
            try:
                stereo_calibrate(o, a, b, K1, D1, K2, D2, FE.CALIB_FIX_INTRINSIC)
                return dict(failed=True, reason="unexpectedly ran")
            except cv2.error as e:
                return dict(failed=True, reason="assertion", message=str(e).splitlines()[0][-120:])
        oe, ae, be, n = equalise(o, a, b, sub)
        corners = sum(len(x) for x in oe)
        if method == "fix_intrinsic":
            rms, sol = stereo_calibrate(oe, ae, be, K1, D1, K2, D2, FE.CALIB_FIX_INTRINSIC)
            return finish(sol, rms, len(oe), n, corners, theta_reach, dict(mono_rms=[rms1, rms2]))
        if method == "normalised_pinhole":
            # intrinsics fixed, R and T from cv2.stereoCalibrate on undistorted normalised points: every corner is used
            ua = [FE.undistortPoints(x.reshape(-1, 1, 2), K1, D1).reshape(-1, 2).astype(np.float32) for x in a]
            ub = [FE.undistortPoints(x.reshape(-1, 1, 2), K2, D2).reshape(-1, 2).astype(np.float32) for x in b]
            I = np.eye(3); z = np.zeros(5)
            rms, _, _, _, _, R, T, _, _ = cv2.stereoCalibrate([x.astype(np.float32) for x in o], ua, ub, I, z, I, z, (W, H), flags=cv2.CALIB_FIX_INTRINSIC, criteria=PIN_CRIT)
            sol = dict(K1=K1, D1=D1, K2=K2, D2=D2, R=R, T=T.reshape(3))
            return finish(sol, rms, len(o), 0, sum(len(x) for x in o), theta_reach, dict(mono_rms=[rms1, rms2]))
        flags = JOINT if method == "joint" else FE.CALIB_USE_INTRINSIC_GUESS | FE.CALIB_FIX_SKEW   # joint_no_recompute
        rms, sol = stereo_calibrate(oe, ae, be, K1, D1, K2, D2, flags)
        return finish(sol, rms, len(oe), n, corners, theta_reach, dict(mono_rms=[rms1, rms2]))
    except cv2.error as e:
        return dict(failed=True, reason="assertion", message=str(e).splitlines()[0][-120:])

common_all = np.array([len(np.intersect1d(np.asarray(P["ids_l"][i]), np.asarray(P["ids_r"][i]))) for i in range(len(kind))])
FULL = DRAW[common_all[DRAW] == len(OBJ)]                # pairs in which both cameras found every corner

CASES = [
    dict(name="pairs_5", pool="both", n=5), dict(name="pairs_10", pool="both", n=10), dict(name="pairs_20", pool="both", n=20), dict(name="pairs_40", pool="both", n=40),
    dict(name="varying_counts", pool="both", n=20, method="varying_counts"),
    dict(name="fix_intrinsic", pool="both", n=20, method="fix_intrinsic"),
    dict(name="normalised_pinhole", pool="both", n=20, method="normalised_pinhole"),
    dict(name="no_recompute", pool="both", n=20, method="joint_no_recompute"),
    dict(name="first_n", pool="both", n=20, sub="first"),
    dict(name="drop_below_30", pool="both", n=20, sub="drop30"),
    dict(name="all_corners_only", pool="full", n=20),
    dict(name="middle", pool="middle", n=20),
    dict(name="partial", pool="partial", n=20),
    dict(name="one_distance", pool="near", n=20),
    dict(name="moved_1mm", pool="shiftable", n=20, right_key="corners_r_shift1"),
    dict(name="moved_3mm", pool="shiftable", n=20, right_key="corners_r_shift3"),
    dict(name="pinhole_model", pool="both", n=20, method="pinhole"),
]
pools = dict(idx, shiftable=SHIFTABLE, full=FULL); pools["both"] = DRAW
out = {"opencv": cv2.__version__, "sessions": SESSIONS, "true": dict(baseline_mm=BASELINE_TRUE, fx1=LEFT.f, fx2=RIGHT.f, toe_in_deg=1.5),
       "held_out_pairs": int(len(HELD)), "pairs_with_all_corners": int(len(FULL)), "bands": [f"{lo}-{hi}" for lo, hi in BANDS], "judged_at_mm": 1000, "judged_to_deg": 65,
       "epipolar_true_model": epipolar(true_sol(), HELD_PAIRS)[0], "cases": []}
t0 = time.time()
for c in CASES:
    case = dict(c, sessions=[])
    for s in range(SESSIONS):
        rng = np.random.default_rng(1000 * len(out["cases"]) + s)
        pairs = rng.choice(pools[c["pool"]], min(c["n"], len(pools[c["pool"]])), replace=False)
        case["sessions"].append(solve(pairs, c.get("method", "joint"), c.get("right_key", "corners_r"), c.get("square_scale", 1.0), c.get("sub", "spread")))
    out["cases"].append(case)
    ok = [x for x in case["sessions"] if not x.get("failed")]
    print(c["name"], f"{time.time()-t0:.0f}s", "solved", len(ok), ("median rms %.3f n %d reach %.0f base_err %.2f rot %.3f worst0-45 %.1f worst45-65 %.1f epi %.3f unmapped %.3f" % tuple(
        np.median([x.get(k) if x.get(k) is not None else 0 for x in ok]) for k in ("rms", "points_per_pair", "theta_reach_deg", "baseline_err", "rot_err_deg", "worst_0_45", "worst_45_65", "epipolar_held_out", "epipolar_unmapped_share")) if ok else
        "all failed: " + case["sessions"][0].get("message", case["sessions"][0].get("reason", ""))), flush=True)
json.dump(out, open("results/sessions.json", "w"), indent=1)
