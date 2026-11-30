"""Which dictionary is on this board? Run: python sweep.py frame.png"""
import sys
import cv2

def sweep(gray):
    hits = []
    for name in sorted(n for n in dir(cv2.aruco) if n.startswith("DICT_")):
        d = cv2.aruco.getPredefinedDictionary(getattr(cv2.aruco, name))
        _, ids, _ = cv2.aruco.ArucoDetector(d).detectMarkers(gray)
        if ids is not None and len(ids) >= 4:
            ids = sorted(int(i) for i in ids.ravel())
            hits.append((name, len(ids), ids[0], ids[-1]))
            print(f"{name}: {len(ids)} markers, ids {ids[0]} to {ids[-1]}")
    if not hits:
        print("no dictionary decodes four markers or more")
    return hits

if __name__ == "__main__":
    sweep(cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE))
