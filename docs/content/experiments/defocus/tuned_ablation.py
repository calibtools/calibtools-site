"""Which detector setting lets the ChArUco reader through a 7 px disc? The mid-band poses rendered once at a 7 px disc
(and once at 5 px), read with the default parameters, with each tuned setting alone, and with all of them.
Run after pool.py: python tuned_ablation.py  (about 2 minutes). Writes results/tuned_ablation.json."""
import json, time, numpy as np, cv2
import lab

ARUCO = cv2.aruco
def make(**kw):
    dp = ARUCO.DetectorParameters(); cp = ARUCO.CharucoParameters()
    for k, v in kw.items():
        if k == "tryRefineMarkers": cp.tryRefineMarkers = v
        else: setattr(dp, k, v)
    return ARUCO.CharucoDetector(lab.BOARDS["charuco6"], cp, dp)

VARIANTS = {
    "default": {},
    "tryRefineMarkers": dict(tryRefineMarkers=True),
    "errorCorrectionRate 1.0": dict(errorCorrectionRate=1.0),
    "perspectiveRemovePixelPerCell 8, margin 0.3": dict(perspectiveRemovePixelPerCell=8, perspectiveRemoveIgnoredMarginPerCell=0.3),
    "adaptiveThreshWinSizeMax 73": dict(adaptiveThreshWinSizeMax=73, adaptiveThreshWinSizeStep=10),
    "polygonalApproxAccuracyRate 0.05": dict(polygonalApproxAccuracyRate=0.05),
    "all of the above": dict(tryRefineMarkers=True, errorCorrectionRate=1.0, perspectiveRemovePixelPerCell=8, perspectiveRemoveIgnoredMarginPerCell=0.3,
                             adaptiveThreshWinSizeMax=73, adaptiveThreshWinSizeStep=10, polygonalApproxAccuracyRate=0.05),
}
summary = json.load(open("results/pool_summary.json"))["bands"]["mid-700-1250"]
poses = list(zip(summary["rvec"], summary["tvec"]))
dets = {name: make(**kw) for name, kw in VARIANTS.items()}
out = {"opencv": cv2.__version__, "poses": len(poses), "discs": {}}
t0 = time.time()
for disc in (5, 7):
    rng = np.random.default_rng(31)
    res = {name: dict(read=0, corners=[], err=[]) for name in VARIANTS}
    for r, t in poses:
        img = lab.render("charuco6", r, t, rng, disc=disc); tr = lab.truth(r, t)
        for name, det in dets.items():
            cc, ci, _, _ = det.detectBoard(img)
            if ci is None or len(ci) < 6: continue
            cc = cc.reshape(-1, 2); res[name]["read"] += 1; res[name]["corners"].append(len(ci)); res[name]["err"].append(lab.corner_error(cc, ci.ravel(), tr)[0])
    out["discs"][str(disc)] = {name: dict(read=v["read"], corners_median=float(np.median(v["corners"])) if v["corners"] else None,
                                          corner_rms_median_px=float(np.median(v["err"])) if v["err"] else None) for name, v in res.items()}
    for name, v in res.items():
        print(f"disc {disc} {name:45s} read {v['read']:3d}/{len(poses)} corners {np.median(v['corners']) if v['corners'] else 0:.0f}", flush=True)
    print(f"{time.time() - t0:.0f}s")
json.dump(out, open("results/tuned_ablation.json", "w"), indent=1)
