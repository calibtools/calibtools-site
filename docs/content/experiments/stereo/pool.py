"""Renders and detects every view the sessions draw from. Run: python pool.py  (about 5 minutes)
Writes results/pool.npz (corners, ids and poses only; the images are not kept) and the first 20 pairs to /tmp/stereo-session/."""
import json, os, time, numpy as np, cv2
from lab import *
N_BOTH, N_MIDDLE, N_PARTIAL, N_NEAR, N_MONO = 300, 60, 200, 100, 100
rng = np.random.default_rng(11)
os.makedirs("/tmp/stereo-session", exist_ok=True)
t0 = time.time()
rows = []
def det_pair(r, t, r2, t2, extra=None):
    il = render(LEFT, r, t, rng); ir = render(RIGHT, r2, t2, rng)
    cl, idl = detect(il); cr, idr = detect(ir)
    if idl is None or idr is None: return None
    row = dict(rvec=r, tvec=t, ids_l=idl, corners_l=cl, ids_r=idr, corners_r=cr,
               off_l=float(np.max(np.linalg.norm(cl - truth(LEFT, r, t)[idl], axis=1))),
               off_r=float(np.max(np.linalg.norm(cr - truth(RIGHT, r2, t2)[idr], axis=1))))
    return row, il, ir

for kind, n, pose in (("both", N_BOTH, both_pose), ("middle", N_MIDDLE, middle_pose), ("partial", N_PARTIAL, partial_pose),
                      ("near", N_NEAR, lambda g: both_pose(g, (950, 1050)))):
    for i in range(n):
        r, t = pose(rng); r2, t2 = to_right(r, t)
        res = det_pair(r, t, r2, t2)
        if res is None: continue
        row, il, ir = res; row["kind"] = kind
        if kind == "both" and i < 200:
            # the same pose, right image taken a moment later while the board moved 1 mm or 3 mm
            for mm in (1.0, 3.0):
                rs, ts = shifted(r, t, rng, mm); rs2, ts2 = to_right(rs, ts)
                cr, idr = detect(render(RIGHT, rs2, ts2, rng))
                row[f"ids_r_shift{int(mm)}"] = idr if idr is not None else np.zeros(0, int)
                row[f"corners_r_shift{int(mm)}"] = cr if cr is not None else np.zeros((0, 2))
        if kind == "both" and i < 20:
            cv2.imwrite(f"/tmp/stereo-session/left_{i:02d}.png", il); cv2.imwrite(f"/tmp/stereo-session/right_{i:02d}.png", ir)
        rows.append(row)
        if (i + 1) % 50 == 0: print(kind, i + 1, f"{time.time()-t0:.0f}s", flush=True)
# single-camera views for the "intrinsics from a separate session" case
mono = {"left": [], "right": []}
for name, cam in (("left", LEFT), ("right", RIGHT)):
    for i in range(N_MONO):
        r, t = mono_pose(cam, rng)
        c, ids = detect(render(cam, r, t, rng))
        if ids is None: continue
        mono[name].append(dict(ids=ids, corners=c))
    print(name, "mono", len(mono[name]), f"{time.time()-t0:.0f}s", flush=True)

def col(key, dtype=object):
    return np.array([r.get(key) for r in rows], dtype=dtype)
np.savez_compressed("results/pool.npz", opencv=cv2.__version__, kind=col("kind", str),
                    rvec=np.array([r["rvec"] for r in rows]), tvec=np.array([r["tvec"] for r in rows]),
                    ids_l=col("ids_l"), corners_l=col("corners_l"), ids_r=col("ids_r"), corners_r=col("corners_r"),
                    ids_r_shift1=col("ids_r_shift1"), corners_r_shift1=col("corners_r_shift1"),
                    ids_r_shift3=col("ids_r_shift3"), corners_r_shift3=col("corners_r_shift3"),
                    off_l=col("off_l", float), off_r=col("off_r", float),
                    mono_left_ids=np.array([m["ids"] for m in mono["left"]], dtype=object), mono_left_corners=np.array([m["corners"] for m in mono["left"]], dtype=object),
                    mono_right_ids=np.array([m["ids"] for m in mono["right"]], dtype=object), mono_right_corners=np.array([m["corners"] for m in mono["right"]], dtype=object))
kinds = col("kind", str); off = np.maximum(col("off_l", float), col("off_r", float))
common = np.array([len(np.intersect1d(r["ids_l"], r["ids_r"])) for r in rows])
json.dump(dict(opencv=cv2.__version__, pairs={k: int((kinds == k).sum()) for k in ("both", "middle", "partial", "near")},
               mono_views={k: len(v) for k, v in mono.items()}, worst_corner_px=float(off.max()),
               share_of_pairs_within_0_3=float((off < 0.3).mean()),
               common_corners={k: [int(common[kinds == k].min()), int(np.median(common[kinds == k])), int(common[kinds == k].max())] for k in ("both", "partial")},
               baseline_mm=BASELINE_TRUE, toe_in_deg=1.5),
          open("results/pool_summary.json", "w"), indent=1)
print("saved", len(rows), "pairs; worst corner", f"{off.max():.3f} px")
