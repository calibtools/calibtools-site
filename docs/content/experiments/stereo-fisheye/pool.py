"""Renders and detects every pair the sessions draw from. Run: python pool.py  (about 8 minutes)
Writes results/pool.npz (corners, ids and poses only; the images are not kept), results/pool_summary.json,
and the first 20 whole-board pairs to /tmp/stereo-fisheye-session/ for check_stereo_fisheye.py."""
import json, os, time, numpy as np, cv2
from lab import *
N_BOTH, N_MIDDLE, N_PARTIAL, N_NEAR = 300, 60, 150, 100
rng = np.random.default_rng(11)
os.makedirs("/tmp/stereo-fisheye-session", exist_ok=True)
t0 = time.time()
rows = []; tried = {}

def det_pair(r, t, r2, t2):
    il = render(LEFT, r, t, rng); ir = render(RIGHT, r2, t2, rng)
    cl, idl = detect(il); cr, idr = detect(ir)
    if idl is None or idr is None: return None
    row = dict(rvec=r, tvec=t, ids_l=idl, corners_l=cl, ids_r=idr, corners_r=cr,
               off_l=float(np.max(np.linalg.norm(cl - truth(LEFT, r, t)[idl], axis=1))),
               off_r=float(np.max(np.linalg.norm(cr - truth(RIGHT, r2, t2)[idr], axis=1))),
               theta_l=float(LEFT.theta_of(cl).max()), theta_r=float(RIGHT.theta_of(cr).max()))
    return row, il, ir

for kind, n, pose in (("both", N_BOTH, both_pose), ("middle", N_MIDDLE, middle_pose), ("partial", N_PARTIAL, partial_pose),
                      ("near", N_NEAR, lambda g: both_pose(g, (420, 480)))):
    kept = 0; tried[kind] = 0
    while kept < n:
        tried[kind] += 1
        r, t = pose(rng); r2, t2 = to_right(r, t)
        res = det_pair(r, t, r2, t2)
        if res is None: continue
        row, il, ir = res; row["kind"] = kind
        if kind == "both" and kept < 200:
            # the same pose, right image taken a moment later while the board moved 1 mm or 3 mm
            for mm in (1.0, 3.0):
                rs, ts = shifted(r, t, rng, mm); rs2, ts2 = to_right(rs, ts)
                cr, idr = detect(render(RIGHT, rs2, ts2, rng))
                row[f"ids_r_shift{int(mm)}"] = idr if idr is not None else np.zeros(0, int)
                row[f"corners_r_shift{int(mm)}"] = cr if cr is not None else np.zeros((0, 2))
        if kind == "both" and kept < 20:
            cv2.imwrite(f"/tmp/stereo-fisheye-session/left_{kept:02d}.png", il); cv2.imwrite(f"/tmp/stereo-fisheye-session/right_{kept:02d}.png", ir)
        rows.append(row); kept += 1
        if kept % 50 == 0: print(kind, kept, f"{time.time()-t0:.0f}s", flush=True)

def col(key, dtype=object):
    return np.array([r.get(key) for r in rows], dtype=dtype)
np.savez_compressed("results/pool.npz", opencv=cv2.__version__, kind=col("kind", str),
                    rvec=np.array([r["rvec"] for r in rows]), tvec=np.array([r["tvec"] for r in rows]),
                    ids_l=col("ids_l"), corners_l=col("corners_l"), ids_r=col("ids_r"), corners_r=col("corners_r"),
                    ids_r_shift1=col("ids_r_shift1"), corners_r_shift1=col("corners_r_shift1"),
                    ids_r_shift3=col("ids_r_shift3"), corners_r_shift3=col("corners_r_shift3"),
                    off_l=col("off_l", float), off_r=col("off_r", float), theta_l=col("theta_l", float), theta_r=col("theta_r", float))
kinds = col("kind", str); off = np.maximum(col("off_l", float), col("off_r", float))
common = np.array([len(np.intersect1d(r["ids_l"], r["ids_r"])) for r in rows])
theta = np.maximum(col("theta_l", float), col("theta_r", float))
summary = dict(opencv=cv2.__version__, image=[W, H], f_px=[LEFT.f, RIGHT.f], fov_h_deg=fov_h(), baseline_mm=BASELINE_TRUE, toe_in_deg=1.5,
               z_range_mm=list(Z_RANGE), tried=tried, pairs={k: int((kinds == k).sum()) for k in tried},
               worst_corner_px=float(off.max()), share_of_pairs_within_0_5=float((off < 0.5).mean()),
               common_corners={k: [int(common[kinds == k].min()), float(np.median(common[kinds == k])), int(common[kinds == k].max())] for k in tried},
               pairs_with_all_corners={k: int(((kinds == k) & (common == len(OBJ))).sum()) for k in tried},
               theta_max_deg={k: float(theta[kinds == k].max()) for k in tried},
               theta_max_deg_all_corners={k: float(theta[(kinds == k) & (common == len(OBJ))].max()) if ((kinds == k) & (common == len(OBJ))).any() else None for k in tried})
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print(json.dumps(summary, indent=1))
print("saved", len(rows), "pairs in", f"{time.time()-t0:.0f}s")
