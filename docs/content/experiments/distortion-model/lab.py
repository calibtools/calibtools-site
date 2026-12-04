"""Three lenses with known projections, one ChArUco board, rendered pixel by pixel. OpenCV + numpy + scipy only.

A lens is a radial function r = g(theta) in units of the focal length, where theta is the angle between a ray and
the optical axis. None of the three lenses is defined through an OpenCV model, so no fit below is exact by construction
except where the text says so.
"""
import numpy as np, cv2
from scipy.optimize import least_squares

W, H = 1280, 960
ARUCO = cv2.aruco
DICT = ARUCO.getPredefinedDictionary(ARUCO.DICT_6X6_250)
SQ, MK, COLS, ROWS = 30.0, 22.0, 10, 7          # mm, 300 x 210 mm board
PX_PER_MM = 8.0
BOARD = ARUCO.CharucoBoard((COLS, ROWS), SQ, MK, DICT)
OBJ = BOARD.getChessboardCorners().astype(np.float64)


class Lens:
    """f in px, principal point at the image centre, radial function g(theta) with theta in radians."""
    def __init__(self, name, f, g, theta_max, z_range, label):
        self.name, self.f, self.g, self.theta_max, self.z_range, self.label = name, f, g, theta_max, z_range, label
        self.K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.]])
        th = np.linspace(0, theta_max, 20001)
        self._th, self._r = th, g(th)                      # monotone table for the inverse
        self.rays, self.valid = self._pixel_rays()

    def project(self, pts_cam):
        """Camera-frame points (N, 3) to pixels (N, 2). Points behind the valid cone come back as nan."""
        p = np.asarray(pts_cam, float)
        rho = np.hypot(p[:, 0], p[:, 1]); theta = np.arctan2(rho, p[:, 2])
        r = np.where(theta <= self.theta_max, self.g(np.minimum(theta, self.theta_max)), np.nan) * self.f
        with np.errstate(invalid="ignore", divide="ignore"):
            s = np.where(rho > 0, r / rho, 0.0)
        return np.stack([W / 2 + p[:, 0] * s, H / 2 + p[:, 1] * s], 1)

    def rays_of(self, px):
        """Pixels (N, 2) to unit rays (N, 3). Pixels outside the lens's cone come back as nan."""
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
        """Horizontal field of view in degrees, from the left edge of the image to the right."""
        th = np.interp((W / 2) / self.f, self._r, self._th, right=np.nan)
        return float(np.degrees(2 * th))


def _division(lam):
    def g(theta):
        ru = np.tan(theta)
        with np.errstate(invalid="ignore", divide="ignore"):
            rd = (-1 + np.sqrt(1 + 4 * abs(lam) * ru ** 2)) / (2 * abs(lam) * ru)
        return np.where(ru > 1e-9, rd, ru)
    return g

# The three lenses. Horizontal fields of view: about 46, 108 and 167 degrees.
LENSES = {
    "standard": Lens("standard", 1500.0, lambda th: np.tan(th) * (1 - 0.12 * np.tan(th) ** 2), np.deg2rad(55), (700, 1250),
                     "standard lens, one radial term, 47° across"),
    "wide": Lens("wide", 600.0, _division(-0.2), np.deg2rad(85), (330, 600),
                 "wide-angle lens, division model, 108° across"),
    "fisheye": Lens("fisheye", 480.0, lambda th: 2 * np.sin(th / 2), np.deg2rad(100), (260, 480),
                    "fisheye lens, equisolid-angle, 167° across"),
}

_tex = None
def texture():
    global _tex
    if _tex is None:
        m = 40
        img = BOARD.generateImage((int(COLS * SQ * PX_PER_MM) + 2 * m, int(ROWS * SQ * PX_PER_MM) + 2 * m), marginSize=m)
        _tex = (cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5), m)
    return _tex

def render(lens, rvec, tvec, rng, blur=0.8, noise=2.0, background=120):
    """Every pixel is traced through the true lens onto the board plane, then the texture is sampled there."""
    out = np.full(H * W, background, np.float32)
    tex, m = texture()
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    rays = lens.rays
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (rays @ n)
    p = (rays * s[:, None] - t) @ R
    mx = (p[:, 0] * PX_PER_MM + m - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM + m - 0.5).astype(np.float32)
    inside = lens.valid & np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    out[~lens.valid] = 0                                   # outside the image circle of the fisheye
    img = cv2.GaussianBlur(out.reshape(H, W), (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def truth(lens, rvec, tvec):
    """True image positions of the inner corners, in OpenCV's corner order."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    return lens.project(OBJ @ R.T + np.asarray(tvec, float).reshape(1, 3))

def look_at(centre, tilt_deg, rng, spin_deg=0.0):
    """Pose of a board whose centre is at `centre` (camera frame, mm), facing the camera, tilted about a random axis."""
    c = np.asarray(centre, float)
    z_axis = c / np.linalg.norm(c)                          # board normal points back along the ray to the camera
    x_axis = np.cross([0, 1, 0], z_axis); x_axis /= np.linalg.norm(x_axis); y_axis = np.cross(z_axis, x_axis)
    R_face = np.stack([x_axis, y_axis, z_axis], 1)
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = R_face @ Rt @ Rs; c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0])
    t = c - R @ c_board
    return cv2.Rodrigues(R)[0].ravel(), t

def in_frame(p):
    return bool(np.all(np.isfinite(p)) and np.all((p[:, 0] > 8) & (p[:, 0] < W - 8) & (p[:, 1] > 8) & (p[:, 1] < H - 8)))

def good_pose(lens, rng, edge=1.0):
    """Whole board in the image, anywhere in the frame (edge 1.0) or near the middle only (edge 0.25), tilted 10 to 40 degrees."""
    while True:
        z = rng.uniform(*lens.z_range)
        px = np.array([[W / 2 + rng.uniform(-0.48, 0.48) * edge * W, H / 2 + rng.uniform(-0.48, 0.48) * edge * H]])
        ray = lens.rays_of(px)[0]
        if not np.isfinite(ray[2]) or ray[2] < 0.15: continue
        centre = ray / ray[2] * z
        r, t = look_at(centre, rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        if in_frame(truth(lens, r, t)): return r, t

def detect(img):
    cc, ci, _, _ = ARUCO.CharucoDetector(BOARD).detectBoard(img)
    if ci is None or len(ci) < 6: return None, None
    return cc.reshape(-1, 2), ci.ravel()

# ---- the models under test -------------------------------------------------------------------------------------
C = cv2
MODELS = {
    "k1": dict(kind="pinhole", terms=1, flags=C.CALIB_FIX_K2 | C.CALIB_FIX_K3 | C.CALIB_ZERO_TANGENT_DIST),
    "k1k2": dict(kind="pinhole", terms=2, flags=C.CALIB_FIX_K3 | C.CALIB_ZERO_TANGENT_DIST),
    "default5": dict(kind="pinhole", terms=5, flags=0),
    "rational8": dict(kind="pinhole", terms=8, flags=C.CALIB_RATIONAL_MODEL),
    "prism12": dict(kind="pinhole", terms=12, flags=C.CALIB_RATIONAL_MODEL | C.CALIB_THIN_PRISM_MODEL),
    "tilted14": dict(kind="pinhole", terms=14, flags=C.CALIB_RATIONAL_MODEL | C.CALIB_THIN_PRISM_MODEL | C.CALIB_TILTED_MODEL),
    "fisheye4": dict(kind="fisheye", terms=4, flags=C.fisheye.CALIB_RECOMPUTE_EXTRINSIC | C.fisheye.CALIB_FIX_SKEW),
}
CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)

def calibrate(model, objs, imgs):
    """Returns (rms, K, dist, needed_guess) or raises. objs: list of (n, 3), imgs: list of (n, 2).
    The fisheye model is tried without an intrinsic guess first. In OpenCV 4.14 that call asserts on some sets of views
    (fisheye.cpp, 'fabs(norm_u1) > 0'); it is then retried with CALIB_USE_INTRINSIC_GUESS and OpenCV's own default values."""
    m = MODELS[model]
    if m["kind"] == "pinhole":
        rms, K2, d2, _, _ = cv2.calibrateCamera([o.astype(np.float32) for o in objs], [i.astype(np.float32) for i in imgs], (W, H), None, None, flags=m["flags"], criteria=CRIT)
        return float(rms), K2, d2.ravel(), False
    o3 = [o.reshape(-1, 1, 3).astype(np.float64) for o in objs]; i3 = [i.reshape(-1, 1, 2).astype(np.float64) for i in imgs]
    f0 = max(W, H) / np.pi
    K0 = np.array([[f0, 0, W / 2 - 0.5], [0, f0, H / 2 - 0.5], [0, 0, 1]]); D0 = np.zeros((4, 1))
    try:
        rms, K2, d2, _, _ = cv2.fisheye.calibrate(o3, i3, (W, H), K0.copy(), D0.copy(), flags=m["flags"], criteria=CRIT)
        return float(rms), K2, d2.ravel(), False
    except cv2.error:
        rms, K2, d2, _, _ = cv2.fisheye.calibrate(o3, i3, (W, H), K0.copy(), D0.copy(), flags=m["flags"] | cv2.fisheye.CALIB_USE_INTRINSIC_GUESS, criteria=CRIT)
        return float(rms), K2, d2.ravel(), True

def project_model(model, rays, K2, d2):
    """Unit rays (N, 3) through a solved model. Rays the model cannot represent come back as nan."""
    r = np.asarray(rays, float)
    if MODELS[model]["kind"] == "pinhole":
        ok = r[:, 2] > 1e-6
        out = np.full((len(r), 2), np.nan)
        if ok.any():
            out[ok] = cv2.projectPoints(r[ok], np.zeros(3), np.zeros(3), K2, d2)[0].reshape(-1, 2)
        return out
    return cv2.fisheye.projectPoints(r.reshape(-1, 1, 3), np.zeros(3), np.zeros(3), K2, d2.reshape(4, 1))[0].reshape(-1, 2)

def eval_grid(lens, theta_cap_deg, step=40):
    """Pixels on a grid inside the image whose true ray is within theta_cap of the axis, and those rays."""
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    rays = lens.rays_of(px)
    keep = np.isfinite(rays[:, 2]) & (np.degrees(np.arccos(np.clip(rays[:, 2], -1, 1))) <= theta_cap_deg)
    return px[keep], rays[keep]

def model_error(lens, model, K2, d2, theta_cap_deg):
    """Mean and worst pixel difference between the true lens and a solved one over the grid, after the best rotation
    between them is removed. Returns (mean, worst, per-pixel errors, pixels)."""
    px, rays = eval_grid(lens, theta_cap_deg)
    def resid(w):
        Rw, _ = cv2.Rodrigues(w)
        p = project_model(model, rays @ Rw.T, K2, d2)
        d = p - px
        d[~np.isfinite(d)] = 1e4
        return d.ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max()), e, px
