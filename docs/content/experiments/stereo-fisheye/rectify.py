"""Rectifying the median 20-pair session: what cv2.fisheye.stereoRectify returns for balance and fov_scale, and what a
hand-made projection matrix gives instead. Run: python rectify.py  (seconds). Writes results/rectify.json and results/rectify.log."""
import json, numpy as np, cv2
from lab import *
S = json.load(open("results/sessions.json"))
case = next(c for c in S["cases"] if c["name"] == "pairs_20")
ok = sorted([s for s in case["sessions"] if not s.get("failed")], key=lambda s: s["worst"])
# every 20-pair session through OpenCV's own rectification at balance 0
per = []
for x in ok:   # ok is sorted by the worst depth error
    so = dict(K1=np.array(x["sol"]["K1"]).reshape(3, 3), D1=np.array(x["sol"]["D1"]).reshape(4, 1), K2=np.array(x["sol"]["K2"]).reshape(3, 3),
              D2=np.array(x["sol"]["D2"]).reshape(4, 1), R=np.array(x["sol"]["R"]).reshape(3, 3), T=np.array(x["sol"]["T"]).reshape(3))
    R1x, R2x, P1x, P2x, _ = rectify(so, 0, 1)
    m1, m2 = FE.initUndistortRectifyMap(so["K1"], so["D1"], R1x, P1x[:, :3], (W, H), cv2.CV_32FC1)
    inside = (m1 >= 0) & (m1 <= W - 1) & (m2 >= 0) & (m2 <= H - 1)
    th_src = LEFT.theta_of(np.stack([m1.ravel(), m2.ravel()], 1)).reshape(H, W)
    per.append(dict(worst=x["worst"], f_new=float(P1x[0, 0]), cx=float(P1x[0, 2]), cy=float(P1x[1, 2]), valid_share=float((inside & np.isfinite(th_src) & (th_src < 84)).mean()),
                    theta_reach_deg=x["theta_reach_deg"], border_failures=x["border_failures"]))
    print(f"  session reach {x['theta_reach_deg']:.1f}: OpenCV balance 0 gives f {P1x[0, 0]:.1f} px, cx {P1x[0, 2]:.0f}, valid {per[-1]['valid_share']*100:.0f} %")
usable_share = sum(1 for p in per if p["valid_share"] >= 0.9)
print(f"sessions whose OpenCV rectification at balance 0 fills 90 % or more of the output with image: {usable_share} of {len(per)}")
usable = [s for s, p in zip(ok, per) if p["valid_share"] >= 0.9]   # sessions whose OpenCV rectification filled the output
s = usable[len(usable) // 2]
sol = dict(K1=np.array(s["sol"]["K1"]).reshape(3, 3), D1=np.array(s["sol"]["D1"]).reshape(4, 1), K2=np.array(s["sol"]["K2"]).reshape(3, 3),
           D2=np.array(s["sol"]["D2"]).reshape(4, 1), R=np.array(s["sol"]["R"]).reshape(3, 3), T=np.array(s["sol"]["T"]).reshape(3))
inv = [invertible_to_deg(sol["K1"], sol["D1"], LEFT), invertible_to_deg(sol["K2"], sol["D2"], RIGHT)]
bf = [border_failures(sol["K1"], sol["D1"]), border_failures(sol["K2"], sol["D2"])]
edge_true = float(LEFT.theta_of(np.array([[0.0, LEFT.c[1]]]))[0])
print(f"median usable session: RMS {s['rms']:.3f} px, corners reached {s['theta_reach_deg']:.1f} deg, solved polynomials rise to {inv[0]:.1f} / {inv[1]:.1f} deg, image edge at {edge_true:.1f} deg, border midpoints where undistortPoints fails {bf[0]} / {bf[1]} of 4")

def valid_share(R1, P1):
    m1, m2 = FE.initUndistortRectifyMap(sol["K1"], sol["D1"], R1, P1[:, :3], (W, H), cv2.CV_32FC1)
    inside = (m1 >= 0) & (m1 <= W - 1) & (m2 >= 0) & (m2 <= H - 1)
    th_src = LEFT.theta_of(np.stack([m1.ravel(), m2.ravel()], 1)).reshape(H, W)
    return float((inside & np.isfinite(th_src) & (th_src < 84)).mean())

rows = []
for balance, fov_scale in [(0, 1), (0.5, 1), (1, 1)]:
    R1, R2, P1, P2, Q = rectify(sol, balance, fov_scale)
    f_new = float(P1[0, 0])
    row = dict(how="opencv", balance=balance, fov_scale=fov_scale, f_new=f_new)
    if f_new >= 1:
        row.update(edge_deg=float(np.degrees(np.arctan(P1[0, 2] / f_new))), valid_share=valid_share(R1, P1), centre_px_per_deg=float(f_new * np.pi / 180))
    rows.append(row); print(row, flush=True)
R1, R2, _, _, _ = rectify(sol)
for keep in (45, 60, 70):
    P1, P2, Q = manual_P(sol, R1, R2, keep)
    f_new = float(P1[0, 0])
    row = dict(how="manual", keep_deg=keep, f_new=f_new, edge_deg=float(keep), valid_share=valid_share(R1, P1), centre_px_per_deg=float(f_new * np.pi / 180))
    rows.append(row); print(row, flush=True)
fisheye_px_per_deg = float(np.hypot(*(LEFT.project(np.array([[np.sin(np.deg2rad(1)), 0, np.cos(np.deg2rad(1))]]))[0] - LEFT.c)))
print(f"fisheye image: {fisheye_px_per_deg:.1f} px per degree in the middle")
n_zero = sum(1 for x in ok if x["opencv_rectify_f"] is None or x["opencv_rectify_f"] < 1)
n_bf = sum(1 for x in ok if sum(x["border_failures"]) > 0)
print(f"sessions of pairs_20 whose OpenCV rectification came back with f below 1 px: {n_zero} of {len(ok)}; sessions with a failing border midpoint: {n_bf}")
json.dump(dict(session=dict(rms=s["rms"], worst=s["worst"], theta_reach_deg=s["theta_reach_deg"], invertible_to_deg=inv, border_failures=bf, epipolar_held_out=s["epipolar_held_out"]),
               image_edge_deg=edge_true, fisheye_centre_px_per_deg=fisheye_px_per_deg, zero_f_sessions=n_zero, border_failure_sessions=n_bf, usable_sessions=usable_share, sessions=len(ok), per_session=per, rows=rows), open("results/rectify.json", "w"), indent=1)
