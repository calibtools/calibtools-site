"""One simulated 14-bit frame of each plate through thermal_detect.py. `python detect_demo.py`"""
import numpy as np, cv2
import lab
from thermal_detect import stretch, find_checkerboard, find_dots, pattern_contrast

rng = np.random.default_rng(3)
r, t = lab.pose(rng)
for name, tex, find in (("checkerboard", lab.spread(lab.checker_texture(), 1.0), find_checkerboard),
                        ("dot grid", lab.spread(lab.dots_texture(20.0), 1.0), find_dots)):
    frame = lab.frame14(lab.pattern(r, t, tex), rng)            # uint16, 300 counts of pattern on 7600
    top8 = (frame >> 6).astype(np.uint8)
    img8 = stretch(frame)
    before, after = find(top8, lab.PATTERN), find(img8, lab.PATTERN)
    print(f"{name}: top 8 bits found {before is not None}, stretched found {after is not None}")
    if after is not None:
        print(f"  contrast {pattern_contrast(top8, after):.0f} gray levels in the top 8 bits, {pattern_contrast(img8, after):.0f} after the stretch")
        print(f"  mean distance from the true points {lab.point_error(after, r, t):.2f} px, worst {lab.worst_point(after, r, t):.2f} px")
