"""Reader functions of the thermal guide: stretch a radiometric frame, find a checkerboard or a dot grid on it."""
import cv2
import numpy as np

def stretch(frame, lo=1, hi=99):
    """Map the lo..hi percentile range of a frame of any bit depth to 0..255."""
    a, b = np.percentile(frame, [lo, hi])
    return np.clip((frame.astype(np.float32) - a) * 255.0 / max(b - a, 1), 0, 255).astype(np.uint8)

def find_checkerboard(img8, pattern):
    """Inner corners (N, 2) in pixels of img8, or None. The search runs on the image enlarged two times."""
    big = cv2.resize(img8, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    ok, corners = cv2.findChessboardCornersSB(big, pattern, flags=0)       # no CALIB_CB_NORMALIZE_IMAGE
    return (corners.reshape(-1, 2) - 0.5) / 2 if ok else None

def find_dots(img8, pattern, warm_dots=False):
    """Dot centers (N, 2) of a symmetric grid, or None. Cool dots by default."""
    p = cv2.SimpleBlobDetector_Params()
    p.filterByArea = True; p.minArea = 20; p.maxArea = 20000
    p.filterByCircularity = False; p.filterByConvexity = False; p.filterByInertia = False
    p.minThreshold = 20; p.maxThreshold = 240; p.thresholdStep = 20
    p.blobColor = 255 if warm_dots else 0
    smooth = cv2.GaussianBlur(img8, (0, 0), 1.0)
    ok, centers = cv2.findCirclesGrid(smooth, pattern, flags=cv2.CALIB_CB_SYMMETRIC_GRID,
                                      blobDetector=cv2.SimpleBlobDetector_create(p))
    return centers.reshape(-1, 2) if ok else None

def pattern_contrast(img8, points):
    """95th minus 5th percentile of the gray levels inside the found pattern."""
    x0, y0 = np.floor(points.min(axis=0)).astype(int); x1, y1 = np.ceil(points.max(axis=0)).astype(int)
    roi = img8[max(y0, 0):y1, max(x0, 0):x1]
    return float(np.percentile(roi, 95) - np.percentile(roi, 5))
