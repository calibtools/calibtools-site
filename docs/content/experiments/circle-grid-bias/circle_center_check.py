"""Calibrate a folder of asymmetric-circle-grid images twice: on the blob centers OpenCV returns, and with the
perspective offset of each circle's center taken out. Prints how large the offset was and how much the camera moved.

  python circle_center_check.py <folder> <cols> <rows> <spacing_mm> <circle_diameter_mm>

cols, rows and spacing are what you pass to cv2.findCirclesGrid and use for the object points; the diameter is the
printed circle diameter. The images must show the whole grid.
"""
import glob, sys, numpy as np, cv2

folder, cols, rows, s, diam = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
obj = np.array([[(2 * j + i % 2) * s, i * s, 0] for i in range(rows) for j in range(cols)], np.float32)
rim = obj[:, None, :] + np.c_[np.cos(np.linspace(0, 2 * np.pi, 128, endpoint=False)) * diam / 2,
                              np.sin(np.linspace(0, 2 * np.pi, 128, endpoint=False)) * diam / 2, np.zeros(128)][None].astype(np.float32)

p = cv2.SimpleBlobDetector_Params(); p.minArea, p.maxArea, p.filterByColor, p.blobColor = 15, 40000, True, 0
det = cv2.SimpleBlobDetector_create(p)
imgs, size = [], None
for f in sorted(glob.glob(f"{folder}/*.png") + glob.glob(f"{folder}/*.jpg")):
    im = cv2.imread(f, cv2.IMREAD_GRAYSCALE); size = (im.shape[1], im.shape[0])
    ok, c = cv2.findCirclesGrid(im, (cols, rows), flags=cv2.CALIB_CB_ASYMMETRIC_GRID, blobDetector=det)
    if ok: imgs.append(c.reshape(-1, 2))
print(f"{len(imgs)} images with the grid")

def centroid(poly):
    x, y = poly[..., 0], poly[..., 1]; x1, y1 = np.roll(x, -1, -1), np.roll(y, -1, -1); cr = x * y1 - x1 * y; a = cr.sum(-1) / 2
    return np.stack([((x + x1) * cr).sum(-1) / (6 * a), ((y + y1) * cr).sum(-1) / (6 * a)], -1)

def offsets(K, d, rv, tv):
    """Predicted blob center minus projected circle center, per circle, from the current solution."""
    ell = cv2.projectPoints(rim.reshape(-1, 3), rv, tv, K, d)[0].reshape(len(obj), -1, 2)
    return centroid(ell) - cv2.projectPoints(obj, rv, tv, K, d)[0].reshape(-1, 2)

crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 200, 1e-9)
rms0, K0, d0, rvs, tvs = cv2.calibrateCamera([obj] * len(imgs), imgs, size, None, None, criteria=crit)
K, d = K0, d0
for it in range(3):
    fixed = [im - offsets(K, d, rv, tv) for im, rv, tv in zip(imgs, rvs, tvs)]
    rms1, K, d, rvs, tvs = cv2.calibrateCamera([obj] * len(imgs), fixed, size, None, None, criteria=crit)
off = np.concatenate([offsets(K, d, rv, tv) for rv, tv in zip(rvs, tvs)])
mag = np.linalg.norm(off, axis=1)

u, v = np.meshgrid(np.arange(20, size[0], 40, dtype=np.float32), np.arange(20, size[1], 40, dtype=np.float32))
pts = np.stack([u.ravel(), v.ravel()], 1).reshape(-1, 1, 2)
a = cv2.undistortPoints(pts, K0, d0, P=K0).reshape(-1, 2); b = cv2.undistortPoints(pts, K, d, P=K0).reshape(-1, 2)
moved = np.linalg.norm(a - b, axis=1)

print(f"center offset taken out: mean {mag.mean():.3f} px, largest {mag.max():.3f} px")
print(f"raw blob centers:  RMS {rms0:.3f} px  fx {K0[0,0]:.1f}  fy {K0[1,1]:.1f}  cx {K0[0,2]:.1f}  cy {K0[1,2]:.1f}  k1 {d0[0,0]:+.4f}")
print(f"offset taken out:  RMS {rms1:.3f} px  fx {K[0,0]:.1f}  fy {K[1,1]:.1f}  cx {K[0,2]:.1f}  cy {K[1,2]:.1f}  k1 {d[0,0]:+.4f}")
print(f"undistortion moved by: mean {moved.mean():.3f} px, largest {moved.max():.3f} px over the image")
