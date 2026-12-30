"""Refine ChArUco corners with the markers painted out, and see what it changes. For a folder of images of one board:

    python refine_check.py images/ [cols rows square_mm marker_mm dict] [--half 10] [--grow 1.5]

Defaults are our 10 x 7 board with 30 mm squares, 22 mm markers, DICT_6X6_250. For every image the script runs
cv2.aruco.CharucoDetector, paints each detected marker white (grown by --grow pixels), runs cv2.cornerSubPix on the
detector's corners in a (2 half + 1) square window of the painted image, and prints how far the corners moved. Then it
calibrates from both sets of corners and prints both calibrations and the distance between the two camera models.
"""
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares

CRIT = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)

def paint_markers(img, marker_corners, grow_px):
    """A copy of the image with every detected marker filled white, each quad pushed out by grow_px."""
    out = img.copy()
    for q in marker_corners:
        q = q.reshape(4, 2); d = q - q.mean(0)
        q2 = q + d / np.linalg.norm(d, axis=1, keepdims=True) * grow_px * np.sqrt(2)
        cv2.fillConvexPoly(out, np.round(q2 * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
    return out

def refine(img, corners, marker_corners, half, grow_px):
    painted = paint_markers(img, marker_corners, grow_px)
    c = cv2.cornerSubPix(painted, corners.reshape(-1, 1, 2).copy(), (half, half), (-1, -1), CRIT)
    return c.reshape(-1, 2).astype(np.float32)

def model_gap(size, K_a, d_a, K_b, d_b, step=40):
    """Mean and worst pixel difference between two camera models over the whole image, after the best rotation between them."""
    px = np.array([(x, y) for y in np.arange(step / 2, size[1], step) for x in np.arange(step / 2, size[0], step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2); rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        return (cv2.projectPoints(rays, w, np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def main(folder, cols=10, rows=7, square=30.0, marker=22.0, dict_name="DICT_6X6_250", half=10, grow_px=1.5):
    board = cv2.aruco.CharucoBoard((cols, rows), square, marker, cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, dict_name)))
    det = cv2.aruco.CharucoDetector(board); obj_all = board.getChessboardCorners().astype(np.float32)
    gap_mm = (square - marker) / 2
    before, after, objs, shifts, sq_px = [], [], [], [], []
    for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        cc, ci, mc, mi = det.detectBoard(img)
        if ci is None or len(ci) < 6: print(f"{f}: board not read"); continue
        cc = cc.reshape(-1, 2).astype(np.float32); ids = ci.ravel()
        rc = refine(img, cc, mc, half, grow_px)
        d = np.linalg.norm(rc - cc, axis=1)
        px = np.median([np.linalg.norm(q.reshape(4, 2)[0] - q.reshape(4, 2)[1]) for q in mc]) * square / marker   # square size in pixels
        sq_px.append(px); shifts.append(d)
        print(f"{f}: {len(ids)} corners, square {px:.0f} px, gap {gap_mm * px / square:.1f} px, moved median {np.median(d):.3f} max {d.max():.2f} px")
        before.append(cc); after.append(rc); objs.append(obj_all[ids])
    if len(objs) < 6: print(f"need at least 6 readable images, found {len(objs)}"); return
    size = (img.shape[1], img.shape[0]); px = float(np.median(sq_px)); gap = gap_mm * px / square
    if half > 0.4 * px: print(f"window half-size {half} is over 40 % of a {px:.0f} px square: use --half {int(0.4 * px)} or less")
    if grow_px > gap / 2: print(f"--grow {grow_px} is over half the {gap:.1f} px gap between marker and square edge: the paint reaches the black squares, use --grow {max(0.5, gap / 2 - 0.25):.1f} or less")
    d = np.concatenate(shifts)
    print(f"{len(objs)} images: corners moved median {np.median(d):.3f} px, 90 % under {np.percentile(d, 90):.3f}, max {d.max():.2f}")
    r0, K0, d0, _, _ = cv2.calibrateCamera(objs, before, size, None, None)
    r1, K1, d1, _, _ = cv2.calibrateCamera(objs, after, size, None, None)
    for name, r, K, dd in (("detector corners ", r0, K0, d0), ("refined corners  ", r1, K1, d1)):
        print(f"{name}: RMS {r:.3f} px, fx {K[0,0]:.1f} fy {K[1,1]:.1f}, c ({K[0,2]:.1f}, {K[1,2]:.1f}), k1 {dd.ravel()[0]:+.4f}")
    mean, worst = model_gap(size, K0, d0, K1, d1)
    print(f"the two camera models differ by {mean:.2f} px on average and {worst:.2f} px at the worst pixel, after the best rotation between them")
    if r1 < 0.8 * r0: print("the refined corners fit the model much better: the detector's corners were the larger part of your residual")
    elif r1 <= r0: print("the refined corners fit a little better; the gain is in the corner noise, which the RMS only partly shows")
    else: print("the refined corners fit worse: check that the paint does not reach the black squares (grow) and that the window stays inside the squares (half)")

if __name__ == "__main__":
    args = sys.argv[1:]; opts = {}
    for k in ("--half", "--grow"):
        if k in args:
            i = args.index(k); opts[k] = args[i + 1]; del args[i:i + 2]
    folder, *rest = args
    pos = [int(rest[0]), int(rest[1]), float(rest[2]), float(rest[3])] + rest[4:5] if rest else []
    main(folder, *pos, half=int(opts.get("--half", 10)), grow_px=float(opts.get("--grow", 1.5)))
