const screen = document.getElementById('screen-toggle');
const echo = document.querySelector('.cursor-echo');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let enabled = true;
let pending = 0;
let expire = 0;
let previous = null;
let point;

try { enabled = localStorage.getItem('nenesticker-screen') !== 'off'; } catch {}

function updateEffects() {
  document.body.classList.toggle('retro-disabled', !enabled);
  screen.setAttribute('aria-checked', String(enabled));
}

updateEffects();
screen.addEventListener('click', () => {
  enabled = !enabled;
  updateEffects();
  try { localStorage.setItem('nenesticker-screen', enabled ? 'on' : 'off'); } catch {}
});

window.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || event.buttons || !enabled || motion.matches
      || event.target.closest('#manual-preview, #mask-preview, input[type="range"]')) {
    echo.classList.remove('visible');
    previous = null;
    return;
  }
  point = {x:event.clientX,y:event.clientY};
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    if (previous && Math.hypot(previous.x-point.x,previous.y-point.y) > 4) {
      const px = Math.floor(previous.x / 5) * 5 - 1;
      const py = Math.floor(previous.y / 5) * 5 - 1;
      echo.style.transform = 'translate(' + px + 'px,' + py + 'px)';
      echo.classList.add('visible');
      clearTimeout(expire);
      expire = setTimeout(() => echo.classList.remove('visible'), 72);
    }
    previous = point;
  });
}, {passive:true});

for (const name of ['pointerdown', 'blur']) {
  window.addEventListener(name, () => {
    previous = null;
    echo.classList.remove('visible');
  }, {passive:true});
}

let touchY;
for (const scrollArea of document.querySelectorAll('.desktop, .desktop-dialog, .desktop-menu')) {
  scrollArea.addEventListener('touchstart', event => { touchY = event.touches[0]?.clientY; }, {passive:true});
  scrollArea.addEventListener('touchmove', event => {
    if (event.touches.length !== 1 || touchY === undefined || !event.cancelable
        || event.target.closest('input[type="range"], #manual-preview, #mask-preview')) return;
    const y = event.touches[0].clientY;
    const delta = y - touchY;
    touchY = y;
    const scrollTarget = event.target.closest('.controls, #examples .dialog-body') ?? scrollArea;
    if ((delta > 0 && scrollTarget.scrollTop <= 0)
        || (delta < 0 && scrollTarget.scrollTop + scrollTarget.clientHeight >= scrollTarget.scrollHeight - 1)) event.preventDefault();
  }, {passive:false});
}
