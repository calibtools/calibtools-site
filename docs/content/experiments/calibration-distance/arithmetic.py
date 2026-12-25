"""Square and marker size in pixels against distance for the camera and board of the test. Instant."""
import json
F_PX, SQ_MM, MK_MM, BITS = 1500.0, 30.0, 22.0, 8        # 6x6 dictionary plus a one-bit border on each side
rows = []
for z in (500, 750, 1000, 1500, 2000, 2500):
    sq = F_PX * SQ_MM / z; mk = F_PX * MK_MM / z
    rows.append(dict(z_mm=z, square_px=round(sq, 1), marker_px=round(mk, 1), px_per_bit=round(mk / BITS, 2), board_width_pct=round(10 * sq / 1280 * 100, 0)))
json.dump(dict(f_px=F_PX, square_mm=SQ_MM, marker_mm=MK_MM, bits=BITS, rows=rows), open("results/arithmetic.json", "w"), indent=1)
for r in rows: print(r)
