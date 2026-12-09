"""Reader functions of the line-scan guide: the along-line model from a strip, the full model from a scanned
checkerboard, and a metric image. u is the pixel along the line, v the line number."""
import cv2
import numpy as np
from scipy.optimize import least_squares

def strip_centers(profile):
    """Centers (px) of the dark lines in the averaged profile of a static strip. Edges are mid-level crossings
    with hysteresis: a crossing counts once the profile has gone 20 % of the contrast past the mid level."""
    lo, hi = np.percentile(profile, [5, 95])
    s = profile - 0.5 * (lo + hi); band = 0.2 * (hi - lo)
    edges, bright = [], s[0] > 0
    for j in range(1, s.size):
        if bright and s[j] < -band or not bright and s[j] > band:
            k = j - 1
            while k > 0 and np.sign(s[k]) == np.sign(s[j]):
                k -= 1                                    # back up to the crossing itself
            edges.append(k + s[k] / (s[k] - s[k + 1]))
            bright = not bright
    edges = np.array(edges[1:] if s[0] < 0 else edges)    # a profile that starts inside a dark line: drop its exit
    edges = edges[: edges.size // 2 * 2]
    return 0.5 * (edges[0::2] + edges[1::2])

def along_line(p, u, n, f0):
    """Pixel u -> mm along the line: 1D distortion (k1, k2), then a 1D projective term c (keystone)."""
    a, c, k1, k2 = p[:4]
    w = (u - n / 2) / f0
    w = w * (1 + k1 * w**2 + k2 * w**4)
    return a * w / (1 + c * w)

def fit_strip(centers, pitch_mm, n, f0, terms="full"):
    """terms: 'linear' (one scale), 'projective' (scale and keystone) or 'full' (with k1, k2)."""
    x_mm = np.arange(centers.size) * pitch_mm
    free = {"linear": [0], "projective": [0, 1], "full": [0, 1, 2, 3]}[terms]
    def model(q):
        p = np.zeros(4); p[free] = q[:-1]
        return along_line(p, centers, n, f0) + q[-1]
    start = [(x_mm[-1] - x_mm[0]) / (centers[-1] - centers[0]) * f0] + [0.0] * (len(free) - 1) + [0.0]
    fit = least_squares(lambda q: model(q) - x_mm, start, x_scale="jac")
    p = np.zeros(4); p[free] = fit.x[:-1]
    return dict(p=p, offset=fit.x[-1], residual_mm=model(fit.x) - x_mm, mm_per_px=p[0] / f0)

def to_board(p, u, v, n, f0):
    """Pixel (u, v) -> board mm. p = a, c, k1, k2, beta, gamma, mm per line, x0, y0;
    beta and gamma are the directions of the line and of the motion on the board."""
    s = along_line(p, u, n, f0)
    beta, gamma, p_mm, x0, y0 = p[4:]
    return (s * np.cos(beta) + p_mm * v * np.cos(gamma) + x0,
            s * np.sin(beta) + p_mm * v * np.sin(gamma) + y0)

def fit_scan(u, v, bx, by, n, f0, fixed_mm_per_line=None):
    """The nine-parameter model from corners (u, v) and their board coordinates (bx, by) in mm."""
    M = np.linalg.lstsq(np.stack([u, v, np.ones_like(u)], 1), np.stack([bx, by], 1), rcond=None)[0]
    p0 = np.array([np.hypot(*M[0]) * f0, 0, 0, 0, np.arctan2(M[0, 1], M[0, 0]),
                   np.arctan2(M[1, 1], M[1, 0]), np.hypot(*M[1]), M[2, 0], M[2, 1]])
    def full(q):
        return q if fixed_mm_per_line is None else np.r_[q[:6], fixed_mm_per_line, q[6:]]
    def resid(q):
        X, Y = to_board(full(q), u, v, n, f0)
        return np.concatenate([X - bx, Y - by])
    q0 = p0 if fixed_mm_per_line is None else np.delete(p0, 6)
    p = full(least_squares(resid, q0, x_scale="jac").x)
    r = np.hypot(*resid(p if fixed_mm_per_line is None else np.delete(p, 6)).reshape(2, -1))
    return dict(p=p, mm_per_px=p[0] / f0, mm_per_line=p[6], residual_mm=r,
                skew_deg=float(np.degrees(p[4] - p[5]) % 180 - 90))      # 0 when the line is square to the motion

def to_pixel(p, X, Y, n, f0):
    """Board mm -> pixel (u, v): to_board inverted."""
    a, c, k1, k2, beta, gamma, p_mm, x0, y0 = p
    A = np.array([[np.cos(beta), np.cos(gamma)], [np.sin(beta), np.sin(gamma)]])
    s, travel = np.linalg.solve(A, np.stack([np.ravel(X) - x0, np.ravel(Y) - y0]))
    w_hat = s / (a - c * s)                               # undo the 1D projective term
    w = w_hat.copy()
    for _ in range(10):                                   # undo the 1D distortion
        w = w_hat / (1 + k1 * w**2 + k2 * w**4)
    return (w * f0 + n / 2).reshape(np.shape(X)), (travel / p_mm).reshape(np.shape(X))

def rectify(scan, p, f0, grid_mm):
    """The scan resampled to square pixels of grid_mm, with the motion axis vertical."""
    rows, n = scan.shape
    gamma = p[5]
    e_m = np.array([np.cos(gamma), np.sin(gamma)]); e_a = np.array([e_m[1], -e_m[0]])
    cu, cv_ = np.meshgrid([0.0, n - 1.0], [0.0, rows - 1.0])
    XY = np.column_stack(to_board(p, cu.ravel(), cv_.ravel(), n, f0))
    pa, pm = XY @ e_a, XY @ e_m
    W, H = int((pa.max() - pa.min()) / grid_mm), int((pm.max() - pm.min()) / grid_mm)
    j, i = np.meshgrid(np.arange(W), np.arange(H))
    Xo, Yo = pa.min() + j * grid_mm, pm.min() + i * grid_mm
    mu, mv = to_pixel(p, Xo * e_a[0] + Yo * e_m[0], Xo * e_a[1] + Yo * e_m[1], n, f0)
    return cv2.remap(scan, mu.astype(np.float32), mv.astype(np.float32), cv2.INTER_LINEAR, borderValue=0)

if __name__ == "__main__":
    F0 = 35.0 / 0.007                 # nominal focal length in pixels: lens focal length / pixel pitch
    PITCH_MM = 4.0                    # pitch of the strip's dark lines
    CORNERS, SQUARE_MM = (16, 12), 20.0

    strip = cv2.imread("strip_static.png", cv2.IMREAD_UNCHANGED).astype(np.float64)
    profile, n = strip.mean(axis=0), strip.shape[1]          # average the lines of a static capture
    centers = strip_centers(profile)
    fit = fit_strip(centers, PITCH_MM, n, F0)
    spacing = np.diff(centers)
    print(f"strip: {centers.size} lines, {fit['mm_per_px']:.5f} mm/px at center, keystone c {fit['p'][1]:+.4f},"
          f" residual RMS {np.sqrt((fit['residual_mm']**2).mean()):.4f} mm")
    print(f"       pixels per pitch: {spacing[:5].mean():.1f} at one end, {spacing[-5:].mean():.1f} at the other")

    scan = cv2.imread("scan.png", cv2.IMREAD_GRAYSCALE)
    ok, pts = cv2.findChessboardCornersSB(scan, CORNERS, flags=0)
    assert ok, "board not found"
    u, v = pts.reshape(-1, 2).T.astype(np.float64)
    gx, gy = np.meshgrid(np.arange(1, CORNERS[0] + 1), np.arange(1, CORNERS[1] + 1))
    m = fit_scan(u, v, gx.ravel() * SQUARE_MM, gy.ravel() * SQUARE_MM, scan.shape[1], F0)
    print(f"scan:  {u.size} corners, RMS {np.sqrt((m['residual_mm']**2).mean()):.4f} mm, largest {m['residual_mm'].max():.4f} mm")
    print(f"       {m['mm_per_px']:.5f} mm/px at center, {m['mm_per_line']:.5f} mm per line, line skewed {m['skew_deg']:+.2f} deg")
    np.save("linescan_model.npy", m["p"])

    metric = rectify(scan, m["p"], F0, grid_mm=0.1)
    cv2.imwrite("scan_metric.png", metric)
    ok, q = cv2.findChessboardCornersSB(metric, CORNERS, flags=0)
    g = q.reshape(CORNERS[1], CORNERS[0], 2)
    dx = np.linalg.norm(np.diff(g, axis=1), axis=2) * 0.1
    dy = np.linalg.norm(np.diff(g, axis=0), axis=2) * 0.1
    ex, ey = g[0, -1] - g[0, 0], g[-1, 0] - g[0, 0]
    angle = np.degrees(np.arccos(ex @ ey / np.linalg.norm(ex) / np.linalg.norm(ey)))
    print(f"metric image {metric.shape[1]} x {metric.shape[0]} px: squares {dx.mean():.3f} mm across (spread {dx.std():.3f}),"
          f" {dy.mean():.3f} mm along the motion (spread {dy.std():.3f}), board axes at {angle:.2f} deg")
