"""How long findChessboardCorners takes to say no. One view with a glare spot on the checkerboard: the full frame, then the
part of the frame around the board. Run: python slow_no.py      (about a minute)"""
import json, time, numpy as np, cv2
from lab import *
rng = np.random.default_rng(3); ch = Checker()
r, t = pose(rng, distance_for_bit(Charuco(), 4.0))
gu, gv = project(np.array([[125., 90., 0.]]), r, t)[0]
img = render(ch, r, t, rng, glare=(gu, gv, 40)); roi, _ = board_roi(img, r, t); out = {}
flags = cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE
for name, im, fl in (("full frame", img, flags), ("full frame, CALIB_CB_FAST_CHECK", img, flags | cv2.CALIB_CB_FAST_CHECK), ("crop around the board", roi, flags)):
    t0 = time.time(); ok, _ = cv2.findChessboardCorners(im, ch.pattern, flags=fl); dt = time.time() - t0
    print(f"findChessboardCorners, {name:32s} {im.shape[1]} x {im.shape[0]}: found {ok}, {dt:.1f} s"); out[name] = dict(found=bool(ok), seconds=round(dt, 1), size=[im.shape[1], im.shape[0]])
t0 = time.time(); ok, _ = cv2.findChessboardCornersSB(img, ch.pattern, flags=cv2.CALIB_CB_NORMALIZE_IMAGE); dt = time.time() - t0
print(f"findChessboardCornersSB, full frame                    {img.shape[1]} x {img.shape[0]}: found {ok}, {dt:.1f} s"); out["SB, full frame"] = dict(found=bool(ok), seconds=round(dt, 1), size=[img.shape[1], img.shape[0]])
json.dump(dict(opencv=cv2.__version__, rows=out), open("results/slow_no.json", "w"), indent=1)
