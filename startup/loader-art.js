/* The loader's drawing: something from the forest that grows as the film loads, in place of a number.
   data-art on .loader picks it:
     rings  a tree's growth rings, laid down from the pith outward (the enterprise journey)
     pupa   a chrysalis hanging from a twig, drawn from the silk down (the startup journey)
   The journey calls window.__loaderArt(0..1) with its loading progress; each stroke draws over its own stretch of it. */
(() => {
  const box = document.querySelector('.loader'); if (!box) return;
  const NS = 'http://www.w3.org/2000/svg', kind = box.dataset.art || 'rings';
  const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
  const svg = el('svg', { viewBox: '-110 -110 220 220', class: 'loader__art loader__art--' + kind, 'aria-hidden': 'true' });
  let g = el('g', {}, svg);
  const parts = [];
  // a stroke that starts drawing `at` steps in and takes `len` steps
  const stroke = (d, at, len, width, opacity) => { parts.push({ el: el('path', { d, pathLength: 1, 'stroke-width': width, 'stroke-opacity': opacity }, g), at, len, f: -1 }); };
  let seed = 41;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n1 = v => v.toFixed(1);

  if (kind === 'pupa') {
    const cubic = (p, t) => { const u = 1 - t; return [u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6], u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]]; };
    const SIDES = [                                                                             // the case's two flanks, each in two curves, silk end to head
      [[0, -78, -15, -75, -39, -54, -39, -25], [-39, -25, -39, 16, -25, 80, 0, 91]],
      [[0, -78, 17, -75, 41, -52, 40, -23], [40, -23, 39, 18, 23, 82, 0, 91]]];
    const edge = (side, y) => { let best = 0, gap = 1e9; for (const c of SIDES[side]) for (let t = 0; t <= 1; t += .01) { const q = cubic(c, t), d = Math.abs(q[1] - y); if (d < gap) { gap = d; best = q[0]; } } return best; };
    stroke('M-80,-90 Q-22,-101 30,-95 T86,-101', 0, 1.8, 1.7, .9);                              // the twig it hangs from
    stroke('M46,-97 C52,-112 74,-114 82,-107 C73,-99 58,-95 46,-97', 1, 1.4, .9, .55);          // and one leaf on it
    const twig = g;
    g = el('g', {}, twig);                                                                      // everything below the twig hangs, and sways
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el('animateTransform', { attributeName: 'transform', type: 'rotate', values: '-2.2 0 -96; 2.2 0 -96; -2.2 0 -96', dur: '5.5s', repeatCount: 'indefinite', calcMode: 'spline', keyTimes: '0; .5; 1', keySplines: '.45 0 .55 1; .45 0 .55 1' }, g);
    stroke('M0,-96 L0,-78', 1.4, 1, 1.3, .9);                                                   // the silk
    for (const side of SIDES) stroke('M' + side[0].slice(0, 2).join(',') + ' C' + side[0].slice(2).join(' ') + ' C' + side[1].slice(2).join(' '), 2.2, 4.6, 1.6, .95);
    [-64, -52, -40].forEach((y, j) => stroke(`M${n1(edge(0, y))},${y} Q0,${y + 6 + j} ${n1(edge(1, y))},${y}`, 3 + j * .7, 1.6, .85, .55));   // the abdomen's segments
    stroke(`M${n1(edge(0, -27))},-27 Q0,-17 ${n1(edge(1, -27))},-27`, 5.2, 1.8, 1.5, .95);     // the ridge
    stroke('M0,-21 Q1.5,30 0,86', 6.2, 3, .8, .5);                                              // where the two wings meet
    for (const sgn of [-1, 1]) {
      const side = sgn < 0 ? 0 : 1;
      stroke(`M${n1(edge(side, -22) * .86)},-21 C${sgn * 30},10 ${sgn * 20},54 ${sgn * 5},80`, 6.6, 3, 1, .75);        // the edge of a folded wing
      [[8, .6], [28, .52], [46, .44]].forEach(([y, k], j) => stroke(`M${sgn * 9},${-17 + j * 3} Q${n1(sgn * 14)},${n1(y * .5)} ${n1(edge(side, y) * k)},${y}`, 7.6 + j * .6, 2, .8, .6));   // its veins, showing through
    }
    for (let j = 0; j < 5; j++) {                                                               // the gold points along the ridge, last
      const t = (j + .5) / 5, x = edge(0, -27) * (1 - t) + edge(1, -27) * t, y = -27 + 10 * (1 - (2 * t - 1) ** 2) - 4.2;
      stroke(`M${n1(x - .9)},${n1(y)} a.9,.9 0 1,0 1.8,0 a.9,.9 0 1,0 -1.8,0`, 10 + j * .25, .7, 1.5, 1);
    }
  } else {
    const N = 14, R = 90, widths = Array.from({ length: N }, () => 4 + 5.5 * rnd()), sum = widths.reduce((a, b) => a + b, 0);
    const shape = a => 1 + .045 * Math.sin(a + 1.1) + .03 * Math.sin(2 * a + .5) + .018 * Math.sin(3 * a + 2.2);   // every ring follows the trunk's own outline
    const ring = (r, wob, p1, p2, from) => {
      const off = 1 - r / R, cx = 6 * off, cy = -4.5 * off, pts = [];                         // the pith sits off-centre; the rings even out as they widen
      for (let k = 0; k < 132; k++) { const a = from + k / 132 * Math.PI * 2, rr = r * (shape(a) + wob * Math.sin(5 * a + p1) + wob * .7 * Math.sin(9 * a + p2)); pts.push(n1(cx + rr * Math.cos(a)) + ',' + n1(cy + rr * Math.sin(a) * .95)); }
      return 'M' + pts.join('L') + 'Z';
    };
    stroke(ring(1.5, 0, 0, 0, 0), 0, .8, 2, .9);                                              // the pith
    let r = 0;
    for (let i = 0; i < N; i++) {
      r += widths[i] / sum * R;
      const late = i % 4 === 3 || rnd() > .82, last = i === N - 1;                            // a dense ring now and then; the last one is the bark
      stroke(ring(r, .013, rnd() * 6.3, rnd() * 6.3, i * 2.4), .4 + i, 2.6, last ? 2.4 : late ? 1.5 : .8, last ? 1 : late ? .85 : .42 + .25 * rnd());
      if (last) stroke(ring(r * 1.05, .02, rnd() * 6.3, rnd() * 6.3, 1), .9 + i, 2.6, .9, .45);
    }
    for (const [a, to, at] of [[.5, 50, 5], [2.75, 34, 7.5], [4.3, 62, 9.5]])               // drying checks, from the pith out
      stroke(`M${n1(6 + 5 * Math.cos(a))},${n1(-4.5 + 5 * Math.sin(a))} Q${n1(to * .55 * Math.cos(a + .07))},${n1(to * .55 * Math.sin(a + .07))} ${n1(to * Math.cos(a))},${n1(to * Math.sin(a))}`, at, 2.4, .7, .3);
  }

  const total = Math.max(...parts.map(p => p.at + p.len));
  window.__loaderArt = load => {
    const x = Math.max(0, Math.min(1, load)) * total;
    for (const p of parts) {
      const t = Math.max(0, Math.min(1, (x - p.at) / p.len)), f = +(t * t * (3 - 2 * t)).toFixed(3);
      if (f === p.f) continue;
      p.f = f; p.el.style.strokeDashoffset = 1 - f; p.el.style.visibility = f > 0 ? 'visible' : 'hidden';
    }
  };
  window.__loaderArt(0);
  box.prepend(svg);
  // once the scene has taken over, nothing here should still be animating
  new MutationObserver((_, o) => { if (document.body.classList.contains('is-ready')) { o.disconnect(); setTimeout(() => svg.remove(), 2600); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();
