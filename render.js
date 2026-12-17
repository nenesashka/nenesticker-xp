import {animateLayers,tintedBitmap,paletteBitmap} from './animation-effects.js?v=2';
import {normalBlend} from './blend-modes.js';

export const MASK_SIDE = 320;

function randomFrom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function sampleMask(mask, x, y) {
  if (!mask || x < 0 || x >= 1 || y < 0 || y >= 1) return 0;
  return mask[Math.floor(y * MASK_SIDE) * MASK_SIDE + Math.floor(x * MASK_SIDE)];
}

function wordFont(height) {
  return '900 ' + height + 'px Arial, Helvetica, sans-serif';
}

function fitsSilhouette(mask, w, h, x, y, width, height, cosine, sine, required) {
  const horizontal = (Math.abs(width * cosine) + Math.abs(height * sine)) / 2;
  const vertical = (Math.abs(width * sine) + Math.abs(height * cosine)) / 2;
  if (x < horizontal || x > w - horizontal || y < vertical || y > h - vertical) return false;

  let misses = 0;
  for (const row of [-.5, 0, .5]) {
    const dy = height * row;
    for (const column of [-.5, -.27, 0, .27, .5]) {
      const dx = width * column;
      const sx = (x + dx * cosine - dy * sine) / w;
      const sy = (y + dx * sine + dy * cosine) / h;
      if (sampleMask(mask, sx, sy) < 112 && ++misses > 15 - required) return false;
    }
  }
  return true;
}

function takesShare(index, share) {
  return Math.floor((index + 1) * share / 100 + .5) > Math.floor(index * share / 100 + .5);
}

function placements(ctx, w, h, mask, settings) {
  if (!mask) return [];
  const {size, density, angle, seed, words, images, imageShare, overhang, uniformText, uniformImages} = settings;
  const texts = settings.texts?.length ? settings.texts : [words];
  const looseShare = settings.looseShare ?? 0;
  const stencilShare = settings.stencilShare ?? 0;
  const random = randomFrom(seed);
  const unit = Math.min(w, h);
  const choices = [];
  const target = Math.round(4 + density * .83);
  const required = Math.ceil(15 - 13 * overhang / 100);
  const maxHeight = unit * (.033 + size * .00127);
  const minHeight = unit * .013;
  const angles = [-1, -.75, -.38, -.15, 0, .2, .48, .82, 1];
  ctx.font = wordFont(100);
  const textAspects = texts.map(text => Math.max(.6, Math.min(7, ctx.measureText(text).width / 100 + .37)));
  let imageIndex = 0;
  let plateIndex = 0;
  let textIndex = 0;

  for (let n = 0; n < 6800 && choices.length < target; n++) {
    const x = random() * w;
    const y = random() * h;
    if (sampleMask(mask, x / w, y / h) < 132) continue;
    const index = choices.length;
    const orientation = angles[Math.floor(random() * angles.length)] * angle * Math.PI / 180;
    const firstPass = index < target * .37 && n < 2200;
    const randomHeight = maxHeight * (firstPass ? .52 + random() * .48 : .33 + random() * .55);
    const image = images.length && takesShare(index, imageShare) ? images[imageIndex % images.length] : null;
    const bare = !image && takesShare(textIndex, looseShare);
    const aspect = image ? image.width / image.height : textAspects[textIndex % texts.length];
    const uniform = image ? uniformImages : uniformText;
    let height = uniform ? maxHeight * .66 : randomHeight;
    if (image && aspect > 1) height /= aspect;
    const minStickerHeight = image && aspect > 1 ? minHeight / aspect : minHeight;
    const cosine = Math.cos(orientation);
    const sine = Math.sin(orientation);
    if (uniform) {
      if (!fitsSilhouette(mask,w,h,x,y,height*aspect,height,cosine,sine,required)) continue;
    } else {
      while (height >= minStickerHeight && !fitsSilhouette(mask,w,h,x,y,height*aspect,height,cosine,sine,required)) height *= .78;
      if (height < minStickerHeight) continue;
    }
    const spacing = (.86 - density * .0057) * (n > 2400 ? .74 : 1);
    if (choices.some(item => Math.hypot(x - item.x, y - item.y) < (height + item.height) * spacing)) continue;
    const inkIndex = settings.syncPaletteToText ? textIndex % texts.length : plateIndex;
    const ink = !image && !bare ? settings.inks[inkIndex % settings.inks.length] : null;
    const letterIndex = settings.syncPaletteToText ? textIndex % texts.length : textIndex;
    const letters = !image ? settings.letters[letterIndex % settings.letters.length] : null;
    const stencil = Boolean(ink) && takesShare(plateIndex, stencilShare);
    const word = image ? '' : texts[textIndex % texts.length];
    const fontScale = uniformText || ink ? .99 : 1.15;
    choices.push({id:index,x,y,width:height*aspect,height,orientation,image,ink,letters,stencil,word,fontScale});
    if (image) imageIndex++;
    else textIndex++;
    if (ink) plateIndex++;
  }
  return choices.sort((a, b) => b.height - a.height);
}

const grain = document.createElement('canvas');
grain.width = grain.height = 176;
const grainCtx = grain.getContext('2d');
const pixels = grainCtx.createImageData(176,176);
const noise = randomFrom(5196);
for (let i = 0; i < pixels.data.length; i += 4) {
  const value = noise() < .51 ? 0 : 255;
  pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = value;
  pixels.data[i+3] = Math.floor(noise()*107);
}
grainCtx.putImageData(pixels,0,0);

const effectCanvas = document.createElement('canvas');
const clipCanvas = document.createElement('canvas');
clipCanvas.width = clipCanvas.height = MASK_SIDE;
const clipContext = clipCanvas.getContext('2d');
const clipPixels = clipContext.createImageData(MASK_SIDE, MASK_SIDE);

function drawSticker(ctx, item, settings) {
  const {x, y, width, height, orientation, image, ink, letters} = item;
  const rounding = item.style?.rounding ?? settings.rounding;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(orientation);
  if (image) {
    const scale = Math.min(width / image.width, height / image.height);
    const dw = image.width * scale;
    const dh = image.height * scale;
    let bitmap=image;
    if (item.imagePalette) bitmap=paletteBitmap(image,item.imagePalette);
    else if (item.imageHue) {
      if ('filter' in ctx) ctx.filter='hue-rotate('+item.imageHue+'deg)';
      else bitmap=tintedBitmap(image,item.imageHue);
    }
    ctx.drawImage(bitmap, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    return;
  }

  if (ink) {
    const radius = Math.min(width, height) * rounding / 200;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, radius);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.clip();
    if (item.stencil) ctx.globalCompositeOperation = 'destination-out';
  }
  ctx.fillStyle = letters;
  ctx.font = wordFont(height * item.fontScale);
  const metrics = ctx.measureText(item.word);
  const center = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  ctx.fillText(item.word, 0, center, width - height * .24);
  ctx.restore();
}

function prepareSilhouette(mask) {
  for (let i=0;i<mask.length;i++) clipPixels.data[i*4+3]=mask[i]>=112 ? 255 : 0;
  clipContext.putImageData(clipPixels,0,0);
}

function confineToSilhouette(ctx,mask,w,h) {
  prepareSilhouette(mask);
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(clipCanvas,0,0,w,h);
  ctx.globalCompositeOperation='source-over';
}

const stickerTile = document.createElement('canvas');
const stickerTileContext = stickerTile.getContext('2d');

function drawBlended(ctx,item,settings,clip,w,h) {
  const operation=(item.image ? settings.imageBlend : settings.textBlend) ?? normalBlend;
  if (!clip && !item.stencil && (item.image || !item.ink || operation===normalBlend)) {
    ctx.save();
    ctx.globalCompositeOperation=operation;
    drawSticker(ctx,item,settings);
    ctx.restore();
    return;
  }
  const sin=Math.abs(Math.sin(item.orientation)),cos=Math.abs(Math.cos(item.orientation));
  const halfX=(cos*item.width+sin*item.height)/2;
  const halfY=(sin*item.width+cos*item.height)/2;
  const padding=Math.ceil(item.height*.19)+2;
  const left=Math.max(0,Math.floor(item.x-halfX)-padding);
  const top=Math.max(0,Math.floor(item.y-halfY)-padding);
  const width=Math.min(w,Math.ceil(item.x+halfX)+padding)-left;
  const height=Math.min(h,Math.ceil(item.y+halfY)+padding)-top;
  if (width <= 0 || height <= 0) return;
  if (stickerTile.width!==width || stickerTile.height!==height) {
    stickerTile.width=width;
    stickerTile.height=height;
  } else stickerTileContext.clearRect(0,0,width,height);
  const tile=stickerTileContext;
  tile.save();
  tile.translate(-left,-top);
  tile.textAlign='center';
  tile.textBaseline='alphabetic';
  drawSticker(tile,item,settings);
  if (clip) {
    tile.globalCompositeOperation='destination-in';
    tile.drawImage(clipCanvas,0,0,w,h);
  }
  tile.restore();
  ctx.save();
  ctx.globalCompositeOperation=operation;
  ctx.drawImage(stickerTile,left,top);
  ctx.restore();
}

function stickerLayers(ctx, w, h, mask, settings) {
  const [basisW, basisH] = settings.layoutSize ?? [w, h];
  const edits = settings.edits ?? {};
  const automatic = [];
  const manual = [];
  for (const sticker of placements(ctx, basisW, basisH, mask, settings)) {
    const patch = edits[sticker.id];
    if (patch?.removed || patch?.item) continue;
    const item = {
      ...sticker, x:sticker.x * w / basisW, y:sticker.y * h / basisH,
      width:sticker.width * w / basisW, height:sticker.height * h / basisH
    };
    if (!patch) {
      automatic.push(item);
      continue;
    }
    manual.push({
      ...item, x:patch.x * w, y:patch.y * h,
      orientation:patch.orientation ?? item.orientation
    });
  }
  for (const patch of Object.values(edits)) {
    if (!patch.item || patch.removed) continue;
    const {item} = patch;
    if (settings.images.length && settings.imageShare===100 && !item.image) continue;
    if (settings.imageShare===0 && item.image) continue;
    manual.push({
      ...item, x:patch.x * w, y:patch.y * h,
      width:item.width * w, height:item.height * h,
      orientation:patch.orientation ?? item.orientation, pinned:patch.pinned
    });
  }
  return {automatic, manual};
}

const geometry = new WeakMap();
export function render(canvas, image, mask, settings, original = false, time = 0) {
  const ctx = canvas.getContext('2d');
  const {width:w, height:h} = canvas;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(image,0,0,w,h);
  if (original) return [];
  const blended=(settings.textBlend ?? normalBlend)!==normalBlend || (settings.imageBlend ?? normalBlend)!==normalBlend;
  const savedStencil=Object.values(settings.edits ?? {}).some(patch=>!patch.removed && patch.item?.stencil);
  const separate=!blended && (settings.stencilShare>0 || savedStencil || (settings.effects?.color && settings.effects.stencil) || settings.overhang===0);
  const layer=separate ? effectCanvas.getContext('2d') : ctx;
  if (separate) {
    if (effectCanvas.width!==w || effectCanvas.height!==h) {
      effectCanvas.width=w;
      effectCanvas.height=h;
    } else layer.clearRect(0,0,w,h);
  }
  let base=geometry.get(settings);
  if (!base || base.w!==w || base.h!==h || base.mask!==mask) {
    base = {w,h,mask,layers:stickerLayers(layer,w,h,mask,settings)};
    geometry.set(settings,base);
  }
  const {automatic,manual}=animateLayers(base.layers,settings.effects,time,w,h,settings);
  layer.textAlign='center';
  layer.textBaseline='alphabetic';
  if (blended) {
    const strict=Boolean(mask) && settings.overhang===0;
    if (strict) prepareSilhouette(mask);
    for (const item of automatic) drawBlended(ctx,item,settings,strict,w,h);
    for (const item of manual) drawBlended(ctx,item,settings,false,w,h);
  } else {
    for (const item of automatic) drawSticker(layer,item,settings);
    if (separate && settings.overhang===0 && mask) confineToSilhouette(layer,mask,w,h);
    for (const item of manual) drawSticker(layer,item,settings);
    if (separate) ctx.drawImage(effectCanvas,0,0);
  }
  if (settings.grain > 0) {
    ctx.save();
    ctx.scale(w/800,w/800);
    ctx.globalAlpha = settings.grain * .006;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = ctx.createPattern(grain,'repeat');
    ctx.fillRect(0,0,800,h*800/w);
    ctx.restore();
  }
  return [...automatic, ...manual];
}
