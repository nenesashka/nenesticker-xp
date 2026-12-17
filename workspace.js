import {t, setLanguage, languageEvent} from './i18n.js?v=xp-ops-1';

const el = id => document.getElementById(id);
const editor = document.querySelector('.editor');
const controls = el('controls');
const content = controls.querySelector('.control-content');

function showWorkspace(name) {
  editor.dataset.workspace = name;
  for (const view of ['canvas','settings']) {
    el('workspace-' + view).setAttribute('aria-pressed',String(name === view));
  }
  fitControls();
}

el('workspace-canvas').addEventListener('click',() => showWorkspace('canvas'));
el('workspace-settings').addEventListener('click',() => showWorkspace('settings'));
el('show-canvas').addEventListener('click',() => showWorkspace('canvas'));

let pending;
function fitControls() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    if (!controls.clientHeight) return;
    content.style.removeProperty('--control-zoom');
    if (matchMedia('(max-width:740px)').matches) return;
    const style = getComputedStyle(controls);
    const space = controls.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (content.scrollHeight > space && space > 0) {
      content.style.setProperty('--control-zoom',Math.min(1, space / content.scrollHeight).toFixed(3));
    }
  });
}
new ResizeObserver(fitControls).observe(controls);
new MutationObserver(fitControls).observe(content,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open']});

window.addEventListener('resize', fitControls);

const format = el('format');
const formatButton = el('format-button');
const formatMenu = el('format-menu');
const formatOptions = Array.from(formatMenu.querySelectorAll('button'));
function showFormats(open, focus = false) {
  formatMenu.hidden = !open;
  formatButton.setAttribute('aria-expanded',String(open));
  if (open && focus) formatOptions.find(item => item.dataset.format === format.value)?.focus();
}
function syncFormats() {
  formatButton.textContent = format.value;
  formatButton.setAttribute('aria-label',t('Формат файла') + ': ' + format.value);
  for (const item of formatOptions) item.setAttribute('aria-checked',String(item.dataset.format === format.value));
}
format.addEventListener('change',syncFormats);
formatButton.addEventListener('click',event => showFormats(formatMenu.hidden, event.detail===0));
formatButton.addEventListener('keydown',event => {
  if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
  event.preventDefault();
  showFormats(true,true);
});
formatMenu.addEventListener('keydown',event => {
  if (event.key === 'Escape') {
    showFormats(false);
    formatButton.focus();
  } else if (['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault();
    const current=formatOptions.indexOf(document.activeElement);
    const step=event.key==='ArrowDown' ? 1 : -1;
    const next=current<0 ? (step>0 ? 0 : formatOptions.length-1)
      : (current+step+formatOptions.length)%formatOptions.length;
    formatOptions[next]?.focus();
  }
});
document.addEventListener('pointerdown',event => {
  if (!formatMenu.hidden && !event.target.closest('.format-frame')) showFormats(false);
});
formatMenu.addEventListener('focusout',event => {
  // Safari can blur a focused button to nowhere before delivering a tap's click.
  if (event.relatedTarget && !event.relatedTarget.closest('.format-frame')) showFormats(false);
});
for (const item of formatOptions) {
  item.addEventListener('click',() => {
    format.value = item.dataset.format;
    format.dispatchEvent(new Event('change',{bubbles:true}));
    showFormats(false);
    formatButton.focus();
  });
}

const colorDialog = el('color-dialog');
const colorHex = el('color-hex');
const sliders = ['color-hue','color-sat','color-light'].map(el);
let activeColor;

function applyHex(hex) {
  const values = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16) / 255);
  const [r,g,b] = values;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const delta = max - min;
  const light = (max + min) / 2;
  const sat = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
  let hue = 0;
  if (delta && max === r) hue = (g-b)/delta;
  else if (delta && max === g) hue = (b-r)/delta + 2;
  else if (delta) hue = (r-g)/delta + 4;
  sliders[0].value = Math.round((hue * 60 + 360) % 360) % 360;
  sliders[1].value = Math.round(sat * 100);
  sliders[2].value = Math.round(light * 100);
  el('color-preview').style.background = hex;
}

function updateColor() {
  const [h,s,l] = sliders.map(slider => Number(slider.value));
  const saturation = s / 100;
  const light = l / 100;
  const intensity = saturation * Math.min(light,1-light);
  const channels = [0,8,4].map(shift => {
    const k=(shift + h/30)%12;
    const c=light-intensity*Math.max(-1,Math.min(k-3,9-k,1));
    return Math.round(c*255).toString(16).padStart(2,'0');
  });
  colorHex.value = '#' + channels.join('');
  el('color-preview').style.background = colorHex.value;
  colorHex.removeAttribute('aria-invalid');
}

for (const slider of sliders) slider.addEventListener('input',updateColor);
colorHex.addEventListener('input',() => {
  const valid = /^#[a-f\d]{6}$/i.test(colorHex.value);
  colorHex.setAttribute('aria-invalid',String(!valid));
  if (valid) applyHex(colorHex.value);
});
document.addEventListener('click',event => {
  if (!event.target.matches('.swatches input[type="color"]')) return;
  event.preventDefault();
  activeColor = event.target;
  colorHex.value = activeColor.value;
  colorHex.removeAttribute('aria-invalid');
  applyHex(colorHex.value);
  colorDialog.showModal();
});
el('color-apply').addEventListener('click',() => {
  if (!activeColor || !/^#[a-f\d]{6}$/i.test(colorHex.value)) {
    colorHex.focus();
    return;
  }
  activeColor.value = colorHex.value;
  activeColor.dispatchEvent(new Event('input',{bubbles:true}));
  activeColor.dispatchEvent(new Event('change',{bubbles:true}));
  colorDialog.close();
});

const languageButton = el('language-button');
const languageMenu = el('language-menu');
const languageFlag = languageButton.querySelector('.language-flag');
const languageCode = el('language-code');
const languages = Array.from(languageMenu.querySelectorAll('button'));

function showLanguages(open) {
  languageMenu.hidden = !open;
  languageButton.setAttribute('aria-expanded', String(open));
  if (open) languages.find(option => option.dataset.languageOption === document.documentElement.lang)?.focus();
}
function syncLanguageButton() {
  const language = document.documentElement.lang;
  languageFlag.dataset.flag = language;
  languageCode.textContent = language.toUpperCase();
  for (const option of languages) option.setAttribute('aria-checked', String(option.dataset.languageOption === language));
}
languageButton.addEventListener('click', () => showLanguages(languageMenu.hidden));
languageButton.addEventListener('keydown', event => {
  if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  showLanguages(true);
});
languageMenu.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    showLanguages(false);
    languageButton.focus();
  } else if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
    event.preventDefault();
    const current = languages.indexOf(document.activeElement);
    const step = event.key === 'ArrowUp' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? languages.length - 1
      : (current + step + languages.length) % languages.length;
    languages[next]?.focus();
  }
});
document.addEventListener('pointerdown', event => {
  if (!languageMenu.hidden && !event.target.closest('.language-frame')) showLanguages(false);
});
document.addEventListener('focusin', event => {
  if (!languageMenu.hidden && !event.target.closest('.language-frame')) showLanguages(false);
});
for (const option of languages) {
  option.addEventListener('click', () => {
    setLanguage(option.dataset.languageOption);
    showLanguages(false);
    languageButton.focus();
  });
}

const about = el('about');
const portrait = el('portrait-loop');
const video = el('profile-video');
const pixels = el('profile-pixels');
const context = pixels.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const portraitFrames = new Image();
const motionPatch = new Image();
// The transition repair overlays only the affected hair and collar pixels.
const motionRanges = [[4, 86, 0], [166, 224, 83]];
const motionCols = 12;
let useMotionPatch = false;
const frameCount = 230, framesPerRow = 16, frameMs = 1000 / 24;
let sheetState = 'loading';
let fallbackFailed = false;
const portraitWait = el('xp-wait-portrait');
let paused = reduced.matches;
let frameRequest = null;
let frameIndex = -1;
let elapsed = 0;
let epoch = null;
const poster = new Image();
poster.addEventListener('load', () => {
  if (frameIndex < 0 && sheetState !== 'ready') {
    context.drawImage(poster, 0, 0, pixels.width, pixels.height);
  }
});
poster.src = './assets/profile-frame.jpg?v=continuous';

function paintPortrait(index) {
  if (index === frameIndex) return;
  const w = pixels.width, h = pixels.height;
  context.drawImage(portraitFrames, (index % framesPerRow) * w,
    Math.floor(index / framesPerRow) * h, w, h, 0, 0, w, h);
  if (!motionRanges.some(([first,last]) => frameIndex >= first && frameIndex <= last)) {
    useMotionPatch = motionPatch.complete && motionPatch.naturalWidth === w * motionCols;
  }
  if (useMotionPatch) {
    const range = motionRanges.find(([first,last]) => index >= first && index <= last);
    if (range) {
      const n = index - range[0] + range[2];
      context.drawImage(motionPatch, (n % motionCols) * w, Math.floor(n / motionCols) * h,
        w, h, 0, 0, w, h);
    }
  }
  frameIndex = index;
}

function drawFallbackFrame() {
  if (video.readyState >= 2 && !video.paused) {
    const scale = Math.max(pixels.width / video.videoWidth, pixels.height / video.videoHeight);
    const w = video.videoWidth * scale, h = video.videoHeight * scale;
    context.drawImage(video, (pixels.width-w)/2, (pixels.height-h)*.4, w, h);
  }
}

function portraitIsPlaying() {
  return about.open && !paused && !document.hidden;
}

function drawPortrait(now) {
  frameRequest = null;
  if (!portraitIsPlaying()) return;
  if (sheetState === 'ready') {
    epoch ??= now;
    paintPortrait(Math.floor((elapsed + now - epoch) / frameMs) % frameCount);
  } else if (sheetState === 'fallback') drawFallbackFrame();
  frameRequest = requestAnimationFrame(drawPortrait);
}

function updatePortraitLabel() {
  portrait.setAttribute('aria-label', t(portraitIsPlaying() ? 'Приостановить видео' : 'Воспроизвести видео'));
}

function syncPortraitPlayback() {
  portraitWait.hidden = !about.open || paused || !(sheetState === 'loading' ||
    (sheetState === 'fallback' && video.readyState < 2 && !fallbackFailed));
  if (portraitIsPlaying() && sheetState !== 'loading') {
    if (sheetState === 'fallback' && video.paused) {
      video.play().catch(() => { paused = true; syncPortraitPlayback(); });
    }
    if (frameRequest === null) frameRequest = requestAnimationFrame(drawPortrait);
  } else {
    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    frameRequest = null;
    if (epoch !== null) {
      // Hold the exact phase while hidden or manually paused.
      elapsed = (elapsed + performance.now() - epoch) % (frameCount * frameMs);
      epoch = null;
    }
    if (!video.paused) video.pause();
  }
  updatePortraitLabel();
}

portraitFrames.addEventListener('load', () => {
  sheetState = 'ready';
  paintPortrait(0);
  syncPortraitPlayback();
});
portraitFrames.addEventListener('error', () => {
  sheetState = 'fallback';
  syncPortraitPlayback();
});
video.addEventListener('loadeddata', syncPortraitPlayback);
video.addEventListener('error', () => { fallbackFailed = true; syncPortraitPlayback(); });
portraitFrames.src = './assets/profile-loop-frames.webp';
motionPatch.src = './assets/profile-motion-fix.webp';
portrait.addEventListener('click', () => {
  paused = !paused;
  syncPortraitPlayback();
});
new MutationObserver(() => {
  if (!about.open) paused = reduced.matches;
  syncPortraitPlayback();
}).observe(about, {attributes:true, attributeFilter:['open']});
document.addEventListener('visibilitychange', syncPortraitPlayback);
reduced.addEventListener('change', () => {
  paused = reduced.matches;
  syncPortraitPlayback();
});
document.addEventListener(languageEvent, () => {
  syncLanguageButton();
  syncFormats();
  updatePortraitLabel();
  fitControls();
});
syncLanguageButton();
syncFormats();
updatePortraitLabel();
