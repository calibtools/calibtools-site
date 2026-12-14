"""The lens stays focused at 500 mm and the board is 800 to 1250 mm away, so it is out of focus. The amount of blur
follows the aperture: the defocus disc for each f-number from the thin-lens formula. 10 sessions of 20 views per
f-number, plus a sharp reference. Writes results/blur.json. About 12 minutes."""
import json, time, numpy as np, cv2
import lab

SESSIONS, VIEWS = 10, 20
F_NUMBERS = [None, 16, 8, 5.6, 4, 2.8, 2, 1.4]      # None = in focus
lens = lab.Lens(500.0, (800, 1250))                 # refocused for 500 mm, but the board stays at the far distance
out = {"opencv": cv2.__version__, "sessions": SESSIONS, "views": VIEWS, "focus_mm": lens.focus_mm, "object_mm": list(lens.z_range),
       "f_px": lens.f, "cases": []}
t0 = time.time()
for N in F_NUMBERS:
    disc = 0.0 if N is None else lab.blur_disc_px(lens.focus_mm, 1000.0, N)
    case = {"f_number": N, "disc_px": disc, "sessions": []}
    for s in range(SESSIONS):
        rng = np.random.default_rng(5000 + s)
        objs, imgs, tried, errs = [], [], 0, []
        while len(imgs) < VIEWS and tried < 4 * VIEWS:
            r, t = lab.good_pose(lens, rng); tried += 1
            p = lab.detect(lab.render(lens, r, t, rng, disc=disc))
            if p is None: continue
            objs.append(lab.OBJ); imgs.append(p); errs.append(np.linalg.norm(p - lab.truth(lens, r, t), axis=1).mean())
        if len(imgs) < 6:
            case["sessions"].append({"tried": tried, "detected": len(imgs)}); continue
        rms, K2, d2, _, _ = lab.calibrate(objs, imgs)
        case["sessions"].append({"tried": tried, "detected": len(imgs), "corner_err_px": float(np.mean(errs)), "rms": rms,
                                 "fx": float(K2[0, 0]), "f_pct_off": float((K2[0, 0] / lens.f - 1) * 100), "model": lab.model_error(lens, K2, d2)})
    ok = [x for x in case["sessions"] if "rms" in x]
    print(f"f/{N}: disc {disc:.1f} px, detected {sum(x['detected'] for x in case['sessions'])}/{sum(x['tried'] for x in case['sessions'])}, "
          + (f"corner err {np.median([x['corner_err_px'] for x in ok]):.3f}, rms {np.median([x['rms'] for x in ok]):.3f}, "
             f"model worst {np.median([x['model'][1] for x in ok]):.2f} px, f off {np.median([x['f_pct_off'] for x in ok]):+.3f}%" if ok else "no calibration")
          + f"  {time.time() - t0:.0f}s", flush=True)
    out["cases"].append(case)
    json.dump(out, open("results/blur.json", "w"), indent=1)
