"""Renders the checkerboard at every pose of every band and runs every reader on each image.
Run: python pool.py  (about 10 minutes). Writes results/pool.npz (corners per band, lens, disc, reader and pose; the images
are not kept) and results/pool_summary.json. Also writes 20 sharp images of the mid band to /tmp/subpix-window/ for
window_check.py."""
import json, os, time, numpy as np, cv2
import lab

# band name: (lens, distance range in mm, defocus disc diameters in px, number of poses)
BANDS = {
    "far-1400-2000": ("normal", (1400, 2000), [0, 3, 5], 60),        # 26 px squares in the median
    "mid-700-1250": ("normal", (700, 1250), [0, 5, 10, 14], 80),     # 41 px
    "near-450-650": ("normal", (450, 650), [0, 10, 20], 60),         # 76 px
    "wide-350-650": ("wide", (350, 650), [0], 60),                   # 48 px, the wide lens with curved lines
}
rng = np.random.default_rng(41)
os.makedirs("/tmp/subpix-window", exist_ok=True); os.makedirs("results", exist_ok=True)
t0 = time.time(); rows = []; summary = {"opencv": cv2.__version__, "square_mm": lab.SQ, "readers": lab.READERS, "bands": {}}
for band, (lens, z_range, discs, n_poses) in BANDS.items():
    lab.set_lens(lens)
    poses = [lab.good_pose(rng, z_range) for _ in range(n_poses)]
    truths = [lab.truth(r, t) for r, t in poses]
    sq = [float(np.median(np.linalg.norm(np.diff(tr.reshape(lab.ROWS - 1, lab.COLS - 1, 2), axis=1), axis=2))) for tr in truths]
    summary["bands"][band] = dict(lens=lens, z_mm=list(z_range), poses=n_poses, square_px_median=float(np.median(sq)),
                                  square_px_min=float(min(sq)), square_px_max=float(max(sq)), discs={})
    for disc in discs:
        counts = {r: dict(read=0, rms=[], worst=[], border=[], inner=[]) for r in lab.READERS}
        for p, ((r, t), tr) in enumerate(zip(poses, truths)):
            img = lab.render(r, t, rng, disc=disc)
            if band == "mid-700-1250" and disc == 0 and p < 20:
                cv2.imwrite(f"/tmp/subpix-window/view_{p:02d}.png", img)
            for reader, cc in lab.read_all(img).items():
                if cc is None:
                    rows.append(dict(band=band, disc=disc, reader=reader, pose=p, corners=None)); continue
                e_rms, e_worst, e_border, e_inner = lab.corner_error(cc, tr)
                c = counts[reader]; c["read"] += 1; c["rms"].append(e_rms); c["worst"].append(e_worst); c["border"].append(e_border); c["inner"].append(e_inner)
                rows.append(dict(band=band, disc=disc, reader=reader, pose=p, corners=cc))
        summary["bands"][band]["discs"][str(disc)] = {
            r: dict(read=c["read"], of=n_poses,
                    corner_rms_median_px=float(np.median(c["rms"])) if c["rms"] else None,
                    corner_rms_p90_px=float(np.percentile(c["rms"], 90)) if c["rms"] else None,
                    corner_worst_px=float(max(c["worst"])) if c["worst"] else None,
                    border_rms_median_px=float(np.median(c["border"])) if c["border"] else None,
                    inner_rms_median_px=float(np.median(c["inner"])) if c["inner"] else None)
            for r, c in counts.items()}
        print(band, "disc", disc, " ".join(f"{r}:{c['read']}/{n_poses}:{np.median(c['rms']) if c['rms'] else 0:.3f}" for r, c in counts.items()),
              f"{time.time() - t0:.0f}s", flush=True)
    summary["bands"][band]["rvec"] = [list(map(float, r)) for r, t in poses]
    summary["bands"][band]["tvec"] = [list(map(float, t)) for r, t in poses]
    summary["bands"][band]["square_px"] = sq

np.savez_compressed("results/pool.npz", opencv=cv2.__version__,
                    band=np.array([r["band"] for r in rows]), disc=np.array([r["disc"] for r in rows]),
                    reader=np.array([r["reader"] for r in rows]), pose=np.array([r["pose"] for r in rows]),
                    corners=np.array([r["corners"] for r in rows], dtype=object))
json.dump(summary, open("results/pool_summary.json", "w"), indent=1)
print("done", f"{time.time() - t0:.0f}s")
