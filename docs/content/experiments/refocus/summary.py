"""Prints the tables of the guide from results/*.json."""
import json, numpy as np
med = lambda v: float(np.median(v))
A = json.load(open("results/arithmetic.json")); S = json.load(open("results/sessions.json")); B = json.load(open("results/blur.json"))
G = json.load(open("results/gap.json"))["rows"]; P = json.load(open("results/shifted.json"))["results"]
R = S["results"]
print("## focal length change in % (thin lens moved as a unit)")
print("| Lens | inf to 2 m | 2 m to 1 m | 1 m to 0.5 m | 0.5 m to 0.3 m |\n|---|---|---|---|---|")
for F in A["lenses_mm"]:
    print(f"| {F} mm | " + " | ".join(f"{p:.1f}" for p in A["pct"][str(F)]) + " |")
c = A["camera"]
print(f"\ncamera: {c['F_mm']} mm lens, {c['pitch_um']} um pixels, {c['W']} x {c['H']}; f {c['f_px_far']} px focused at {c['far_focus_mm']:.0f} mm, {c['f_px_near']} px at {c['near_focus_mm']:.0f} mm; "
      f"{c['focal_change_pct']:.2f} %, {c['corner_shift_px']} px at the image corner; horizontal field {c['fov_h_deg_far']} deg")
print("\n## after the refocus, medians over 20 sessions")
print("| Calibration used after refocusing to 0.5 m | RMS | Focal length off | Distance off | Model error, mean | worst |\n|---|---|---|---|---|---|")
o = [r["old_on_near"] for r in R]
print(f"| The old one, as it is | {med([x['rms'] for x in o]):.3f} | {med([x['f_pct_off'] for x in o]):+.2f} % | {med([x['dz_pct_mean'] for x in o]):+.2f} % | {med([x['model'][0] for x in o]):.2f} | {med([x['model'][1] for x in o]):.2f} |")
for n in S["touch_up_views"]:
    t = [r["touch_up"][str(n)] for r in R]
    print(f"| Focal length refitted from {n} new {'view' if n == 1 else 'views'} | {med([x['rms_all'] for x in t]):.3f} | {med([x['f_pct_off'] for x in t]):+.3f} % | {med([x['dz_pct_mean'] for x in t]):+.3f} % | {med([x['model'][0] for x in t]):.2f} | {med([x['model'][1] for x in t]):.2f} |")
rc = [r["recalibrated"] for r in R]
print(f"| Full recalibration, 20 new views | {med([x['rms'] for x in rc]):.3f} | {med([x['f_pct_off'] for x in rc]):+.3f} % | — | {med([x['model'][0] for x in rc]):.2f} | {med([x['model'][1] for x in rc]):.2f} |")
f = [r["far"] for r in R]
print(f"\nthe calibration before the refocus: rms {med([x['rms'] for x in f]):.3f}, model mean {med([x['model'][0] for x in f]):.2f} worst {med([x['model'][1] for x in f]):.2f} px; "
      f"recalibrated k1 {med([x['k1'] for x in rc]):.4f} against {med([x['k1'] for x in f]):.4f} before (true {S['k1']})")
print("\n## focal-only refit against full recalibration, over the area the board covered")
a = [r["touch_vs_recal_covered"][0] for r in G]; b = [r["touch_vs_recal_covered"][0] for r in P]
print(f"only the focus changed: mean gap median {med(a):.3f} px, {sum(x < 0.15 for x in a)} of {len(a)} under 0.15; principal point moved {med([r['pp_move_px'] for r in G]):.1f} px (max {max(r['pp_move_px'] for r in G):.1f})")
print(f"principal point also moved 5 px: mean gap median {med(b):.2f} px, {sum(x >= 0.15 for x in b)} of {len(b)} at or above 0.15; refit left the model {med([r['touch_model'][1] for r in P]):.1f} px wrong at worst (recalibrated {med([r['recal_model'][1] for r in P]):.2f}); "
      f"RMS after the refit {med([r['touch_rms_all'] for r in P]):.3f} against {med([r['recal_rms'] for r in P]):.3f} recalibrated; old calibration RMS {med([r['old_rms'] for r in P]):.3f}; principal point moved {med([r['pp_move_px'] for r in P]):.1f} px")
print("\n## out of focus instead: lens at 0.5 m, board at 0.8 to 1.25 m")
print("| Aperture | Blur disc | Boards found | Corner error | RMS | Model error, worst |\n|---|---|---|---|---|---|")
for cse in B["cases"]:
    ok = [x for x in cse["sessions"] if "rms" in x]
    label = "in focus" if cse["f_number"] is None else f"f/{cse['f_number']}"
    print(f"| {label} | {cse['disc_px']:.1f} px | {sum(x['detected'] for x in cse['sessions'])} of {sum(x['tried'] for x in cse['sessions'])} | {med([x['corner_err_px'] for x in ok]):.3f} | {med([x['rms'] for x in ok]):.3f} | {med([x['model'][1] for x in ok]):.2f} |")
