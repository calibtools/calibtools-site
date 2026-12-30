"""Renders the four ChArUco boards and the checkerboard at the same poses and runs every reader on each image.
Run: python pool.py  (about 15 minutes). Writes results/pool.npz (corners and ids per board, reader, condition and pose;
the images are not kept) and results/pool_summary.json. Also writes 20 images of the 22 mm board, sharp, to
/tmp/charuco-refine/ for refine_check.py."""
import json, os, time, numpy as np, cv2
import lab

# band name: (distance range in mm, defocus disc diameters in px, number of poses). The mid band has 43 px squares at 1 m.
BANDS = {
    "mid-700-1250": ((700, 1250), [0, 3, 5], 100),
    "near-450-650": ((450, 650), [0, 10], 60),
}
CHECKER = {"checker-sb": lab.detect_checker_sb, "checker-legacy11": lambda im: lab.detect_checker_legacy(im, 5),
           "checker-legacy21": lambda im: lab.detect_checker_legacy(im, 10)}
rng = np.random.default_rng(31)
os.makedirs("/tmp/charuco-refine", exist_ok=True)
t0 = time.time(); rows = []; summary = {"opencv": cv2.__version__, "marker_mm": lab.MARKER_MM, "square_mm": lab.SQ, "bands": {}}
for band, (z_range, discs, n_poses) in BANDS.items():
    poses = [lab.good_pose(rng, z_range) for _ in range(n_poses)]
    truths = [lab.truth(r, t) for r, t in poses]
    sq = [float(np.median(np.linalg.norm(np.diff(tr.reshape(lab.ROWS - 1, lab.COLS - 1, 2), axis=1), axis=2))) for tr in truths]
    summary["bands"][band] = dict(z_mm=list(z_range), poses=n_poses, square_px_median=float(np.median(sq)),
                                  square_px_min=float(min(sq)), square_px_max=float(max(sq)), discs={})
    for disc in discs:
        names = [(k, r) for k in lab.MARKER_MM for r in lab.READERS] + [("checker", r) for r in CHECKER]
        counts = {n: dict(read=0, corners=[], rms=[], worst=[]) for n in names}
        for p, ((r, t), tr) in enumerate(zip(poses, truths)):
            for kind in lab.BOARDS:
                img = lab.render(kind, r, t, rng, disc=disc)
                if band == "mid-700-1250" and disc == 0 and kind == "mk22" and p < 20:
                    cv2.imwrite(f"/tmp/charuco-refine/view_{p:02d}.png", img)
                res = lab.read_all(img, kind) if kind != "checker" else {n: fn(img) for n, fn in CHECKER.items()}
                for reader, (cc, ci) in res.items():
                    key = (kind, reader)
                    if ci is None:
                        rows.append(dict(band=band, disc=disc, board=kind, reader=reader, pose=p, ids=None, corners=None)); continue
                    e_rms, e_worst = lab.corner_error(cc, ci, tr, nearest=(kind == "checker"))
                    c = counts[key]; c["read"] += 1; c["corners"].append(len(ci)); c["rms"].append(e_rms); c["worst"].append(e_worst)
                    rows.append(dict(band=band, disc=disc, board=kind, reader=reader, pose=p, ids=ci, corners=cc))
        summary["bands"][band]["discs"][str(disc)] = {
            f"{k}/{r}": dict(read=c["read"], of=n_poses, corners_median=float(np.median(c["corners"])) if c["corners"] else None,
                             corner_rms_median_px=float(np.median(c["rms"])) if c["rms"] else None,
                             corner_rms_p90_px=float(np.percentile(c["rms"], 90)) if c["rms"] else None,
                             corner_worst_px=float(max(c["worst"])) if c["worst"] else None)
            for (k, r), c in counts.items()}
        print(band, "disc", disc, " ".join(f"{k}/{r}:{c['read']}/{n_poses}:{np.median(c['rms']) if c['rms'] else 0:.3f}" for (k, r), c in counts.items()),
              f"{time.time() - t0:.0f}s", flush=True)
    summary["bands"][band]["rvec"] = [list(map(float, r)) for r, t in poses]
    summary["bands"][band]["tvec"] = [list(map(float, t)) for r, t in poses]
    summary["bands"][band]["square_px"] = sq

np.savez_compressed("results/pool.npz", opencv=cv2.__version__,
                    band=np.array([r["band"] for r in rows]), disc=np.array([r["disc"] for r in rows]),
                    board=np.array([r["board"] for r in rows]), reader=np.array([r["reader"] for r in rows]),
                    pose=np.array([r["pose"] for r in rows]),
                    ids=np.array([r["ids"] for r in rows], dtype=object), corners=np.array([r["corners"] for r in rows], dtype=object))
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print("done", f"{time.time() - t0:.0f}s")
