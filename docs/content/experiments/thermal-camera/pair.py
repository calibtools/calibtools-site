"""Reader functions of the thermal guide: the transform from a thermal camera to a visible one, and a thermal pixel put on the visible image."""
import cv2
import numpy as np

def solve_pair(obj_points, pts_thermal, pts_visible, size_thermal, size_visible):
    """obj_points: list of (N, 3) float32 board points; pts_*: lists of (N, 1, 2) float32 detections of the same views."""
    _, K_t, d_t, _, _ = cv2.calibrateCamera(obj_points, pts_thermal, size_thermal, None, None)
    _, K_v, d_v, _, _ = cv2.calibrateCamera(obj_points, pts_visible, size_visible, None, None)
    rms, _, _, _, _, R, T, _, _ = cv2.stereoCalibrate(
        obj_points, pts_thermal, pts_visible, K_t, d_t, K_v, d_v, size_thermal,
        flags=cv2.CALIB_FIX_INTRINSIC,
        criteria=(cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 100, 1e-6))
    return dict(rms=rms, K_t=K_t, d_t=d_t, K_v=K_v, d_v=d_v, R=R, T=T.ravel())        # x_visible = R @ x_thermal + T

def to_visible(pixels_thermal, depth_mm, c):
    """Where thermal pixels (N, 2) land on the visible image for a scene depth_mm from the thermal camera."""
    n = cv2.undistortPoints(np.asarray(pixels_thermal, np.float64).reshape(-1, 1, 2), c["K_t"], c["d_t"]).reshape(-1, 2)
    X = np.hstack([n, np.ones((len(n), 1))]) * depth_mm
    return cv2.projectPoints(X, cv2.Rodrigues(c["R"])[0], c["T"], c["K_v"], c["d_v"])[0].reshape(-1, 2)
