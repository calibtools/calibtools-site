"""One camera: how cv2.findCirclesGrid numbers each grid as the board turns, and what that does to calibrateCamera.

For every grid, 72 views with the board rolled 0, 5, ... 355 degrees about the optical axis, tilted up
to 25 degrees. Each detection is compared, point by point, with the true image of the object points
under every labeling the lattice allows, and named. Then calibrateCamera runs on all 72 views with
OpenCV's object points as a user would pass them, and again after the labeling has been corrected
with the homography test from check_grid_order.py.

  python3 run_mono.py results/mono.json
"""
import json, sys, numpy as np, cv2
sys.path.insert(0, __file__.rsplit('/', 1)[0] or '.')
import lab
from check_grid_order import best_labeling

OUT = sys.argv[1] if len(sys.argv) > 1 else 'results/mono.json'
rng = np.random.default_rng(11)
ROLLS = list(range(0, 360, 5))
res = {'opencv': cv2.__version__, 'views': len(ROLLS), 'rolls_deg': ROLLS, 'tilt_deg': 25, 'z_mm': [450, 700], 'true_f_px': lab.F, 'grids': {}}


def calibrate(objs, imgs):
    rms, K2, D2, rv, tv = cv2.calibrateCamera(objs, imgs, (lab.W, lab.H), None, None)
    worst, mean = lab.model_error(K2, D2)
    per_view = []
    for o, i, r, t in zip(objs, imgs, rv, tv):
        p = cv2.projectPoints(o, r, t, K2, D2)[0].reshape(-1, 2)
        per_view.append(float(np.sqrt(((p - i) ** 2).sum(1).mean())))
    return {'rms': float(rms), 'fx': float(K2[0, 0]), 'fy': float(K2[1, 1]), 'cx': float(K2[0, 2]), 'cy': float(K2[1, 2]),
            'model_worst': worst, 'model_mean': mean, 'per_view_rms_max': max(per_view), 'per_view_rms_median': float(np.median(per_view))}


for name, (cols, rows, pitch, diam, asym) in lab.GRIDS.items():
    obj = lab.object_points(cols, rows, pitch, asym).astype(np.float32)
    views = []
    objs, imgs, objs_fixed = [], [], []
    for roll in ROLLS:
        R, t = lab.random_pose(name, rng, roll, tilt=25, z=(450, 700))
        img, truth = lab.render(name, R, t, rng)
        cen = lab.detect(img, name)
        v = {'roll': roll, 'found': cen is not None}
        if cen is not None:
            kind = lab.classify(cen, truth, cols, rows, asym)
            v['kind'] = kind
            # per-view error a user would see from solvePnP with the canonical labels
            ok, rv, tv = cv2.solvePnP(obj, cen.astype(np.float32), lab.K, lab.D)
            p = cv2.projectPoints(obj, rv, tv, lab.K, lab.D)[0].reshape(-1, 2)
            v['pnp_rms'] = float(np.sqrt(((p - cen) ** 2).sum(1).mean()))
            # direction of the first row in the image, as a user could log it
            d = cen[cols - 1] - cen[0]
            v['row_angle_deg'] = float(np.degrees(np.arctan2(d[1], d[0])))
            # is the first returned point the board corner nearest the image's top-left?
            corners = np.array([cen[0], cen[cols - 1], cen[cols * (rows - 1)], cen[-1]])
            v['first_is_top_left'] = bool(np.argmin(corners.sum(1)) == 0)
            lab_name, fit, perm = best_labeling(cen, cols, rows, asym)
            v['best_labeling'] = lab_name; v['homography_fit_px'] = fit
            objs.append(obj); imgs.append(cen.astype(np.float32)); objs_fixed.append(obj[perm])
        views.append(v)
    kinds = {}
    for v in views:
        if v['found']: kinds[v['kind']] = kinds.get(v['kind'], 0) + 1
    g = {'cols': cols, 'rows': rows, 'pitch_mm': pitch, 'diam_mm': diam, 'asymmetric': asym, 'found': len(imgs), 'kinds': kinds, 'views': views,
         'first_is_top_left': sum(v.get('first_is_top_left', False) for v in views), 'pose_views': sum(lab.rigid(v['kind']) for v in views if v['found']),
         'as_detected': calibrate(objs, imgs), 'relabeled': calibrate(objs_fixed, imgs)}
    res['grids'][name] = g
    print(name, g['found'], kinds, 'rms %.3f f %.1f worst %.2f px' % (g['as_detected']['rms'], g['as_detected']['fx'], g['as_detected']['model_worst']),
          '| relabeled rms %.3f f %.1f worst %.2f' % (g['relabeled']['rms'], g['relabeled']['fx'], g['relabeled']['model_worst']), flush=True)

json.dump(res, open(OUT, 'w'), indent=1)
