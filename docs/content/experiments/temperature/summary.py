"""Prints the tables of the guide from results/*.json."""
import json, numpy as np
D = json.load(open("results/drift.json")); B = json.load(open("results/board.json")); Wm = json.load(open("results/warmup.json")); A = json.load(open("results/arithmetic.json"))
med = lambda v: float(np.median(v))
R = D["results"]; cam = D["camera"]
print(f"camera: {cam['W']} x {cam['H']}, f {cam['f_px']:.1f} px, k1 {cam['k1']}, corner radius {cam['corner_radius_px']:.0f} px, {D['sessions']} sessions, {D['views']} cold views, {D['warm_views']} warm views")
print(f"cold calibration: rms {med([r['cold']['rms'] for r in R]):.3f}, fx off {med([r['cold']['f_pct_off'] for r in R]):+.3f} %, worst model {med([r['cold']['model'][1] for r in R]):.2f} px\n")
print("| Drift since the calibration | RMS | Solved distance | Model error, mean | Worst | Worst, refit 3 views | Worst, recalibrated 12 views |")
for c in D["cases"]:
    n = c["name"]; o = [r["cases"][n]["old"] for r in R]; t = [r["cases"][n]["touch_up"] for r in R]; rc = [r["cases"][n]["recalibrated"] for r in R]
    pp = np.hypot(*c["pp_shift_px"])
    label = (f"Focal length +{c['f_pct']:g} %" if c["f_pct"] else "") + (" and " if c["f_pct"] and pp else "") + (f"principal point moved {pp:.1f} px" if pp else "")
    print(f"| {label} | {med([x['rms'] for x in o]):.3f} | {med([x['dz_pct_mean'] for x in o]):+.2f} % | {med([x['model'][0] for x in o]):.2f} | {med([x['model'][1] for x in o]):.2f} | {med([x['model'][1] for x in t]):.2f} | {med([x['model'][1] for x in rc]):.2f} |")
pp = np.hypot(*D["cases"][5]["pp_shift_px"]); ang = np.degrees(np.arctan(pp / cam["f_px"]))
print(f"\nprincipal point {pp:.1f} px = apparent rotation {ang:.3f} deg = {np.tan(np.radians(ang)) * 1000:.2f} mm sideways at 1 m")
print("recalibrated pp move (px), medians:", {c["name"]: round(med([r["cases"][c["name"]]["recalibrated"]["pp_move_px"] for r in R]), 1) for c in D["cases"]})
print("\n| Board larger than its file says | RMS | Focal length | Solved distance | Model error, worst |")
for c in B["cases"]:
    s = c["sessions"]
    print(f"| +{c['board_larger_pct']:g} % | {med([x['rms'] for x in s]):.3f} | {med([x['f_pct_off'] for x in s]):+.3f} % | {med([x['dz_pct_mean'] for x in s]):+.3f} % | {med([x['model'][1] for x in s]):.2f} |")
print("\n| Material | Expansion | Per 10 K | 400 mm board | Distance at 1 m |")
for r in A["rows"]:
    print(f"| {r['material']} | {r['cte_ppm_per_k']:g} ppm/K | {r['pct_per_10k']:.3f} % | {r['board_mm_per_10k']:.3f} mm | {r['range_mm_at_1m_per_10k']:.2f} mm |")
print(f"\nbarrel: {A['barrel_pct_per_10k']:.3f} % per 10 K, {A['barrel_corner_px_per_10k']:.2f} px at the corner")
w = Wm["warmup"]
print(f"\nwarm-up: {Wm['f_end_pct']} % end, tau {Wm['tau_min']} min, pp {Wm['pp_end_px']}; fitted at 10/30/60 min: {[round(w[m]['scale_ppm']) for m in (10,30,60)]} ppm, true {[round(w[m]['true_scale_ppm']) for m in (10,30,60)]}")
print(f"scale fit error: std {Wm['scale_fit_error_ppm']['std']:.1f} ppm, max {Wm['scale_fit_error_ppm']['max_abs']:.1f}; steady run std {Wm['steady_scale_ppm']['std']:.1f} ppm, max {Wm['steady_scale_ppm']['max_abs']:.1f} ppm, shift max {Wm['steady_shift_px']['max_abs']:.3f} px")
