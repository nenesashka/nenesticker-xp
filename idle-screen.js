const idleScreen = document.getElementById('idle-screen');
const idleDelay = 10 * 60 * 1000;
let lastActivity = Date.now();
let timer;

function checkIdle() {
  clearTimeout(timer);
  if (document.hidden || idleScreen.open) return;
  const remaining = idleDelay - (Date.now() - lastActivity);
  if (remaining > 0) {
    timer = setTimeout(checkIdle, remaining);
    return;
  }
  const russian = document.documentElement.lang === 'ru';
  const report = {
    message: russian
      ? 'Nenesticker XP приостановил вывод изображения после 10 минут бездействия.'
      : 'Nenesticker XP suspended the display after 10 minutes of inactivity.',
    diagnostics: russian
      ? 'Диагностика дисплея: потеряна синхронизация кадров. Холст, маска и слои коллажа сохранены в памяти этой вкладки.'
      : 'Display diagnostics: frame sync lost. The canvas, mask, and collage layers are still in this tab’s memory.',
    recovery: russian
      ? 'Нажми Enter, чтобы восстановить изображение и продолжить с того же места.'
      : 'Press Enter to restore the display and pick up where you left off.',
    hint: russian
      ? 'Если клавиатуры нет, перезагрузи страницу. Несохранённые правки при этом пропадут.'
      : 'If you don’t have a keyboard, reload the page. Reloading discards unsaved edits.'
  };
  for (const [field, text] of Object.entries(report)) {
    idleScreen.querySelector('[data-idle="'+field+'"]').textContent = text;
  }
  idleScreen.showModal();
}

function activity(event) {
  if (!event.isTrusted) return;
  if (!idleScreen.open) {
    lastActivity = Date.now();
    return;
  }
  if (event.type !== 'keydown' || event.key !== 'Enter'
      || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  event.stopPropagation();
  lastActivity = Date.now();
  idleScreen.close();
}

for (const name of ['pointermove','pointerdown','keydown','wheel']) {
  window.addEventListener(name, activity, {capture:true});
}
idleScreen.addEventListener('cancel', event => event.preventDefault());
idleScreen.addEventListener('close', checkIdle);
document.addEventListener('visibilitychange', checkIdle);
checkIdle();
