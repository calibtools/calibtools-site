"""Defocus disc in pixels from the thin-lens formula, for common lenses on 3.45 um pixels with the board away from
the focus, and the pixel sizes of the boards of the test. Instant; writes results/arithmetic.json."""
import json
import lab

PITCH_UM = 3.45
LENSES_MM = [6, 8, 12, 16, 25]
F_NUMBERS = [2.8, 8]
CASES = [(1000, 500), (2000, 800)]                     # (focused at, board at) in mm
out = {"pitch_um": PITCH_UM, "lenses_mm": LENSES_MM, "f_numbers": F_NUMBERS, "cases": [], "boards": []}
for focus, obj in CASES:
    rows = []
    for F in LENSES_MM:
        rows.append(dict(focal_mm=F, disc_px=[lab.blur_disc_px(F, PITCH_UM, focus, obj, N) for N in F_NUMBERS]))
        print(f"focused at {focus/1000:.1f} m, board at {obj/1000:.1f} m, {F} mm lens: " + "  ".join(f"f/{N:g} {d:.1f} px" for N, d in zip(F_NUMBERS, rows[-1]['disc_px'])))
    out["cases"].append(dict(focus_mm=focus, object_mm=obj, lenses=rows))
for z in (500, 750, 1000, 1500):
    sq = lab.K[0, 0] * lab.SQ / z; mk = lab.K[0, 0] * lab.MK / z
    out["boards"].append(dict(z_mm=z, square_px=sq, marker_px=mk, bit_px_6x6=mk / 8, bit_px_4x4=mk / 6))
    print(f"board at {z} mm: square {sq:.1f} px, marker {mk:.1f} px, {mk/8:.1f} px per bit (6x6), {mk/6:.1f} px per bit (4x4)")
json.dump(out, open("results/arithmetic.json", "w"), indent=1)
