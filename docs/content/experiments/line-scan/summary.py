"""Prints every number of the guide from results/results.json."""
import json, os, numpy as np
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results", "results.json")))
m = lambda v: float(np.median(v)); T = R["truth"]
print(f"OpenCV {R['opencv']}; {R['scans_per_row']} scans or profiles per row; medians unless stated")
print(f"truth: {T['mm_per_px']:.5f} mm/px at centre, {T['mm_per_line']} mm/line, skew {T['skew_deg']:.2f} deg, field {T['field_mm']:.1f} mm, scale at the ends {T['scale_ends'][0]:.4f} and {T['scale_ends'][1]:.4f} mm/px")
S = R["strip"]["runs"]
print("strip:", m([r["lines"] for r in S]), "lines; px per pitch left/centre/right", *(round(m([r["px_per_pitch"][k] for r in S]), 1) for k in ("left", "centre", "right")))
for t in ("linear", "projective", "full"): print(f"  {t:<11} rms {m([r[t]['rms_mm'] for r in S]):.4f} mm  max {m([r[t]['max_mm'] for r in S]):.4f}  mm/px {m([r[t]['mm_per_px'] for r in S]):.5f}")
print(f"  strip at 2 deg: rms {m([r['rms_mm'] for r in R['strip']['tilted']]):.4f}  mm/px {m([r['mm_per_px'] for r in R['strip']['tilted']]):.5f}")
F = R["strip"]["few_frames"]; print("  one noisy line: with band lines", sorted(set(r["hysteresis"]["lines"] for r in F)), f"rms {m([r['hysteresis']['rms_mm'] for r in F]):.4f}; plain crossings lines", sorted(set(r["plain"]["lines"] for r in F)), f"rms {m([r['plain']['rms_mm'] for r in F]):.3f}")
def row(name, rows):
    ok = [r for r in rows if r["found"]]
    if not ok: print(f"  {name:<10} found 0 of {len(rows)}"); return
    print(f"  {name:<10} found {len(ok)}  corner {m([r['corner_mean_px'] for r in ok]):.3f} px (worst {max(r['corner_max_px'] for r in ok):.2f})  mm/px {m([r['mm_per_px'] for r in ok]):.5f}  mm/line {m([r['mm_per_line'] for r in ok]):.6f} ({min(r['mm_per_line'] for r in ok):.6f}..{max(r['mm_per_line'] for r in ok):.6f})"
          f"  skew {m([r['skew_deg'] for r in ok]):+.3f} ({min(r['skew_deg'] for r in ok):+.3f}..{max(r['skew_deg'] for r in ok):+.3f})  rms {m([r['rms_mm'] for r in ok]):.4f} mm  max {m([r['max_mm'] for r in ok]):.4f}" + (f"  swing {m([r['motion_swing_mm'] for r in ok]):.3f}" if "motion_swing_mm" in ok[0] else ""))
print("scans")
for k in ("base", "rate_0.2", "rate_0.05", "angle_0", "angle_15", "ripple", "jitter"): row(k, R[k])
B = R["base"]
print("model terms on the base scans: parameters, rms mm, max mm")
for k in ("affine", "projective", "full", "cubic", "quintic"): print(f"  {k:<11} {B[0]['terms'][k]['parameters']:>2}  {m([r['terms'][k]['rms_mm'] for r in B]):.4f}  {m([r['terms'][k]['max_mm'] for r in B]):.4f}")
for e in ("0.5", "1.0"): print(f"  mm/line fixed {e} % high: rms {m([r['fixed_p'][e]['rms_mm'] for r in B]):.3f}  max {m([r['fixed_p'][e]['max_mm'] for r in B]):.3f}")
for f in ("3000", "8000"): print(f"  F0 {f}: mm/px {m([r['f0'][f]['mm_per_px'] for r in B]):.5f} rms {m([r['f0'][f]['rms_mm'] for r in B]):.4f}")
M = [r["metric"] for r in B if "metric" in r]
print("metric image:", [(round(x["across_mm"], 3), round(x["across_spread_mm"], 3), round(x["along_mm"], 3), round(x["along_spread_mm"], 3), round(x["angle_deg"], 2), x["width"], x["height"]) for x in M])
H = R["height"]
print(f"height 20 mm: mm/px {m([r['raised']['mm_per_px'] for r in H]):.5f} (belt {m([r['belt']['mm_per_px'] for r in H]):.5f}, truth raised {T['mm_per_px_raised']:.5f})  mm/line {m([r['raised']['mm_per_line'] for r in H]):.6f}  skew {m([r['raised']['skew_deg'] for r in H]):+.3f}"
      f"  width {m([r['width_mm'] for r in H]):.2f} (true {H[0]['true_width_mm']:.0f})  length {m([r['length_mm'] for r in H]):.2f} (true {H[0]['true_length_mm']:.0f})")
Z = R["normalize"]
print(f"CALIB_CB_NORMALIZE_IMAGE on the base scans: found {sum(r['found'] for r in Z)} of {len(Z)}, corner {m([r['normalize_px'] for r in Z if r['found']]):.3f} px against {m([r['plain_px'] for r in Z]):.3f} px without")
