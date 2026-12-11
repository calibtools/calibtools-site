"""20 sessions of 20 views for each lens and pattern, the same draws for every pattern; the last 30 detected views of each
pool are held out. Circle grids are calibrated twice: on the raw blob centers and with the predicted center offset taken out.
Writes results/sessions.json. About 3 minutes.
"""
import json, time, numpy as np, cv2
from lab import *

SESSIONS, VIEWS, HELD = 20, 20, 30
pool = np.load("results/pool.npz")
summary = json.load(open("results/pool_summary.json"))
cases, t0 = [], time.time()

def load(key):
    return {f: pool[f"{key}/{f}"] for f in ["det", "truth", "expected", "tilt", "view", "rvec", "tvec"]}

for lname, lens in LENSES.items():
    for pattern in PATTERNS:
        d = load(f"{lname}/{pattern}"); obj = pattern_obj(pattern); diam = pattern_diam(pattern)
        n = len(d["det"]); train = np.arange(n - HELD); held = np.arange(n - HELD, n)
        ho_obj = [obj] * HELD; ho_img = [d["det"][i] for i in held]
        variants = ["raw"] + (["corrected"] if diam else [])
        for variant in variants:
            rng = np.random.default_rng(5)                       # the same draws for every lens, pattern and variant
            sessions = []
            for s in range(SESSIONS):
                pick = rng.choice(train, VIEWS, replace=False)
                objs = [obj] * VIEWS; imgs = [d["det"][i] for i in pick]
                if variant == "raw":
                    rms, K2, d2, rvs, tvs = calibrate(objs, imgs); taken = 0.0
                else:
                    rms, K2, d2, rvs, tvs, taken = calibrate_corrected(diam, objs, imgs)
                mean_e, worst_e = model_error(lens, K2, d2)
                rec = dict(rms=rms, held_out_rms=held_out_rms(ho_obj, ho_img, K2, d2), fx=float(K2[0, 0]), fy=float(K2[1, 1]),
                           cx=float(K2[0, 2]), cy=float(K2[1, 2]), k1=float(d2[0]), model_mean=mean_e, model_worst=worst_e, offset_taken_px=taken)
                if variant == "corrected":                       # held-out views with their own predicted offsets taken out
                    fixed = []
                    for o, p in zip(ho_obj, ho_img):
                        _, rv, tv = cv2.solvePnP(o, p, K2, d2, flags=cv2.SOLVEPNP_ITERATIVE)
                        cen, ctr = model_expected_centers(diam, rv, tv, K2, d2); fixed.append(p - (cen - ctr))
                    rec["held_out_rms_corrected"] = held_out_rms(ho_obj, fixed, K2, d2)
                sessions.append(rec)
            med = lambda k: float(np.median([x[k] for x in sessions]))
            cases.append(dict(lens=lname, pattern=pattern, variant=variant, diam_mm=diam, train_views=int(len(train)), sessions=sessions))
            print(f"{lname}/{pattern}/{variant}: rms {med('rms'):.3f}  held-out {med('held_out_rms'):.3f}  fx {med('fx'):.1f} (true {lens.f:.0f})  "
                  f"cx {med('cx') - W / 2:+.2f} cy {med('cy') - H / 2:+.2f}  model mean {med('model_mean'):.3f} worst {med('model_worst'):.3f} px  "
                  f"offset taken {med('offset_taken_px'):.3f}  [{time.time() - t0:.0f} s]", flush=True)

json.dump({"opencv": cv2.__version__, "sessions": SESSIONS, "views": VIEWS, "held_out_views": HELD, "true_f_px": 1500.0,
           "true_c_px": [W / 2, H / 2], "cases": cases}, open("results/sessions.json", "w"), indent=1)
