"""The case the touch-up cannot fix: refocusing also moves the principal point, here by 4 px right and 3 px up,
as a decentered focusing group would. Same procedure as sessions.py, 10 sessions. Writes results/shifted.json."""
import json, numpy as np, cv2
import lab
from gap import gap

SESSIONS, VIEWS, SHIFT = 10, 20, (4.0, -3.0)
far = lab.Lens(1000.0, (800, 1250)); near = lab.Lens(500.0, (480, 650), pp_shift=SHIFT)

def shoot(lens, rng, n):
    objs, imgs, poses = [], [], []
    while len(imgs) < n:
        r, t = lab.good_pose(lens, rng); p = lab.detect(lab.render(lens, r, t, rng))
        if p is None: continue
        objs.append(lab.OBJ); imgs.append(p); poses.append((r, t))
    return objs, imgs, poses

out = {"pp_shift_px": SHIFT, "sessions": SESSIONS, "views": VIEWS, "results": []}
for s in range(SESSIONS):
    rng = np.random.default_rng(1000 + s)
    fo, fi, fp = shoot(far, rng, VIEWS); rms_far, K_A, d_A, _, _ = lab.calibrate(fo, fi)
    no, ni, npz = shoot(near, rng, VIEWS)
    rms_old, dz_old = lab.pnp_eval(no, ni, K_A, d_A, npz)
    rms_t, K_T, d_T, _, _ = lab.calibrate(no[:5], ni[:5], flags=lab.FOCAL_ONLY, K=K_A, dist=d_A)
    rms_t_all, dz_t = lab.pnp_eval(no, ni, K_T, d_T, npz)
    rms_n, K_N, d_N, _, _ = lab.calibrate(no, ni)
    box = [float(v) for v in np.r_[np.min(np.vstack(ni), 0), np.max(np.vstack(ni), 0)]]
    row = {"session": s, "far_rms": rms_far, "old_rms": rms_old, "touch_rms_all": rms_t_all, "recal_rms": rms_n,
           "touch_model": lab.model_error(near, K_T, d_T), "recal_model": lab.model_error(near, K_N, d_N),
           "touch_vs_recal_covered": gap(K_T, d_T, K_N, d_N, box), "pp_move_px": float(np.hypot(K_N[0, 2] - K_A[0, 2], K_N[1, 2] - K_A[1, 2])),
           "touch_dz_pct": float(dz_t.mean() * 100)}
    out["results"].append(row)
    print(f"s{s} far rms {rms_far:.3f} | old rms {rms_old:.3f} | touch-up rms {rms_t_all:.3f} model worst {row['touch_model'][1]:.2f} | recal rms {rms_n:.3f} model worst {row['recal_model'][1]:.2f}"
          f" | gap covered mean {row['touch_vs_recal_covered'][0]:.2f} worst {row['touch_vs_recal_covered'][1]:.2f} | pp moved {row['pp_move_px']:.2f} px", flush=True)
    json.dump(out, open("results/shifted.json", "w"), indent=1)
R = out["results"]; med = lambda f: float(np.median([f(r) for r in R]))
print(f"\nmedians: old rms {med(lambda r: r['old_rms']):.3f}, touch-up rms {med(lambda r: r['touch_rms_all']):.3f} (recal {med(lambda r: r['recal_rms']):.3f}), "
      f"touch-up model worst {med(lambda r: r['touch_model'][1]):.2f} px, recal {med(lambda r: r['recal_model'][1]):.2f} px, "
      f"gap over covered area mean {med(lambda r: r['touch_vs_recal_covered'][0]):.2f} worst {med(lambda r: r['touch_vs_recal_covered'][1]):.2f} px, pp moved {med(lambda r: r['pp_move_px']):.2f} px")
