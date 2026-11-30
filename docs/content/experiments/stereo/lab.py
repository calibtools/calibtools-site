"""Two cameras with known lenses looking at one ChArUco board. OpenCV + numpy + scipy only."""
import numpy as np, cv2
W, H = 1280, 960
ARUCO = cv2.aruco
DICT = ARUCO.getPredefinedDictionary(ARUCO.DICT_6X6_250)
SQ, MK, COLS, ROWS = 30.0, 22.0, 10, 7          # mm, 300 x 210 mm board
PX_PER_MM = 8.0
BOARD = ARUCO.CharucoBoard((COLS, ROWS), SQ, MK, DICT)
OBJ = BOARD.getChessboardCorners().astype(np.float64)

class Cam:
    def __init__(self, fx, fy, cx, cy, dist):
        self.K = np.array([[fx, 0, cx], [0, fy, cy], [0, 0, 1.]]); self.dist = np.array(dist, float)
        u, v = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
        n = cv2.undistortPoints(np.stack([u.ravel(), v.ravel()], 1).reshape(-1, 1, 2), self.K, self.dist).reshape(-1, 2)
        self.rays = np.hstack([n, np.ones((len(n), 1))])     # direction of each pixel

# Two similar but not identical cameras, as a real pair would be.
LEFT = Cam(1500., 1500., 640., 480., [-0.12, 0.0, 0, 0, 0])
RIGHT = Cam(1485., 1485., 652., 474., [-0.10, 0.0, 0, 0, 0])
# Right camera 120 mm to the right, toed in 1.5 degrees, with a small roll and a little height offset.
def _rot(axis, deg):
    return cv2.Rodrigues(np.asarray(axis, float) * np.deg2rad(deg))[0]
R_RIGHT_IN_LEFT = _rot([0, 1, 0], -1.5) @ _rot([0, 0, 1], 0.3)   # orientation of the right camera in the left frame
C_RIGHT_IN_LEFT = np.array([120.0, 1.0, 2.0])                       # centre of the right camera, mm, left frame
R_TRUE = R_RIGHT_IN_LEFT.T                                          # OpenCV: x_right = R x_left + T
T_TRUE = -R_TRUE @ C_RIGHT_IN_LEFT
BASELINE_TRUE = float(np.linalg.norm(T_TRUE))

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
    inside = np.isfinite(s) & (s > 0) & (mx >= 0) & (my >= 0) & (mx < tex.shape[1] - 1) & (my < tex.shape[0] - 1)
    val = cv2.remap(tex, mx.reshape(H, W), my.reshape(H, W), cv2.INTER_LINEAR).ravel()
    out[inside] = val[inside]
    img = cv2.GaussianBlur(out.reshape(H, W), (0, 0), blur) + rng.normal(0, noise, (H, W))
    return np.clip(img, 0, 255).astype(np.uint8)

def to_right(rvec, tvec):
    """The same board pose seen from the right camera."""
    R, _ = cv2.Rodrigues(np.asarray(rvec, float))
    R2 = R_TRUE @ R; t2 = R_TRUE @ np.asarray(tvec, float).reshape(3) + T_TRUE
    return cv2.Rodrigues(R2)[0].ravel(), t2

def truth(cam, rvec, tvec):
    return cv2.projectPoints(OBJ, np.asarray(rvec, float), np.asarray(tvec, float), cam.K, cam.dist)[0].reshape(-1, 2)

def look_at(centre, tilt_deg, rng, spin_deg=0.0):
    ax = rng.normal(size=2); ax = np.r_[ax / np.linalg.norm(ax), 0]
    Rt, _ = cv2.Rodrigues(ax * np.deg2rad(tilt_deg)); Rs, _ = cv2.Rodrigues(np.array([0, 0, np.deg2rad(spin_deg)]))
    R = Rt @ Rs; c_board = np.array([COLS * SQ / 2, ROWS * SQ / 2, 0])
    t = np.asarray(centre, float) - R @ c_board
    return cv2.Rodrigues(R)[0].ravel(), t

def in_frame(p, margin=8):
    return bool(np.all((p[:, 0] > margin) & (p[:, 0] < W - margin) & (p[:, 1] > margin) & (p[:, 1] < H - margin)))

def share_in_frame(p):
    return float(np.mean((p[:, 0] > 8) & (p[:, 0] < W - 8) & (p[:, 1] > 8) & (p[:, 1] < H - 8)))

def _candidate(rng, z_range, xy_range, tilt_range, spin_range):
    z = rng.uniform(*z_range)
    cx = rng.uniform(-xy_range, xy_range) * W * z / LEFT.K[0, 0] + 60; cy = rng.uniform(-xy_range, xy_range) * H * z / LEFT.K[1, 1]
    return look_at((cx, cy, z), rng.uniform(*tilt_range), rng, rng.uniform(*spin_range))

def both_pose(rng, z_range=(700, 1250)):
    """Whole board inside both images, tilted 10 to 40 degrees, anywhere in the overlap."""
    while True:
        r, t = _candidate(rng, z_range, 0.40, (10, 40), (-15, 15))
        r2, t2 = to_right(r, t)
        if in_frame(truth(LEFT, r, t)) and in_frame(truth(RIGHT, r2, t2)): return r, t

def partial_pose(rng):
    """The board runs out of at least one image; at least 40 % of its corners are still inside each."""
    while True:
        r, t = _candidate(rng, (700, 1250), 0.55, (10, 40), (-15, 15))
        r2, t2 = to_right(r, t)
        a, b = share_in_frame(truth(LEFT, r, t)), share_in_frame(truth(RIGHT, r2, t2))
        if min(a, b) >= 0.4 and min(a, b) < 1.0: return r, t

def middle_pose(rng):
    """The board near the middle of both images, nearly square to the cameras."""
    while True:
        r, t = _candidate(rng, (800, 1000), 0.08, (0, 8), (-5, 5))
        r2, t2 = to_right(r, t)
        if in_frame(truth(LEFT, r, t)) and in_frame(truth(RIGHT, r2, t2)): return r, t

def detect(img):
    cc, ci, _, _ = ARUCO.CharucoDetector(BOARD).detectBoard(img)
    if ci is None or len(ci) < 6: return None, None
    return cc.reshape(-1, 2), ci.ravel()

# ---- how wrong is a solved stereo pair -------------------------------------------------------
def _grid_points(z, step=80):
    """3D points on a plane z mm in front of the left camera, at the pixels of a grid over the left image, kept if the right camera sees them."""
    xs = np.arange(step / 2, W, step); ys = np.arange(step / 2, H, step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    n = cv2.undistortPoints(px.reshape(-1, 1, 2), LEFT.K, LEFT.dist).reshape(-1, 2)
    X = np.hstack([n * z, np.full((len(n), 1), z)])
    pr = cv2.projectPoints(X, cv2.Rodrigues(R_TRUE)[0], T_TRUE, RIGHT.K, RIGHT.dist)[0].reshape(-1, 2)
    keep = (pr[:, 0] > 0) & (pr[:, 0] < W) & (pr[:, 1] > 0) & (pr[:, 1] < H)
    return X[keep], px[keep], pr[keep]

def triangulate(sol, pl, pr):
    """Points in the left camera frame from a pair of pixel sets, using a solved stereo model."""
    nl = cv2.undistortPoints(pl.reshape(-1, 1, 2), sol["K1"], sol["d1"]).reshape(-1, 2).T
    nr = cv2.undistortPoints(pr.reshape(-1, 1, 2), sol["K2"], sol["d2"]).reshape(-1, 2).T
    P1 = np.hstack([np.eye(3), np.zeros((3, 1))]); P2 = np.hstack([sol["R"], sol["T"].reshape(3, 1)])
    Xh = cv2.triangulatePoints(P1, P2, nl, nr)
    return (Xh[:3] / Xh[3]).T

def stereo_error(sol, z=1000.0):
    """Range error (distance from the left camera, which no hidden rotation can change) and point error after the best
    rotation about the left camera is removed, over a grid of points z mm away. Median and worst, mm."""
    X, pl, pr = _grid_points(z)
    Y = triangulate(sol, pl, pr)
    rng_err = np.abs(np.linalg.norm(Y, axis=1) - np.linalg.norm(X, axis=1))
    # best rotation (Kabsch) about the origin
    U, _, Vt = np.linalg.svd(Y.T @ X); D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    Rb = (U @ D @ Vt).T
    pt_err = np.linalg.norm((Rb @ Y.T).T - X, axis=1)
    return dict(range_med=float(np.median(rng_err)), range_worst=float(rng_err.max()),
                point_med=float(np.median(pt_err)), point_worst=float(pt_err.max()))

def pair_error(sol):
    """Baseline length error (mm) and relative-rotation error (degrees) of a solved pair."""
    base = float(np.linalg.norm(sol["T"]))
    dR = sol["R"] @ R_TRUE.T
    ang = float(np.degrees(np.linalg.norm(cv2.Rodrigues(dR)[0])))
    return dict(baseline=base, baseline_err=base - BASELINE_TRUE, rot_err_deg=ang)

def mono_pose(cam, rng):
    """A view for one camera alone: whole board in that image, anywhere in the frame, tilted 10 to 40 degrees."""
    while True:
        z = rng.uniform(700, 1250)
        cx = rng.uniform(-0.35, 0.35) * W * z / cam.K[0, 0]; cy = rng.uniform(-0.35, 0.35) * H * z / cam.K[1, 1]
        r, t = look_at((cx, cy, z), rng.uniform(10, 40), rng, rng.uniform(-15, 15))
        if in_frame(truth(cam, r, t)): return r, t

def shifted(rvec, tvec, rng, mm):
    """The board moved by `mm` millimetres in a random direction: what the second camera sees when the shutters are not synchronised."""
    d = rng.normal(size=3); d = d / np.linalg.norm(d) * mm
    return rvec, np.asarray(tvec, float) + d
