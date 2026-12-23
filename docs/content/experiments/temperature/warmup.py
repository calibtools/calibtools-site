"""The warm-up watch. Camera and board fixed, one frame a minute for 60 minutes while the camera's focal length rises
by 0.3 % and its principal point moves 1.8 px along the usual first-order curve (time constant 12 minutes); and a
control run of 61 frames with nothing drifting, to measure the floor of the scale fit. Frames go to /tmp/temperature/
warmup/ and /tmp/temperature/steady/ for warmup_check.py; the fitted curves go to results/warmup.json. About 30 s."""
import os, json, numpy as np, cv2
import lab
from warmup_check import scale_and_shift

MINUTES, TAU, F_END_PCT, PP_END = 60, 12.0, 0.30, (1.5, -1.0)
rng = np.random.default_rng(7)
cold = lab.Lens()
r, t = lab.look_at(cold.rays_of(np.array([[lab.W / 2, lab.H / 2]]))[0] * 1000.0, 15.0, rng, 5.0)   # board 1 m out, tilted 15 deg
center = np.array([lab.W / 2, lab.H / 2])

def run(folder, drifting):
    os.makedirs(folder, exist_ok=True)
    pts, truth = [], []
    for m in range(MINUTES + 1):
        a = 1 - np.exp(-m / TAU) if drifting else 0.0
        lens = lab.Lens(scale_pct=F_END_PCT * a, pp_shift=(PP_END[0] * a, PP_END[1] * a))
        img = lab.render(lens, r, t, rng)
        cv2.imwrite(f"{folder}/frame_{m:03d}.png", img)
        pts.append(lab.detect(img)); truth.append((F_END_PCT * a * 1e4, PP_END[0] * a, PP_END[1] * a))
    out = []
    for m, p in enumerate(pts):
        ppm, d, res = scale_and_shift(pts[0], p, center)
        out.append({"min": m, "scale_ppm": float(ppm), "shift_px": [float(d[0]), float(d[1])], "fit_rms_px": res,
                    "true_scale_ppm": truth[m][0], "true_shift_px": [truth[m][1], truth[m][2]]})
    return out

warm = run("/tmp/temperature/warmup", True)
steady = run("/tmp/temperature/steady", False)
scale_err = [w["scale_ppm"] - w["true_scale_ppm"] for w in warm]
json.dump({"opencv": cv2.__version__, "minutes": MINUTES, "tau_min": TAU, "f_end_pct": F_END_PCT, "pp_end_px": list(PP_END),
           "board_distance_mm": 1000.0, "board_tilt_deg": 15.0, "corners": int(lab.CB[0] * lab.CB[1]),
           "warmup": warm, "steady": steady,
           "scale_fit_error_ppm": {"mean": float(np.mean(scale_err)), "std": float(np.std(scale_err)), "max_abs": float(np.max(np.abs(scale_err)))},
           "steady_scale_ppm": {"std": float(np.std([s["scale_ppm"] for s in steady])), "max_abs": float(np.max(np.abs([s["scale_ppm"] for s in steady])))},
           "steady_shift_px": {"max_abs": float(np.max(np.abs([s["shift_px"] for s in steady])))}},
          open("results/warmup.json", "w"), indent=1)
print("warm-up: fitted scale at 10/30/60 min", [round(warm[m]["scale_ppm"]) for m in (10, 30, 60)], "true", [round(warm[m]["true_scale_ppm"]) for m in (10, 30, 60)])
print("scale fit error ppm: mean %.1f std %.1f max %.1f" % (np.mean(scale_err), np.std(scale_err), np.max(np.abs(scale_err))))
print("steady run: scale std %.1f ppm, max |scale| %.1f ppm, max |shift| %.3f px" % (np.std([s["scale_ppm"] for s in steady]), np.max(np.abs([s["scale_ppm"] for s in steady])), np.max(np.abs([s["shift_px"] for s in steady]))))
