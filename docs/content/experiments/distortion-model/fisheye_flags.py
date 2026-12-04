"""cv2.fisheye.calibrate on the fisheye lens with different flags and initial guesses, the same 20 draws as run.py.
Run after pool.py: python fisheye_flags.py  (about 2 minutes). Writes results/fisheye_flags.json."""
import json, numpy as np, cv2
from lab import *
F = cv2.fisheye; L = LENSES["fisheye"]
pool = np.load("results/pool.npz", allow_pickle=True); keys = pool["key"]
idx = np.where(keys == "fisheye/everywhere")[0]
views = [(OBJ[pool["ids"][i]], pool["corners"][i]) for i in idx][:120]
rng = np.random.default_rng(3)                      # run.py sorts the pool keys; fisheye/everywhere comes first, so these are its draws
draws = [rng.choice(len(views), 20, replace=False) for _ in range(20)]

RS = F.CALIB_RECOMPUTE_EXTRINSIC | F.CALIB_FIX_SKEW
default_f, default_c = max(W, H) / np.pi, (W / 2 - 0.5, H / 2 - 0.5)
trials = [("recompute+skew, no guess", RS, None), ("skew only, no guess", F.CALIB_FIX_SKEW, None), ("no flags", 0, None),
          ("recompute+skew+check_cond, no guess", RS | F.CALIB_CHECK_COND, None)]
for f0 in (380, default_f, 440, 480, 520, 560):
    trials.append((f"guess f={f0:.0f}, recompute+skew", RS | F.CALIB_USE_INTRINSIC_GUESS, (f0, default_c)))
for c in ((630, 470), (650, 490)):
    trials.append((f"guess f=480 centre {c}, recompute+skew", RS | F.CALIB_USE_INTRINSIC_GUESS, (480, c)))

out = []
for name, flags, guess in trials:
    f0, (cx, cy) = guess if guess else (default_f, default_c)
    row = dict(name=name, failed=0, rms=[], fx=[], model_worst=[])
    for d in draws:
        o3 = [views[j][0].reshape(-1, 1, 3) for j in d]; i3 = [views[j][1].reshape(-1, 1, 2).astype(np.float64) for j in d]
        K0 = np.array([[f0, 0, cx], [0, f0, cy], [0, 0, 1.]]); D0 = np.zeros((4, 1))
        try:
            rms, K2, d2, _, _ = F.calibrate(o3, i3, (W, H), K0, D0, flags=flags, criteria=CRIT)
        except cv2.error:
            row["failed"] += 1; continue
        row["rms"].append(float(rms)); row["fx"].append(float(K2[0, 0]))
        row["model_worst"].append(model_error(L, "fisheye4", K2, d2.ravel(), 75)[1])
    print(f"{name:45s} failed {row['failed']:2d}  rms {min(row['rms']) if row['rms'] else float('nan'):7.3f} to {max(row['rms']) if row['rms'] else float('nan'):7.3f}"
          f"  fx {min(row['fx']) if row['fx'] else float('nan'):6.1f} to {max(row['fx']) if row['fx'] else float('nan'):6.1f}", flush=True)
    out.append(row)
json.dump(dict(opencv=cv2.__version__, true_fx=L.f, default_guess_f=default_f, trials=out), open("results/fisheye_flags.json", "w"), indent=1)
