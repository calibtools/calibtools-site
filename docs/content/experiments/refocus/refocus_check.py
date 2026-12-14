"""Did refocusing change the camera? Compare an existing calibration with images taken after the lens was refocused.

    python refocus_check.py calib.yml images/ 10 7 15

calib.yml is an OpenCV FileStorage file with camera_matrix and distortion_coefficients (cv2.FileStorage writes it);
a .npz with K and dist works too. The folder holds checkerboard images taken after the change; 10 7 are the inner
corners per row and column, 15 the square size in mm. Prints the reprojection error of the old calibration, the
focal length change a focal-only refit asks for, and how far a full recalibration differs from that refit.
"""
import sys, glob, numpy as np, cv2

def load_calib(path):
    if path.endswith(".npz"):
        z = np.load(path); return z["K"].astype(np.float64), z["dist"].astype(np.float64).ravel()
    fs = cv2.FileStorage(path, cv2.FILE_STORAGE_READ)
    K = fs.getNode("camera_matrix").mat(); d = fs.getNode("distortion_coefficients").mat()
    fs.release(); return K.astype(np.float64), d.astype(np.float64).ravel()

def pnp_rms(objs, imgs, K, d):
    res = []
    for o, p in zip(objs, imgs):
        ok, rv, tv = cv2.solvePnP(o, p, K, d, flags=cv2.SOLVEPNP_ITERATIVE)
        q = cv2.projectPoints(o, rv, tv, K, d)[0].reshape(-1, 2)
        res.append(((q - p) ** 2).sum(1))
    return float(np.sqrt(np.concatenate(res).mean()))

def model_gap(box, K_a, d_a, K_b, d_b, step=20):
    """Mean and worst pixel difference between two camera models over the part of the image the board covered
    (box = x0, y0, x1, y1), after the best rotation between them. Outside that area neither model is held by data."""
    from scipy.optimize import least_squares
    px = np.array([(x, y) for y in np.arange(box[1], box[3], step) for x in np.arange(box[0], box[2], step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2)
    rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        R, _ = cv2.Rodrigues(w)
        return (cv2.projectPoints(rays @ R.T, np.zeros(3), np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def main(calib, folder, cols, rows, square):
    K, d = load_calib(calib)
    pattern = (cols, rows)
    obj = np.array([[j * square, i * square, 0] for i in range(rows) for j in range(cols)], np.float32)
    objs, imgs, size = [], [], None
    files = sorted(glob.glob(f"{folder}/*.png") + glob.glob(f"{folder}/*.jpg"))
    for f in files:
        g = cv2.imread(f, cv2.IMREAD_GRAYSCALE); size = (g.shape[1], g.shape[0])
        ok, c = cv2.findChessboardCorners(g, pattern, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        if not ok: continue
        c = cv2.cornerSubPix(g, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-4))
        objs.append(obj); imgs.append(c.reshape(-1, 2).astype(np.float32))
    print(f"{len(imgs)} of {len(files)} images with the board found")
    if len(imgs) < 3: print("need at least 3"); return
    rms_old = pnp_rms(objs, imgs, K, d)
    print(f"old calibration on the new images: RMS {rms_old:.3f} px (fx {K[0, 0]:.1f})")

    flags = (cv2.CALIB_USE_INTRINSIC_GUESS | cv2.CALIB_FIX_PRINCIPAL_POINT | cv2.CALIB_FIX_ASPECT_RATIO
             | cv2.CALIB_FIX_K1 | cv2.CALIB_FIX_K2 | cv2.CALIB_FIX_K3 | cv2.CALIB_FIX_TANGENT_DIST)
    rms_t, K_t, d_t, _, _ = cv2.calibrateCamera(objs, imgs, size, K.copy(), d.copy(), flags=flags)
    scale = (K_t[0, 0] / K[0, 0] - 1) * 100
    print(f"focal length only, everything else kept: fx {K_t[0, 0]:.1f} ({scale:+.2f} %), RMS {rms_t:.3f} px")
    print(f"a distance measured with the old calibration is off by about {-scale:+.2f} % of itself")

    if len(imgs) >= 10:
        rms_n, K_n, d_n, _, _ = cv2.calibrateCamera(objs, imgs, size, None, None)
        allp = np.vstack(imgs); box = [*allp.min(0), *allp.max(0)]
        mean_gap, worst_gap = model_gap(box, K_t, d_t.ravel(), K_n, d_n.ravel())
        pp = np.hypot(K_n[0, 2] - K[0, 2], K_n[1, 2] - K[1, 2])
        print(f"full recalibration on these images: fx {K_n[0, 0]:.1f}, principal point moved {pp:.1f} px, RMS {rms_n:.3f} px")
        print(f"full recalibration and focal-only refit differ by {mean_gap:.2f} px on average, {worst_gap:.2f} px at worst, where the board was")
        print("  under 0.15 px on average: the focal-only refit is enough.  more: the principal point or the distortion moved too; keep the full recalibration.")
    else:
        print("fewer than 10 images: no full recalibration to compare with. Take 15 to 20 and run again.")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), float(sys.argv[5]))
