import {t, languageEvent} from './i18n.js?v=xp-ops-1';

const button = document.getElementById('sound');
const Audio = window.AudioContext ?? window.webkitAudioContext;
const cues = {
  click: [[610, 0, .058, .030], [870, .015, .048, .014]],
  tick: [[760, 0, .032, .013]],
  type: [[425, 0, .023, .009]],
  drop: [[535, 0, .062, .026], [348, .035, .082, .020]],
  error: [[370, 0, .104, .028], [280, .06, .13, .024]],
  window: [[510, 0, .12, .028], [760, .06, .16, .035], [1050, .13, .15, .017]],
  close: [[660, 0, .085, .032], [438, .048, .11, .024]],
  undo: [[760, 0, .065, .030], [510, .04, .078, .025]],
  redo: [[515, 0, .065, .029], [765, .04, .09, .029]],
  ready: [[570, 0, .10, .025], [760, .058, .12, .031], [1015, .12, .17, .023]]
};
let enabled = true;
let context;
let lastSound = -Infinity;
try {
  enabled = localStorage.getItem('nakleyka-interface-sound') !== 'off';
} catch {}

function updateButton() {
  button.setAttribute('aria-pressed',String(enabled));
  button.title = t(enabled ? 'Выключить звуки' : 'Включить звуки');
}

function play(name) {
  if (!Audio || !enabled || performance.now() - lastSound < 50) return;
  if (!context && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  lastSound = performance.now();
  try {
    context ??= new Audio();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const start = context.currentTime;
    for (const [frequency,offset,duration,volume] of cues[name]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const time = start + offset;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, time);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .96, time + duration);
      gain.gain.setValueAtTime(.0001, time);
      gain.gain.exponentialRampToValueAtTime(volume * 4.5, time + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(time);
      oscillator.stop(time + duration);
    }
  } catch {}
}

updateButton();
document.addEventListener(languageEvent, updateButton);
button.addEventListener('click', () => {
  enabled = !enabled;
  updateButton();
  try { localStorage.setItem('nakleyka-interface-sound', enabled ? 'on' : 'off'); } catch {}
  if (enabled) play('click');
});

document.addEventListener('click', event => {
  const control = event.target.closest('button:not(:disabled), summary, select, input:not(:disabled), .contact-link');
  if (!control || !event.isTrusted || control === button) return;
  if (control.matches('#undo, #redo, #download, input[type="range"], input[type="file"]')) return;
  if (control.matches('.frame-close, #minimize')) play('close');
  else if (control.matches('#start-button, #editor-task, [data-desktop-action], #maximize, .gallery button')) play('window');
  else play('click');
});
document.addEventListener('change', event => {
  if (event.isTrusted && event.target.matches('select, input[type="range"], input[type="color"], input[type="file"]')) play('click');
});
document.addEventListener('input', event => {
  if (!event.isTrusted) return;
  if (event.target.matches('input[type="range"]')) play('tick');
  if (event.target.matches('input[type="text"]')) play('type');
});
document.addEventListener('keydown', event => {
  if (event.isTrusted && !event.repeat && event.target.closest('.desktop-menu') && /^Arrow/.test(event.key)) play('tick');
});
document.addEventListener('drop', event => {
  if (event.isTrusted && event.dataTransfer?.files.length) play('drop');
});
document.addEventListener('nakleyka-sound', ({detail}) => { if (cues[detail]) play(detail); });
