"""The ChArUco board (6 x 6 dictionary) rendered at the saved mid-band poses and read by the two plain checkerboard
readers, which ignore the markers, at the discs where the marker reader gave up. 20 sessions of 20 views per disc and
reader, with the same draws as run.py. Run after pool.py: python as_checker.py  (about 5 minutes). Writes results/as_checker.json."""
import json, time, numpy as np, cv2
import lab

DISCS = [0, 5, 7, 10, 14, 20]
SESSIONS, VIEWS = 20, 20
READERS = {"charuco6-as-checker-sb": lab.detect_checker_sb, "charuco6-as-checker-legacy": lab.detect_checker_legacy}
summary = json.load(open("results/pool_summary.json"))["bands"]["mid-700-1250"]
poses = list(zip(summary["rvec"], summary["tvec"]))
rng = np.random.default_rng(31)
out = {"opencv": cv2.__version__, "band": "mid-700-1250", "sessions": SESSIONS, "views": VIEWS, "cases": []}
t0 = time.time()
for disc in DISCS:
    got = {name: [] for name in READERS}; errs = {name: [] for name in READERS}
    for r, t in poses:
        img = lab.render("charuco6", r, t, rng, disc=disc); tr = lab.truth(r, t)
        for name, fn in READERS.items():
            cc, ci = fn(img)
            if ci is None: continue
            got[name].append((ci, cc)); errs[name].append(lab.corner_error(cc, ci, tr)[0])
    for name in READERS:
        views = got[name]
        case = dict(disc=disc, det=name, read=len(views), of=len(poses),
                    corner_rms_median_px=float(np.median(errs[name])) if errs[name] else None, sessions=[])
        if len(views) >= VIEWS:
            for s in range(SESSIONS):
                srng = np.random.default_rng(1000 * disc + s)
                pick = srng.choice(len(views), VIEWS, replace=False)
                objs = [lab.OBJ[views[i][0]] for i in pick]; imgs = [views[i][1] for i in pick]
                rms, K2, d2, _, _ = cv2.calibrateCamera(objs, imgs, (lab.W, lab.H), None, None)
                mean, worst = lab.model_error(K2, d2)
                case["sessions"].append(dict(rms=float(rms), fx=float(K2[0, 0]), model_mean=min(mean, 1e6), model_worst=min(worst, 1e6)))
        ok = case["sessions"]
        print(f"disc {disc:2d} {name:28s} read {len(views):3d}/{len(poses)}",
              (f"corner rms {case['corner_rms_median_px']:.3f} rms {np.median([x['rms'] for x in ok]):.3f} fx {np.median([x['fx'] for x in ok]):.1f} "
               f"model worst {np.median([x['model_worst'] for x in ok]):.2f}" if ok else "no calibration"), f"{time.time() - t0:.0f}s", flush=True)
        out["cases"].append(case)
    json.dump(out, open("results/as_checker.json", "w"), indent=1)
