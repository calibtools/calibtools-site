"""diagnose.py on four rendered views: a good one, a small one, an overexposed one and one with the wrong column count.
Run: python diagnose_demo.py      (writes results/diagnose.txt)"""
import io, contextlib, numpy as np, cv2
from lab import *
import diagnose
b = Charuco(); out = io.StringIO()
cases = [("a good view (4 px per bit, tilt 20 to 30 degrees)", dict(bit=4.0, tilt=(20, 30)), {}, 10),
         ("the same board further away", dict(bit=2.5, tilt=(20, 30)), {}, 10),
         ("overexposed twice over", dict(bit=4.0, tilt=(20, 30)), dict(gain=2.0), 10),
         ("the good view, detector told 9 columns", dict(bit=4.0, tilt=(20, 30)), {}, 9)]
for title, p, kw, cols in cases:
    rng = np.random.default_rng(7)
    r, t = pose(rng, distance_for_bit(b, p["bit"]), p["tilt"]); img = render(b, r, t, rng, **kw)
    diagnose.COLS = cols
    with contextlib.redirect_stdout(out):
        print(f"--- {title}"); diagnose.report(img)
open("results/diagnose.txt", "w").write(out.getvalue()); print(out.getvalue())
