"""Does a calibration taken at one distance hold at another? Calibrate from two folders of ChArUco images and compare.

    python distance_check.py calibration_images/ working_images/ [cols rows square_mm marker_mm dict]

The first folder holds the images you calibrated from, the second images of the same board at the distance the camera
works at (a dozen tilted views are enough). Defaults are our 10 x 7 board with 30 mm squares, 22 mm markers,
DICT_6X6_250. Prints, for each folder, the distances and the calibration it gives on its own; then how far the two
camera models are apart over the whole image, and the reprojection error of each calibration on the other folder's views.
"""
import sys, glob, numpy as np, cv2
from scipy.optimize import least_squares

def read_folder(folder, det, obj_all):
    views = []
    for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        cc, ci, _, _ = det.detectBoard(img)
        if ci is not None and len(ci) >= 6:
            views.append((obj_all[ci.ravel()], cc.reshape(-1, 2).astype(np.float32)))
    return views, (img.shape[1], img.shape[0])

def calibrate(views, size):
    rms, K, d, rvecs, tvecs = cv2.calibrateCamera([v[0] for v in views], [v[1] for v in views], size, None, None)
    return rms, K, d, np.array([np.linalg.norm(t) for t in tvecs])

def pnp_rms(views, K, d):
    res = []
    for o, p in views:
        ok, rv, tv = cv2.solvePnP(o, p, K, d)
        q = cv2.projectPoints(o, rv, tv, K, d)[0].reshape(-1, 2)
        res.append(((q - p) ** 2).sum(1))
    return float(np.sqrt(np.concatenate(res).mean()))

def model_gap(size, K_a, d_a, K_b, d_b, step=40):
    """Mean and worst pixel difference between two camera models over the whole image, after the best rotation between them."""
    px = np.array([(x, y) for y in np.arange(step / 2, size[1], step) for x in np.arange(step / 2, size[0], step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2); rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        return (cv2.projectPoints(rays, w, np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    return float(e.mean()), float(e.max())

def main(folder_a, folder_b, cols=10, rows=7, square=30.0, marker=22.0, dict_name="DICT_6X6_250"):
    board = cv2.aruco.CharucoBoard((cols, rows), square, marker, cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, dict_name)))
    det = cv2.aruco.CharucoDetector(board); obj_all = board.getChessboardCorners().astype(np.float32)
    A, size = read_folder(folder_a, det, obj_all); B, _ = read_folder(folder_b, det, obj_all)
    if len(A) < 6 or len(B) < 6: print(f"need at least 6 readable images in each folder, found {len(A)} and {len(B)}"); return
    ra, Ka, da, za = calibrate(A, size); rb, Kb, db, zb = calibrate(B, size)
    for name, n, rms, K, z in (("calibration folder", len(A), ra, Ka, za), ("working folder", len(B), rb, Kb, zb)):
        print(f"{name}: {n} images, board corner {z.min():.0f} to {z.max():.0f} mm away, RMS {rms:.3f} px, fx {K[0,0]:.1f} fy {K[1,1]:.1f}, c ({K[0,2]:.1f}, {K[1,2]:.1f})")
    mean, worst = model_gap(size, Ka, da, Kb, db)
    print(f"the two camera models differ by {mean:.2f} px on average and {worst:.2f} px at the worst pixel, after the best rotation between them")
    print(f"focal length from the working folder over the calibration folder: {Kb[0,0] / Ka[0,0] * 100 - 100:+.2f} %")
    ab, ba = pnp_rms(B, Ka, da), pnp_rms(A, Kb, db)
    print(f"calibration from the calibration folder, applied to the working folder: RMS {ab:.3f} px (that folder's own calibration: {rb:.3f})")
    print(f"calibration from the working folder, applied to the calibration folder: RMS {ba:.3f} px (that folder's own calibration: {ra:.3f})")
    if ab <= 1.1 * rb: print("the calibration you have explains the working-distance views as well as a calibration from them would: keep it")
    else: print("the calibration you have fits the working-distance views worse than their own calibration: recalibrate, with the board nearer and tilted")
    if abs(Kb[0, 0] / Ka[0, 0] - 1) > 0.005 and ab <= 1.1 * rb:
        print("the focal lengths differ by over 0.5 % while both fit: the focus was probably changed between the folders; calibrate at the working focus")
    print("the folder whose squares cover more pixels usually gives the better model; the gap above says how far the other one is from it")

if __name__ == "__main__":
    a, b, *rest = sys.argv[1:]
    main(a, b, *([int(rest[0]), int(rest[1]), float(rest[2]), float(rest[3])] + rest[4:5] if rest else []))
