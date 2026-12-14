"""Writes a calibration made with the lens focused at 1000 mm to /tmp/refocus/far.yml, and 20 views taken after
refocusing to 500 mm to /tmp/refocus/near/, for refocus_check.py. Same draws as session 0 of sessions.py."""
import os, numpy as np, cv2
import lab

os.makedirs("/tmp/refocus/near", exist_ok=True)
far = lab.Lens(1000.0, (800, 1250)); near = lab.Lens(500.0, (480, 650))
rng = np.random.default_rng(1000)
objs, imgs = [], []
while len(imgs) < 20:
    r, t = lab.good_pose(far, rng); p = lab.detect(lab.render(far, r, t, rng))
    if p is not None: objs.append(lab.OBJ); imgs.append(p)
rms, K, d, _, _ = lab.calibrate(objs, imgs)
fs = cv2.FileStorage("/tmp/refocus/far.yml", cv2.FILE_STORAGE_WRITE)
fs.write("image_width", lab.W); fs.write("image_height", lab.H); fs.write("camera_matrix", K); fs.write("distortion_coefficients", d.reshape(1, -1)); fs.release()
n = 0
while n < 20:
    r, t = lab.good_pose(near, rng); img = lab.render(near, r, t, rng)
    if lab.detect(img) is None: continue
    cv2.imwrite(f"/tmp/refocus/near/{n:02d}.png", img); n += 1
print(f"far calibration rms {rms:.3f}, fx {K[0, 0]:.1f}; 20 near images written")
