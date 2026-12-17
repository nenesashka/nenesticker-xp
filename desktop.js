import {t, languageEvent} from './i18n.js?v=xp-ops-1';

const desktop = document.querySelector('.desktop');
const editor = document.getElementById('editor');
const titlebar = document.getElementById('editor-titlebar');
const title = document.getElementById('title');
const task = document.getElementById('editor-task');
const shortcut = document.querySelector('.editor-shortcut');
const menuEditor = document.getElementById('menu-editor');
const wallpaper = document.getElementById('wallpaper-toggle');
const maximize = document.getElementById('maximize');
const menu = document.getElementById('desktop-menu');
const start = document.getElementById('start-button');
const clock = document.getElementById('clock');
const dialogs = Array.from(document.querySelectorAll('dialog'));
const isDesktop = window.matchMedia('(min-width: 820px)');
let x = 0;
let y = 0;

function showEditor(focus = true) {
  editor.hidden = false;
  task.hidden = false;
  shortcut.hidden = true;
  menuEditor.hidden = true;
  task.setAttribute('aria-pressed', 'true');
  if (focus) {
    title.focus({preventScroll:true});
  }
}

function hideEditor(close = false) {
  editor.hidden = true;
  task.hidden = close;
  shortcut.hidden = !close;
  menuEditor.hidden = !close;
  task.setAttribute('aria-pressed', 'false');
  if (close) {
    setMaximized(false);
    placeEditor(0, 0);
    (isDesktop.matches ? shortcut : start).focus();
  } else {
    task.focus();
  }
}

function placeEditor(left, top) {
  x = left;
  y = top;
  editor.style.setProperty('--window-x', x + 'px');
  editor.style.setProperty('--window-y', y + 'px');
}

function setMaximized(active) {
  document.body.classList.toggle('editor-maximized', active);
  maximize.setAttribute('aria-pressed', String(active));
  const label = t(active ? 'Обычный размер' : 'Развернуть');
  maximize.setAttribute('aria-label', label);
  maximize.title = label;
}

function toggleSize() {
  setMaximized(!document.body.classList.contains('editor-maximized'));
}

function showMenu(open) {
  menu.hidden = !open;
  start.setAttribute('aria-expanded', String(open));
  if (open) visibleMenuButtons()[0]?.focus();
}

function visibleMenuButtons() {
  return Array.from(menu.querySelectorAll('button')).filter(button => button.getClientRects().length);
}

wallpaper.addEventListener('click', () => {
  const hidden = document.body.classList.toggle('wallpaper-hidden');
  wallpaper.setAttribute('aria-checked', String(!hidden));
});

document.querySelectorAll('[data-desktop-action]').forEach(button => {
  button.addEventListener('click', () => {
    showMenu(false);
    const action = button.dataset.desktopAction;
    if (action === 'editor') showEditor();
    else document.getElementById(action).showModal();
  });
});

start.addEventListener('click', () => showMenu(menu.hidden));
document.addEventListener('pointerdown', event => {
  if (!menu.hidden && !menu.contains(event.target) && !start.contains(event.target)) showMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !menu.hidden) {
    showMenu(false);
    start.focus();
  }
});
menu.addEventListener('keydown', event => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  const buttons = visibleMenuButtons();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const index = buttons.indexOf(document.activeElement);
  buttons[(index + buttons.length + step) % buttons.length].focus();
});
for (const dialog of dialogs) {
  dialog.addEventListener('close', () => {
    if (document.activeElement === document.body) start.focus();
  });
}

document.getElementById('gallery').addEventListener('click', event => {
  if (!event.target.closest('button')) return;
  document.getElementById('examples').close();
  showEditor();
});

task.addEventListener('click', () => showEditor());
document.getElementById('minimize').addEventListener('click', () => hideEditor());
document.getElementById('close-editor').addEventListener('click', () => hideEditor(true));
maximize.addEventListener('click', toggleSize);
titlebar.addEventListener('dblclick', event => {
  if (isDesktop.matches && !event.target.closest('button')) toggleSize();
});

titlebar.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !isDesktop.matches || event.target.closest('button')
      || document.body.classList.contains('editor-maximized')) return;
  const originX = event.clientX - x;
  const originY = event.clientY - y;
  const rect = editor.getBoundingClientRect();
  const baseLeft = rect.left - x;
  const baseTop = rect.top - y;
  document.body.classList.add('is-grabbing');
  const startX = x;
  const startY = y;
  titlebar.setPointerCapture(event.pointerId);

  function move(drag) {
    const nextX = Math.max(12 - baseLeft, Math.min(window.innerWidth - rect.width - 8 - baseLeft, drag.clientX - originX));
    const nextY = Math.max(-baseTop, Math.min(desktop.clientHeight - rect.height - baseTop, drag.clientY - originY));
    placeEditor(nextX, nextY);
  }
  titlebar.addEventListener('pointermove', move);
  titlebar.addEventListener('lostpointercapture', () => {
    titlebar.removeEventListener('pointermove', move);
    document.body.classList.remove('is-grabbing');
    if (Math.hypot(x-startX,y-startY)>3) document.dispatchEvent(new CustomEvent('nakleyka-sound',{detail:'drop'}));
  }, {once:true});
});

window.addEventListener('resize', () => placeEditor(0, 0));

let timeFormat, dateFormat;
function localizeDesktop() {
  const locale = document.documentElement.lang === 'en' ? 'en-GB' : document.documentElement.lang;
  timeFormat = new Intl.DateTimeFormat(locale, {hour:'2-digit', minute:'2-digit'});
  dateFormat = new Intl.DateTimeFormat(locale, {dateStyle:'full'});
  setMaximized(document.body.classList.contains('editor-maximized'));
  refreshClock();
}
function refreshClock() {
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = timeFormat.format(now);
  clock.title = dateFormat.format(now);
}
localizeDesktop();
document.addEventListener(languageEvent, localizeDesktop);
setInterval(refreshClock, 1000);
