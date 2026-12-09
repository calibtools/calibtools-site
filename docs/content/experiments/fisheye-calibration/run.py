"""20 sessions of 20 views from each pool, cv2.fisheye with 4 terms, plus 2 terms (CALIB_FIX_K3 | CALIB_FIX_K4) on the
'whole' pool. The last 30 views of the 'whole' and 'partial' pools are held out. Model error per band of angle off
axis out to 84 degrees (the image edge is at 83.5). About 2 minutes.  python run.py"""
import json, time, numpy as np, cv2
from lab import *
pool = np.load("results/pool.npz", allow_pickle=True)
def views_of(k): return [(OBJ[pool["ids"][i]], pool["corners"][i].astype(np.float64)) for i in np.where(pool["key"] == k)[0]]
V = {k: views_of(k) for k in ("middle", "whole", "partial")}
V["mixed"] = [v for pair in zip(V["whole"][:120], V["partial"][:120]) for v in pair]   # alternate whole and partial views
held = {k: V[k][120:] for k in ("whole", "partial")}
rng = np.random.default_rng(5)
draws = [rng.choice(120, 20, replace=False) for _ in range(20)]
CASES = [("middle", "4 terms", FLAGS), ("whole", "4 terms", FLAGS), ("partial", "4 terms", FLAGS), ("mixed", "4 terms", FLAGS),
         ("whole", "2 terms", FLAGS | FE.CALIB_FIX_K3 | FE.CALIB_FIX_K4), ("whole", "no recompute", FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS)]
out = []; t0 = time.time()
for placement, model, flags in CASES:
    sessions = []
    for d in draws:
        vs = [V[placement][j] for j in d]
        th = float(max(theta_of(c).max() for _, c in vs))
        try:
            rms, K2, d2 = calibrate([o for o, _ in vs], [c for _, c in vs], flags)
        except cv2.error as e:
            sessions.append(dict(failed=True, error=str(e).splitlines()[0][:120])); continue
        me = model_error(K2, d2)
        sessions.append(dict(corners=int(sum(len(c) for _, c in vs)), rms=rms, fx=float(K2[0, 0]), cx=float(K2[0, 2]), cy=float(K2[1, 2]), D=[float(x) for x in d2], theta_reach_deg=th,
                             held_out_whole=held_out_rms(held["whole"], K2, d2), held_out_partial=held_out_rms(held["partial"], K2, d2), band_worst=me))
    ok = [s for s in sessions if not s.get("failed")]
    med = lambda k: float(np.median([s[k] for s in ok])) if ok else float("nan")
    print(f"{placement:8s} {model:13s} failed {len(sessions) - len(ok):2d}  rms {med('rms'):.3f}  corners {med('corners'):.0f}  held whole {med('held_out_whole'):.3f} partial {med('held_out_partial'):.3f}  fx {med('fx'):.1f}  reach {med('theta_reach_deg'):.1f}  "
          + "  ".join(f"{b} {np.median([s['band_worst'][b] for s in ok]):.2f}" for b in [f'{lo}-{hi}' for lo, hi in BANDS] + ['all']), f"{time.time() - t0:.0f}s", flush=True)
    out.append(dict(placement=placement, model=model, sessions=sessions))
json.dump(dict(opencv=cv2.__version__, sessions=20, views=20, held_out_views=30, bands=[f"{lo}-{hi}" for lo, hi in BANDS], true_fx=F_TRUE, cases=out), open("results/sessions.json", "w"), indent=1)
