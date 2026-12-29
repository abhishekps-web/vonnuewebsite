/* Metamorphosis — the startup journey.
   One continuous scroll: sky → mist → forest floor → egg → caterpillar → chrysalis → butterfly → sky.
   Everything on screen is generated here; there are no image or model files. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, body = document.body;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const clamp01 = x => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (a, b, x) => clamp01((x - a) / (b - a));
const sstep = (a, b, x) => { const t = range(a, b, x); return t * t * (3 - 2 * t); };
const bump = (a, b, c, x) => sstep(a, b, x) * (1 - sstep(b, c, x));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = hex => new THREE.Color(hex);
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = rng(20261228);
const rr = (a, b) => a + (b - a) * rand();

/* ───────────────────────── Renderer ───────────────────────── */
const canvas = $('#gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  root.classList.add('no-gl'); body.classList.add('is-ready');
  throw err;
}
window.__journey = { ok: true };
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;     // the last pass does tone and gamma itself

/* Quality: a machine drawing in software (no graphics acceleration) gets a lighter picture, and the
   resolution keeps adjusting itself afterwards so the scroll stays responsive. */
const gpuName = (() => { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; })();
const Q = { low: /Basic Render|SwiftShader|llvmpipe|Software/i.test(gpuName), scale: 1 };
if (new URLSearchParams(location.search).has('low')) Q.low = true;
if (new URLSearchParams(location.search).has('hi')) Q.low = false;        // ?hi forces the full picture, ?low the light one
if (Q.low) Q.scale = .5;
if (new URLSearchParams(location.search).has('scale')) Q.scale = +new URLSearchParams(location.search).get('scale');
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, .05, 400);
const UP = V(0, 1, 0);

/* Uniforms every material shares (same objects, so one write updates all). */
const G = {
  uTime: { value: 0 }, uDawn: { value: 0 }, uAbove: { value: 1 },
  uFogColor: { value: C('#05161a') }, uFogDensity: { value: .048 },
  uLightDir: { value: V(0, 1, 0) }, uLightCol: { value: C('#ffffff') }, uAmbCol: { value: C('#222222') },
  uSunDir: { value: V(0, 0, -1) }, uPx: { value: 1000 }, uNoise: { value: null },
};

/* Tileable noise, computed once on the CPU. Shaders read it with a single lookup. */
const NOISE = (() => {
  const r = rng(77), lat = n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const sample = (l, n, x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % n) + n) % n, x1 = (x0 + 1) % n, y0 = ((yi % n) + n) % n, y1 = (y0 + 1) % n;
    return lerp(lerp(l[y0 * n + x0], l[y0 * n + x1], fx), lerp(l[y1 * n + x0], l[y1 * n + x1], fx), fy);
  };
  const L = [8, 16, 32, 64].map(lat), G1 = lat(32);
  const fbm = (u, v) => { let f = 0, a = .5; L.forEach((l, k) => { const n = 8 << k; f += a * sample(l, n, u * n, v * n); a *= .5; }); return f / .9375; };
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, u = x / S, v = y / S;
    d[i] = fbm(u, v) * 255; d[i + 1] = sample(G1, 32, u * 32, v * 32) * 255; d[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.needsUpdate = true;
  return { tex, fbm };
})();
G.uNoise.value = NOISE.tex;

const COMMON = /* glsl */`
uniform float uTime, uDawn, uAbove, uFogDensity;
uniform vec3 uFogColor, uLightDir, uLightCol, uAmbCol, uSunDir;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
uniform sampler2D uNoise;                                   /* r: layered noise, g: one octave. Baked once. */
float vnoise(vec2 p){ return texture2D(uNoise, p * .03125).g; }
float fbm(vec2 p){ return texture2D(uNoise, p * .125).r; }
float band(float lo, float hi, float x){ return 1. - smoothstep(lo, hi, x); }
vec3 fogged(vec3 c, float d){ float f = 1. - exp(-uFogDensity * uFogDensity * d * d); return mix(c, uFogColor, f); }
vec3 lit(vec3 base, vec3 n, vec3 v, float rimAmt){
  float d = dot(n, uLightDir);
  float wrap = clamp(d * .6 + .4, 0., 1.);
  float rim = pow(1. - clamp(dot(n, v), 0., 1.), 3.) * clamp(d * .5 + .75, 0., 1.);
  return base * (uAmbCol + uLightCol * wrap) + uLightCol * rim * rimAmt;
}`;
const VARY = /* glsl */`varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vO; varying vec3 vON; varying vec4 vI;`;
const vert = (decl = '', pre = '', post = '') => /* glsl */`
${VARY}
uniform float uTime;
${decl}
void main(){
  vUv = uv; vON = normal; vI = vec4(0.);
  vec3 p = position;
  ${pre}
  vO = p;
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(p, 1.);
  vW = w.xyz; vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
  ${post}
}`;
const frag = (decl, main) => /* glsl */`
${VARY}
${COMMON}
${decl}
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 v = toCam / dist;
  ${main}
}`;
const mat = (o) => new THREE.ShaderMaterial({ ...o, uniforms: { ...G, ...(o.uniforms || {}) } });

/* ───────────────────────── Sky, hills, sea of mist ───────────────────────── */
const skyU = { uTop: { value: C('#000') }, uHor: { value: C('#000') } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 40, 20), mat({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: skyU,
  vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    varying vec3 vDir; ${COMMON}
    uniform vec3 uTop, uHor;
    void main(){
      vec3 d = normalize(vDir); float h = d.y;
      vec3 c = mix(uHor, uTop, pow(smoothstep(-.03, .7, h), .5));
      float sd = max(dot(d, uSunDir), 0.);
      vec3 sunCol = vec3(1., .66, .34);
      c = mix(c, vec3(.93, .47, .50), band(.0, .34, abs(h - .09)) * .34 * uDawn);          /* rose band above the horizon */
      c += sunCol * (pow(sd, 9.) * .22 + pow(sd, 60.) * .8 + pow(sd, 700.) * 1.6 + smoothstep(.9992, .9997, sd) * 6.) * uDawn;
      c += vec3(.10, .26, .30) * pow(1. - abs(h), 9.) * (1. - uDawn);                  /* night horizon glow */
      vec2 sp = vec2(atan(d.z, d.x) * 70., h * 110.);
      vec2 id = floor(sp), f = fract(sp) - .5; float r = hash(id);
      vec2 jit = (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .6;
      float star = step(.94, r) * band(.01, .055 + .06 * hash(id + 1.3), length(f - jit));
      star *= .55 + .45 * sin(uTime * (1. + r * 3.) + r * 90.);
      c += vec3(.82, .92, 1.) * star * (1. - uDawn) * smoothstep(.02, .3, h) * 2.2;
      vec3 forest = uFogColor * (1. + 1.3 * pow(max(dot(d, uLightDir), 0.), 3.) + .35 * smoothstep(-.3, 1., h));
      gl_FragColor = vec4(mix(forest, c, uAbove), 1.);
    }`,
}));
sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

const skyGroup = new THREE.Group(); scene.add(skyGroup);
const hillU = { uHor: skyU.uHor, uHill: { value: C('#000') }, uMist: { value: C('#000') } };
for (let i = 0; i < 6; i++) {
  const depth = i / 5, D = 700 + i * 300, Wd = 5200 + i * 1500, N = 520;
  const base = 96 + i * 44, amp = 150 + i * 26, seed = .13 + i * .171;
  const pos = [], top = [], idx = [];
  for (let k = 0; k <= N; k++) {
    const u = k / N, x = (u - .5) * Wd;
    const yT = base + amp * (NOISE.fbm(u * (1.1 + i * .22) + seed, seed) - .5) + amp * .16 * (NOISE.fbm(u * 7 + seed, seed + .4) - .5) + (5 - i) * .9 * (NOISE.fbm(u * 60, seed) - .5);
    pos.push(x, yT, 0, x, 0, 0); top.push(yT, yT);
    if (k < N) { const o = k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((N + 1) * 4), 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array((N + 1) * 6), 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat({
    uniforms: { ...hillU, uDepth: { value: depth } },
    vertexShader: vert(/* glsl */`attribute float aTop;`, '', /* glsl */`vI.x = aTop;`),
    fragmentShader: frag(/* glsl */`uniform vec3 uHor, uHill, uMist; uniform float uDepth;`, /* glsl */`
      float below = vI.x - vW.y;
      vec3 c = mix(uHill, uHor, uDepth * .52 + .04);
      c += vec3(1., .55, .3) * band(0., 10., below) * .22 * uDawn * (.3 + uDepth);       /* lit crest */
      c = mix(c, uMist, smoothstep(0., 230., below) * .8);
      gl_FragColor = vec4(c, 1.);`),
  }));
  m.position.set(0, 0, -D); m.frustumCulled = false;
  skyGroup.add(m);
}
const mistU = { uHor: skyU.uHor, uLo: { value: C('#000') }, uHi: { value: C('#000') } };
const mist = new THREE.Mesh(new THREE.PlaneGeometry(6400, 6400), mat({
  transparent: true, depthWrite: false, uniforms: mistU,
  vertexShader: vert(),
  fragmentShader: frag(/* glsl */`uniform vec3 uHor, uLo, uHi;`, /* glsl */`
    vec2 p = vW.xz * .011;
    float a1 = fbm(p + vec2(uTime * .008, 0.)), a2 = fbm(p * 2.9 - vec2(0., uTime * .012) + a1);
    float b = smoothstep(.28, .78, a1 * .62 + a2 * .38);
    vec3 c = mix(uLo, uHi, b);
    float toward = pow(max(dot(normalize(-v.xz), normalize(uSunDir.xz)), 0.), 5.);
    c += vec3(1., .55, .25) * toward * b * .55 * uDawn;
    float far = smoothstep(120., 1500., length(toCam.xz));
    c = mix(c, uHor, far);
    gl_FragColor = vec4(c, uAbove);`),
}));
mist.rotation.x = -Math.PI / 2; mist.position.y = 30; mist.renderOrder = -80; skyGroup.add(mist);

/* ───────────────────────── Forest ───────────────────────── */
const forest = new THREE.Group(); scene.add(forest);
const groundY = (x, z) => .55 * Math.sin(x * .13 + 1.3) * Math.cos(z * .11) + .28 * Math.sin(x * .31 + z * .27) - .35;

{ // ground
  const g = new THREE.PlaneGeometry(260, 260, 110, 110); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundY(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  forest.add(new THREE.Mesh(g, mat({
    vertexShader: vert(),
    fragmentShader: frag('', /* glsl */`
      float m = fbm(vW.xz * .9), k = fbm(vW.xz * 4.);
      vec3 base = mix(vec3(.018, .03, .02), vec3(.05, .10, .035), smoothstep(.3, .75, m)) * (.6 + .8 * k);
      gl_FragColor = vec4(fogged(lit(base, n, v, .05), dist), 1.);`),
  })));
}

{ // trunks
  const N = 190, g = new THREE.CylinderGeometry(.62, 1, 1, 12, 1, true);
  g.translate(0, .5, 0);
  const mesh = new THREE.InstancedMesh(g, mat({
    vertexShader: vert(),
    fragmentShader: frag('', /* glsl */`
      float a = atan(vON.z, vON.x);
      float bark = vnoise(vec2(a * 9. + vW.x, vW.y * .7)) * .6 + vnoise(vec2(a * 30., vW.y * 2.5)) * .4;
      vec3 base = mix(vec3(.030, .026, .020), vec3(.085, .070, .052), bark);
      base = mix(base, vec3(.035, .085, .03), band(0., 6., vW.y) * smoothstep(.35, .7, vnoise(vec2(a * 3., vW.y * .6 + vW.z))));
      gl_FragColor = vec4(fogged(lit(base, n, v, .1), dist), 1.);`),
  }), N);
  const d = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    let x, z;
    do { x = rr(-64, 64); z = rr(-84, 30); } while (Math.abs(x) < 7.5 && z > -38);
    const r = rr(.28, .95) * (Math.abs(x) < 14 ? .8 : 1);
    d.position.set(x, groundY(x, z) - .4, z);
    d.rotation.set(rr(-.04, .04), rr(0, 6.28), rr(-.04, .04));
    d.scale.set(r, rr(24, 27), r);
    d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
  }
  mesh.frustumCulled = false; forest.add(mesh);
}

/* A leaf: x runs stem → tip, y is the face normal, z is the width. Shared by the hero leaves and the undergrowth. */
function leafPoint(u, v, W, droop, fold, out) {
  const up = Math.max((u - .1) / .9, 0);
  const prof = up > 0 ? Math.pow(Math.sin(Math.PI * Math.pow(up, .62)), .85) : 0;
  const half = Math.max(prof * W * .5, .012), av = Math.abs(v);
  return out.set(u, -droop * u * u + fold * av * av * prof * W * .5 + .012 * Math.sin(u * 16) * av * prof, v * half);
}
function makeLeaf(W, droop, fold, su = 30, sv = 8) {
  const pos = [], uv = [], idx = [], p = V();
  for (let i = 0; i <= su; i++) for (let j = 0; j <= sv; j++) {
    const u = i / su, v = j / sv * 2 - 1;
    leafPoint(u, v, W, droop, fold, p); pos.push(p.x, p.y, p.z); uv.push(u, j / sv);
  }
  const row = sv + 1;
  for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) {
    const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

{ // undergrowth and low canopy: instanced leaves
  const g = makeLeaf(.36, .32, .5, 8, 2);
  const plants = 330, canopy = 520, per = 7, N = plants * per + canopy;
  const tint = new Float32Array(N * 3);
  const mesh = new THREE.InstancedMesh(g, mat({
    side: THREE.DoubleSide,
    vertexShader: vert(/* glsl */`attribute vec3 aTint;`, /* glsl */`
      p.y += sin(uTime * .9 + aTint.r * 40. + p.x * 2.) * .03 * p.x;`, /* glsl */`vI.rgb = aTint;`),
    fragmentShader: frag('', /* glsl */`
      float vv = vUv.y * 2. - 1.;
      vec3 base = vI.rgb * (.7 + .5 * abs(vv)) * (.55 + .6 * vUv.x);
      base *= 1. - .35 * band(0., .09, abs(vv));
      vec3 c = lit(base, n, v, .12);
      c += vI.rgb * uLightCol * pow(max(dot(-n, uLightDir), 0.), 1.5) * .55;
      gl_FragColor = vec4(fogged(c, dist), 1.);`),
  }), N);
  const d = new THREE.Object3D(), qY = new THREE.Quaternion(), qZ = new THREE.Quaternion(), Z = V(0, 0, 1), col = new THREE.Color();
  let k = 0;
  const put = (x, y, z, yaw, tilt, s, c) => {
    d.position.set(x, y, z); qY.setFromAxisAngle(UP, yaw); qZ.setFromAxisAngle(Z, tilt);
    d.quaternion.copy(qY).multiply(qZ); d.scale.setScalar(s); d.updateMatrix(); mesh.setMatrixAt(k, d.matrix);
    tint[k * 3] = c.r; tint[k * 3 + 1] = c.g; tint[k * 3 + 2] = c.b; k++;
  };
  for (let i = 0; i < plants; i++) {
    const near = i < 150;
    const x = near ? rr(-11, 11) : rr(-46, 46), z = near ? rr(-34, 12) : rr(-70, 26);
    const y = groundY(x, z), size = rr(.7, 1.9), yaw0 = rr(0, 6.28);
    col.setRGB(rr(.03, .07), rr(.10, .20), rr(.03, .07));
    for (let j = 0; j < per; j++) put(x + rr(-.15, .15), y, z + rr(-.15, .15), yaw0 + j / per * 6.28 + rr(-.3, .3), rr(.35, 1.15), size * rr(.7, 1.2), col);
  }
  for (let i = 0; i < canopy / 5; i++) {
    let x, z; const y = rr(7, 22), yaw0 = rr(0, 6.28), size = rr(1.1, 2.7);
    do { x = rr(-28, 28); z = rr(-48, 26); } while (Math.abs(x) < 3.4);
    col.setRGB(rr(.015, .04), rr(.05, .11), rr(.02, .045));
    for (let j = 0; j < 5; j++) put(x + rr(-.2, .2), y + rr(-.2, .2), z + rr(-.2, .2), yaw0 + j / 5 * 6.28 + rr(-.3, .3), rr(-.95, -.1), size * rr(.75, 1.2), col);
  }
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  mesh.frustumCulled = false; forest.add(mesh);
}

/* fireflies by night, drifting pollen by day */
{
  const N = 900, pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    pos.set([rr(-13, 13), rr(.2, 7.5), rr(-32, 11)], i * 3);
    seed.set([rand(), rand(), rand(), rand()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const pts = new THREE.Points(g, mat({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uPx; varying float vA;
      void main(){
        vec3 p = position; float t = uTime * (.12 + aSeed.x * .22);
        p += vec3(sin(t + aSeed.y * 6.28) * .7, sin(t * 1.3 + aSeed.z * 6.28) * .4, cos(t * .9 + aSeed.w * 6.28) * .7);
        vec4 mv = viewMatrix * vec4(p, 1.);
        vA = .3 + .7 * pow(.5 + .5 * sin(uTime * (.8 + aSeed.z * 1.8) + aSeed.x * 40.), 3.);
        vA *= smoothstep(.25, 1.4, -mv.z) * (1. - smoothstep(16., 30., -mv.z));
        gl_PointSize = uPx * (.022 + .045 * aSeed.w) / max(-mv.z, .1);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uDawn; varying float vA;
      void main(){
        float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(1. - d, 0.), 2.6);
        vec3 c = mix(vec3(.78, 1., .36) * 2.4, vec3(1., .84, .58) * .9, uDawn);
        gl_FragColor = vec4(c * a * vA, 1.);
      }`,
  }));
  pts.frustumCulled = false; forest.add(pts);
}

/* shafts of morning light */
const rays = new THREE.Group(); forest.add(rays);
{
  const axis = V(.16, .82, -.55).normalize(), g = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(g, mat({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uSeed: { value: rr(0, 50) } },
      vertexShader: vert(),
      fragmentShader: frag(/* glsl */`uniform float uSeed;`, /* glsl */`
        float x = abs(vUv.x * 2. - 1.);
        float a = pow(1. - x, 2.) * smoothstep(0., .25, vUv.y) * (1. - smoothstep(.6, 1., vUv.y));
        a *= .45 + .55 * vnoise(vec2(vUv.x * 7. + uSeed, uTime * .12 + uSeed));
        a *= smoothstep(1.5, 7., dist) * smoothstep(.45, .95, uDawn) * (1. - uAbove);
        gl_FragColor = vec4(uLightCol * a * .055, 1.);`),
    }));
    m.scale.set(rr(1.6, 4.2), 34, 1);
    m.quaternion.setFromUnitVectors(UP, axis); m.rotateY(rr(0, 3.14));
    m.position.set(rr(-9, 9), 9, rr(-30, -9));
    rays.add(m);
  }
}

/* ───────────────────────── The branch the whole story happens on ───────────────────────── */
const hero = new THREE.Group(); forest.add(hero);
const B = new THREE.CatmullRomCurve3([
  V(-3.6, -.5, 4.2), V(-2.2, .9, 2.6), V(-.7, 1.5, .6), V(.9, 1.85, -2.2), V(1.3, 2.1, -5),
  V(.3, 2.35, -7.8), V(-.9, 2.6, -10.4), V(-.4, 2.9, -13), V(.6, 3.2, -15.5), V(1.2, 3.7, -18.5),
], false, 'centripetal');
B.arcLengthDivisions = 1500;
const BL = B.getLength(), T_EGG = .245, T_HANG = .79;
function frameAt(t) {
  const tan = B.getTangentAt(clamp01(t)).normalize();
  const up = UP.clone().addScaledVector(tan, -UP.dot(tan)).normalize();
  return { pos: B.getPointAt(clamp01(t)), tan, up, side: tan.clone().cross(up).normalize() };
}
hero.add(new THREE.Mesh(new THREE.TubeGeometry(B, 320, .052, 12, false), mat({
  vertexShader: vert(),
  fragmentShader: frag('', /* glsl */`
    float bark = vnoise(vec2(vUv.x * 240., vUv.y * 9.)) * .6 + vnoise(vec2(vUv.x * 900., vUv.y * 20.)) * .4;
    vec3 base = mix(vec3(.05, .04, .028), vec3(.15, .12, .08), bark);
    base = mix(base, vec3(.05, .13, .04), smoothstep(.55, .8, vnoise(vec2(vUv.x * 60., vUv.y * 4.))) * .7);
    gl_FragColor = vec4(fogged(lit(base, n, v, .5), dist), 1.);`),
})));

const LEAF_FRAG = frag(/* glsl */`uniform float uDigital; uniform vec3 uTint;`, /* glsl */`
  float u = vUv.x, vv = vUv.y * 2. - 1., av = abs(vv);
  float up = max((u - .1) / .9, 0.);
  float mid = band(.0, .03, av);
  float s = up * 9. - av * 1.7;
  float veins = band(.012, .05, abs(fract(s) - .5)) * smoothstep(0., .1, av) * (1. - smoothstep(.8, .98, av)) * step(.001, up);
  float ret = vnoise(vec2(u * 70., vv * 16.));
  vec3 base = mix(uTint * .5, uTint, ret * .5 + av * .45);
  base = mix(base, uTint * 1.7 + .02, clamp(veins * .45 + mid * .6, 0., 1.) * (1. - uDigital * .7));
  base = mix(vec3(.10, .09, .05), base, smoothstep(.02, .14, u));
  vec3 c = lit(base, n, v, .3);
  c += uTint * uLightCol * pow(max(dot(-n, uLightDir), 0.), 1.4) * .9;                /* light through the leaf */
  float pulse = .5 + .5 * sin(up * 30. - uTime * 2.6 + floor(s) * 1.7);
  float node = band(.015, .05, length(vec2(fract(s) - .5, (av - .72) * 3.))) * step(.05, up);
  vec3 glow = vec3(1., .82, .46) * (veins * (.2 + .8 * pulse) + mid * .5 + node * 2.);
  c += glow * uDigital * .95;
  gl_FragColor = vec4(fogged(c, dist), 1.);`);
const LEAF_VERT = vert('', /* glsl */`p.y += sin(uTime * .7 + modelMatrix[3].z * 3. + p.x * 2.5) * .018 * p.x * p.x;`);
const leafGeos = [makeLeaf(.44, .16, .30), makeLeaf(.52, .10, .22), makeLeaf(.38, .24, .36)];
function addLeaf(geo, base, X, upHint, len, tint) {
  const m = new THREE.Mesh(geo, mat({
    side: THREE.DoubleSide, uniforms: { uDigital: { value: 0 }, uTint: { value: tint } },
    vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG,
  }));
  X.normalize();
  const Y = upHint.clone().addScaledVector(X, -upHint.dot(X)).normalize(), Zv = X.clone().cross(Y);
  m.matrix.makeBasis(X, Y, Zv).scale(V(len, len, len)).setPosition(base);
  m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true; m.frustumCulled = false; hero.add(m);
  return m;
}

// the leaf the egg is laid on
const EGG_LEAF = { W: .5, droop: .07, fold: .22, len: 1.75 };
const fe = frameAt(T_EGG);
const eggLeaf = addLeaf(makeLeaf(EGG_LEAF.W, EGG_LEAF.droop, EGG_LEAF.fold, 44, 12), fe.pos.clone(),
  fe.side.clone().addScaledVector(fe.tan, .12).addScaledVector(fe.up, .1), fe.up, EGG_LEAF.len, C('#2c7a30'));
const onEggLeaf = (u, lift = 0) => leafPoint(u, 0, EGG_LEAF.W, EGG_LEAF.droop, EGG_LEAF.fold, V()).add(V(0, lift / EGG_LEAF.len, 0)).applyMatrix4(eggLeaf.matrix);
const E = onEggLeaf(.5, .095);                                  // centre of the egg

// leaves down the branch; each one lights up once the caterpillar has passed it
const leaves = [];
{
  let side = 1;
  for (let a = 1.2; a < BL - .6; a += rr(.8, 1.15)) {
    const t = a / BL;
    if (Math.abs(a - T_EGG * BL) < .8 || Math.abs(a - T_HANG * BL) < 1.15) continue;
    const f = frameAt(t); side = -side;
    const cam = side > 0;                                          // the camera travels on this side: keep these small
    const X = f.side.clone().multiplyScalar(side).addScaledVector(f.tan, rr(.1, .55)).addScaledVector(f.up, cam ? rr(-.35, .05) : rr(.1, .45));
    const tint = new THREE.Color().setRGB(rr(.10, .19), rr(.36, .52), rr(.10, .2));
    const m = addLeaf(leafGeos[leaves.length % 3], f.pos, X, f.up, cam ? rr(.5, .72) : rr(.9, 1.45), tint);
    leaves.push({ m, a });
  }
}

/* ───────────────────────── Small reusable pieces ───────────────────────── */
const glows = [];
function makeGlow(color, size) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: C(color) }, uInt: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`uniform vec3 uColor; uniform float uInt; varying vec2 vUv;
      void main(){ float d = length(vUv - .5) * 2.; float a = pow(max(1. - d, 0.), 2.4); gl_FragColor = vec4(uColor * a * uInt, 1.); }`,
  }));
  m.scale.setScalar(size); m.renderOrder = 20; glows.push(m); scene.add(m);
  return m;
}
const LINE_COL = new THREE.Color(1.5, 1.38, 1.0);
function lineMat() { return new THREE.LineBasicMaterial({ color: LINE_COL, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); }
/* a ring drawn in line segments: optional dashes and tick marks */
function makeRing(radius, { seg = 160, dash = 0, ticks = 0, tick = .03, arc = 1 } = {}) {
  const p = [];
  for (let i = 0; i < seg * arc; i++) {
    if (dash && Math.floor(i / dash) % 2) continue;
    const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2;
    p.push(Math.cos(a) * radius, 0, Math.sin(a) * radius, Math.cos(b) * radius, 0, Math.sin(b) * radius);
  }
  for (let i = 0; i < ticks; i++) {
    const a = i / ticks * Math.PI * 2, r2 = radius + tick * (i % 5 ? 1 : 2.2);
    p.push(Math.cos(a) * radius, 0, Math.sin(a) * radius, Math.cos(a) * r2, 0, Math.sin(a) * r2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const l = new THREE.LineSegments(g, lineMat()); l.frustumCulled = false;
  return l;
}

/* ───────────────────────── 01 · Egg ───────────────────────── */
const eggU = { uGlow: { value: 1 }, uDissolve: { value: 0 } };
const egg = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 40), mat({
  uniforms: eggU,
  vertexShader: vert(),
  fragmentShader: frag(/* glsl */`uniform float uGlow, uDissolve;`, /* glsl */`
    float key = vnoise(vO.xz * 5. + vO.y * 3.) * .55 + (vO.y * .5 + .5) * .45;
    if (key < uDissolve * 1.08 - .04) discard;
    float a = atan(vO.z, vO.x);
    float ridge = sin(a * 22.);
    vec3 tang = normalize(cross(vec3(0., 1., 0.), n) + 1e-4);
    vec3 nn = normalize(n + tang * ridge * .22 * (1. - abs(vO.y)));
    vec3 pearl = mix(vec3(.86, .80, .58), vec3(1., .96, .80), ridge * .5 + .5);
    pearl = mix(pearl, vec3(.55, .62, .40), smoothstep(.75, 1., vO.y) * .6);
    vec3 c = lit(pearl, nn, v, .7) + pearl * vec3(.30, .22, .10);
    float core = pow(max(dot(n, v), 0.), 2.2);
    float pulse = .6 + .4 * sin(uTime * 1.6);
    c += vec3(1., .72, .28) * core * uGlow * pulse;
    c += vec3(1., .9, .6) * band(0., .09, key - (uDissolve * 1.08 - .04)) * step(.001, uDissolve) * 4.;
    gl_FragColor = vec4(fogged(c, dist), 1.);`),
}));
egg.position.copy(E); egg.scale.set(.082, .1, .082); hero.add(egg);
const eggGlow = makeGlow('#ffcf7a', .8); eggGlow.position.copy(E);
const eggRings = new THREE.Group(); eggRings.position.copy(E); hero.add(eggRings);
[[.2, { dash: 0, ticks: 0 }, .5, .2], [.29, { dash: 3, ticks: 0 }, -.9, .6], [.4, { ticks: 60, tick: .012 }, .25, -.35]].forEach(([r, o, rx, rz]) => {
  const ring = makeRing(r, o); ring.rotation.set(rx, 0, rz); eggRings.add(ring);
});

/* ───────────────────────── 02 · Caterpillar ───────────────────────── */
const HANG = frameAt(T_HANG);
const hangTop = HANG.pos.clone().add(V(0, -.07, 0));               // where the silk meets the branch
const K = hangTop.clone().add(V(0, -.37, 0));                      // centre of the chrysalis, later the butterfly
const crawl = (() => {                                             // egg → down the leaf → along the branch → hanging
  const pts = [];
  for (const u of [.68, .6, .5, .4, .3, .2, .11, .04]) pts.push(onEggLeaf(u));
  const n = 56;
  for (let i = 1; i <= n; i++) { const f = frameAt(lerp(T_EGG, T_HANG, i / n)); pts.push(f.pos.addScaledVector(f.up, .05)); }
  const s = HANG.side;
  pts.push(HANG.pos.clone().addScaledVector(s, .06).add(V(0, -.02, 0)), HANG.pos.clone().addScaledVector(s, .03).add(V(0, -.1, 0)),
    hangTop.clone().add(V(0, -.14, 0)), hangTop.clone().add(V(0, -.3, 0)), hangTop.clone().add(V(.02, -.46, 0)));
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 2400;
  return c;
})();
const CL = crawl.getLength();
const A_EGG = (() => { let best = 0, bd = 1e9; for (let i = 0; i <= 400; i++) { const a = i / 400 * 2; const d = crawl.getPointAt(a / CL).distanceTo(onEggLeaf(.5)); if (d < bd) { bd = d; best = a; } } return best; })();
const A_END = CL - .02;
const headArc = p => { const k = range(.30, .515, p); return lerp(A_EGG, A_END, lerp(k, k * k * (3 - 2 * k), .5)); };
const headPos = p => crawl.getPointAt(clamp01(headArc(p) / CL));

const SEG = 13;
const catU = { uGlow: { value: 1 } };
const cat = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 22, 16), mat({
  uniforms: catU,
  vertexShader: vert(/* glsl */`attribute float aSeg;`, '', /* glsl */`vI.x = aSeg;`),
  fragmentShader: frag(/* glsl */`uniform float uGlow;`, /* glsl */`
    float z = vO.z, head = step(vI.x, .01);
    vec3 green = mix(vec3(.20, .50, .12), vec3(.56, .80, .22), vON.y * .5 + .5);
    vec3 base = mix(green, vec3(.96, .90, .55), band(.04, .09, abs(abs(z) - .34)) * .9);
    base = mix(base, vec3(.02, .035, .02), band(.0, .05, abs(z)) * .85);
    base *= 1. - .45 * smoothstep(.6, 1., abs(z));
    base = mix(base, vec3(.07, .10, .04), head * .8);
    vec3 c = lit(base, n, v, .75);
    c += base * uLightCol * pow(max(dot(-n, uLightDir), 0.), 2.) * .5;
    c += uLightCol * pow(max(dot(reflect(-uLightDir, n), v), 0.), 30.) * .35;
    float spot = smoothstep(.80, .93, abs(vON.x)) * band(.1, .3, abs(z)) * band(.0, .5, abs(vON.y + .1));
    float pulse = pow(.5 + .5 * sin(uTime * 3. - vI.x * 9.), 2.);
    c += vec3(1., .8, .35) * spot * (.4 + 2.2 * pulse) * uGlow * (1. - head);
    gl_FragColor = vec4(fogged(c, dist), 1.);`),
}), SEG);
cat.geometry.setAttribute('aSeg', new THREE.InstancedBufferAttribute(new Float32Array(SEG).map((_, i) => i / (SEG - 1)), 1));
cat.frustumCulled = false; hero.add(cat);

// the path it has already covered, drawn in light, with the things it learned pinned along it
const TRAIL_N = 520;
const trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(crawl.getSpacedPoints(TRAIL_N).map(p => p.add(V(0, .012, 0)))), lineMat());
trail.frustumCulled = false; hero.add(trail);

/* ───────────────────────── 03 · Chrysalis ───────────────────────── */
const chrysU = { uGlass: { value: 0 }, uDissolve: { value: 0 } };
const chrys = new THREE.Group(); chrys.position.copy(hangTop).add(V(0, -.06, 0)); hero.add(chrys);
{
  const prof = [[0, 0], [.014, -.004], [.022, -.026], [.056, -.046], [.108, -.078], [.144, -.122], [.159, -.178], [.161, -.235], [.151, -.295], [.133, -.365], [.106, -.45], [.07, -.53], [.034, -.59], [0, -.62]];
  const pts = new THREE.SplineCurve(prof.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(70).map(p => (p.x = Math.max(p.x, 0), p));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), mat({
    transparent: true, uniforms: chrysU,
    vertexShader: vert(),
    fragmentShader: frag(/* glsl */`uniform float uGlass, uDissolve;`, /* glsl */`
      float h = clamp(-vO.y / .62, 0., 1.), u = atan(vO.z, vO.x) / 6.2832 + .5;
      float key = (1. - h) * .7 + vnoise(vec2(u * 16., h * 10.)) * .3;
      if (key < uDissolve * 1.1 - .05) discard;
      vec3 jade = mix(vec3(.26, .72, .36), vec3(.07, .36, .19), smoothstep(.15, 1., h));
      jade *= mix(1., .78 + .22 * (sin(h * 52.) * .5 + .5), smoothstep(.45, .62, h));
      vec3 c = lit(jade, n, v, .7) + jade * vec3(.16, .22, .12);
      c += uLightCol * pow(max(dot(reflect(-uLightDir, n), v), 0.), 36.) * .7;
      c += jade * uLightCol * pow(max(dot(-n, uLightDir), 0.), 2.) * .6;
      c *= 1. - .8 * band(.0, .012, abs(h - .262));
      vec3 gold = vec3(1., .74, .26);
      float dots = band(.1, .2, length(vec2(fract(u * 18.) - .5, (h - .30) * 11.5)));
      dots += band(.03, .065, length(vec2(fract(u * 5. + .3) - .5, (h - .66) * 3.2)));
      c += gold * dots * 2.4;
      float fres = pow(1. - max(dot(n, v), 0.), 2.2);
      float grid = max(band(0., .05, abs(fract(u * 22.) - .5)), band(0., .07, abs(fract(h * 15.) - .5)));
      float scan = band(0., .04, abs(h - fract(uTime * .2)));
      vec3 holo = vec3(.70, 1., .82) * (fres * 1.3 + grid * .5) + gold * dots * 2.4 + vec3(1., .9, .6) * scan * 1.6;
      float alpha = mix(1., clamp(fres * .9 + grid * .42 + dots + scan * .7 + .05, 0., 1.), uGlass);
      c = mix(c, holo, uGlass);
      c += vec3(1., .9, .6) * band(0., .08, key - (uDissolve * 1.1 - .05)) * step(.001, uDissolve) * 4.;
      gl_FragColor = vec4(fogged(c, dist), alpha);`),
  }));
  shell.renderOrder = 6; chrys.add(shell); chrys.userData.shell = shell;
}
const silk = new THREE.Line(new THREE.BufferGeometry().setFromPoints([hangTop.clone().add(V(0, .03, 0)), hangTop.clone().add(V(0, -.07, 0))]), lineMat());
hero.add(silk);
const coreGlow = makeGlow('#ffd68a', 1.05); coreGlow.position.copy(K);

// the instruments that appear around it while it is being rebuilt
const hud = new THREE.Group(); hud.position.copy(K); hero.add(hud);
const hudRings = [
  [makeRing(.34, { ticks: 72, tick: .009 }), [.25, 0, .1], .18],
  [makeRing(.45, { dash: 4 }), [-.5, 0, .35], -.12],
  [makeRing(.56, { arc: .7, ticks: 0 }), [.9, 0, -.4], .08],
  [makeRing(.7, { dash: 2, ticks: 120, tick: .007 }), [.12, 0, -.08], -.05],
];
hudRings.forEach(([r, rot]) => { r.rotation.set(...rot); hud.add(r); });
const scanRing = makeRing(.2, { seg: 64 }); hud.add(scanRing);
const helixU = { uInt: { value: 0 } };
{
  const N = 230, seed = new Float32Array(N * 4), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) seed.set([rand(), rand(), rand(), rand()], i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const pts = new THREE.Points(g, mat({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: helixU,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uPx, uInt; varying float vA;
      void main(){
        float y = fract(aSeed.x + uTime * (.03 + aSeed.y * .05));
        float a = aSeed.z * 6.2832 + uTime * (.3 + aSeed.w * .6) + y * 5.;
        float r = (.2 + aSeed.w * .42) * (1. - .55 * y);
        vec3 p = vec3(cos(a) * r, .55 - y * 1.25, sin(a) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        vA = sin(y * 3.1416) * uInt;
        gl_PointSize = uPx * (.006 + .01 * aSeed.y) / max(-mv.z, .1);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .88, .55) * pow(max(1. - d, 0.), 2.) * vA * 1.6, 1.); }`,
  }));
  pts.frustumCulled = false; hud.add(pts);
}

/* ───────────────────────── 04 · Butterfly ───────────────────────── */
function wingShapes() {
  const fore = new THREE.Shape();
  fore.moveTo(.02, .02);
  fore.bezierCurveTo(.10, .32, .46, .64, .93, .68);
  fore.bezierCurveTo(1.04, .62, .99, .43, .89, .27);
  fore.bezierCurveTo(.75, .09, .50, -.05, .30, -.07);
  fore.bezierCurveTo(.18, -.07, .08, -.03, .02, .02);
  const hind = new THREE.Shape();
  hind.moveTo(.02, 0);
  hind.bezierCurveTo(.2, .05, .5, -.01, .67, -.13);
  hind.bezierCurveTo(.81, -.29, .76, -.51, .58, -.61);
  hind.bezierCurveTo(.54, -.72, .44, -.78, .40, -.63);
  hind.bezierCurveTo(.28, -.63, .1, -.4, .02, 0);
  return { fore, hind };
}
const SH = wingShapes();
const wingU = { uHolo: { value: 0 }, uAlpha: { value: 1 } };
const WING_FRAG = frag(/* glsl */`uniform float uHolo, uAlpha, uHind;`, /* glsl */`
  vec2 q = vO.xz; float r = length(q) * mix(1., 1.28, uHind), ang = atan(q.y, q.x);
  float cell = ang * 4.4 + .5, cf = fract(cell) - .5, sc = cos(cf * 6.2832);
  float vein = band(.01, .045, abs(cf)) * smoothstep(.1, .25, r);
  float xv = band(.0, .07, abs(fract(r * 7. + ang * .6) - .5)) * smoothstep(.74, .8, r) * .35;
  float inner = .31 + .045 * sc, outer = .715 - .05 * (1. - sc);
  float bnd = smoothstep(inner - .018, inner + .018, r) * (1. - smoothstep(outer - .022, outer + .022, r));
  float dust = .78 + .44 * vnoise(q * 70.);
  float spots = band(.022, .05, length(vec2(cf * .8, (r - .85) * 3.4))) * step(r, 1.02);
  spots += band(.01, .028, length(vec2((fract(cell * 2.) - .5) * .5, (r - .945) * 4.))) * step(r, 1.02) * .8;
  float fres = pow(1. - abs(dot(n, v)), 2.);
  vec3 teal = vec3(.0, .52, .50), gold = vec3(1., .60, .12);
  vec3 irid = mix(teal, gold, smoothstep(inner + .04, outer - .02, r) * (1. - uHind * .55));
  irid = mix(irid, vec3(.10, .32, .95), fres * .45);
  vec3 dark = vec3(.020, .020, .026) * (.55 + .9 * vnoise(q * 30.));
  vec3 base = mix(dark, irid * dust, bnd * (1. - vein * .93));
  base += vec3(1., .93, .78) * spots * .9;
  base += teal * .22 * band(.08, .3, r) * dust;
  vec3 c = base * (uAmbCol + uLightCol * (.55 + .45 * abs(dot(n, uLightDir)))) * 1.2;
  c += irid * bnd * (1. - vein) * .32;                                                 /* the band carries its own light */
  c += base * uLightCol * pow(max(dot(-n, uLightDir), 0.), 1.5) * .7;
  vec3 holo = vec3(.72, 1., .85) * (vein * 1.4 + xv + .08) + vec3(1., .8, .4) * (spots * 1.6 + bnd * .25);
  c = mix(c, holo, uHolo);
  float a = mix(1., clamp(vein + xv * .7 + spots + bnd * .28 + .05, 0., 1.), uHolo) * uAlpha;
  gl_FragColor = vec4(fogged(c, dist * (1. - uAbove)), a);`);
const bfly = new THREE.Group(); scene.add(bfly);
const wingR = new THREE.Group(), wingL = new THREE.Group(); bfly.add(wingR, wingL);
[[SH.fore, 0], [SH.hind, 1]].forEach(([shape, hindFlag]) => {
  const g = new THREE.ShapeGeometry(shape, 28); g.rotateX(Math.PI / 2);
  for (const [grp, sx] of [[wingR, 1], [wingL, -1]]) {
    const m = new THREE.Mesh(g, mat({
      side: THREE.DoubleSide, transparent: true, uniforms: { ...wingU, uHind: { value: hindFlag } },
      vertexShader: vert(), fragmentShader: WING_FRAG,
    }));
    m.scale.x = sx; m.position.y = hindFlag ? -.004 : 0; m.renderOrder = 8; m.frustumCulled = false; grp.add(m);
  }
});
{
  const bodyMat = () => mat({
    transparent: true, uniforms: wingU,
    vertexShader: vert(),
    fragmentShader: frag(/* glsl */`uniform float uHolo, uAlpha;`, /* glsl */`
      vec3 base = vec3(.03, .035, .03) + vec3(.10, .07, .03) * band(.0, .5, abs(fract(vO.z * 14.) - .5));
      vec3 c = lit(base, n, v, .6);
      c = mix(c, vec3(.72, 1., .85) * pow(1. - max(dot(n, v), 0.), 1.5), uHolo);
      gl_FragColor = vec4(fogged(c, dist * (1. - uAbove)), mix(1., .55, uHolo) * uAlpha);`),
  });
  const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(.028, .36, 6, 12).rotateX(Math.PI / 2), bodyMat());
  abdomen.position.z = -.08; abdomen.renderOrder = 7;
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), bodyMat()); thorax.scale.set(1, .95, 1.9); thorax.position.z = .08; thorax.renderOrder = 7;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.04, 14, 10), bodyMat()); head.position.z = .2; head.renderOrder = 7;
  bfly.add(abdomen, thorax, head);
  for (const s of [1, -1]) {
    const c = new THREE.QuadraticBezierCurve3(V(.015 * s, .02, .22), V(.06 * s, .1, .36), V(.15 * s, .12, .5));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(12)), new THREE.LineBasicMaterial({ color: 0x1a1c18, transparent: true }));
    l.userData.antenna = true; bfly.add(l);
  }
}
const bflyGlow = makeGlow('#ffd9a0', 1.6);

// its path from the twig up through the canopy and out over the hills
const F = new THREE.CatmullRomCurve3([
  K.clone(), K.clone().add(V(.5, .9, -1.4)), V(1.6, 7, -19), V(.2, 14, -24), V(-2.2, 24, -31), V(-1, 36, -42),
  V(1.6, 47, -62), V(.6, 54, -98), V(0, 57, -150), V(0, 60, -230), V(0, 64, -330),
], false, 'centripetal');
F.arcLengthDivisions = 1500;
const flightT = p => lerp(0, .62, sstep(0, 1, range(.838, .998, p)) * .55 + range(.838, .998, p) * .45);

/* ───────────────────────── 05 · The others who follow ───────────────────────── */
const FLOCK = 150;
const flock = (() => {
  const gR = new THREE.ShapeGeometry([SH.fore, SH.hind], 7); gR.rotateX(Math.PI / 2);
  const gL = gR.clone(); gL.scale(-1, 1, 1);
  const g = mergeGeometries([gR, gL]);
  const phase = new Float32Array(FLOCK).map(() => rand());
  g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  const m = new THREE.InstancedMesh(g, mat({
    side: THREE.DoubleSide,
    vertexShader: vert(/* glsl */`attribute float aPhase;`, /* glsl */`
      float phi = .15 + 1.15 * (.5 + .5 * sin(uTime * (11. + aPhase * 6.) + aPhase * 40.));
      p = vec3(p.x * cos(phi), abs(p.x) * sin(phi), p.z);`, /* glsl */`vI.x = aPhase;`),
    fragmentShader: frag('', /* glsl */`
      vec2 q = vO.xz; float r = length(q);
      float bnd = smoothstep(.28, .42, r) * (1. - smoothstep(.62, .78, r));
      vec3 tint = mix(vec3(.05, .70, .60), vec3(1., .70, .22), fract(vI.x * 7.3));
      vec3 c = mix(vec3(.02, .025, .03), tint, bnd) * (uAmbCol + uLightCol * .8) * 1.4 + tint * bnd * .7;
      gl_FragColor = vec4(c, 1.);`),
  }), FLOCK);
  m.frustumCulled = false; m.count = 0; scene.add(m);
  const items = [];
  for (let i = 0; i < FLOCK; i++) items.push({
    lag: rr(-.11, .02), off: V(rr(-1, 1), rr(-.45, .55), rr(-1, 1)).multiplyScalar(rr(3, 17)), size: rr(.1, .22), ph: rr(0, 6.28), sp: rr(.6, 1.5),
  });
  return { m, items };
})();

/* ───────────────────────── Post-processing ───────────────────────── */
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.low ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .72, .7, .82);
bloom.enabled = !Q.low;
composer.addPass(bloom);

/* A light glow for machines without graphics acceleration: bright areas are picked out at quarter size,
   blurred there, and added back in the last pass. A fraction of the cost of the full bloom above. */
const FSV = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
class LiteBloom extends Pass {
  constructor() {
    super(); this.needsSwap = false;
    const opt = { type: THREE.UnsignedByteType, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, opt); this.b = new THREE.WebGLRenderTarget(4, 4, opt);
    this.pre = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() } }, vertexShader: FSV, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
        void main(){
          vec3 c = (texture2D(tDiffuse, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tDiffuse, vUv + uTexel * vec2(1., -1.)).rgb
                  + texture2D(tDiffuse, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tDiffuse, vUv + uTexel * vec2(1., 1.)).rgb) * .25;
          float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(min(c * smoothstep(.62, 1.25, l) * .5, 1.), 1.);
        }`,
    });
    this.blur = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: FSV, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */`uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb * .227;
          c += (texture2D(tDiffuse, vUv + uDir * 1.385).rgb + texture2D(tDiffuse, vUv - uDir * 1.385).rgb) * .316;
          c += (texture2D(tDiffuse, vUv + uDir * 3.231).rgb + texture2D(tDiffuse, vUv - uDir * 3.231).rgb) * .0703;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.quad = new FullScreenQuad(this.pre);
  }
  setSize(w, h) { this.w = Math.max(2, Math.round(w / 4)); this.h = Math.max(2, Math.round(h / 4)); this.a.setSize(this.w, this.h); this.b.setSize(this.w, this.h); }
  render(renderer, writeBuffer, readBuffer) {
    const q = this.quad, tx = 1 / this.w, ty = 1 / this.h;
    q.material = this.pre; this.pre.uniforms.tDiffuse.value = readBuffer.texture; this.pre.uniforms.uTexel.value.set(tx / 4, ty / 4);
    renderer.setRenderTarget(this.a); q.render(renderer);
    q.material = this.blur;
    for (const [src, dst, dx, dy] of [[this.a, this.b, tx, 0], [this.b, this.a, 0, ty], [this.a, this.b, tx * 2.4, 0], [this.b, this.a, 0, ty * 2.4]]) {
      this.blur.uniforms.tDiffuse.value = src.texture; this.blur.uniforms.uDir.value.set(dx, dy);
      renderer.setRenderTarget(dst); q.render(renderer);
    }
    renderer.setRenderTarget(null);
  }
}
const lite = new LiteBloom(); lite.enabled = Q.low;
composer.addPass(lite);
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uBloom: { value: Q.low ? 1.5 : 0 }, uNoise: { value: NOISE.tex }, uVeil: { value: 0 }, uVeilCol: { value: C('#000') }, uTime: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVeil, uTime, uFade, uAspect; uniform vec3 uVeilCol; varying vec2 vUv;
    uniform sampler2D uNoise, tBloom; uniform float uBloom;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uBloom > 0.) c += texture2D(tBloom, vUv).rgb * uBloom;
      if (uVeil > .002) {
        vec2 q = (vUv - .5) * vec2(uAspect, 1.);
        float n = texture2D(uNoise, q * .30 + vec2(uTime * .006, -uTime * .02)).r * 1.1 + texture2D(uNoise, q * .11 - vec2(uTime * .004, uTime * .03)).r * .3 - .2;
        c = mix(c, uVeilCol * (.55 + .75 * n), clamp(uVeil * (.72 + .5 * n), 0., 1.));
      }
      c = 1. - exp(-c * 1.35);
      c *= mix(1., 1. - smoothstep(.35, 1.05, length((vUv - .5) * vec2(1.25, 1.4))), .62);
      c = pow(c, vec3(1. / 2.2));
      c += (hash(vUv * 931. + fract(uTime) * 7.) - .5) * .028;
      gl_FragColor = vec4(c * uFade, 1.);
    }`,
});
finalPass.uniforms.tBloom.value = lite.a.texture;
composer.addPass(finalPass);

/* ───────────────────────── Labels pinned to the scene ───────────────────────── */
const tagBox = $('.tags'), tags = [];
function addTag(text, base, off, show, ref) {
  const el = document.createElement('div'); el.className = 'tag';
  el.innerHTML = '<i></i><u></u><span></span>'; el.lastChild.textContent = text;
  tagBox.appendChild(el); tags.push({ el, base, off, show, ref, a: 0, w: 0, width: 0 });
}
addTag('Idea workshops', E, V(.26, .2, -.12), p => bump(.2, .225, .268, p) > .5, E);
addTag('Opportunity mapping', E, V(-.34, .12, .02), p => bump(.212, .237, .268, p) > .5, E);
addTag('Technical feasibility', E, V(.2, -.12, .26), p => bump(.224, .249, .268, p) > .5, E);
const NODES = [['User research', .2], ['Rapid prototypes', .42], ['Validation sprints', .64], ['MVP roadmap', .86]].map(([text, k]) => {
  const a = lerp(A_EGG, A_END, k), pos = crawl.getPointAt(a / CL).add(V(0, .16, 0));
  const dot = makeGlow('#ffd68a', .34); dot.position.copy(pos).add(V(0, -.13, 0));
  addTag(text, pos, V(), p => headArc(p) > a + .25 && p < .535, null);
  return { a, dot };
});
[['Product design', -2.3, .34], ['Web & mobile engineering', -.5, .52], ['Cloud & DevOps', .75, -.18], ['AI & data', 2.2, .3], ['Quality engineering', 3.6, -.3]].forEach(([text, ang, y], i) => {
  addTag(text, K, V(Math.cos(ang) * .62, y, Math.sin(ang) * .62), p => p > .598 + i * .012 && p < .697, K);
});

/* ───────────────────────── Camera path ───────────────────────── */
const KF = [];
const kf = (p, pos, look, s = 0, v = 0) => KF.push({ p, pos, look, s, v });
const rel = (base, x, y, z) => base.clone().add(V(x, y, z));
{
  kf(0, V(0, 64, 38), V(0, 57, -200));
  kf(.06, V(0, 60, 22), V(0, 46, -200));
  kf(.095, V(.6, 40, 16), V(0, 8, -40));
  kf(.125, V(1.3, 18, 10.5), rel(E, 0, 2.5, -5));
  kf(.152, V(1.9, 6.4, 6.8), rel(E, 0, .5, -.5));
  kf(.19, rel(E, 1.5, .78, 1.95), E, 1, 1);
  kf(.24, rel(E, .78, .3, .86), E, 1, 1);
  kf(.29, rel(E, -.3, .42, 1.02), E, 1, 1);
  const c33 = headPos(.33), c38 = headPos(.38), c43 = headPos(.43), c48 = headPos(.485);
  kf(.33, rel(c33, .95, .5, 1.1), c33, -1, 1);
  kf(.38, rel(c38, 1.4, .32, .5), rel(c38, 0, .02, -.2), -1, 1);
  kf(.43, rel(c43, 1.15, .62, -.75), c43, 0, 1);
  kf(.485, rel(c48, .55, .3, 1.5), rel(c48, 0, 0, -.3), 0, 1);
  kf(.535, rel(K, -1.0, .42, 1.55), rel(K, 0, .1, 0), 1, 1);
  kf(.575, rel(K, -1.3, .16, 1.2), K, 1, 1);
  kf(.615, rel(K, -.35, .04, 1.62), K, 1, 1);
  kf(.655, rel(K, .95, -.04, 1.3), K, 1, 1);
  kf(.70, rel(K, 1.5, .1, .55), K, 1, 1);
  kf(.745, rel(K, 1.15, -.1, 1.2), K, -1, 1);
  kf(.79, rel(K, .5, -.2, 1.5), rel(K, 0, -.02, 0), -1, 1);
  kf(.835, rel(K, .2, .0, 2.1), rel(K, 0, .2, 0), -1, 1);
  kf(.87, rel(K, .2, .6, 2.6), rel(K, 0, 1.5, -2), 0, 0);
}
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V();
function cr(a, b, c, d, t, out) {
  const t2 = t * t, t3 = t2 * t;
  out.x = .5 * (2 * b.x + (-a.x + c.x) * t + (2 * a.x - 5 * b.x + 4 * c.x - d.x) * t2 + (-a.x + 3 * b.x - 3 * c.x + d.x) * t3);
  out.y = .5 * (2 * b.y + (-a.y + c.y) * t + (2 * a.y - 5 * b.y + 4 * c.y - d.y) * t2 + (-a.y + 3 * b.y - 3 * c.y + d.y) * t3);
  out.z = .5 * (2 * b.z + (-a.z + c.z) * t + (2 * a.z - 5 * b.z + 4 * c.z - d.z) * t2 + (-a.z + 3 * b.z - 3 * c.z + d.z) * t3);
  return out;
}
const camState = { pos: V(), look: V(), s: 0, v: 0 };
function sampleCam(p) {
  const n = KF.length; let i = 0;
  while (i < n - 2 && p >= KF[i + 1].p) i++;
  const k0 = KF[Math.max(i - 1, 0)], k1 = KF[i], k2 = KF[i + 1], k3 = KF[Math.min(i + 2, n - 1)];
  const t = clamp01((p - k1.p) / (k2.p - k1.p)), ts = t * t * (3 - 2 * t);
  cr(k0.pos, k1.pos, k2.pos, k3.pos, t, camState.pos);
  cr(k0.look, k1.look, k2.look, k3.look, t, camState.look);
  camState.s = lerp(k1.s, k2.s, ts); camState.v = lerp(k1.v, k2.v, ts);
  // chasing the butterfly once it leaves the twig
  const chase = sstep(.838, .875, p);
  if (chase > 0) {
    const tf = flightT(p), lag = .012 + .05 * sstep(.93, 1, p);
    const at = F.getPointAt(clamp01(tf)), tan = F.getTangentAt(clamp01(Math.max(tf - lag, 0)));
    _e.copy(F.getPointAt(clamp01(Math.max(tf - lag, 0)))).addScaledVector(tan, -1.9 - 4 * sstep(.9, 1, p)).add(_f.set(.5, .55 + 1.6 * sstep(.9, 1, p), 0));
    _f.copy(at).lerp(F.getPointAt(clamp01(tf + .05)), .35 + .5 * sstep(.95, 1, p));
    camState.pos.lerp(_e, chase); camState.look.lerp(_f, chase);
    camState.s = lerp(camState.s, .35 * (1 - sstep(.94, .97, p)), chase); camState.v = lerp(camState.v, 0, chase);
  }
  return camState;
}

/* ───────────────────────── Colour of the hour ───────────────────────── */
const PAL = {
  top: [C('#03070f'), C('#2c5488')], hor: [C('#0f2d3a'), C('#f8a35c')],
  fog: [C('#05161a'), C('#44603a')], amb: [C('#17343c'), C('#77805a')], light: [C('#5f8fb5'), C('#ffc27a')],
  mistLo: [C('#0a1f29'), C('#6f6a94')], mistHi: [C('#2a5561'), C('#fbd0a0')], hill: [C('#040b12'), C('#262f58')],
};
const MOON = V(-.45, .75, -.35).normalize(), SUNLIT = V(.2, .34, -1).normalize();
function setHour(dawn) {
  G.uDawn.value = dawn;
  skyU.uTop.value.lerpColors(...PAL.top, dawn); skyU.uHor.value.lerpColors(...PAL.hor, dawn);
  G.uFogColor.value.lerpColors(...PAL.fog, dawn);
  G.uAmbCol.value.lerpColors(...PAL.amb, dawn);
  G.uLightCol.value.lerpColors(...PAL.light, dawn).multiplyScalar(lerp(1.0, 2.3, dawn));
  G.uLightDir.value.copy(MOON).lerp(SUNLIT, dawn).normalize();
  G.uSunDir.value.set(.2, lerp(-.11, .1, dawn), -1).normalize();
  mistU.uLo.value.lerpColors(...PAL.mistLo, dawn); mistU.uHi.value.lerpColors(...PAL.mistHi, dawn);
  hillU.uHill.value.lerpColors(...PAL.hill, dawn); hillU.uMist.value.copy(mistU.uLo.value).lerp(skyU.uHor.value, .38);
  finalPass.uniforms.uVeilCol.value.copy(mistU.uHi.value).lerp(mistU.uLo.value, lerp(.45, .1, dawn));
}

/* ───────────────────────── Per-frame update ───────────────────────── */
const dummy = new THREE.Object3D(), mtx = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const qHang = new THREE.Quaternion(), ZERO = V();
{ // hanging pose: head up, upper wing surfaces turned to where the camera will be
  const Dv = V(.5, 0, 1.5).normalize(), Zv = V(0, 1, 0), Xv = Dv.clone().cross(Zv).normalize();
  qHang.setFromRotationMatrix(mtx.makeBasis(Xv, Dv, Zv));
}
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });
let W = 1, H = 1, portrait = false;

function update(p, t) {
  const dawn = sstep(.60, .875, p);
  setHour(dawn);
  G.uTime.value = t;

  /* egg */
  const eggOut = sstep(.288, .314, p);
  egg.visible = eggOut < 1;
  eggU.uDissolve.value = eggOut;
  eggU.uGlow.value = lerp(.55, 1.9, sstep(.19, .29, p));
  egg.rotation.y = t * .1;
  eggGlow.material.uniforms.uInt.value = (.16 + .26 * sstep(.19, .285, p)) * (1 - sstep(.3, .33, p)) + .8 * bump(.283, .3, .325, p);
  const ringA = sstep(.195, .228, p) * (1 - sstep(.275, .3, p));
  eggRings.visible = ringA > .001;
  eggRings.children.forEach((r, i) => { r.material.opacity = ringA * (.75 - i * .15); r.rotation.y = t * (.25 - i * .17) + i; });
  eggLeaf.material.uniforms.uDigital.value = sstep(.215, .3, p);

  /* caterpillar */
  const aHead = headArc(p);
  const born = sstep(.292, .318, p), gone = sstep(.535, .562, p);
  cat.visible = born > 0 && gone < 1;
  if (cat.visible) {
    const size = lerp(.34, 1, sstep(.30, .43, p)) * born * (1 - gone);
    const bunch = sstep(.512, .55, p);
    const phase = aHead * 34 + t * (reduced ? 0 : 1.2);
    let a = aHead;
    for (let i = 0; i < SEG; i++) {
      const wave = Math.sin(phase - i * .85);
      const u = clamp01(a / CL), pos = crawl.getPointAt(u), tan = crawl.getTangentAt(u);
      const vert = sstep(.6, .95, Math.abs(tan.y));
      _a.set(vert, 1 - vert, 0).normalize();
      const upv = _a.addScaledVector(tan, -_a.dot(tan)).normalize(), side = _b.copy(upv).cross(tan).normalize();
      const taper = i === 0 ? 1.12 : 1 - .32 * Math.pow(i / (SEG - 1), 2.2);
      const r = .05 * size * taper;
      pos.addScaledVector(upv, r * .82 + .018 * size * Math.max(0, wave) * (1 - bunch));
      mtx.makeBasis(side, upv, tan);
      dummy.position.copy(pos); dummy.quaternion.setFromRotationMatrix(mtx); dummy.scale.set(r, r * (1 + .08 * wave), r * 1.12);
      dummy.updateMatrix(); cat.setMatrixAt(i, dummy.matrix);
      a -= .074 * size * taper * (1 + .2 * Math.sin(phase - i * .85 + 1.2)) * (1 - .72 * bunch);
    }
    cat.instanceMatrix.needsUpdate = true;
  }
  for (const l of leaves) {
    const la = l.a - T_EGG * BL + (A_EGG + .9);                    // the leaf's place measured along the crawl
    l.m.material.uniforms.uDigital.value = l.a > T_HANG * BL ? sstep(.6, .69, p) * .8 : l.a < T_EGG * BL ? 0 : clamp01((aHead - la + .2) / .9) * (p > .3 ? 1 : 0);
  }
  const trailA = (p > .3 ? 1 : 0) * (1 - sstep(.8, .86, p));
  trail.visible = trailA > 0;
  trail.geometry.setDrawRange(Math.floor(A_EGG / CL * TRAIL_N), Math.max(0, Math.floor((Math.min(aHead, A_END - .7) - A_EGG) / CL * TRAIL_N)));
  trail.material.opacity = .5 * trailA;
  for (const nd of NODES) nd.dot.material.uniforms.uInt.value = (aHead > nd.a ? .9 + .25 * Math.sin(t * 2 + nd.a) : 0) * (1 - sstep(.8, .86, p)) * sstep(0, .25, aHead - nd.a);

  /* chrysalis */
  const formed = sstep(.527, .566, p), glass = sstep(.588, .652, p), split = sstep(.70, .748, p);
  chrys.visible = formed > 0 && split < 1;
  const cs = lerp(.12, 1, 1 - Math.pow(1 - formed, 3));
  chrys.scale.setScalar(cs);
  chrys.rotation.z = Math.sin(t * .8) * .035; chrys.rotation.x = Math.sin(t * .63 + 1) * .025;
  chrysU.uGlass.value = glass; chrysU.uDissolve.value = split;
  chrys.userData.shell.material.depthWrite = glass < .5;
  silk.material.opacity = formed * .5 * (1 - sstep(.84, .86, p));
  const hudA = sstep(.572, .615, p) * (1 - sstep(.69, .722, p));
  hud.visible = hudA > .001;
  hudRings.forEach(([r, , sp], i) => { r.material.opacity = hudA * (.6 - i * .09); r.rotation.y = t * sp + i * 1.3; r.scale.setScalar(lerp(.6, 1, hudA)); });
  const sy = Math.sin(t * .7) * .26;
  scanRing.position.y = sy; scanRing.scale.setScalar(.55 + .45 * Math.cos(sy * 3.4)); scanRing.material.opacity = hudA * .9;
  helixU.uInt.value = hudA;
  coreGlow.material.uniforms.uInt.value = .06 * formed * (1 - split) + .3 * glass * (1 - split) * (.8 + .2 * Math.sin(t * 2.2)) + 1.0 * bump(.695, .722, .765, p);

  /* butterfly */
  const seen = sstep(.6, .655, p);
  bfly.visible = seen > 0;
  const fly = sstep(.838, .86, p);
  if (bfly.visible) {
    const holo = 1 - sstep(.706, .75, p);
    wingU.uHolo.value = holo; wingU.uAlpha.value = seen * lerp(1, .8, holo);
    const blend = holo > .5 ? THREE.AdditiveBlending : THREE.NormalBlending;
    for (const g of [wingR, wingL]) for (const m of g.children) { m.material.blending = blend; m.material.depthWrite = holo < .5; }
    const grow = sstep(.706, .768, p);
    const tf = flightT(p);
    const fp = F.getPointAt(clamp01(tf)), ft = F.getTangentAt(clamp01(tf));
    const bob = fly * Math.sin(t * 5.2) * .09;
    bfly.position.copy(K).lerp(fp, fly); bfly.position.y += bob - (1 - fly) * .03 * grow;
    bfly.scale.setScalar(lerp(.125, .46, grow));
    q1.setFromAxisAngle(UP, holo * t * .45 + (1 - holo) * Math.sin(t * .5) * .06).multiply(qHang);
    q2.setFromRotationMatrix(mtx.lookAt(ft, ZERO, UP));
    bfly.quaternion.copy(q1).slerp(q2, fly);
    const open = sstep(.752, .8, p);
    const rest = lerp(1.47, .42 + .34 * Math.sin(t * 1.15) * (reduced ? 0 : 1), open);
    const flap = .22 + 1.12 * (.5 + .5 * Math.sin(t * 15));
    const phi = lerp(rest, flap, fly);
    wingR.rotation.z = phi; wingL.rotation.z = -phi;
    bfly.children.forEach(c => { if (c.userData.antenna) c.material.opacity = (1 - holo) * seen; });
    bflyGlow.position.copy(bfly.position);
    bflyGlow.material.uniforms.uInt.value = .28 * grow * (1 - fly * .4);
  } else bflyGlow.material.uniforms.uInt.value = 0;

  /* the others */
  const crowd = sstep(.868, .915, p);
  flock.m.count = crowd > 0 ? FLOCK : 0;
  if (crowd > 0) {
    const tf = flightT(p);
    flock.items.forEach((it, i) => {
      const ti = tf - it.lag * (.35 + .65 * crowd) + .012 * Math.sin(t * .2 * it.sp + it.ph);
      const on = sstep(.05, .2, ti) * sstep(i / FLOCK * .8, i / FLOCK * .8 + .2, crowd);
      const tc = clamp01(ti), pos = F.getPointAt(tc), tan = F.getTangentAt(tc);
      const spread = .35 + .65 * sstep(.2, .5, tc);
      pos.addScaledVector(it.off, spread);
      pos.x += Math.sin(t * it.sp + it.ph) * .6; pos.y += Math.sin(t * it.sp * 1.7 + it.ph) * .4 + Math.max(0, 34 - pos.y) * .0;
      tan.x += Math.cos(t * it.sp + it.ph) * .25; tan.y += Math.cos(t * it.sp * 1.7 + it.ph) * .2;
      dummy.position.copy(pos); dummy.quaternion.setFromRotationMatrix(mtx.lookAt(tan.normalize(), ZERO, UP)); dummy.scale.setScalar(it.size * on + 1e-5);
      dummy.updateMatrix(); flock.m.setMatrixAt(i, dummy.matrix);
    });
    flock.m.instanceMatrix.needsUpdate = true;
  }

  /* camera */
  const cs2 = sampleCam(p);
  pointer.sx += (pointer.x - pointer.sx) * .04; pointer.sy += (pointer.y - pointer.sy) * .04;
  const float_ = reduced ? 0 : 1;
  camera.position.copy(cs2.pos);
  camera.position.x += Math.sin(t * .31) * .018 * float_; camera.position.y += Math.sin(t * .23 + 1) * .014 * float_;
  camera.up.set(0, 1, 0); camera.lookAt(cs2.look);
  camera.rotateY(-pointer.sx * .028); camera.rotateX(-pointer.sy * .018);
  const above = sstep(24, 32, camera.position.y);
  G.uAbove.value = above;
  const wantNear = above > .5 ? 1 : .05, wantFar = above > .5 ? 4000 : 400;
  if (camera.near !== wantNear) { camera.near = wantNear; camera.far = wantFar; }
  const offX = portrait ? 0 : -cs2.s * .155 * W, offY = portrait ? cs2.v * .15 * H : 0;
  camera.setViewOffset(W, H, offX, offY, W, H);
  G.uFogDensity.value = lerp(.05, .041, dawn);
  sky.position.copy(camera.position); sky.scale.setScalar(above > .5 ? 9 : 1);
  mist.position.x = camera.position.x; mist.position.z = camera.position.z;
  skyGroup.visible = above > .002; forest.visible = above < .998;
  for (const g of glows) { g.quaternion.copy(camera.quaternion); g.visible = g.material.uniforms.uInt.value > .002; }

  const y = camera.position.y;
  finalPass.uniforms.uVeil.value = sstep(9, 23, y) * (1 - sstep(33, 47, y));
  finalPass.uniforms.uTime.value = t;
  bloom.strength = lerp(.72, .6, dawn);

  /* labels */
  camera.updateMatrixWorld();
  for (const tg of tags) {
    let want = tg.show(p) ? 1 : 0, x = 0, yy = 0, left = false;
    if (want || tg.a > .01) {
      _c.copy(tg.base).addScaledVector(tg.off, portrait ? .66 : 1).project(camera);
      x = (_c.x * .5 + .5) * W; yy = (-_c.y * .5 + .5) * H;
      if (!tg.width) tg.width = tg.el.offsetWidth;
      if (tg.ref) { _d.copy(tg.ref).project(camera); left = _c.x < _d.x; }
      if (left && x - tg.width < 52) left = false;
      if (!left && x + tg.width > W - 14) left = true;
      if (_c.z > 1 || x - (left ? tg.width : 0) < 52 || x + (left ? 0 : tg.width) > W - 14 || yy < 70 || yy > H * (portrait ? .58 : .94)) want = 0;
    }
    tg.a += (want - tg.a) * .12;
    if (tg.a < .01) { if (tg.w) { tg.el.style.opacity = 0; tg.w = 0; } continue; }
    tg.el.classList.toggle('tag--l', left);
    tg.el.style.transform = `translate3d(${x.toFixed(1)}px, ${yy.toFixed(1)}px, 0)` + (left ? ' translateX(-100%)' : '');
    tg.el.style.opacity = tg.a.toFixed(3); tg.w = 1;
  }
}

/* ───────────────────────── Page furniture ───────────────────────── */
const beats = $$('.beat').map(el => { const [a, b] = el.dataset.range.split(',').map(Number); return { el, a, b, on: false }; });
const rail = $('.rail'), railBtns = $$('.rail button'), cue = $('.cue');
const CH = [.14, .30, .53, .71, .838, .948], STOPS = railBtns.map(b => +b.dataset.to);
let chapter = -2;
function furnish(p, ready) {
  for (const b of beats) { const on = ready && p >= b.a && p < b.b; if (on !== b.on) { b.on = on; b.el.classList.toggle('is-on', on); } }
  let ch = -1; for (let i = 0; i < 5; i++) if (p >= CH[i] && p < CH[i + 1]) ch = i;
  if (ch !== chapter) { chapter = ch; railBtns.forEach((b, i) => { b.classList.toggle('is-active', i === ch); b.classList.toggle('is-past', ch === -1 ? p > .9 : i < ch); if (i === ch) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
  rail.classList.toggle('is-on', ready && p > .135 && p < .952);
  let fill = 0;
  for (let i = 0; i < 4; i++) if (p >= STOPS[i]) fill = (i + range(STOPS[i], STOPS[i + 1], p)) / 4;
  rail.style.setProperty('--fill', fill.toFixed(4));
  cue.classList.toggle('is-on', ready && p < .012);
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
    src.connect(lp).connect(master).connect(actx.destination); src.start(); lfo.start();
  }
  btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true'; btn.setAttribute('aria-pressed', String(on));
    try {
      if (!actx) buildWind(); if (on) actx.resume();
      const now = actx.currentTime; master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(on ? .22 : 0, now + (on ? 2 : .8));
      if (!on) setTimeout(() => { if (btn.getAttribute('aria-pressed') !== 'true') actx.suspend(); }, 900);
    } catch (err) { console.warn('[audio] unavailable:', err.message); }
  });
}

/* ───────────────────────── Size, loop, loader ───────────────────────── */
function resize() {
  W = innerWidth; H = innerHeight; portrait = W / H < 1.1 || W < 760;
  const dpr = Math.min(devicePixelRatio || 1, W * H > 2.4e6 ? 1.25 : 1.6) * Q.scale;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  composer.setPixelRatio(dpr); composer.setSize(W, H);
  camera.aspect = W / H; camera.fov = portrait ? 46 : 38; camera.updateProjectionMatrix();
  G.uPx.value = H * dpr / (2 * Math.tan(camera.fov * Math.PI / 360));
  finalPass.uniforms.uAspect.value = W / H;
}
addEventListener('resize', resize); resize();

const params = new URLSearchParams(location.search);
let frozen = params.has('p') ? +params.get('p') : null;
let prog = scrollY / maxScroll(), ready = false, readyAt = 0, last = performance.now(), clock = 0;
window.__journey.jump = v => { frozen = null; scrollTo(0, v * maxScroll()); prog = v; };
window.__journey.freeze = v => { frozen = v; };
for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, () => { frozen = null; }, { passive: true });   // any real input releases a ?p= hold
window.__journey.state = () => ({ prog, ready, gpu: gpuName, low: Q.low, scale: +Q.scale.toFixed(2), ms: +avgMs.toFixed(1), cam: camera.position.toArray().map(n => +n.toFixed(2)) });
Object.assign(window.__journey, { Q, bloom, lite, resize: () => resize() });
let avgMs = 16, accMs = 0, accN = 0;

let compiled = false;
(renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera)))
  .catch(err => console.warn('[journey] precompile skipped:', err.message)).then(() => { compiled = true; });
const counter = $('.loader__count'), t0 = performance.now(), MIN_LOAD = 1900;
let frames = 0, shown = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const rawMs = now - last;
  const dt = Math.min(.1, rawMs / 1000); last = now; clock += dt;
  if (document.visibilityState === 'visible' && rawMs < 2000) { accMs += rawMs; accN++; }
  if (accN >= 24) {                                                  // keep the frame rate usable
    avgMs = accMs / accN; accMs = accN = 0;
    if (!params.has('fixed')) {
      if (avgMs > 42 && Q.scale > .3) { Q.scale = Math.max(.3, Q.scale * (avgMs > 90 ? .7 : .85)); resize(); }
      else if (avgMs < 19 && Q.scale < 1) { Q.scale = Math.min(1, Q.scale * 1.12); resize(); }
    }
  }
  const target = frozen ?? clamp01(scrollY / maxScroll());
  prog = reduced || frozen !== null ? target : prog + (target - prog) * (1 - Math.exp(-dt * 4.2));
  if (Math.abs(target - prog) < 1e-5) prog = target;

  if (!ready) {
    const want = Math.min((now - t0) / MIN_LOAD, compiled && frames > 3 ? 1 : .9);
    shown += (want - shown) * .12;
    counter.textContent = String(Math.min(100, Math.round(shown * 100))).padStart(3, '0');
    if (shown > .995 && compiled && frames > 3) { ready = true; readyAt = clock; body.classList.add('is-ready'); }
  }
  const intro = ready ? 1 - Math.pow(1 - clamp01((clock - readyAt) / 3.2), 3) : 0;
  finalPass.uniforms.uFade.value = ready ? clamp01((clock - readyAt) / 1.8) : 0;
  if (!compiled) return;
  update(prog, clock);
  if (intro < 1 && prog < .14) camera.position.z += (1 - intro) * 16;       // drift in as the scene first appears
  composer.render();
  frames++;
  furnish(prog, ready && intro > .25);
}
requestAnimationFrame(tick);
