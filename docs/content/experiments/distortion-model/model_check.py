import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float64)

views = []
for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    if ci is not None and len(ci) >= 6:
        views.append((obj_all[ci.ravel()], cc.reshape(-1, 2).astype(np.float64)))
W, H = img.shape[1], img.shape[0]
n_test = max(3, len(views) // 4)
train, test = views[:-n_test], views[-n_test:]
print(f"{len(views)} images with corners: {len(train)} to calibrate, {n_test} held out")

crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
def fit_pinhole(flags):
    rms, K, d, _, _ = cv2.calibrateCamera([o.astype(np.float32) for o, _ in train], [c.astype(np.float32) for _, c in train], (W, H), None, None, flags=flags, criteria=crit)
    return rms, K, d
def fit_fisheye():
    o3 = [o.reshape(-1, 1, 3) for o, _ in train]; c3 = [c.reshape(-1, 1, 2) for _, c in train]
    flags = cv2.fisheye.CALIB_RECOMPUTE_EXTRINSIC | cv2.fisheye.CALIB_FIX_SKEW
    K0 = np.array([[max(W, H) / np.pi, 0, W / 2 - 0.5], [0, max(W, H) / np.pi, H / 2 - 0.5], [0, 0, 1]]); D0 = np.zeros((4, 1))
    try:
        rms, K, d, _, _ = cv2.fisheye.calibrate(o3, c3, (W, H), K0.copy(), D0.copy(), flags=flags, criteria=crit)
    except cv2.error:                                   # OpenCV 4.14 asserts on some sets of views without a guess
        rms, K, d, _, _ = cv2.fisheye.calibrate(o3, c3, (W, H), K0.copy(), D0.copy(), flags=flags | cv2.fisheye.CALIB_USE_INTRINSIC_GUESS, criteria=crit)
    return rms, K, d

def project(kind, pts, r, t, K, d):
    if kind == "fisheye":
        return cv2.fisheye.projectPoints(pts.reshape(-1, 1, 3), r, t, K, d)[0].reshape(-1, 2)
    return cv2.projectPoints(pts, r, t, K, d)[0].reshape(-1, 2)
def rays(kind, px, K, d):
    p = px.reshape(-1, 1, 2)
    n = (cv2.fisheye.undistortPoints(p, K, d) if kind == "fisheye" else cv2.undistortPoints(p, K, d)).reshape(-1, 2)
    v = np.hstack([n, np.ones((len(n), 1))]); return v / np.linalg.norm(v, axis=1, keepdims=True)
def held_out(kind, K, d):
    se, n = 0.0, 0
    for o, c in test:
        v = rays(kind, c, K, d)
        _, r, t = cv2.solvePnP(o, v[:, :2] / v[:, 2:], np.eye(3), None)
        p = project(kind, o, r, t, K, d); se += ((p - c) ** 2).sum(); n += len(c)
    return np.sqrt(se / n)

models = {"5 terms (default)": ("pinhole",) + fit_pinhole(0),
          "8 terms (rational)": ("pinhole",) + fit_pinhole(cv2.CALIB_RATIONAL_MODEL),
          "fisheye (4 terms)": ("fisheye",) + fit_fisheye()}
for name, (kind, rms, K, d) in models.items():
    print(f"{name:20s} RMS {rms:.3f} px   held-out RMS {held_out(kind, K, d):.3f} px   fx {K[0, 0]:.1f}")

# Where two models disagree, inside the area the corners covered.
allc = np.vstack([c for _, c in views]); cx, cy = allc.mean(0); reach = np.hypot(allc[:, 0] - cx, allc[:, 1] - cy).max()
g = np.array([(x, y) for y in np.arange(20, H, 40) for x in np.arange(20, W, 40)], np.float64)
g = g[np.hypot(g[:, 0] - cx, g[:, 1] - cy) <= reach]
def disagreement(a, b):
    ka, _, Ka, da = models[a]; kb, _, Kb, db = models[b]
    v = rays(ka, g, Ka, da)
    def resid(w):
        R, _ = cv2.Rodrigues(w); p = project(kb, v @ R.T, np.zeros(3), np.zeros(3), Kb, db); p[~np.isfinite(p)] = 1e4
        return (p - g).ravel()
    e = least_squares(resid, np.zeros(3), method="lm")
    return np.linalg.norm(resid(e.x).reshape(-1, 2), axis=1).max()
d58 = disagreement("5 terms (default)", "8 terms (rational)"); d8f = disagreement("8 terms (rational)", "fisheye (4 terms)")
print(f"worst disagreement inside the covered area: 5 vs 8 terms {d58:.2f} px, 8 terms vs fisheye {d8f:.2f} px")
if d58 < 0.5 and d8f < 0.5:
    print("The three models agree to half a pixel. The default 5 terms are enough for this lens.")
elif d8f < 0.5:
    print("5 terms are not enough; 8 terms and the fisheye model agree. Use CALIB_RATIONAL_MODEL, or cv2.fisheye if the lens is wider than about 100 degrees.")
else:
    print("The models disagree. Prefer the one with the lowest held-out RMS, and add views near the edges and corners of the image.")
