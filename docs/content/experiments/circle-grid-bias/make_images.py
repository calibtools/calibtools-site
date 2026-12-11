"""Writes 30 views of the 30 mm circle grid on the standard lens to /tmp/circle-grid-standard/ for circle_center_check.py.
Same poses as the pool (first 30)."""
import numpy as np, cv2, os
from lab import *
lens = LENSES["standard"]; rng = np.random.default_rng(11); rng_img = np.random.default_rng(23)
os.makedirs("/tmp/circle-grid-standard", exist_ok=True)
for k in range(30):
    rv, tv = good_pose(lens, rng)
    cv2.imwrite(f"/tmp/circle-grid-standard/view{k:02d}.png", render(lens, "circles30", rv, tv, rng_img))
print("done")
