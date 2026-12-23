"""The board's own expansion. 10 sessions of 20 views through the reference camera, with the board truly larger than
its object points say by 0.05 % (an aluminum board about 20 K warmer than when it was measured), 0.2 % and 1 %, and
0 % as the control. Reports what the calibration returns and what a single-view distance comes out as. About 1 minute."""
import json, numpy as np, cv2
import lab

SESSIONS, VIEWS = 10, 20
SCALES = [0.0, 0.05, 0.2, 1.0]          # % by which the real board is larger than the nominal one
lens = lab.Lens()
out = {"opencv": cv2.__version__, "sessions": SESSIONS, "views": VIEWS, "scales_pct": SCALES, "cases": []}
for pct in SCALES:
    bs = 1 + pct / 100
    rows = []
    for s in range(SESSIONS):
        rng = np.random.default_rng(5000 + s)
        objs, imgs, poses = [], [], []
        while len(imgs) < VIEWS:
            r, t = lab.good_pose(lens, rng)
            p = lab.detect(lab.render(lens, r, t, rng, board_scale=bs))
            if p is None: continue
            objs.append(lab.OBJ); imgs.append(p); poses.append((r, t))
        rms, K, d, _, _ = lab.calibrate(objs, imgs)
        rms_p, dz = lab.pnp_eval(objs, imgs, K, d, poses)
        rows.append({"rms": rms, "fx": float(K[0, 0]), "f_pct_off": float((K[0, 0] / lens.f - 1) * 100), "k1": float(d[0]),
                     "model": lab.model_error(lens, K, d), "dz_pct_mean": float(dz.mean() * 100)})
    med = lambda k: float(np.median([r[k] if k != "model" else r[k][1] for r in rows]))
    out["cases"].append({"board_larger_pct": pct, "sessions": rows})
    print(f"board +{pct}%: rms {med('rms'):.3f}, fx off {med('f_pct_off'):+.3f} %, k1 {med('k1'):.4f}, worst model {med('model'):.2f} px, distance {med('dz_pct_mean'):+.3f} %", flush=True)
json.dump(out, open("results/board.json", "w"), indent=1)
