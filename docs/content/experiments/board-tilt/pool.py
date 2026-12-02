"""Renders and detects views of the board in bands of tilt. Run: python pool.py  (about 4 minutes)
Writes results/pool.npz (corners, ids and poses only; the images are not kept) and results/pool_summary.json."""
import json, os, sys, time, numpy as np, cv2
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "image-count"))
from lab import *

BANDS = {"0-5": (0, 5), "5-15": (5, 15), "15-30": (15, 30), "30-45": (30, 45), "45-60": (45, 60), "60-70": (60, 70)}
N_PER_BAND = 150
N_ONE_AXIS = 150          # tilted 20 to 40 degrees about the vertical image axis only
N_TRIES = 400             # poses attempted per band; steep bands lose views the detector cannot read

def band_pose(rng, lo, hi, axis=None):
    """Whole board in the image, long side 28 to 50 % of the image width square-on, tilted lo to hi degrees, anywhere in the frame."""
    for _ in range(200):
        z = rng.uniform(700, 1250)
        cx = rng.uniform(-0.35, 0.35) * W * z / K[0, 0]; cy = rng.uniform(-0.35, 0.35) * H * z / K[1, 1]
        tilt = rng.uniform(lo, hi)
        if axis is None:
            r, t = look_at((cx, cy, z), tilt, rng, rng.uniform(-15, 15))
        else:
            Rt, _ = cv2.Rodrigues(np.array(axis, float) * np.deg2rad(tilt) * rng.choice([-1, 1]))
            Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(rng.uniform(-15, 15))]))
            R = Rt @ Rs; c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0])
            t = np.array([cx, cy, z]) - R @ c_board; r = cv2.Rodrigues(R)[0].ravel()
        if in_frame(truth(r, t)): return r, t, tilt
    return None

rng = np.random.default_rng(11)
os.makedirs("/tmp/board-tilt-session", exist_ok=True)
t0 = time.time(); rows = []; tried = {}
jobs = [(name, lo, hi, None, N_PER_BAND) for name, (lo, hi) in BANDS.items()] + [("one-axis-20-40", 20, 40, (0, 1, 0), N_ONE_AXIS)]
for name, lo, hi, axis, want in jobs:
    got = 0; tried[name] = 0
    while got < want and tried[name] < N_TRIES:
        pose = band_pose(rng, lo, hi, axis)
        if pose is None: continue
        r, t, tilt = pose; tried[name] += 1
        img = render(r, t, rng)
        cc, ci = detect(img)
        if ci is None: continue
        tr = truth(r, t)
        off = np.linalg.norm(cc - tr[ci], axis=1)
        rows.append(dict(band=name, rvec=r, tvec=t, ids=ci, corners=cc, tilt=float(tilt), n_corners=int(len(ci)), worst_off=float(off.max()), rms_off=float(np.sqrt(np.mean(off ** 2)))))
        got += 1
        if name == "15-30" and got <= 24:
            cv2.imwrite(f"/tmp/board-tilt-session/view_{got-1:02d}.png", img)        # for tilt_check.py, not kept
        if name == "0-5" and got <= 24:
            cv2.imwrite(f"/tmp/board-tilt-session-flat/view_{got-1:02d}.png", img) if os.path.isdir("/tmp/board-tilt-session-flat") else (os.makedirs("/tmp/board-tilt-session-flat"), cv2.imwrite(f"/tmp/board-tilt-session-flat/view_{got-1:02d}.png", img))
    print(name, "kept", got, "of", tried[name], f"{time.time()-t0:.0f}s", flush=True)

bands = np.array([r["band"] for r in rows])
np.savez_compressed("results/pool.npz", opencv=cv2.__version__, band=bands,
                    rvec=np.array([r["rvec"] for r in rows]), tvec=np.array([r["tvec"] for r in rows]),
                    tilt=np.array([r["tilt"] for r in rows]), n_corners=np.array([r["n_corners"] for r in rows]),
                    worst_off=np.array([r["worst_off"] for r in rows]), rms_off=np.array([r["rms_off"] for r in rows]),
                    ids=np.array([r["ids"] for r in rows], dtype=object), corners=np.array([r["corners"] for r in rows], dtype=object))
summary = {"opencv": cv2.__version__, "bands": {}}
for name in tried:
    m = bands == name
    summary["bands"][name] = dict(tried=tried[name], detected=int(m.sum()),
        corners_median=float(np.median([r["n_corners"] for r in rows if r["band"] == name])) if m.any() else None,
        corner_rms_median_px=float(np.median([r["rms_off"] for r in rows if r["band"] == name])) if m.any() else None,
        corner_worst_px=float(max(r["worst_off"] for r in rows if r["band"] == name)) if m.any() else None)
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print(json.dumps(summary, indent=1))
