"""Two fisheye cameras with known projections looking at one ChArUco board, rendered pixel by pixel. OpenCV + numpy only.

Both lenses are equisolid-angle fisheyes, r = 2 f sin(theta / 2), about 167 degrees across the image. That is not an
OpenCV model, so no fit below is exact by construction. This file stands on its own; nothing is imported from the
other experiment folders.
"""
import numpy as np, cv2

W, H = 1280, 960
ARUCO = cv2.aruco
DICT = ARUCO.getPredefinedDictionary(ARUCO.DICT_6X6_250)
SQ, MK, COLS, ROWS = 30.0, 22.0, 10, 7          # mm, 300 x 210 mm board
PX_PER_MM = 8.0
BOARD = ARUCO.CharucoBoard((COLS, ROWS), SQ, MK, DICT)
OBJ = BOARD.getChessboardCorners().astype(np.float64)
THETA_MAX = np.deg2rad(100)
Z_RANGE = (300, 600)

def g(theta):                                            # radial function in units of f
    return 2 * np.sin(theta / 2)
_TH = np.linspace(0, THETA_MAX, 20001); _R = g(_TH)

class Cam:
    """One fisheye camera: true focal length and centre, and the ray through every pixel."""
    def __init__(self, f, cx, cy):
        self.f, self.c = float(f), np.array([cx, cy], float)
        self.K = np.array([[f, 0, cx], [0, f, cy], [0, 0, 1.]])
        u, v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
        self.rays = self.rays_of(np.stack([u.ravel(), v.ravel()], 1))
        self.valid = np.isfinite(self.rays[:, 2]) & (self.rays[:, 2] > 0.02)
        self.rays[~self.valid] = [0, 0, -1]

    def project(self, pts_cam):
        """Camera-frame points (N, 3) to pixels (N, 2) through the true lens. Behind the lens or past 100 degrees: nan."""
        p = np.asarray(pts_cam, float)
        rho = np.hypot(p[:, 0], p[:, 1]); theta = np.arctan2(rho, p[:, 2])
        r = np.where(theta <= THETA_MAX, g(np.minimum(theta, THETA_MAX)), np.nan) * self.f
        with np.errstate(invalid="ignore", divide="ignore"):
            s = np.where(rho > 0, r / rho, 0.0)
        return np.stack([self.c[0] + p[:, 0] * s, self.c[1] + p[:, 1] * s], 1)

    def rays_of(self, px):
        """Pixels (N, 2) to unit rays (N, 3) through the true lens. Pixels outside the image circle come back as nan."""
        d = np.asarray(px, float) - self.c
        rr = np.hypot(d[:, 0], d[:, 1]) / self.f
        theta = np.interp(rr, _R, _TH, right=np.nan)
        with np.errstate(invalid="ignore", divide="ignore"):
            u = np.where((rr > 0)[:, None], d / np.maximum(rr * self.f, 1e-12)[:, None], 0.0)
        return np.stack([np.sin(theta) * u[:, 0], np.sin(theta) * u[:, 1], np.cos(theta)], 1)

    def theta_of(self, px):
        return np.degrees(np.arccos(np.clip(self.rays_of(px)[:, 2], -1, 1)))

# Two similar but not identical cameras, as a real pair would be.
LEFT = Cam(480.0, 640.0, 480.0)
RIGHT = Cam(476.0, 646.0, 477.0)
# Right camera 120 mm to the right, toed in 1.5 degrees, with a small roll and a little height offset.
def _rot(axis, deg):
    return cv2.Rodrigues(np.asarray(axis, float) * np.deg2rad(deg))[0]
R_RIGHT_IN_LEFT = _rot([0, 1, 0], -1.5) @ _rot([0, 0, 1], 0.3)   # orientation of the right camera in the left frame
C_RIGHT_IN_LEFT = np.array([120.0, 1.0, 2.0])                       # centre of the right camera, mm, left frame
R_TRUE = R_RIGHT_IN_LEFT.T                                          # OpenCV: x_right = R x_left + T
T_TRUE = -R_TRUE @ C_RIGHT_IN_LEFT
BASELINE_TRUE = float(np.linalg.norm(T_TRUE))

def fov_h(cam=LEFT):
    return float(np.degrees(2 * np.interp((W / 2) / cam.f, _R, _TH)))

_tex = None
def texture():
    global _tex
    if _tex is None:
        m = 40
        img = BOARD.generateImage((int(COLS * SQ * PX_PER_MM) + 2 * m, int(ROWS * SQ * PX_PER_MM) + 2 * m), marginSize=m)
        _tex = (cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5), m)
    return _tex

def render(cam, rvec, tvec, rng, blur=0.8, noise=2.0, background=120):
    """Every pixel is traced through the true lens onto the board plane, then the texture is sampled there."""
    out = np.full(H * W, background, np.float32)
    tex, m = texture()
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (cam.rays @ n)
    p = (cam.rays * s[:, None] - t) @ R
    mx = (p[:, 0] * PX_PER_MM + m - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM + m - 0.5).astype(np.float32)
    inside = cam.valid & np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    out[~cam.valid] = 0                                    # outside the image circle
    img = cv2.GaussianBlur(out.reshape(H, W), (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def to_right(rvec, tvec):
    """The same board pose seen from the right camera."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    R2 = R_TRUE @ R; t2 = R_TRUE @ np.asarray(tvec, float).reshape(3) + T_TRUE
    return cv2.Rodrigues(R2)[0].ravel(), t2

def truth(cam, rvec, tvec):
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    return cam.project(OBJ @ R.T + np.asarray(tvec, float).reshape(1, 3))

def look_at(centre, tilt_deg, rng, spin_deg=0.0):
    """Pose of a board whose centre is at `centre` (left-camera frame, mm), facing the left camera, tilted about a random axis."""
    c = np.asarray(centre, float)
    z_axis = c / np.linalg.norm(c)
    x_axis = np.cross([0, 1, 0], z_axis); x_axis /= np.linalg.norm(x_axis); y_axis = np.cross(z_axis, x_axis)
    R_face = np.stack([x_axis, y_axis, z_axis], 1)
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = R_face @ Rt @ Rs; c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0])
    return cv2.Rodrigues(R)[0].ravel(), c - R @ c_board

def visible(p, margin=8):
    return np.isfinite(p).all(1) & (p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)

def in_frame(p):
    return bool(visible(p).all())

def _candidate(rng, z_range, spread, tilt_range, spin_range=(-15, 15)):
    """A board centre picked by where it lands in the left image, `spread` of the half frame either way from the middle,
    shifted a little towards the right camera so that the overlap is used."""
    while True:
        z = rng.uniform(*z_range)
        px = np.array([[W / 2 + rng.uniform(-spread, spread) * W / 2, H / 2 + rng.uniform(-spread, spread) * H / 2]])
        ray = LEFT.rays_of(px)[0]
        if not np.isfinite(ray[2]) or ray[2] < 0.1: continue
        centre = ray / ray[2] * z + [40.0, 0, 0]
        return look_at(centre, rng.uniform(*tilt_range), rng, rng.uniform(*spin_range))

def both_pose(rng, z_range=Z_RANGE):
    """Whole board inside both images, tilted 10 to 40 degrees, anywhere in the overlap."""
    while True:
        r, t = _candidate(rng, z_range, 0.96, (10, 40))
        r2, t2 = to_right(r, t)
        if in_frame(truth(LEFT, r, t)) and in_frame(truth(RIGHT, r2, t2)): return r, t

def middle_pose(rng):
    """Whole board in both images, its centre within the middle third of the left frame."""
    while True:
        r, t = _candidate(rng, Z_RANGE, 0.33, (10, 40))
        r2, t2 = to_right(r, t)
        if in_frame(truth(LEFT, r, t)) and in_frame(truth(RIGHT, r2, t2)): return r, t

def partial_pose(rng):
    """The board runs out of at least one image; 12 or more corners are still inside each."""
    while True:
        r, t = _candidate(rng, Z_RANGE, 1.24, (10, 40))
        r2, t2 = to_right(r, t)
        a, b = visible(truth(LEFT, r, t)).sum(), visible(truth(RIGHT, r2, t2)).sum()
        if min(a, b) >= 12 and min(a, b) < len(OBJ): return r, t

def shifted(rvec, tvec, rng, mm):
    """The board moved by `mm` millimetres in a random direction: what the second camera sees when the shutters are not synchronised."""
    d = rng.normal(size=3); d = d / np.linalg.norm(d) * mm
    return rvec, np.asarray(tvec, float) + d

def detect(img, min_corners=12):
    cc, ci, _, _ = ARUCO.CharucoDetector(BOARD).detectBoard(img)
    if ci is None or len(ci) < min_corners: return None, None
    return cc.reshape(-1, 2), ci.ravel()

# ---- calibration -------------------------------------------------------------------------------------------------
FE = cv2.fisheye
CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
MONO_FLAGS = FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS

def default_guess():
    f0 = max(W, H) / np.pi
    return np.array([[f0, 0, W / 2 - 0.5], [0, f0, H / 2 - 0.5], [0, 0, 1]]), np.zeros((4, 1))

def as_obj(o): return [np.asarray(x, np.float64).reshape(-1, 1, 3) for x in o]
def as_img(i): return [np.asarray(x, np.float64).reshape(-1, 1, 2) for x in i]

def mono_calibrate(objs, imgs, flags=MONO_FLAGS):
    K0, D0 = default_guess()
    rms, K, D, _, _ = FE.calibrate(as_obj(objs), as_img(imgs), (W, H), K0, D0, flags=flags, criteria=CRIT)
    return float(rms), K, D

def stereo_calibrate(objs, imgs1, imgs2, K1, D1, K2, D2, flags):
    rms, K1, D1, K2, D2, R, T, _, _ = FE.stereoCalibrate(as_obj(objs), as_img(imgs1), as_img(imgs2), K1, D1, K2, D2, (W, H),
                                                          flags=flags, criteria=CRIT)
    return float(rms), dict(K1=K1, D1=D1.reshape(4, 1), K2=K2, D2=D2.reshape(4, 1), R=R, T=T.reshape(3))

# ---- how wrong is a solved pair ----------------------------------------------------------------------------------
def grid_points(z, theta_cap, step=40):
    """3D points z mm from the left camera (by distance, not depth), on the rays of a grid of left-image pixels within
    theta_cap degrees of the axis, kept where the right camera also sees them inside its image."""
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    rays = LEFT.rays_of(px); th = np.degrees(np.arccos(np.clip(rays[:, 2], -1, 1)))
    keep = np.isfinite(rays[:, 2]) & (th <= theta_cap)
    X = rays[keep] * z; px = px[keep]; th = th[keep]
    pr = RIGHT.project(X @ R_TRUE.T + T_TRUE)
    ok = visible(pr, 0)
    return X[ok], px[ok], pr[ok], th[ok]

def triangulate(sol, pl, pr):
    """Points in the left camera frame from a pair of pixel sets, through a solved fisheye stereo model."""
    nl = FE.undistortPoints(pl.reshape(-1, 1, 2), sol["K1"], sol["D1"]).reshape(-1, 2).T
    nr = FE.undistortPoints(pr.reshape(-1, 1, 2), sol["K2"], sol["D2"]).reshape(-1, 2).T
    P1 = np.hstack([np.eye(3), np.zeros((3, 1))]); P2 = np.hstack([sol["R"], sol["T"].reshape(3, 1)])
    Xh = cv2.triangulatePoints(P1, P2, nl, nr)
    return (Xh[:3] / Xh[3]).T

BANDS = [(0, 45), (45, 65)]

def stereo_error(sol, z=1000.0, theta_cap=65):
    """Range error (distance from the left camera, which no hidden rotation can change) over a grid of points z mm
    away, out to theta_cap degrees off the left axis: median and worst in each band and overall, mm."""
    X, pl, pr, th = grid_points(z, theta_cap)
    Y = triangulate(sol, pl, pr)
    err = np.abs(np.linalg.norm(Y, axis=1) - np.linalg.norm(X, axis=1))
    err = np.nan_to_num(err, nan=1e6, posinf=1e6)            # a point the model cannot undistort counts as 1e6 mm wrong
    out = {}
    for lo, hi in BANDS:
        k = (th > lo) & (th <= hi)
        out[f"worst_{lo}_{hi}"] = float(err[k].max()); out[f"med_{lo}_{hi}"] = float(np.median(err[k]))
    out["worst"] = float(err.max()); out["med"] = float(np.median(err))
    return out

def pair_error(sol):
    """Baseline length error (mm) and relative-rotation error (degrees) of a solved pair."""
    base = float(np.linalg.norm(sol["T"]))
    dR = sol["R"] @ R_TRUE.T
    ang = float(np.degrees(np.linalg.norm(cv2.Rodrigues(dR)[0])))
    return dict(baseline=base, baseline_err=base - BASELINE_TRUE, rot_err_deg=ang)

def rectify(sol, balance=0.0, fov_scale=1.0, size=(W, H)):
    """OpenCV's own rectification: R1, R2, P1, P2, Q. P1 and P2 come back with a focal length of about 0 when the solved
    polynomial cannot be inverted at the image border, which is what estimateNewCameraMatrixForUndistortRectify needs."""
    return FE.stereoRectify(sol["K1"], sol["D1"], sol["K2"], sol["D2"], (W, H), sol["R"], sol["T"].reshape(3, 1),
                            flags=cv2.CALIB_ZERO_DISPARITY, newImageSize=size, balance=balance, fov_scale=fov_scale)

KEEP_DEG = 60.0
def manual_P(sol, R1, R2, keep_deg=KEEP_DEG, size=(W, H)):
    """Rectified projection matrices chosen by hand: a pinhole that keeps keep_deg either side of the axis across the
    width of the output, centred, with the right camera's baseline along the rectified x axis."""
    f = (size[0] / 2) / np.tan(np.deg2rad(keep_deg))
    cx, cy = size[0] / 2 - 0.5, size[1] / 2 - 0.5
    P1 = np.array([[f, 0, cx, 0], [0, f, cy, 0], [0, 0, 1, 0]])
    t_rect = R2 @ sol["T"].reshape(3)
    P2 = np.array([[f, 0, cx, f * t_rect[0]], [0, f, cy, 0], [0, 0, 1, 0]])
    Q = np.array([[1, 0, 0, -cx], [0, 1, 0, -cy], [0, 0, 0, f], [0, 0, -1 / t_rect[0], 0]])
    return P1, P2, Q

def epipolar(sol, held):
    """RMS row difference of matching corners after rectification with the solved model, on held-out pairs
    [(corners_left, corners_right), ...] of matched corners, and the share of held-out corners the model could not
    undistort. R1 and R2 are OpenCV's; the projection is the fixed hand-made one, so that every session is judged at
    the same output focal length."""
    R1, R2, _, _, _ = rectify(sol)
    P1, P2, _ = manual_P(sol, R1, R2)
    e, bad, n = [], 0, 0
    for cl, cr in held:
        yl = FE.undistortPoints(cl.reshape(-1, 1, 2).astype(np.float64), sol["K1"], sol["D1"], R=R1, P=P1).reshape(-1, 2)[:, 1]
        yr = FE.undistortPoints(cr.reshape(-1, 1, 2).astype(np.float64), sol["K2"], sol["D2"], R=R2, P=P2).reshape(-1, 2)[:, 1]
        good = (np.abs(yl) < 1e4) & (np.abs(yr) < 1e4)      # undistortPoints returns about -1e6 where it does not converge
        e.append((yl - yr)[good]); bad += int((~good).sum()); n += len(good)
    e = np.concatenate(e)
    return float(np.sqrt(np.mean(e ** 2))), bad / n

BORDER = np.array([[W / 2, 0], [W, H / 2], [W / 2, H], [0, H / 2]], np.float64)
def border_failures(K, D):
    """How many of the four border midpoints that estimateNewCameraMatrixForUndistortRectify samples come back from
    cv2.fisheye.undistortPoints as its non-convergence value (about -1e6) instead of a point."""
    u = FE.undistortPoints(BORDER.reshape(-1, 1, 2), K, D).reshape(-1, 2)
    return int((np.abs(u) > 1e3).any(axis=1).sum())

def invertible_to_deg(K, D, cam):
    """How far off axis, in degrees, the solved polynomial theta_d(theta) still rises; beyond that undistortPoints has no answer."""
    th = np.linspace(0, np.pi / 2, 9001); k = np.asarray(D).ravel()
    td = th * (1 + k[0] * th ** 2 + k[1] * th ** 4 + k[2] * th ** 6 + k[3] * th ** 8)
    i = int(np.argmax(td)); return float(np.degrees(th[i])) if i < len(th) - 1 else 90.0

TRUE_SOL = None
def true_sol():
    """The true pair fitted to OpenCV's fisheye form (best fit of the true lens, so that the rectification and
    epipolar numbers have a floor to compare with): a 4-term fit of each true lens to dense rays, then R, T exact."""
    global TRUE_SOL
    if TRUE_SOL is None:
        out = {}
        for name, cam in (("1", LEFT), ("2", RIGHT)):
            th = np.deg2rad(np.linspace(1, 82, 400))
            rays = np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], 1)
            px = cam.project(rays)
            # theta_d = r / f for the true lens, fit theta_d = theta (1 + k1 th^2 + ...)
            td = np.hypot(px[:, 0] - cam.c[0], px[:, 1] - cam.c[1]) / cam.f
            A = np.stack([th ** 3, th ** 5, th ** 7, th ** 9], 1)
            k = np.linalg.lstsq(A, td - th, rcond=None)[0]
            out["K" + name] = cam.K.copy(); out["D" + name] = k.reshape(4, 1)
        out["R"] = R_TRUE.copy(); out["T"] = T_TRUE.copy()
        TRUE_SOL = out
    return TRUE_SOL
