"""Expansion arithmetic: how much a board of each material changes length per 10 K, as a fraction and in mm for a
400 mm board, and what that fraction does to a distance measured at 1 m; and the pixel focal length change if the
lens-to-sensor distance is set by an aluminum barrel. Handbook linear expansion coefficients, rounded. Instant."""
import json
MATERIALS = [  # name, coefficient in ppm/K (rounded handbook values)
    ("Aluminum alloy", 23.0),
    ("Stainless steel", 16.0),
    ("Soda-lime glass", 9.0),
    ("Alumina ceramic", 7.0),
    ("Borosilicate glass", 3.3),
    ("Fused silica", 0.5),
    ("Rigid PVC", 60.0),
]
DT, BOARD_MM, RANGE_MM = 10.0, 400.0, 1000.0
rows = []
for name, cte in MATERIALS:
    frac = cte * DT * 1e-6
    rows.append({"material": name, "cte_ppm_per_k": cte, "pct_per_10k": frac * 100, "board_mm_per_10k": frac * BOARD_MM, "range_mm_at_1m_per_10k": frac * RANGE_MM})
    print(f"{name:20s} {cte:5.1f} ppm/K  {frac * 100:.3f} % per {DT:.0f} K  {frac * BOARD_MM:.3f} mm on {BOARD_MM:.0f} mm  {frac * RANGE_MM:.2f} mm at {RANGE_MM / 1000:.0f} m")
barrel = 23.0 * DT * 1e-6
print(f"\naluminum barrel: lens-to-sensor distance, and so the focal length in pixels, changes {barrel * 100:.3f} % per {DT:.0f} K, {barrel * 800:.2f} px at the corner of a 1280 x 960 image")
json.dump({"dt_k": DT, "board_mm": BOARD_MM, "range_mm": RANGE_MM, "rows": rows, "barrel_pct_per_10k": barrel * 100, "barrel_corner_px_per_10k": barrel * 800},
          open("results/arithmetic.json", "w"), indent=1)
