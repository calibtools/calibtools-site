"""Runs every table of the thermal guide. `python run.py 0 2` and `python run.py 1 2` share the work between two
processes; each task writes results/<task>.json and is skipped when the file is there."""
import sys, json, os, time
from lab import *
N = 40                                      # views per detection row
RUNS, VIEWS = 8, 20                         # calibrations per row, views per calibration
HERE = os.path.dirname(os.path.abspath(__file__))
CHECK = {s: spread(checker_texture(), s) for s in (0.0, 1.0, 2.0, 4.0, 6.0)}
DOTS = {d: spread(dots_texture(d), 1.0) for d in (20.0, 30.0)}
DOTS_SPREAD = {s: spread(dots_texture(20.0), s) for s in (0.0, 1.0, 2.0, 4.0, 6.0)}

def tally(found, r, t, acc):
    """found = grids returned with every point within WRONG_PX of the truth; wrong = grids returned with a point further off."""
    acc["n"] += 1
    if found is None: return
    if worst_point(found, r, t) > WRONG_PX: acc["wrong"] += 1
    else: acc["found"] += 1; acc["err"].append(point_error(found, r, t))
def close(acc):
    return dict(n=acc["n"], found=acc["found"], wrong=acc["wrong"], error_px=float(np.median(acc["err"])) if acc["err"] else None)
def new(names): return {k: dict(n=0, found=0, wrong=0, err=[]) for k in names}

def detect_all(img, r, t, acc, prefix="", dots_img=None):
    tally(find_classic(img), r, t, acc[prefix + "classic"])
    tally(find_sb(img), r, t, acc[prefix + "sb"])
    if dots_img is not None:
        tally(find_circles(dots_img, tuned=False), r, t, acc[prefix + "dots_default"])
        tally(find_circles(dots_img, tuned=True), r, t, acc[prefix + "dots_tuned"])

def task_conversion():
    """A 14-bit frame turned into 8 bits three ways."""
    rng = np.random.default_rng(100); names = ["top8", "top8_stretch", "stretch16"]
    acc = new([f"{a}.{d}" for a in names for d in ("classic", "sb")]); contrast = {a: [] for a in names}
    for _ in range(N):
        r, t = pose(rng); f = frame14(pattern(r, t, CHECK[1.0]), rng)
        top = (f >> 6).astype(np.uint8)
        inside = pattern(r, t, CHECK[0.0]) >= 0
        for name, img in (("top8", top), ("top8_stretch", stretch(top)), ("stretch16", stretch(f))):
            contrast[name].append(float(np.percentile(img[inside], 95) - np.percentile(img[inside], 5)))
            tally(find_classic(img), r, t, acc[name + ".classic"]); tally(find_sb(img), r, t, acc[name + ".sb"])
    return {k: close(v) for k, v in acc.items()} | {"contrast": {a: float(np.median(v)) for a, v in contrast.items()}}

def task_contrast():
    """Pattern contrast in gray levels, detectors on the frame as it is and after the percentile stretch."""
    out = {}
    for c in (60, 30, 15, 8, 5, 3):
        rng = np.random.default_rng(200)
        acc = new([p + d for p in ("raw.", "stretched.") for d in ("classic", "sb", "dots_default", "dots_tuned")]); sub = dict(n=0, found=0, wrong=0, err=[]); two = dict(n=0, found=0, wrong=0, err=[])
        for _ in range(N):
            r, t = pose(rng); img = frame8(pattern(r, t, CHECK[1.0]), rng, contrast=c); dots = frame8(pattern(r, t, DOTS[20.0]), rng, contrast=c)
            detect_all(img, r, t, acc, "raw.", dots); detect_all(stretch(img), r, t, acc, "stretched.", stretch(dots))
            tally(find_sb(stretch(img), refine_on=img), r, t, sub); tally(find_sb_2x(stretch(img)), r, t, two)
        out[str(c)] = {k: close(v) for k, v in acc.items()} | {"stretched.sb_subpix": close(sub), "stretched.sb_2x": close(two)}
    return out

def task_blur():
    """Lens blur in pixels, at full contrast."""
    out = {}
    for b in (0.7, 1.5, 2.5, 4.0):
        rng = np.random.default_rng(300); acc = new(["classic", "sb", "sb_subpix", "sb_2x", "dots_tuned"])
        for _ in range(N):
            r, t = pose(rng); img = frame8(pattern(r, t, CHECK[1.0]), rng, blur=b); dots = frame8(pattern(r, t, DOTS[20.0]), rng, blur=b)
            tally(find_classic(img), r, t, acc["classic"]); tally(find_sb(img), r, t, acc["sb"]); tally(find_sb(img, refine_on=img), r, t, acc["sb_subpix"]); tally(find_sb_2x(img), r, t, acc["sb_2x"])
            tally(find_circles(dots), r, t, acc["dots_tuned"])
        out[str(b)] = {k: close(v) for k, v in acc.items()}
    return out

def task_spread():
    """Heat spreading in the plate, sigma in mm."""
    out = {}
    for s in (0.0, 1.0, 2.0, 4.0, 6.0):
        rng = np.random.default_rng(400); acc = new(["classic", "sb", "sb_subpix", "sb_2x", "dots_tuned"])
        for _ in range(N):
            r, t = pose(rng); img = frame8(pattern(r, t, CHECK[s]), rng); dots = frame8(pattern(r, t, DOTS_SPREAD[s]), rng)
            tally(find_classic(img), r, t, acc["classic"]); tally(find_sb(img), r, t, acc["sb"]); tally(find_sb(img, refine_on=img), r, t, acc["sb_subpix"]); tally(find_sb_2x(img), r, t, acc["sb_2x"])
            tally(find_circles(dots), r, t, acc["dots_tuned"])
        out[str(s)] = {k: close(v) for k, v in acc.items()}
    return out

def task_polarity():
    """The same plate with warm and cool swapped."""
    out = {}
    for inv in (False, True):
        rng = np.random.default_rng(500); acc = new(["classic", "sb", "dots_dark", "dots_light"])
        for _ in range(N):
            r, t = pose(rng); img = frame8(pattern(r, t, CHECK[1.0]), rng, invert=inv); dots = frame8(pattern(r, t, DOTS[20.0]), rng, invert=inv)
            tally(find_classic(img), r, t, acc["classic"]); tally(find_sb(img), r, t, acc["sb"])
            tally(find_circles(dots, warm_dots=False), r, t, acc["dots_dark"]); tally(find_circles(dots, warm_dots=True), r, t, acc["dots_light"])
        out["swapped" if inv else "as_built"] = {k: close(v) for k, v in acc.items()}
    return out

def task_room():
    """The room behind the plate, in gray levels relative to the cool squares, with and without CALIB_CB_NORMALIZE_IMAGE."""
    out = {}
    for off in (-80, -20, 0, 30, 60, 120):
        rng = np.random.default_rng(600); acc = new(["sb", "sb_normalize"])
        for _ in range(N):
            r, t = pose(rng); img = frame8(pattern(r, t, CHECK[1.0]), rng, room=110.0 + off)
            for name, src, fl in (("sb", img, 0), ("sb_normalize", img, cv2.CALIB_CB_NORMALIZE_IMAGE)):
                ok, c = cv2.findChessboardCornersSB(src, PATTERN, flags=fl); tally(c.reshape(-1, 2) if ok else None, r, t, acc[name])
        out[str(off)] = {k: close(v) for k, v in acc.items()}
    return out

CAL = {  # name: (contrast, lens blur, stretch before detection)
    "base": (60, 1.5, False), "blur3": (60, 3.0, False), "contrast15": (15, 1.5, True), "contrast8": (8, 1.5, True), "contrast5": (5, 1.5, True)}

def calibration(name, part):
    c, b, st = CAL[name]; rows = {}
    def add(key, pts):
        good = [p for p, w in pts if not w]; allp = [p for p, _ in pts]
        rows.setdefault(key, []).append(dict(views=len(allp), wrong_views=len(allp) - len(good),
            as_returned=calibrate(allp)[0] if len(allp) >= 8 else None, wrong_removed=calibrate(good)[0] if len(good) >= 8 else None))
    for run in range(part, RUNS, 2):
        rng = np.random.default_rng(700 + run); got = {k: [] for k in ("classic", "sb", "sb_subpix9", "sb_subpix17", "sb_2x", "dots20", "dots30")}
        for _ in range(VIEWS):
            r, t = pose(rng); img = frame8(pattern(r, t, CHECK[1.0]), rng, contrast=c, blur=b); src = stretch(img) if st else img
            d20 = frame8(pattern(r, t, DOTS[20.0]), rng, contrast=c, blur=b); d30 = frame8(pattern(r, t, DOTS[30.0]), rng, contrast=c, blur=b)
            for key, f in (("classic", find_classic(src, refine_on=img)), ("sb", find_sb(src)), ("sb_subpix9", find_sb(src, refine_on=img, win=9)), ("sb_subpix17", find_sb(src, refine_on=img, win=17)), ("sb_2x", find_sb_2x(src)),
                           ("dots20", find_circles(stretch(d20) if st else d20)), ("dots30", find_circles(stretch(d30) if st else d30))):
                if f is not None: got[key].append((f if np.linalg.norm(f[0] - project(POINTS[:1], r, t)[0]) < np.linalg.norm(f[-1] - project(POINTS[:1], r, t)[0]) else f[::-1].copy(), worst_point(f, r, t) > WRONG_PX))
        for key, pts in got.items(): add(key, pts)
    return rows

VIS_SIZE = (1600, 1200); VIS_K = np.array([[1778., 0, 800], [0, 1778., 600], [0, 0, 1]]); VIS_D = np.array([-0.10, 0.03, 0, 0, 0.])
R_TV = cv2.Rodrigues(np.array([0, np.deg2rad(-2.0), 0]))[0]; T_TV = np.array([-60.0, 0, 0])      # x_visible = R x_thermal + T

def visible_cam():
    u, v = np.meshgrid(np.arange(VIS_SIZE[0], dtype=np.float64), np.arange(VIS_SIZE[1], dtype=np.float64))
    n = cv2.undistortPoints(np.stack([u.ravel(), v.ravel()], 1).reshape(-1, 1, 2), VIS_K, VIS_D).reshape(-1, 2)
    return np.hstack([n, np.ones((len(n), 1))]).astype(np.float32), VIS_SIZE[0], VIS_SIZE[1]

def extrinsics(part):
    """A thermal and a visible camera 60 mm apart look at the same plate."""
    cam = visible_cam(); rows = []
    for run in range(part, 6, 2):
        rng = np.random.default_rng(900 + run); pt, pv = [], []
        while len(pt) < VIEWS:
            r, t = pose(rng, dist=(900, 1300)); R = cv2.Rodrigues(r)[0]; rv = cv2.Rodrigues(R_TV @ R)[0].ravel(); tv = R_TV @ t + T_TV
            o = project(OUTLINE, rv, tv, VIS_K, VIS_D)
            if not ((o[:, 0] > 5).all() and (o[:, 0] < VIS_SIZE[0] - 5).all() and (o[:, 1] > 5).all() and (o[:, 1] < VIS_SIZE[1] - 5).all()): continue
            th = frame8(pattern(r, t, CHECK[1.0]), rng); a = find_sb_2x(th)
            vis = frame8(pattern(rv, tv, CHECK[0.0], cam), rng, contrast=150, cool=50, room=120, blur=1.0, noise=2.0)
            ok, bq = cv2.findChessboardCornersSB(vis, PATTERN, flags=0)
            if a is None or not ok or worst_point(a, r, t) > WRONG_PX: continue
            bq = bq.reshape(-1, 2)
            if np.linalg.norm(a[0] - project(POINTS[:1], r, t)[0]) > np.linalg.norm(a[-1] - project(POINTS[:1], r, t)[0]): a = a[::-1].copy()
            if np.linalg.norm(bq[0] - project(POINTS[:1], rv, tv, VIS_K, VIS_D)[0]) > np.linalg.norm(bq[-1] - project(POINTS[:1], rv, tv, VIS_K, VIS_D)[0]): bq = bq[::-1].copy()
            pt.append(a); pv.append(bq)
        obj = [POINTS.astype(np.float32)] * VIEWS; it = [p.reshape(-1, 1, 2).astype(np.float32) for p in pt]; iv = [p.reshape(-1, 1, 2).astype(np.float32) for p in pv]
        _, Kt, dt, _, _ = cv2.calibrateCamera(obj, it, (W, H), None, None); _, Kv, dv, _, _ = cv2.calibrateCamera(obj, iv, VIS_SIZE, None, None)
        rms, *_rest = cv2.stereoCalibrate(obj, it, iv, Kt, dt, Kv, dv, (W, H), flags=cv2.CALIB_FIX_INTRINSIC, criteria=(cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 100, 1e-6))
        R2, T2 = _rest[4], _rest[5].ravel()
        rot = float(np.degrees(np.linalg.norm(cv2.Rodrigues(R2 @ R_TV.T)[0])))
        # what the user cares about: a thermal pixel put on the visible image, for a point 1 m and 3 m away
        shift = {}
        px = np.array([[x, y] for x in (60, 190, 320, 450, 580) for y in (50, 150, 256, 360, 460)], np.float64)      # thermal pixels
        for z in (1000.0, 3000.0, 10000.0):
            def to_visible(Kt_, dt_, R_, T_, Kv_, dv_):
                n = cv2.undistortPoints(px.reshape(-1, 1, 2), Kt_, dt_).reshape(-1, 2); X = np.hstack([n, np.ones((len(n), 1))]) * z
                return project(X, cv2.Rodrigues(R_)[0], T_, Kv_, dv_)
            d = np.linalg.norm(to_visible(K, DIST, R_TV, T_TV, VIS_K, VIS_D) - to_visible(Kt, dt, R2, T2, Kv, dv), axis=1)
            shift[str(int(z))] = dict(median=float(np.median(d)), worst=float(d.max()))
        rows.append(dict(rms=float(rms), translation_error_mm=float(np.linalg.norm(T2 - T_TV)), baseline_error_mm=float(abs(np.linalg.norm(T2) - 60.0)), rotation_error_deg=rot, overlay_px=shift))
    return rows

TASKS = [("conversion", task_conversion), ("contrast", task_contrast), ("blur", task_blur), ("spread", task_spread), ("polarity", task_polarity), ("room", task_room)]
TASKS += [(f"cal.{n}.{p}", (lambda n=n, p=p: calibration(n, p))) for n in CAL for p in (0, 1)] + [(f"ext.{p}", (lambda p=p: extrinsics(p))) for p in (0, 1)]

if __name__ == "__main__":
    if sys.argv[1] == "merge":
        out = {}
        for name, _ in TASKS: out[name] = json.load(open(f"{HERE}/results/{name}.json"))
        merged = {k: v for k, v in out.items() if not k.startswith(("cal.", "ext."))}
        merged["calibration"] = {n: {key: [x for p in (0, 1) for x in out[f"cal.{n}.{p}"][key]] for key in out[f"cal.{n}.0"]} for n in CAL}
        merged["extrinsics"] = out["ext.0"] + out["ext.1"]; merged["opencv"] = cv2.__version__; merged["views"] = N; merged["runs"] = RUNS; merged["views_per_run"] = VIEWS
        json.dump(merged, open(f"{HERE}/results/results.json", "w"), indent=1, allow_nan=False); print("merged")
    else:
        k, m = int(sys.argv[1]), int(sys.argv[2])
        for i, (name, fn) in enumerate(TASKS):
            path = f"{HERE}/results/{name}.json"
            if i % m != k or os.path.exists(path): continue
            t0 = time.time(); res = fn(); json.dump(res, open(path, "w"), indent=1, allow_nan=False); print(name, round(time.time() - t0), "s", flush=True)
