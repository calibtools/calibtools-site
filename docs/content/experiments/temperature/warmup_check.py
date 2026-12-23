"""Is the camera still warming up? Watch a fixed checkerboard with a fixed camera and track the image scale and shift.

    python warmup_check.py frames/ 10 7 [minutes_per_frame]

frames/ holds images taken in order (sorted by file name) while neither the camera nor the board moved; 10 7 are the
inner corners per row and column. For every frame the corners are compared with the first frame by a scale about the
image center and a shift. A growing scale is the focal length in pixels growing (or the board moving, which it must
not); a shift is the principal point moving (or the camera turning). Prints the curve and when it settled.
"""
import sys, glob, numpy as np, cv2

def corners(path, pattern):
    g = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    ok, c = cv2.findChessboardCorners(g, pattern, flags=cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
    if not ok: return None, g.shape
    c = cv2.cornerSubPix(g, c, (11, 11), (-1, -1), (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-4))
    return c.reshape(-1, 2).astype(np.float64), g.shape

def scale_and_shift(p0, p, center):
    """Least squares for p = s (p0 - center) + center + d: returns s - 1 in ppm, d in px, residual RMS in px."""
    q0 = p0 - center; q = p - center
    A = np.zeros((2 * len(p), 3)); b = q.ravel()
    A[0::2, 0] = q0[:, 0]; A[1::2, 0] = q0[:, 1]; A[0::2, 1] = 1; A[1::2, 2] = 1
    x, *_ = np.linalg.lstsq(A, b, rcond=None)
    res = (A @ x - b).reshape(-1, 2)
    return (x[0] - 1) * 1e6, x[1:], float(np.sqrt((res ** 2).sum(1).mean()))

def main(folder, cols, rows, minutes=1.0):
    pattern = (cols, rows)
    files = sorted(glob.glob(f"{folder}/*.png") + glob.glob(f"{folder}/*.jpg"))
    p0, shape = corners(files[0], pattern)
    if p0 is None: print("board not found in the first frame"); return
    center = np.array([shape[1] / 2, shape[0] / 2])
    radius = np.hypot(*center)
    rows_out = []
    for i, f in enumerate(files):
        p, _ = corners(f, pattern)
        if p is None: continue
        ppm, d, res = scale_and_shift(p0, p, center)
        rows_out.append((i * minutes, ppm, d[0], d[1], res))
    print(f"{len(rows_out)} of {len(files)} frames with the board found; scale and shift against the first frame")
    print("  min   scale ppm   shift x px   shift y px   fit RMS px")
    for t, ppm, dx, dy, res in rows_out[::max(1, len(rows_out) // 12)]:
        print(f"{t:5.0f}   {ppm:+9.0f}   {dx:+10.2f}   {dy:+10.2f}   {res:9.3f}")
    final = np.mean([r[1] for r in rows_out[-5:]]); shift_final = np.mean([[r[2], r[3]] for r in rows_out[-5:]], 0)
    steps = np.diff([r[1] for r in rows_out])
    noise = float(1.4826 * np.median(np.abs(steps - np.median(steps))) / np.sqrt(2))     # frame-to-frame scatter, robust to the drift itself
    total = final - rows_out[0][1]
    print(f"\nover the run the scale changed by {total:+.0f} ppm ({total / 1e4:+.3f} %), the image shifted by ({shift_final[0]:+.2f}, {shift_final[1]:+.2f}) px")
    print(f"frame-to-frame scatter of the scale: {noise:.0f} ppm; a change under about three times that is not resolved")
    if abs(total) > 3 * max(noise, 1):
        settled = next((t for t, ppm, *_ in rows_out if all(abs(ppm2 - final) < 0.1 * abs(total) for t2, ppm2, *_ in rows_out if t2 >= t)), None)
        print(f"the scale was within 10 % of its final value from {settled:.0f} min on; calibrate after that, or after the same warm-up")
        print(f"a calibration taken at 0 min measures distances {-total / 1e4:+.3f} % off at the end, and is {abs(total) * 1e-6 * radius:.2f} px off at the image corner")
    else:
        print("no scale change beyond the scatter: the focal length held over this run")
    if np.hypot(*shift_final) > 0.3:
        print(f"the {np.hypot(*shift_final):.2f} px shift is a principal point move or a camera turn; either one moves every measured point sideways")

if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), float(sys.argv[4]) if len(sys.argv) > 4 else 1.0)
