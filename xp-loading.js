import {t, languageEvent} from './i18n.js?v=xp-ops-1';

const pane = document.getElementById('xp-wait');
const label = document.getElementById('xp-wait-message');
const startup = Symbol('startup');
const tasks = new Map([[startup, 'Загрузка…']]);

function refresh() {
  const phase = Array.from(tasks.values()).at(-1);
  if (!phase) {
    pane.hidden = true;
    return;
  }
  if (label.textContent !== t(phase)) label.textContent = t(phase);
  pane.hidden = false;
}

export function beginXpTask(message) {
  const token = Symbol();
  tasks.set(token, message);
  refresh();
  return {
    label(next) {
      if (!tasks.has(token)) return;
      tasks.set(token, next);
      refresh();
    },
    end() {
      if (tasks.delete(token)) refresh();
    }
  };
}

export function finishStartup() {
  tasks.delete(startup);
  refresh();
}

document.addEventListener(languageEvent, refresh);
refresh();
