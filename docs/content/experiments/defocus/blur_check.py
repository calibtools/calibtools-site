"""How blurred is the board in your images, and which reader still finds it?

    python blur_check.py images/ cols rows [square_mm marker_mm dict]

cols and rows count the squares of the board (10 7 for ours). With the last three arguments the folder is read as a
ChArUco board as well (DICT_6X6_250 for ours); without them only the checkerboard readers run. For each image it prints
which readers found the board, the square size in pixels and the width of the black-to-white edges, measured between
neighboring corners: the 10 to 90 % rise in pixels and the Gaussian sigma that gives it. Then a summary against the
thresholds we measured on rendered boards.
"""
import sys, glob, warnings, numpy as np, cv2
from scipy.optimize import curve_fit
from scipy.special import erf
warnings.simplefilter("ignore")                # curve_fit warns about the covariance on perfect fits

def edge_segments(corners, pattern, rim):
    """Pairs of neighboring corners whose joining segment lies on a black-to-white edge. Inner edges on a checkerboard;
    on a ChArUco board the white squares hold markers, so the rim of the board is used, one square outward from the
    outer corners, where black squares meet the white margin."""
    c = corners.reshape(pattern[1], pattern[0], 2)
    if not rim:
        return [(c[r, k], c[r, k + 1]) for r in range(pattern[1]) for k in range(pattern[0] - 1)]
    top, bottom = 2 * c[0] - c[1], 2 * c[-1] - c[-2]; left, right = 2 * c[:, 0] - c[:, 1], 2 * c[:, -1] - c[:, -2]
    return [(line[k], line[k + 1]) for line in (top, bottom, left, right) for k in range(len(line) - 1)]

def edge_width(img, corners, pattern, rim=False, half=14):
    """Median 10-90 % rise width of the black-to-white edges, in pixels, from an error-function fit across each edge."""
    s = np.arange(-half, half + 0.5, 0.5); widths = []
    for a, b in edge_segments(corners, pattern, rim):
        mid = (a + b) / 2; d = b - a; d /= np.linalg.norm(d); nrm = np.array([-d[1], d[0]])
        xy = mid[None, :] + s[:, None] * nrm[None, :]
        prof = cv2.remap(img.astype(np.float32), xy[:, 0].astype(np.float32).reshape(-1, 1), xy[:, 1].astype(np.float32).reshape(-1, 1), cv2.INTER_LINEAR).ravel()
        try:
            p, _ = curve_fit(lambda x, lo, hi, x0, sg: lo + (hi - lo) * 0.5 * (1 + erf((x - x0) / (abs(sg) * np.sqrt(2)))),
                             s, prof, p0=(prof.min(), prof.max(), 0.0, 2.0), maxfev=2000)
        except RuntimeError:
            continue
        if abs(p[1] - p[0]) > 60 and abs(p[2]) < half * 0.6: widths.append(2.563 * abs(p[3]))
    return float(np.median(widths)) if widths else float("nan"), len(widths)

def square_px(corners, pattern):
    c = corners.reshape(pattern[1], pattern[0], 2)
    return float(np.median(np.linalg.norm(np.diff(c, axis=1), axis=2)))

def main(folder, cols, rows, square=None, marker=None, dict_name=None):
    pattern = (cols - 1, rows - 1)
    det = None
    if dict_name:
        board = cv2.aruco.CharucoBoard((cols, rows), square, marker, cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, dict_name)))
        det = cv2.aruco.CharucoDetector(board); n_all = (cols - 1) * (rows - 1)
    files = sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg"))
    rows_out = []
    for f in files:
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        ok_sb, c_sb = cv2.findChessboardCornersSB(img, pattern, cv2.CALIB_CB_NORMALIZE_IMAGE | cv2.CALIB_CB_EXHAUSTIVE | cv2.CALIB_CB_ACCURACY)
        ok_old, c_old = cv2.findChessboardCorners(img, pattern, cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE)
        n_ch = 0
        if det is not None:
            cc, ci, _, _ = det.detectBoard(img)
            n_ch = 0 if ci is None else len(ci)
        full = c_sb if ok_sb else (c_old if ok_old else None)
        readers = ", ".join([s for s, ok in (("SB", ok_sb), ("legacy", ok_old), (f"ChArUco {n_ch}/{n_all}" if det is not None else "", n_ch >= 6)) if ok and s])
        if full is None and det is not None and n_ch == n_all and ci is not None and np.array_equal(ci.ravel(), np.arange(n_all)):
            full = cc
        if full is None:
            print(f"{f}: no reader found the whole board" + (f" (ChArUco {n_ch} corners)" if det is not None else "")); rows_out.append((f, readers, None, None)); continue
        full = full.reshape(-1, 2).astype(np.float32)
        sq = square_px(full, pattern); w, n = edge_width(img, full, pattern, rim=dict_name is not None)
        rows_out.append((f, readers, sq, w))
        print(f"{f}: {readers or 'nothing'}; square {sq:.0f} px; edge 10-90 % width {w:.1f} px (sigma {w / 2.563:.1f} px) from {n} edges")
    good = [r for r in rows_out if r[3] is not None and np.isfinite(r[3])]
    if not good: print("no image gave an edge width; the board was not found whole in any of them"); return
    sq = np.median([r[2] for r in good]); w = np.median([r[3] for r in good])
    disc = 4 * np.sqrt(max((w / 2.563) ** 2 - 0.8 ** 2, 0.0))             # a disc of diameter d has the spread of a Gaussian of d/4
    n_sb = sum(1 for r in rows_out if "SB" in r[1]); n_old = sum(1 for r in rows_out if "legacy" in r[1])
    print(f"\n{len(good)} of {len(files)} images measured: squares {sq:.0f} px, edge width {w:.1f} px, a defocus disc of about {disc:.0f} px, {disc / sq * 100:.0f} % of a square")
    if det is not None:
        bit = marker / square * sq / (int(dict_name.split("_")[1][0]) + 2); n_ch = sum(1 for r in rows_out if "ChArUco" in r[1])
        print(f"markers {marker / square * sq:.0f} px, {bit:.1f} px per bit; the disc is {disc / bit:.1f} bits wide")
        print(f"ChArUco reader: {n_ch} of {len(files)} images. On rendered boards it read nearly every view with the disc under 1.4 bits, lost most by 2 and all by 2.7")
        if n_ch < len(files) and (n_sb or n_old):
            print("the checkerboard readers see this board but the markers pull their corners 0.3 to 1 px: do not calibrate a ChArUco board from them")
    else:
        print(f"findChessboardCornersSB: {n_sb} of {len(files)} images; findChessboardCorners: {n_old} of {len(files)}")
        print("on rendered boards SB read every view and calibrated within 0.7 px up to a disc of half a square, and read none at 40 px; the legacy reader degraded past a third of a square")
    if disc / sq > 0.5: print("the disc is wider than half a square: stop down, move the board nearer the focus, or use a larger board; do not refocus the camera to fix it")
    elif det is not None and disc / bit > 1.4: print("too blurred for the marker reader and not for a checkerboard: stop down, bring the board nearer the focus, or calibrate with a checkerboard of the same size")
    else: print("the blur is within what the readers tolerated in our test")

if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0], int(a[1]), int(a[2]), *([float(a[3]), float(a[4]), a[5]] if len(a) > 5 else []))
