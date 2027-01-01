"""A plain checkerboard rendered through one known camera, found once with cv2.findChessboardCorners and then refined by
cv2.cornerSubPix in windows from 3 x 3 to 41 x 41 pixels. OpenCV + numpy + scipy only.
Renderer, camera, board and poses follow ../charuco-refine/lab.py: 1280 x 960, 1500 px of focal length, k1 -0.12, a 10 x 7
board of 30 mm squares with a one-square white margin, whole in the frame, tilted 10 to 40 degrees, 3 x 3 samples per pixel,
then 0.8 px of sensor blur and 2 gray levels of noise, with an optional uniform defocus disc. A second, wider lens
(800 px, k1 -0.30, k2 0.08) is there to see what curved lines do to a large window."""
import numpy as np, cv2
from scipy.optimize import least_squares

W, H = 1280, 960
SQ, COLS, ROWS = 30.0, 10, 7
PX_PER_MM = 8.0
MARGIN_MM = 30.0
PATTERN = (COLS - 1, ROWS - 1)
OBJ = np.array([((c + 1) * SQ, (r + 1) * SQ, 0.0) for r in range(ROWS - 1) for c in range(COLS - 1)], np.float32)   # inner corners, board origin at its outer corner
BORDER = np.array([r == 0 or r == ROWS - 2 or c == 0 or c == COLS - 2 for r in range(ROWS - 1) for c in range(COLS - 1)])

LENSES = {
    "normal": (np.array([[1500., 0, 640], [0, 1500., 480], [0, 0, 1]]), np.array([-0.12, 0, 0, 0, 0.])),
    "wide": (np.array([[800., 0, 640], [0, 800., 480], [0, 0, 1]]), np.array([-0.30, 0.08, 0, 0, 0.])),
}
K, DIST = LENSES["normal"]
SS = 3                                                    # 3 x 3 samples per pixel, so that a pixel integrates over its footprint
_OFFS = (np.arange(SS) + 0.5) / SS - 0.5
RAYS = []

def _rays(dx, dy):
    u, v = np.meshgrid(np.arange(W, dtype=np.float64) + dx, np.arange(H, dtype=np.float64) + dy)
    n = cv2.undistortPoints(np.stack([u.ravel(), v.ravel()], 1).reshape(-1, 1, 2), K, DIST).reshape(-1, 2)
    return np.hstack([n, np.ones((len(n), 1))]).astype(np.float32)

def set_lens(name):
    """Choose the camera; the rays through every sub-pixel are traced once per lens."""
    global K, DIST, RAYS
    K, DIST = LENSES[name]
    RAYS = [_rays(dx, dy) for dy in _OFFS for dx in _OFFS]

set_lens("normal")

_tex = None
def texture():
    """Board image at 8 px/mm with a one-square white margin, softened by 1.5 px so that printing is not infinitely sharp."""
    global _tex
    if _tex is None:
        m = int(MARGIN_MM * PX_PER_MM)
        w, h = int(COLS * SQ * PX_PER_MM), int(ROWS * SQ * PX_PER_MM)
        img = np.full((h + 2 * m, w + 2 * m), 255, np.uint8)
        s = int(SQ * PX_PER_MM)
        for r in range(ROWS):
            for c in range(COLS):
                if (r + c) % 2 == 0: img[m + r * s:m + (r + 1) * s, m + c * s:m + (c + 1) * s] = 0
        _tex = (cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.5), m)
    return _tex

def disc_kernel(diam_px):
    """Uniform disc of the given diameter, area-sampled at 8x, for defocus blur."""
    if diam_px < 1.0: return None
    n = int(np.ceil(diam_px)) | 1
    up = 8; big = np.zeros((n * up, n * up), np.float32)
    c = int(round((n * up - 1) / 2 * 16))
    cv2.circle(big, (c, c), int(round(diam_px / 2 * up * 16)), 1.0, -1, cv2.LINE_AA, 4)
    k = cv2.resize(big, (n, n), interpolation=cv2.INTER_AREA)
    return k / k.sum()

def render(rvec, tvec, rng, disc=0.0, blur=0.8, noise=2.0, background=120):
    """Every pixel is traced through the true lens onto the board plane at 3 x 3 points of its footprint and the texture
    averaged there; then an optional defocus disc, a 0.8 px sensor blur and 2 gray levels of noise."""
    tex, m = texture()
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

def in_frame(p, margin=None):
    if margin is None: margin = 8 + MARGIN_MM * K[0, 0] / 700
    return bool(np.all((p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)))

def good_pose(rng, z_range=(700, 1250)):
    """Whole board in the image, tilted 10 to 40 degrees about a random axis, anywhere in the frame."""
    while True:
        z = rng.uniform(*z_range)
        cx = rng.uniform(-0.35, 0.35) * W * z / K[0, 0]; cy = rng.uniform(-0.35, 0.35) * H * z / K[1, 1]
        r, t = look_at((cx, cy, z), rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        if in_frame(truth(r, t)): return r, t

# ---- readers -----------------------------------------------------------------------------------------------------

TIGHT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)
LOOSE = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.1)      # the criteria most tutorials copy
HALVES = [1, 2, 3, 5, 7, 10, 15, 20]                                          # windows 3, 5, 7, 11, 15, 21, 31, 41

def find(img):
    """findChessboardCorners as most code calls it. Since OpenCV 4.x it ends with its own cornerSubPix in a 5 x 5 window
    (15 iterations, 0.1 px), so 'raw' is already refined a little."""
    ok, c = cv2.findChessboardCorners(img, PATTERN, cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    return c.reshape(-1, 2).astype(np.float32) if ok else None

def subpix(img, corners, half, criteria=TIGHT, zero=(-1, -1)):
    c = cv2.cornerSubPix(img, corners.reshape(-1, 1, 2).copy(), (half, half), zero, criteria)
    return c.reshape(-1, 2).astype(np.float32)

def read_all(img):
    """Every reader on one image. Returns {reader: corners or None}."""
    raw = find(img)
    out = {"raw": raw}
    for h in HALVES:
        out[f"win{2 * h + 1}"] = subpix(img, raw, h) if raw is not None else None
    out["win11-loose"] = subpix(img, raw, 5, LOOSE) if raw is not None else None
    out["win11-zero1"] = subpix(img, raw, 5, TIGHT, (1, 1)) if raw is not None else None
    ok, c = cv2.findChessboardCornersSB(img, PATTERN, cv2.CALIB_CB_NORMALIZE_IMAGE | cv2.CALIB_CB_EXHAUSTIVE | cv2.CALIB_CB_ACCURACY)
    out["sb"] = c.reshape(-1, 2).astype(np.float32) if ok else None
    return out

READERS = ["raw"] + [f"win{2 * h + 1}" for h in HALVES] + ["win11-loose", "win11-zero1", "sb"]

def match(corners, tr):
    """Distance from each returned corner to the nearest true corner (the board may come back turned by 180 degrees) and
    the index of that true corner, so that border and interior corners can be told apart."""
    d = np.linalg.norm(corners[:, None, :] - tr[None, :, :], axis=2)
    j = d.argmin(1)
    return d[np.arange(len(corners)), j], j

def corner_error(corners, tr):
    d, j = match(corners, tr)
    return float(np.sqrt(np.mean(d ** 2))), float(d.max()), float(np.sqrt(np.mean(d[BORDER[j]] ** 2))), float(np.sqrt(np.mean(d[~BORDER[j]] ** 2)))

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
