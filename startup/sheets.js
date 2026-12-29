/* A button at each stage opens a panel with what Vonnue does there. It closes on its ✕, Escape,
   a click outside, or when the story scrolls on to the next stage. */
(() => {
  const scrim = document.querySelector('.scrim');
  let sheet = null, opener = null, watch = null;

  function close(refocus) {
    if (!sheet) return;
    sheet.classList.remove('is-open'); sheet.inert = true;
    document.body.classList.remove('sheet-open');
    opener.setAttribute('aria-expanded', 'false');
    if (watch) { watch.disconnect(); watch = null; }
    if (refocus) opener.focus({ preventScroll: true });
    sheet = opener = null;
  }

  function open(btn) {
    const next = document.getElementById(btn.getAttribute('aria-controls'));
    if (!next) return;
    close(false);
    sheet = next; opener = btn;
    sheet.inert = false; sheet.classList.add('is-open');
    document.body.classList.add('sheet-open');
    btn.setAttribute('aria-expanded', 'true');
    sheet.querySelector('.sheet__in').scrollTop = 0;
    sheet.querySelector('.sheet__close').focus({ preventScroll: true });
    const beat = btn.closest('.beat');
    if (beat && !document.documentElement.classList.contains('no-gl')) {   // scrolled on to another stage: the panel goes with its stage
      watch = new MutationObserver(() => { if (!beat.classList.contains('is-on')) close(false); });
      watch.observe(beat, { attributes: true, attributeFilter: ['class'] });
    }
  }

  for (const btn of document.querySelectorAll('.open')) btn.addEventListener('click', () => open(btn));
  for (const x of document.querySelectorAll('.sheet__close')) x.addEventListener('click', () => close(true));
  scrim.addEventListener('click', () => close(true));
  addEventListener('keydown', e => { if (e.key === 'Escape' && sheet) { e.preventDefault(); close(true); } });

  // the wheel over a panel scrolls the panel, never the story underneath
  for (const el of document.querySelectorAll('.sheet')) el.addEventListener('wheel', e => {
    const box = el.querySelector('.sheet__in'), max = box.scrollHeight - box.clientHeight;
    if (max <= 1 || (e.deltaY < 0 && box.scrollTop <= 0) || (e.deltaY > 0 && box.scrollTop >= max - 1)) e.preventDefault();
  }, { passive: false });
})();
