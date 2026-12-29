"""Turns the nine Higgsfield clips in media/source into the scroll frames the page scrubs through,
and into one continuous film (source/enterprise-film.mp4).
Usage: python media/build-frames.py   (needs ffmpeg, opencv, numpy)

The clips were generated as one take: each starts from the last frame of the one before. Two things
still have to be put right at every join, or the film visibly jumps there:
  1. Seedance re-frames its start image by about 1.4%. Each clip is measured against the frame it
     started from and brought back into register; the correction eases out to nothing by the end of the
     clip, so the next join starts clean.
  2. It also redraws fine texture (bark, moss, soil). Over the first few frames the previous clip's last
     frame, moved to follow the camera, is dissolved into the new clip.
  3. In the fast shots (up into the canopy, down the trunk, the final ascent) the picture moves 30 to 100
     pixels from one frame to the next, which reads as jitter when scrubbed by hand. Wherever two frames
     are more than STEP pixels apart, in-between frames are synthesised along the motion between them
     (optical flow), so no step on screen is larger than that. The manifest's "k" lists where each
     original frame now sits, so the page's timeline can still name frames by their original number.
     The film file keeps the original frames only.
The page opens on the great tree, so the walk up to it from the fork (the first OPEN frames of clip 1) is
left out of the scroll frames; the film file keeps it.
The first frame of every clip after the first repeats the previous one and is dropped.
Frames are enlarged from 720p to 1600 wide in the same resampling step, then lightly sharpened.
They are written to f.new and swapped in at the end, so the page keeps working during a rebuild."""
import os, shutil, subprocess, time, json
import cv2, numpy as np

os.chdir(os.path.dirname(os.path.abspath(__file__)))
W, H, QUALITY, BLEND = 1600, 900, 74, 6
STEP, MOST = 12, 7          # in-betweens: the largest step allowed between frames (px at output size), and the most added between two frames
IDS = 'abcdefghi'
OPEN = {'a': 67}             # frames at the head of a clip that the page does not use

def read(path):
    cap, out = cv2.VideoCapture(path), []
    while True:
        ok, f = cap.read()
        if not ok: break
        out.append(f)
    return out

def register(a, b):
    """The similarity transform (3x3) that lays frame a over frame b."""
    orb = cv2.ORB_create(6000)
    ka, da = orb.detectAndCompute(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), None)
    kb, db = orb.detectAndCompute(cv2.cvtColor(b, cv2.COLOR_BGR2GRAY), None)
    m = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True).match(da, db)
    pa, pb = np.float32([ka[x.queryIdx].pt for x in m]), np.float32([kb[x.trainIdx].pt for x in m])
    M, inl = cv2.estimateAffinePartial2D(pa, pb, method=cv2.RANSAC, ransacReprojThreshold=1.5)
    if M is None or inl.sum() < 120: return None
    return np.vstack([M, [0, 0, 1]])

smooth = lambda t: t * t * (3 - 2 * t)

flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); flow.setFinestScale(1)
GRID = np.dstack(np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32)))
half = lambda f: cv2.cvtColor(cv2.resize(f, (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
def between(a, b):
    """The frames to insert between a and b, each warped part of the way along the motion from one to the other."""
    ga, gb = half(a), half(b)
    f01 = flow.calc(ga, gb, None)
    far = float(np.percentile(np.hypot(f01[..., 0], f01[..., 1]), 80)) * 2          # how far most of the picture moves, in output pixels
    n = int(min(MOST, max(0, np.ceil(far / STEP) - 1)))
    if not n: return []
    f10 = flow.calc(gb, ga, None)
    f01, f10 = (cv2.resize(f, (W, H), interpolation=cv2.INTER_LINEAR) * 2 for f in (f01, f10))
    out = []
    for i in range(1, n + 1):
        t = i / (n + 1)
        wa = cv2.remap(a, GRID - (1 - t) * t * f01 + t * t * f10, None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        wb = cv2.remap(b, GRID + (1 - t) * (1 - t) * f01 - t * (1 - t) * f10, None, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        out.append(cv2.addWeighted(wa, 1 - t, wb, t, 0))
    return out
shutil.rmtree('f.new', ignore_errors=True)
film = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '24', '-i', '-',
                         '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-crf', '15', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'source/enterprise-film.mp4'], stdin=subprocess.PIPE)
clips, last, shown = [], None, None
for n, cid in enumerate(IDS, 1):
    src = f'source/c{n}.mp4'
    if not os.path.exists(src): continue
    cur = read(src); h, w = cur[0].shape[:2]
    up = np.diag([W / w, H / h, 1.0])                 # 720p -> output size
    os.makedirs(f'f.new/{cid}')
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-i', '-', '-vf', 'unsharp=5:5:0.55:5:5:0',
                            '-fps_mode', 'passthrough', '-c:v', 'libwebp', '-quality', str(QUALITY), '-compression_level', '4', '-preset', 'photo', f'f.new/{cid}/%03d.webp'], stdin=subprocess.PIPE)
    M0 = register(cur[0], last) if last is not None else None
    if last is not None and M0 is None: print(f'clip {cid}: could not be registered against the previous clip; left as it is')
    I, N, count, where = np.eye(3), len(cur), 0, []
    for k in range(0 if last is None else 1, N):
        C = I if M0 is None else M0 + (I - M0) * smooth(k / (N - 1))       # the correction eases out over the clip
        out = cv2.warpAffine(cur[k], (up @ C)[:2], (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
        if M0 is not None and k <= BLEND:
            A = register(cur[k], last)                                      # where the camera has got to since the join
            if A is not None:
                T = (up @ C @ np.linalg.inv(A))[:2]
                old = cv2.warpAffine(last, T, (W, H), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
                have = cv2.warpAffine(np.ones((h, w), np.float32), T, (W, H), flags=cv2.INTER_LINEAR)
                keep = ((1 - smooth(k / (BLEND + 1))) * have)[..., None]
                out = np.clip(out + (old.astype(np.float32) - out) * keep, 0, 255).astype(np.uint8)
        if k < OPEN.get(cid, 0): film.stdin.write(out.tobytes()); continue
        if shown is not None:
            for mid in between(shown, out): enc.stdin.write(mid.tobytes()); count += 1
        where.append(count)
        enc.stdin.write(out.tobytes()); film.stdin.write(out.tobytes()); count += 1; shown = out
    enc.stdin.close(); enc.wait()
    last = cur[-1]
    clips.append({'id': cid, 'n': count, 'k': where})
    print(f'clip {cid}: {len(where)} frames, {count} with in-betweens' + ('' if M0 is None else f', re-framed by {np.hypot(M0[0, 0], M0[1, 0]):.4f}'))
film.stdin.close(); film.wait()
shutil.rmtree('f', ignore_errors=True); os.rename('f.new', 'f')
json.dump({'v': int(time.time()), 'size': [W, H], 'clips': clips}, open('manifest.json', 'w'), separators=(',', ':'))   # v changes on every build, so browsers never mix old and new frames
print(open('manifest.json').read())
