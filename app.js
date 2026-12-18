import {t, languageEvent} from './i18n.js?v=xp-ops-1';
import {beginXpTask, finishStartup} from './xp-loading.js?v=1';
import {MASK_SIDE, render} from './render.js?v=animation-2';
import {frameKey, hasAnimation, timeline} from './animation-effects.js?v=2';
import {gifDimensions} from './gif-export-limits.js?v=1';
import {updateAnimationLabels} from './animation-labels.js?v=2';
import {createHistory} from './history.js';
import {createManual} from './manual.js?v=xp-ops-1';
import {starter, examples, presetMask} from './presets.js?v=kitten-2';
import {blendNames, normalBlend} from './blend-modes.js';

const el = id => document.getElementById(id);
const preview = el('preview');
const overlay = el('mask-preview');
const board = el('board');
const tools = document.querySelector('.mask-tools');
const sliderIds = ['density', 'size', 'angle', 'grain', 'rounding', 'overhang', 'brush-size', 'image-share', 'loose-share', 'stencil-share'];
const tabs = Array.from(document.querySelectorAll('.settings-tabs [role=tab]'));
const stickerImages = [];
const maxImages = 8;
const maxColors = 8;
const phrases = ['swag'];
let activePhrase = 0;
const maxPhrases = 8;
const presetMedia = new Map();
let starterPreviewReady = false;

const defaults = { phrase:'swag', density:67, size:50, angle:58, grain:12, rounding:0, overhang:42, ink:'#ff3424', letters:'#fff43a' };
const state = { preset:null, image:null, mask:null, initialMask:null, seed:457, request:0, original:false, loading:false, source:null, edits:{} };
let textBlend=normalBlend;
let imageBlend=normalBlend;
const maskCache = new Map();
const inverseMasks = new WeakMap();
const overlayThreshold = 115;
let photoTask;
let worker;
let animation;
let lastDot;

const effectDefaults={stop:false,fps:6,motion:28,color:false,hue:75,cycles:1,palette:false,stencil:false,targets:[true,true,true]};
const readEffects=()=>({
  stop:el('anim-stop').checked, fps:+el('anim-fps').value, motion:+el('anim-motion').value,
  color:el('anim-color').checked, hue:+el('anim-hue').value, cycles:+el('anim-cycles').value,
  palette:el('anim-palette').checked, stencil:el('anim-stencil').checked,
  targets:['letters','plates','cutouts'].map(id=>el('anim-'+id).checked)
});
function setEffects(e=effectDefaults) {
  for (const key of ['stop','color','palette','stencil']) el('anim-'+key).checked=Boolean(e[key]);
  for (const key of ['fps','motion','hue','cycles']) el('anim-'+key).value=e[key];
  ['letters','plates','cutouts'].forEach((key,i)=>el('anim-'+key).checked=e.targets[i]);
  updateEffectsUI();
}
function updateEffectsUI() {
  const e=readEffects();
  el('anim-stop-controls').hidden=!e.stop;
  el('anim-color-controls').hidden=!e.color;
  el('anim-hue-control').hidden=e.palette;
  el('anim-palette-hint').hidden=!e.palette;
  for (const [id,value] of Object.entries({fps:e.fps,motion:e.motion+'%',hue:e.hue+'°',cycles:e.cycles+'×'})) {
    document.querySelector('output[for="anim-'+id+'"]').value=value;
  }
}
updateAnimationLabels();
updateEffectsUI();

const fieldIds = ['density','size','angle','grain','rounding','overhang','image-share','loose-share','stencil-share'];
const history = createHistory(
  () => ({
    fields:{
      values:fieldIds.map(id => el(id).value),
      phrases:phrases.slice(),
      uniformText:el('uniform-text').checked,
      uniformImages:el('uniform-images').checked,
      blends:[textBlend,imageBlend],
      palettes:['ink','letters'].map(paletteValues),
      effects:readEffects(),
      seed:state.seed
    },
    mask:state.mask, edits:state.edits, images:stickerImages.slice()
  }),
  version => {
    const {fields} = version;
    fieldIds.forEach((id,index) => { el(id).value = fields.values[index]; });
    replacePhrases(fields.phrases, activePhrase);
    el('uniform-text').checked = fields.uniformText;
    el('uniform-images').checked = fields.uniformImages;
    [textBlend,imageBlend] = fields.blends ?? [normalBlend,normalBlend];
    syncBlendButtons();
    ['ink','letters'].forEach((name,index) => {
      const [first, ...more] = fields.palettes[index];
      el(name).value = first;
      el(name).parentElement.querySelectorAll('.swatch-chip').forEach(chip => chip.remove());
      for (const value of more) addColor(name,value,false);
      updatePalette(name);
    });
    setEffects(fields.effects);
    state.seed = fields.seed;
    state.mask = version.mask;
    state.edits = version.edits;
    stickerImages.splice(0,stickerImages.length,...version.images);
    showImages();
    updateLabels();
    status('');
    editPreview();
  },
  (undo,redo) => {
    el('undo').disabled = !undo;
    el('redo').disabled = !redo;
  }
);

function sound(name) {
  document.dispatchEvent(new CustomEvent('nakleyka-sound',{detail:name}));
}

const manual = createManual({
  board, preview,
  getSettings:settings,
  update:(id, patch) => {
    state.edits = {...state.edits,[id]:{...state.edits[id],...patch}};
    history.mark();
    redraw();
  },
  commit:history.commit,
  begin:() => {
    tools.open = false;
    board.classList.remove('editing');
    setOriginal(false);
  },
  sound
});

let statusMessage = '';
function status(message) {
  statusMessage = message;
  el('status').textContent = t(message);
}

let gifBusy=false;
let gifRendering=0;
let gifRevision=0;
let gifWarmTimer;
let gifJob=null;
let gifWarmFailure=-1;
function setExportAvailable(available) {
  el('copy-image').disabled = !available || gifBusy;
  syncGifDownload(available);
}

function setControls(values) {
  const settings = {...defaults, ...values};
  setEffects({...effectDefaults,...settings.effects});
  for (const key of ['density','size','angle','grain','rounding','overhang','ink','letters']) el(key).value = settings[key];
  for (const name of ['ink', 'letters']) {
    el(name).parentElement.querySelectorAll('.swatch-chip').forEach(chip => chip.remove());
    for (const color of settings[name+'More'] ?? []) addColor(name,color,false);
    updatePalette(name);
  }
  replacePhrases(settings.phrases ?? [settings.phrase], settings.activePhrase);
  if (settings.brushSize !== undefined) el('brush-size').value = settings.brushSize;
  if (settings.brushMode) document.querySelector('input[name="brush"][value="'+settings.brushMode+'"]').checked = true;
  el('loose-share').value = settings.looseShare ?? 0;
  el('stencil-share').value = settings.stencilShare ?? 0;
  el('uniform-text').checked = Boolean(settings.uniformText);
  el('uniform-images').checked = Boolean(settings.uniformImages);
  el('image-share').value = settings.imageShare ?? 26;
  textBlend=settings.textBlend ?? normalBlend;
  imageBlend=settings.imageBlend ?? normalBlend;
  syncBlendButtons();
  updateLabels();
}

function updateLabels() {
  for (const id of sliderIds) {
    el(id).closest('label').querySelector('output').value = el(id).value + (id === 'angle' ? '°' : '%');
  }
}

function settings() {
  const texts = phrases.map(phrase => phrase.trim()).filter(Boolean);
  return {
    effects:readEffects(),
    words:texts[0] ?? 'swag',
    texts,
    density: +el('density').value,
    size: +el('size').value,
    angle: +el('angle').value,
    grain: +el('grain').value,
    rounding: +el('rounding').value,
    overhang: +el('overhang').value,
    stencilShare:+el('stencil-share').value,
    looseShare:+el('loose-share').value,
    uniformText:el('uniform-text').checked,
    uniformImages:el('uniform-images').checked,
    textBlend,imageBlend,
    syncPaletteToText:state.preset?.syncPaletteToText,
    inks: paletteValues('ink'),
    letters: paletteValues('letters'),
    images: stickerImages.map(sticker => sticker.bitmap),
    imageShare: +el('image-share').value,
    seed: state.seed,
    edits: state.edits,
    layoutSize: [preview.width,preview.height]
  };
}

function replacePhrases(values, selected = 0) {
  phrases.splice(0,phrases.length,...values);
  activePhrase = Math.min(selected,phrases.length-1);
  showPhrases();
}

function phraseLabel(index) {
  return phrases[index].trim() || t('Надпись') + ' ' + (index + 1);
}

function showPhrases() {
  const box = el('phrase-list');
  box.replaceChildren();
  box.hidden = phrases.length <= 1;
  el('add-phrase').disabled = phrases.length >= maxPhrases;
  el('remove-phrase').hidden = phrases.length <= 1;
  el('phrase').value = phrases[activePhrase];
  phrases.forEach((value,index) => {
    const button=document.createElement('button');
    button.type='button';
    button.className='button';
    button.textContent=phraseLabel(index);
    button.setAttribute('aria-pressed',String(index===activePhrase));
    button.dataset.phrase=String(index);
    button.addEventListener('click',() => {
      activePhrase=index;
      showPhrases();
      el('phrase').focus();
    });
    box.append(button);
  });
}

el('add-phrase').addEventListener('click',() => {
  if (phrases.length >= maxPhrases) return;
  phrases.push('');
  activePhrase=phrases.length-1;
  showPhrases();
  history.commit();
  el('phrase').focus();
});
el('remove-phrase').addEventListener('click',() => {
  if (phrases.length <= 1) return;
  phrases.splice(activePhrase,1);
  activePhrase=Math.min(activePhrase,phrases.length-1);
  showPhrases();
  history.commit();
  editPreview();
  el('phrase').focus();
});

function editPreview() {
  if (state.original) setOriginal(false);
  else redraw();
}

function paletteValues(name) {
  return Array.from(el(name).parentElement.querySelectorAll('input'), input => input.value);
}

function updatePalette(name) {
  const box = el(name).parentElement;
  const label = t(name === 'ink' ? 'Цвет плашки' : 'Цвет букв');
  const remove = t(name === 'ink' ? 'Удалить цвет плашки' : 'Удалить цвет букв');
  box.querySelectorAll('input').forEach((input,index) => input.setAttribute('aria-label', label + ' ' + (index + 1)));
  box.querySelectorAll('.remove-swatch').forEach((button,index) =>
    button.setAttribute('aria-label', remove + ' ' + (index + 2)));
  el('add-' + name).disabled = paletteValues(name).length >= maxColors;
}

function addColor(name, chosenColor = null, interactive = true) {
  const box = el(name).parentElement;
  const suggestions = name === 'ink'
    ? ['#2355d8', '#f1339f', '#353237', '#05a575', '#f69323', '#7035c1', '#fbeb43']
    : ['#ffffff', '#111111', '#a8ff2b', '#00f1ff', '#ff96d2', '#ffd985', '#fa383b'];
  const colors = paletteValues(name);
  if (colors.length >= maxColors) return;
  const chip = document.createElement('span');
  chip.className = 'swatch-chip';
  const input = document.createElement('input');
  input.type = 'color';
  input.value = chosenColor ?? suggestions.find(color => !colors.includes(color)) ?? '#888888';
  const remove = document.createElement('button');
  remove.className = 'remove-swatch';
  remove.type = 'button';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    chip.remove();
    updatePalette(name);
    el('add-' + name).focus();
    history.commit();
    editPreview();
  });
  chip.append(input, remove);
  box.append(chip);
  updatePalette(name);
  if (interactive) {
    input.focus();
    history.commit();
    editPreview();
  }
}

function selectTab(active) {
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    el(tab.getAttribute('aria-controls')).hidden = !selected;
  }
  tools.open = active.id === 'mask-tab';
}

function showImages() {
  const list = el('image-list');
  list.replaceChildren();
  list.hidden = stickerImages.length === 0;
  el('image-share').disabled = stickerImages.length === 0;
  el('uniform-images').disabled = stickerImages.length === 0;
  for (const sticker of stickerImages) {
    const item = document.createElement('div');
    item.className = 'image-chip';
    const name = sticker.builtIn ? t(sticker.name) : sticker.name;
    item.title = name;
    const thumb = document.createElement('canvas');
    thumb.width = thumb.height = 72;
    thumb.setAttribute('aria-hidden', 'true');
    const bitmap = sticker.bitmap;
    const scale = 68 / Math.max(bitmap.width, bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    thumb.getContext('2d').drawImage(bitmap, (72 - width) / 2, (72 - height) / 2, width, height);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', t('Удалить') + ' ' + name);
    remove.addEventListener('click', () => {
      stickerImages.splice(stickerImages.indexOf(sticker), 1);
      showImages();
      setImageStatus(imageHint);
      el('add-images').focus();
      history.commit();
      editPreview();
    });
    item.append(thumb, remove);
    list.append(item);
  }
}

const imageHint = 'До 8 картинок. PNG сохраняет прозрачность.';
let imageMessage = imageHint;
function setImageStatus(message) {
  imageMessage = message;
  el('image-status').textContent = t(message);
}

async function addImages(files) {
  const button = el('add-images');
  if (button.disabled) return;
  button.disabled = el('paste-media').disabled = true;
  const task = beginXpTask('Добавляем картинки…');
  try {
    const available = maxImages - stickerImages.length;
    let rejected = 0;
    for (const file of files.slice(0, available)) {
      if (file.size > 15 * 1024 * 1024) {
        rejected++;
        continue;
      }
      const url = URL.createObjectURL(file);
      try {
        const bitmap = await stickerBitmap(url);
        stickerImages.push({bitmap, name:file.name});
      } catch {
        rejected++;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    showImages();
    setImageStatus(rejected ? 'Часть файлов не открылась. Размер файла до 15 МБ.'
      : files.length > available ? 'Можно добавить до 8 картинок.' : imageHint);
    history.commit();
    editPreview();
  } finally {
    button.disabled = el('paste-media').disabled = false;
    task.end();
  }
}

async function stickerBitmap(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight));
  const bitmap = document.createElement('canvas');
  bitmap.width=Math.max(1,Math.round(image.naturalWidth*scale));
  bitmap.height=Math.max(1,Math.round(image.naturalHeight*scale));
  bitmap.getContext('2d').drawImage(image,0,0,bitmap.width,bitmap.height);
  return bitmap;
}

function presetStickerAssets(preset) {
  return preset?.stickers ?? (preset?.sticker ? [preset.sticker] : []);
}

async function builtInStickers(preset) {
  return Promise.all(presetStickerAssets(preset).map(async url => {
    let sticker = presetMedia.get(url);
    if (!sticker) {
      sticker = {bitmap:await stickerBitmap(url),builtIn:true,name:'Фото из стартового пресета'};
      presetMedia.set(url,sticker);
    }
    return sticker;
  }));
}

async function readPresetMask(url) {
  if (!url) return null;
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MASK_SIDE;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0,MASK_SIDE,MASK_SIDE);
  const {data} = ctx.getImageData(0,0,MASK_SIDE,MASK_SIDE);
  return Uint8ClampedArray.from({length:MASK_SIDE*MASK_SIDE},(_,i) => data[i*4]);
}

function dimensionsFor(maximum) {
  const {naturalWidth:w, naturalHeight:h} = state.image;
  const scale = Math.min(1, maximum / Math.max(w,h));
  return [Math.max(1,Math.round(w*scale)), Math.max(1,Math.round(h*scale))];
}

function drawOverlay() {
  overlay.width = overlay.height = MASK_SIDE;
  if (!state.mask || !tools.open || state.original) return;
  const context = overlay.getContext('2d');
  const pixels = context.createImageData(MASK_SIDE,MASK_SIDE);
  for (let i = 0; i < state.mask.length; i++) {
    if (state.mask[i] < overlayThreshold) continue;
    pixels.data.set([40, 246, 192, 105],i*4);
  }
  context.putImageData(pixels,0,0);
}

function redraw() {
  gifRevision++;
  queueGifPreparation();
  cancelAnimationFrame(animation);
  animation = requestAnimationFrame(start => {
    if (!state.image) return;
    const cfg=settings();
    const editor=el('editor');
    const plays=!state.original && !state.loading && !editor.hidden && !tools.open
      && !board.classList.contains('manual-mode') && hasAnimation(cfg.effects);
    const paint = ms=>manual.display(render(preview,state.image,state.mask,cfg,state.original,ms));
    paint(0);
    drawOverlay();
    if (!state.loading) { photoTask?.end(); photoTask = null; }
    if (!plays) return;
    let last='0,0';
    function next(now) {
      if (editor.hidden || tools.open || board.classList.contains('manual-mode')) return;
      const ms=now-start, key=frameKey(cfg.effects,ms).join(',');
      if (!gifRendering && key!==last) { paint(ms); last=key; }
      animation=requestAnimationFrame(next);
    }
    animation=requestAnimationFrame(next);
  });
}

new MutationObserver(redraw).observe(el('editor'),{attributes:true,attributeFilter:['hidden']});
el('manual-toggle').addEventListener('click',redraw);
tools.addEventListener('toggle',redraw);

function setOriginal(active) {
  if (active) { manual.stop(); hideBrushRing(); }
  state.original = active;
  el('original').checked = active;
  board.classList.toggle('editing',tools.open && !active && !state.loading);
  redraw();
}

function updateSourceButtons() {
  document.querySelectorAll('.gallery button').forEach(button =>
    button.setAttribute('aria-pressed',String(button.dataset.example === state.source)));
}

function useMask(mask) {
  state.loading = false;
  el('invert-mask').disabled = false;
  state.initialMask = mask;
  state.mask = mask.slice();
  board.classList.toggle('editing',tools.open && !state.original);
  setExportAvailable(true);
  const count = mask.reduce((total,value) => total + (value > 132 ? 1 : 0),0);
  status(count > 100 ? '' : 'Уточните силуэт кистью.');
  el('manual-toggle').disabled = false;
  history.reset();
  redraw();
  if (state.preset === starter && !starterPreviewReady) {
    const thumbnail=el('gallery').querySelector('[data-example="swag"] img');
    if (thumbnail) {
      const canvas=document.createElement('canvas');
      [canvas.width,canvas.height]=dimensionsFor(420);
      // A fixed frame from the same editable preset, not a flattened source photo.
      render(canvas,state.image,mask,settings(),false,0);
      thumbnail.src=canvas.toDataURL('image/jpeg',.9);
      starterPreviewReady=true;
    }
  }
}

function segmentationFailed() {
  useMask(new Uint8ClampedArray(MASK_SIDE * MASK_SIDE));
  selectTab(el('mask-tab'));
  status('Автовыделение недоступно. Выберите область кистью.');
  sound('error');
}

function detect(image, request) {
  const savedMask = presetMask(state.preset,MASK_SIDE);
  if (savedMask) { useMask(savedMask); return; }
  const cached = maskCache.get(state.source);
  if (cached) {
    useMask(cached);
    return;
  }
  try {
    worker ??= new Worker(new URL('./segment.js', import.meta.url),{type:'module'});
    worker.onmessage = ({data}) => {
      if (data.request !== state.request) return;
      if (!data.mask) {
        segmentationFailed();
        return;
      }
      if (state.source) maskCache.set(state.source,data.mask);
      useMask(data.mask);
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      if (state.loading && state.image === image) segmentationFailed();
    };
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = MASK_SIDE;
    const context = canvas.getContext('2d',{willReadFrequently:true});
    context.fillStyle = '#fff';
    context.fillRect(0,0,MASK_SIDE,MASK_SIDE);
    context.drawImage(image,0,0,MASK_SIDE,MASK_SIDE);
    const {data:pixels} = context.getImageData(0,0,MASK_SIDE,MASK_SIDE);
    worker.postMessage({pixels, request},[pixels.buffer]);
  } catch {
    segmentationFailed();
  }
}

async function loadImage(url, source = null, preset = null) {
  const request = ++state.request;
  photoTask?.end();
  photoTask = beginXpTask('Открываем фото…');
  state.loading = true;
  el('invert-mask').disabled = true;
  setOriginal(false);
  setExportAvailable(false);
  el('original').disabled = true;
  el('manual-toggle').disabled = true;
  manual.stop();
  status('');
  const image = new Image();
  image.src = url;
  let imported, savedMask;
  try {
    [ , imported, savedMask] = await Promise.all([image.decode(),builtInStickers(preset),readPresetMask(preset?.maskAsset)]);
  } catch {
    if (request !== state.request) return;
    state.loading = false;
    if (state.image && !state.mask) {
      state.loading = true;
      photoTask?.label('Ищем главный объект…');
      detect(state.image, request);
    } else {
      photoTask?.end();
      photoTask = null;
      el('invert-mask').disabled = !state.mask;
      setExportAvailable(Boolean(state.image));
    }
    el('original').disabled = !state.image;
    el('manual-toggle').disabled = !state.image;
    board.classList.toggle('editing', Boolean(state.mask) && tools.open);
    status('Не удалось открыть файл. Попробуйте JPG, PNG или WebP.');
    sound('error');
    return;
  }
  if (request !== state.request) return;
  state.image = image;
  state.source = source;
  state.preset = preset;
  if (preset) {
    setControls(preset);
    state.seed = preset.seed ?? 457;
    stickerImages.splice(0,stickerImages.length,...imported);
    showImages();
  }
  state.edits = {};
  state.mask = state.initialMask = null;
  updateSourceButtons();
  [preview.width,preview.height] = dimensionsFor(980);
  el('art').style.setProperty('--art-ratio',preview.width / preview.height);
  preview.hidden = false;
  el('original').disabled = false;
  syncExportDimensions();
  photoTask?.label('Ищем главный объект…');
  redraw();
  if (savedMask) useMask(savedMask);
  else detect(image, request);
}

function chooseExample(example) {
  tools.open = false;
  loadImage(example.asset ?? './assets/' + example.id + '.jpg',example.id,example);
  if (example.exportFormat) {
    el('format').value=example.exportFormat;
    el('format').dispatchEvent(new Event('change',{bubbles:true}));
  }
}

async function chooseFile(file) {
  if (!file) return;
  if (file.size > 30 * 1024 * 1024) {
    status('Выберите фото до 30 МБ.');
    sound('error');
    return;
  }
  const url = URL.createObjectURL(file);
  try {
    await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

for (const example of examples) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.example = example.id;
  button.setAttribute('aria-pressed','false');
  const image = document.createElement('img');
  image.src = './assets/' + example.id + '-preview.jpg' + (example.id === 'kitten' ? '?v=2' : '');
  image.alt = '';
  image.width = image.height = 623;
  image.loading = 'lazy';
  image.draggable = false;
  const caption = document.createElement('span');
  caption.textContent = t(example.name);
  button.append(image,caption);
  button.addEventListener('click',() => chooseExample(example));
  el('gallery').append(button);
}

const blendDialog = el('blend-dialog');
let editingBlend = 'text';
const blendChoices = [];

function syncBlendButtons() {
  for (const [type,value] of [['text',textBlend],['image',imageBlend]]) {
    const button=el(type+'-blend');
    const title=t(type==='text'?'Наложение текста':'Наложение картинок');
    button.textContent=t(blendNames[value]);
    button.setAttribute('aria-label',title+': '+t(blendNames[value]));
  }
}

for (const [mode,name] of Object.entries(blendNames)) {
  const button=document.createElement('button');
  button.type='button';
  button.className='button';
  button.textContent=t(name);
  button.dataset.mode=mode;
  button.addEventListener('click',() => {
    if (editingBlend==='text') textBlend=mode;
    else imageBlend=mode;
    syncBlendButtons();
    history.commit();
    editPreview();
    blendDialog.close();
  });
  el('blend-choices').append(button);
  blendChoices.push(button);
}
for (const type of ['text','image']) {
  el(type+'-blend').addEventListener('click',() => {
    editingBlend=type;
    el('blend-title').textContent=t(type==='text'?'Наложение текста':'Наложение картинок');
    const current=type==='text'?textBlend:imageBlend;
    for (const button of blendChoices) button.setAttribute('aria-pressed',String(button.dataset.mode===current));
    blendDialog.showModal();
    blendChoices.find(button=>button.dataset.mode===current)?.focus();
  });
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    let target = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    if (event.key === 'Home') target = tabs[0];
    if (event.key === 'End') target = tabs.at(-1);
    selectTab(target);
    target.focus();
  });
}
for (const name of ['ink', 'letters']) el('add-' + name).addEventListener('click', () => addColor(name));
el('add-images').addEventListener('click', () => el('image-files').click());
el('image-files').addEventListener('change', event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  if (files.length && !el('add-images').disabled) addImages(files);
});
document.querySelector('.controls').addEventListener('input', event => {
  if (sliderIds.includes(event.target.id)) updateLabels();
  if (event.target.id.startsWith('anim-')) updateEffectsUI();
  if (event.target.id==='phrase') {
    phrases[activePhrase]=event.target.value;
    const chip=el('phrase-list').querySelector('[data-phrase="'+activePhrase+'"]');
    if (chip) chip.textContent=phraseLabel(activePhrase);
  }
  if (event.target.id==='brush-size' || event.target.name==='brush') refreshBrushRing();
  if (event.target.name !== 'brush' && !['brush-size', 'image-files'].includes(event.target.id)) {
    history.mark();
    editPreview();
  }
});
document.querySelector('.controls').addEventListener('change', event => {
  if (event.target.name !== 'brush' && !['brush-size','image-files'].includes(event.target.id)) history.commit();
});
function moveHistory(undo) {
  if (state.loading) return;
  const button = el(undo ? 'undo' : 'redo');
  history.commit();
  if (button.disabled) return;
  if (undo) history.undo();
  else history.redo();
  sound(undo ? 'undo' : 'redo');
}
el('undo').addEventListener('click',() => moveHistory(true));
el('redo').addEventListener('click',() => moveHistory(false));
document.addEventListener('keydown', event => {
  if ((!event.metaKey && !event.ctrlKey) || event.altKey || el('editor').hidden || document.querySelector('dialog[open]')) return;
  const key = event.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  event.preventDefault();
  moveHistory(key === 'z' && !event.shiftKey);
});
function pasteStatus(message) {
  el('workspace-canvas').click();
  status(message);
  sound('error');
}

function openPastedImage(file) {
  el('workspace-canvas').click();
  chooseFile(file);
}

document.addEventListener('paste',event => {
  if (el('editor').hidden || document.querySelector('dialog[open]')) return;
  const item=Array.from(event.clipboardData?.items ?? []).find(item => item.kind==='file' && item.type.startsWith('image/'));
  const image=item?.getAsFile();
  if (!image) return;
  event.preventDefault();
  if (!el('images-panel').hidden && el('images-panel').getClientRects().length) addImages([image]);
  else openPastedImage(image);
});

function pasteFromClipboard(onImage, report) {
  return async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find(type => ['image/gif','web image/gif'].includes(type))
          ?? item.types.find(type => type.startsWith('image/'));
        if (!type) continue;
        const blob = await item.getType(type);
        const mime = type.replace(/^web /,'');
        onImage(new File([blob], 'clipboard.' + mime.split('/')[1], {type:mime}));
        return;
      }
      report('В буфере обмена нет изображения.');
    } catch {
      report('Нажмите Ctrl или ⌘ + V, чтобы вставить фото.');
    }
  };
}

el('paste-photo').addEventListener('click', pasteFromClipboard(openPastedImage, pasteStatus));
el('paste-media').addEventListener('click', pasteFromClipboard(file => addImages([file]), setImageStatus));

el('open-photo').addEventListener('click',() => el('upload').click());
el('upload').addEventListener('change',event => {
  chooseFile(event.target.files[0]);
  event.target.value = '';
});
el('original').addEventListener('change',event => setOriginal(event.target.checked));
el('shuffle').addEventListener('click',() => {
  state.seed = (state.seed + 174367) >>> 0;
  state.edits = Object.fromEntries(Object.entries(state.edits).filter(([,patch]) => patch.pinned && !patch.removed));
  history.commit();
  setOriginal(false);
});
el('reset').addEventListener('click',() => {
  const preset=state.preset;
  setControls(preset ?? {});
  state.seed = preset?.seed ?? 457;
  if (preset) {
    stickerImages.splice(0,stickerImages.length,...presetStickerAssets(preset).map(url => presetMedia.get(url)));
    showImages();
  }
  state.edits = {};
  history.commit();
  setOriginal(false);
});
tools.addEventListener('toggle',() => {
  if (tools.open) {
    manual.stop();
    if (state.original) setOriginal(false);
  }
  board.classList.toggle('editing', tools.open && !state.loading);
  if (!tools.open) hideBrushRing();
  drawOverlay();
});
el('invert-mask').addEventListener('click', () => {
  if (state.loading || !state.mask) return;
  const previous = state.mask;
  let inverse = inverseMasks.get(previous);
  if (!inverse) {
    // Match the exact region seen in the brush overlay; retain the original mask for a second inversion.
    inverse = previous.map(value => value >= overlayThreshold ? 0 : 255);
    inverseMasks.set(previous, inverse);
    inverseMasks.set(inverse, previous);
  }
  state.mask = inverse;
  history.commit();
  status('');
  editPreview();
});
el('auto-mask').addEventListener('click',() => {
  if (state.initialMask) {
    state.mask = state.initialMask;
    history.commit();
    redraw();
    status('');
  }
});

const brushRing=el('brush-ring');
let brushPoint;
function brushRadius(bounds) {
  return Math.min(bounds.width,bounds.height) * (+el('brush-size').value / 200);
}
function refreshBrushRing() {
  if (!brushPoint || !state.mask || !tools.open || state.original) return;
  const bounds=overlay.getBoundingClientRect();
  const x=brushPoint.x-bounds.left,y=brushPoint.y-bounds.top;
  if (x<0 || y<0 || x>bounds.width || y>bounds.height) {
    hideBrushRing();
    return;
  }
  const diameter=2*brushRadius(bounds);
  brushRing.style.width=brushRing.style.height=diameter+'px';
  brushRing.style.left=x+'px';
  brushRing.style.top=y+'px';
  brushRing.classList.toggle('erase',document.querySelector('[name="brush"]:checked').value==='erase');
  brushRing.hidden=false;
}
function showBrushRing(event) {
  brushPoint={x:event.clientX,y:event.clientY};
  refreshBrushRing();
}
function hideBrushRing() {
  brushRing.hidden=true;
  brushPoint=null;
}

function brush(event) {
  if (!state.mask || !tools.open) return;
  const bounds = overlay.getBoundingClientRect();
  const x = (event.clientX-bounds.left)/bounds.width * MASK_SIDE;
  const y = (event.clientY-bounds.top)/bounds.height * MASK_SIDE;
  const radius = brushRadius(bounds);
  const rx = radius/bounds.width*MASK_SIDE;
  const ry = radius/bounds.height*MASK_SIDE;
  const value = document.querySelector('[name="brush"]:checked').value === 'add' ? 255 : 0;
  const from = lastDot ?? {x,y};
  const steps = Math.max(1,Math.ceil(Math.hypot(x-from.x,y-from.y)/Math.max(1,Math.min(rx,ry)/2)));
  for (let step=1; step<=steps; step++) {
    const cx = from.x+(x-from.x)*step/steps;
    const cy = from.y+(y-from.y)*step/steps;
    for (let j = Math.max(0,Math.floor(cy-ry)); j < Math.min(MASK_SIDE,Math.ceil(cy+ry)); j++) {
      for (let i = Math.max(0,Math.floor(cx-rx)); i < Math.min(MASK_SIDE,Math.ceil(cx+rx)); i++) {
        if (((i-cx)/rx)**2 + ((j-cy)/ry)**2 <= 1) state.mask[j*MASK_SIDE+i] = value;
      }
    }
  }
  lastDot = {x,y};
  sound('tick');
  status('');
  redraw();
}

overlay.addEventListener('pointerdown',event => {
  if (!state.mask || !tools.open || overlay.hasPointerCapture(event.pointerId)) return;
  overlay.setPointerCapture(event.pointerId);
  history.commit();
  state.mask = state.mask.slice();
  lastDot = null;
  showBrushRing(event);
  brush(event);
});
overlay.addEventListener('pointerenter',showBrushRing);
overlay.addEventListener('pointerleave',hideBrushRing);
overlay.addEventListener('pointermove',event => {
  showBrushRing(event);
  if (overlay.hasPointerCapture(event.pointerId)) brush(event);
});
overlay.addEventListener('lostpointercapture',event => {
  if(event.pointerType!=='mouse') hideBrushRing();
  if (lastDot) {
    history.commit();
    sound('click');
  }
  lastDot = null;
});
board.addEventListener('dragover',event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  board.classList.add('dragging');
});
board.addEventListener('dragleave',event => {
  if (!board.contains(event.relatedTarget)) board.classList.remove('dragging');
});
board.addEventListener('drop',event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  board.classList.remove('dragging');
  chooseFile(event.dataTransfer.files[0]);
});

const savePhotoDialog=el('save-photo-dialog');
const savePhotoPreview=el('save-photo-preview');
let previewUrl;
let previewFile;
let previewPurpose;

function downloadFile(file,name, message = 'Файл готов') {
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30_000);
  status(message);
  sound('ready');
}

function localized(english, russian) {
  return document.documentElement.lang === 'ru' ? russian : english;
}

function gifClipboardType() {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return null;
  if (ClipboardItem.supports?.('image/gif')) return 'image/gif';
  return ClipboardItem.supports?.('web image/gif') ? 'web image/gif' : null;
}

function syncImageDialog() {
  const copying = previewPurpose === 'copy';
  const gif = previewFile?.type === 'image/gif';
  const action = el('save-photo-file');
  const share = el('share-gif');
  share.hidden = !gif || !canShareGif(previewFile);
  action.hidden = copying && !gif;
  action.textContent = t('Скачать файл');
  if (gif) {
    el('save-photo-title').textContent = localized('Animated GIF','Анимированный GIF');
    action.textContent = localized('Download GIF','Скачать GIF');
    share.textContent = localized('Share GIF','Поделиться GIF');
    el('save-photo-tip').textContent = localized(
      'To send the animation, share the GIF or download it and attach the file.',
      'Чтобы отправить анимацию, поделись GIF или скачай и прикрепи файл.');
    return;
  }
  el('save-photo-title').textContent = t(copying ? 'Скопировать коллаж' : 'Сохранить фото');
  el('save-photo-tip').textContent = t(copying
    ? 'Удерживайте изображение или нажмите правой кнопкой и выберите «Копировать изображение».'
    : 'Удерживайте изображение и выберите сохранение в «Фото».');
}

function showSavePhoto(file, purpose = 'save') {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewFile=file;
  previewPurpose=purpose;
  previewUrl=URL.createObjectURL(file);
  savePhotoPreview.src=previewUrl;
  syncImageDialog();
  if (!savePhotoDialog.open) savePhotoDialog.showModal();
}

savePhotoDialog.addEventListener('close',() => {
  savePhotoPreview.removeAttribute('src');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl=previewFile=null;
});
function canShareGif(file) {
  try {
    return Boolean(navigator.share && navigator.canShare?.({files:[file]}));
  } catch { return false; }
}

async function shareGif(file) {
  if (!canShareGif(file)) return false;
  status('В меню выберите «Сохранить изображение».');
  try {
    await navigator.share({files:[file]});
    return true;
  } catch (error) {
    if (error.name==='AbortError') { status(''); return true; }
    status('');
    return false;
  }
}

el('save-photo-file').addEventListener('click', () => {
  if (previewFile) downloadFile(previewFile,previewFile.name);
  savePhotoDialog.close();
});
el('share-gif').addEventListener('click', async () => {
  if (await shareGif(previewFile)) savePhotoDialog.close();
});
function shareableImage(canvas,type,name) {
  const data=canvas.toDataURL(type,.95);
  const comma=data.indexOf(',');
  const content=atob(data.slice(comma+1));
  if (!content.length) throw new Error('Empty image');
  const bytes=new Uint8Array(content.length);
  for (let i=0;i<content.length;i++) bytes[i]=content.charCodeAt(i);
  return new File([bytes],name,{type});
}

function isAppleMobile() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
}

function renderForExport() {
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=dimensionsFor(4000);
  render(canvas,state.image,state.mask,settings());
  return canvas;
}

el('copy-image').addEventListener('click', async () => {
  if (!state.image || state.loading || gifBusy) return;
  if (el('format').value==='GIF') return copyGif();
  const task = beginXpTask('Готовим файл…');
  try {
    const canvas = renderForExport();
    const png = new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Empty image')), 'image/png');
    });
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png': png})]);
      status('Коллаж скопирован');
      sound('ready');
    } catch {
      try {
        showSavePhoto(new File([await png], 'nenesticker-xp.png', {type:'image/png'}), 'copy');
      } catch {
        status('Не удалось скопировать коллаж.');
        sound('error');
      }
    }
  } catch {
    status('Не удалось скопировать коллаж.');
    sound('error');
  } finally { task.end(); }
});

const gifNameWords = ('ant arc ash bay bee bow bud cat dew dot elm fan fig fin fog fox gem hen hop ice ink jam jar jet key kit lap lid log map mug nut oak oat owl pad paw pea pen pie pin pod pup ray red rib rod row rye sea sky sun tea toe top urn van wax web yarn zest aero arch atom bark beam bell bird blue boat brew bulb calm card clay clip coal coat code coil cone cook cool cove cube dawn deer desk dome door dove drip drum duck dune dust echo edge fern leaf fire fish fizz flag foam fold font fund gale gate glow goat gold grin gust halo hare hawk haze herb hill hive hoof hoop iris jade jazz jolt jump kelp kite kiwi knot lace lake lamb lamp lane lark lava lens lime line lint lion loaf lock loft loop luck maze melt mint mist mode moon moss moth muse myth nave nest news node note nova opal oven palm pane park path peak pear peat pelt pine pink plum poem pond puff rain reed reef rice ring rise road robe rock roof root rope rose ruby rune rush sage sail salt sand seal seed silk silt sled snow sock soil song soot star stem stew surf swan taco tail tank teal tent tide tile tint toad toll tone tool town tray tree trim trio tune turf twig vase veil vest vine void walk wand wave weft west wick wind wing wish wood wool wren yawn yoga zinc zone').split(' ');
const gifSuffixes = [...new Set(gifNameWords.filter(word => /^[a-z]{3,4}$/.test(word)))];
let previousGifSuffix = '';

function gifFilename(texts) {
  const clean = texts.map(text => text.normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'-')
    .replace(/\s+/gu,'-').replace(/-+/g,'-').replace(/^[.\-]+|[.\-]+$/g,''))
    .filter(Boolean).join('-');
  // Trim only when necessary to stay within common filename byte limits.
  const encoder = new TextEncoder();
  let label = '', size = 0;
  for (const char of clean) {
    size += encoder.encode(char).length;
    if (size > 220) break;
    label += char;
  }
  label = label.replace(/[.\-]+$/g,'') || 'swag';
  const choices = gifSuffixes.filter(word => word !== previousGifSuffix);
  const suffix = choices[Math.floor(Math.random()*choices.length)];
  previousGifSuffix = suffix;
  return 'nenesticker-xp-' + label + '-' + suffix + '.gif';
}

function mobileExport() {
  return isAppleMobile() || matchMedia('(pointer: coarse)').matches || matchMedia('(max-width:740px)').matches;
}

function plannedGifDimensions(image, frames, retryScale = 1) {
  return gifDimensions(image.naturalWidth,image.naturalHeight,frames.length,mobileExport(),retryScale);
}

function syncExportDimensions() {
  if (!state.image) return;
  const gif = el('format').value==='GIF';
  const ready = gif && gifJob?.revision===gifRevision ? gifJob.result : null;
  const [w,h] = gif
    ? (ready ? [ready.width,ready.height] : plannedGifDimensions(state.image,timeline(readEffects())))
    : dimensionsFor(4000);
  el('dimensions').textContent = w + ' × ' + h + ' px';
}

async function renderGifFile(signal) {
  const {image,mask}=state;
  const cfg=settings(), frames=timeline(cfg.effects);
  const {gifEncoder}=await import('./animated-gif.js?v=5');
  const checkCancelled = () => {
    if (signal?.aborted) throw new DOMException('GIF preparation cancelled','AbortError');
  };
  async function attempt(retryScale) {
    checkCancelled();
    const [width,height]=plannedGifDimensions(image,frames,retryScale);
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height;
    try {
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if (!ctx) throw new Error('Canvas unavailable');
      const encoder=gifEncoder(width,height,frames.length>1,
        cfg.effects.color && !cfg.effects.palette ? [] : [...cfg.inks,...cfg.letters]);
      for (const frame of frames) {
        // Yield between frames so progress and cancellation remain responsive.
        await new Promise(resolve=>setTimeout(resolve,0));
        checkCancelled();
        render(canvas,image,mask,cfg,false,frame.ms);
        encoder.add(ctx.getImageData(0,0,width,height).data,frame.delay);
      }
      checkCancelled();
      const blob=encoder.finish();
      if (blob.size < 14) throw new Error('Empty GIF');
      return {blob,width,height,texts:cfg.texts.length ? cfg.texts : [cfg.words]};
    } finally {
      // Release the potentially large export backing store immediately.
      canvas.width=canvas.height=1;
    }
  }
  gifRendering++;
  try {
    try { return await attempt(1); }
    catch (error) {
      checkCancelled();
      if (error.name==='AbortError') throw error;
      return await attempt(.65);
    }
  } finally { gifRendering--; }
}

function needsPreparedGif() {
  return el('format').value==='GIF' && Boolean(navigator.share) && mobileExport();
}

function syncGifDownload(available = Boolean(state.image) && !state.loading) {
  const button = el('download');
  const preparing = available && needsPreparedGif() &&
    gifWarmFailure!==gifRevision && !(gifJob?.revision===gifRevision && gifJob.result);
  const label = preparing ? localized('Preparing…','Готовим…') : t('Скачать');
  // A tap may claim an in-progress job; never force users to wait for background pre-render.
  button.disabled = !available || gifBusy;
  syncExportDimensions();
  button.querySelector('.download-label').textContent = label;
  button.setAttribute('aria-label', label);
  button.title = label;
}

function queueGifPreparation() {
  clearTimeout(gifWarmTimer);
  const current = el('format').value==='GIF';
  if (gifJob && (!current || gifJob.revision!==gifRevision)) {
    if (!gifJob.claimed) gifJob.controller.abort();
    gifJob = null;
  }
  syncGifDownload();
  if (!needsPreparedGif() || !state.image || state.loading || gifBusy ||
      gifJob || gifWarmFailure===gifRevision) return;
  gifWarmTimer = setTimeout(() => {
    if (!gifBusy && !gifJob && state.image && !state.loading && needsPreparedGif()) startGifJob();
  },600);
}

function startGifJob() {
  const job = {revision:gifRevision, controller:new AbortController(), claimed:false};
  gifJob = job;
  job.promise = renderGifFile(job.controller.signal).then(result => {
    job.result = result;
    if (gifJob===job) syncGifDownload();
    return result;
  },error => {
    if (gifJob===job) {
      gifJob = null;
      gifWarmFailure = gifRevision;
      syncGifDownload();
    }
    throw error;
  });
  job.promise.catch(()=>{});
  return job;
}

function namedGif({blob,texts}) {
  return new File([blob],gifFilename(texts),{type:'image/gif'});
}

async function encodeGif() {
  const job = gifJob?.revision===gifRevision ? gifJob : startGifJob();
  job.claimed = true;
  return namedGif(job.result ?? await job.promise);
}

let copyFeedbackTimer;
function gifCopyFeedback(result) {
  const button = el('copy-image');
  const label = {
    busy:localized('Copying GIF…','Копируем GIF…'),
    success:localized('GIF copied','GIF скопирован'),
    web:localized('GIF copied for compatible sites','GIF скопирован для совместимых сайтов'),
    error:localized('GIF copy unavailable. Use Download.','GIF не скопирован. Используй «Скачать».')
  }[result];
  button.dataset.gifCopy = result;
  button.setAttribute('aria-busy', String(result === 'busy'));
  button.setAttribute('aria-label', label);
  button.title = label;
  clearTimeout(copyFeedbackTimer);
  if (result !== 'busy') copyFeedbackTimer = setTimeout(() => {
    delete button.dataset.gifCopy;
    button.removeAttribute('aria-busy');
    button.setAttribute('aria-label', t('Скопировать коллаж'));
    button.title = t('Скопировать коллаж');
  }, 3500);
}

async function copyGif() {
  const type = gifClipboardType();
  if (!type) {
    gifCopyFeedback('error');
    sound('error');
    return;
  }
  gifBusy = true;
  setExportAvailable(true);
  gifCopyFeedback('busy');
  try {
    const file = encodeGif();
    // Start the clipboard write within the click, while rendering continues.
    file.catch(() => {});
    await navigator.clipboard.write([new ClipboardItem({[type]:file})]);
    gifCopyFeedback(type === 'image/gif' ? 'success' : 'web');
    sound('ready');
  } catch {
    gifCopyFeedback('error');
    sound('error');
  } finally {
    gifBusy = false;
    setExportAvailable(Boolean(state.image) && !state.loading);
  }
}

el('format').addEventListener('change', queueGifPreparation);
matchMedia('(max-width:740px)').addEventListener('change', () => {
  gifRevision++;
  queueGifPreparation();
});
document.addEventListener(languageEvent, () => queueMicrotask(() => syncGifDownload()));

async function exportGif() {
  const share = needsPreparedGif();
  const prepared = gifJob?.revision===gifRevision ? gifJob.result : null;
  gifBusy = true;
  setExportAvailable(true);
  const task = prepared ? null : beginXpTask('Готовим файл…');
  try {
    const file = prepared ? namedGif(prepared) : await encodeGif();
    task?.end();
    // Native sharing needs a fresh tap. If encoding was asynchronous or sharing
    // is unsupported, the preview offers a reliable Download / Share gesture.
    if (share && prepared && canShareGif(file) && await shareGif(file)) return;
    if (mobileExport()) showSavePhoto(file);
    else downloadFile(file,file.name);
  } catch {
    sound('error');
    status('Не удалось сохранить файл. Попробуйте другой формат.');
  } finally {
    gifBusy=false;
    setExportAvailable(Boolean(state.image) && !state.loading);
    task?.end();
  }
}

el('download').addEventListener('click',async () => {
  if (!state.image || state.loading || gifBusy) return;
  if (el('format').value==='GIF') return exportGif();
  const task = beginXpTask('Готовим файл…');
  try {
    const canvas=renderForExport();
    const format=el('format').value.toLowerCase();
    const type=format==='jpg'?'image/jpeg':'image/png';
    const name='nenesticker-xp.'+format;
    const appleMobile=isAppleMobile();
    const touch=appleMobile || matchMedia('(pointer: coarse)').matches;

    if (touch && navigator.share && navigator.canShare) {
      let file;
      try {
        // Keep encoding inside the gesture so that Safari can open the system menu.
        file=shareableImage(canvas,type,name);
        if (navigator.canShare({files:[file]})) {
          el('download').disabled=true;
          status('В меню выберите «Сохранить изображение».');
          task.end();
          await navigator.share({files:[file]});
          return;
        }
      } catch (error) {
        if (error.name==='AbortError') {
          status('');
          return;
        }
      } finally {
        el('download').disabled=!state.image || state.loading;
      }
      if (file) {
        task.end();
        if (appleMobile) showSavePhoto(file);
        else downloadFile(file,name);
        return;
      }
    }

    canvas.toBlob(blob => {
      task.end();
      if (!blob) {
        status('Не удалось сохранить файл. Попробуйте другой формат.');
        return;
      }
      if (appleMobile) showSavePhoto(new File([blob],name,{type}));
      else downloadFile(blob,name);
    },type,.95);
  } catch {
    task.end();
    status('Не удалось сохранить файл. Попробуйте другой формат.');
  }
});

function translateMediaPaste() {
  const label = document.documentElement.lang === 'ru' ? 'Вставить картинку' : 'Paste image';
  el('paste-media').setAttribute('aria-label', label);
  el('paste-media').title = label;
}
translateMediaPaste();

document.addEventListener(languageEvent, () => {
  translateMediaPaste();
  updateAnimationLabels();
  status(statusMessage);
  setImageStatus(imageMessage);
  showImages();
  for (const chip of el('phrase-list').children) chip.textContent = phraseLabel(+chip.dataset.phrase);
  for (const palette of ['ink','letters']) updatePalette(palette);
  for (const example of examples) el('gallery').querySelector('[data-example="'+example.id+'"] span').textContent = t(example.name);
  syncBlendButtons();
  for (const button of blendChoices) button.textContent = t(blendNames[button.dataset.mode]);
  if (blendDialog.open) el('blend-title').textContent = t(editingBlend==='text'?'Наложение текста':'Наложение картинок');
  if (savePhotoDialog.open) syncImageDialog();
});

chooseExample(starter);
finishStartup();
