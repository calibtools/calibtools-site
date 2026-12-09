import sys, glob, numpy as np, cv2, yaml
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float64)
FE = cv2.fisheye

views = []
for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    if ci is not None and len(ci) >= 12:
        views.append((obj_all[ci.ravel()].reshape(-1, 1, 3), cc.reshape(-1, 1, 2).astype(np.float64)))
W, H = img.shape[1], img.shape[0]
n_test = max(3, len(views) // 4)
train, test = views[:-n_test], views[-n_test:]
print(f"{len(views)} images with 12 or more corners: {len(train)} to calibrate, {n_test} held out")

crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
flags = FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS
f0 = max(W, H) / np.pi                                  # OpenCV's own default; the value hardly matters
K = np.array([[f0, 0, W / 2 - 0.5], [0, f0, H / 2 - 0.5], [0, 0, 1]]); D = np.zeros((4, 1))
rms, K, D, rvecs, tvecs = FE.calibrate([o for o, _ in train], [c for _, c in train], (W, H), K, D, flags=flags, criteria=crit)
print(f"RMS {rms:.3f} px   fx {K[0, 0]:.1f}  fy {K[1, 1]:.1f}  cx {K[0, 2]:.1f}  cy {K[1, 2]:.1f}   D {np.round(D.ravel(), 5).tolist()}")

# Held-out RMS: pose from the calibrated model, then reprojection.
se, n = 0.0, 0
for o, c in test:
    und = FE.undistortPoints(c, K, D)
    _, r, t = cv2.solvePnP(o.reshape(-1, 3), und.reshape(-1, 2), np.eye(3), None)
    p, _ = FE.projectPoints(o, r, t, K, D)
    se += ((p - c) ** 2).sum(); n += len(c)
print(f"held-out RMS {np.sqrt(se / n):.3f} px on {n_test} images")

# How far off axis the corners reached, through the solved model, and how many landed in each band.
allc = np.vstack([c for _, c in views]).reshape(-1, 1, 2)
und = FE.undistortPoints(allc, K, D).reshape(-1, 2)
theta = np.degrees(np.arctan(np.hypot(und[:, 0], und[:, 1])))
mid_edge = FE.undistortPoints(np.array([[[0, K[1, 2]]]], np.float64), K, D).reshape(2)
print(f"corners reached {theta.max():.1f} deg off axis; the middle of the left edge is at {np.degrees(np.arctan(np.hypot(*mid_edge))):.1f} deg")
for lo, hi in [(0, 30), (30, 60), (60, 75), (75, 90)]:
    k = int(((theta > lo) & (theta <= hi)).sum())
    print(f"  {lo:2d} to {hi:2d} deg: {k:5d} corners" + ("   <- none here: the model is a guess in this band" if k == 0 else ""))

cam = {"cam0": {"camera_model": "pinhole", "intrinsics": [float(K[0, 0]), float(K[1, 1]), float(K[0, 2]), float(K[1, 2])],
                "distortion_model": "equidistant", "distortion_coeffs": [float(x) for x in D.ravel()], "resolution": [int(W), int(H)], "rostopic": "/cam0/image_raw"}}
yaml.safe_dump(cam, open("camchain-fisheye.yaml", "w"), sort_keys=False)
print("wrote camchain-fisheye.yaml (Kalibr pinhole-equi layout; the same four numbers go in a ROS CameraInfo with distortion_model equidistant)")
