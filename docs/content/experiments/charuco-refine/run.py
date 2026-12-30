"""20 calibration sessions of 20 views for every band, defocus disc, board and reader that read at least 20 views.
Run after pool.py: python run.py  (about 12 minutes). Writes results/sessions.json."""
import json, time, numpy as np, cv2
import lab

SESSIONS, VIEWS = 20, 20
P = np.load("results/pool.npz", allow_pickle=True)
summary = json.load(open("results/pool_summary.json"))
out = {"opencv": cv2.__version__, "sessions": SESSIONS, "views": VIEWS, "cases": []}
t0 = time.time()
for band, b in summary["bands"].items():
    for disc_s, readers in b["discs"].items():
        disc = int(disc_s)
        for name in readers:
            board, reader = name.split("/")
            sel = np.where((P["band"] == band) & (P["disc"] == disc) & (P["board"] == board) & (P["reader"] == reader))[0]
            views = [(P["ids"][i], P["corners"][i]) for i in sel if P["ids"][i] is not None]
            case = dict(band=band, disc=disc, board=board, reader=reader, read=len(views), of=int(len(sel)), sessions=[])
            if len(views) >= VIEWS:
                for s in range(SESSIONS):
                    rng = np.random.default_rng(1000 * disc + s + (50000 if band.startswith("near") else 0))   # same seed for every reader: when all read every view, they calibrate from the same views
                    pick = rng.choice(len(views), VIEWS, replace=False)
                    objs = [lab.OBJ[views[i][0]] for i in pick]; imgs = [views[i][1] for i in pick]
                    rms, K2, d2, _, _ = cv2.calibrateCamera(objs, imgs, (lab.W, lab.H), None, None)
                    mean, worst = lab.model_error(K2, d2)
                    case["sessions"].append(dict(rms=float(rms), fx=float(K2[0, 0]), fy=float(K2[1, 1]), cx=float(K2[0, 2]), cy=float(K2[1, 2]),
                                                 k1=float(d2.ravel()[0]), model_mean=min(mean, 1e6), model_worst=min(worst, 1e6),
                                                 corners=int(sum(len(o) for o in objs))))
            ok = case["sessions"]
            print(f"{band} disc {disc:2d} {board:8s} {reader:18s} read {len(views):3d}/{len(sel)}",
                  (f"rms {np.median([x['rms'] for x in ok]):.3f} fx {np.median([x['fx'] for x in ok]):.1f} "
                   f"model worst {np.median([x['model_worst'] for x in ok]):.2f} mean {np.median([x['model_mean'] for x in ok]):.3f}" if ok else "no calibration"),
                  f"{time.time() - t0:.0f}s", flush=True)
            out["cases"].append(case)
json.dump(out, open("results/sessions.json", "w"), indent=1)
