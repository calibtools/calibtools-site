"""Asymmetric circle grids with an even and an odd number of rows, read with cv2.findCirclesGrid.

Each grid (drawn by render.ts) is rendered into 60 views of a known camera: tilted up to 30 degrees,
rolled by 0, 180, 90, 270 and two random angles in turn. The circles OpenCV returns are compared,
in order, with where the board's object points really are in the image.

  python3 run.py <folder written by render.ts>

canonical = the order matches the object points; rot180 = the order of the board turned half a
turn; other = neither.
"""
import json, sys, numpy as np, cv2
D = sys.argv[1]
rng = np.random.default_rng(7)
PX, M = 8.0, 30.0
W, H, F = 1920, 1440, 1700.0
K = np.array([[F, 0, W/2], [0, F, H/2], [0, 0, 1.0]])
def run(tag):
    cfg = json.load(open(f'{D}/{tag}.json')); img0 = cv2.imread(f'{D}/{tag}.png', 0)
    w, h = cfg['opencv_pattern_size']; sq = cfg['square_mm']
    # OpenCV's object points for an asymmetric grid of size (w, h), in board mm with the generator's origin (top-left circle centre)
    obj = np.array([[(2*j + i % 2) * sq, i * sq, 0] for i in range(h) for j in range(w)], np.float64)
    bw, bh = img0.shape[1] / PX, img0.shape[0] / PX
    res = {'found': 0, 'canonical': 0, 'rot180': 0, 'other': 0}
    objs, imgs, rolls = [], [], []
    for n in range(60):
        roll = [0, 180, 90, 270, rng.uniform(0, 360), rng.uniform(0, 360)][n % 6]
        rx, ry = rng.uniform(-30, 30, 2)
        R = cv2.Rodrigues(np.radians([rx, ry, 0]))[0] @ cv2.Rodrigues(np.radians([0, 0, roll]))[0]
        c = np.array([bw/2 - M, bh/2 - M, 0])  # board centre in board frame (origin at first circle... minus margin offset handled below)
        t = np.array([rng.uniform(-60, 60), rng.uniform(-40, 40), rng.uniform(520, 700)]) - R @ c
        # homography from image-of-pattern pixels to camera pixels: pattern px -> board mm (origin at the first circle centre)
        o = M + sq/2
        A = np.array([[1/PX, 0, -o], [0, 1/PX, -o], [0, 0, 1.0]])
        Hm = K @ np.column_stack([R[:, 0], R[:, 1], t]) @ A
        view = cv2.warpPerspective(img0, Hm, (W, H), flags=cv2.INTER_AREA, borderValue=255)
        view = cv2.GaussianBlur(view, (0, 0), 0.8)
        view = np.clip(view.astype(np.float32) + rng.normal(0, 2, view.shape), 0, 255).astype(np.uint8)
        ok, cen = cv2.findCirclesGrid(view, (w, h), flags=cv2.CALIB_CB_ASYMMETRIC_GRID)
        if not ok: continue
        res['found'] += 1; cen = cen.reshape(-1, 2)
        truth = cv2.projectPoints(obj, cv2.Rodrigues(R)[0], t, K, None)[0].reshape(-1, 2)
        e_can = np.abs(cen - truth).max(); e_rot = np.abs(cen - truth[::-1]).max()
        kind = 'canonical' if e_can < 2 else 'rot180' if e_rot < 2 else 'other'
        res[kind] += 1; objs.append(obj.astype(np.float32)); imgs.append(cen.astype(np.float32)); rolls.append((round(roll), kind))
    rms, K2, d, *_ = cv2.calibrateCamera(objs, imgs, (W, H), None, None)
    by = {}
    for r, k in rolls[:24]:
        if r in (0, 90, 180, 270): by.setdefault(r, []).append(k[0])
    print(f"{tag}: size {w}x{h}  {res}  rms {rms:.3f} px  f {K2[0,0]:.1f}/{K2[1,1]:.1f} (true {F:.0f})  roll->order {{{', '.join(f'{r}:' + ''.join(v) for r, v in sorted(by.items()))}}}")
print('OpenCV', cv2.__version__)
for t in ['a_7x10', 'a_9x8', 'a_11x8', 'a_8x10', 'a_10x8', 'a_10x10']: run(t)
