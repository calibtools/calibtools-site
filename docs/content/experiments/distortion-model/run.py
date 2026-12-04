"""Calibrates each lens with each model. Run after pool.py: python run.py  (about 10 minutes)
20 sessions of 20 views per lens and model, drawn from the first 120 views of the pool; the last 30 views are held out.
Writes results/sessions.json and results/run.log."""
import json, time, numpy as np, cv2
from lab import *

N_SESSIONS, N_VIEWS, HELD_OUT = 20, 20, 30
THETA_CAP = {"standard": 90.0, "wide": 60.0, "fisheye": 75.0}      # each lens is judged as far off axis as its detected corners reached
BANDS = [(0, 15), (15, 30), (30, 45), (45, 60), (60, 75)]
pool = np.load("results/pool.npz", allow_pickle=True)
keys = pool["key"]

def views_of(key):
    idx = np.where(keys == key)[0]
    return [(OBJ[pool["ids"][i]], pool["corners"][i]) for i in idx]

def held_out_rms(model, K2, d2, views):
    """Reprojection RMS on views that were not used: pose from the solved model, then project."""
    se, n = 0.0, 0
    for o, c in views:
        if MODELS[model]["kind"] == "pinhole":
            ok, r, t = cv2.solvePnP(o, c, K2, d2, flags=cv2.SOLVEPNP_ITERATIVE)
            p = cv2.projectPoints(o, r, t, K2, d2)[0].reshape(-1, 2)
        else:
            und = cv2.fisheye.undistortPoints(c.reshape(-1, 1, 2), K2, d2.reshape(4, 1)).reshape(-1, 2)
            ok, r, t = cv2.solvePnP(o, und, np.eye(3), None, flags=cv2.SOLVEPNP_ITERATIVE)
            p = cv2.fisheye.projectPoints(o.reshape(-1, 1, 3), r, t, K2, d2.reshape(4, 1))[0].reshape(-1, 2)
        se += float(((p - c) ** 2).sum()); n += len(c)
    return float(np.sqrt(se / n))

rng = np.random.default_rng(3)
t0 = time.time(); cases = []
for key in sorted(set(keys.tolist())):
    lens_name, placement = key.split("/"); L = LENSES[lens_name]
    views = views_of(key)
    train = views[:len(views) - HELD_OUT] if placement == "everywhere" else views
    test = views_of(f"{lens_name}/everywhere")[-HELD_OUT:]
    draws = [rng.choice(len(train), N_VIEWS, replace=False) for _ in range(N_SESSIONS)]      # same draws for every model
    for model in MODELS:
        sessions = []
        for d in draws:
            objs = [train[i][0] for i in d]; imgs = [train[i][1] for i in d]
            t1 = time.time()
            try:
                rms, K2, d2, needed_guess = calibrate(model, objs, imgs)
            except cv2.error as e:
                sessions.append(dict(failed=True, error=str(e).splitlines()[-1][:120])); continue
            mean, worst, e, px = model_error(L, model, K2, d2, THETA_CAP[lens_name])
            rays = L.rays_of(px); theta = np.degrees(np.arccos(np.clip(rays[:, 2], -1, 1)))
            band_worst = {f"{a}-{b}": (float(e[(theta >= a) & (theta < b)].max()) if ((theta >= a) & (theta < b)).any() else None) for a, b in BANDS}
            sessions.append(dict(rms=rms, held_out_rms=held_out_rms(model, K2, d2, test), model_mean=mean, model_worst=worst,
                                 band_worst=band_worst, fx=float(K2[0, 0]), fy=float(K2[1, 1]), cx=float(K2[0, 2]), cy=float(K2[1, 2]),
                                 dist=[float(x) for x in d2], needed_guess=needed_guess, seconds=round(time.time() - t1, 2)))
        ok = [s for s in sessions if not s.get("failed")]
        cases.append(dict(lens=lens_name, placement=placement, model=model, terms=MODELS[model]["terms"], kind=MODELS[model]["kind"], sessions=sessions))
        print(f"{key:18s} {model:10s} failed {N_SESSIONS-len(ok):2d} guess {sum(s.get('needed_guess', False) for s in ok):2d}  rms {np.median([s['rms'] for s in ok]) if ok else float('nan'):.3f}  "
              f"held-out {np.median([s['held_out_rms'] for s in ok]) if ok else float('nan'):.3f}  worst {np.median([s['model_worst'] for s in ok]) if ok else float('nan'):7.2f}  "
              f"fx {np.median([s['fx'] for s in ok]) if ok else float('nan'):7.1f}  {time.time()-t0:.0f}s", flush=True)

json.dump(dict(opencv=cv2.__version__, sessions=N_SESSIONS, views=N_VIEWS, held_out_views=HELD_OUT, theta_cap_deg=THETA_CAP,
               bands_deg=[f"{a}-{b}" for a, b in BANDS], cases=cases), open("results/sessions.json", "w"), indent=1)
