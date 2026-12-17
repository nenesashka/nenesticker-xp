export const LOOP_MS = 4000;

const colorChanges=e=>e.color && (e.stencil || (e.targets.some(Boolean) && (e.palette || e.hue>0)));

export function frameKey(effects, ms) {
  const time = Math.max(0, ms) % LOOP_MS;
  return [effects.stop ? Math.floor(time * effects.fps / 1000 + 1e-8) : 0,
    colorChanges(effects) ? Math.floor(time * 12 / 1000 + 1e-8) : 0];
}

export const hasAnimation = e => (e.stop && e.motion > 0) || colorChanges(e);

export function timeline(e) {
  const rates = [];
  if (e.stop && e.motion > 0) rates.push(e.fps);
  if (colorChanges(e)) rates.push(12);
  const ticks = new Set([0, LOOP_MS]);
  for (const rate of rates) for (let i=1;i<rate*4;i++) ticks.add(i*1000/rate);
  const times=[...ticks].sort((a,b)=>a-b);
  const frames=[{ms:0,stamp:0}];
  for (const ms of times.slice(1,-1)) {
    const stamp=Math.round(ms/10)*10;
    if (stamp-frames.at(-1).stamp>=20 && LOOP_MS-stamp>=20) frames.push({ms,stamp});
  }
  return frames.map(({ms,stamp},i)=>({ms,delay:(frames[i+1]?.stamp ?? LOOP_MS)-stamp}));
}

function jitter(id, frame, axis) {
  let n = Math.imul(id + 79, 1597334677) ^ Math.imul(frame + 71, 3812015801) ^ Math.imul(axis + 3, 2246822519);
  n = Math.imul(n ^ n >>> 16, 0x45d9f3b);
  return ((n ^ n >>> 16) >>> 0) / 2147483648 - 1;
}

export function hueMatrix(degrees) {
  const angle=degrees*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
  return [
    .213+.787*c-.213*s,.715-.715*c-.715*s,.072-.072*c+.928*s,
    .213-.213*c+.143*s,.715+.285*c+.140*s,.072-.072*c-.283*s,
    .213-.213*c-.787*s,.715-.715*c+.715*s,.072+.928*c+.072*s
  ];
}

const rotated = (m,r,g,b,i) => m[i]*r+m[i+1]*g+m[i+2]*b;
function shiftHex(hex, matrix) {
  if (!/^#[a-f0-9]{6}$/i.test(hex ?? '')) return hex;
  const n = parseInt(hex.slice(1),16);
  const rgb = [16,8,0].map(shift=>(n>>shift)&255);
  const channels = [0,3,6].map(i=>Math.round(Math.max(0,Math.min(255,rotated(matrix,...rgb,i)))));
  return 'rgb('+channels.join(',')+')';
}

// Older canvas implementations may not expose filter; recolor an isolated copy there.
const recolors = new WeakMap();
export function tintedBitmap(image, degrees) {
  const prior=recolors.get(image);
  if (prior?.degrees===degrees) return prior.bitmap;
  const bitmap=prior?.bitmap ?? document.createElement('canvas');
  const scale=Math.min(1,320/Math.max(image.width,image.height));
  if (!prior) {
    bitmap.width=Math.max(1,Math.round(image.width*scale));
    bitmap.height=Math.max(1,Math.round(image.height*scale));
  }
  const ctx=bitmap.getContext('2d',{willReadFrequently:true});
  ctx.clearRect(0,0,bitmap.width,bitmap.height);
  ctx.drawImage(image,0,0,bitmap.width,bitmap.height);
  const p=ctx.getImageData(0,0,bitmap.width,bitmap.height), a=p.data, m=hueMatrix(degrees);
  for (let i=0;i<a.length;i+=4) if (a[i+3]) {
    const r=a[i],g=a[i+1],b=a[i+2];
    a[i]=rotated(m,r,g,b,0);a[i+1]=rotated(m,r,g,b,3);a[i+2]=rotated(m,r,g,b,6);
  }
  ctx.putImageData(p,0,0);
  recolors.set(image,{degrees,bitmap});
  return bitmap;
}

const photoTints=new WeakMap();
export function paletteBitmap(image, color) {
  let variants=photoTints.get(image);
  if (!variants) { variants=new Map(); photoTints.set(image,variants); }
  if (variants.has(color)) return variants.get(color);
  const out=document.createElement('canvas'), scale=Math.min(1,640/Math.max(image.width,image.height));
  out.width=Math.max(1,Math.round(image.width*scale));out.height=Math.max(1,Math.round(image.height*scale));
  const ctx=out.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,out.width,out.height);
  const pixels=ctx.getImageData(0,0,out.width,out.height), a=pixels.data;
  const n=parseInt(color.slice(1),16), rgb=[n>>16&255,n>>8&255,n&255];
  for (let i=0;i<a.length;i+=4) if (a[i+3]) {
    const light=(a[i]*.213+a[i+1]*.715+a[i+2]*.072)/255;
    for (let j=0;j<3;j++) a[i+j]=light<.5 ? rgb[j]*(.25+1.5*light) : rgb[j]+(255-rgb[j])*(light-.5)*1.25;
  }
  ctx.putImageData(pixels,0,0);
  if (variants.size>=8) variants.clear();
  variants.set(color,out);
  return out;
}

export function animateLayers(layers,e,ms,w,h,palettes) {
  if (!e || !hasAnimation(e)) return layers;
  const [pose,color] = frameKey(e,ms);
  const phase=color*e.cycles*Math.PI*2/48;
  const paletteMode=e.color && e.palette;
  const flip=e.color && e.stencil && Math.floor(color*e.cycles/6)%2===1;
  const degrees=e.color && !paletteMode ? Math.round((1-Math.cos(phase))*e.hue/2) : 0;
  if (!pose && !degrees && !paletteMode && !flip) return layers;
  const matrix=degrees ? hueMatrix(degrees) : null;
  const translate=Math.min(w,h)*e.motion*.00043;
  function swatch(palette, current, offset=0) {
    if (!palette.length) return current;
    const start=palette.indexOf(current);
    return palette[((start<0 ? offset : start) + Math.floor(color*e.cycles*palette.length/48))%palette.length];
  }
  const apply=item=>{
    const moved=pose && e.motion>0 ? {
      x:item.x+jitter(item.id,pose,0)*translate,
      y:item.y+jitter(item.id,pose,1)*translate,
      orientation:item.orientation+jitter(item.id,pose,2)*e.motion*.0021
    } : {};
    let colors={};
    if (item.image) {
      if (e.targets[2]) {
        if (paletteMode) colors.imagePalette=swatch(palettes.inks,null,item.id);
        else if (degrees) colors.imageHue=degrees;
      }
    } else if (paletteMode || matrix) {
      if (e.targets[1] && item.ink) colors.ink=paletteMode ? swatch(palettes.inks,item.ink,item.id) : shiftHex(item.ink,matrix);
      if (e.targets[0]) colors.letters=paletteMode ? swatch(palettes.letters,item.letters,item.id) : shiftHex(item.letters,matrix);
    }
    const cutout=flip && !item.image && item.ink ? {stencil:!item.stencil} : {};
    return {...item,...moved,...colors,...cutout};
  };
  return {automatic:layers.automatic.map(apply), manual:layers.manual.map(apply)};
}
