"""A simulated time-of-flight camera: 640 x 480, focal length 460 px, a wide lens with barrel distortion. Per pixel it
gives an amplitude (a 16-bit image under its own light) and a radial distance in mm with an offset, a scale error,
a periodic error, more noise where the amplitude is low, and mixed values where two surfaces share a pixel.
numpy, scipy and OpenCV only."""
import numpy as np, cv2
from scipy.optimize import least_squares
W, H = 640, 480
K = np.array([[460., 0, 320], [0, 460., 240], [0, 0, 1]])
DIST = np.array([-0.26, 0.085, 0, 0, -0.012])
OFFSET_MM, SCALE, WIGGLE_MM, WIGGLE_PERIOD_MM, WIGGLE_PHASE = 15.0, 1.003, 8.0, 1875.0, 0.6
AMP_WHITE_1M, NOISE_WHITE_1M = 8000.0, 3.0            # counts and mm, white surface square to the camera at 1 m on the axis
WHITE, BLACK, WALL, WALL_BEHIND_MM = 0.85, 0.05, 0.40, 800.0
PX_MM = 2.0
DICT = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
_u, _v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
PIXELS = np.stack([_u.ravel(), _v.ravel()], 1)

def rays_of(Kc, dc):
    """Ray of every pixel with z = 1, through a camera model."""
    n = cv2.undistortPoints(PIXELS.reshape(-1, 1, 2), Kc, dc).reshape(-1, 2)
    return np.hstack([n, np.ones((len(n), 1))])
RAYS = rays_of(K, DIST); RAY_LEN = np.linalg.norm(RAYS, axis=1)

class Board:
    """A 7 x 5 ChArUco board; scale 1 has 80 mm squares and 60 mm markers, with a 30 mm white border per unit of scale."""
    def __init__(self, scale=1.0):
        self.square, self.marker, self.border = 80.0 * scale, 60.0 * scale, 30.0 * scale
        self.size = (7 * self.square, 5 * self.square)
        self.cv = cv2.aruco.CharucoBoard((7, 5), self.square, self.marker, DICT)
        self.corners = self.cv.getChessboardCorners().astype(np.float64)
        px = PX_MM / scale; self.px_mm = px; b = int(round(self.border * px))
        img = self.cv.generateImage((int(self.size[0] * px) + 2 * b, int(self.size[1] * px) + 2 * b), marginSize=b)
        self.texture = BLACK + (WHITE - BLACK) * img.astype(np.float32) / 255
        w, h = self.size; B = self.border
        self.outline = np.array([[-B, -B, 0], [w + B, -B, 0], [w + B, h + B, 0], [-B, h + B, 0]], np.float64)

def project(pts, rvec, tvec, Kc=K, dc=DIST):
    return cv2.projectPoints(np.asarray(pts, np.float64), np.asarray(rvec, float), np.asarray(tvec, float), Kc, dc)[0].reshape(-1, 2)

def pose(board, rng, dist, tilt=(0, 35), roll=15, place=0.25, need_inside=False):
    """Board centre `dist` mm away along a ray near the image centre (within `place` of the image size), tilted about a random axis."""
    w, h = board.size
    for _ in range(10000):
        z = rng.uniform(*dist) if isinstance(dist, tuple) else float(dist)
        u = W / 2 + rng.uniform(-place, place) * W; v = H / 2 + rng.uniform(-place, place) * H
        ray = cv2.undistortPoints(np.array([[[u, v]]], np.float64), K, DIST).reshape(2)
        centre = np.array([ray[0], ray[1], 1.0]); centre *= z / np.linalg.norm(centre)
        ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
        Rt, _ = cv2.Rodrigues(ax * np.deg2rad(rng.uniform(*tilt))); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(rng.uniform(-roll, roll))]))
        R = Rt @ Rs; t = centre - R @ np.array([w / 2, h / 2, 0]); r = cv2.Rodrigues(R)[0].ravel()
        if not need_inside: return r, t
        p = project(board.outline, r, t)
        if (p[:, 0] > 2).all() and (p[:, 0] < W - 2).all() and (p[:, 1] > 2).all() and (p[:, 1] < H - 2).all(): return r, t
    raise RuntimeError("no pose found")

def capture(board, rvec, tvec, rng, light=1.0, blur=1.0, black_extra_mm=0.0, depth_noise=True):
    """One exposure: amplitude (uint16) and radial distance in mm (float32). Also the true radial distance of the surface in each pixel
    and a mask of the pixels that see the board."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (RAYS @ n)
    p = (RAYS * s[:, None] - t) @ R
    b = board.border * board.px_mm
    mx = (p[:, 0] * board.px_mm + b - 0.5).astype(np.float32).reshape(H, W); my = (p[:, 1] * board.px_mm + b - 0.5).astype(np.float32).reshape(H, W)
    scale = board.px_mm * float(np.median(s[np.isfinite(s) & (s > 0)])) / K[0, 0]
    src = board.texture if scale < 1.5 else cv2.GaussianBlur(board.texture, (0, 0), 0.5 * scale)
    refl = cv2.remap(src, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=-1.0)
    on = (refl >= 0) & (s > 0).reshape(H, W)
    centre_z = float((R @ np.array([board.size[0] / 2, board.size[1] / 2, 0]) + t)[2]); wall_z = centre_z + WALL_BEHIND_MM
    z = np.where(on, s.reshape(H, W), wall_z); radial = z * RAY_LEN.reshape(H, W)
    cos_inc = np.where(on, np.abs(RAYS @ n).reshape(H, W) / RAY_LEN.reshape(H, W), 1.0 / RAY_LEN.reshape(H, W))
    cos_axis = 1.0 / RAY_LEN.reshape(H, W)
    r_ = np.where(on, refl, WALL)
    amp = light * AMP_WHITE_1M / WHITE * r_ * cos_inc * cos_axis ** 3 / (radial / 1000.0) ** 2
    # what the pixel reports before noise: its own error model, plus a shift on dark surfaces
    dark = np.clip((WHITE - r_) / (WHITE - BLACK), 0, 1)
    reported = radial * SCALE + OFFSET_MM + WIGGLE_MM * np.sin(2 * np.pi * radial / WIGGLE_PERIOD_MM + WIGGLE_PHASE) + black_extra_mm * dark * on
    # the lens mixes neighbours: amplitude adds, distance is the amplitude-weighted mean (two returns in one pixel)
    a = cv2.GaussianBlur(amp.astype(np.float32), (0, 0), blur); d = cv2.GaussianBlur((amp * reported).astype(np.float32), (0, 0), blur) / np.maximum(a, 1e-6)
    a_noisy = a + rng.normal(0, 1, a.shape) * np.sqrt(np.maximum(a, 0) * 0.5 + 25.0)
    if depth_noise: d = d + rng.normal(0, 1, d.shape) * NOISE_WHITE_1M * np.sqrt(AMP_WHITE_1M / np.maximum(a, 20.0))
    return np.clip(np.rint(a_noisy), 0, 65535).astype(np.uint16), d.astype(np.float32), radial, on

def model_error_mm(radial_mm):
    """What the simulated depth channel adds on a white surface at this radial distance."""
    return radial_mm * (SCALE - 1) + OFFSET_MM + WIGGLE_MM * np.sin(2 * np.pi * radial_mm / WIGGLE_PERIOD_MM + WIGGLE_PHASE)

def top8(amp16): return (amp16 >> 8).astype(np.uint8)
def minmax8(amp16):
    a, b = float(amp16.min()), float(amp16.max()); return np.clip((amp16.astype(np.float32) - a) * 255 / max(b - a, 1), 0, 255).astype(np.uint8)
def to8(amp16, lo=1, hi=99):
    """Map the lo..hi percentile range of a 16-bit amplitude frame to 0..255."""
    a, b = np.percentile(amp16, [lo, hi])
    return np.clip((amp16.astype(np.float32) - a) * 255 / max(b - a, 1), 0, 255).astype(np.uint8)

def detector(board, refine=True, relaxed=False):
    p = cv2.aruco.DetectorParameters()
    if refine: p.cornerRefinementMethod = cv2.aruco.CORNER_REFINE_SUBPIX
    if relaxed: p.adaptiveThreshWinSizeMax = 53; p.perspectiveRemovePixelPerCell = 8; p.minMarkerPerimeterRate = 0.01
    return cv2.aruco.CharucoDetector(board.cv, cv2.aruco.CharucoParameters(), p)

def detect(det, img8):
    """ChArUco corners (N, 2), their ids (N,) and the number of markers read."""
    c, ids, mc, mids = det.detectBoard(img8)
    n = 0 if mids is None else len(mids)
    if ids is None or len(ids) == 0: return np.zeros((0, 2)), np.zeros(0, int), n
    return c.reshape(-1, 2).astype(np.float64), ids.ravel(), n

def model_px(K2, d2, step=32):
    """Largest pixel difference between the true camera and a solved one, after the best rotation between them is removed."""
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    n = cv2.undistortPoints(px.reshape(-1, 1, 2), K, DIST).reshape(-1, 2); rays = np.hstack([n, np.ones((len(n), 1))])
    def resid(w): return (cv2.projectPoints(rays, w, np.zeros(3), K2, d2)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    return float(np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1).max())
