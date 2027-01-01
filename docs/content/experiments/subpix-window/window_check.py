"""Which cornerSubPix window fits your images? Finds the checkerboard in every image once, refines the same corners in each
window, and reports how many corners came back unchanged (cornerSubPix gave up), how far the rest moved, and how much the
calibration changes from window to window.
Usage: python window_check.py <folder> <cols> <rows> <square_mm> [--windows 5,11,21,31]
cols x rows = inner corners. Needs opencv-python, numpy and scipy."""
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares

args = [a for a in sys.argv[1:] if not a.startswith("--")]
folder, cols, rows, square = args[0], int(args[1]), int(args[2]), float(args[3])
wins = [5, 11, 21, 31]
for a in sys.argv[1:]:
    if a.startswith("--windows="): wins = [int(w) for w in a.split("=")[1].split(",")]
obj = np.array([(c * square, r * square, 0) for r in range(rows) for c in range(cols)], np.float32)
crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)

found = []; size = None
for f in sorted(glob.glob(folder + "/*")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    if img is None: continue
    size = img.shape[::-1]
    ok, c = cv2.findChessboardCorners(img, (cols, rows), cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: print(f"{f}: board not found"); continue
    c = c.reshape(-1, 2)
    pitch = np.median(np.linalg.norm(np.diff(c.reshape(rows, cols, 2), axis=1), axis=2))
    found.append((img, c, pitch))
if len(found) < 5: sys.exit("fewer than 5 images with the board")
pitches = np.array([p for _, _, p in found])
print(f"{len(found)} images, square pitch {pitches.min():.0f} to {pitches.max():.0f} px (median {np.median(pitches):.0f})")
print("window  wider than a square      unchanged corners  median move from raw  calib RMS  model change from previous")

def model_gap(K1, d1, K2, d2, step=40):
    """Mean and worst pixel difference between two camera models over the image, after the best rotation between them."""
    xs = np.arange(step / 2, size[0], step); ys = np.arange(step / 2, size[1], step)
    px = np.array([(x, y) for y in ys for x in xs], np.float64)
    n = cv2.undistortPoints(px.reshape(-1, 1, 2), K1, d1).reshape(-1, 2); rays = np.hstack([n, np.ones((len(n), 1))])
    resid = lambda w: (cv2.projectPoints(rays, w, np.zeros(3), K2, d2)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return e.mean(), e.max()

prev = None
for w in wins:
    half = (w - 1) // 2
    refined = []; unchanged = 0; moves = []
    for img, c, pitch in found:
        r = cv2.cornerSubPix(img, c.reshape(-1, 1, 2).copy(), (half, half), (-1, -1), crit).reshape(-1, 2)
        d = np.linalg.norm(r - c, axis=1)
        unchanged += int((d == 0).sum()); moves.extend(d[d > 0])
        refined.append(r)
    rms, K, dist, _, _ = cv2.calibrateCamera([obj] * len(refined), refined, size, None, None)
    too_wide = f"{'yes' if w > pitches.min() else 'no':3s} ({w / pitches.min():.2f} of the smallest)"
    gap = "" if prev is None else "%.2f px mean, %.2f worst" % model_gap(*prev, K, dist)
    print(f"{w:2d}x{w:<2d}  {too_wide:26s}  {100 * unchanged / (len(refined) * len(obj)):5.1f} %            "
          f"{np.median(moves) if moves else 0:5.2f} px              {rms:.3f}      {gap}")
    prev = (K, dist)
print("Read it this way: a window where corners come back unchanged is too small for the blur in these images; the first\n"
      "window after which the model stops changing by more than about 0.1 px is wide enough; a window wider than the\n"
      "smallest square can lock onto the wrong point, so stop before it.")
