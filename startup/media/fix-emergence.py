"""Rebuilds the middle of the emergence clip (chrysalis -> butterfly) as one long, aligned dissolve.

The generated clip source/cd.mp4 holds two differently framed shots joined by a ten-frame dissolve
(frames 88-100), which reads as a cut when scrolled. This keeps the clean frames on either side and
replaces the join with a slow match dissolve: both shots are slowed, moved and scaled so the chrysalis
shell stays in one place and at one size, while a soft warm light rises through the change.

Usage: python fix-emergence.py <out_dir_for_png> [--sheet sheet.jpg]
Writes the new frames as t001.png ... (1600x900) and prints four numbers:
  source frames 1..N stay as they are, how many new frames follow, the source frame the rest resumes from, the last source frame.
fix-emergence.sh runs this and puts the frames in place.
Needs python with opencv (cv2) and numpy.
"""
import cv2, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source', 'cd.mp4')
OUT_W, OUT_H = 1600, 900

A_END, B_START = 87, 101          # last clean frame of the first shot, first clean frame of the second (1-based)
M = 64                            # length of the new dissolve, in frames
SLOW = .25                        # each shot eases down to / up from this speed across the dissolve
USED = int(M * (1 + SLOW) / 2)    # source frames each shot spends inside the dissolve (40)
A0, B1 = A_END - USED, B_START + USED
SHELL_A = (845, 515, 150, 236)    # the empty chrysalis shell in frame A_END: centre x, y, box w, h (1920x1080)
SHELL_B = (772, 460, 136, 190)    # the same shell in frame B_START
RATIO = 1.17                      # how much larger the shell is in the first shot
SUN = (.77, .19)                  # where the light comes from in the second shot


def read_all(path):
    cap = cv2.VideoCapture(path); frames = []
    while True:
        ok, f = cap.read()
        if not ok: break
        frames.append(f)
    return frames


def track(frames, start, box, stop, step):
    """Follows the shell from frame `start` to `stop` by matching its picture frame to frame."""
    cx, cy, w, h = box; pts = {start: (float(cx), float(cy))}
    def patch(f, x, y): return f[int(y - h / 2):int(y + h / 2), int(x - w / 2):int(x + w / 2)]
    tpl = cv2.cvtColor(patch(frames[start - 1], cx, cy), cv2.COLOR_BGR2GRAY)
    x, y = float(cx), float(cy); R = 28
    for k in range(start + step, stop + step, step):
        g = cv2.cvtColor(frames[k - 1], cv2.COLOR_BGR2GRAY)
        x0, y0 = int(x - w / 2 - R), int(y - h / 2 - R)
        win = g[y0:y0 + h + 2 * R, x0:x0 + w + 2 * R]
        res = cv2.matchTemplate(win, tpl, cv2.TM_CCOEFF_NORMED)
        _, score, _, loc = cv2.minMaxLoc(res)
        x, y = x0 + loc[0] + w / 2, y0 + loc[1] + h / 2
        pts[k] = (x, y)
        new = cv2.cvtColor(patch(frames[k - 1], x, y), cv2.COLOR_BGR2GRAY)
        if new.shape == tpl.shape: tpl = cv2.addWeighted(tpl, .6, new, .4, 0)   # follow slow changes without drifting
    ks = sorted(pts); arr = np.array([pts[k] for k in ks])
    fx = np.polyfit(ks, arr[:, 0], 3); fy = np.polyfit(ks, arr[:, 1], 3)        # a smooth path through the matches
    return lambda t: (float(np.polyval(fx, t)), float(np.polyval(fy, t)))


def sample(frames, t):
    """Frame at a fractional time: neighbours blended."""
    i = int(np.floor(t)); f = t - i
    a = frames[min(len(frames), max(1, i)) - 1]
    if f < 1e-4: return a.astype(np.float32)
    b = frames[min(len(frames), i + 1) - 1]
    return cv2.addWeighted(a, 1 - f, b, f, 0).astype(np.float32)


def place(img, p, s, P):
    """Scales the frame by s about the point p and moves p to P."""
    mat = np.float32([[s, 0, P[0] - s * p[0]], [0, s, P[1] - s * p[1]]])
    return cv2.warpAffine(img, mat, (img.shape[1], img.shape[0]), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT_101)


def smooth(x):
    x = min(1.0, max(0.0, x)); return x * x * x * (x * (x * 6 - 15) + 10)


def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    sheet = sys.argv[sys.argv.index('--sheet') + 1] if '--sheet' in sys.argv else None
    frames = read_all(SRC); H, W = frames[0].shape[:2]
    pa = track(frames, A_END, SHELL_A, A0 - 2, -1)
    pb = track(frames, B_START, SHELL_B, B1 + 2, 1)

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - SUN[0] * W) / W) ** 2 + ((yy - SUN[1] * H) / W) ** 2)
    glow = np.clip(1 - d / .95, 0, 1) ** 2.2
    warm = np.dstack([glow * 150, glow * 205, glow * 255]).astype(np.float32)      # BGR: a pale gold

    made = []
    for k in range(1, M + 1):
        u = k / M
        ta = A0 + k - (1 - SLOW) * k * k / (2 * M)                # first shot: full speed, easing down
        tb = B_START + SLOW * k + (1 - SLOW) * k * k / (2 * M)    # second shot: easing up to full speed
        e = smooth(u)                                             # how far the framing has moved from shot one to shot two
        w = smooth((u - .14) / .72)                               # how much of shot two shows
        a, b = pa(ta), pb(tb)
        P = (a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e)
        size = 1 + (1 / RATIO - 1) * e                            # shell size, relative to shot one
        fa = place(sample(frames, ta), a, size, P)
        fb = place(sample(frames, tb), b, size * RATIO, P)
        img = fa * (1 - w) + fb * w
        amp = .30 * np.sin(np.pi * u) ** 1.6                      # light rising through the change, gone by its end
        img = 255 - (255 - img) * (1 - warm * amp / 255)          # screen blend
        img = cv2.resize(np.clip(img, 0, 255).astype(np.uint8), (OUT_W, OUT_H), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(out, f't{k:03d}.png'), img); made.append(img)

    if sheet:
        pick = [frames[A0 - 1]] + [made[i] for i in range(3, M, 4)][:10] + [frames[B1]]
        tiles = [cv2.resize(f, (480, 270), interpolation=cv2.INTER_AREA) for f in pick[:12]]
        rows = [np.hstack(tiles[i:i + 4]) for i in range(0, 12, 4)]
        cv2.imwrite(sheet, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 86])
    print(A0, M, B1 + 1, len(frames))


if __name__ == '__main__':
    main()
