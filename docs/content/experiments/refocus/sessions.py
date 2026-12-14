"""20 sessions. Each: 20 views with the lens focused at 1000 mm (board 800 to 1250 mm away), calibrated; then the lens
refocused to 500 mm and 20 views of the board at 480 to 650 mm. The old calibration is used on the new views as it is,
touched up with the focal length only from 1, 3 or 5 of them, and compared with a full calibration on all 20.
Writes results/sessions.json and prints a summary. About 7 minutes."""
import json, sys, time, numpy as np, cv2
import lab

SESSIONS, VIEWS = 20, 20
TOUCH_UP = [1, 3, 5]
far = lab.Lens(1000.0, (800, 1250))
near = lab.Lens(500.0, (480, 650))

def shoot(lens, rng, n):
    objs, imgs, poses = [], [], []
    while len(imgs) < n:
        r, t = lab.good_pose(lens, rng)
        p = lab.detect(lab.render(lens, r, t, rng))
        if p is None: continue
        objs.append(lab.OBJ); imgs.append(p); poses.append((r, t))
    return objs, imgs, poses

out = {"opencv": cv2.__version__, "sessions": SESSIONS, "views": VIEWS, "touch_up_views": TOUCH_UP,
       "far": {"focus_mm": far.focus_mm, "f_px": far.f, "z_range_mm": list(far.z_range)},
       "near": {"focus_mm": near.focus_mm, "f_px": near.f, "z_range_mm": list(near.z_range)},
       "k1": lab.K1, "results": []}
t0 = time.time()
for s in range(SESSIONS):
    rng = np.random.default_rng(1000 + s)
    fo, fi, fp = shoot(far, rng, VIEWS)
    rms_far, K_A, d_A, _, _ = lab.calibrate(fo, fi)
    row = {"session": s, "far": {"rms": rms_far, "fx": float(K_A[0, 0]), "cx": float(K_A[0, 2]), "cy": float(K_A[1, 2]), "k1": float(d_A[0]),
                                 "model": lab.model_error(far, K_A, d_A), "K": K_A.tolist(), "dist": d_A.tolist()}}
    no, ni, npz = shoot(near, rng, VIEWS)
    # 1. the old calibration, used as it is, after the refocus
    rms_old, dz = lab.pnp_eval(no, ni, K_A, d_A, npz)
    row["old_on_near"] = {"rms": rms_old, "dz_pct_mean": float(dz.mean() * 100), "model": lab.model_error(near, K_A, d_A),
                          "f_pct_off": float((K_A[0, 0] / near.f - 1) * 100)}
    # 2. focal length only, from the first n new views
    row["touch_up"] = {}
    for n in TOUCH_UP:
        rms_t, K_T, d_T, _, _ = lab.calibrate(no[:n], ni[:n], flags=lab.FOCAL_ONLY, K=K_A, dist=d_A)
        rms_all, dz = lab.pnp_eval(no, ni, K_T, d_T, npz)
        row["touch_up"][str(n)] = {"rms_fit": rms_t, "rms_all": rms_all, "fx": float(K_T[0, 0]), "f_pct_off": float((K_T[0, 0] / near.f - 1) * 100),
                                   "dz_pct_mean": float(dz.mean() * 100), "model": lab.model_error(near, K_T, d_T), "K": K_T.tolist(), "dist": d_T.tolist()}
    # 3. a full calibration on the 20 new views
    rms_new, K_N, d_N, _, _ = lab.calibrate(no, ni)
    row["recalibrated"] = {"rms": rms_new, "fx": float(K_N[0, 0]), "f_pct_off": float((K_N[0, 0] / near.f - 1) * 100), "k1": float(d_N[0]),
                           "model": lab.model_error(near, K_N, d_N), "K": K_N.tolist(), "dist": d_N.tolist(),
                           "covered_px": [float(v) for v in np.r_[np.min(np.vstack(ni), 0), np.max(np.vstack(ni), 0)]]}
    out["results"].append(row)
    o = row["old_on_near"]; t3 = row["touch_up"]["3"]; rc = row["recalibrated"]
    print(f"s{s:02d} far rms {rms_far:.3f} model {row['far']['model'][1]:.2f} | old-on-near rms {o['rms']:.3f} dz {o['dz_pct_mean']:+.2f}% model {o['model'][1]:.2f}"
          f" | touch-up 3: f off {t3['f_pct_off']:+.3f}% model {t3['model'][1]:.2f} | recal model {rc['model'][1]:.2f}  {time.time() - t0:.0f}s", flush=True)
    json.dump(out, open("results/sessions.json", "w"), indent=1)

med = lambda v: float(np.median(v))
R = out["results"]
print("\nmedians over", SESSIONS, "sessions")
print(f"far calibration: rms {med([r['far']['rms'] for r in R]):.3f}, worst model error {med([r['far']['model'][1] for r in R]):.3f} px")
print(f"old on near: rms {med([r['old_on_near']['rms'] for r in R]):.3f}, distance {med([r['old_on_near']['dz_pct_mean'] for r in R]):+.2f}%, "
      f"model mean {med([r['old_on_near']['model'][0] for r in R]):.2f} worst {med([r['old_on_near']['model'][1] for r in R]):.2f} px, f off {med([r['old_on_near']['f_pct_off'] for r in R]):+.3f}%")
for n in TOUCH_UP:
    print(f"touch-up {n}: rms_all {med([r['touch_up'][str(n)]['rms_all'] for r in R]):.3f}, f off {med([r['touch_up'][str(n)]['f_pct_off'] for r in R]):+.3f}%, "
          f"distance {med([r['touch_up'][str(n)]['dz_pct_mean'] for r in R]):+.3f}%, model worst {med([r['touch_up'][str(n)]['model'][1] for r in R]):.3f} px "
          f"(max over sessions {max(r['touch_up'][str(n)]['model'][1] for r in R):.3f})")
print(f"recalibrated: rms {med([r['recalibrated']['rms'] for r in R]):.3f}, model worst {med([r['recalibrated']['model'][1] for r in R]):.3f} px")
