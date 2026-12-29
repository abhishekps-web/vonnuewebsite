/* Metamorphosis — the startup journey.
   Scrolling scrubs through one continuous piece of footage (six clips generated with
   Higgsfield, chained end to start, cut into frames by media/build-frames.sh), frame by frame.
   Frames are decoded ahead of the playhead, off the main thread, so drawing never waits.
   Everything is painted on one canvas. On top of the footage: pointer parallax, fireflies and dust that react to the pointer,
   thin "instrument" rings and labels pinned to the subject, and the story copy. */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const clamp01 = x => clamp(x, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const range = (a, b, x) => clamp01((x - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t);
const sstep = (a, b, x) => smooth(range(a, b, x));
const band = (a, b, x, edge = .012) => sstep(a, a + edge, x) * (1 - sstep(b - edge, b, x));

const root = document.documentElement, body = document.body;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const params = new URLSearchParams(location.search);
window.__journey = { ok: true };

/* ───────────────────────── Timeline ─────────────────────────
   Progress p runs 0 → 1 over the whole scroll. Clips are scrubbed; between clips the film
   rests on the join for a moment (it keeps creeping a few frames, so it never freezes). */
const REST = {            // where the film rests, in scroll progress
  canopy:    [0, .045],
  egg:       [.185, .265],
  caterpillar: [.40, .47],
  chrysalis: [.60, .68],
  butterfly: [.80, .86],
  sky:       [.928, .94],
  end:       [.988, 1],
};
const CHAPTERS = [.16, .275, .50, .69, .868, .955];   // egg, caterpillar, chrysalis, butterfly, flight, end
let lastP = -1;                                     // progress last frame, to notice the moment the butterfly takes off

/* What part of the frame to favour, and where to put it on screen.
   [p,  u, v (subject in the frame),  sx, sy (where it sits on a wide screen),  zoom,  w (how much frame width a tall screen keeps),  lift (tall screens: the frame may end above the copy)] */
const VIEWS = [
  [0,     .50, .50,   .50, .50,  1.00, .24, 0],
  [.045,  .50, .50,   .50, .50,  1.07, .24, 0],
  [.15,   .50, .47,   .52, .48,  1.03, .40, 0],
  [.195,  .497, .464, .60, .47,  1.18, .50, 1],
  [.265,  .497, .464, .60, .47,  1.26, .50, 1],
  [.40,   .49, .47,   .42, .52,  1.10, .56, 1],
  [.47,   .49, .47,   .42, .52,  1.16, .56, 1],
  [.60,   .574, .70,  .62, .60,  1.14, .50, 1],
  [.68,   .574, .70,  .62, .60,  1.21, .50, 1],
  [.80,   .265, .55,  .30, .53,  1.02, .52, 1],
  [.86,   .265, .55,  .30, .53,  1.07, .52, 1],
  [.928,  .50, .50,   .60, .48,  1.06, .36, 0],
  [.94,   .50, .50,   .58, .48,  1.08, .36, 0],
  [.965,  .49, .52,   .50, .60,  1.16, .30, 0],
  [1,     .47, .54,   .50, .71,  1.30, .30, 0],
];

/* Thin rings drawn around the subject while the film rests on it: nature, read as a system. */
const RINGS = [
  { a: .198, b: .266, u: .497, v: .464, r: .034, n: 3 },
  { a: .612, b: .682, u: .574, v: .705, r: .050, n: 3 },
];

/* Labels pinned to points in the frame. side: r, l, u (above) or d (below). */
const TAGS = [
  ['Idea workshops',        .535, .405, 'r', .204, .266],
  ['Opportunity mapping',   .458, .440, 'l', .214, .266],
  ['Technical feasibility', .532, .535, 'r', .224, .266],
  ['User research',         .385, .385, 'u', .408, .472],
  ['Rapid prototypes',      .455, .520, 'd', .418, .472],
  ['Validation sprints',    .530, .392, 'u', .428, .472],
  ['MVP roadmap',           .600, .535, 'd', .438, .472],
  ['Product design',           .552, .652, 'l', .612, .684],
  ['Web & mobile engineering', .596, .676, 'r', .622, .684],
  ['Cloud & DevOps',           .552, .704, 'l', .632, .684],
  ['AI & data',                .596, .730, 'r', .642, .684],
  ['Quality engineering',      .556, .758, 'l', .652, .684],
];

/* ───────────────────────── Footage ───────────────────────── */
const film = $('#gl');
const fctx = film.getContext('2d', { alpha: false });
const INK = '#06100E';
let IW = 1600, IH = 900, frames = [], total = 0, loadedCount = 0, firstBatch = 0, firstLoaded = 0;
const start = {}, count = {};

function buildTimeline(manifest) {
  [IW, IH] = manifest.size;
  for (const c of manifest.clips) { start[c.id] = total; count[c.id] = c.n; total += c.n; }
  frames = new Array(total);
  let i = 0;
  for (const c of manifest.clips) for (let k = 1; k <= c.n; k++) frames[i++] = { src: `media/f/${c.id}/${String(k).padStart(3, '0')}.webp?v=${manifest.v || 1}`, blob: null, bmp: null, busy: false, asked: false, keep: k === 1 };
}
const F = (id, k) => id in start ? clamp(k >= 0 ? start[id] + k : start[id] + count[id] + k, 0, total - 1) : total - 1;   // k < 0 counts back from the clip's last frame

/* Scroll progress → film frame. The film rests on each clip join (creeping a few frames) and
   runs through the clips in between. A monotone cubic through these points keeps the speed
   continuous, so the film never lurches when it enters or leaves a rest. */
let KEYS = [], TAN = [];
function buildKeys() {
  const R = REST;
  KEYS = [
    [R.canopy[0], F('a', 0)],        [R.canopy[1], F('a', 12)],
    [R.egg[0], F('a', -8)],          [R.egg[1], F('b', 6)],
    [R.caterpillar[0], F('b', -8)],  [R.caterpillar[1], F('c', 6)],
    [R.chrysalis[0], F('c', -8)],    [R.chrysalis[1], F('d', 6)],
    [.716, F('d', 47)],              [.772, F('d', 111)],             // the chrysalis dissolves into the butterfly across these frames (media/fix-emergence.py): nearly a full screen of scroll
    [R.butterfly[0], F('d', -8)],    [R.butterfly[1], F('e', 6)],
    [R.sky[0], F('e', -6)],          [R.sky[1], F('f', 4)],
    [R.end[0], F('f', -1)],          [R.end[1], F('f', -1)],
  ];
  const n = KEYS.length, d = [];
  for (let i = 0; i < n - 1; i++) d[i] = (KEYS[i + 1][1] - KEYS[i][1]) / (KEYS[i + 1][0] - KEYS[i][0]);
  TAN = new Array(n); TAN[0] = d[0]; TAN[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) TAN[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
}
function frameAt(p) {
  let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
  const [pa, ga] = KEYS[i], [pb, gb] = KEYS[i + 1], h = pb - pa, t = range(pa, pb, p), t2 = t * t, t3 = t2 * t;
  return clamp((2 * t3 - 3 * t2 + 1) * ga + (t3 - 2 * t2 + t) * h * TAN[i] + (3 * t2 - 2 * t3) * gb + (t3 - t2) * h * TAN[i + 1], 0, total - 1);
}
function viewAt(p) {
  let i = 0; while (i < VIEWS.length - 2 && p > VIEWS[i + 1][0]) i++;
  const a = VIEWS[i], b = VIEWS[i + 1], t = smooth(range(a[0], b[0], p));
  return { u: lerp(a[1], b[1], t), v: lerp(a[2], b[2], t), sx: lerp(a[3], b[3], t), sy: lerp(a[4], b[4], t), z: lerp(a[5], b[5], t), w: lerp(a[6], b[6], t), lift: lerp(a[7], b[7], t) };
}

/* Each frame is fetched once and kept compressed. Around the playhead a window of frames is
   kept decoded (more of them in the direction of travel), so a frame is always ready to draw. */
const smallDevice = Math.min(innerWidth, innerHeight) < 600 || (navigator.deviceMemory || 8) <= 4;
const AHEAD = smallDevice ? 18 : 40, BEHIND = smallDevice ? 6 : 12, JOBS = smallDevice ? 3 : clamp((navigator.hardwareConcurrency || 4) - 2, 3, 8);
const live = new Set();
let jobs = 0, centre = 0, heading = 1, edge = 0;
const inWindow = i => { const d = (i - centre) * heading; return d <= AHEAD + 2 && d >= -BEHIND - 2; };
function decode(i) {
  const f = frames[i]; if (!f || !f.blob || f.bmp || f.busy) return;
  f.busy = true; jobs++;
  createImageBitmap(f.blob).then(bmp => {
    if (f.keep || inWindow(i)) { f.bmp = bmp; live.add(i); dirty = true; } else bmp.close();
  }).catch(() => {}).finally(() => { f.busy = false; jobs--; });
}
function stock(g, speed) {                     // speed: frames per second, signed
  const c = clamp(Math.round(g), 0, total - 1);
  if ((c - edge) * heading > 0) edge = c; else if ((edge - c) * heading >= 4) { heading = -heading; edge = c; }
  centre = c;
  for (const i of live) if (!frames[i].keep && !inWindow(i)) { frames[i].bmp.close(); frames[i].bmp = null; live.delete(i); }
  // decode order: from just ahead of where the playhead will be in a moment, forwards; then the few frames right at it; then behind
  const skip = Math.min(AHEAD >> 1, Math.floor(Math.abs(speed) * .05));
  for (let d = skip; d <= AHEAD && jobs < JOBS; d++) decode(c + d * heading);
  for (let d = skip - 1; d >= 0 && jobs < JOBS; d--) decode(c + d * heading);
  for (let d = 1; d <= BEHIND && jobs < JOBS; d++) decode(c - d * heading);
}
function pick(i) {                             // the decoded frame nearest to i, preferring the ones already passed
  if (frames[i]?.bmp) return i;
  for (let d = 1; d < total; d++) { const a = i - d * heading, b = i + d * heading; if (frames[a]?.bmp) return a; if (frames[b]?.bmp) return b; }
  return -1;
}
function ask(i, onDone, tries = 0) {
  const f = frames[i]; if (!f || (f.asked && !tries)) return; f.asked = true;
  fetch(f.src).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then(b => { f.blob = b; loadedCount++; if (f.keep) decode(i); onDone && onDone(); })
    .catch(() => {                               // a dropped request is tried again before the frame is given up
      if (tries < 3) setTimeout(() => ask(i, onDone, tries + 1), 400 * (tries + 1));
      else { console.warn('[journey] frame missing:', f.src); onDone && onDone(); }
    });
}
function loadAll() {
  // first: the opening of the film and the first frame of every clip, so the page can open and any chapter jump lands on a picture
  const first = new Set();
  for (let i = 0; i < Math.min(total, 72); i++) first.add(i);
  for (const id in start) first.add(start[id]);
  firstBatch = first.size;
  for (const i of first) ask(i, () => { firstLoaded++; });
  // then everything else, a few at a time, in story order
  let next = 0, busy = 0;
  const pump = () => { while (busy < 8 && next < total) { const i = next++; if (frames[i].asked) continue; busy++; ask(i, () => { busy--; pump(); }); } };
  pump();
}

/* ───────────────────────── Layout of the frame on screen ───────────────────────── */
let W = 0, H = 0, portrait = false, dpr = 1, dirty = true;
function softwareRendering() {                     // no graphics acceleration: start light instead of switching mid-scroll
  try {
    const gl = document.createElement('canvas').getContext('webgl'); if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /basic render|swiftshader|llvmpipe|software/i.test(name);
  } catch { return false; }
}
const Q = { lite: params.has('lite') || (!params.has('full') && softwareRendering()) };   // lite: lighter picture for machines without graphics acceleration
const par = { x: 0, y: 0, tx: 0, ty: 0 };          // pointer parallax, eased
const P = { x: 0, y: 0, s: 1, w: 0, h: 0, banded: false };
function place(view) {
  const cover = Math.max(W / IW, H / IH);
  let s, x, y, banded = false;
  if (portrait) {
    // tall screens: the subject sits in the upper part and the frame may end above the copy, melting into the page
    s = Math.min(cover * 1.02, W / (IW * view.w)) * (1 + (view.z - 1) * .5);
    if (s * IH > H * .9) s = Math.max(s, cover * (1 + (view.z - 1) * .5) * 1.02);
    x = clamp(.5 * W - view.u * s * IW + par.x, W - s * IW, 0);
    if (s * IH >= H) { const want = .40 * H - view.v * s * IH + par.y; y = lerp(clamp(want, H - s * IH, 0), clamp(want, Math.min(0, .72 * H - s * IH), 0), view.lift); }
    else y = clamp(.37 * H - view.v * s * IH, 58, Math.max(58, .64 * H - s * IH)) + par.y;
    banded = y > .5 || y + s * IH < H - .5;
  } else {
    s = cover * view.z * 1.025;
    x = clamp(view.sx * W - view.u * s * IW + par.x, W - s * IW, 0);
    y = clamp(view.sy * H - view.v * s * IH + par.y, H - s * IH, 0);
  }
  P.x = x; P.y = y; P.s = s; P.w = s * IW; P.h = s * IH; P.banded = banded;
}
let sig = '', shadeC = null, lastMix = 0;
function buildShade() {                             // darkens the edges so the header and copy always read
  const w = Math.max(2, Math.round(W / 3)), h = Math.max(2, Math.round(H / 3));
  shadeC = document.createElement('canvas'); shadeC.width = w; shadeC.height = h;
  const g = shadeC.getContext('2d');
  let gr = g.createLinearGradient(0, 0, 0, h * .17); gr.addColorStop(0, 'rgba(3,9,8,.5)'); gr.addColorStop(1, 'rgba(3,9,8,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h * .17);
  g.translate(w * .5, h * .46); g.scale(w * 1.2, h);
  gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(.46, 'rgba(3,9,8,0)'); gr.addColorStop(1, 'rgba(3,9,8,.5)');
  g.fillStyle = gr; g.fillRect(-1, -1, 2, 2);
}
function choose(g) {                                // which decoded frames to show: a, and b blended over it by mix
  const i0 = clamp(Math.floor(g), 0, total - 1); let a = i0, b = -1, mix = g - i0;
  if (mix > .97 && frames[i0 + 1]?.bmp) { a = i0 + 1; mix = 0; }
  if (!frames[a]?.bmp) { a = pick(a); mix = 0; }
  else if (a === i0 && mix >= .03 && frames[i0 + 1]?.bmp) b = i0 + 1;
  else mix = 0;
  lastMix = b >= 0 ? mix : 0;
  return [a, b, mix];
}
function paint(a, b, mix, p, t, dp) {
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0); fctx.globalAlpha = 1; fctx.globalCompositeOperation = 'source-over';
  if (a < 0 || P.banded) { fctx.fillStyle = INK; fctx.fillRect(0, 0, W, H); }
  if (a >= 0) {
    fctx.drawImage(frames[a].bmp, P.x, P.y, P.w, P.h);
    if (b >= 0) { fctx.globalAlpha = mix; fctx.drawImage(frames[b].bmp, P.x, P.y, P.w, P.h); fctx.globalAlpha = 1; }
  }
  if (P.banded) {                                   // tall screens: the frame melts into the page above and below
    const fh = Math.min(P.h * .26, H * .3);
    let gr;
    if (P.y > .5) { gr = fctx.createLinearGradient(0, P.y, 0, P.y + fh); gr.addColorStop(0, INK); gr.addColorStop(1, 'rgba(6,16,14,0)'); fctx.fillStyle = gr; fctx.fillRect(0, P.y - 1, W, fh + 1); }
    if (P.y + P.h < H - .5) { gr = fctx.createLinearGradient(0, P.y + P.h - fh, 0, P.y + P.h); gr.addColorStop(0, 'rgba(6,16,14,0)'); gr.addColorStop(.55, 'rgba(6,16,14,.62)'); gr.addColorStop(1, INK); fctx.fillStyle = gr; fctx.fillRect(0, P.y + P.h - fh, W, fh + 1); }
  }
  drawFx(p, t, dp);
  fctx.globalAlpha = 1 - .45 * sstep(.86, .95, p); fctx.drawImage(shadeC, 0, 0, W, H);     // lifts a little once the sun is up
  const end = sstep(.95, .985, p);                  // the last frame dims like the end of a film, so the closing words read against the sunrise
  if (end > .004) { fctx.globalAlpha = .32 * end; fctx.fillStyle = '#130A16'; fctx.fillRect(0, 0, W, H); }
  fctx.globalAlpha = 1;
}

/* ───────────────────────── Fireflies, dust, pointer light, rings ───────────────────────── */
function sprite(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
}
const FLY = sprite([[0, 'rgba(255,240,190,1)'], [.14, 'rgba(255,214,120,.85)'], [.42, 'rgba(250,180,70,.22)'], [1, 'rgba(250,170,60,0)']]);
const MOTE = sprite([[0, 'rgba(255,246,222,.95)'], [.3, 'rgba(255,232,190,.35)'], [1, 'rgba(255,226,180,0)']]);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const bits = Array.from({ length: 46 }, (_, i) => ({ x: rnd(), y: rnd(), d: .35 + rnd() * .65, ph: rnd() * 6.283, sp: .5 + rnd(), kind: i % 3 === 0 ? 1 : 0, ox: 0, oy: 0 }));
const ptr = { x: -9999, y: -9999, sx: -9999, sy: -9999, on: false };
function drawFx(p, t, dp) {
  const xctx = fctx;
  const night = 1 - sstep(.40, .60, p), dawn = sstep(.52, .76, p) * (1 - sstep(.86, .93, p));
  const live = reduced ? 0 : 1, n = Q.lite ? 18 : portrait ? 26 : bits.length;
  xctx.globalCompositeOperation = 'lighter';
  if (finePointer && ptr.on && live && !Q.lite) {                    // a soft light that follows the pointer
    const r = Math.max(180, Math.min(W, H) * .32), k = .05 + .07 * night;
    const gr = xctx.createRadialGradient(ptr.sx, ptr.sy, 0, ptr.sx, ptr.sy, r);
    gr.addColorStop(0, `rgba(255,236,196,${k.toFixed(3)})`); gr.addColorStop(1, 'rgba(255,236,196,0)');
    xctx.fillStyle = gr; xctx.fillRect(ptr.sx - r, ptr.sy - r, r * 2, r * 2);
  }
  for (let i = 0; i < n && live; i++) {
    const b = bits[i], amt = b.kind ? dawn : night * (1 - sstep(.0, .11, p) * (1 - sstep(.13, .17, p)) * .8);
    if (amt < .01) continue;
    b.y -= dp * 2.2 * b.d;                                             // scrolling slides them past, nearer ones faster
    b.x += Math.sin(t * .23 * b.sp + b.ph) * .00022 * b.d + (b.kind ? .00006 : 0);
    b.y += Math.cos(t * .19 * b.sp + b.ph * 1.7) * .00018 * b.d - (b.kind ? .00012 : 0);
    b.x = (b.x % 1 + 1) % 1; b.y = (b.y % 1 + 1) % 1;
    let x = b.x * W - par.x * b.d * 2.4, y = b.y * H - par.y * b.d * 2.4;
    const dx = x - ptr.sx, dy = y - ptr.sy, dist = Math.hypot(dx, dy), reach = 150;
    const push = ptr.on && dist < reach ? (1 - dist / reach) * 46 * b.d : 0;       // they shy away from the pointer
    b.ox += ((push ? dx / (dist || 1) * push : 0) - b.ox) * .08; b.oy += ((push ? dy / (dist || 1) * push : 0) - b.oy) * .08;
    x += b.ox; y += b.oy;
    const blink = b.kind ? .55 + .45 * Math.sin(t * .8 * b.sp + b.ph) : Math.pow(.5 + .5 * Math.sin(t * 1.5 * b.sp + b.ph), 2.2);
    const size = (b.kind ? 5 + 9 * b.d : 9 + 22 * b.d) * (portrait ? .85 : 1);
    xctx.globalAlpha = clamp01(amt * blink * (b.kind ? .5 : .95) * (.45 + .55 * b.d));
    xctx.drawImage(b.kind ? MOTE : FLY, x - size, y - size, size * 2, size * 2);
  }
  xctx.globalAlpha = 1; xctx.globalCompositeOperation = 'source-over';
  for (const R of RINGS) {
    const a = band(R.a, R.b, p, .014); if (a < .01) continue;
    const cx = P.x + R.u * P.w, cy = P.y + R.v * P.h, r0 = R.r * P.w;
    if (portrait && cy > H * .6) continue;
    xctx.lineWidth = Q.lite ? 1.6 : 1;
    for (let k = 0; k < R.n; k++) {
      const grow = sstep(R.a + k * .006, R.a + .03 + k * .006, p), r = r0 * (1 + k * .62) * (.86 + .14 * grow), spin = (reduced ? 0 : t) * (.07 - k * .045) + k * 1.3;
      xctx.strokeStyle = `rgba(255,251,231,${(a * grow * (k === 0 ? .5 : .3 - k * .04)).toFixed(3)})`;
      xctx.beginPath();
      if (k === 1) { xctx.setLineDash([2, 7]); xctx.lineDashOffset = -spin * 60; } else xctx.setLineDash([]);
      if (k === 2) xctx.arc(cx, cy, r, spin, spin + 4.4); else xctx.arc(cx, cy, r, 0, 6.2832);
      xctx.stroke();
      if (k === 0 || k === 2) {                                       // tick marks, like a dial
        xctx.setLineDash([]); xctx.beginPath();
        for (let j = 0; j < 24; j++) { const an = spin + j * .2618, l = j % 6 ? 3 : 8; xctx.moveTo(cx + Math.cos(an) * (r + 5), cy + Math.sin(an) * (r + 5)); xctx.lineTo(cx + Math.cos(an) * (r + 5 + l), cy + Math.sin(an) * (r + 5 + l)); }
        xctx.strokeStyle = `rgba(255,251,231,${(a * grow * .26).toFixed(3)})`; xctx.stroke();
      }
    }
    xctx.setLineDash([]);
  }
}

/* ───────────────────────── Labels ───────────────────────── */
const tagBox = $('.tags');
const tags = TAGS.map(([text, u, v, side, a, b]) => {
  const el = document.createElement('div'); el.className = 'tag tag--' + side;
  el.innerHTML = '<i></i><u></u><span></span>'; el.lastChild.textContent = text; tagBox.appendChild(el);
  return { el, u, v, side, a, b, alpha: 0, shown: false, w: 0 };
});
function placeTags(p, ready) {
  for (const tg of tags) {
    let want = ready && W >= 600 && p >= tg.a && p < tg.b ? 1 : 0;
    const x = P.x + tg.u * P.w, y = P.y + tg.v * P.h;
    if (want) {
      if (!tg.w) tg.w = tg.el.offsetWidth;
      const l = tg.side === 'l' ? x - tg.w : tg.side === 'r' ? x : x - tg.w / 2, r = l + tg.w;
      if (l < 50 || r > W - 12 || y < 76 || y > H * (portrait ? .58 : .95)) want = 0;
    }
    tg.alpha += (want - tg.alpha) * (reduced ? 1 : .12);
    if (tg.alpha < .01) { if (tg.shown) { tg.el.style.opacity = 0; tg.op = '0'; tg.shown = false; } continue; }
    const tf = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`, op = tg.alpha > .99 ? '1' : tg.alpha.toFixed(2);
    if (tf !== tg.tf) tg.el.style.transform = tg.tf = tf;
    if (op !== tg.op) tg.el.style.opacity = tg.op = op;
    tg.shown = true;
  }
}

/* ───────────────────────── Page furniture ───────────────────────── */
const beats = $$('.beat').map(el => { const [a, b] = el.dataset.range.split(',').map(Number); return { el, a, b, on: false }; });
const rail = $('.rail'), railBtns = $$('.rail button'), cue = $('.cue');
const STOPS = railBtns.map(b => +b.dataset.to);
let chapter = -2, lastFill = '', railOn = null, cueOn = null;
function furnish(p, ready) {
  for (const b of beats) { const on = ready && p >= b.a && p < b.b; if (on !== b.on) { b.on = on; b.el.classList.toggle('is-on', on); } }
  if (ready && lastP >= CHAPTERS[3] && lastP < CHAPTERS[4] && p >= CHAPTERS[4] && p < CHAPTERS[5]) window.__takeoff?.();   // scrolling forward into the flight: the wings are heard
  lastP = p;
  let ch = -1; for (let i = 0; i < 5; i++) if (p >= CHAPTERS[i] && p < CHAPTERS[i + 1]) ch = i;
  if (ch !== chapter) { chapter = ch; railBtns.forEach((b, i) => { b.classList.toggle('is-active', i === ch); b.classList.toggle('is-past', ch === -1 ? p > .9 : i < ch); if (i === ch) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
  const ro = ready && p > CHAPTERS[0] - .01 && p < CHAPTERS[5] + .004; if (ro !== railOn) rail.classList.toggle('is-on', railOn = ro);
  let fill = 0;
  for (let i = 0; i < 4; i++) if (p >= STOPS[i]) fill = (i + range(STOPS[i], STOPS[i + 1], p)) / 4;
  const fs = fill.toFixed(3);
  if (fs !== lastFill) rail.style.setProperty('--fill', lastFill = fs);
  const co = ready && p < .012; if (co !== cueOn) cue.classList.toggle('is-on', cueOn = co);
}
const maxScroll = () => Math.max(1, root.scrollHeight - innerHeight);
railBtns.forEach(b => b.addEventListener('click', () => scrollTo({ top: +b.dataset.to * maxScroll(), behavior: reduced ? 'auto' : 'smooth' })));

/* ambient wind, the same one the landing page uses */
{
  const btn = $('.bar__audio'); let actx, master;
  function buildWind() {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const len = actx.sampleRate * 8, buf = actx.createBuffer(2, len, actx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const step = (d[len - 1] - d[0]) / len; for (let i = 0; i < len; i++) d[i] -= step * i;
    }
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = .6;
    const lfo = actx.createOscillator(); lfo.frequency.value = .07;
    const lg = actx.createGain(); lg.gain.value = 200; lfo.connect(lg).connect(lp.frequency);
    master = actx.createGain(); master.gain.value = 0;
    const duck = actx.createGain(); duck.gain.value = document.documentElement.classList.contains('guide-open') ? 0 : 1; window.__duck = on => duck.gain.setTargetAtTime(on ? 0 : 1, actx.currentTime, .12);   // the assistant silences the forest while it is open
    src.connect(lp).connect(master).connect(duck).connect(actx.destination); src.start(); lfo.start();
  }
  /* The butterfly takes flight: a run of soft wingbeats that quickens and fades off to one side, a breath of air
     under them, and three quiet bell notes rising. Synthesised; heard only while the sound is on. */
  let tookOff = -1e9;
  window.__takeoff = () => {
    if (!actx || actx.state !== 'running' || btn.getAttribute('aria-pressed') !== 'true' || performance.now() - tookOff < 4000) return false;
    tookOff = performance.now();
    const t0 = actx.currentTime + .03, sr = actx.sampleRate;
    const nb = actx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const out = actx.createGain(); out.gain.value = 1;
    const pan = actx.createStereoPanner ? actx.createStereoPanner() : null;
    if (pan) { pan.pan.setValueAtTime(-.15, t0); pan.pan.linearRampToValueAtTime(.75, t0 + 1.7); out.connect(pan).connect(master); } else out.connect(master);
    // wingbeats: short puffs of air, down-stroke lower than up-stroke, closer together as it lifts
    let t = t0, gap = .15;
    for (let k = 0; k < 14; k++) {
      const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(), down = k % 2 === 0, vol = 2.4 * Math.pow(1 - k / 15, 1.5);
      n.buffer = nb; f.type = 'bandpass'; f.Q.value = .9;
      f.frequency.setValueAtTime(down ? 620 : 980, t); f.frequency.exponentialRampToValueAtTime(down ? 300 : 520, t + .07);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .085);
      n.connect(f).connect(g).connect(out); n.start(t, Math.random()); n.stop(t + .1);
      t += gap; gap = Math.max(.078, gap * .9);
    }
    // the air it moves
    const w = actx.createBufferSource(), wf = actx.createBiquadFilter(), wg = actx.createGain();
    w.buffer = nb; w.loop = true; wf.type = 'bandpass'; wf.Q.value = .7;
    wf.frequency.setValueAtTime(350, t0); wf.frequency.exponentialRampToValueAtTime(1700, t0 + 1.2);
    wg.gain.setValueAtTime(0, t0); wg.gain.linearRampToValueAtTime(.5, t0 + .5); wg.gain.exponentialRampToValueAtTime(.001, t0 + 1.9);
    w.connect(wf).connect(wg).connect(out); w.start(t0); w.stop(t0 + 2);
    // three bell notes, rising
    [[1318.5, .15], [1975.5, .42], [2637, .72]].forEach(([hz, at]) => {
      const o = actx.createOscillator(), o2 = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = hz; o2.frequency.value = hz * 2.01;
      g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(.16, t0 + at + .015); g.gain.exponentialRampToValueAtTime(.0008, t0 + at + 1.8);
      const g2 = actx.createGain(); g2.gain.value = .25;
      o.connect(g); o2.connect(g2).connect(g); g.connect(master);
      o.start(t0 + at); o2.start(t0 + at); o.stop(t0 + at + 1.9); o2.stop(t0 + at + 1.9);
    });
    return true;
  };
  function setSound(on) {
    btn.setAttribute('aria-pressed', String(on));
    try {
      if (!actx) buildWind(); if (on) actx.resume();
      const now = actx.currentTime; master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(on ? .22 : 0, now + (on ? 2 : .8));
      if (!on) setTimeout(() => { if (btn.getAttribute('aria-pressed') !== 'true') actx.suspend(); }, 900);
    } catch (err) { console.warn('[audio] unavailable:', err.message); }
  }
  btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    try { sessionStorage.setItem('vonnue-sound', on ? 'on' : 'off'); } catch {}
    setSound(on);
  });
  /* Sound is on from the start, unless the visitor turned it off earlier in this visit. A browser holds audio back
     until the page has been clicked or a key pressed, so the first of those lets it through. */
  let wanted = true; try { wanted = sessionStorage.getItem('vonnue-sound') !== 'off'; } catch {}
  if (wanted) {
    setSound(true);
    const wake = e => {
      if (e.target.closest && e.target.closest('.bar__audio')) return;          // that click is the visitor's own choice
      if (actx && actx.state === 'suspended' && btn.getAttribute('aria-pressed') === 'true') actx.resume();
      if (actx && actx.state === 'running') { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); }
    };
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  }
}

/* ───────────────────────── Size, pointer, loop ───────────────────────── */
function resize() {
  W = innerWidth; H = innerHeight; portrait = W / H < 1.1 || W < 760;
  dpr = Q.lite ? 1 : Math.min(devicePixelRatio || 1, 1.5); if (W * H * dpr * dpr > 3.2e6) dpr = Math.sqrt(3.2e6 / (W * H));
  film.width = Math.round(W * dpr); film.height = Math.round(H * dpr);
  fctx.imageSmoothingQuality = Q.lite ? 'low' : 'high';
  buildShade();
  for (const tg of tags) tg.w = 0;
  dirty = true;
}
addEventListener('resize', resize); resize();
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  ptr.x = e.clientX; ptr.y = e.clientY; if (!ptr.on) { ptr.sx = ptr.x; ptr.sy = ptr.y; ptr.on = true; }
  par.tx = -(e.clientX / W - .5) * 2; par.ty = -(e.clientY / H - .5) * 2;
}, { passive: true });
root.addEventListener('pointerleave', () => { ptr.on = false; par.tx = par.ty = 0; });

let frozen = params.has('p') ? +params.get('p') : null;
let prog = clamp01(scrollY / maxScroll()), vel = 0, ready = false, readyAt = 0, last = performance.now(), clock = 0, avgMs = 16, lastG = 0, gSpeed = 0, slowFor = 0, turn = 0, missed = 0, settled = 0, resting = true, snapOff = 0, shownG = 0;
const FOLLOW = .2;                                  // seconds the film takes to catch up with the scrollbar
window.__journey.jump = v => { frozen = null; scrollTo(0, v * maxScroll()); prog = v; vel = 0; };
window.__journey.freeze = v => { frozen = v; };
window.__journey.state = () => ({ prog: +prog.toFixed(4), ready, frame: +lastG.toFixed(2), shown: +shownG.toFixed(3), blended: lastMix > 0, frames: total, loaded: loadedCount, decoded: live.size, missed, ms: +avgMs.toFixed(1), lite: Q.lite, portrait, banded: P.banded, size: [W, H] });
if (!params.has('lock')) for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, () => { frozen = null; }, { passive: true });   // any real input releases a ?p= hold

const work = { n: 0, sum: 0, max: 0 };             // time this page spends per frame, for checking
window.__journey.perf = () => { const r = { frames: work.n, avgMs: +(work.sum / Math.max(1, work.n)).toFixed(2), maxMs: +work.max.toFixed(1), missed }; work.n = work.sum = work.max = 0; missed = 0; return r; };
const t0 = performance.now(), MIN_LOAD = 2400;      // the loader's drawing (loader-art.js) is given time to be seen
let shown = 0, fxDp = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const began = performance.now();
  const rawMs = now - last, dt = Math.min(.1, rawMs / 1000); last = now; clock += dt;
  if (rawMs < 200) avgMs += (rawMs - avgMs) * .05;          // long gaps are the browser stalling, not this page drawing
  if (ready && !Q.lite && !params.has('full') && document.visibilityState === 'visible') {          // two slow seconds in a row: switch to the lighter picture
    slowFor = avgMs > 24 ? slowFor + Math.min(dt, .05) : 0;
    if (slowFor > 2) { Q.lite = true; resize(); }
  }
  const target = frozen ?? clamp01(scrollY / maxScroll()), before = prog;
  if (reduced || frozen !== null) { prog = target; vel = 0; }
  else {                                            // a critically damped spring: it starts and stops gently, however the wheel or trackpad steps
    const om = 2 / FOLLOW, x = om * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), ch = prog - target, tmp = (vel + om * ch) * dt;
    vel = (vel - om * tmp) * e; prog = target + (ch + tmp) * e;
    if (Math.abs(target - prog) < 2e-6 && Math.abs(vel) < 2e-5) { prog = target; vel = 0; }
  }

  if (!ready) {
    const got = firstBatch ? firstLoaded / firstBatch : 0;
    const want = Math.min((now - t0) / MIN_LOAD, .08 + got * .92);
    shown += (want - shown) * .14;
    window.__loaderArt?.(shown / .993);
    if (shown > .993 && got >= 1 && pick(0) >= 0) { ready = true; readyAt = clock; body.classList.add('is-ready'); }
  }
  if (!total) return;
  if (!reduced) { const k = 1 - Math.exp(-dt * 3.2); par.x += (par.tx * (portrait ? 6 : 16) - par.x) * k; par.y += (par.ty * (portrait ? 4 : 10) - par.y) * k; ptr.sx += (ptr.x - ptr.sx) * .14; ptr.sy += (ptr.y - ptr.sy) * .14; }
  const view = viewAt(prog);
  if (ready && !reduced) view.z *= 1 + .06 * Math.pow(1 - clamp01((clock - readyAt) / 3.4), 3);     // settle in as the page opens
  place(view);
  const g = frameAt(prog);
  gSpeed += ((g - lastG) / Math.max(dt, .004) - gSpeed) * .3; lastG = g;
  stock(g, gSpeed);
  // While the film moves, neighbouring frames are blended so motion is continuous. When it stops it
  // settles on one whole frame, so a resting picture is never two frames laid over each other.
  if (Math.abs(g - settled) > .6) settled = Math.round(g);
  resting = Math.abs(gSpeed) < (resting ? 5 : 2);
  const wantOff = resting ? settled - g : 0;
  snapOff = reduced || frozen !== null ? wantOff : snapOff + (wantOff - snapOff) * (1 - Math.exp(-dt * 11));
  if (Math.abs(wantOff - snapOff) < .004) snapOff = wantOff;
  const gs = shownG = clamp(g + snapOff, 0, total - 1);
  const [a, b, mix] = choose(gs);
  if (ready && a !== Math.floor(gs) && a !== Math.floor(gs) + 1) missed++;        // drew a stand-in because the frame was not decoded yet
  fxDp += prog - before;
  const s2 = `${a}|${b}|${mix.toFixed(2)}|${P.x.toFixed(1)}|${P.y.toFixed(1)}|${P.s.toFixed(4)}`, still = s2 === sig && !dirty;
  // nothing moved: with reduced motion there is nothing to repaint; without graphics acceleration the fireflies tick at half rate
  if (!(still && (reduced || (Q.lite && (turn ^= 1))))) { sig = s2; dirty = false; paint(a, b, mix, prog, clock, fxDp); fxDp = 0; }
  placeTags(prog, ready);
  furnish(prog, ready && clock - readyAt > .5);
  const w = performance.now() - began; work.n++; work.sum += w; if (w > work.max) work.max = w;
}

fetch('media/manifest.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('manifest ' + r.status); return r.json(); }).then(m => {
  buildTimeline(m); buildKeys(); loadAll(); requestAnimationFrame(tick);
}).catch(err => {
  console.error('[journey] could not start:', err.message);
  root.classList.add('no-gl'); body.classList.add('is-ready');
});
