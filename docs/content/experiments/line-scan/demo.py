"""Writes one simulated strip capture and one simulated scan, then runs linescan.py on them. `python demo.py`"""
import os, subprocess, sys, tempfile
import numpy as np, cv2
import lab

here = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(100)
with tempfile.TemporaryDirectory() as d:
    lines = np.stack([lab.strip_profile(rng, frames=1) for _ in range(300)])           # 300 lines of a static strip
    cv2.imwrite(os.path.join(d, "strip_static.png"), np.clip(np.rint(lines), 0, 255).astype(np.uint8))
    cv2.imwrite(os.path.join(d, "scan.png"), lab.scan(rng)[0])
    print(subprocess.run([sys.executable, os.path.join(here, "linescan.py")], cwd=d, capture_output=True, text=True, check=True).stdout, end="")
    print(f"true values: {lab.mm_per_px_center():.5f} mm/px at center, {lab.P_MM:.5f} mm per line, skew +{np.degrees(lab.SKEW):.2f} deg")
