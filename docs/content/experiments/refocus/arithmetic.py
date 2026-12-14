"""Thin-lens arithmetic only: how much the focal length in pixels changes when a unit-focusing lens is refocused.
Writes results/arithmetic.json. No images."""
import json, numpy as np
import lab

LENSES_MM = [6, 8, 12, 16, 25, 35, 50]
STEPS = [(np.inf, 2000), (2000, 1000), (1000, 500), (500, 300)]

def pct(F, s1, s2):
    v = lambda s: F * s / (s - F) if np.isfinite(s) else F
    return (v(s2) / v(s1) - 1) * 100

out = {"lenses_mm": LENSES_MM, "steps_mm": [[None if not np.isfinite(a) else a, b] for a, b in STEPS], "pct": {}}
for F in LENSES_MM:
    out["pct"][str(F)] = [round(pct(F, a, b), 3) for a, b in STEPS]

# The camera of the rendered test
far, near = 1000.0, 500.0
corner_r = float(np.hypot(lab.W / 2, lab.H / 2))
out["camera"] = {
    "W": lab.W, "H": lab.H, "pitch_um": round(lab.PITCH_MM * 1000, 2), "F_mm": lab.F_MM,
    "far_focus_mm": far, "near_focus_mm": near,
    "f_px_far": round(lab.f_px(far), 3), "f_px_near": round(lab.f_px(near), 3),
    "focal_change_pct": round(lab.focal_change_pct(far, near), 3),
    "corner_shift_px": round(corner_r * (lab.f_px(near) / lab.f_px(far) - 1), 2),
    "fov_h_deg_far": round(float(np.degrees(2 * np.arctan(lab.W / 2 / lab.f_px(far)))), 1),
}
# Blur discs when the lens stays focused at 500 mm and the board is at 1000 mm
out["blur"] = {"focus_mm": near, "object_mm": far, "f_number": [1.4, 2, 2.8, 4, 5.6, 8, 11, 16],
               "disc_px": [round(lab.blur_disc_px(near, far, N), 2) for N in [1.4, 2, 2.8, 4, 5.6, 8, 11, 16]]}
json.dump(out, open("results/arithmetic.json", "w"), indent=1)

print("focal change in % when refocused, thin lens moved as a unit")
print("lens   " + "  ".join(f"{'inf' if a is None else int(a)}->{int(b)}" for a, b in out["steps_mm"]))
for F in LENSES_MM:
    print(f"{F:>3} mm " + "  ".join(f"{p:>8.2f}" for p in out["pct"][str(F)]))
print(json.dumps(out["camera"], indent=1))
print("blur disc px at f/N:", dict(zip(out["blur"]["f_number"], out["blur"]["disc_px"])))
