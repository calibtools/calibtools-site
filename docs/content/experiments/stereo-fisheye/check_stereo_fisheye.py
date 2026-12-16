import sys, glob, numpy as np, cv2
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float64)
FE = cv2.fisheye
crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)

def find(path):
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    found = (ci.ravel(), cc.reshape(-1, 2).astype(np.float64)) if ci is not None and len(ci) >= 12 else None
    return (img.shape[1], img.shape[0]), found

pairs = []                                                   # (ids_l, corners_l, ids_r, corners_r) of pairs that both cameras saw
for lf in sorted(glob.glob(folder + "/left_*.png")):
    size, l = find(lf); _, r = find(lf.replace("left_", "right_"))
    if l is not None and r is not None: pairs.append(l + r)
n_test = max(2, len(pairs) // 4)
train, test = pairs[:-n_test], pairs[-n_test:]
print(f"{len(pairs)} pairs with 12 or more corners in both images: {len(train)} to calibrate, {n_test} held out")

# 1. Each camera on its own, every corner it saw. cv2.fisheye.calibrate takes views of different sizes.
flags = FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS
f0 = max(size) / np.pi
intr = []
for side in (0, 2):
    K = np.array([[f0, 0, size[0] / 2 - 0.5], [0, f0, size[1] / 2 - 0.5], [0, 0, 1]]); D = np.zeros((4, 1))
    o = [obj_all[p[side]].reshape(-1, 1, 3) for p in train]; c = [p[side + 1].reshape(-1, 1, 2) for p in train]
    rms, K, D, _, _ = FE.calibrate(o, c, size, K, D, flags=flags, criteria=crit)
    intr.append((K, D)); print(f"camera {side // 2}: RMS {rms:.3f} px, fx {K[0, 0]:.1f}, cx {K[0, 2]:.1f}, cy {K[1, 2]:.1f}")

# 2. The corners both cameras saw, cut to the same count in every pair, because cv2.fisheye.stereoCalibrate wants that.
common = []
for idl, cl, idr, cr in train:
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    common.append((obj_all[com], cl[ia], cr[ib]))
n = min(len(o) for o, _, _ in common)
pick = lambda x: x[np.linspace(0, len(x) - 1, n).round().astype(int)]
o = [pick(x[0]).reshape(-1, 1, 3) for x in common]; a = [pick(x[1]).reshape(-1, 1, 2) for x in common]; b = [pick(x[2]).reshape(-1, 1, 2) for x in common]
print(f"common corners per pair {min(len(x[0]) for x in common)} to {max(len(x[0]) for x in common)}; {n} kept in every pair, {n * len(o)} in all")

# 3. The pair, intrinsics refined together with R and T.
(K1, D1), (K2, D2) = intr
rms, K1, D1, K2, D2, R, T, _, _ = FE.stereoCalibrate(o, a, b, K1, D1, K2, D2, size, flags=flags, criteria=crit)
axes = np.degrees(np.arccos(np.clip(R[2, 2], -1, 1)))
print(f"stereo RMS {rms:.3f} px, baseline {np.linalg.norm(T):.2f} mm, angle between the optical axes {axes:.2f} deg, fx {K1[0, 0]:.1f} / {K2[0, 0]:.1f}")

# 4. Held-out pairs: after rectification with this model, matching corners should sit on the same row.
R1, R2, P1, P2, Q = FE.stereoRectify(K1, D1, K2, D2, size, R, T, flags=cv2.CALIB_ZERO_DISPARITY, newImageSize=size, balance=0.0, fov_scale=1.0)
if P1[0, 0] < 1:
    # The solved polynomial folds over before the image border, so OpenCV could not pick a focal length. Pick one: keep 60 deg either side.
    f = (size[0] / 2) / np.tan(np.deg2rad(60)); cx, cy = size[0] / 2 - 0.5, size[1] / 2 - 0.5
    tx = float((R2 @ T.reshape(3))[0])
    P1 = np.array([[f, 0, cx, 0], [0, f, cy, 0], [0, 0, 1, 0]]); P2 = np.array([[f, 0, cx, f * tx], [0, f, cy, 0], [0, 0, 1, 0]])
    Q = np.array([[1, 0, 0, -cx], [0, 1, 0, -cy], [0, 0, 0, f], [0, 0, -1 / tx, 0]])
    print("stereoRectify returned a focal length below 1 px: the model cannot be inverted at the image border; using a hand-made P that keeps 60 deg either side")
rows = []
for idl, cl, idr, cr in test:
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    yl = FE.undistortPoints(cl[ia].reshape(-1, 1, 2), K1, D1, R=R1, P=P1).reshape(-1, 2)[:, 1]
    yr = FE.undistortPoints(cr[ib].reshape(-1, 1, 2), K2, D2, R=R2, P=P2).reshape(-1, 2)[:, 1]
    rows.append(yl - yr)
rows = np.concatenate(rows)
print(f"held-out row difference after rectification: RMS {np.sqrt(np.mean(rows ** 2)):.3f} px, worst {np.abs(rows).max():.2f} px on {n_test} pairs")

# 5. How far off axis the corners reached, through the solved left model.
allc = np.vstack([p[1] for p in pairs]).reshape(-1, 1, 2)
und = FE.undistortPoints(allc, K1, D1).reshape(-1, 2)
theta = np.degrees(np.arctan(np.hypot(und[:, 0], und[:, 1])))
print(f"corners reached {theta.max():.1f} deg off the left axis; rectified image at balance 0: f {P1[0, 0]:.1f} px, "
      f"{np.degrees(np.arctan(P1[0, 2] / P1[0, 0])):.0f} deg either side of the axis")
for lo, hi in [(0, 30), (30, 60), (60, 75), (75, 90)]:
    k = int(((theta > lo) & (theta <= hi)).sum())
    print(f"  {lo:2d} to {hi:2d} deg: {k:5d} corners" + ("   <- none here: the pair is a guess in this band" if k == 0 else ""))
fs = cv2.FileStorage("stereo-fisheye.yml", cv2.FILE_STORAGE_WRITE)
for name, m in (("K1", K1), ("D1", D1), ("K2", K2), ("D2", D2), ("R", R), ("T", T), ("R1", R1), ("R2", R2), ("P1", P1), ("P2", P2), ("Q", Q)): fs.write(name, m)
fs.release(); print("wrote stereo-fisheye.yml")
