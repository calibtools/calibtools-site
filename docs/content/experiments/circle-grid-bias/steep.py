"""Steeper boards: 60 views of the 30 mm circle grid on each lens tilted 40 to 60 degrees, the offset they carry, and one
calibration from them raw and corrected. Writes results/steep.json. About 1 minute."""
import json, numpy as np, cv2
from lab import *
out = {"opencv": cv2.__version__, "tilt_deg": [40, 60], "views": 60, "lenses": {}}
for lname, lens in LENSES.items():
    rng = np.random.default_rng(31); rng_img = np.random.default_rng(32)
    det, tru, exp_, tilt = [], [], [], []
    while len(det) < 60:
        rv, tv = good_pose(lens, rng, tilt=(40, 60))
        p = detect(render(lens, "circles30", rv, tv, rng_img), "circles30")
        if p is None: continue
        tr = truth(lens, "circles30", rv, tv)
        if np.linalg.norm(p - tr, axis=1).max() > 3: continue
        det.append(p); tru.append(tr); exp_.append(expected_centers(lens, 30.0, rv, tv)); tilt.append(tilt_of(rv))
    off = np.concatenate([e - t for e, t in zip(exp_, tru)]); meas = np.concatenate([d - t for d, t in zip(det, tru)])
    resid = np.concatenate([d - e for d, e in zip(det, exp_)])
    objs = [OBJ_CIRC] * 60
    rms, K, d, rvs, tvs = calibrate(objs, det); m_raw = model_error(lens, K, d)
    rms_c, Kc, dc, _, _, taken = calibrate_corrected(30.0, objs, det); m_cor = model_error(lens, Kc, dc)
    out["lenses"][lname] = {"tilt_median_deg": float(np.median(tilt)), "offset_median_px": float(np.median(np.linalg.norm(off, axis=1))),
        "offset_max_px": float(np.linalg.norm(off, axis=1).max()), "measured_median_px": float(np.median(np.linalg.norm(meas, axis=1))),
        "measured_max_px": float(np.linalg.norm(meas, axis=1).max()), "detector_vs_expected_mean_px": float(np.linalg.norm(resid, axis=1).mean()),
        "raw": {"rms": rms, "fx": float(K[0, 0]), "model_mean": m_raw[0], "model_worst": m_raw[1]},
        "corrected": {"rms": rms_c, "fx": float(Kc[0, 0]), "model_mean": m_cor[0], "model_worst": m_cor[1], "offset_taken_px": taken}}
    print(lname, json.dumps(out["lenses"][lname]))
json.dump(out, open("results/steep.json", "w"), indent=1)
