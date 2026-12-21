"""Two cameras: when the two detections number the board from different corners, and what stereoCalibrate makes of it.

The right camera has the same lens, sits 100 mm to the right and is toed in 1 degree. Three conditions
for every grid, 40 pairs each:
  upright      both cameras the same way up, board rolled within +-20 degrees
  near_45      both the same way up, board rolled 35 to 55 degrees, where the detector changes corner
  turned_180   right camera mounted upside down (rolled 180 degrees), board rolled within +-20 degrees
Each pair is detected as a user would, the labelings are named, and cv2.stereoCalibrate runs with the
true intrinsics fixed: once on the points as detected, once after check_grid_order.py has relabeled
each view by the homography test and aligned the right view's numbering to the left view's.

  python3 run_stereo.py results/stereo.json
"""
import json, sys, numpy as np, cv2
sys.path.insert(0, __file__.rsplit('/', 1)[0] or '.')
import lab
from check_grid_order import best_labeling, align_to_left

OUT = sys.argv[1] if len(sys.argv) > 1 else 'results/stereo.json'
rng = np.random.default_rng(23)
N = 40
BASE = np.array([100.0, 0.0, 0.0])
CONDS = {'upright': (0.0, (-20, 20)), 'near_45': (0.0, (35, 55)), 'turned_180': (180.0, (-20, 20))}
res = {'opencv': cv2.__version__, 'pairs': N, 'baseline_mm': 100.0, 'toe_in_deg': 1.0, 'conditions': {k: {'right_mount_roll_deg': v[0], 'board_roll_deg': list(v[1])} for k, v in CONDS.items()}, 'grids': {}}


def right_pose(mount_roll):
    """Rotation and translation of the right camera in the left camera's frame."""
    Rr = cv2.Rodrigues(np.radians([0, -1.0, 0]))[0] @ cv2.Rodrigues(np.radians([0, 0, mount_roll]))[0]
    return Rr, BASE


RZ180 = cv2.Rodrigues(np.radians([0, 0, 180.0]))[0]


def stereo(obj, L, Rp, R_true, T_true, turn_right=False):
    """cv2.stereoCalibrate with the intrinsics fixed at the truth. For the camera mounted upside down the right
    image points are turned half a turn first (principal point and tangential terms with them): stereoCalibrate
    starts from the average of the per-view rotations, and that average breaks down when the cameras are
    half a turn apart, whatever the grid. The result is turned back before it is compared with the truth."""
    flags = cv2.CALIB_FIX_INTRINSIC
    K2, D2 = lab.K.copy(), lab.D.copy()
    if turn_right:
        K2[0, 2] = lab.W - 1 - lab.K[0, 2]; K2[1, 2] = lab.H - 1 - lab.K[1, 2]; D2 = lab.D * np.array([1, 1, -1, -1, 1])
        Rp = [np.array([lab.W - 1, lab.H - 1], np.float32) - r for r in Rp]
    rms, *_, R, T, E, Fm = cv2.stereoCalibrate([obj] * len(L), L, Rp, lab.K, lab.D, K2, D2, (lab.W, lab.H), flags=flags)
    if turn_right:
        R = RZ180 @ R; T = RZ180 @ T
    # R, T map left-camera points into the right camera: X_r = R X_l + T. The true pose gives X_l = R_true X_r + T_true.
    R_est_rig = R.T; T_est_rig = (-R.T @ T).ravel()
    ang = np.degrees(np.arccos(np.clip((np.trace(R_est_rig.T @ R_true) - 1) / 2, -1, 1)))
    return {'rms': float(rms), 'baseline_mm': float(np.linalg.norm(T)), 'baseline_err_mm': float(np.linalg.norm(T_est_rig - T_true)), 'rot_err_deg': float(ang)}


for name, (cols, rows, pitch, diam, asym) in lab.GRIDS.items():
    obj = lab.object_points(cols, rows, pitch, asym).astype(np.float32)
    g = {}
    for cond, (mount, rr) in CONDS.items():
        Rr, Tr = right_pose(mount)
        pairs = []
        L, Rp, Lf, Rf = [], [], [], []
        tries = 0
        while len(pairs) < N and tries < 400:
            tries += 1
            roll = rng.uniform(*rr)
            R, t = lab.random_pose(name, rng, roll, tilt=25, z=(500, 750))
            # the board must be inside the right image too
            R2 = Rr.T @ R; t2 = Rr.T @ (t - Tr)
            w, h = lab.board_extent(cols, rows, pitch, asym)
            corners = np.array([[-lab.MARGIN, -lab.MARGIN, 0], [w + lab.MARGIN, -lab.MARGIN, 0], [w + lab.MARGIN, h + lab.MARGIN, 0], [-lab.MARGIN, h + lab.MARGIN, 0]])
            p = cv2.projectPoints(corners, cv2.Rodrigues(R2)[0], t2, lab.K, lab.D)[0].reshape(-1, 2)
            if not ((p[:, 0] > 30).all() and (p[:, 0] < lab.W - 30).all() and (p[:, 1] > 30).all() and (p[:, 1] < lab.H - 30).all()):
                continue
            imL, truthL = lab.render(name, R, t, rng)
            imR, truthR = lab.render(name, R2, t2, rng)
            cl, cr = lab.detect(imL, name), lab.detect(imR, name)
            if cl is None or cr is None:
                continue
            kl, kr = lab.classify(cl, truthL, cols, rows, asym), lab.classify(cr, truthR, cols, rows, asym)
            pairs.append({'roll': float(roll), 'left': kl, 'right': kr, 'same': kl == kr})
            L.append(cl.astype(np.float32)); Rp.append(cr.astype(np.float32))
            # the fix: relabel each view by the homography test, then align the right numbering to the left
            _, _, pl = best_labeling(cl, cols, rows, asym); _, _, pr = best_labeling(cr, cols, rows, asym)
            inv = lambda perm: np.argsort(perm)
            fl, fr = cl[inv(pl)], cr[inv(pr)]
            fr, _ = align_to_left(fl, fr, cols, rows, asym, mount_deg=mount)
            Lf.append(fl.astype(np.float32)); Rf.append(fr.astype(np.float32))
        same = sum(p['same'] for p in pairs)
        turn = mount == 180.0
        out = {'pairs': pairs, 'same_corner': same, 'as_detected': stereo(obj, L, Rp, Rr, Tr, turn), 'fixed': stereo(obj, Lf, Rf, Rr, Tr, turn)}
        g[cond] = out
        a, f = out['as_detected'], out['fixed']
        print(f"{name:10s} {cond:10s} same {same:2d}/{len(pairs)}  as detected: rms {a['rms']:.3f} baseline {a['baseline_mm']:.1f} err {a['baseline_err_mm']:.2f} mm rot {a['rot_err_deg']:.3f} deg"
              f" | fixed: rms {f['rms']:.3f} err {f['baseline_err_mm']:.2f} mm rot {f['rot_err_deg']:.3f} deg", flush=True)
    res['grids'][name] = g

json.dump(res, open(OUT, 'w'), indent=1)
