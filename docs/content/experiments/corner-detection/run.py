"""Every table in the guide. 100 views per row; each view has its own position, tilt and turn in the image.
Run: python run.py 0 2 & python run.py 1 2 ; python run.py merge      (two processes, about 30 minutes)"""
import json, sys, zlib, numpy as np, cv2
from lab import *
N = 100

def seed(name): return zlib.crc32(name.encode())

def relaxed():
    p = ARUCO.DetectorParameters()
    p.minMarkerPerimeterRate = 0.01; p.adaptiveThreshWinSizeMin = 3; p.adaptiveThreshWinSizeMax = 43; p.adaptiveThreshWinSizeStep = 4
    p.perspectiveRemovePixelPerCell = 10; p.perspectiveRemoveIgnoredMarginPerCell = 0.2; p.errorCorrectionRate = 0.8
    return p

def charuco_row(name, board, z, tilt=(0, 35), place="spread", how="default", **kw):
    rng = np.random.default_rng(seed(name)); m = c = wrong = vis = views_any = views_all = views_third = mk_total = 0
    det = board.detector
    if how == "relaxed":
        det = ARUCO.CharucoDetector(board.cv); det.setDetectorParameters(relaxed())
    if how == "perimeter":
        p = ARUCO.DetectorParameters(); p.minMarkerPerimeterRate = 0.01
        det = ARUCO.CharucoDetector(board.cv); det.setDetectorParameters(p)
    if how == "window":
        p = ARUCO.DetectorParameters(); p.adaptiveThreshWinSizeMin = 3; p.adaptiveThreshWinSizeMax = 43; p.adaptiveThreshWinSizeStep = 4
        det = ARUCO.CharucoDetector(board.cv); det.setDetectorParameters(p)
    if how == "cell":
        p = ARUCO.DetectorParameters(); p.perspectiveRemovePixelPerCell = 10; p.perspectiveRemoveIgnoredMarginPerCell = 0.2
        det = ARUCO.CharucoDetector(board.cv); det.setDetectorParameters(p)
    if how == "ecc":
        p = ARUCO.DetectorParameters(); p.errorCorrectionRate = 0.8
        det = ARUCO.CharucoDetector(board.cv); det.setDetectorParameters(p)
    if how == "refine":
        cp = ARUCO.CharucoParameters(); cp.tryRefineMarkers = True
        det = ARUCO.CharucoDetector(board.cv, cp)
    for _ in range(N):
        r, t = pose(rng, z, tilt, place=place)
        k = dict(kw)
        if "glare_r" in k:
            gr = k.pop("glare_r"); a = rng.uniform(0.2, 0.8, 2)
            gu, gv = project(np.array([[a[0] * BOARD_MM[0], a[1] * BOARD_MM[1], 0.]]), r, t)[0]
            if gr > 0: k["glare"] = (gu, gv, gr)
        img = render(board, r, t, rng, **k)
        if how == "upscale":
            big = cv2.resize(img, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
            cc, ci, mc, mi = det.detectBoard(big)
            truth = project(board.corners, r, t); v = int(inside(truth, 0).sum())
            nm = 0 if mi is None else len(mi); nc = 0 if ci is None else len(ci)
            w = int((np.linalg.norm((cc.reshape(-1, 2) + 0.5) / 2 - 0.5 - truth[ci.ravel()], axis=1) > 2).sum()) if nc else 0
        else:
            nm, nc, w, v = charuco_counts(board, img, r, t, det)
        m += nm; c += nc; wrong += w; vis += v; mk_total += board.n_markers
        views_any += nc > 0; views_all += nc == v and v > 0; views_third += nc * 3 >= len(board.corners)
    return dict(name=name, views=N, markers=m, markers_total=mk_total, corners=c, corners_in_image=vis, corners_wrong=wrong,
                views_with_corners=int(views_any), views_complete=int(views_all), views_third=int(views_third))

def checker_row(name, ch, z, tilt=(0, 35), place="spread", **kw):
    rng = np.random.default_rng(seed(name)); out = dict(name=name, views=N)
    found = dict(classic=0, sb=0); wrong = dict(classic=0, sb=0)
    for _ in range(N):
        r, t = pose(rng, z, tilt, place=place)
        k = dict(kw)
        if "glare_r" in k:
            gr = k.pop("glare_r"); a = rng.uniform(0.2, 0.8, 2)
            gu, gv = project(np.array([[a[0] * BOARD_MM[0], a[1] * BOARD_MM[1], 0.]]), r, t)[0]
            if gr > 0: k["glare"] = (gu, gv, gr)
        img = render(ch, r, t, rng, **k)
        for which in ("classic", "sb"):
            ok, w = checker_found(ch, img, r, t, which); found[which] += ok; wrong[which] += w > 0
    out.update(classic=found["classic"], sb=found["sb"], classic_wrong=wrong["classic"], sb_wrong=wrong["sb"])
    return out

def tag_row(name, tg, z, tilt=(0, 35), **kw):
    rng = np.random.default_rng(seed(name)); det = ARUCO.ArucoDetector(tg.dict); m = 0
    for _ in range(N):
        r, t = pose(rng, z, tilt); img = render(tg, r, t, rng, **kw)
        _, ids, _ = det.detectMarkers(img); m += 0 if ids is None else len(ids)
    return dict(name=name, views=N, markers=m, markers_total=N * tg.n_markers)

def jobs():
    b = Charuco(); ch = Checker(); tg = TagGrid(); J = []
    zb = lambda bit: distance_for_bit(b, bit)
    for bit in (1.5, 2.0, 2.5, 3.0, 4.0, 5.5):                                   # size x tilt
        for tilt in ((0, 5), (20, 30), (40, 50), (55, 65)):
            J.append((f"size/bit{bit}/tilt{tilt[0]}-{tilt[1]}", lambda bit=bit, tilt=tilt, n=f"size/bit{bit}/tilt{tilt[0]}-{tilt[1]}": charuco_row(n, b, zb(bit), tilt)))
    for bit in (1.5, 2.0, 2.5, 3.0):                                             # the same sizes through a sharper lens
        J.append((f"sharp/bit{bit}", lambda bit=bit, n=f"sharp/bit{bit}": charuco_row(n, b, zb(bit), (0, 35), blur=0.4)))
        J.append((f"usual/bit{bit}", lambda bit=bit, n=f"usual/bit{bit}": charuco_row(n, b, zb(bit), (0, 35))))
    for bit in (3.0, 5.5):                                                       # blur
        for s in (0.8, 1.5, 2.0, 3.0, 4.0, 6.0):
            J.append((f"blur/bit{bit}/s{s}", lambda bit=bit, s=s, n=f"blur/bit{bit}/s{s}": charuco_row(n, b, zb(bit), blur=s)))
    for s in (0.8, 3.0, 6.0, 9.0, 12.0):
        J.append((f"blur/checker/s{s}", lambda s=s, n=f"blur/checker/s{s}": checker_row(n, ch, zb(3.0), blur=s)))
    for bl, wh in ((30, 200), (100, 140), (110, 130), (115, 125), (118, 122)):   # flat contrast, nothing clipped
        J.append((f"flat/{bl}-{wh}", lambda bl=bl, wh=wh, n=f"flat/{bl}-{wh}": charuco_row(n, b, zb(4.0), black=bl, white=wh)))
        J.append((f"flat/checker/{bl}-{wh}", lambda bl=bl, wh=wh, n=f"flat/checker/{bl}-{wh}": checker_row(n, ch, zb(4.0), black=bl, white=wh)))
    for g in (0.1, 0.2, 0.5, 1.0, 1.5, 2.0, 4.0, 7.0):                           # exposure
        J.append((f"gain/{g}", lambda g=g, n=f"gain/{g}": charuco_row(n, b, zb(4.0), gain=g)))
        J.append((f"gain/checker/{g}", lambda g=g, n=f"gain/checker/{g}": checker_row(n, ch, zb(4.0), gain=g)))
    for gr in (0, 20, 40, 80, 120):                                              # a saturated spot on the board
        J.append((f"glare/{gr}", lambda gr=gr, n=f"glare/{gr}": charuco_row(n, b, zb(4.0), glare_r=gr)))
        J.append((f"glare/checker/{gr}", lambda gr=gr, n=f"glare/checker/{gr}": checker_row(n, ch, zb(4.0), glare_r=gr)))
    J.append(("edge/charuco", lambda: charuco_row("edge/charuco", b, zb(4.0), place="overhang")))
    J.append(("edge/checker", lambda: checker_row("edge/checker", ch, zb(4.0), place="overhang")))
    J.append(("margin/white", lambda: checker_row("margin/white", ch, zb(4.0), background=30)))
    nm = Checker(margin=False)
    J.append(("margin/none-dark", lambda: checker_row("margin/none-dark", nm, zb(4.0), background=30)))
    J.append(("margin/none-gray", lambda: checker_row("margin/none-gray", nm, zb(4.0), background=120)))
    for bit in (1.2, 1.5, 2.0, 2.5):                                             # can a setting bring them back
        for how in ("default", "perimeter", "relaxed", "upscale", "refine"):
            J.append((f"rescue/bit{bit}/{how}", lambda bit=bit, how=how, n=f"rescue/bit{bit}/{how}": charuco_row(n, b, zb(bit), how=how)))
    b4 = Charuco(ARUCO.DICT_4X4_250); b5 = Charuco(ARUCO.DICT_5X5_250)
    for sq in (16, 20, 24, 28, 34):                                              # fewer bits on the same squares
        for nm_, bb in (("6x6", b), ("5x5", b5), ("4x4", b4)):
            J.append((f"dict/{nm_}/sq{sq}", lambda sq=sq, bb=bb, n=f"dict/{nm_}/sq{sq}": charuco_row(n, bb, distance_for_square(sq))))
    for sq in (6, 8, 10, 12, 16, 24):                                            # checkerboard alone
        J.append((f"checker/sq{sq}", lambda sq=sq, n=f"checker/sq{sq}": checker_row(n, ch, distance_for_square(sq))))
    for bit in (1.5, 2.0, 2.5, 3.0, 4.0):                                        # AprilTag 36h11
        J.append((f"tag/bit{bit}", lambda bit=bit, n=f"tag/bit{bit}": tag_row(n, tg, distance_for_bit(tg, bit))))
    for how in ("window", "cell", "ecc"):                                        # the relaxed settings one at a time
        J.append((f"rescue/bit2.0/{how}", lambda how=how, n=f"rescue/bit2.0/{how}": charuco_row(n, b, zb(2.0), how=how)))
    return J

if __name__ == "__main__":
    if sys.argv[1] == "merge":
        rows = {}
        for k in range(int(sys.argv[2]) if len(sys.argv) > 2 else 2):
            rows.update(json.load(open(f"results/part{k}.json")))
        names = [n for n, _ in jobs()]; assert set(names) == set(rows), set(names) ^ set(rows)
        json.dump(dict(opencv=cv2.__version__, views_per_row=N, rows=[rows[n] for n in names]), open("results/rows.json", "w"), indent=1, allow_nan=False)
        print(len(names), "rows")
    else:
        k, of = int(sys.argv[1]), int(sys.argv[2])
        try: done = json.load(open(f"results/part{k}.json"))                     # rows already there are kept, so a run can be resumed
        except FileNotFoundError: done = {}
        for i, (name, fn) in enumerate(jobs()):
            if i % of != k or name in done: continue
            done[name] = fn(); print(done[name], flush=True)
            json.dump(done, open(f"results/part{k}.json", "w"), indent=1, allow_nan=False)
