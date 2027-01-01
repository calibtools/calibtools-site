"""Reads results/pool.npz and writes results/analysis.json: for every band, disc and reader the share of corners that
cornerSubPix returned unchanged (it gives the starting point back when its solution moves more than the half-width),
the share of views whose corner RMS is over 1 px, and the median error of the border and interior corners.
Run after pool.py: python analyze.py"""
import json, numpy as np
import lab

P = np.load("results/pool.npz", allow_pickle=True)
summary = json.load(open("results/pool_summary.json"))
out = {"opencv": summary["opencv"], "bands": {}}
for band, b in summary["bands"].items():
    lab.set_lens(b["lens"])
    truths = [lab.truth(r, t) for r, t in zip(b["rvec"], b["tvec"])]
    out["bands"][band] = {"square_px_median": b["square_px_median"], "discs": {}}
    for disc_s in b["discs"]:
        disc = int(disc_s)
        raw = {}
        for i in np.where((P["band"] == band) & (P["disc"] == disc) & (P["reader"] == "raw"))[0]:
            raw[int(P["pose"][i])] = np.asarray(P["corners"][i], np.float32)
        res = {}
        for reader in lab.READERS:
            sel = np.where((P["band"] == band) & (P["disc"] == disc) & (P["reader"] == reader))[0]
            unchanged = total = 0; rms = []; border = []; inner = []; moved = []
            for i in sel:
                c = P["corners"][i]
                if c is None: continue
                c = np.asarray(c, np.float32)
                p = int(P["pose"][i]); d, j = lab.match(c, truths[p])
                rms.append(float(np.sqrt(np.mean(d ** 2)))); border.append(float(np.sqrt(np.mean(d[lab.BORDER[j]] ** 2)))); inner.append(float(np.sqrt(np.mean(d[~lab.BORDER[j]] ** 2))))
                if reader.startswith("win") and raw.get(p) is not None:
                    m = np.linalg.norm(c - raw[p], axis=1); unchanged += int((m == 0).sum()); total += len(m); moved.extend(m[m > 0])
            res[reader] = dict(read=len(rms), unchanged_share=(unchanged / total if total else None),
                               views_over_1px=int(sum(r > 1 for r in rms)), views_over_0p1px=int(sum(r > 0.1 for r in rms)),
                               corner_rms_median_px=float(np.median(rms)), corner_rms_p90_px=float(np.percentile(rms, 90)),
                               border_rms_median_px=float(np.median(border)), inner_rms_median_px=float(np.median(inner)),
                               move_from_raw_median_px=(float(np.median(moved)) if moved else None))
        out["bands"][band]["discs"][disc_s] = res
        print(band, disc, " ".join(f"{r}:{v['corner_rms_median_px']:.3f}/{(v['unchanged_share'] or 0) * 100:.0f}%/{v['views_over_1px']}" for r, v in res.items()))
json.dump(out, open("results/analysis.json", "w"), indent=1)
