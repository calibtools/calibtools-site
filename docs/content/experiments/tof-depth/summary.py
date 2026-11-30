"""Prints every number of the guide from results/results.json."""
import json, os, numpy as np
R = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results", "results.json")))
m = lambda v: float(np.median(v))
print(f"OpenCV {R['opencv']}; {R['runs']} calibrations of {R['views_per_run']} views; {R['views']} views per reach row")
print("intrinsics: views used (median), RMS px, corner error px, focal error % (median, largest), model error px (median, worst)")
for k, rows in R["intrinsics"].items():
    ok = [r for r in rows if "rms" in r]
    if not ok: print(f"  {k:<23} views {m([r['views'] for r in rows]):.0f}: no calibration"); continue
    print(f"  {k:<23} runs {len(ok)} views {m([r['views'] for r in rows]):.0f} rms {m([r['rms'] for r in ok]):.3f} corner {m([r['corner_px'] for r in ok]):.3f} f {m([r['f_error_pct'] for r in ok]):+.2f} max|f| {max(abs(r['f_error_pct']) for r in ok):.2f} model {m([r['model_px'] for r in ok]):.2f} worst {max(r['model_px'] for r in ok):.2f} fy/fx {max(abs(r['fy_over_fx']-1) for r in ok):.4f}")
print("reach: marker px, px per bit; default found/markers/corner px; relaxed found/markers")
for k, r in R["reach"].items():
    d, x = r["default"], r["relaxed"]; print(f"  {k:>5} mm  {r['marker_px']:.1f} px  {r['marker_px']/6:.1f}/bit | {d['found']:>2} {d['markers']:.1f} {d['corner_px'] if d['corner_px'] is None else round(d['corner_px'],3)} | {x['found']:>2} {x['markers']:.1f}")
print("sweep: distance, marker px, found of 8; median pose error mm, measured depth error, model error, |measured - true| median and worst, noise; with the true camera: |measured - true| median")
for k, r in R["sweep"].items():
    s = [x for x in r["solved"] if x]; t = [x for x in r["true_camera"] if x]
    if not s: print(f"  {k:>5}  {r['marker_px']:.1f} px  found 0"); continue
    gap = [abs(x["measured_mm"] - x["true_mm"]) for x in s]
    print(f"  {k:>5}  {r['marker_px']:.1f} px  found {len(s)}  pose {m([x['pose_mm'] for x in s]):.1f}  measured {m([x['measured_mm'] for x in s]):+.1f}  model {m([x['model_mm'] for x in s]):+.1f}  gap {m(gap):.1f} worst {max(gap):.1f}  noise {m([x['noise_mm'] for x in s]):.1f} | true cam gap {m([abs(x['measured_mm']-x['true_mm']) for x in t]) if t else float('nan'):.1f}")
print("mask (median over 8): extra mm on black; white-only error, whole-board error; noise white, whole, dark")
for e in (0.0, 10.0):
    rows = [r for r in R["mask"] if r["extra_mm"] == e]
    print(f"  extra {e:>4}: white {m([r['white_mm'] for r in rows]):+.1f} whole {m([r['whole_mm'] for r in rows]):+.1f} | noise white {m([r['white_noise_mm'] for r in rows]):.1f} whole {m([r['whole_noise_mm'] for r in rows]):.1f} dark {m([r['dark_noise_mm'] for r in rows]):.1f}")
print("correction (median over 8, and worst): largest remaining error mm, RMS mm")
for k in ("none", "line", "table"):
    print(f"  {k:<6} worst {m([r[k]['worst_mm'] for r in R['correct']]):.1f} (max {max(r[k]['worst_mm'] for r in R['correct']):.1f})  rms {m([r[k]['rms_mm'] for r in R['correct']]):.1f}")
print(f"  line: offset {m([r['offset_mm'] for r in R['correct']]):+.1f} mm scale {m([r['scale'] for r in R['correct']]):.4f}")
print("  per calibration: focal error %, scale:", " ".join(f"{r['f_error_pct']:+.2f}/{r['scale']:.4f}" for r in R["correct"]))
print("point cloud bow of a flat board at 1 m, mm (median over 8)")
for k in ("true_camera", "calibrated", "no_distortion", "datasheet_focal", "radial_as_z"): print(f"  {k:<16} {m([r[k] for r in R['cloud']]):.1f}  (max {max(r[k] for r in R['cloud']):.1f})")
