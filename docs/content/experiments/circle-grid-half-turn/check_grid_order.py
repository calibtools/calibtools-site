"""Check how cv2.findCirclesGrid numbered a circle grid, image by image or pair by pair.

  python3 check_grid_order.py COLS ROWS [--asymmetric] LEFT_FOLDER [RIGHT_FOLDER] [--mount-deg 180]

COLS and ROWS are the pattern size as findCirclesGrid takes it: circles per row, then rows. For each
image: whether the grid was found, which labeling of the lattice fits the detected points as a plane
(the homography test), how well OpenCV's own numbering fits, and the direction of the first row in
the image. With a second folder, images are paired by sorted file name and the pair is flagged when
the two cameras numbered the board from opposite ends. --mount-deg is how far the right camera is
rolled relative to the left one, if it is mounted turned.
"""
import sys, glob, os, numpy as np, cv2


def object_points(cols, rows, pitch, asym):
    if asym:
        return np.array([[(2 * j + i % 2) * pitch, i * pitch, 0] for i in range(rows) for j in range(cols)], np.float32)
    return np.array([[j * pitch, i * pitch, 0] for i in range(rows) for j in range(cols)], np.float32)


def candidate_labelings(cols, rows, asym):
    """Index orders a detector could return for the same lattice. A symmetric grid can be numbered from any
    corner: turned, or mirrored, which for a flat board is the same as seen from behind, and each of those
    is a valid pose. 'rows_swapped' is the even-row asymmetric grid numbered from the offset row, which is
    not a pose of the board at all."""
    idx = np.arange(cols * rows).reshape(rows, cols)
    out = {'canonical': idx.ravel(), 'rot180': idx[::-1, ::-1].ravel()}
    if not asym:
        out['mirror_x'] = idx[:, ::-1].ravel(); out['mirror_y'] = idx[::-1, :].ravel()
    if not asym and cols == rows:
        out['rot90'] = np.rot90(idx, 1).ravel(); out['rot270'] = np.rot90(idx, 3).ravel()
        out['transpose'] = idx.T.ravel(); out['antitranspose'] = idx[::-1, ::-1].T.ravel()
    if asym and rows % 2 == 0:
        sw = idx.reshape(rows // 2, 2, cols)[:, ::-1, :].reshape(rows, cols)
        out['rows_swapped'] = sw.ravel(); out['rows_swapped_rot180'] = sw[::-1, ::-1].ravel()
    return out


def homography_fit(obj_xy, pts):
    Hm, _ = cv2.findHomography(obj_xy, pts, 0)
    p = cv2.perspectiveTransform(obj_xy.reshape(-1, 1, 2), Hm).reshape(-1, 2)
    return float(np.sqrt(((p - pts) ** 2).sum(1).mean()))


def best_labeling(pts, cols, rows, asym):
    """The labeling whose planar fit to the detected points is best. Ties (within 0.05 px) go to the
    canonical order: a symmetric grid cannot tell its orientations apart by geometry."""
    obj = object_points(cols, rows, 1.0, asym)[:, :2]
    fits = {k: homography_fit(obj[perm], pts) for k, perm in candidate_labelings(cols, rows, asym).items()}
    best = min(fits, key=fits.get)
    if fits['canonical'] <= fits[best] + 0.05:
        best = 'canonical'
    perm = candidate_labelings(cols, rows, asym)[best]
    if best.startswith('rows_swapped'):
        best = 'rows_swapped'
    return best, fits['canonical'], perm


def row_angle(pts, cols):
    d = pts[cols - 1] - pts[0]
    return float(np.degrees(np.arctan2(d[1], d[0])))


def col_angle(pts, cols, rows):
    d = pts[cols * (rows - 1)] - pts[0]
    return float(np.degrees(np.arctan2(d[1], d[0])))


def angle_diff(a, b):
    return abs((a - b + 180) % 360 - 180)


def align_to_left(left, right, cols, rows, asym, mount_deg=0.0):
    """Reorder the right camera's points so the board is numbered from the same physical corner as in the
    left image. Only rigid labelings are tried: for a symmetric grid the two or four ways of numbering it
    are all valid poses, and the one whose first row points the same way as in the left image is kept."""
    tr, tc = row_angle(left, cols) + mount_deg, col_angle(left, cols, rows) + mount_deg
    best, best_d = right, 1e9
    for k, perm in candidate_labelings(cols, rows, asym).items():
        if k.startswith('rows_swapped'):
            continue
        cand = right[perm_inverse(perm)]
        d = angle_diff(row_angle(cand, cols), tr) + angle_diff(col_angle(cand, cols, rows), tc)
        if d < best_d:
            best, best_d = cand, d
    return best, best_d


def perm_inverse(perm):
    inv = np.empty_like(perm); inv[perm] = np.arange(len(perm)); return inv


def detect(path, cols, rows, asym):
    im = cv2.imread(path, 0)
    flags = cv2.CALIB_CB_ASYMMETRIC_GRID if asym else cv2.CALIB_CB_SYMMETRIC_GRID
    ok, c = cv2.findCirclesGrid(im, (cols, rows), flags=flags)
    return c.reshape(-1, 2) if ok else None


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    asym = '--asymmetric' in sys.argv
    mount = float(sys.argv[sys.argv.index('--mount-deg') + 1]) if '--mount-deg' in sys.argv else 0.0
    cols, rows = int(args[0]), int(args[1])
    folders = args[2:]
    files = [sorted(glob.glob(os.path.join(f, '*.png')) + glob.glob(os.path.join(f, '*.jpg'))) for f in folders]
    print(f'OpenCV {cv2.__version__}, grid {cols} x {rows}, {"asymmetric" if asym else "symmetric"}'
          + ('' if rows % 2 or not asym else '  (even number of rows: the detector can number it from the offset row)'))
    print(f'{"image":<14}{"found":<7}{"OpenCV order fits":<19}{"best labeling":<16}{"first row points":<18}' + ('pair' if len(folders) > 1 else ''))
    counts, disagree = {}, 0
    for i, left in enumerate(files[0]):
        pts = detect(left, cols, rows, asym)
        name = os.path.basename(left)
        if pts is None:
            print(f'{name:<14}{"no":<7}'); continue
        kind, fit, _ = best_labeling(pts, cols, rows, asym)
        counts[kind] = counts.get(kind, 0) + 1
        line = f'{name:<14}{"yes":<7}{fit:<19.2f}{kind:<16}{row_angle(pts, cols):<18.0f}'
        if len(folders) > 1:
            r = detect(files[1][i], cols, rows, asym)
            if r is None:
                line += 'right not found'
            else:
                d = angle_diff(row_angle(r, cols), row_angle(pts, cols) + mount) + angle_diff(col_angle(r, cols, rows), col_angle(pts, cols, rows) + mount)
                same = d < 90
                disagree += not same
                line += 'same corner' if same else 'other corner: reorder right'
        print(line)
    print('labelings:', counts, (f'| pairs numbered from different corners: {disagree} of {len(files[0])}' if len(folders) > 1 else ''))


if __name__ == '__main__':
    main()
