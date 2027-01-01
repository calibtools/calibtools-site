"""Renders the first 20 mid-band poses of pool.py behind a 10 px defocus disc to /tmp/subpix-window-soft/, for the
window_check.py run printed in the guide. Run after pool.py: python demo_images.py"""
import json, os, numpy as np, cv2
import lab

b = json.load(open("results/pool_summary.json"))["bands"]["mid-700-1250"]
os.makedirs("/tmp/subpix-window-soft", exist_ok=True)
rng = np.random.default_rng(7)
for p in range(20):
    cv2.imwrite(f"/tmp/subpix-window-soft/view_{p:02d}.png", lab.render(b["rvec"][p], b["tvec"][p], rng, disc=10))
print("wrote 20 images")
