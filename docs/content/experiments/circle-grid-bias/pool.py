"""Render and detect 150 views per lens for every pattern, the same 150 poses for every pattern.

Keeps, per view: the detected points, the true image of the object points, the expected blob centroids (rim traced
through the true lens) and the tilt. Writes results/pool.npz and results/pool_summary.json. About 6 minutes.
"""
import json, time, numpy as np, cv2
from lab import *

N_VIEWS = 150
rng_pose = {lens: np.random.default_rng(11) for lens in LENSES}
out, summary, t0 = {}, {"opencv": cv2.__version__, "views": N_VIEWS, "lenses": {}, "pools": {}}, time.time()

for lname, lens in LENSES.items():
    rng = np.random.default_rng(11)
    poses = [good_pose(lens, rng) for _ in range(N_VIEWS)]
    summary["lenses"][lname] = {"f_px": lens.f, "fov_h_deg": lens.fov_h(), "z_range_mm": list(lens.z_range), "label": lens.label}
    for pattern in PATTERNS:
        rng_img = np.random.default_rng(23)
        det, tru, exp_, tilt, keep = [], [], [], [], []
        diam = pattern_diam(pattern)
        for k, (rv, tv) in enumerate(poses):
            img = render(lens, pattern, rv, tv, rng_img)
            p = detect(img, pattern)
            if p is None: continue
            tr = truth(lens, pattern, rv, tv)
            if np.linalg.norm(p - tr, axis=1).max() > 3:       # wrong order or a wrong grid: not a detection
                continue
            det.append(p); tru.append(tr); tilt.append(tilt_of(rv)); keep.append(k)
            exp_.append(expected_centers(lens, diam, rv, tv) if diam else tr)
        key = f"{lname}/{pattern}"
        err = np.concatenate([d - t for d, t in zip(det, tru)])
        resid = np.concatenate([d - e for d, e in zip(det, exp_)])
        out[key] = dict(det=np.array(det), truth=np.array(tru), expected=np.array(exp_), tilt=np.array(tilt), view=np.array(keep),
                        rvec=np.array([poses[k][0] for k in keep]), tvec=np.array([poses[k][1] for k in keep]))
        summary["pools"][key] = {"tried": N_VIEWS, "detected": len(det),
                                 "err_vs_truth_mean_px": float(np.linalg.norm(err, axis=1).mean()),
                                 "err_vs_truth_rms_px": float(np.sqrt((err ** 2).sum(1).mean())),
                                 "err_vs_expected_mean_px": float(np.linalg.norm(resid, axis=1).mean()),
                                 "err_vs_expected_rms_px": float(np.sqrt((resid ** 2).sum(1).mean()))}
        print(f"{key}: {len(det)}/{N_VIEWS} views; vs truth mean {summary['pools'][key]['err_vs_truth_mean_px']:.3f} px, "
              f"vs expected centroid {summary['pools'][key]['err_vs_expected_mean_px']:.3f} px  [{time.time() - t0:.0f} s]", flush=True)

np.savez_compressed("results/pool.npz", **{f"{k}/{f}": v for k, d in out.items() for f, v in d.items()})
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
