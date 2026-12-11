"""Prints the tables of the guide from results/."""
import json, numpy as np
pool = json.load(open("results/pool_summary.json")); bias = json.load(open("results/bias.json"))
ses = json.load(open("results/sessions.json")); steep = json.load(open("results/steep.json"))
med = lambda c, k: float(np.median([s[k] for s in c["sessions"]]))

print("OpenCV", ses["opencv"])
print("\n## Detector against the geometric centroid (all views, mean px)")
for k, v in pool["pools"].items():
    print(f"{k}: detected {v['detected']}/{v['tried']}  vs truth {v['err_vs_truth_mean_px']:.3f}  vs expected centroid {v['err_vs_expected_mean_px']:.3f}")

print("\n## Offset by circle size in the image and tilt, pinhole lens, median px (max, n)")
sz = bias["size_bins_px"]; tl = bias["tilt_bins_deg"]
print("| Circle size in the image | " + " | ".join(f"{a} to {b}°" for a, b in zip(tl[:-1], tl[1:])) + " |")
for a, b in zip(sz[:-1], sz[1:]):
    row = []
    for ta, tb in zip(tl[:-1], tl[1:]):
        c = next(c for c in bias["cells"] if c["lens"] == "pinhole" and c["size_px"] == [a, b] and c["tilt_deg"] == [ta, tb])
        row.append(f"{c['offset_median_px']:.3f} (max {c['offset_max_px']:.2f}, n {c['n']})")
    print(f"| {a} to {b} px | " + " | ".join(row) + " |")
print("\n## Overall offset per pattern")
for k, v in bias["overall"].items():
    print(f"{k}: size {v['size_px_range'][0]:.0f}-{v['size_px_range'][1]:.0f} px (median {v['size_px_median']:.0f}); offset median {v['offset_median_px']:.3f} max {v['offset_max_px']:.3f}; detector median {v['measured_median_px']:.3f} max {v['measured_max_px']:.3f}")

print("\n## Sessions (medians of 20)")
print("| Lens | Pattern | Variant | RMS | Held out | fx - 1500 | Model mean | Model worst | Offset taken |")
for c in ses["cases"]:
    print(f"| {c['lens']} | {c['pattern']} | {c['variant']} | {med(c, 'rms'):.3f} | {med(c, 'held_out_rms'):.3f} | {med(c, 'fx') - 1500:+.2f} | {med(c, 'model_mean'):.3f} | {med(c, 'model_worst'):.3f} | {med(c, 'offset_taken_px'):.3f} |")

print("\n## Steep boards, 40 to 60°")
for l, v in steep["lenses"].items():
    print(l, {k: (round(x, 3) if isinstance(x, float) else x) for k, x in v.items() if not isinstance(x, dict)}, "raw", {k: round(x, 3) for k, x in v["raw"].items()}, "corrected", {k: round(x, 3) for k, x in v["corrected"].items()})
