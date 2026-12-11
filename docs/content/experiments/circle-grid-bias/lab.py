"""Two lenses with known projections, an asymmetric circle grid at four circle sizes and a checkerboard of the same
footprint, rendered pixel by pixel. OpenCV + numpy + scipy only. Stands on its own.

The question: the blob a circle makes in an image has a center that is not the image of the circle's center once the
board is tilted or the lens distorts. How big is that offset, does it survive calibration, and can it be taken out?
"""
import numpy as np, cv2
from scipy.optimize import least_squares

W, H = 1280, 960
PX_PER_MM = 8.0
S = 30.0                                   # mm, OpenCV's "square size" of the asymmetric grid: row pitch and half the column pitch
GRID = (4, 11)                             # OpenCV pattern size (columns, rows) of the asymmetric grid
DIAMS = (6.0, 12.0, 18.0, 24.0, 30.0)      # mm, circle diameters under test; nearest-neighbor distance is S * sqrt(2) = 42.4 mm
CB = (7, 10)                               # inner corners of the checkerboard (columns, rows); 8 x 11 squares of S mm
MARGIN = 45.0                              # mm of white around either pattern

# Object points in OpenCV's order: asymmetric grid as in cv2.findCirclesGrid's documentation, checkerboard as in findChessboardCorners.
OBJ_CIRC = np.array([[(2 * j + i % 2) * S, i * S, 0] for i in range(GRID[1]) for j in range(GRID[0])], np.float64)
OBJ_CB = np.array([[j * S, i * S, 0] for i in range(CB[1]) for j in range(CB[0])], np.float64)
BOARD_MM = (2 * (GRID[0] - 1) * S + S + 2 * MARGIN, (GRID[1] - 1) * S + 2 * MARGIN)      # 330 x 390 mm, both patterns
CB_ORIGIN = (MARGIN - S, MARGIN - S)       # the checkerboard's outer squares start one square before its first inner corner


class Lens:
    """f in px, principal point at the image center, radial function g(theta) with theta in radians."""
    def __init__(self, name, f, g, theta_max, z_range, label):
        self.name, self.f, self.g, self.theta_max, self.z_range, self.label = name, f, g, theta_max, z_range, label
        self.K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.]])
        th = np.linspace(0, theta_max, 20001)
        self._th, self._r = th, g(th)
        self.rays, self.valid = self._pixel_rays()

    def project(self, pts_cam):
        p = np.asarray(pts_cam, float)
        rho = np.hypot(p[:, 0], p[:, 1]); theta = np.arctan2(rho, p[:, 2])
        r = np.where(theta <= self.theta_max, self.g(np.minimum(theta, self.theta_max)), np.nan) * self.f
        with np.errstate(invalid="ignore", divide="ignore"):
            s = np.where(rho > 0, r / rho, 0.0)
        return np.stack([W / 2 + p[:, 0] * s, H / 2 + p[:, 1] * s], 1)

    def rays_of(self, px):
        d = np.asarray(px, float) - [W / 2, H / 2]
        rr = np.hypot(d[:, 0], d[:, 1]) / self.f
        theta = np.interp(rr, self._r, self._th, right=np.nan)
        with np.errstate(invalid="ignore", divide="ignore"):
            u = np.where((rr > 0)[:, None], d / np.maximum(rr * self.f, 1e-12)[:, None], 0.0)
        return np.stack([np.sin(theta) * u[:, 0], np.sin(theta) * u[:, 1], np.cos(theta)], 1)

    def _pixel_rays(self):
        u, v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
        rays = self.rays_of(np.stack([u.ravel(), v.ravel()], 1))
        valid = np.isfinite(rays[:, 2]) & (rays[:, 2] > 0.02)
        rays[~valid] = [0, 0, -1]
        return rays, valid

    def fov_h(self):
        th = np.interp((W / 2) / self.f, self._r, self._th, right=np.nan)
        return float(np.degrees(2 * th))


# Horizontal field of view about 46° for both. The pinhole lens has no distortion at all; the standard lens has one radial term
# that pulls the corners of the image in by about 12 px.
LENSES = {
    "pinhole": Lens("pinhole", 1500.0, lambda th: np.tan(th), np.deg2rad(55), (700, 1250), "pinhole, no distortion"),
    "standard": Lens("standard", 1500.0, lambda th: np.tan(th) * (1 - 0.12 * np.tan(th) ** 2), np.deg2rad(55), (700, 1250),
                     "standard lens, one radial term"),
}

PATTERNS = ["checkerboard"] + [f"circles{int(d)}" for d in DIAMS]

def pattern_diam(pattern):
    return float(pattern[len("circles"):]) if pattern.startswith("circles") else None

def pattern_obj(pattern):
    return OBJ_CB if pattern == "checkerboard" else OBJ_CIRC

_tex = {}
def texture(pattern):
    """White board with black circles or squares, drawn at PX_PER_MM with anti-aliasing and the same 1.5 px blur as the other labs."""
    if pattern not in _tex:
        w, h = int(round(BOARD_MM[0] * PX_PER_MM)), int(round(BOARD_MM[1] * PX_PER_MM))
        img = np.full((h, w), 255, np.uint8)
        if pattern == "checkerboard":
            for i in range(CB[1] + 1):
                for j in range(CB[0] + 1):
                    if (i + j) % 2 == 0:
                        x0 = int(round((CB_ORIGIN[0] + j * S) * PX_PER_MM)); y0 = int(round((CB_ORIGIN[1] + i * S) * PX_PER_MM))
                        img[y0:y0 + int(S * PX_PER_MM), x0:x0 + int(S * PX_PER_MM)] = 0
        else:
            r = pattern_diam(pattern) / 2 * PX_PER_MM
            for c in OBJ_CIRC:
                cx, cy = (c[0] + MARGIN) * PX_PER_MM, (c[1] + MARGIN) * PX_PER_MM
                cv2.circle(img, (int(round((cx - 0.5) * 16)), int(round((cy - 0.5) * 16))), int(round(r * 16)), 0, -1, cv2.LINE_AA, 4)   # cv2 puts pixel centers at integers; the texture puts them at k + 0.5
        _tex[pattern] = cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5)
    return _tex[pattern]

def board_to_cam(pattern):
    """Offset of the pattern's object-point origin inside the texture, in mm."""
    return np.array([MARGIN, MARGIN, 0.0])

def render(lens, pattern, rvec, tvec, rng, blur=0.8, noise=2.0, background=120):
    """Every pixel is traced through the true lens onto the board plane, then the texture is sampled there."""
    out = np.full(H * W, background, np.float32)
    tex = texture(pattern)
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    rays = lens.rays
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (rays @ n)
    p = (rays * s[:, None] - t) @ R + board_to_cam(pattern)
    mx = (p[:, 0] * PX_PER_MM - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM - 0.5).astype(np.float32)
    inside = lens.valid & np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    out[~lens.valid] = 0
    img = cv2.GaussianBlur(out.reshape(H, W), (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def truth(lens, pattern, rvec, tvec):
    """True image positions of the object points (circle centers or inner corners), in OpenCV's order."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    return lens.project(pattern_obj(pattern) @ R.T + np.asarray(tvec, float).reshape(1, 3))

RIM = np.stack([np.cos(np.linspace(0, 2 * np.pi, 256, endpoint=False)), np.sin(np.linspace(0, 2 * np.pi, 256, endpoint=False))], 1)

def polygon_centroid(poly):
    """Area centroid of closed polygons (N, M, 2) by the shoelace formula."""
    x, y = poly[..., 0], poly[..., 1]
    x1, y1 = np.roll(x, -1, axis=-1), np.roll(y, -1, axis=-1)
    cross = x * y1 - x1 * y
    a = cross.sum(-1) / 2
    cx = ((x + x1) * cross).sum(-1) / (6 * a); cy = ((y + y1) * cross).sum(-1) / (6 * a)
    return np.stack([cx, cy], -1)

def rim_points(diam_mm):
    """Rim of every circle in the board frame, (N, 256, 3)."""
    return OBJ_CIRC[:, None, :] + np.c_[RIM * diam_mm / 2, np.zeros(len(RIM))][None]

def expected_centers(lens, diam_mm, rvec, tvec):
    """Where the centroid of each circle's image should be: the rim traced through the true lens, then the area centroid.
    This is what a blob detector measures; it differs from truth() by the center offset the guide is about."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3)
    rim = rim_points(diam_mm)
    px = lens.project((rim.reshape(-1, 3) @ R.T) + t).reshape(rim.shape[0], rim.shape[1], 2)
    return polygon_centroid(px)

def model_expected_centers(diam_mm, rvec, tvec, K, dist):
    """The same offset predicted by a solved model: the rim projected with cv2.projectPoints, then the area centroid."""
    rim = rim_points(diam_mm)
    px = cv2.projectPoints(rim.reshape(-1, 3), np.asarray(rvec, float), np.asarray(tvec, float), K, dist)[0].reshape(rim.shape[0], rim.shape[1], 2)
    ctr = cv2.projectPoints(OBJ_CIRC, np.asarray(rvec, float), np.asarray(tvec, float), K, dist)[0].reshape(-1, 2)
    return polygon_centroid(px), ctr

def look_at(center, tilt_deg, rng, spin_deg=0.0):
    c = np.asarray(center, float)
    z_axis = c / np.linalg.norm(c)
    x_axis = np.cross([0, 1, 0], z_axis); x_axis /= np.linalg.norm(x_axis); y_axis = np.cross(z_axis, x_axis)
    R_face = np.stack([x_axis, y_axis, z_axis], 1)
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = R_face @ Rt @ Rs
    c_board = np.array([BOARD_MM[0] / 2, BOARD_MM[1] / 2, 0]) - board_to_cam("circles6")
    t = c - R @ c_board
    return cv2.Rodrigues(R)[0].ravel(), t

def in_frame(p, margin=12):
    return bool(np.all(np.isfinite(p)) and np.all((p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)))

def board_outline(lens, rvec, tvec):
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3)
    o = board_to_cam("circles6")
    corners = np.array([[0, 0, 0], [BOARD_MM[0], 0, 0], [BOARD_MM[0], BOARD_MM[1], 0], [0, BOARD_MM[1], 0]]) - o
    return lens.project(corners @ R.T + t)

def good_pose(lens, rng, tilt=(5, 40)):
    """Whole board (outer edge included) in the image, anywhere in the frame, tilted `tilt` degrees about a random axis."""
    while True:
        z = rng.uniform(*lens.z_range)
        px = np.array([[W / 2 + rng.uniform(-0.48, 0.48) * W, H / 2 + rng.uniform(-0.48, 0.48) * H]])
        ray = lens.rays_of(px)[0]
        if not np.isfinite(ray[2]) or ray[2] < 0.15: continue
        center = ray / ray[2] * z
        r, t = look_at(center, rng.uniform(*tilt), rng, rng.uniform(-15, 15))
        if in_frame(board_outline(lens, r, t), 4): return r, t

def tilt_of(rvec):
    """Angle between the board normal and the optical axis, degrees."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    return float(np.degrees(np.arccos(abs(R[2, 2]))))

def blob_detector():
    p = cv2.SimpleBlobDetector_Params()
    p.minArea, p.maxArea = 15, 40000
    p.filterByColor, p.blobColor = True, 0
    p.minDistBetweenBlobs = 5
    return cv2.SimpleBlobDetector_create(p)

_DET = None
def detect(img, pattern):
    """Image points in OpenCV's order, or None."""
    global _DET
    if pattern == "checkerboard":
        ok, c = cv2.findChessboardCorners(img, CB, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        if not ok: return None
        c = cv2.cornerSubPix(img, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-4))
        return c.reshape(-1, 2).astype(np.float64)
    if _DET is None: _DET = blob_detector()
    ok, c = cv2.findCirclesGrid(img, GRID, flags=cv2.CALIB_CB_ASYMMETRIC_GRID, blobDetector=_DET)
    return c.reshape(-1, 2).astype(np.float64) if ok else None

CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
FLAGS = 0                                  # OpenCV's default five-coefficient model

def calibrate(objs, imgs):
    rms, K2, d2, rv, tv = cv2.calibrateCamera([o.astype(np.float32) for o in objs], [i.astype(np.float32) for i in imgs], (W, H), None, None, flags=FLAGS, criteria=CRIT)
    return float(rms), K2, d2.ravel(), [r.ravel() for r in rv], [t.ravel() for t in tv]

def correct_centers(diam_mm, imgs, K2, d2, rvs, tvs):
    """Take the predicted circle-center offset out of the detected centers, view by view, using the current solution."""
    out = []
    for p, rv, tv in zip(imgs, rvs, tvs):
        cen, ctr = model_expected_centers(diam_mm, rv, tv, K2, d2)
        out.append(p - (cen - ctr))
    return out

def calibrate_corrected(diam_mm, objs, imgs, iterations=3):
    """Calibrate, predict the offsets from the result, subtract them from the raw detections, calibrate again. Returns the
    last result and the mean offset that was taken out, in px."""
    rms, K2, d2, rvs, tvs = calibrate(objs, imgs)
    taken = 0.0
    for _ in range(iterations):
        fixed = correct_centers(diam_mm, imgs, K2, d2, rvs, tvs)
        taken = float(np.mean([np.linalg.norm(a - b, axis=1).mean() for a, b in zip(imgs, fixed)]))
        rms, K2, d2, rvs, tvs = calibrate(objs, fixed)
    return rms, K2, d2, rvs, tvs, taken

def held_out_rms(objs, imgs, K2, d2):
    """Reproject held-out views with poses solved from the given model."""
    res = []
    for o, p in zip(objs, imgs):
        ok, rv, tv = cv2.solvePnP(o, p, K2, d2, flags=cv2.SOLVEPNP_ITERATIVE)
        q = cv2.projectPoints(o, rv, tv, K2, d2)[0].reshape(-1, 2)
        res.append(((q - p) ** 2).sum(1))
    return float(np.sqrt(np.concatenate(res).mean()))

def eval_grid(lens, step=40):
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    rays = lens.rays_of(px)
    keep = np.isfinite(rays[:, 2])
    return px[keep], rays[keep]

def model_error(lens, K2, d2):
    """Mean and worst pixel difference between the true lens and a solved one over the whole image, after the best rotation
    between them is removed."""
    px, rays = eval_grid(lens)
    def resid(w):
        Rw, _ = cv2.Rodrigues(w)
        p = cv2.projectPoints(rays @ Rw.T, np.zeros(3), np.zeros(3), K2, d2)[0].reshape(-1, 2)
        return (p - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())
