"""Range error of a continuous-wave ToF pixel that receives one extra, indirect return. `python multipath.py`"""
import numpy as np

def multipath_error_mm(d_m, indirect_fraction, extra_path_m, f_mod_hz):
    """Two returns added as phasors: the direct one from d_m, and a weaker one that travelled extra_path_m further in total."""
    unamb = 299792458.0 / (2 * f_mod_hz)            # unambiguous range in m
    k = 2 * np.pi / unamb
    phasor = np.exp(1j * k * d_m) + indirect_fraction * np.exp(1j * k * (d_m + extra_path_m / 2))
    return ((np.angle(phasor) / k) % unamb - d_m) * 1000

if __name__ == "__main__":
    paths = (0.2, 0.5, 1.0, 2.0, 4.0)
    for f in (20e6, 100e6):
        print(f"{f / 1e6:.0f} MHz, direct return at 1 m; extra path " + "  ".join(f"{p:>4} m" for p in paths))
        for frac in (0.02, 0.05, 0.10, 0.20):
            print(f"  {frac * 100:>3.0f} % indirect light       " + "  ".join(f"{multipath_error_mm(1.0, frac, p, f):>+6.0f}" for p in paths) + "  mm")
