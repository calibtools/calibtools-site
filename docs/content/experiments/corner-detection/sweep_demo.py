"""sweep.py on one sharp square-on view of the 10 x 7 board. Run: python sweep_demo.py      (writes results/sweep.txt)"""
import io, contextlib, numpy as np, cv2
from lab import *
import sweep
b = Charuco(); rng = np.random.default_rng(11)
t = np.array([0, 0, distance_for_bit(b, 5.5)]) - np.array([BOARD_MM[0] / 2, BOARD_MM[1] / 2, 0])
img = render(b, np.zeros(3), t, rng); out = io.StringIO()
with contextlib.redirect_stdout(out): sweep.sweep(img)
open("results/sweep.txt", "w").write(out.getvalue()); print(out.getvalue())
