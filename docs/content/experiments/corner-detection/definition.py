"""The detector is told about a different board than the one in the image. One sharp, square-on view per line.
Run: python definition.py      (a few seconds; writes results/definition.json)"""
import json, numpy as np, cv2
from lab import *

def view(board, rng):
    z = distance_for_bit(Charuco(), 5.5); R = np.eye(3)
    t = np.array([0, 0, z]) - R @ np.array([board.size_mm[0] / 2, board.size_mm[1] / 2, 0])
    return render(board, cv2.Rodrigues(R)[0].ravel(), t, rng)

def count(cvboard, img, params=None):
    det = ARUCO.CharucoDetector(cvboard)
    if params is not None: det.setDetectorParameters(params)
    cc, ci, mc, mi = det.detectBoard(img)
    return [0 if mi is None else len(mi), 0 if ci is None else len(ci)]

rng = np.random.default_rng(11); D = ARUCO.getPredefinedDictionary; rows = []
b = Charuco(); img = view(b, rng); cv2.imwrite("results/definition-view.png", img)
def line(name, cvboard, image=img, params=None, markers_on_print=35, corners_on_print=54):
    m, c = count(cvboard, image, params); rows.append(dict(name=name, markers=m, corners=c, markers_on_print=markers_on_print, corners_on_print=corners_on_print)); print(f"{name:58s} markers {m:2d}  corners {c:2d}")
mk = lambda cols, rows_, d=ARUCO.DICT_6X6_250, sq=SQ, m=MK: ARUCO.CharucoBoard((cols, rows_), sq, m, D(d))
line("10 x 7, DICT_6X6_250 (what was printed)", mk(10, 7))
line("DICT_6X6_1000", mk(10, 7, ARUCO.DICT_6X6_1000))
line("DICT_6X6_50", mk(10, 7, ARUCO.DICT_6X6_50))
line("DICT_5X5_250", mk(10, 7, ARUCO.DICT_5X5_250))
line("DICT_4X4_250", mk(10, 7, ARUCO.DICT_4X4_250))
line("DICT_7X7_250", mk(10, 7, ARUCO.DICT_7X7_250))
line("(7, 10): columns and rows swapped", mk(7, 10))
line("9 x 7: one column too few", mk(9, 7))
line("11 x 7: one column too many", mk(11, 7))
line("10 x 6: one row too few", mk(10, 6))
line("10 x 8: one row too many", mk(10, 8))
line("square 30 mm, marker 18 mm", mk(10, 7, sq=30.0))
line("square 25 mm, marker 15 mm", mk(10, 7, m=15.0))
line("image mirrored", mk(10, 7), image=cv2.flip(img, 1))
line("image mirrored, then flipped back", mk(10, 7), image=cv2.flip(cv2.flip(img, 1), 1))
inv = 255 - img
line("image inverted (white markers on black)", mk(10, 7), image=inv)
p = ARUCO.DetectorParameters(); p.detectInvertedMarker = True
line("image inverted, detectInvertedMarker = True", mk(10, 7), image=inv, params=p)

# a print with a two-cell black border around each marker
b2 = Charuco(); b2.tex = cv2.GaussianBlur(b2.cv.generateImage((int(BOARD_MM[0] * PX_MM) + 2 * MARGIN, int(BOARD_MM[1] * PX_MM) + 2 * MARGIN), marginSize=MARGIN, borderBits=2).astype(np.float32), (0, 0), 1.5)
img2 = view(b2, rng)
line("print has 2 border cells, detector expects 1", mk(10, 7), image=img2)
p = ARUCO.DetectorParameters(); p.markerBorderBits = 2
line("print has 2 border cells, markerBorderBits = 2", mk(10, 7), image=img2, params=p)

# a 10 x 8 board drawn the way OpenCV drew it before 4.6 (the "legacy" layout), which differs when the row count is even
old = Charuco(rows=8, legacy=True); img8 = view(old, rng)
line("10 x 8 legacy print, detector not told", mk(10, 8), image=img8, markers_on_print=40, corners_on_print=63)
lb = mk(10, 8); lb.setLegacyPattern(True)
line("10 x 8 legacy print, setLegacyPattern(True)", lb, image=img8, markers_on_print=40, corners_on_print=63)
new8 = Charuco(rows=8); img8n = view(new8, rng)
line("10 x 8 current print, setLegacyPattern(True) by mistake", lb, image=img8n, markers_on_print=40, corners_on_print=63)
old7 = Charuco(rows=7, legacy=True); img7l = view(old7, rng)
line("10 x 7 legacy print, detector not told (odd rows)", mk(10, 7), image=img7l)
json.dump(dict(opencv=cv2.__version__, rows=rows), open("results/definition.json", "w"), indent=1)
