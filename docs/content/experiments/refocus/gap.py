"""From results/sessions.json: how far the focal-only touch-up and the full recalibration are from each other, over the
whole image and over the part of it the board covered, and the same for the old calibration. Writes results/gap.json."""
import json, numpy as np, cv2
from scipy.optimize import least_squares
import lab

def gap(K_a, d_a, K_b, d_b, box=None, step=20):
    W, H = lab.W, lab.H
    px = np.array([(x, y) for y in np.arange(step / 2, H, step) for x in np.arange(step / 2, W, step)], np.float64)
    rays = cv2.undistortPoints(px.reshape(-1, 1, 2), K_a, d_a).reshape(-1, 2); rays = np.c_[rays, np.ones(len(rays))]
    def resid(w):
        R, _ = cv2.Rodrigues(w)
        return (cv2.projectPoints(rays @ R.T, np.zeros(3), np.zeros(3), K_b, d_b)[0].reshape(-1, 2) - px).ravel()
    sol = least_squares(resid, np.zeros(3), method="lm")
    e = np.linalg.norm(resid(sol.x).reshape(-1, 2), axis=1)
    if box is not None:
        inside = (px[:, 0] >= box[0]) & (px[:, 1] >= box[1]) & (px[:, 0] <= box[2]) & (px[:, 1] <= box[3])
        e = e[inside]
    return float(e.mean()), float(e.max())

if __name__ == "__main__":
    data = json.load(open("results/sessions.json"))
    rows = []
    for r in data["results"]:
        K_n, d_n = np.array(r["recalibrated"]["K"]), np.array(r["recalibrated"]["dist"]); box = r["recalibrated"]["covered_px"]
        K_t, d_t = np.array(r["touch_up"]["5"]["K"]), np.array(r["touch_up"]["5"]["dist"])
        K_a, d_a = np.array(r["far"]["K"]), np.array(r["far"]["dist"])
        rows.append({"session": r["session"], "touch_vs_recal_all": gap(K_t, d_t, K_n, d_n), "touch_vs_recal_covered": gap(K_t, d_t, K_n, d_n, box),
                     "old_vs_recal_covered": gap(K_a, d_a, K_n, d_n, box), "pp_move_px": float(np.hypot(K_n[0, 2] - K_a[0, 2], K_n[1, 2] - K_a[1, 2])),
                     "covered_px": box})
    json.dump({"rows": rows}, open("results/gap.json", "w"), indent=1)
    med = lambda k, i: float(np.median([x[k][i] for x in rows])); mx = lambda k, i: float(max(x[k][i] for x in rows))
    print(f"touch-up (5 views) against full recalibration, whole image: mean {med('touch_vs_recal_all', 0):.2f} worst {med('touch_vs_recal_all', 1):.2f} px (worst over sessions {mx('touch_vs_recal_all', 1):.2f})")
    print(f"  over the area the board covered: mean {med('touch_vs_recal_covered', 0):.3f} worst {med('touch_vs_recal_covered', 1):.2f} px (over sessions the mean reaches {mx('touch_vs_recal_covered', 0):.2f}, the worst {mx('touch_vs_recal_covered', 1):.2f})")
    print(f"old calibration against full recalibration over the covered area: mean {med('old_vs_recal_covered', 0):.2f} worst {med('old_vs_recal_covered', 1):.2f} px")
    print(f"principal point, recalibrated against old: median move {np.median([x['pp_move_px'] for x in rows]):.2f} px, max {max(x['pp_move_px'] for x in rows):.2f}")
    print("covered area, median box:", np.median([x["covered_px"] for x in rows], 0).round(0))
