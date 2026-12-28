"""Renders the three boards at the same poses through growing defocus discs and runs every detector on each image.
Run: python pool.py  (about 12 minutes). Writes results/pool.npz (corners and ids per detector, condition and pose; the
images are not kept) and results/pool_summary.json. Also writes 20 checkerboard and 20 ChArUco images at a 10 px disc
to /tmp/defocus/{checker,charuco}/ for blur_check.py."""
import json, os, time, numpy as np, cv2
import lab

# band name: (distance range in mm, defocus disc diameters in px, number of poses). The mid band has 43 px squares at 1 m.
BANDS = {
    "mid-700-1250": ((700, 1250), [0, 3, 5, 7, 10, 14, 20, 28], 100),
    "near-450-650": ((450, 650), [0, 10, 20, 28, 40], 60),
}
rng = np.random.default_rng(31)
for d in ("checker", "charuco"): os.makedirs(f"/tmp/defocus/{d}", exist_ok=True)
t0 = time.time(); rows = []; summary = {"opencv": cv2.__version__, "bands": {}}
for band, (z_range, discs, n_poses) in BANDS.items():
    poses = [lab.good_pose(rng, z_range) for _ in range(n_poses)]
    truths = [lab.truth(r, t) for r, t in poses]
    sq = [float(np.median(np.linalg.norm(np.diff(tr.reshape(lab.ROWS - 1, lab.COLS - 1, 2), axis=1), axis=2))) for tr in truths]
    summary["bands"][band] = dict(z_mm=list(z_range), poses=n_poses, square_px_median=float(np.median(sq)),
                                  square_px_min=float(min(sq)), square_px_max=float(max(sq)), discs={})
    for disc in discs:
        counts = {name: dict(read=0, corners=[], rms=[], worst=[], seconds=0.0) for name in lab.DETECTORS}
        for p, ((r, t), tr) in enumerate(zip(poses, truths)):
            imgs = {kind: lab.render(kind, r, t, rng, disc=disc) for kind in lab.BOARDS}
            if band == "mid-700-1250" and disc == 10 and p < 20:
                cv2.imwrite(f"/tmp/defocus/checker/view_{p:02d}.png", imgs["checker"])
                cv2.imwrite(f"/tmp/defocus/charuco/view_{p:02d}.png", imgs["charuco6"])
            for name, (kind, fn) in lab.DETECTORS.items():
                t1 = time.time(); cc, ci = fn(imgs[kind]); counts[name]["seconds"] += time.time() - t1
                if ci is None:
                    rows.append(dict(band=band, disc=disc, det=name, pose=p, ids=None, corners=None)); continue
                e_rms, e_worst = lab.corner_error(cc, ci, tr)
                counts[name]["read"] += 1; counts[name]["corners"].append(len(ci)); counts[name]["rms"].append(e_rms); counts[name]["worst"].append(e_worst)
                rows.append(dict(band=band, disc=disc, det=name, pose=p, ids=ci, corners=cc))
        summary["bands"][band]["discs"][str(disc)] = {
            name: dict(read=c["read"], of=n_poses, corners_median=float(np.median(c["corners"])) if c["corners"] else None,
                       corner_rms_median_px=float(np.median(c["rms"])) if c["rms"] else None,
                       corner_worst_px=float(max(c["worst"])) if c["worst"] else None, seconds_per_image=c["seconds"] / n_poses)
            for name, c in counts.items()}
        print(band, "disc", disc, " ".join(f"{n}:{c['read']}/{n_poses}" for n, c in counts.items()), f"{time.time() - t0:.0f}s", flush=True)
    summary["bands"][band]["rvec"] = [list(map(float, r)) for r, t in poses]
    summary["bands"][band]["tvec"] = [list(map(float, t)) for r, t in poses]
    summary["bands"][band]["square_px"] = sq

np.savez_compressed("results/pool.npz", opencv=cv2.__version__,
                    band=np.array([r["band"] for r in rows]), disc=np.array([r["disc"] for r in rows]),
                    det=np.array([r["det"] for r in rows]), pose=np.array([r["pose"] for r in rows]),
                    ids=np.array([r["ids"] for r in rows], dtype=object), corners=np.array([r["corners"] for r in rows], dtype=object))
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print("done", f"{time.time() - t0:.0f}s")
