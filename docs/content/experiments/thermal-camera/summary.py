"""Prints every number of the guide from results/results.json."""
import json, os, numpy as np
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results", "results.json")))
def cell(d):
    e = "-" if d["error_px"] is None else f"{d['error_px']:.2f}"
    return f"{d['found']:>2} {e:>5}" + (f" w{d['wrong']}" if d["wrong"] else "")
def table(title, rows, cols):
    print(title); print("  " + " | ".join(["row".ljust(14)] + [c.ljust(12) for c in cols]))
    for k, row in rows.items(): print("  " + " | ".join([k.ljust(14)] + [cell(row[c]).ljust(12) for c in cols]))
print(f"OpenCV {R['opencv']}, {R['views']} views per row; cell = boards found, median corner error px, w = wrong grids returned")
c = R["conversion"]
print("conversion, pattern contrast after conversion:", c["contrast"])
table("conversion", {a: {d: c[f"{a}.{d}"] for d in ("classic", "sb")} for a in ("top8", "top8_stretch", "stretch16")}, ["classic", "sb"])
table("contrast, frame as it is", {k: {d: v["raw." + d] for d in ("classic", "sb", "dots_default", "dots_tuned")} for k, v in R["contrast"].items()}, ["classic", "sb", "dots_default", "dots_tuned"])
table("contrast, after stretch", {k: {d: v["stretched." + d] for d in ("classic", "sb", "sb_subpix", "sb_2x", "dots_default", "dots_tuned")} for k, v in R["contrast"].items()}, ["classic", "sb", "sb_subpix", "sb_2x", "dots_default", "dots_tuned"])
for t in ("blur", "spread"): table(t, R[t], ["classic", "sb", "sb_subpix", "sb_2x", "dots_tuned"])
table("polarity", R["polarity"], ["classic", "sb", "dots_dark", "dots_light"])
table("room", R["room"], ["sb", "sb_normalize"])
print(f"calibration, {R['runs']} runs of {R['views_per_run']} views: median views used, wrong views in all runs, then median RMS px, median focal error %, median and worst camera error px")
for n, rows in R["calibration"].items():
    for key, runs in rows.items():
        line = f"  {n:<11}{key:<12} views {np.median([r['views'] for r in runs]):>4.0f} wrong {sum(r['wrong_views'] for r in runs):>2}"
        for kind in ("as_returned", "wrong_removed"):
            ok = [r[kind] for r in runs if r[kind]]
            if not ok: line += f" | {kind}: none"; continue
            line += f" | {kind} n{len(ok)}: rms {np.median([o['rms'] for o in ok]):.3f} f {np.median([o['f_error_pct'] for o in ok]):+.2f} absf {np.median([abs(o['f_error_pct']) for o in ok]):.2f} cam {np.median([o['model_px'] for o in ok]):.2f} worst {max(o['model_px'] for o in ok):.2f} pp {np.median([o['principal_px'] for o in ok]):.2f}"
        print(line)
print("extrinsics, 6 runs of 20 pairs")
for e in R["extrinsics"]: print(f"  rms {e['rms']:.3f}  translation {e['translation_error_mm']:.2f} mm  baseline {e['baseline_error_mm']:.3f} mm  rotation {e['rotation_error_deg']:.3f} deg  overlay worst px at 1, 3, 10 m: {e['overlay_px']['1000']['worst']:.2f} {e['overlay_px']['3000']['worst']:.2f} {e['overlay_px']['10000']['worst']:.2f}")
