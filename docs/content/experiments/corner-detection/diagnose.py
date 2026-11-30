"""What does the detector see in one image? Run: python diagnose.py frame.png
Edit the four board lines to match your print. Needs opencv-python 4.8 or later and numpy."""
import sys
import cv2
import numpy as np

COLS, ROWS = 10, 7                 # squares across, squares down
SQUARE, MARKER = 25.0, 18.0        # mm
DICTIONARY = cv2.aruco.DICT_6X6_250

def report(gray):
    d = cv2.aruco.getPredefinedDictionary(DICTIONARY)
    board = cv2.aruco.CharucoBoard((COLS, ROWS), SQUARE, MARKER, d)
    ch_corners, ch_ids, mk_corners, mk_ids = cv2.aruco.CharucoDetector(board).detectBoard(gray)
    n_mk = 0 if mk_ids is None else len(mk_ids)
    n_ch = 0 if ch_ids is None else len(ch_ids)
    h, w = gray.shape
    print(f"image {w} x {h}")
    print(f"markers {n_mk} of {len(board.getIds())}, corners {n_ch} of {len(board.getChessboardCorners())}")
    if n_mk:
        sides = [np.linalg.norm(c[0][i] - c[0][(i + 1) % 4]) for c in mk_corners for i in range(4)]
        bits = d.markerSize + 2    # data bits plus one border bit on each side
        print(f"marker side {np.median(sides):.1f} px, shortest {min(sides):.1f} px, "
              f"{np.median(sides) / bits:.1f} px per bit (shortest {min(sides) / bits:.1f})")
        pts = np.concatenate(mk_corners).reshape(-1, 2).astype(np.float32)
        x, y, bw, bh = cv2.boundingRect(pts)
        roi = gray[y:y + bh, x:x + bw]
    else:
        roi = gray
        print("no marker decoded, so the lines below describe the whole image")
    lo, hi = np.percentile(roi, 5), np.percentile(roi, 95)
    print(f"gray levels: dark {lo:.0f}, bright {hi:.0f}, span {hi - lo:.0f}")
    print(f"pixels at 255: {100 * np.mean(roi == 255):.1f} %, at 0: {100 * np.mean(roi == 0):.1f} %")
    if n_mk > len(board.getIds()):
        print("more markers than this board has: the column or row count in this script is too small")
    elif n_mk >= len(board.getIds()) // 2 and n_ch == 0:
        print("most markers but no corners: check columns, rows, their order, and setLegacyPattern")
    return n_mk, n_ch

if __name__ == "__main__":
    report(cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE))
