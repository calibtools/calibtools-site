"""Renders and detects views of the board through the three lenses. Run: python pool.py  (about 3 minutes)
Writes results/pool.npz (corners, ids and poses; the images are not kept) and results/pool_summary.json.
The first 24 views of each lens's 'everywhere' pool are also written as PNG under /tmp/distortion-model-<lens>/ for model_check.py."""
import json, os, time, numpy as np, cv2
from lab import *

N_EVERYWHERE = 150        # whole board in the image, anywhere in the frame
N_MIDDLE = 100            # whole board near the middle of the frame only (wide lens)
N_TRIES = 400

rng = np.random.default_rng(7)
t0 = time.time(); rows = []; tried = {}
jobs = [(name, 1.0, "everywhere", N_EVERYWHERE) for name in LENSES] + [("wide", 0.25, "middle", N_MIDDLE)]
for lens_name, edge, placement, want in jobs:
    L = LENSES[lens_name]; key = f"{lens_name}/{placement}"
    got = 0; tried[key] = 0
    folder = f"/tmp/distortion-model-{lens_name}"
    if placement == "everywhere": os.makedirs(folder, exist_ok=True)
    while got < want and tried[key] < N_TRIES:
        r, t = good_pose(L, rng, edge); tried[key] += 1
        img = render(L, r, t, rng)
        cc, ci = detect(img)
        if ci is None: continue
        tr = truth(L, r, t)
        off = np.linalg.norm(cc - tr[ci], axis=1)
        rays = L.rays_of(cc)
        theta = np.degrees(np.arccos(np.clip(rays[:, 2], -1, 1)))
        rows.append(dict(lens=lens_name, placement=placement, rvec=r, tvec=t, ids=ci, corners=cc, n_corners=int(len(ci)),
                         worst_off=float(off.max()), rms_off=float(np.sqrt(np.mean(off ** 2))), theta_max=float(theta.max())))
        got += 1
        if placement == "everywhere" and got <= 24:
            cv2.imwrite(f"{folder}/view_{got-1:02d}.png", img)
    print(key, "kept", got, "of", tried[key], f"{time.time()-t0:.0f}s", flush=True)

keys = np.array([f'{r["lens"]}/{r["placement"]}' for r in rows])
os.makedirs("results", exist_ok=True)
np.savez_compressed("results/pool.npz", opencv=cv2.__version__, key=keys,
                    rvec=np.array([r["rvec"] for r in rows]), tvec=np.array([r["tvec"] for r in rows]),
                    n_corners=np.array([r["n_corners"] for r in rows]), worst_off=np.array([r["worst_off"] for r in rows]),
                    rms_off=np.array([r["rms_off"] for r in rows]), theta_max=np.array([r["theta_max"] for r in rows]),
                    ids=np.array([r["ids"] for r in rows], dtype=object), corners=np.array([r["corners"] for r in rows], dtype=object))
summary = {"opencv": cv2.__version__, "lenses": {k: dict(label=L.label, f_px=L.f, fov_h_deg=round(L.fov_h(), 1), z_range_mm=list(L.z_range)) for k, L in LENSES.items()}, "pools": {}}
for key in tried:
    m = keys == key
    sel = [r for r in rows if f'{r["lens"]}/{r["placement"]}' == key]
    summary["pools"][key] = dict(tried=tried[key], detected=int(m.sum()),
        corners_median=float(np.median([r["n_corners"] for r in sel])),
        corner_rms_median_px=float(np.median([r["rms_off"] for r in sel])),
        corner_worst_px=float(max(r["worst_off"] for r in sel)),
        theta_max_deg=float(max(r["theta_max"] for r in sel)))
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print(json.dumps(summary, indent=1))
