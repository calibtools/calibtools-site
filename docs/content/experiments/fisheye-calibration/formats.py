"""Checks that OpenCV's fisheye model is the equidistant polynomial theta_d = theta (1 + k1 theta^2 + k2 theta^4 + k3 theta^6 + k4 theta^8)
by projecting rays by hand and with cv2.fisheye.projectPoints, then writes the median 'whole' session as a Kalibr camchain
(camera_model pinhole, distortion_model equidistant) and a ROS CameraInfo yaml.  python formats.py"""
import json, yaml, numpy as np, cv2
from lab import *
data = json.load(open("results/sessions.json"))
ok = [s for c in data["cases"] if c["placement"] == "whole" and c["model"] == "4 terms" for s in c["sessions"]]
s = sorted(ok, key=lambda s: s["rms"])[len(ok) // 2]
fx, cx, cy = s["fx"], s["cx"], s["cy"]; k1, k2, k3, k4 = s["D"]
K = np.array([[fx, 0, cx], [0, fx, cy], [0, 0, 1.]]); D = np.array([k1, k2, k3, k4]).reshape(4, 1)
rng = np.random.default_rng(1)
th = rng.uniform(0, np.deg2rad(84), 2000); ph = rng.uniform(0, 2 * np.pi, 2000)
rays = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], 1)
th_d = th * (1 + k1 * th ** 2 + k2 * th ** 4 + k3 * th ** 6 + k4 * th ** 8)
by_hand = np.stack([cx + fx * th_d * np.cos(ph), cy + fx * th_d * np.sin(ph)], 1)
by_cv = project_model(rays, K, D)
diff = np.abs(by_hand - by_cv).max()
print(f"hand formula vs cv2.fisheye.projectPoints, 2000 rays out to 84 deg: largest difference {diff:.2e} px")
camchain = {"cam0": {"camera_model": "pinhole", "intrinsics": [float(fx), float(fx), float(cx), float(cy)], "distortion_model": "equidistant",
                     "distortion_coeffs": [float(k1), float(k2), float(k3), float(k4)], "resolution": [W, H], "rostopic": "/cam0/image_raw"}}
yaml.safe_dump(camchain, open("results/camchain.yaml", "w"), sort_keys=False)
info = {"image_width": W, "image_height": H, "camera_name": "cam0", "distortion_model": "equidistant",
        "camera_matrix": {"rows": 3, "cols": 3, "data": [float(x) for x in K.ravel()]},
        "distortion_coefficients": {"rows": 1, "cols": 4, "data": [float(k1), float(k2), float(k3), float(k4)]},
        "rectification_matrix": {"rows": 3, "cols": 3, "data": [1, 0, 0, 0, 1, 0, 0, 0, 1]},
        "projection_matrix": {"rows": 3, "cols": 4, "data": [float(x) for x in np.hstack([K, np.zeros((3, 1))]).ravel()]}}
yaml.safe_dump(info, open("results/camera_info.yaml", "w"), sort_keys=False)
# the true lens, r = 2 sin(theta/2), as a series in theta: theta - theta^3/24 + theta^5/1920 - ...
print(f"solved k1..k4 {k1:.5f} {k2:.6f} {k3:.7f} {k4:.8f}; equisolid series -1/24 = {-1/24:.5f}, 1/1920 = {1/1920:.6f}, -1/322560 = {-1/322560:.7f}")
json.dump(dict(max_diff_px=float(diff), fx=fx, cx=cx, cy=cy, D=[k1, k2, k3, k4]), open("results/formats.json", "w"), indent=1)
print(open("results/camchain.yaml").read())
