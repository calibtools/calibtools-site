"""Prints the tables of the guide from results/sessions.json and results/pool_summary.json. Run: python summary.py"""
import json, numpy as np
d = json.load(open("results/sessions.json")); pool = json.load(open("results/pool_summary.json"))
med = lambda v: float(np.median(v))
def case(lens, placement, model):
    return next(c for c in d["cases"] if c["lens"] == lens and c["placement"] == placement and c["model"] == model)
def ok(c): return [s for s in c["sessions"] if not s.get("failed")]

print("pools:")
for k, p in pool["pools"].items():
    print(f"  {k:20s} detected {p['detected']}/{p['tried']}  corner rms {p['corner_rms_median_px']:.2f} px  reach {p['theta_max_deg']:.0f} deg")

for lens in ("standard", "wide", "fisheye"):
    print(f"\n== {lens}: {pool['lenses'][lens]['label']} (everywhere) ==")
    print(f"{'model':10s} {'terms':>5s} {'rms':>6s} {'held':>6s} {'mean':>8s} {'worst':>9s} {'>1px':>5s} {'fx':>7s}  bands(worst) " + " ".join(d["bands_deg"]))
    for m in ("k1", "k1k2", "default5", "rational8", "prism12", "tilted14", "fisheye4"):
        c = case(lens, "everywhere", m); s = ok(c)
        bands = [med([x["band_worst"][b] for x in s if x["band_worst"][b] is not None]) if any(x["band_worst"][b] is not None for x in s) else float("nan") for b in d["bands_deg"]]
        print(f"{m:10s} {c['terms']:5d} {med([x['rms'] for x in s]):6.3f} {med([x['held_out_rms'] for x in s]):6.3f} {med([x['model_mean'] for x in s]):8.2f} {med([x['model_worst'] for x in s]):9.2f} {sum(x['model_worst']>1 for x in s):5d} {med([x['fx'] for x in s]):7.1f}  "
              + " ".join(f"{b:8.2f}" for b in bands) + (f"  guess needed {sum(x.get('needed_guess', False) for x in s)}" if m == "fisheye4" else ""))

print("\n== wide, board near the middle only (judged out to 60 deg) ==")
for m in ("k1", "k1k2", "default5", "rational8", "prism12", "tilted14", "fisheye4"):
    c = case("wide", "middle", m); s = ok(c)
    print(f"{m:10s} rms {med([x['rms'] for x in s]):6.3f} held-out {med([x['held_out_rms'] for x in s]):6.3f} worst {med([x['model_worst'] for x in s]):8.2f}  fx {med([x['fx'] for x in s]):7.1f}")
