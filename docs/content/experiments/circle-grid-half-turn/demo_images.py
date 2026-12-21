"""Renders the small image sets that check_grid_order.py is run on in the guide.

  python3 demo_images.py /tmp/half-turn

Writes sym_7x5/left and sym_7x5/right (8 pairs, right camera mounted upside down, board rolled within
+-20 degrees) and asym_4x10/upright (8 views, board rolled within +-20 degrees).
"""
import os, sys, numpy as np, cv2
sys.path.insert(0, __file__.rsplit('/', 1)[0] or '.')
import lab

out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/half-turn'
rng = np.random.default_rng(3)
Rr = cv2.Rodrigues(np.radians([0, -1.0, 0]))[0] @ cv2.Rodrigues(np.radians([0, 0, 180.0]))[0]; Tr = np.array([100.0, 0, 0])
os.makedirs(f'{out}/sym_7x5/left', exist_ok=True); os.makedirs(f'{out}/sym_7x5/right', exist_ok=True); os.makedirs(f'{out}/asym_4x10/upright', exist_ok=True)
n = 0
while n < 8:
    R, t = lab.random_pose('sym_7x5', rng, rng.uniform(-20, 20), tilt=25, z=(500, 750))
    R2 = Rr.T @ R; t2 = Rr.T @ (t - Tr)
    imL, _ = lab.render('sym_7x5', R, t, rng); imR, _ = lab.render('sym_7x5', R2, t2, rng)
    if lab.detect(imL, 'sym_7x5') is None or lab.detect(imR, 'sym_7x5') is None:
        continue
    n += 1
    cv2.imwrite(f'{out}/sym_7x5/left/pair{n:02d}.png', imL); cv2.imwrite(f'{out}/sym_7x5/right/pair{n:02d}.png', imR)
for n in range(1, 9):
    R, t = lab.random_pose('asym_4x10', rng, rng.uniform(-20, 20), tilt=25, z=(450, 700))
    im, _ = lab.render('asym_4x10', R, t, rng)
    cv2.imwrite(f'{out}/asym_4x10/upright/view{n:02d}.png', im)
print('written to', out)
