"""Runs every table of the ToF guide and writes results/results.json. `python -u run.py` (about 10 minutes)."""
import json, os, sys
from lab import *
from tof_check import depth_check, to_points, apply_table
HERE = os.path.dirname(os.path.abspath(__file__))
RUNS, VIEWS, N = 8, 20, 40
SMALL, LARGE = Board(1.0), Board(2.0)
med = lambda v: float(np.median(v))

def calibrate(board, rng, convert=to8, refine=True, light=1.0, blur=1.0, place=0.45):
    det = detector(board, refine); obj, img, errs = [], [], []
    for _ in range(VIEWS):
        r, t = pose(board, rng, (500, 1300), place=place); a, _, _, _ = capture(board, r, t, rng, light=light, blur=blur, depth_noise=False)
        c, ids, _ = detect(det, convert(a))
        if len(ids) < 8: continue
        obj.append(board.corners[ids].astype(np.float32)); img.append(c.reshape(-1, 1, 2).astype(np.float32))
        errs.append(float(np.linalg.norm(c - project(board.corners[ids], r, t), axis=1).mean()))
    if len(obj) < 8: return dict(views=len(obj)), None
    rms, K2, d2, _, _ = cv2.calibrateCamera(obj, img, (W, H), None, None)
    return dict(views=len(obj), rms=float(rms), f_error_pct=float(100 * (K2[0, 0] - K[0, 0]) / K[0, 0]), fy_over_fx=float(K2[1, 1] / K2[0, 0]),
                model_px=model_px(K2, d2), corner_px=med(errs)), (K2, d2)

def task_intrinsics():
    rows = {}; cams = []
    cases = {"top8": dict(convert=top8), "minmax": dict(convert=minmax8), "stretch": dict(convert=to8), "stretch_no_refine": dict(convert=to8, refine=False),
             "stretch_near_middle": dict(convert=to8, place=0.25), "stretch_quarter_light": dict(convert=to8, light=0.25), "stretch_blur2": dict(convert=to8, blur=2.0)}
    for name, kw in cases.items():
        rows[name] = []
        for run in range(RUNS):
            res, cam = calibrate(SMALL, np.random.default_rng(1000 + run), **kw); rows[name].append(res)
            if name == "stretch": cams.append(cam)
        print("intrinsics", name, flush=True)
    return rows, cams

def task_reach():
    """The 60 mm markers at a growing distance."""
    out = {}
    for dist in (500, 750, 1000, 1250, 1500, 1750, 2000, 2500):
        rng = np.random.default_rng(2000); acc = {k: dict(found=0, markers=[], err=[]) for k in ("default", "relaxed")}; width = []
        for _ in range(N):
            r, t = pose(SMALL, rng, float(dist), tilt=(0, 20), place=0.1); a, _, _, _ = capture(SMALL, r, t, rng, depth_noise=False)
            mid = np.array([[SMALL.size[0] / 2, SMALL.size[1] / 2, 0], [SMALL.size[0] / 2 + SMALL.marker, SMALL.size[1] / 2, 0]])
            width.append(float(np.linalg.norm(np.diff(project(mid, r, t), axis=0))))
            for k in acc:
                c, ids, n = detect(detector(SMALL, True, k == "relaxed"), to8(a)); acc[k]["markers"].append(n)
                if len(ids) >= 8: acc[k]["found"] += 1; acc[k]["err"].append(float(np.linalg.norm(c - project(SMALL.corners[ids], r, t), axis=1).mean()))
        out[str(dist)] = dict(marker_px=med(width), **{k: dict(found=v["found"], markers=float(np.mean(v["markers"])), corner_px=med(v["err"]) if v["err"] else None) for k, v in acc.items()})
        print("reach", dist, flush=True)
    return out

def one_check(board, cam, r, t, a, d, radial):
    res = depth_check(a, d, detector(board), board.cv, board.border, cam[0], cam[1])
    if res is None: return None
    centre = np.array([board.size[0] / 2, board.size[1] / 2, 0])
    solved = cv2.Rodrigues(res["rvec"])[0] @ centre + res["tvec"].ravel(); true = cv2.Rodrigues(r)[0] @ centre + t
    w = res["white"]; truth_err = float(np.median((d - radial)[w]))
    return dict(distance_mm=res["distance_mm"], measured_mm=res["error_mm"], true_mm=truth_err, model_mm=float(model_error_mm(np.median(radial[w]))),
                noise_mm=res["noise_mm"], pose_mm=float(np.linalg.norm(solved - true)), pixels=res["pixels"]), res

def task_sweep(cams):
    """The large board square to the camera, 0.5 to 3 m; one capture per calibration and distance, plus the true camera for reference."""
    out = {}
    for dist in range(500, 3001, 250):
        rows = []; ref = []
        for i, cam in enumerate(cams):
            rng = np.random.default_rng(3000 + i * 100 + dist); r, t = pose(LARGE, rng, float(dist), tilt=(0, 3), roll=3, place=0.03)
            a, d, radial, _ = capture(LARGE, r, t, rng)
            res = one_check(LARGE, cam, r, t, a, d, radial); rows.append(res[0] if res else None)
            res = one_check(LARGE, (K, DIST), r, t, a, d, radial); ref.append(res[0] if res else None)
        mp = float(np.linalg.norm(np.diff(project(np.array([[LARGE.size[0] / 2, LARGE.size[1] / 2, 0], [LARGE.size[0] / 2 + LARGE.marker, LARGE.size[1] / 2, 0]]), r, t), axis=0)))
        out[str(dist)] = dict(marker_px=mp, solved=rows, true_camera=ref); print("sweep", dist, flush=True)
    return out

def task_mask(cams):
    """Black squares that read 10 mm further: the whole board against its white areas only."""
    rows = []
    for i, cam in enumerate(cams):
        for extra in (0.0, 10.0):
            rng = np.random.default_rng(4000 + i); r, t = pose(SMALL, rng, 1000.0, tilt=(0, 3), roll=3, place=0.03, need_inside=True)
            a, d, radial, _ = capture(SMALL, r, t, rng, black_extra_mm=extra)
            res = depth_check(a, d, detector(SMALL), SMALL.cv, SMALL.border, cam[0], cam[1]); e = d - res["expected"]
            spread = lambda m: float(1.4826 * np.median(np.abs(e[m] - np.median(e[m]))))
            dark = res["whole"] & (a < np.percentile(a[res["whole"]], 25))
            rows.append(dict(extra_mm=extra, white_mm=float(np.median(e[res["white"]])), whole_mm=float(np.median(e[res["whole"]])), white_noise_mm=spread(res["white"]), whole_noise_mm=spread(res["whole"]), dark_noise_mm=spread(dark)))
    return rows

def task_correct(cams):
    """A line and a table from ten captures, tried on nine distances in between with the board tilted up to 10 degrees."""
    rows = []
    for i, cam in enumerate(cams):
        pts = []
        for dist in range(500, 2751, 250):
            rng = np.random.default_rng(5000 + i * 100 + dist); r, t = pose(LARGE, rng, float(dist), tilt=(0, 3), roll=3, place=0.03); a, d, radial, _ = capture(LARGE, r, t, rng)
            res = depth_check(a, d, detector(LARGE), LARGE.cv, LARGE.border, cam[0], cam[1]); pts.append((res["distance_mm"] + res["error_mm"], res["error_mm"]))
        pts = np.array(pts); line = np.polyfit(pts[:, 0], pts[:, 1], 1); left = {k: [] for k in ("none", "line", "table")}
        for dist in range(625, 2626, 250):
            rng = np.random.default_rng(6000 + i * 100 + dist); r, t = pose(LARGE, rng, float(dist), tilt=(0, 10), roll=5, place=0.05); a, d, radial, _ = capture(LARGE, r, t, rng)
            res = depth_check(a, d, detector(LARGE), LARGE.cv, LARGE.border, cam[0], cam[1]); w = res["white"]
            left["none"].append(float(np.median((d - radial)[w])))
            left["line"].append(float(np.median((d - np.polyval(line, d) - radial)[w])))
            left["table"].append(float(np.median((apply_table(d, pts) - radial)[w])))
        rows.append(dict(offset_mm=float(np.polyval(line, 0.0)), scale=float(1 / (1 - line[0])), f_error_pct=float(100 * (cam[0][0, 0] - K[0, 0]) / K[0, 0]),
                         **{k: dict(worst_mm=float(np.max(np.abs(v))), rms_mm=float(np.sqrt(np.mean(np.square(v))))) for k, v in left.items()}))
        print("correct", i, flush=True)
    return rows

def bow_mm(xyz, mask):
    """Spread of the medians of 40 x 40 px bins after a plane fit to the masked points."""
    P = xyz[mask]; c = P.mean(0); n = np.linalg.svd(P - c, full_matrices=False)[2][2]; resid = (xyz - c) @ n; meds = []
    for y in range(0, H, 40):
        for x in range(0, W, 40):
            m = mask[y:y + 40, x:x + 40]
            if m.sum() >= 200: meds.append(np.median(resid[y:y + 40, x:x + 40][m]))
    return float(max(meds) - min(meds))

def task_cloud(cams):
    """A flat board at 1 m turned into points four ways."""
    rows = []
    for i, cam in enumerate(cams):
        rng = np.random.default_rng(7000 + i); r, t = pose(LARGE, rng, 1000.0, tilt=(0, 3), roll=3, place=0.03); a, d, radial, on = capture(LARGE, r, t, rng)
        mask = cv2.erode(on.astype(np.uint8), np.ones((13, 13), np.uint8)).astype(bool); mask &= a > np.percentile(a[mask], 60)
        def cloud(Kc, dc, as_z=False): return to_points(d, Kc, dc, depth_is_z=as_z)
        Kn = cam[0].copy(); Kd = np.array([[480., 0, 320], [0, 480., 240], [0, 0, 1]])
        rows.append(dict(calibrated=bow_mm(cloud(*cam), mask), no_distortion=bow_mm(cloud(Kn, np.zeros(5)), mask), datasheet_focal=bow_mm(cloud(Kd, np.zeros(5)), mask),
                         radial_as_z=bow_mm(cloud(*cam, as_z=True), mask), true_camera=bow_mm(cloud(K, DIST), mask)))
    return rows

if __name__ == "__main__":
    intr, cams = task_intrinsics()
    out = dict(opencv=cv2.__version__, runs=RUNS, views_per_run=VIEWS, views=N, intrinsics=intr, reach=task_reach(), sweep=task_sweep(cams), mask=task_mask(cams),
               correct=task_correct(cams), cloud=task_cloud(cams))
    json.dump(out, open(f"{HERE}/results/results.json", "w"), indent=1, allow_nan=False); print("done")
