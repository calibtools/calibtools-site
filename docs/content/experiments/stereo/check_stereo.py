import sys, glob, numpy as np, cv2
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float32)

def corners(path):
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    return (ci.ravel(), cc.reshape(-1, 2).astype(np.float32)) if ci is not None and len(ci) >= 6 else (None, None), img.shape[::-1]

pairs = []
for lf in sorted(glob.glob(folder + "/left_*.png")):
    (idl, cl), size = corners(lf); (idr, cr), _ = corners(lf.replace("left_", "right_"))
    if idl is None or idr is None: continue
    com, ia, ib = np.intersect1d(idl, idr, return_indices=True)
    if len(com) >= 6: pairs.append((obj_all[idl], cl, obj_all[idr], cr, obj_all[com], cl[ia], cr[ib]))
print(f"{len(pairs)} pairs with corners in both images")

def calibrate(subset):
    p = [pairs[i] for i in subset]
    _, K1, d1, _, _ = cv2.calibrateCamera([x[0] for x in p], [x[1] for x in p], size, None, None)
    _, K2, d2, _, _ = cv2.calibrateCamera([x[2] for x in p], [x[3] for x in p], size, None, None)
    rms, K1, d1, K2, d2, R, T, _, _ = cv2.stereoCalibrate([x[4] for x in p], [x[5] for x in p], [x[6] for x in p], K1, d1, K2, d2, size,
                                                         flags=cv2.CALIB_USE_INTRINSIC_GUESS)
    return rms, K1, d1, K2, d2, R, T.ravel()

def epipolar_rows(cal):
    """Per pair: worst row difference of matching corners after rectification, in pixels."""
    _, K1, d1, K2, d2, R, T = cal
    R1, R2, P1, P2, _, _, _ = cv2.stereoRectify(K1, d1, K2, d2, size, R, T, alpha=-1)
    worst = []
    for _, _, _, _, _, a, b in pairs:
        yl = cv2.undistortPoints(a.reshape(-1, 1, 2), K1, d1, R=R1, P=P1).reshape(-1, 2)[:, 1]
        yr = cv2.undistortPoints(b.reshape(-1, 1, 2), K2, d2, R=R2, P=P2).reshape(-1, 2)[:, 1]
        worst.append(np.abs(yl - yr).max())
    return np.array(worst)


def triangulate(cal, pl, pr):
    _, K1, d1, K2, d2, R, T = cal
    nl = cv2.undistortPoints(pl.reshape(-1, 1, 2), K1, d1).reshape(-1, 2).T; nr = cv2.undistortPoints(pr.reshape(-1, 1, 2), K2, d2).reshape(-1, 2).T
    X = cv2.triangulatePoints(np.hstack([np.eye(3), np.zeros((3, 1))]), np.hstack([R, T.reshape(3, 1)]), nl, nr)
    return (X[:3] / X[3]).T

full = calibrate(range(len(pairs)))
rms, K1, d1, K2, d2, R, T = full
ang = np.degrees(np.linalg.norm(cv2.Rodrigues(R)[0]))
print(f"all {len(pairs)} pairs: RMS {rms:.3f} px, baseline {np.linalg.norm(T):.2f} mm, cameras turned {ang:.2f} deg to each other, fx {K1[0,0]:.1f} / {K2[0,0]:.1f}")
rows = epipolar_rows(full)
print(f"rectified rows: worst {rows.max():.2f} px (pair {rows.argmax()}), median over pairs {np.median(rows):.2f} px")

# points 1 m from the left camera, as the full calibration sees them, re-measured by calibrations from random halves
xs, ys = np.meshgrid(np.arange(40, size[0], 80, dtype=np.float64), np.arange(40, size[1], 80, dtype=np.float64))
pl = np.stack([xs.ravel(), ys.ravel()], 1)
X = np.hstack([cv2.undistortPoints(pl.reshape(-1, 1, 2), K1, d1).reshape(-1, 2) * 1000.0, np.full((len(pl), 1), 1000.0)])
pr = cv2.projectPoints(X, cv2.Rodrigues(R)[0], T, K2, d2)[0].reshape(-1, 2)
keep = (pr[:, 0] > 0) & (pr[:, 0] < size[0]) & (pr[:, 1] > 0) & (pr[:, 1] < size[1]); X, pl, pr = X[keep], pl[keep], pr[keep]
rng = np.random.default_rng(0)
base, typical, worst, where = [], [], 0.0, None
for _ in range(10):
    half = rng.choice(len(pairs), len(pairs) // 2, replace=False)
    cal = calibrate(half)
    base.append(np.linalg.norm(cal[6]))
    e = np.abs(np.linalg.norm(triangulate(cal, pl, pr), axis=1) - np.linalg.norm(X, axis=1))
    typical.append(np.median(e))
    if e.max() > worst: worst, where = e.max(), pl[e.argmax()]
print(f"10 random halves: baseline {min(base):.2f} to {max(base):.2f} mm")
print(f"points 1 m away move by {max(typical):.1f} mm over most of the image, and by up to {worst:.0f} mm at pixel ({where[0]:.0f}, {where[1]:.0f})")
print("If the halves disagree by more than your depth budget, take more pairs; put the board where the worst pixel is.")
