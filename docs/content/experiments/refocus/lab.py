"""One lens, focused at two distances. A checkerboard rendered pixel by pixel through it. OpenCV + numpy + scipy only.

The question: a camera was calibrated with the lens focused at one distance. The lens is then refocused for a
nearer working distance. What changed in the calibration, how much, does the old calibration give it away,
and what is the least that fixes it? Also: if the lens is left where it was and the board is out of focus,
how much blur does the calibration take?

Focusing is modeled as a thin lens of focal length F moved along its axis (unit focusing). Focused at object
distance s, the image distance is v = F s / (s - F), so the focal length in pixels is v / pitch. The radial
distortion is a function of the ray angle and does not move with the lens; the principal point stays put.
Real internal-focus lenses add effects this model does not have; the guide says so.
"""
import numpy as np, cv2
from scipy.optimize import least_squares

W, H = 1280, 960
PITCH_MM = 0.00345                         # 3.45 um pixels
F_MM = 8.0                                 # nominal focal length of the lens
PX_PER_MM = 8.0                            # texture resolution
S = 15.0                                   # mm, checkerboard square
CB = (10, 7)                               # inner corners (columns, rows); 11 x 8 squares
MARGIN = 25.0                              # mm of white around the pattern
OBJ = np.array([[j * S, i * S, 0] for i in range(CB[1]) for j in range(CB[0])], np.float64)
BOARD_MM = ((CB[0] + 1) * S + 2 * MARGIN, (CB[1] + 1) * S + 2 * MARGIN)       # 215 x 170 mm
CB_ORIGIN = (MARGIN, MARGIN)               # the pattern's first outer square starts at the margin
OBJ_OFFSET = np.array([MARGIN + S, MARGIN + S, 0.0])                            # first inner corner inside the texture
K1 = -0.10                                 # one radial term in normalized coordinates, same at every focus


def image_distance_mm(focus_mm):
    """Thin lens: where the sensor must sit for an object at focus_mm to be sharp."""
    return F_MM * focus_mm / (focus_mm - F_MM) if np.isfinite(focus_mm) else F_MM

def f_px(focus_mm):
    return image_distance_mm(focus_mm) / PITCH_MM

def focal_change_pct(focus_from_mm, focus_to_mm):
    return (image_distance_mm(focus_to_mm) / image_distance_mm(focus_from_mm) - 1) * 100

def blur_disc_px(focus_mm, object_mm, f_number):
    """Diameter of the circle of confusion for an object at object_mm when the lens is focused at focus_mm, in pixels."""
    c = (F_MM ** 2 / f_number) * abs(object_mm - focus_mm) / (object_mm * (focus_mm - F_MM))
    return c / PITCH_MM


class Lens:
    """Focal length f in px, principal point at the image center, radial function in normalized coordinates r(1 + K1 r^2)."""
    def __init__(self, focus_mm, z_range, pp_shift=(0.0, 0.0)):
        """pp_shift moves the principal point off the image center, in px, for the case where refocusing decenters the lens."""
        self.focus_mm, self.z_range = focus_mm, z_range
        self.f = f_px(focus_mm)
        self.cx, self.cy = W / 2 + pp_shift[0], H / 2 + pp_shift[1]
        self.K = np.array([[self.f, 0, self.cx], [0, self.f, self.cy], [0, 0, 1.]])
        self.dist = np.array([K1, 0, 0, 0, 0.])
        r = np.linspace(0, 0.8, 20001)
        self._r, self._rd = r, r * (1 + K1 * r ** 2)
        self.rays, self.valid = self._pixel_rays()

    def project(self, pts_cam):
        return cv2.projectPoints(np.asarray(pts_cam, float), np.zeros(3), np.zeros(3), self.K, self.dist)[0].reshape(-1, 2)

    def rays_of(self, px):
        d = (np.asarray(px, float) - [self.cx, self.cy]) / self.f
        rd = np.hypot(d[:, 0], d[:, 1])
        r = np.interp(rd, self._rd, self._r, right=np.nan)
        with np.errstate(invalid="ignore", divide="ignore"):
            u = np.where((rd > 0)[:, None], d / np.maximum(rd, 1e-12)[:, None], 0.0)
        rays = np.stack([r * u[:, 0], r * u[:, 1], np.ones(len(r))], 1)
        return rays / np.linalg.norm(rays, axis=1, keepdims=True)

    def _pixel_rays(self):
        u, v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
        rays = self.rays_of(np.stack([u.ravel(), v.ravel()], 1))
        valid = np.isfinite(rays[:, 2])
        rays[~valid] = [0, 0, -1]
        return rays, valid


_tex = None
def texture():
    global _tex
    if _tex is None:
        w, h = int(round(BOARD_MM[0] * PX_PER_MM)), int(round(BOARD_MM[1] * PX_PER_MM))
        img = np.full((h, w), 255, np.uint8)
        for i in range(CB[1] + 1):
            for j in range(CB[0] + 1):
                if (i + j) % 2 == 0:
                    x0 = int(round((CB_ORIGIN[0] + j * S) * PX_PER_MM)); y0 = int(round((CB_ORIGIN[1] + i * S) * PX_PER_MM))
                    img[y0:y0 + int(S * PX_PER_MM), x0:x0 + int(S * PX_PER_MM)] = 0
        _tex = cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5)
    return _tex

def disc_kernel(diam_px):
    """Uniform disc of the given diameter, area-sampled at 8x, for defocus blur."""
    if diam_px < 1.0: return None
    n = int(np.ceil(diam_px)) | 1
    up = 8; big = np.zeros((n * up, n * up), np.float32)
    c = int(round((n * up - 1) / 2 * 16))                      # the kernel's center sits between samples; shift=4 places it there
    cv2.circle(big, (c, c), int(round(diam_px / 2 * up * 16)), 1.0, -1, cv2.LINE_AA, 4)
    k = cv2.resize(big, (n, n), interpolation=cv2.INTER_AREA)
    return k / k.sum()

def render(lens, rvec, tvec, rng, blur=0.8, noise=2.0, background=120, disc=0.0):
    """Every pixel is traced through the lens onto the board plane, then the texture is sampled there.
    `disc` is the diameter in px of a defocus disc applied after the optics, before sensor blur and noise."""
    out = np.full(H * W, background, np.float32)
    tex = texture()
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3); n = R[:, 2]
    rays = lens.rays
    with np.errstate(divide="ignore", invalid="ignore"):
        s = (t @ n) / (rays @ n)
    p = (rays * s[:, None] - t) @ R + OBJ_OFFSET
    mx = (p[:, 0] * PX_PER_MM - 0.5).astype(np.float32); my = (p[:, 1] * PX_PER_MM - 0.5).astype(np.float32)
    inside = lens.valid & np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    out[~lens.valid] = 0
    img = out.reshape(H, W)
    k = disc_kernel(disc)
    if k is not None: img = cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REPLICATE)
    img = cv2.GaussianBlur(img, (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def truth(lens, rvec, tvec):
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    return lens.project(OBJ @ R.T + np.asarray(tvec, float).reshape(1, 3))

def look_at(center, tilt_deg, rng, spin_deg=0.0):
    c = np.asarray(center, float)
    z_axis = c / np.linalg.norm(c)
    x_axis = np.cross([0, 1, 0], z_axis); x_axis /= np.linalg.norm(x_axis); y_axis = np.cross(z_axis, x_axis)
    R_face = np.stack([x_axis, y_axis, z_axis], 1)
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = R_face @ Rt @ Rs
    c_board = np.array([BOARD_MM[0] / 2, BOARD_MM[1] / 2, 0]) - OBJ_OFFSET
    t = c - R @ c_board
    return cv2.Rodrigues(R)[0].ravel(), t

def in_frame(p, margin=12):
    return bool(np.all(np.isfinite(p)) and np.all((p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)))

def board_outline(lens, rvec, tvec):
    R, _ = cv2.Rodrigues(np.asarray(rvec, float)); t = np.asarray(tvec, float).reshape(3)
    corners = np.array([[0, 0, 0], [BOARD_MM[0], 0, 0], [BOARD_MM[0], BOARD_MM[1], 0], [0, BOARD_MM[1], 0]]) - OBJ_OFFSET
    return lens.project(corners @ R.T + t)

def good_pose(lens, rng, tilt=(5, 40)):
    """Whole board in the image, anywhere in the frame, tilted `tilt` degrees about a random axis."""
    while True:
        z = rng.uniform(*lens.z_range)
        px = np.array([[W / 2 + rng.uniform(-0.48, 0.48) * W, H / 2 + rng.uniform(-0.48, 0.48) * H]])
        ray = lens.rays_of(px)[0]
        if not np.isfinite(ray[2]): continue
        center = ray / ray[2] * z
        r, t = look_at(center, rng.uniform(*tilt), rng, rng.uniform(-15, 15))
        if in_frame(board_outline(lens, r, t), 4): return r, t

def detect(img):
    ok, c = cv2.findChessboardCorners(img, CB, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: return None
    c = cv2.cornerSubPix(img, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-4))
    return c.reshape(-1, 2).astype(np.float64)

CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)

def calibrate(objs, imgs, flags=0, K=None, dist=None):
    rms, K2, d2, rv, tv = cv2.calibrateCamera([o.astype(np.float32) for o in objs], [i.astype(np.float32) for i in imgs], (W, H),
                                              None if K is None else K.copy(), None if dist is None else dist.copy(), flags=flags, criteria=CRIT)
    return float(rms), K2, d2.ravel(), [r.ravel() for r in rv], [t.ravel() for t in tv]

# Keep everything but the focal length: the touch-up after a refocus.
FOCAL_ONLY = (cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_PRINCIPAL_POINT | cv2.CALIB_FIX_ASPECT_RATIO
              | cv2.CALIB_FIX_K1 | cv2.CALIB_FIX_K2 | cv2.CALIB_FIX_K3 | cv2.CALIB_FIX_TANGENT_DIST)

def pnp_eval(objs, imgs, K2, d2, poses_true):
    """Reproject with poses solved from the given model: RMS in px, and the solved distance to the board's center
    against the true one, as a relative error (solved / true - 1) per view."""
    res, dz = [], []
    c = OBJ.mean(0)
    for o, p, (rt, tt) in zip(objs, imgs, poses_true):
        ok, rv, tv = cv2.solvePnP(o, p, K2, d2, flags=cv2.SOLVEPNP_ITERATIVE)
        q = cv2.projectPoints(o, rv, tv, K2, d2)[0].reshape(-1, 2)
        res.append(((q - p) ** 2).sum(1))
        Rs, _ = cv2.Rodrigues(rv); Rt, _ = cv2.Rodrigues(np.asarray(rt, float))
        z_solved = float((Rs @ c + tv.ravel())[2]); z_true = float((Rt @ c + np.asarray(tt, float).ravel())[2])
        dz.append(z_solved / z_true - 1)
    return float(np.sqrt(np.concatenate(res).mean())), np.array(dz)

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
