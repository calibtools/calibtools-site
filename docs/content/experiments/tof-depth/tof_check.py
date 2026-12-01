"""Reader functions of the ToF guide: where a flat ChArUco board is from the amplitude image, and how far the depth channel is from it."""
import cv2
import numpy as np

def to8(amp16, lo=1, hi=99):
    """Map the lo..hi percentile range of a 16-bit amplitude frame to 0..255."""
    a, b = np.percentile(amp16, [lo, hi])
    return np.clip((amp16.astype(np.float32) - a) * 255 / max(b - a, 1), 0, 255).astype(np.uint8)

def calibrate_amplitude(frames16, board, detector, min_corners=8):
    """Intrinsics from a list of 16-bit amplitude frames of a ChArUco board. Returns RMS, K, dist and the views used."""
    obj_all = board.getChessboardCorners()
    obj_points, img_points = [], []
    for amp16 in frames16:
        corners, ids, _, _ = detector.detectBoard(to8(amp16))
        if ids is None or len(ids) < min_corners:
            continue
        obj_points.append(obj_all[ids.ravel()]); img_points.append(corners)
    rms, K, dist, _, _ = cv2.calibrateCamera(obj_points, img_points, frames16[0].shape[::-1], None, None)
    return rms, K, dist, len(obj_points)

def pixel_rays(K, dist, shape):
    """Unit ray of every pixel through the calibrated model, shape (h * w, 3)."""
    h, w = shape
    uv = np.indices((h, w))[::-1].reshape(2, -1).T.astype(np.float64).reshape(-1, 1, 2)
    n = cv2.undistortPoints(uv, K, dist).reshape(-1, 2)
    rays = np.hstack([n, np.ones((len(n), 1))])
    return rays / np.linalg.norm(rays, axis=1, keepdims=True)

def depth_check(amp16, depth_mm, detector, board, border_mm, K, dist, min_corners=8):
    """Median depth error (mm) on the white areas of a flat board. depth_mm is the radial distance per pixel.
    Returns None when the board is not found."""
    corners, ids, _, _ = detector.detectBoard(to8(amp16))
    if ids is None or len(ids) < min_corners:
        return None
    obj = board.getChessboardCorners()[ids.ravel()]
    ok, rvec, tvec = cv2.solvePnP(obj, corners, K, dist)
    n = cv2.Rodrigues(rvec)[0][:, 2]                               # board normal in camera coordinates
    h, w = depth_mm.shape
    rays = pixel_rays(K, dist, (h, w))
    expected = ((n @ tvec.ravel()) / (rays @ n)).reshape(h, w)     # radial distance to the board plane

    # board outline with its white border, projected with the pose and shrunk by 6 px
    cols, rows = board.getChessboardSize(); s = board.getSquareLength(); B = border_mm
    outline = np.array([[-B, -B, 0], [cols * s + B, -B, 0], [cols * s + B, rows * s + B, 0], [-B, rows * s + B, 0]])
    proj, _ = cv2.projectPoints(outline, rvec, tvec, K, dist)
    mask = np.zeros((h, w), np.uint8)
    cv2.fillConvexPoly(mask, cv2.convexHull(proj.astype(np.float32)).astype(np.int32), 1)
    mask = cv2.erode(mask, np.ones((13, 13), np.uint8)).astype(bool)
    white = mask & (amp16 > np.percentile(amp16[mask], 60))

    err = depth_mm - expected
    med = float(np.median(err[white]))
    return dict(distance_mm=float(np.median(expected[white])), error_mm=med,
                noise_mm=float(1.4826 * np.median(np.abs(err[white] - med))), pixels=int(white.sum()),
                rvec=rvec, tvec=tvec, white=white, whole=mask, expected=expected)

def apply_table(depth_mm, table):
    """Subtract the error measured at each distance. table: rows of (reported distance mm, depth error mm), ascending.
    Outside the table np.interp holds the end values: do not use the result there."""
    table = np.asarray(table, np.float64)
    return depth_mm - np.interp(depth_mm, table[:, 0], table[:, 1])

def to_points(depth_mm, K, dist, depth_is_z=False):
    """Point cloud (h, w, 3) in mm. depth_is_z=True when the SDK reports Z along the optical axis, not the radial distance."""
    rays = pixel_rays(K, dist, depth_mm.shape)
    if depth_is_z:
        rays = rays / rays[:, 2:3]
    return (rays * depth_mm.reshape(-1, 1)).reshape(*depth_mm.shape, 3)
