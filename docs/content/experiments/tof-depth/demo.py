"""Twenty simulated amplitude frames through calibrate_amplitude, then depth checks with the result. `python demo.py`"""
import numpy as np, cv2
import lab
from tof_check import calibrate_amplitude, depth_check, apply_table

rng = np.random.default_rng(1000)
small, large = lab.Board(1.0), lab.Board(2.0)                      # 60 mm markers for the intrinsics, 120 mm for the depth checks
frames = [lab.capture(small, *lab.pose(small, rng, (500, 1300), place=0.45), rng)[0] for _ in range(20)]
rms, K, dist, used = calibrate_amplitude(frames, small.cv, lab.detector(small))
print(f"{used} views  RMS {rms:.3f} px  fx {K[0, 0]:.1f}  fy {K[1, 1]:.1f}  cx {K[0, 2]:.1f}  cy {K[1, 2]:.1f}  (true 460.0 460.0 320.0 240.0)")

table = []
for mm in range(750, 2501, 250):
    r, t = lab.pose(large, rng, float(mm), tilt=(0, 3), roll=3, place=0.03)
    amp16, depth, true_radial, _ = lab.capture(large, r, t, rng)
    c = depth_check(amp16, depth, lab.detector(large), large.cv, large.border, K, dist)
    table.append((c["distance_mm"] + c["error_mm"], c["error_mm"]))
    print(f"board at {c['distance_mm']:.0f} mm: depth error {c['error_mm']:+.1f} mm, noise {c['noise_mm']:.1f} mm (1 sigma), {c['pixels']} px"
          f"   [put into the simulation: {lab.model_error_mm(c['distance_mm']):+.1f} mm]")

r, t = lab.pose(large, rng, 1625.0, tilt=(0, 10), roll=5, place=0.05)
amp16, depth, true_radial, _ = lab.capture(large, r, t, rng)
c = depth_check(amp16, depth, lab.detector(large), large.cv, large.border, K, dist)
left = np.median((apply_table(depth, table) - true_radial)[c["white"]])
print(f"a new capture at 1625 mm, tilted: {np.median((depth - true_radial)[c['white']]):+.1f} mm before the table, {left:+.1f} mm after")
