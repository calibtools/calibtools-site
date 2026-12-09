"""What cv2.fisheye.estimateNewCameraMatrixForUndistortRectify keeps of the field of view for several values of balance and
fov_scale, with the median 'whole' session's K and D. Measures the new focal length, the angle off axis at the middle of
the left edge and at the corner of the output, the share of output pixels that map inside the image circle, and the
magnification in the middle. About 10 seconds.  python undistort.py"""
import json, numpy as np, cv2
from lab import *
data = json.load(open("results/sessions.json"))
ok = [s for c in data["cases"] if c["placement"] == "whole" and c["model"] == "4 terms" for s in c["sessions"]]
s = sorted(ok, key=lambda s: s["rms"])[len(ok) // 2]
K = np.array([[s["fx"], 0, s["cx"]], [0, s["fx"], s["cy"]], [0, 0, 1.]]); D = np.array(s["D"]).reshape(4, 1)
rows = []
for balance, fov_scale in [(0.0, 1.0), (0.5, 1.0), (1.0, 1.0), (0.0, 0.5), (0.0, 2.0)]:
    P = FE.estimateNewCameraMatrixForUndistortRectify(K, D, (W, H), np.eye(3), balance=balance, new_size=(W, H), fov_scale=fov_scale)
    m1, m2 = FE.initUndistortRectifyMap(K, D, np.eye(3), P, (W, H), cv2.CV_32FC1)
    inside = (m1 >= 0) & (m1 <= W - 1) & (m2 >= 0) & (m2 <= H - 1)
    rr = np.hypot(m1 - K[0, 2], m2 - K[1, 2]); inside &= rr <= F_TRUE * g(np.deg2rad(83.5))
    edge = np.degrees(np.arctan((P[0, 2]) / P[0, 0])); corner = np.degrees(np.arctan(np.hypot(P[0, 2], P[1, 2]) / P[0, 0]))
    rows.append(dict(balance=balance, fov_scale=fov_scale, f_new=float(P[0, 0]), edge_deg=float(edge), corner_deg=float(corner),
                     valid_share=float(inside.mean()), centre_px_per_deg=float(P[0, 0] * np.pi / 180), fisheye_centre_px_per_deg=float(K[0, 0] * np.pi / 180)))
    print(f"balance {balance:.1f} fov_scale {fov_scale:.1f}: f {P[0, 0]:7.1f} px, left edge at {edge:5.1f} deg, corner at {corner:5.1f} deg, "
          f"{100 * inside.mean():5.1f} % of output pixels valid, middle {P[0, 0] * np.pi / 180:5.1f} px/deg (fisheye {K[0, 0] * np.pi / 180:.1f})")
json.dump(dict(opencv=cv2.__version__, K=K.tolist(), D=D.ravel().tolist(), rows=rows), open("results/undistort.json", "w"), indent=1)
