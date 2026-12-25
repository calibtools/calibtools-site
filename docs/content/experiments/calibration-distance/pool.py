"""Renders and detects views of the board in bands of distance. Run: python pool.py  (about 6 minutes)
Writes results/pool.npz (corners, ids and poses only; the images are not kept) and results/pool_summary.json.
Also writes 20 near and 20 far images to /tmp/calibration-distance/{near,far}/ for distance_check.py."""
import json, os, sys, time, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "image-count"))
from lab import *

# name: (z range in mm, blur sigma in px, views wanted). The board is 300 x 210 mm; at 1500 px of focal length its
# long side is 1000 px wide at 450 mm, 450 px at 1000 mm, 225 px at 2000 mm and 161 px at 2800 mm.
BANDS = {
    "near-450-650":   ((450, 650), 0.8, 180),
    "mid-700-1250":   ((700, 1250), 0.8, 180),
    "fixed-950-1050": ((950, 1050), 0.8, 150),
    "far-1400-2000":  ((1400, 2000), 0.8, 180),
    "very-far-2200-2800": ((2200, 2800), 0.8, 120),
    "mid-blur-1.5":   ((700, 1250), 1.5, 150),       # the board out of focus: a 1.5 px blur
    "mid-blur-2":     ((700, 1250), 2.0, 150),       # a 2 px blur
    "mid-blur-3":     ((700, 1250), 3.0, 150),       # a 3 px blur
    "near-blur-3":    ((450, 650), 3.0, 150),        # a 3 px blur on the near, large board
    "far-middle-1400-2000": ((1400, 2000), 0.8, 150),   # the far board kept near the image center
}
SPREAD = {"far-middle-1400-2000": 0.08}                 # fraction of the image the board center may wander from the middle; 0.35 otherwise
N_TRIES = 400

def band_pose(rng, lo, hi, spread=0.35):
    """Whole board in the image, tilted 10 to 40 degrees about a random axis, anywhere in the frame, lo to hi mm away."""
    for _ in range(300):
        z = rng.uniform(lo, hi)
        cx = rng.uniform(-spread, spread) * W * z / K[0, 0]; cy = rng.uniform(-spread, spread) * H * z / K[1, 1]
        r, t = look_at((cx, cy, z), rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        if in_frame(truth(r, t)): return r, t, z
    return None

rng = np.random.default_rng(23)
for d in ("near", "far"): os.makedirs(f"/tmp/calibration-distance/{d}", exist_ok=True)
t0 = time.time(); rows = []; tried = {}
for name, ((lo, hi), blur, want) in BANDS.items():
    got = 0; tried[name] = 0
    while got < want and tried[name] < N_TRIES:
        pose = band_pose(rng, lo, hi, SPREAD.get(name, 0.35))
        if pose is None: continue
        r, t, z = pose; tried[name] += 1
        img = render(r, t, rng, blur=blur)
        cc, ci = detect(img)
        if ci is None: continue
        tr = truth(r, t)
        off = np.linalg.norm(cc - tr[ci], axis=1)
        # square size in the image: the median distance between neighbouring true corners along a row
        sq_px = float(np.median(np.linalg.norm(np.diff(tr.reshape(ROWS - 1, COLS - 1, 2), axis=1), axis=2)))
        rows.append(dict(band=name, rvec=r, tvec=t, ids=ci, corners=cc, z=float(z), square_px=sq_px, n_corners=int(len(ci)),
                         worst_off=float(off.max()), rms_off=float(np.sqrt(np.mean(off ** 2)))))
        got += 1
        if name == "near-450-650" and got <= 20: cv2.imwrite(f"/tmp/calibration-distance/near/view_{got-1:02d}.png", img)
        if name == "far-1400-2000" and got <= 20: cv2.imwrite(f"/tmp/calibration-distance/far/view_{got-1:02d}.png", img)
    print(name, "kept", got, "of", tried[name], f"{time.time()-t0:.0f}s", flush=True)

bands = np.array([r["band"] for r in rows])
np.savez_compressed("results/pool.npz", opencv=cv2.__version__, band=bands,
                    rvec=np.array([r["rvec"] for r in rows]), tvec=np.array([r["tvec"] for r in rows]),
                    z=np.array([r["z"] for r in rows]), square_px=np.array([r["square_px"] for r in rows]),
                    n_corners=np.array([r["n_corners"] for r in rows]),
                    worst_off=np.array([r["worst_off"] for r in rows]), rms_off=np.array([r["rms_off"] for r in rows]),
                    ids=np.array([r["ids"] for r in rows], dtype=object), corners=np.array([r["corners"] for r in rows], dtype=object))
summary = {"opencv": cv2.__version__, "bands": {}}
for name in tried:
    sel = [r for r in rows if r["band"] == name]
    summary["bands"][name] = dict(z_mm=list(BANDS[name][0]), blur_px=BANDS[name][1], tried=tried[name], detected=len(sel),
        square_px_median=float(np.median([r["square_px"] for r in sel])) if sel else None,
        corners_median=float(np.median([r["n_corners"] for r in sel])) if sel else None,
        corners_min=int(min(r["n_corners"] for r in sel)) if sel else None,
        corner_rms_median_px=float(np.median([r["rms_off"] for r in sel])) if sel else None,
        corner_worst_px=float(max(r["worst_off"] for r in sel)) if sel else None)
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print(json.dumps(summary, indent=1))
