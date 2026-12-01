"""A simulated line-scan camera over a conveyor: 4096 pixels of 7 um behind a 35 mm lens, 490 mm above the belt.
The lens has barrel distortion, the sensor is tilted 3 degrees about the motion axis (keystone) and the line is
skewed 1.5 degrees from square to the motion. The encoder gives one line per 0.1 mm. numpy, scipy and OpenCV only."""
import numpy as np, cv2
from scipy.ndimage import gaussian_filter1d
N_PX, F_PX, CU = 4096, 35.0 / 0.007, 4096 / 2 + 12.0
H_MM, TILT, SKEW = 490.0, np.radians(3.0), np.radians(1.5)
K1, K2 = -0.08, 0.02
P_MM = 0.1                                   # travel per line
SQUARE, COLS, ROWS, MARGIN = 20.0, 17, 13, 20.0      # checkerboard: squares across, down; white margin, mm
CORNERS = (COLS - 1, ROWS - 1)
BELT, BLACK, WHITE = 0.30, 0.06, 0.90

def _undistort(wd):
    """Observed (distorted) coordinate -> ideal one. The lens model is w_d = w (1 + K1 w^2 + K2 w^4)."""
    w = wd.copy()
    for _ in range(12): w = wd / (1 + K1 * w**2 + K2 * w**4)
    return w

def along_line_mm(u, height=0.0):
    """Where pixel u of the line looks, in mm along the line on a surface `height` above the belt."""
    w = _undistort((np.asarray(u, np.float64) - CU) / F_PX); t = np.tan(TILT)
    return (H_MM - height) * (w + t) / (1 - w * t)

def mm_per_px_center(height=0.0):
    return float((along_line_mm(N_PX / 2 + 0.5, height) - along_line_mm(N_PX / 2 - 0.5, height)))

def belt_point(u, travel_mm, height=0.0):
    """Belt coordinates (x across, y along the motion) seen by pixel u when the belt has moved travel_mm."""
    s = along_line_mm(u, height)
    return s * np.cos(SKEW), s * np.sin(SKEW) + travel_mm

def board_coords(x, y, angle_deg, origin):
    a = np.radians(angle_deg); dx, dy = x - origin[0], y - origin[1]
    return dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)

def checker(bx, by):
    """Reflectance at board coordinates; the pattern starts at (0, 0), with a white margin, on a darker belt."""
    w, h = COLS * SQUARE, ROWS * SQUARE
    inside = (bx >= 0) & (bx < w) & (by >= 0) & (by < h)
    on_board = (bx >= -MARGIN) & (bx < w + MARGIN) & (by >= -MARGIN) & (by < h + MARGIN)
    dark = ((np.floor(bx / SQUARE) + np.floor(by / SQUARE)) % 2 == 0)
    return np.where(inside, np.where(dark, BLACK, WHITE), np.where(on_board, WHITE, BELT))

def default_origin(angle_deg):
    """Board placed so that it is centred in the field and starts a little after the first line."""
    lo, hi = along_line_mm(0.0), along_line_mm(N_PX - 1.0)
    a = np.radians(angle_deg); cx = (lo + hi) / 2 * np.cos(SKEW); w, h = COLS * SQUARE, ROWS * SQUARE
    centre = np.array([cx, 0.0]); half = np.array([w / 2 * np.cos(a) - h / 2 * np.sin(a), w / 2 * np.sin(a) + h / 2 * np.cos(a)])
    o = centre - half
    corners = [o + np.array([i * np.cos(a) - j * np.sin(a), i * np.sin(a) + j * np.cos(a)]) for i in (-MARGIN, w + MARGIN) for j in (-MARGIN, h + MARGIN)]
    o[1] += 25.0 - min(c[1] for c in corners)
    return o

def scan(rng, p_mm=P_MM, angle_deg=4.0, height=0.0, ripple=0.0, ripple_period_mm=50.0, jitter_lines=0.0, blur=0.8, noise=2.0, lines=None, origin=None):
    """A scanned checkerboard as uint8 (lines x 4096). ripple: relative speed variation with lines on a timer;
    jitter_lines: random displacement of every line. Returns the image and the true (u, v) of the inner corners."""
    origin = default_origin(angle_deg) if origin is None else origin
    span = (ROWS * SQUARE + COLS * SQUARE * abs(np.sin(np.radians(angle_deg))) + 2 * MARGIN + 60.0)
    lines = int(span / p_mm) if lines is None else lines
    v = np.arange(lines, dtype=np.float64)
    travel = p_mm * v + ripple * ripple_period_mm / (2 * np.pi) * np.sin(2 * np.pi * p_mm * v / ripple_period_mm)
    if jitter_lines: travel = travel + rng.normal(0, jitter_lines * p_mm, lines)
    img = np.zeros((lines, N_PX), np.float32); u = np.arange(N_PX, dtype=np.float64)
    for du in (-1 / 3, 0.0, 1 / 3):
        s = along_line_mm(u + du, height); xs, ys = s * np.cos(SKEW), s * np.sin(SKEW)
        for dv in (-1 / 3, 0.0, 1 / 3):
            for i0 in range(0, lines, 512):
                t = travel[i0:i0 + 512, None] + dv * p_mm
                bx, by = board_coords(xs[None, :], ys[None, :] + t, angle_deg, origin)
                img[i0:i0 + 512] += checker(bx, by)
    img /= 9
    img *= (1 - 0.15 * ((u - N_PX / 2) / (N_PX / 2)) ** 2)[None, :].astype(np.float32)
    img = gaussian_filter1d(img, blur, axis=1) * 235 + rng.normal(0, noise, img.shape).astype(np.float32)
    return np.clip(np.rint(img), 0, 255).astype(np.uint8), true_corners(p_mm, angle_deg, origin, height, travel)

def true_corners(p_mm, angle_deg, origin, height, travel):
    """True (u, v) of the inner corners, row by row, found by inverting the model numerically."""
    a = np.radians(angle_deg); out = []
    ug = np.linspace(0, N_PX - 1, 8192); sg = along_line_mm(ug, height)
    for j in range(1, ROWS):
        for i in range(1, COLS):
            x = origin[0] + i * SQUARE * np.cos(a) - j * SQUARE * np.sin(a); y = origin[1] + i * SQUARE * np.sin(a) + j * SQUARE * np.cos(a)
            s = x / np.cos(SKEW); u = np.interp(s, sg, ug); t = y - s * np.sin(SKEW)
            out.append((u, np.interp(t, travel, np.arange(len(travel)))))
    return np.array(out)

def strip_profile(rng, pitch=4.0, width=1.0, angle_deg=0.0, frames=300, blur=0.8, noise=2.0):
    """The average of `frames` lines of a static glass strip with dark lines `width` mm wide every `pitch` mm,
    laid along the scan line (or at angle_deg to it). Returns the profile and the number of the first whole line."""
    u = np.arange(N_PX, dtype=np.float64); prof = np.zeros(N_PX)
    for du in np.linspace(-0.45, 0.45, 9):
        s = along_line_mm(u + du) / np.cos(np.radians(angle_deg))          # position along the strip
        prof += np.where(np.mod(s + 1000.0, pitch) < width, BLACK, WHITE)
    prof = prof / 9 * (1 - 0.15 * ((u - N_PX / 2) / (N_PX / 2)) ** 2)
    prof = gaussian_filter1d(prof, blur) * 235 + rng.normal(0, noise / np.sqrt(frames), N_PX)
    return prof

def strip_truth_mm(centers_px, angle_deg=0.0):
    """True position along the strip of a pixel coordinate."""
    return along_line_mm(centers_px) / np.cos(np.radians(angle_deg))
