import sys, glob, numpy as np, cv2
folder = sys.argv[1]
board = cv2.aruco.CharucoBoard((10, 7), 30.0, 22.0, cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_6X6_250))
det = cv2.aruco.CharucoDetector(board)
obj_all = board.getChessboardCorners().astype(np.float32)

views = []
for f in sorted(glob.glob(folder + "/*.png") + glob.glob(folder + "/*.jpg")):
    img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
    cc, ci, _, _ = det.detectBoard(img)
    if ci is not None and len(ci) >= 6:
        views.append((f.rsplit("/", 1)[-1], obj_all[ci.ravel()], cc.reshape(-1, 2).astype(np.float32)))
size = img.shape[1], img.shape[0]
print(f"{len(views)} images with corners")

def calibrate(subset):
    rms, K, d, rvecs, _ = cv2.calibrateCamera([views[i][1] for i in subset], [views[i][2] for i in subset], size, None, None)
    return rms, K, d, rvecs

rms, K, d, rvecs = calibrate(range(len(views)))
print(f"all images: RMS {rms:.3f} px, fx {K[0,0]:.1f}, fy {K[1,1]:.1f}")

tilts = []
for (name, _, _), r in zip(views, rvecs):
    R, _ = cv2.Rodrigues(r)
    tilt = np.degrees(np.arccos(abs(R[2, 2])))          # angle between the board normal and the camera axis
    tilts.append(tilt)
tilts = np.array(tilts)
print(f"tilt per image: min {tilts.min():.0f}, median {np.median(tilts):.0f}, max {tilts.max():.0f} degrees")
print(f"images under 10 degrees: {int((tilts < 10).sum())}, 10 to 50 degrees: {int(((tilts >= 10) & (tilts <= 50)).sum())}, over 50 degrees: {int((tilts > 50).sum())}")

rng = np.random.default_rng(0)
fx = []
for _ in range(10):
    half = rng.choice(len(views), len(views) // 2, replace=False)
    _, Kh, _, _ = calibrate(half)
    fx.append(Kh[0, 0])
print(f"10 random halves: fx {min(fx):.1f} to {max(fx):.1f}")
if (tilts >= 10).sum() < 10:
    print("Fewer than ten images are tilted 10 degrees or more. The focal length is not pinned down; retake with the board tilted 15 to 45 degrees.")
else:
    print("Enough tilted images. If the halves still disagree on fx by more than you can accept, add views in the parts of the image the board has not reached.")
