"""Clip 6 came back from Higgsfield with a hard cut in it: a wide view of the map, then a close view of the
component being renewed. This replaces the cut with a push-in: the wide view moves in on the component while the
close view arrives underneath it, so the film stays one shot.
Usage: python media/fix-cut.py <raw clip> <fixed clip>   (needs ffmpeg, opencv, numpy)"""
import sys, os, glob, subprocess, tempfile, shutil
import cv2, numpy as np

src, dst = sys.argv[1], sys.argv[2]
CUT = 37                    # last frame of the wide view (1-based)
LEAD, EXTRA = 12, 14        # real frames that already push in, then new frames that finish the move
SCALE = 1.5                 # how much larger the component is in the close view
PA, PB = (.6625, .44), (.637, .41)   # the component's centre in the wide view and in the close view

tmp = tempfile.mkdtemp()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-fps_mode', 'passthrough', os.path.join(tmp, 'i%03d.png')], check=True)
frames = [cv2.imread(f) for f in sorted(glob.glob(os.path.join(tmp, 'i*.png')))]
h, w = frames[0].shape[:2]
ease = lambda t: t * t * t * (t * (6 * t - 15) + 10)
sstep = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
edge = np.zeros((h, w), np.float32); edge[40:h - 40, 40:w - 40] = 1; edge = cv2.GaussianBlur(edge, (0, 0), 26)
close = frames[CUT].astype(np.float32)

def warp(img, s, frm, to):
    M = np.float32([[s, 0, to[0] - s * frm[0]], [0, s, to[1] - s * frm[1]]])
    return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)

out, n = frames[:CUT - LEAD], LEAD + EXTRA
for k in range(1, n + 1):
    t = k / (n + 1); e = ease(t)
    a = frames[min(CUT - 1, CUT - LEAD - 1 + k)].astype(np.float32)
    pa, pb = (PA[0] * w, PA[1] * h), (PB[0] * w, PB[1] * h)
    at = (pa[0] + (pb[0] - pa[0]) * e, pa[1] + (pb[1] - pa[1]) * e)
    A = warp(a, SCALE ** e, pa, at)
    B = warp(close, SCALE ** (e - 1), pb, at)
    m = warp(edge, SCALE ** (e - 1), pb, at) if e < .999 else edge * 0 + 1
    m = np.clip(m + sstep(.86, 1, t), 0, 1) * sstep(.38, .92, t)
    out.append(np.clip(A + (B - A) * m[..., None], 0, 255).astype(np.uint8))
out += frames[CUT:]
for i, f in enumerate(out): cv2.imwrite(os.path.join(tmp, 'o%03d.png' % (i + 1)), f)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '24', '-i', os.path.join(tmp, 'o%03d.png'), '-c:v', 'libx264', '-crf', '10', '-preset', 'slow', '-pix_fmt', 'yuv420p', dst], check=True)
shutil.rmtree(tmp)
print(len(frames), '->', len(out), 'frames')
