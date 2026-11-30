"""A heated calibration plate seen by a 640 x 512 LWIR camera (17 um pixels, 13 mm lens, focal length 765 px).
The plate carries a 10 x 7 checkerboard of 40 mm squares, or 9 x 6 dots on a 40 mm pitch. Every pixel is traced through
the true lens onto the plate; heat spreading blurs the pattern on the plate, the lens blurs it in the image.
numpy, scipy and OpenCV only."""
import numpy as np, cv2
from scipy.optimize import least_squares
W, H = 640, 512
K = np.array([[765., 0, 320], [0, 765., 256], [0, 0, 1]])
DIST = np.array([-0.22, 0.06, 0, 0, 0.])
COLS, ROWS, SQ = 10, 7, 40.0                       # squares across, down, mm
PATTERN = (COLS - 1, ROWS - 1)                     # inner corners, and dots
PLATE = (COLS * SQ, ROWS * SQ)                     # 400 x 280 mm of pattern
EDGE = 20.0                                        # plain plate around the pattern, mm
PX_MM = 4.0
_u, _v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
_n = cv2.undistortPoints(np.stack([_u.ravel(), _v.ravel()], 1).reshape(-1, 1, 2), K, DIST).reshape(-1, 2)
RAYS = np.hstack([_n, np.ones((len(_n), 1))]).astype(np.float32)
POINTS = np.array([[(c + 1) * SQ, (r + 1) * SQ, 0] for r in range(ROWS - 1) for c in range(COLS - 1)], np.float64)   # corners, and dot centres
OUTLINE = np.array([[-EDGE, -EDGE, 0], [PLATE[0] + EDGE, -EDGE, 0], [PLATE[0] + EDGE, PLATE[1] + EDGE, 0], [-EDGE, PLATE[1] + EDGE, 0]], np.float64)

def checker_texture():
    """1 = warm, 0 = cool. The plain edge of the plate is warm."""
    s = int(SQ * PX_MM); e = int(EDGE * PX_MM); t = np.ones((ROWS * s + 2 * e, COLS * s + 2 * e), np.float32)
    for r in range(ROWS):
        for c in range(COLS):
            if (r + c) % 2 == 0: t[e + r * s:e + (r + 1) * s, e + c * s:e + (c + 1) * s] = 0
    return t

def dots_texture(diameter=20.0):
    """Cool dots on a warm plate."""
    s = int(SQ * PX_MM); e = int(EDGE * PX_MM); t = np.ones((ROWS * s + 2 * e, COLS * s + 2 * e), np.uint8) * 255
    for x, y, _ in POINTS:
        cv2.circle(t, (int(round(x * PX_MM * 16)) + e * 16, int(round(y * PX_MM * 16)) + e * 16), int(round(diameter / 2 * PX_MM * 16)), 0, -1, cv2.LINE_AA, 4)
    return t.astype(np.float32) / 255

def spread(tex, sigma_mm):
    """Heat spreading in the plate: a Gaussian on the plate itself."""
    return tex if sigma_mm <= 0 else cv2.GaussianBlur(tex, (0, 0), sigma_mm * PX_MM, borderType=cv2.BORDER_REPLICATE)

def pattern(rvec, tvec, tex, cam=None):
    """The pattern as the camera sees it before any blur or noise: 1 warm, 0 cool, -1 where there is no plate."""
    rays, w, h = (RAYS, W, H) if cam is None else cam
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (rays @ n)
    p = (rays * s[:, None] - t) @ R
    e = EDGE * PX_MM
    mx = (p[:, 0] * PX_MM + e - 0.5).astype(np.float32).reshape(h, w); my = (p[:, 1] * PX_MM + e - 0.5).astype(np.float32).reshape(h, w)
    scale = PX_MM * float(np.median(s[np.isfinite(s)])) / K[0, 0]
    src = tex if scale < 1.5 else cv2.GaussianBlur(tex, (0, 0), 0.5 * scale)
    out = cv2.remap(src, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=-1.0)
    out[(s <= 0).reshape(h, w)] = -1
    return out

def frame8(pat, rng, contrast=60.0, cool=110.0, room=90.0, blur=1.5, noise=1.5, invert=False):
    """An 8-bit frame: cool squares at `cool`, warm ones `contrast` above, the room behind the plate at `room`."""
    a = np.clip(pat, 0, 1)
    if invert: a = 1 - a
    img = cool + a * contrast; img[pat < 0] = room
    img = cv2.GaussianBlur(img, (0, 0), blur) + rng.normal(0, noise, img.shape).astype(np.float32)
    return np.clip(np.rint(img), 0, 255).astype(np.uint8)

def frame14(pat, rng, contrast=300.0, cool=7600.0, room=7500.0, blur=1.5, noise=8.0):
    """A 14-bit radiometric frame in a uint16 array."""
    img = cool + np.clip(pat, 0, 1) * contrast; img[pat < 0] = room
    img = cv2.GaussianBlur(img, (0, 0), blur) + rng.normal(0, noise, img.shape).astype(np.float32)
    return np.clip(np.rint(img), 0, 16383).astype(np.uint16)

def stretch(img, lo=1, hi=99):
    """Map the lo..hi percentile range to 0..255."""
    a, b = np.percentile(img, [lo, hi])
    return np.clip((img.astype(np.float32) - a) * 255.0 / max(b - a, 1), 0, 255).astype(np.uint8)

def project(pts, rvec, tvec, Kc=K, dc=DIST):
    return cv2.projectPoints(pts, np.asarray(rvec, float), np.asarray(tvec, float), Kc, dc)[0].reshape(-1, 2)

def pose(rng, dist=(900, 1500), tilt=(0, 40), roll=20, size=(W, H), Kc=K, dc=DIST, place=0.5):
    """A view with the whole plate in the image: distance in mm, tilt in degrees about a random axis."""
    w, h = PLATE
    for _ in range(100000):
        z = rng.uniform(*dist)
        u = size[0] / 2 + rng.uniform(-place, place) * size[0]; v = size[1] / 2 + rng.uniform(-place, place) * size[1]
        ray = cv2.undistortPoints(np.array([[[u, v]]], np.float64), Kc, dc).reshape(2)
        centre = np.array([ray[0] * z, ray[1] * z, z])
        ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
        Rt, _ = cv2.Rodrigues(ax * np.deg2rad(rng.uniform(*tilt))); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(rng.uniform(-roll, roll))]))
        R = Rt @ Rs; t = centre - R @ np.array([w / 2, h / 2, 0]); r = cv2.Rodrigues(R)[0].ravel()
        p = project(OUTLINE, r, t, Kc, dc)
        if (p[:, 0] > 3).all() and (p[:, 0] < size[0] - 3).all() and (p[:, 1] > 3).all() and (p[:, 1] < size[1] - 3).all(): return r, t
    raise RuntimeError("no pose found")

TERM = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.01)

def find_classic(img, refine_on=None, win=9):
    ok, c = cv2.findChessboardCorners(img, PATTERN, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: return None
    return cv2.cornerSubPix(img if refine_on is None else refine_on, c, (win // 2, win // 2), (-1, -1), TERM).reshape(-1, 2)

def find_sb(img, refine_on=None, win=9, flags=0):
    """findChessboardCornersSB; with refine_on, followed by cornerSubPix on that image."""
    ok, c = cv2.findChessboardCornersSB(img, PATTERN, flags=flags)
    if not ok: return None
    c = c.astype(np.float32)
    if refine_on is not None: c = cv2.cornerSubPix(refine_on, c, (win // 2, win // 2), (-1, -1), TERM)
    return c.reshape(-1, 2)

def find_sb_2x(img):
    """findChessboardCornersSB on the image enlarged two times, the corners brought back to the original pixels."""
    big = cv2.resize(img, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    ok, c = cv2.findChessboardCornersSB(big, PATTERN, flags=0)
    return (c.reshape(-1, 2) - 0.5) / 2 if ok else None

def blob_detector(tuned=True, warm_dots=False):
    p = cv2.SimpleBlobDetector_Params()
    if tuned:
        p.filterByArea = True; p.minArea = 20; p.maxArea = 20000
        p.filterByCircularity = False; p.filterByConvexity = False; p.filterByInertia = False
        p.minThreshold = 20; p.maxThreshold = 240; p.thresholdStep = 20
    p.blobColor = 255 if warm_dots else 0
    return cv2.SimpleBlobDetector_create(p)

def find_circles(img, tuned=True, warm_dots=False):
    src = cv2.GaussianBlur(img, (0, 0), 1.0) if tuned else img
    ok, c = cv2.findCirclesGrid(src, PATTERN, flags=cv2.CALIB_CB_SYMMETRIC_GRID, blobDetector=blob_detector(tuned, warm_dots))
    return c.reshape(-1, 2) if ok else None

def point_error(found, r, t, Kc=K, dc=DIST):
    """Mean distance from the true projections, the board read from whichever end fits."""
    truth = project(POINTS, r, t, Kc, dc)
    return float(min(np.linalg.norm(found - truth, axis=1).mean(), np.linalg.norm(found[::-1] - truth, axis=1).mean()))

WRONG_PX = 3.0
def worst_point(found, r, t, Kc=K, dc=DIST):
    """Largest distance of any returned point from its true projection. Above WRONG_PX the grid is counted as wrong."""
    truth = project(POINTS, r, t, Kc, dc)
    return float(min(np.linalg.norm(found - truth, axis=1).max(), np.linalg.norm(found[::-1] - truth, axis=1).max()))

def model_error(K2, d2, step=32, Kc=K, dc=DIST, size=(W, H)):
    """Worst pixel difference between the true camera and a solved one, after the best rotation between them is removed."""
    xs = np.arange(step / 2, size[0], step); ys = np.arange(step / 2, size[1], step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    n = cv2.undistortPoints(px.reshape(-1, 1, 2), Kc, dc).reshape(-1, 2); rays = np.hstack([n, np.ones((len(n), 1))])
    def resid(w): return (cv2.projectPoints(rays, w, np.zeros(3), K2, d2)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    return float(np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1).max())

def calibrate(points_per_view):
    obj = [POINTS.astype(np.float32)] * len(points_per_view)
    img = [p.reshape(-1, 1, 2).astype(np.float32) for p in points_per_view]
    rms, K2, d2, _, _ = cv2.calibrateCamera(obj, img, (W, H), None, None)
    return dict(rms=float(rms), f_error_pct=float(100 * (K2[0, 0] - K[0, 0]) / K[0, 0]), fy_over_fx=float(K2[1, 1] / K2[0, 0]),
                principal_px=float(np.hypot(K2[0, 2] - K[0, 2], K2[1, 2] - K[1, 2])), model_px=model_error(K2, d2)), K2, d2
