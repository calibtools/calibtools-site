"""ChArUco boards with four marker sizes, rendered through one known camera, read by cv2.aruco.CharucoDetector with
its default and a tightened corner refinement, and with a second cornerSubPix pass after it.
OpenCV + numpy + scipy only. Camera, boards and poses follow ../defocus/lab.py, rendered with 3 x 3 samples per pixel (1280 x 960, 1500 px focal length, k1 -0.12;
10 x 7 boards of 30 mm squares with a one-square white margin, whole in the frame, tilted 10 to 40 degrees)."""
import numpy as np, cv2
from scipy.optimize import least_squares

W, H = 1280, 960
K = np.array([[1500., 0, 640], [0, 1500., 480], [0, 0, 1]])
DIST = np.array([-0.12, 0, 0, 0, 0.])
ARUCO = cv2.aruco
SQ, COLS, ROWS = 30.0, 10, 7
PX_PER_MM = 8.0
MARGIN_MM = 30.0
PATTERN = (COLS - 1, ROWS - 1)
DICT = ARUCO.getPredefinedDictionary(ARUCO.DICT_6X6_250)
MARKER_MM = {"mk15": 15.0, "mk18": 18.0, "mk22": 22.0, "mk25": 25.0}      # marker / square = 0.50, 0.60, 0.73, 0.83
BOARDS = {k: ARUCO.CharucoBoard((COLS, ROWS), SQ, mk, DICT) for k, mk in MARKER_MM.items()}
BOARDS["checker"] = None
OBJ = BOARDS["mk22"].getChessboardCorners().astype(np.float32)             # the same 54 inner corners for every board

SS = 3                                                    # 3 x 3 samples per pixel, so that a pixel integrates over its footprint
def _rays(dx, dy):
    u, v = np.meshgrid(np.arange(W, dtype=np.float64) + dx, np.arange(H, dtype=np.float64) + dy)
    n = cv2.undistortPoints(np.stack([u.ravel(), v.ravel()], 1).reshape(-1, 1, 2), K, DIST).reshape(-1, 2)
    return np.hstack([n, np.ones((len(n), 1))]).astype(np.float32)
_OFFS = (np.arange(SS) + 0.5) / SS - 0.5
RAYS = [_rays(dx, dy) for dy in _OFFS for dx in _OFFS]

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
    """Every pixel is traced through the true lens onto the board plane at 3 x 3 points of its footprint and the texture
    averaged there; then an optional defocus disc, a 0.8 px sensor blur and 2 gray levels of noise. Point sampling,
    one ray per pixel, leaves an aliased edge whose position error changes from pose to pose by 0.1 to 0.2 px."""
    tex, m = texture(kind)
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2].astype(np.float32)
    acc = np.zeros(H * W, np.float32)
    for rays in RAYS:
        with np.errstate(divide="ignore", invalid="ignore"):
            s = (t @ n) / (rays @ n)
        p = (rays * s[:, None] - t.astype(np.float32)) @ R.astype(np.float32)
        mx = (p[:, 0] * PX_PER_MM + m - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM + m - 0.5).astype(np.float32)
        inside = np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
        val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
        acc += np.where(inside, val, background)
    img = acc.reshape(H, W) / len(RAYS)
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

def in_frame(p, margin=8 + MARGIN_MM * K[0, 0] / 700):
    return bool(np.all((p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)))

def good_pose(rng, z_range=(700, 1250)):
    """Whole board in the image, tilted 10 to 40 degrees about a random axis, anywhere in the frame."""
    while True:
        z = rng.uniform(*z_range)
        cx = rng.uniform(-0.35, 0.35) * W * z / K[0, 0]; cy = rng.uniform(-0.35, 0.35) * H * z / K[1, 1]
        r, t = look_at((cx, cy, z), rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        if in_frame(truth(r, t)): return r, t

# ---- readers -----------------------------------------------------------------------------------------------------

CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)

def charuco_detector(kind, accuracy=None, iterations=None):
    """CharucoDetector for one board. accuracy / iterations set cornerRefinementMinAccuracy (default 0.1 px) and
    cornerRefinementMaxIterations (default 30), which the detector also uses for the chessboard corners."""
    dp = ARUCO.DetectorParameters()
    if accuracy is not None: dp.cornerRefinementMinAccuracy = accuracy
    if iterations is not None: dp.cornerRefinementMaxIterations = iterations
    return ARUCO.CharucoDetector(BOARDS[kind], ARUCO.CharucoParameters(), dp)

_dets = {}
def detect_charuco(img, kind, accuracy=None, iterations=None):
    key = (kind, accuracy, iterations)
    if key not in _dets: _dets[key] = charuco_detector(kind, accuracy, iterations)
    cc, ci, mc, mi = _dets[key].detectBoard(img)
    if ci is None or len(ci) < 6: return None, None, None
    return cc.reshape(-1, 2).astype(np.float32), ci.ravel(), (mc, mi)

def subpix(img, corners, half):
    """A second cornerSubPix pass in a (2 half + 1) square window, to 0.001 px."""
    c = cv2.cornerSubPix(img, corners.reshape(-1, 1, 2).copy(), (half, half), (-1, -1), CRIT)
    return c.reshape(-1, 2).astype(np.float32)

def mask_markers(img, marker_corners, grow_px=1.5):
    """A copy of the image with every detected marker painted white, grown by grow_px, so that only the squares remain."""
    out = img.copy()
    for q in marker_corners:
        q = q.reshape(4, 2); c = q.mean(0)
        d = q - c; q2 = q + d / np.linalg.norm(d, axis=1, keepdims=True) * grow_px * np.sqrt(2)
        cv2.fillConvexPoly(out, np.round(q2 * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
    return out

def detect_checker_sb(img):
    ok, c = cv2.findChessboardCornersSB(img, PATTERN, cv2.CALIB_CB_NORMALIZE_IMAGE | cv2.CALIB_CB_EXHAUSTIVE | cv2.CALIB_CB_ACCURACY)
    if not ok: return None, None
    return c.reshape(-1, 2).astype(np.float32), np.arange(len(OBJ))

def detect_checker_legacy(img, half=5):
    ok, c = cv2.findChessboardCorners(img, PATTERN, cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: return None, None
    return subpix(img, c, half), np.arange(len(OBJ))

def read_all(img, kind):
    """Every reader on one image of one ChArUco board. Returns {reader: (corners, ids)}; a reader that failed gives (None, None)."""
    out = {}
    cc, ci, mk = detect_charuco(img, kind)
    out["default"] = (cc, ci)
    out["accurate"] = detect_charuco(img, kind, 0.001, 40)[:2]
    for half in (2, 5, 10):
        out[f"default+subpix{2 * half + 1}"] = (subpix(img, cc, half), ci) if ci is not None else (None, None)
    if ci is not None:
        masked = mask_markers(img, mk[0])
        for half in (5, 10):
            out[f"masked+subpix{2 * half + 1}"] = (subpix(masked, cc, half), ci)
        out["masked3+subpix21"] = (subpix(mask_markers(img, mk[0], 3.0), cc, 10), ci)
    else:
        out["masked+subpix11"] = out["masked+subpix21"] = out["masked3+subpix21"] = (None, None)
    return out

READERS = ["default", "accurate", "default+subpix5", "default+subpix11", "default+subpix21", "masked+subpix11", "masked+subpix21", "masked3+subpix21"]

def corner_error(corners, ids, tr, nearest=False):
    """RMS and worst distance from each returned corner to its true corner (nearest=True for a checkerboard, which may
    come back turned by 180 degrees)."""
    if nearest: d = np.linalg.norm(corners[:, None, :] - tr[None, :, :], axis=2).min(1)
    else: d = np.linalg.norm(corners - tr[ids], axis=1)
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
