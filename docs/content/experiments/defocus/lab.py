"""Three boards of the same geometry rendered through one known camera, out of focus by a disc of chosen diameter.
OpenCV + numpy + scipy only. Camera and poses follow ../image-count/lab.py: 1280 x 960, 1500 px focal length, k1 -0.12;
a 10 x 7 board of 30 mm squares (300 x 210 mm), whole in the frame, 0.7 to 1.25 m away, tilted 10 to 40 degrees."""
import numpy as np, cv2
from scipy.optimize import least_squares

W, H = 1280, 960
K = np.array([[1500., 0, 640], [0, 1500., 480], [0, 0, 1]])
DIST = np.array([-0.12, 0, 0, 0, 0.])
ARUCO = cv2.aruco
SQ, MK, COLS, ROWS = 30.0, 22.0, 10, 7
PX_PER_MM = 8.0
MARGIN_MM = 30.0                                          # one square of white border all round, as a real board has
PATTERN = (COLS - 1, ROWS - 1)                            # inner corners, 9 x 6
BOARDS = {
    "charuco6": ARUCO.CharucoBoard((COLS, ROWS), SQ, MK, ARUCO.getPredefinedDictionary(ARUCO.DICT_6X6_250)),
    "charuco4": ARUCO.CharucoBoard((COLS, ROWS), SQ, MK, ARUCO.getPredefinedDictionary(ARUCO.DICT_4X4_100)),
    "checker": None,
}
OBJ = BOARDS["charuco6"].getChessboardCorners().astype(np.float32)   # the same 54 inner corners for every board

_u, _v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
_pts = np.stack([_u.ravel(), _v.ravel()], 1).reshape(-1, 1, 2)
_n = cv2.undistortPoints(_pts, K, DIST).reshape(-1, 2)
RAYS = np.hstack([_n, np.ones((len(_n), 1))])

_tex = {}
def texture(kind):
    """Board image at 8 px/mm with a one-square white margin, softened by 1.5 px so that printing is not infinitely sharp."""
    if kind not in _tex:
        m = int(MARGIN_MM * PX_PER_MM)
        w, h = int(COLS * SQ * PX_PER_MM), int(ROWS * SQ * PX_PER_MM)
        if kind == "checker":
            img = np.full((h + 2 * m, w + 2 * m), 255, np.uint8)
            s = int(SQ * PX_PER_MM)
            for r in range(ROWS):
                for c in range(COLS):
                    if (r + c) % 2 == 0: img[m + r * s:m + (r + 1) * s, m + c * s:m + (c + 1) * s] = 0
        else:
            img = BOARDS[kind].generateImage((w + 2 * m, h + 2 * m), marginSize=m)
        _tex[kind] = (cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5), m)
    return _tex[kind]

def disc_kernel(diam_px):
    """Uniform disc of the given diameter, area-sampled at 8x, for defocus blur."""
    if diam_px < 1.0: return None
    n = int(np.ceil(diam_px)) | 1
    up = 8; big = np.zeros((n * up, n * up), np.float32)
    c = int(round((n * up - 1) / 2 * 16))
    cv2.circle(big, (c, c), int(round(diam_px / 2 * up * 16)), 1.0, -1, cv2.LINE_AA, 4)
    k = cv2.resize(big, (n, n), interpolation=cv2.INTER_AREA)
    return k / k.sum()

def render(kind, rvec, tvec, rng, disc=0.0, blur=0.8, noise=2.0, background=120):
    """Every pixel is traced through the true lens onto the board plane and the texture sampled there; then the defocus
    disc, a 0.8 px sensor blur and 2 gray levels of noise."""
    out = np.full(H * W, background, np.float32)
    tex, m = texture(kind)
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (RAYS @ n)
    p = (RAYS * s[:, None] - t) @ R
    mx = (p[:, 0] * PX_PER_MM + m - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM + m - 0.5).astype(np.float32)
    inside = np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    img = out.reshape(H, W)
    k = disc_kernel(disc)
    if k is not None: img = cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REPLICATE)
    img = cv2.GaussianBlur(img, (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def truth(rvec, tvec):
    return cv2.projectPoints(OBJ.astype(np.float64), np.asarray(rvec, float), np.asarray(tvec, float), K, DIST)[0].reshape(-1, 2)

def look_at(centre, tilt_deg, rng, spin_deg=0.0):
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = Rt @ Rs; c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0])
    return cv2.Rodrigues(R)[0].ravel(), np.asarray(centre, float) - R @ c_board

def in_frame(p, margin=8 + MARGIN_MM * K[0, 0] / 700):   # the white border must be in the frame too
    return bool(np.all((p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)))

def good_pose(rng, z_range=(700, 1250)):
    """Whole board in the image, tilted 10 to 40 degrees about a random axis, anywhere in the frame."""
    while True:
        z = rng.uniform(*z_range)
        cx = rng.uniform(-0.35, 0.35) * W * z / K[0, 0]; cy = rng.uniform(-0.35, 0.35) * H * z / K[1, 1]
        r, t = look_at((cx, cy, z), rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        if in_frame(truth(r, t)): return r, t

# ---- detectors ---------------------------------------------------------------------------------------------------

def _charuco_detector(kind, tuned):
    dp = ARUCO.DetectorParameters(); cp = ARUCO.CharucoParameters()
    if tuned:
        dp.adaptiveThreshWinSizeMax = 73; dp.adaptiveThreshWinSizeStep = 10
        dp.perspectiveRemovePixelPerCell = 8; dp.perspectiveRemoveIgnoredMarginPerCell = 0.3
        dp.errorCorrectionRate = 1.0; dp.polygonalApproxAccuracyRate = 0.05
        cp.tryRefineMarkers = True
    return ARUCO.CharucoDetector(BOARDS[kind], cp, dp)

_dets = {}
def detect_charuco(img, kind="charuco6", tuned=False):
    """Corners and their ids from the ChArUco reader, or (None, None) when it returns fewer than 6."""
    key = (kind, tuned)
    if key not in _dets: _dets[key] = _charuco_detector(kind, tuned)
    cc, ci, _, _ = _dets[key].detectBoard(img)
    if ci is None or len(ci) < 6: return None, None
    return cc.reshape(-1, 2).astype(np.float32), ci.ravel()

def detect_checker_sb(img):
    """cv2.findChessboardCornersSB, the detector OpenCV recommends; all 54 corners or none."""
    ok, c = cv2.findChessboardCornersSB(img, PATTERN, cv2.CALIB_CB_NORMALIZE_IMAGE | cv2.CALIB_CB_EXHAUSTIVE | cv2.CALIB_CB_ACCURACY)
    if not ok: return None, None
    return c.reshape(-1, 2).astype(np.float32), np.arange(len(OBJ))

def detect_checker_legacy(img):
    """cv2.findChessboardCorners followed by cornerSubPix in an 11 x 11 window; all 54 corners or none."""
    ok, c = cv2.findChessboardCorners(img, PATTERN, cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: return None, None
    c = cv2.cornerSubPix(img, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001))
    return c.reshape(-1, 2).astype(np.float32), np.arange(len(OBJ))

# condition name: (board rendered, detector)
DETECTORS = {
    "charuco6":       ("charuco6", lambda im: detect_charuco(im, "charuco6", False)),
    "charuco6-tuned": ("charuco6", lambda im: detect_charuco(im, "charuco6", True)),
    "charuco4":       ("charuco4", lambda im: detect_charuco(im, "charuco4", False)),
    "checker-sb":     ("checker", detect_checker_sb),
    "checker-legacy": ("checker", detect_checker_legacy),
}

def corner_error(corners, ids, tr):
    """RMS and worst distance from each returned corner to the nearest true corner (a checkerboard may come back
    turned by 180 degrees, which is a valid labeling of this board)."""
    d = np.linalg.norm(corners[:, None, :] - tr[None, :, :], axis=2).min(1)
    return float(np.sqrt(np.mean(d ** 2))), float(d.max())

def model_error(K2, d2, step=40):
    """Mean and worst pixel difference between the true camera and a solved one, after the best rotation between them."""
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    n = cv2.undistortPoints(px.reshape(-1, 1, 2), K, DIST).reshape(-1, 2); rays = np.hstack([n, np.ones((len(n), 1))])
    def resid(w):
        return (cv2.projectPoints(rays, w, np.zeros(3), K2, d2)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def blur_disc_px(focal_mm, pitch_um, focus_mm, object_mm, f_number):
    """Diameter of the defocus disc, in pixels, for a thin lens of focal_mm focused at focus_mm, object at object_mm."""
    c = (focal_mm ** 2 / f_number) * abs(object_mm - focus_mm) / (object_mm * (focus_mm - focal_mm))
    return c / (pitch_um / 1000.0)
