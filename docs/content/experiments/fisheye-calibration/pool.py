"""Renders and detects three pools of views on the fisheye lens: board in the middle, whole board anywhere in the frame,
and board partly out of the frame. Keeps corners, IDs and poses. Writes the first 24 'partial' views as PNG to
/tmp/fisheye-calibration/ for calib_fisheye.py. About 2 minutes.  python pool.py"""
import json, os, time, numpy as np, cv2
from lab import *
N = 150
rng = np.random.default_rng(11)
keys, corners, ids, rvecs, tvecs, theta_max = [], [], [], [], [], []
summary = {}
os.makedirs("/tmp/fisheye-calibration", exist_ok=True)
t0 = time.time()
for placement in ("middle", "whole", "partial"):
    tried = kept = 0; errs = []; thetas = []; counts = []
    while kept < N:
        r, t = pose(rng, placement); tried += 1
        img = render(r, t, rng)
        cc, ci = detect(img)
        if cc is None: continue
        if placement == "partial" and kept < 24: cv2.imwrite(f"/tmp/fisheye-calibration/view_{kept:02d}.png", img)
        tr = truth(r, t)[ci]
        errs.append(np.sqrt(((cc - tr) ** 2).sum(1).mean()))
        th = theta_of(cc); thetas.append(float(th.max())); counts.append(len(ci))
        keys.append(placement); corners.append(cc); ids.append(ci); rvecs.append(r); tvecs.append(t); theta_max.append(float(th.max()))
        kept += 1
    summary[placement] = dict(tried=tried, detected=kept, corner_rms_median_px=float(np.median(errs)), theta_max_deg=float(max(thetas)),
                              theta_max_median_deg=float(np.median(thetas)), corners_median=float(np.median(counts)), corners_min=int(min(counts)))
    print(placement, summary[placement], f"{time.time() - t0:.0f}s", flush=True)
np.savez("results/pool.npz", key=np.array(keys), corners=np.array(corners, dtype=object), ids=np.array(ids, dtype=object),
         rvec=np.array(rvecs), tvec=np.array(tvecs), theta_max=np.array(theta_max))
json.dump(dict(opencv=cv2.__version__, f_px=F_TRUE, fov_h_deg=fov_h(), image=[W, H], z_range_mm=Z_RANGE, pools=summary), open("results/pool_summary.json", "w"), indent=1)
