"""Twenty simulated pairs of a thermal and a visible camera 60 mm apart through pair.py. `python pair_demo.py`"""
import numpy as np, cv2
import lab, run
from thermal_detect import find_checkerboard
from pair import solve_pair, to_visible

rng = np.random.default_rng(900); cam = run.visible_cam(); tex = lab.spread(lab.checker_texture(), 1.0); sharp = lab.checker_texture()
pts_t, pts_v = [], []
def from_first_corner(p, truth): return p if np.linalg.norm(p[0] - truth) < np.linalg.norm(p[-1] - truth) else p[::-1].copy()
while len(pts_t) < 20:
    r, t = lab.pose(rng, dist=(900, 1300)); R = cv2.Rodrigues(r)[0]
    rv = cv2.Rodrigues(run.R_TV @ R)[0].ravel(); tv = run.R_TV @ t + run.T_TV
    o = lab.project(lab.OUTLINE, rv, tv, run.VIS_K, run.VIS_D)
    if o.min() < 5 or o[:, 0].max() > run.VIS_SIZE[0] - 5 or o[:, 1].max() > run.VIS_SIZE[1] - 5: continue
    a = find_checkerboard(lab.frame8(lab.pattern(r, t, tex), rng), lab.PATTERN)
    vis = lab.frame8(lab.pattern(rv, tv, sharp, cam), rng, contrast=150, cool=50, room=120, blur=1.0, noise=2.0)
    ok, b = cv2.findChessboardCornersSB(vis, lab.PATTERN, flags=0)
    if a is None or not ok: continue
    pts_t.append(from_first_corner(a, lab.project(lab.POINTS[:1], r, t)[0]).reshape(-1, 1, 2).astype(np.float32))
    pts_v.append(from_first_corner(b.reshape(-1, 2), lab.project(lab.POINTS[:1], rv, tv, run.VIS_K, run.VIS_D)[0]).reshape(-1, 1, 2).astype(np.float32))

c = solve_pair([lab.POINTS.astype(np.float32)] * 20, pts_t, pts_v, (lab.W, lab.H), run.VIS_SIZE)
angle = np.degrees(np.linalg.norm(cv2.Rodrigues(c["R"])[0]))
print(f"RMS {c['rms']:.3f} px  baseline {np.linalg.norm(c['T']):.2f} mm (true 60.00)  rotation {angle:.2f} deg (true 2.00)")
truth = dict(K_t=lab.K, d_t=lab.DIST, K_v=run.VIS_K, d_v=run.VIS_D, R=run.R_TV, T=run.T_TV)
grid = [[x, y] for x in (60, 190, 320, 450, 580) for y in (50, 150, 256, 360, 460)]
for depth in (1000, 3000, 10000):
    d = np.linalg.norm(to_visible(grid, depth, c) - to_visible(grid, depth, truth), axis=1)
    print(f"scene at {depth / 1000:>2.0f} m: thermal pixels land within {d.max():.2f} px of the right place on the visible image")
