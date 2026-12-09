"""One fisheye lens with a known projection, one ChArUco board, rendered pixel by pixel. OpenCV + numpy + scipy only.

The lens is an equisolid-angle fisheye, r = 2 f sin(theta / 2), 167 degrees across the image. It is not an OpenCV
model, so no fit below is exact by construction. This file stands on its own; nothing is imported from other folders.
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
F_TRUE = 480.0
THETA_MAX = np.deg2rad(100)
Z_RANGE = (260, 480)
K_TRUE = np.array([[F_TRUE, 0, W / 2], [0, F_TRUE, H / 2], [0, 0, 1.]])

def g(theta):                                            # radial function in units of f
    return 2 * np.sin(theta / 2)
_TH = np.linspace(0, THETA_MAX, 20001); _R = g(_TH)

def project(pts_cam):
    """Camera-frame points (N, 3) to pixels (N, 2) through the true lens."""
    p = np.asarray(pts_cam, float)
    rho = np.hypot(p[:, 0], p[:, 1]); theta = np.arctan2(rho, p[:, 2])
    r = np.where(theta <= THETA_MAX, g(np.minimum(theta, THETA_MAX)), np.nan) * F_TRUE
    with np.errstate(invalid="ignore", divide="ignore"):
        s = np.where(rho > 0, r / rho, 0.0)
    return np.stack([W / 2 + p[:, 0] * s, H / 2 + p[:, 1] * s], 1)

def rays_of(px):
    """Pixels (N, 2) to unit rays (N, 3) through the true lens. Pixels outside the image circle come back as nan."""
    d = np.asarray(px, float) - [W / 2, H / 2]
    rr = np.hypot(d[:, 0], d[:, 1]) / F_TRUE
    theta = np.interp(rr, _R, _TH, right=np.nan)
    with np.errstate(invalid="ignore", divide="ignore"):
        u = np.where((rr > 0)[:, None], d / np.maximum(rr * F_TRUE, 1e-12)[:, None], 0.0)
    return np.stack([np.sin(theta) * u[:, 0], np.sin(theta) * u[:, 1], np.cos(theta)], 1)

def theta_of(px):
    """Angle off axis, degrees, of pixels (N, 2)."""
    return np.degrees(np.arccos(np.clip(rays_of(px)[:, 2], -1, 1)))

def fov_h():
    return float(np.degrees(2 * np.interp((W / 2) / F_TRUE, _R, _TH)))

_u, _v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
RAYS = rays_of(np.stack([_u.ravel(), _v.ravel()], 1))
VALID = np.isfinite(RAYS[:, 2]) & (RAYS[:, 2] > 0.02)
RAYS[~VALID] = [0, 0, -1]

_tex = None
def texture():
    global _tex
    if _tex is None:
        m = 40
        img = BOARD.generateImage((int(COLS * SQ * PX_PER_MM) + 2 * m, int(ROWS * SQ * PX_PER_MM) + 2 * m), marginSize=m)
        _tex = (cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5), m)
    return _tex

def render(rvec, tvec, rng, blur=0.8, noise=2.0, background=120):
    """Every pixel is traced through the true lens onto the board plane, then the texture is sampled there."""
    out = np.full(H * W, background, np.float32)
    tex, m = texture()
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (RAYS @ n)
    p = (RAYS * s[:, None] - t) @ R
    mx = (p[:, 0] * PX_PER_MM + m - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM + m - 0.5).astype(np.float32)
    inside = VALID & np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    out[~VALID] = 0                                        # outside the image circle
    img = cv2.GaussianBlur(out.reshape(H, W), (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def truth(rvec, tvec):
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    return project(OBJ @ R.T + np.asarray(tvec, float).reshape(1, 3))

def look_at(centre, tilt_deg, rng, spin_deg=0.0):
    """Pose of a board whose centre is at `centre` (camera frame, mm), facing the camera, tilted about a random axis."""
    c = np.asarray(centre, float)
    z_axis = c / np.linalg.norm(c)
    x_axis = np.cross([0, 1, 0], z_axis); x_axis /= np.linalg.norm(x_axis); y_axis = np.cross(z_axis, x_axis)
    R_face = np.stack([x_axis, y_axis, z_axis], 1)
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = R_face @ Rt @ Rs; c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0])
    return cv2.Rodrigues(R)[0].ravel(), c - R @ c_board

def in_frame(p):
    return bool(np.all(np.isfinite(p)) and np.all((p[:, 0] > 8) & (p[:, 0] < W - 8) & (p[:, 1] > 8) & (p[:, 1] < H - 8)))

def pose(rng, placement):
    """middle: whole board in the image, centre within the middle third of the frame.
    whole: whole board in the image, anywhere in the frame.
    partial: board centre anywhere out to the image edge and beyond; the board may leave the frame or the image circle.
    All tilted 10 to 40 degrees."""
    while True:
        z = rng.uniform(*Z_RANGE)
        if placement == "partial":
            px = np.array([[W / 2 + rng.uniform(-0.62, 0.62) * W, H / 2 + rng.uniform(-0.62, 0.62) * H]])
        else:
            e = 0.33 if placement == "middle" else 1.0
            px = np.array([[W / 2 + rng.uniform(-0.48, 0.48) * e * W, H / 2 + rng.uniform(-0.48, 0.48) * e * H]])
        ray = rays_of(px)[0]
        if not np.isfinite(ray[2]) or ray[2] < 0.1: continue
        centre = ray / ray[2] * z
        r, t = look_at(centre, rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        p = truth(r, t)
        if placement == "partial":
            vis = np.isfinite(p).all(1) & (p[:, 0] > 8) & (p[:, 0] < W - 8) & (p[:, 1] > 8) & (p[:, 1] < H - 8)
            if vis.sum() >= 12 and vis.sum() < len(p): return r, t
        elif in_frame(p): return r, t

def detect(img, min_corners=12):
    cc, ci, _, _ = ARUCO.CharucoDetector(BOARD).detectBoard(img)
    if ci is None or len(ci) < min_corners: return None, None
    return cc.reshape(-1, 2), ci.ravel()

# ---- calibration and the model comparison ------------------------------------------------------------------------
FE = cv2.fisheye
CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
FLAGS = FE.CALIB_RECOMPUTE_EXTRINSIC | FE.CALIB_FIX_SKEW | FE.CALIB_USE_INTRINSIC_GUESS

def default_guess():
    f0 = max(W, H) / np.pi
    return np.array([[f0, 0, W / 2 - 0.5], [0, f0, H / 2 - 0.5], [0, 0, 1]]), np.zeros((4, 1))

def calibrate(objs, imgs, flags=FLAGS):
    o3 = [o.reshape(-1, 1, 3).astype(np.float64) for o in objs]; i3 = [i.reshape(-1, 1, 2).astype(np.float64) for i in imgs]
    K0, D0 = default_guess()
    rms, K2, d2, _, _ = FE.calibrate(o3, i3, (W, H), K0, D0, flags=flags, criteria=CRIT)
    return float(rms), K2, d2.ravel()

def project_model(rays, K2, d2):
    return FE.projectPoints(np.asarray(rays, float).reshape(-1, 1, 3), np.zeros(3), np.zeros(3), K2, d2.reshape(4, 1))[0].reshape(-1, 2)

def eval_grid(theta_lo, theta_hi, step=20):
    """Pixels on a grid whose true ray is between theta_lo and theta_hi degrees off axis, and those rays."""
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    rays = rays_of(px); th = np.degrees(np.arccos(np.clip(rays[:, 2], -1, 1)))
    keep = np.isfinite(rays[:, 2]) & (th > theta_lo) & (th <= theta_hi)
    return px[keep], rays[keep]

BANDS = [(0, 30), (30, 60), (60, 75), (75, 84)]

def best_rotation(K2, d2, theta_cap=84):
    px, rays = eval_grid(0, theta_cap)
    def resid(w):
        Rw, _ = cv2.Rodrigues(w); d = project_model(rays @ Rw.T, K2, d2) - px
        d[~np.isfinite(d)] = 1e4; return d.ravel()
    return least_squares(resid, np.zeros(3), method="lm").x

def model_error(K2, d2):
    """Worst pixel difference between the true lens and a solved one, per band of angle off axis and overall,
    after the best rotation between the two cameras is removed."""
    w = best_rotation(K2, d2); Rw, _ = cv2.Rodrigues(w)
    out = {}
    for lo, hi in BANDS:
        px, rays = eval_grid(lo, hi)
        d = project_model(rays @ Rw.T, K2, d2) - px; d[~np.isfinite(d)] = 1e4
        out[f"{lo}-{hi}"] = float(np.linalg.norm(d, axis=1).max())
    out["all"] = max(out.values())
    return out

def held_out_rms(views, K2, d2):
    se, n = 0.0, 0
    for o, c in views:
        und = FE.undistortPoints(c.reshape(-1, 1, 2).astype(np.float64), K2, d2.reshape(4, 1)).reshape(-1, 2)
        _, r, t = cv2.solvePnP(o, und, np.eye(3), None)
        p = project_model(o @ cv2.Rodrigues(r)[0].T + t.reshape(1, 3), K2, d2)
        se += ((p - c) ** 2).sum(); n += len(c)
    return float(np.sqrt(se / n))
