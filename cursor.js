/* The pointer is a leaf.
   It is a real cursor, drawn by the browser like any other, so it moves exactly as the usual arrow does: a leaf
   held like an arrow, its tip the point that clicks, its stalk trailing down to the right. It is drawn as a leaf
   is: one half in light and one in shade, a midrib that bows a little, fine veins, a soft shadow beneath. Over
   anything that can be clicked it is an autumn leaf. Only with a real mouse or trackpad; touch is unchanged. */
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  // c: [lit top, lit bottom, shade top, shade bottom, edge, vein, stalk]
  const leafSvg = (c, size = 36) =>
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 36 36'>` +
    `<defs><linearGradient id='a' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c[0]}'/><stop offset='1' stop-color='${c[1]}'/></linearGradient>` +
    `<linearGradient id='b' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c[2]}'/><stop offset='1' stop-color='${c[3]}'/></linearGradient></defs>` +
    // shadow, a little down and to the right
    `<path d='M3.600 4.200C13.800 3.600 28.800 9.200 30.100 21.200c.3 3-1 5.500-3.500 6.200l8 8-1.200 1-7.800-7.600c-1.200 1.800-3.600 2.600-6 2.400C7.600 30.100 4.100 13.200 3.600 4.200Z' fill='#000' opacity='.26'/>` +
    // stalk
    `<path d='M24.600 24.600Q29 28.300 33.200 32.800' fill='none' stroke='${c[6]}' stroke-width='1.700' stroke-linecap='round'/>` +
    // the half in shade, then the half in light
    `<path d='M2 2C2.500 11 6 25 19 27.500c2.500.3 4.800-.7 6-2.500Q12 13.500 2 2Z' fill='url(#b)'/>` +
    `<path d='M2 2C12 1.500 27 7 28.500 19c.3 3-1 5.500-3.500 6Q12 13.500 2 2Z' fill='url(#a)'/>` +
    // edge, kept thin
    `<path d='M2 2C12 1.500 27 7 28.500 19c.3 3-1 5.500-3.500 6-1.200 1.800-3.500 2.800-6 2.500C6 25 2.500 11 2 2Z' fill='none' stroke='${c[4]}' stroke-width='.7' stroke-linejoin='round'/>` +
    // midrib and veins
    `<path d='M2.600 2.600Q12.300 13.700 25 25' fill='none' stroke='${c[5]}' stroke-width='.9' stroke-linecap='round'/>` +
    `<path d='M7.300 8.200Q12 7.300 16.500 4.600M11.400 12.700Q17.500 11.800 23 8.600M15.800 17Q22 16.400 27.200 13.600M20.200 21Q24.600 20.800 28.300 19M7.300 8.200Q6.300 11.600 4 14.200M11.400 12.700Q10.300 17.500 6.800 21.300M15.800 17Q14.800 21.600 11.700 25M20.200 21Q19.600 24.200 17.600 27' fill='none' stroke='${c[5]}' stroke-width='.45' stroke-linecap='round' opacity='.75'/>` +
    `</svg>`;
  const GREEN = ['#A9D56A', '#5E9A38', '#5C9440', '#2F6A2C', '#1F4A1F', '#E2F1B8', '#6B7A33'];
  const AUTUMN = ['#F6CF68', '#DD9A2E', '#D99B33', '#A8671C', '#6E420F', '#FFEFC2', '#8A5A1E'];
  const cur = c => 'url("data:image/svg+xml,' + encodeURIComponent(leafSvg(c)) + '") 2 2';
  const css = document.createElement('style');
  css.textContent = `
    html, html * { cursor: ${cur(GREEN)}, auto !important; }
    html a[href], html a[href] *, html button, html button *, html [role="button"], html [role="button"] *, html summary, html label, html select, html [data-go], html [data-go] * { cursor: ${cur(AUTUMN)}, pointer !important; }
    html input[type="text"], html input[type="email"], html textarea { cursor: text !important; }
  `;
  document.head.appendChild(css);
  window.__leaf = { svg: leafSvg, GREEN, AUTUMN };
})();
