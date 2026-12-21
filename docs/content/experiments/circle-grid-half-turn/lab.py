"""Shared renderer for the circle-grid half-turn experiment.

One invented camera (1280 x 960, f 1000 px, two radial and two tangential terms). A circle grid is
rendered through it pixel by pixel: every pixel is undistorted once with cv2.undistortPoints, its ray
is cut with the board plane, and the pattern is sampled analytically at 3 x 3 points per pixel. No
homography warp of a drawn image, so the circles are exact under the distortion.

Grids are described the way cv2.findCirclesGrid wants them: (points per row, rows), with OpenCV's
object points, so the first point is the top-left circle and x runs along a row.
"""
import numpy as np, cv2

W, H, F = 1280, 960, 1000.0
K = np.array([[F, 0, 639.5], [0, F, 479.5], [0, 0, 1.0]])
D = np.array([-0.15, 0.03, 0.0005, -0.0003, 0.0])
INK, PAPER, BACK = 40.0, 225.0, 140.0
MARGIN = 25.0  # mm of white paper around the outermost circle centres

GRIDS = {
    # name: (cols, rows, pitch mm, circle diameter mm, asymmetric)
    'sym_7x5': (7, 5, 30.0, 14.0, False),
    'sym_6x6': (6, 6, 30.0, 14.0, False),
    'asym_4x11': (4, 11, 20.0, 12.0, True),
    'asym_4x10': (4, 10, 20.0, 12.0, True),
    'asym_5x8': (5, 8, 20.0, 12.0, True),
}


def object_points(cols, rows, pitch, asym):
    if asym:
        return np.array([[(2 * j + i % 2) * pitch, i * pitch, 0] for i in range(rows) for j in range(cols)], np.float64)
    return np.array([[j * pitch, i * pitch, 0] for i in range(rows) for j in range(cols)], np.float64)


def board_extent(cols, rows, pitch, asym):
    """Width and height in mm of the paper, origin at the first circle centre minus the margin."""
    w = ((2 * (cols - 1) + 1) if asym else (cols - 1)) * pitch
    h = (rows - 1) * pitch
    return w, h


# Undistorted normalised coordinates of every pixel centre and of the 3 x 3 sub-samples, computed once.
_sub = np.array([-1 / 3, 0.0, 1 / 3])
_px = np.stack(np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64)), -1).reshape(-1, 1, 2)
_centre_n = cv2.undistortPoints(_px, K, D).reshape(H, W, 2)
_sub_n = None


def _subsamples():
    global _sub_n
    if _sub_n is None:
        pts = []
        for dy in _sub:
            for dx in _sub:
                pts.append(_px + np.array([dx, dy]))
        p = np.concatenate(pts, 0)
        _sub_n = cv2.undistortPoints(p, K, D).reshape(9, H, W, 2)
    return _sub_n


def pattern(u, v, cols, rows, pitch, diam, asym):
    """Gray level of the board at board coordinates (u, v) in mm; vectorised."""
    r = diam / 2
    w, h = board_extent(cols, rows, pitch, asym)
    on_paper = (u >= -MARGIN) & (u <= w + MARGIN) & (v >= -MARGIN) & (v <= h + MARGIN)
    i = np.clip(np.rint(v / pitch), 0, rows - 1)
    if asym:
        j = np.clip(np.rint((u / pitch - i % 2) / 2), 0, cols - 1)
        cu = (2 * j + i % 2) * pitch
    else:
        j = np.clip(np.rint(u / pitch), 0, cols - 1)
        cu = j * pitch
    cv = i * pitch
    ink = (u - cu) ** 2 + (v - cv) ** 2 <= r * r
    g = np.where(on_paper, np.where(ink, INK, PAPER), BACK)
    return g


def render(name, R, t, rng, blur=0.8, noise=2.0):
    """Image of grid `name` with board pose (R, t) in the camera, plus the true image points."""
    cols, rows, pitch, diam, asym = GRIDS[name]
    Hm = np.linalg.inv(np.column_stack([R[:, 0], R[:, 1], t]))  # normalised ray -> board (u, v, 1)
    def to_board(n):
        x, y = n[..., 0], n[..., 1]
        d = Hm[2, 0] * x + Hm[2, 1] * y + Hm[2, 2]
        u = (Hm[0, 0] * x + Hm[0, 1] * y + Hm[0, 2]) / d
        v = (Hm[1, 0] * x + Hm[1, 1] * y + Hm[1, 2]) / d
        return u, v, d
    u, v, d = to_board(_centre_n)
    w, h = board_extent(cols, rows, pitch, asym)
    img = np.full((H, W), BACK, np.float64)
    near = (d > 0) & (u > -MARGIN - 2 * pitch) & (u < w + MARGIN + 2 * pitch) & (v > -MARGIN - 2 * pitch) & (v < h + MARGIN + 2 * pitch)
    sub = _subsamples()[:, near, :]
    us, vs, ds = to_board(sub)
    g = pattern(us, vs, cols, rows, pitch, diam, asym)
    g = np.where(ds > 0, g, BACK).mean(0)
    img[near] = g
    img = cv2.GaussianBlur(img, (0, 0), blur)
    img = np.clip(img + rng.normal(0, noise, img.shape), 0, 255).astype(np.uint8)
    obj = object_points(cols, rows, pitch, asym)
    truth = cv2.projectPoints(obj, cv2.Rodrigues(R)[0], t, K, D)[0].reshape(-1, 2)
    return img, truth


def random_pose(name, rng, roll_deg, tilt=30.0, z=(550.0, 800.0), K_=None, margin_px=30):
    """A pose with the given roll about the optical axis, random tilt, and the whole board in the image."""
    cols, rows, pitch, diam, asym = GRIDS[name]
    w, h = board_extent(cols, rows, pitch, asym)
    Kc = K if K_ is None else K_
    for _ in range(1000):
        rx, ry = rng.uniform(-tilt, tilt, 2)
        R = cv2.Rodrigues(np.radians([rx, ry, 0]))[0] @ cv2.Rodrigues(np.radians([0, 0, roll_deg]))[0]
        c = np.array([w / 2, h / 2, 0.0])
        cz = rng.uniform(*z)
        aim = np.array([rng.uniform(-0.25, 0.25) * cz, rng.uniform(-0.2, 0.2) * cz, cz])
        t = aim - R @ c
        corners = np.array([[-MARGIN, -MARGIN, 0], [w + MARGIN, -MARGIN, 0], [w + MARGIN, h + MARGIN, 0], [-MARGIN, h + MARGIN, 0]], np.float64)
        p = cv2.projectPoints(corners, cv2.Rodrigues(R)[0], t, Kc, D)[0].reshape(-1, 2)
        if (p[:, 0] > margin_px).all() and (p[:, 0] < W - margin_px).all() and (p[:, 1] > margin_px).all() and (p[:, 1] < H - margin_px).all():
            return R, t
    raise RuntimeError('no pose')


def detect(img, name):
    cols, rows, pitch, diam, asym = GRIDS[name]
    flags = cv2.CALIB_CB_ASYMMETRIC_GRID if asym else cv2.CALIB_CB_SYMMETRIC_GRID
    ok, cen = cv2.findCirclesGrid(img, (cols, rows), flags=flags)
    return (cen.reshape(-1, 2) if ok else None)


def labelings(cols, rows, asym):
    """Index permutations of the object points that leave the lattice looking the same.

    Returns {name: perm} where detected[k] is compared with truth[perm[k]]. 'canonical' is identity,
    'rot180' the board turned half a turn; for a square symmetric grid also 'rot90' and 'rot270'.
    A mirrored order ('mirror_x', 'mirror_y', and for a square grid 'transpose', 'antitranspose') is the flat
    board seen from behind, which is also a proper pose, so every labeling of a symmetric grid is a pose.
    """
    idx = np.arange(cols * rows).reshape(rows, cols)
    out = {'canonical': idx.ravel(), 'rot180': idx[::-1, ::-1].ravel(), 'mirror_x': idx[:, ::-1].ravel(), 'mirror_y': idx[::-1, :].ravel()}
    if not asym and cols == rows:
        out['rot90'] = np.rot90(idx, 1).ravel(); out['rot270'] = np.rot90(idx, 3).ravel(); out['transpose'] = idx.T.ravel(); out['antitranspose'] = idx[::-1, ::-1].T.ravel()
    if asym and rows % 2 == 0:
        # rows swapped in pairs: the detector numbered the offset rows as the straight ones
        sw = idx.reshape(rows // 2, 2, cols)[:, ::-1, :].reshape(rows, cols)
        out['rows_swapped'] = sw.ravel(); out['rows_swapped_rot180'] = sw[::-1, ::-1].ravel()
    return out


def rigid(kind):
    """True when a labeling is the flat board seen in another orientation (turned, or turned over), so a
    single view still solves to a valid pose and the intrinsics stay right. Only the even-row asymmetric
    grid has labelings that are not."""
    return kind in ('canonical', 'rot180', 'rot90', 'rot270', 'mirror_x', 'mirror_y', 'transpose', 'antitranspose')


def classify(cen, truth, cols, rows, asym, tol=1.5):
    for k, perm in labelings(cols, rows, asym).items():
        if np.abs(cen - truth[perm]).max() < tol:
            return k
    return 'other'


def model_error(K2, D2, n=48):
    """Pixels between the true lens and a solved one, over the image: project rays of the true lens with the solved one."""
    xs = np.linspace(0, W - 1, n); ys = np.linspace(0, H - 1, int(n * H / W))
    g = np.stack(np.meshgrid(xs, ys), -1).reshape(-1, 1, 2)
    nrm = cv2.undistortPoints(g, K, D).reshape(-1, 2)
    X = np.column_stack([nrm, np.ones(len(nrm))])
    p = cv2.projectPoints(X, np.zeros(3), np.zeros(3), K2, D2)[0].reshape(-1, 2)
    e = np.linalg.norm(p - g.reshape(-1, 2), axis=1)
    return float(e.max()), float(e.mean())
