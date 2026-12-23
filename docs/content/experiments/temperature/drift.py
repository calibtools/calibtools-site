"""20 sessions. Each: 20 views of the board 800 to 1250 mm away through the reference camera (f 2337.5 px), calibrated;
then the camera drifts (focal length up by 0.05 to 1 %, or the principal point moved, or both) and 12 views are taken
through the drifted camera. The cold calibration is used on them as it is, touched up with the focal length only from
3 of them, and compared with a full calibration on all 12. Writes results/drift.json. About 10 minutes."""
import json, time, numpy as np, cv2
import lab

SESSIONS, VIEWS, WARM_VIEWS, TOUCH_UP = 20, 20, 12, 3
CASES = [  # name, focal-length change in %, principal-point shift in px
    ("f_0.05", 0.05, (0.0, 0.0)),
    ("f_0.1", 0.10, (0.0, 0.0)),
    ("f_0.25", 0.25, (0.0, 0.0)),
    ("f_0.5", 0.50, (0.0, 0.0)),
    ("f_1", 1.00, (0.0, 0.0)),
    ("pp_2", 0.00, (2.0, -1.5)),
    ("f_0.25_pp_2", 0.25, (2.0, -1.5)),
]
cold = lab.Lens()

def shoot(lens, rng, n):
    objs, imgs, poses = [], [], []
    while len(imgs) < n:
        r, t = lab.good_pose(lens, rng)
        p = lab.detect(lab.render(lens, r, t, rng))
        if p is None: continue
        objs.append(lab.OBJ); imgs.append(p); poses.append((r, t))
    return objs, imgs, poses

out = {"opencv": cv2.__version__, "sessions": SESSIONS, "views": VIEWS, "warm_views": WARM_VIEWS, "touch_up_views": TOUCH_UP,
       "camera": {"W": lab.W, "H": lab.H, "pitch_um": lab.PITCH_MM * 1000, "F_mm": lab.F_MM, "f_px": cold.f, "k1": lab.K1,
                  "z_range_mm": list(cold.z_range), "corner_radius_px": float(np.hypot(lab.W / 2, lab.H / 2))},
       "cases": [{"name": n, "f_pct": f, "pp_shift_px": list(pp)} for n, f, pp in CASES], "results": []}
t0 = time.time()
for s in range(SESSIONS):
    rng = np.random.default_rng(3000 + s)
    co, ci, cp = shoot(cold, rng, VIEWS)
    rms_c, K_A, d_A, _, _ = lab.calibrate(co, ci)
    row = {"session": s, "cold": {"rms": rms_c, "fx": float(K_A[0, 0]), "cx": float(K_A[0, 2]), "cy": float(K_A[1, 2]), "k1": float(d_A[0]),
                                  "f_pct_off": float((K_A[0, 0] / cold.f - 1) * 100), "model": lab.model_error(cold, K_A, d_A)}, "cases": {}}
    for name, f_pct, pp in CASES:
        warm = lab.Lens(scale_pct=f_pct, pp_shift=pp)
        wo, wi, wp = shoot(warm, rng, WARM_VIEWS)
        rms_old, dz = lab.pnp_eval(wo, wi, K_A, d_A, wp)
        c = {"old": {"rms": rms_old, "dz_pct_mean": float(dz.mean() * 100), "model": lab.model_error(warm, K_A, d_A),
                     "f_pct_off": float((K_A[0, 0] / warm.f - 1) * 100)}}
        rms_t, K_T, d_T, _, _ = lab.calibrate(wo[:TOUCH_UP], wi[:TOUCH_UP], flags=lab.FOCAL_ONLY, K=K_A, dist=d_A)
        rms_ta, dz_t = lab.pnp_eval(wo, wi, K_T, d_T, wp)
        c["touch_up"] = {"rms_all": rms_ta, "f_pct_off": float((K_T[0, 0] / warm.f - 1) * 100), "dz_pct_mean": float(dz_t.mean() * 100),
                         "model": lab.model_error(warm, K_T, d_T)}
        rms_n, K_N, d_N, _, _ = lab.calibrate(wo, wi)
        c["recalibrated"] = {"rms": rms_n, "f_pct_off": float((K_N[0, 0] / warm.f - 1) * 100), "model": lab.model_error(warm, K_N, d_N),
                             "pp_move_px": float(np.hypot(K_N[0, 2] - K_A[0, 2], K_N[1, 2] - K_A[1, 2]))}
        row["cases"][name] = c
    out["results"].append(row)
    f1 = row["cases"]["f_0.1"]["old"]; f5 = row["cases"]["f_0.5"]["old"]; pp = row["cases"]["pp_2"]["old"]
    print(f"s{s:02d} cold rms {rms_c:.3f} model {row['cold']['model'][1]:.2f} | 0.1%: rms {f1['rms']:.3f} dz {f1['dz_pct_mean']:+.3f}% model {f1['model'][1]:.2f}"
          f" | 0.5%: rms {f5['rms']:.3f} model {f5['model'][1]:.2f} | pp 2.5 px: rms {pp['rms']:.3f} model {pp['model'][1]:.2f}  {time.time() - t0:.0f}s", flush=True)
    json.dump(out, open("results/drift.json", "w"), indent=1)

med = lambda v: float(np.median(v))
R = out["results"]
print("\nmedians over", SESSIONS, "sessions")
print(f"cold calibration: rms {med([r['cold']['rms'] for r in R]):.3f}, worst model error {med([r['cold']['model'][1] for r in R]):.2f} px")
for name, f_pct, pp in CASES:
    o = [r["cases"][name]["old"] for r in R]; t = [r["cases"][name]["touch_up"] for r in R]; n = [r["cases"][name]["recalibrated"] for r in R]
    print(f"{name:12s} old: rms {med([x['rms'] for x in o]):.3f} dz {med([x['dz_pct_mean'] for x in o]):+.3f}% model mean {med([x['model'][0] for x in o]):.2f} worst {med([x['model'][1] for x in o]):.2f}"
          f" | refit 3: rms {med([x['rms_all'] for x in t]):.3f} model {med([x['model'][1] for x in t]):.2f} | recal: model {med([x['model'][1] for x in n]):.2f} pp move {med([x['pp_move_px'] for x in n]):.1f}")
