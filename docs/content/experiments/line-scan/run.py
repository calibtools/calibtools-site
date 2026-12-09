"""Runs every table of the line-scan guide. `python -u run.py 0 2` and `python -u run.py 1 2` in two shells,
then `python run.py merge` writes results/results.json. Each task writes results/<task>.json and is skipped when it is there."""
import sys, json, os, time
import numpy as np, cv2
from scipy.optimize import least_squares
import lab, linescan as ls
HERE = os.path.dirname(os.path.abspath(__file__)); N = 8; F0 = lab.F_PX; n = lab.N_PX
gx, gy = np.meshgrid(np.arange(1, lab.CORNERS[0] + 1), np.arange(1, lab.CORNERS[1] + 1))
BX, BY = gx.ravel() * lab.SQUARE, gy.ravel() * lab.SQUARE
rms = lambda r: float(np.sqrt(np.mean(np.square(r))))

def corners(img):
    ok, pts = cv2.findChessboardCornersSB(img, lab.CORNERS, flags=0)
    return pts.reshape(-1, 2).astype(np.float64) if ok else None

def corner_error(pts, truth):
    a, b = np.linalg.norm(pts - truth, axis=1), np.linalg.norm(pts[::-1] - truth, axis=1)
    e = a if a.mean() < b.mean() else b
    return float(e.mean()), float(e.max())

def summary(fit):
    return dict(mm_per_px=float(fit["mm_per_px"]), mm_per_line=float(fit["mm_per_line"]), skew_deg=fit["skew_deg"], rms_mm=rms(fit["residual_mm"]), max_mm=float(fit["residual_mm"].max()))

def reduced_fit(u, v, terms):
    """The scan model with fewer along-line terms: 'affine' (a only) or 'projective' (a and c)."""
    full = ls.fit_scan(u, v, BX, BY, n, F0)["p"]; keep = {"affine": [0], "projective": [0, 1]}[terms]; idx = keep + [4, 5, 6, 7, 8]
    def resid(q):
        p = np.zeros(9); p[idx] = q; X, Y = ls.to_board(p, u, v, n, F0); return np.concatenate([X - BX, Y - BY])
    q = least_squares(resid, full[idx], x_scale="jac").x
    r = np.hypot(*resid(q).reshape(2, -1)); return dict(rms_mm=rms(r), max_mm=float(r.max()), parameters=len(idx))

def poly_fit(u, v, degree):
    """Board coordinates as a polynomial in u plus a linear term in v, by linear least squares."""
    w = (u - n / 2) / F0; A = np.stack([w**k for k in range(1, degree + 1)] + [v, np.ones_like(u)], 1)
    M = np.linalg.lstsq(A, np.stack([BX, BY], 1), rcond=None)[0]; r = np.hypot(*(A @ M - np.stack([BX, BY], 1)).T)
    return dict(rms_mm=rms(r), max_mm=float(r.max()), parameters=int(M.size))

def one_scan(seed, **kw):
    rng = np.random.default_rng(seed); origin = lab.default_origin(kw.get("angle_deg", 4.0)) + rng.uniform(-3, 3, 2)
    img, truth = lab.scan(rng, origin=origin, **kw); pts = corners(img)
    return img, truth, pts

def task_base():
    rows = []
    for seed in range(N):
        img, truth, pts = one_scan(100 + seed); u, v = pts.T; fit = ls.fit_scan(u, v, BX, BY, n, F0); mean, worst = corner_error(pts, truth)
        row = dict(found=True, corner_mean_px=mean, corner_max_px=worst, **summary(fit))
        row["terms"] = dict(affine=reduced_fit(u, v, "affine"), projective=reduced_fit(u, v, "projective"), full=dict(rms_mm=row["rms_mm"], max_mm=row["max_mm"], parameters=9), cubic=poly_fit(u, v, 3), quintic=poly_fit(u, v, 5))
        row["fixed_p"] = {str(e): {k: s[k] for k in ("rms_mm", "max_mm")} for e in (0.5, 1.0) for s in [summary(ls.fit_scan(u, v, BX, BY, n, F0, fixed_mm_per_line=lab.P_MM * (1 + e / 100)))]}
        row["f0"] = {str(f): dict(mm_per_px=float(g["mm_per_px"]), rms_mm=rms(g["residual_mm"])) for f in (3000, 8000) for g in [ls.fit_scan(u, v, BX, BY, n, float(f))]}
        if seed < 3:
            grid = 0.1; metric = ls.rectify(img, fit["p"], F0, grid); ok, q = cv2.findChessboardCornersSB(metric, lab.CORNERS, flags=0); g = q.reshape(lab.CORNERS[1], lab.CORNERS[0], 2)
            dx = np.linalg.norm(np.diff(g, axis=1), axis=2) * grid; dy = np.linalg.norm(np.diff(g, axis=0), axis=2) * grid; ex, ey = g[0, -1] - g[0, 0], g[-1, 0] - g[0, 0]
            row["metric"] = dict(across_mm=float(dx.mean()), across_spread_mm=float(dx.std()), along_mm=float(dy.mean()), along_spread_mm=float(dy.std()),
                                 angle_deg=float(np.degrees(np.arccos(ex @ ey / np.linalg.norm(ex) / np.linalg.norm(ey)))), width=int(metric.shape[1]), height=int(metric.shape[0]))
        rows.append(row); print("base", seed, flush=True)
    return rows

def simple(seed0, **kw):
    rows = []
    for seed in range(N):
        img, truth, pts = one_scan(seed0 + seed, **kw)
        if pts is None: rows.append(dict(found=False)); continue
        u, v = pts.T; mean, worst = corner_error(pts, truth); fit = ls.fit_scan(u, v, BX, BY, n, F0); row = dict(found=True, corner_mean_px=mean, corner_max_px=worst, **summary(fit))
        along = ls.to_board(fit["p"], u, v, n, F0); res = (np.hypot(along[0] - BX, along[1] - BY))
        # residual along the motion direction, for the ripple case: its largest swing
        e_m = np.array([np.cos(fit["p"][5]), np.sin(fit["p"][5])]); row["motion_swing_mm"] = float(np.abs((along[0] - BX) * e_m[0] + (along[1] - BY) * e_m[1]).max())
        rows.append(row)
    return rows

def task_height():
    rows = []
    for seed in range(N):
        _, _, flat = one_scan(600 + seed); _, _, up = one_scan(600 + seed, height=20.0)
        belt = ls.fit_scan(*flat.T, BX, BY, n, F0); raised = ls.fit_scan(*up.T, BX, BY, n, F0)
        X, Y = ls.to_board(belt["p"], *up.T, n, F0); g = np.stack([X, Y], 1).reshape(lab.CORNERS[1], lab.CORNERS[0], 2)
        rows.append(dict(belt=summary(belt), raised=summary(raised), width_mm=float(np.linalg.norm(g[:, -1] - g[:, 0], axis=1).mean()), length_mm=float(np.linalg.norm(g[-1] - g[0], axis=1).mean()),
                         true_width_mm=float((lab.CORNERS[0] - 1) * lab.SQUARE), true_length_mm=float((lab.CORNERS[1] - 1) * lab.SQUARE)))
    return rows

def plain_centers(profile):
    """Mid-level crossings without the hysteresis band."""
    lo, hi = np.percentile(profile, [5, 95]); s = profile - 0.5 * (lo + hi); j = np.nonzero(np.sign(s[:-1]) != np.sign(s[1:]))[0]
    e = j + s[j] / (s[j] - s[j + 1]); e = e[1:] if s[0] < 0 else e; e = e[: e.size // 2 * 2]; return 0.5 * (e[0::2] + e[1::2])

def task_strip():
    out = dict(runs=[], tilted=[], few_frames=[])
    for seed in range(N):
        rng = np.random.default_rng(800 + seed); prof = lab.strip_profile(rng); c = ls.strip_centers(prof); row = dict(lines=int(c.size))
        for t in ("linear", "projective", "full"):
            f = ls.fit_strip(c, 4.0, n, F0, t); row[t] = dict(rms_mm=rms(f["residual_mm"]), max_mm=float(np.abs(f["residual_mm"]).max()), mm_per_px=float(f["mm_per_px"]))
            if seed == 0: out.setdefault("first_run_residuals_mm", dict(px=[round(float(x), 1) for x in c]))[t] = [round(float(x), 4) for x in f["residual_mm"]]
        sp = np.diff(c); row["px_per_pitch"] = dict(left=float(sp[:5].mean()), centre=float(sp[sp.size // 2 - 2:sp.size // 2 + 3].mean()), right=float(sp[-5:].mean()))
        row["scale_ends_mm_per_px"] = [float(4.0 / sp[:5].mean()), float(4.0 / sp[-5:].mean())]
        out["runs"].append(row)
        c2 = ls.strip_centers(lab.strip_profile(np.random.default_rng(800 + seed), angle_deg=2.0)); f2 = ls.fit_strip(c2, 4.0, n, F0, "full")
        out["tilted"].append(dict(rms_mm=rms(f2["residual_mm"]), mm_per_px=float(f2["mm_per_px"])))
        # a single noisy line instead of the average of 300: with and without the hysteresis band
        noisy = lab.strip_profile(np.random.default_rng(800 + seed), frames=1, noise=6.0); a, b = ls.strip_centers(noisy), plain_centers(noisy)
        fa = ls.fit_strip(a, 4.0, n, F0, "full"); fb = ls.fit_strip(b, 4.0, n, F0, "full")
        out["few_frames"].append(dict(hysteresis=dict(lines=int(a.size), rms_mm=rms(fa["residual_mm"])), plain=dict(lines=int(b.size), rms_mm=rms(fb["residual_mm"]))))
    return out

def task_normalize():
    """The base scans again, detected with CALIB_CB_NORMALIZE_IMAGE."""
    rows = []
    for seed in range(N):
        img, truth, pts = one_scan(100 + seed); ok, q = cv2.findChessboardCornersSB(img, lab.CORNERS, flags=cv2.CALIB_CB_NORMALIZE_IMAGE)
        rows.append(dict(plain_px=corner_error(pts, truth)[0], found=bool(ok), normalize_px=corner_error(q.reshape(-1, 2).astype(np.float64), truth)[0] if ok else None))
    return rows

TASKS = [("base", task_base), ("strip", task_strip), ("rate_0.2", lambda: simple(200, p_mm=0.2)), ("rate_0.05", lambda: simple(210, p_mm=0.05)),
         ("angle_0", lambda: simple(300, angle_deg=0.0)), ("angle_15", lambda: simple(310, angle_deg=15.0)),
         ("ripple", lambda: simple(400, ripple=0.02)), ("jitter", lambda: simple(410, jitter_lines=0.3)), ("height", task_height)]

if __name__ == "__main__":
    if sys.argv[1] == "merge":
        out = {name: json.load(open(f"{HERE}/results/{name}.json")) for name, _ in TASKS}
        out["truth"] = dict(mm_per_px=lab.mm_per_px_center(), mm_per_px_raised=lab.mm_per_px_center(20.0), mm_per_line=lab.P_MM, skew_deg=float(np.degrees(lab.SKEW)), tilt_deg=float(np.degrees(lab.TILT)),
                            field_mm=float(lab.along_line_mm(n - 1.0) - lab.along_line_mm(0.0)), scale_ends=[float(lab.along_line_mm(1.0) - lab.along_line_mm(0.0)), float(lab.along_line_mm(n - 1.0) - lab.along_line_mm(n - 2.0))])
        out["opencv"] = cv2.__version__; out["scans_per_row"] = N
        json.dump(out, open(f"{HERE}/results/results.json", "w"), indent=1, allow_nan=False); print("merged")
    elif sys.argv[1] == "strip":        # the strip and normalize tasks alone, written into an existing results.json
        out = json.load(open(f"{HERE}/results/results.json")); out["strip"] = task_strip(); out["normalize"] = task_normalize()
        json.dump(out, open(f"{HERE}/results/results.json", "w"), indent=1, allow_nan=False); print("strip and normalize updated")
    else:
        k, m = int(sys.argv[1]), int(sys.argv[2])
        for i, (name, fn) in enumerate(TASKS):
            path = f"{HERE}/results/{name}.json"
            if i % m != k or os.path.exists(path): continue
            t0 = time.time(); json.dump(fn(), open(path, "w"), indent=1, allow_nan=False); print(name, round(time.time() - t0), "s", flush=True)
