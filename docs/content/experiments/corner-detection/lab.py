"""One 10 x 7 board, 25 mm squares, rendered through a known camera and then spoiled one way at a time.
The same outline carries three patterns: ChArUco (18 mm DICT_6X6_250 markers), a plain checkerboard, and a grid of
AprilTag 36h11 tags. OpenCV + numpy only."""
import numpy as np, cv2
W, H = 1920, 1440
K = np.array([[2250., 0, 960], [0, 2250., 720], [0, 0, 1]])
DIST = np.array([-0.12, 0, 0, 0, 0.])
ARUCO = cv2.aruco
COLS, ROWS, SQ, MK = 10, 7, 25.0, 18.0
BOARD_MM = (COLS * SQ, ROWS * SQ)
PX_MM, MARGIN = 8.0, 80                                   # texture scale; 80 texture px = 10 mm of white around the pattern
_u, _v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
_n = cv2.undistortPoints(np.stack([_u.ravel(), _v.ravel()], 1).reshape(-1, 1, 2), K, DIST).reshape(-1, 2)
RAYS = np.hstack([_n, np.ones((len(_n), 1))]).astype(np.float32)            # direction of each pixel
OUTLINE = np.array([[0, 0, 0], [BOARD_MM[0], 0, 0], [BOARD_MM[0], BOARD_MM[1], 0], [0, BOARD_MM[1], 0]], np.float64)

def _tex(img):
    return cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5)

class Charuco:
    """10 x 7 ChArUco. `dictionary` and `marker` can be changed to try a board with fewer bits."""
    def __init__(self, dictionary=ARUCO.DICT_6X6_250, marker=MK, cols=COLS, rows=ROWS, legacy=False):
        self.dict = ARUCO.getPredefinedDictionary(dictionary)
        self.cols, self.rows = cols, rows
        self.cv = ARUCO.CharucoBoard((cols, rows), SQ, marker, self.dict)
        if legacy: self.cv.setLegacyPattern(True)
        self.bits = self.dict.markerSize + 2              # cells across one marker, border included
        self.marker = marker
        self.size_mm = (cols * SQ, rows * SQ)
        self.corners = self.cv.getChessboardCorners().astype(np.float64)
        self.n_markers = len(self.cv.getIds())
        self.tex = _tex(self.cv.generateImage((int(self.size_mm[0] * PX_MM) + 2 * MARGIN, int(self.size_mm[1] * PX_MM) + 2 * MARGIN), marginSize=MARGIN))
        self.detector = ARUCO.CharucoDetector(self.cv)

class Checker:
    """The same squares without markers. margin=False removes the white band around the pattern."""
    def __init__(self, margin=True):
        s = int(SQ * PX_MM); m = MARGIN
        img = np.full((ROWS * s + 2 * m, COLS * s + 2 * m), 255 if margin else 0, np.uint8)
        for r in range(ROWS):
            for c in range(COLS):
                img[m + r * s:m + (r + 1) * s, m + c * s:m + (c + 1) * s] = 0 if (r + c) % 2 == 0 else 255
        self.tex = _tex(img); self.pattern = (COLS - 1, ROWS - 1); self.size_mm = BOARD_MM
        self.corners = np.array([[(c + 1) * SQ, (r + 1) * SQ, 0] for r in range(ROWS - 1) for c in range(COLS - 1)], np.float64)

class TagGrid:
    """6 x 4 AprilTag 36h11 tags, 30 mm with 10 mm gaps, on the same 250 x 175 mm outline."""
    def __init__(self):
        self.dict = ARUCO.getPredefinedDictionary(ARUCO.DICT_APRILTAG_36h11)
        self.cv = ARUCO.GridBoard((6, 4), 30.0, 10.0, self.dict)
        self.bits = self.dict.markerSize + 2; self.marker = 30.0; self.n_markers = 24; self.size_mm = BOARD_MM
        inner = self.cv.generateImage((int(230 * PX_MM), int(150 * PX_MM)), marginSize=0)
        img = np.full((int(BOARD_MM[1] * PX_MM) + 2 * MARGIN, int(BOARD_MM[0] * PX_MM) + 2 * MARGIN), 255, np.uint8)
        y0 = MARGIN + int(12.5 * PX_MM); x0 = MARGIN + int(10 * PX_MM)
        img[y0:y0 + inner.shape[0], x0:x0 + inner.shape[1]] = inner
        self.tex = _tex(img)

def distance_for_bit(board, px_per_bit):
    """Distance at which one marker cell, square-on at the image centre, is `px_per_bit` pixels wide."""
    return K[0, 0] * (board.marker / board.bits) / px_per_bit

def distance_for_square(px_per_square):
    return K[0, 0] * SQ / px_per_square

def render(board, rvec, tvec, rng, blur=0.8, noise=2.0, background=120, black=30.0, white=200.0, gain=1.0, glare=None):
    """Every pixel is traced through the true lens onto the board plane and the texture is sampled there.
    black / white: the gray levels the print's black and white come out at. gain: exposure factor applied before clipping.
    glare: (u, v, radius) of a saturated spot with a soft edge."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (RAYS @ n)
    p = (RAYS * s[:, None] - t) @ R
    mx = (p[:, 0] * PX_MM + MARGIN - 0.5).astype(np.float32).reshape(H, W); my = (p[:, 1] * PX_MM + MARGIN - 0.5).astype(np.float32).reshape(H, W)
    scale = PX_MM * float(np.median(s[np.isfinite(s)])) / K[0, 0]
    tex = board.tex if scale < 1.5 else cv2.GaussianBlur(board.tex, (0, 0), 0.5 * scale)   # a sensor pixel averages the print
    out = cv2.remap(tex, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=-1.0)
    off = (out < 0) | (s <= 0).reshape(H, W)
    out = black + out / 255.0 * (white - black); out[off] = background
    out = cv2.GaussianBlur(out, (0, 0), blur) * gain
    if glare is not None:
        gu, gv, gr = glare
        d = np.hypot(_u - gu, _v - gv).astype(np.float32)
        out = out + 400.0 * np.clip((gr * 1.25 - d) / (gr * 0.25), 0, 1)       # saturated inside the radius, fading over a quarter of it
    out = out + rng.normal(0, noise, (H, W)).astype(np.float32)
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)

def project(pts, rvec, tvec):
    return cv2.projectPoints(pts, np.asarray(rvec, float), np.asarray(tvec, float), K, DIST)[0].reshape(-1, 2)

def inside(p, margin=8):
    return (p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)

def pose(rng, z, tilt=(0, 35), roll=45, place="spread"):
    """A view at distance z (to the board centre, +-5 %). tilt: range in degrees away from square-on, about a random axis.
    roll: the board is turned in its plane by up to +-roll degrees. place: 'spread' = whole board in the image, anywhere;
    'overhang' = between 40 % and 80 % of the inner corners in the image."""
    w, h = BOARD_MM
    inner = np.array([[(c + 1) * SQ, (r + 1) * SQ, 0] for r in range(ROWS - 1) for c in range(COLS - 1)], np.float64)
    out_m = OUTLINE + np.array([[-10, -10, 0], [10, -10, 0], [10, 10, 0], [-10, 10, 0]])      # the white band has to be in the image too
    for _ in range(100000):
        zz = z * rng.uniform(0.95, 1.05)
        span = 0.5 if place == "spread" else 0.62
        u = W / 2 + rng.uniform(-span, span) * W; v = H / 2 + rng.uniform(-span, span) * H
        ray = cv2.undistortPoints(np.array([[[u, v]]], np.float64), K, DIST).reshape(2)
        centre = np.array([ray[0] * zz, ray[1] * zz, zz])
        ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
        Rt, _ = cv2.Rodrigues(ax * np.deg2rad(rng.uniform(*tilt))); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(rng.uniform(-roll, roll))]))
        R = Rt @ Rs; t = centre - R @ np.array([w / 2, h / 2, 0])
        r = cv2.Rodrigues(R)[0].ravel()
        if place == "spread":
            if inside(project(out_m, r, t)).all(): return r, t
        else:
            f = inside(project(inner, r, t)).mean()
            if 0.4 <= f <= 0.8: return r, t
    raise RuntimeError("no pose found")

def charuco_counts(board, img, r, t, detector=None, scale=1.0):
    """markers decoded, corners returned, corners returned more than 2 px from where they really are, corners in the image."""
    det = detector or board.detector
    cc, ci, mc, mi = det.detectBoard(img)
    truth = project(board.corners, r, t); vis = int(inside(truth, 0).sum())
    n_m = 0 if mi is None else len(mi); n_c = 0 if ci is None else len(ci); wrong = 0
    if n_c:
        e = np.linalg.norm(cc.reshape(-1, 2) / scale - truth[ci.ravel()], axis=1); wrong = int((e > 2).sum())
    return n_m, n_c, wrong, vis

def board_roi(img, r, t, pad=60):
    """The part of the image around the board, and its offset. findChessboardCorners needs about a minute to give up on a
    full 1920 x 1440 frame it cannot read (see slow_no.py), and a tenth of a second on this crop."""
    o = project(OUTLINE, r, t)
    x0, y0 = np.maximum(np.floor(o.min(0) - pad).astype(int), 0); x1, y1 = np.minimum(np.ceil(o.max(0) + pad).astype(int), (W, H))
    return np.ascontiguousarray(img[y0:y1, x0:x1]), np.array([x0, y0], np.float64)

def checker_found(ch, img, r, t, which):
    """(found, corners more than 2 px off) for findChessboardCorners + cornerSubPix ('classic') or findChessboardCornersSB ('sb')."""
    roi, off = board_roi(img, r, t)
    if which == "sb":
        ok, c = cv2.findChessboardCornersSB(roi, ch.pattern, flags=cv2.CALIB_CB_NORMALIZE_IMAGE)
    else:
        ok, c = cv2.findChessboardCorners(roi, ch.pattern, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        if ok: c = cv2.cornerSubPix(roi, c, (5, 5), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.01))
    if not ok: return False, 0
    truth = project(ch.corners, r, t); c = c.reshape(-1, 2) + off
    e = np.minimum(np.linalg.norm(c - truth, axis=1), np.linalg.norm(c[::-1] - truth, axis=1))   # the board may be read from either end
    return True, int((e > 2).sum())
