import {submittedPresets} from './submitted-presets.js?v=trash-title-1';

export const starter = {
  id:'swag', name:'SWAG', phrase:'swag', ink:'#ff78ee', inkMore:['#52ceff'], letters:'#202738', stencilShare:100,
  effects:{stop:true,fps:6,motion:28,color:true,palette:true,stencil:true,cycles:3}, exportFormat:'GIF',
  density:75, size:38, angle:79, overhang:43, grain:0, imageShare:39,
  sticker:'./assets/swag.jpg', seed:457,
  // The actual brush selection traced from the Mask-tab reference, at editor resolution.
  maskRuns:
    'mEAEADYBDwAsARoAIwEiABkBLQAOATcABAE/AP0ASAD2AE0A8gBSAO4AVQDqAFoA5QBfAOAAYgDdAGcA2QBoANcAagDVAGsA1ABt' +
    'ANIAbwDQAHEAzgBzAM0AcwDOAHMAzwByANAAcQDQAHEA0QBwANEAbwDSAG8A0gBvANIAbwDTAG4A0wBuANQAbQDUAGwA1ABsANUA' +
    'awDVAGsA1gBqANYAaQDYAGgArQADACgAaACsAAQAKABoAKoABgApAGcApwAJACkAZwClAAwAKABnAKQADQApAGYAogAPACoAZQCh' +
    'ABEAKwBjAKAAEgAsAGIAnwAUACwAYQCfABUALABgAJ4AFgAtAF8AngAXAC0AXgCdABkALQBdAJ0AGgAtAFwAnAAcACwAXAAZAAUA' +
    'GwAaAEkAHQAsAFsAGQBBAEIAHwAsAFkAGQBGADwAIQArAFkAGQBJADkAIwApAFgAGgBLADYAJQApAFcAGgBMADUAJwAoAFYAGgBO' +
    'ADMALAADAAEAIABVABoATwAyADEAIABUABoAUAAxADMAHwBTABoAUgAuADUAHwBSABoAUwAtADcAHgBRABoAVQAqADkAHgBQABoA' +
    'VwAoADkAJQBJABoAWAAnADoAJgBHABoAWgAkADwAJwBFABoAWwAjAD0AKABDABoAXAAiAD4AKQBAABsAXgAgAD4AKgA/ABsAYAAd' +
    'AEAAKwA9ABsAYQAcAEEAKwA7ABwAYQAcAEIAKwA6ABwAYgAbAEMAKwA4AB0AYwAaAEMAKwA4AB0AYwAZAEUAKwA2AB4AZAAYAEYA' +
    'KgA2AB4AZQAXAEcAKgA0AB8AZgAWAEgAKQA0AB8AZgAWAEkAKQAyACAAZwAVAEkAKgAxACAAZwAUAEwAKgAuACEAaAATAEwALQAr' +
    'ACEAaQASAE0ALQApACIAaQASAE4ALQAnACMAaQASAE4ALgAmACMAagARAE4ALwAkACQAagAQAE8AMAAjACQAagAQAE8AMAAiACUA' +
    'awAPAE8AMQAhACUAawAPAE8AMQAgACYAawAPAFAAMAAgACYAawAPAFAAMAAfACcAawAPAFEALwAfACcAawAOAFQALQAeACgAawAO' +
    'AFUALAAdACkAawANAFgAKgAdACkAawANAFkAKQAcACoAawANAFsAJwAbACsAawANAFwAJQAcACsAawAMAF8AIwAbACwAawAMAGEA' +
    'IQAbACwAawAMAGYAGwAbAC0AawAMAGgAGQAaAC4AawAMAGkAFwAaAC8AawALAGwAFQAaAC8AawALAG0AEwAaADAAawALAG4AEQAa' +
    'ADEAagAMAG8ADwAbADEAagAMAHEADAAbADIAagAMAHMABwAdADMAagAMAJcAMwBpAA0AlgA0AGkADQCVADUAaAANAJYANQBoAA0A' +
    'lQA2AGcADgCUADcAZgAOAJUANwBlAA8AlAA4AGUADwCTADkAZAAQAJMAOQAUACoAJQARAJIAOgAPADMAIQARAJIAOgAKADoAHgAS' +
    'AJEAgAAcABMAkQCBABoAFQCPAIMAGQAVAI8AgwAYABcAjQCEABgAFwCMAIYAFwAXAIwAhgAWABkAigCIABUAGQCKAIgAFQAZAIkA' +
    'iQAUABoAiQCKABMAGgCIAIwAEQAcAIcAjQAOAB4AhgCPAAwAIACFAJEACAAiAIQAvQCDAL0AggC/AH8AwgB9AMQAegDHAHcAygB0' +
    'AMwAcwDOAG8A0gBtANQAawDWAGgA2gBkAN0AYgDgAF8A4gBdAOUAWgDoAFcA6gBUAO4AUADyAEwA+ABFAP8APgAJATMAEQEtABgB' +
    'JQAnARUA'
};

export const examples = [
  starter,
  {id:'crush',name:'CRUSH',phrase:'CRUSH',ink:'#d50300',letters:'#fff4db',stencilShare:100,density:42,size:54,angle:29,overhang:23,grain:12},
  {id:'cereal',name:'CEREAL',phrase:'cereal',ink:'#ffda2e',letters:'#ff4240',density:99,size:83,angle:80,overhang:34,grain:0,ellipse:[.54,.585,.347,.168],seed:92035},
  {id:'cactus',name:'CACTUS',phrases:['262144','flower','cactus'],ink:'#fa00c8',letters:'#ffffff',inkMore:['#10e93b','#0452ff'],lettersMore:['#ffeb4b','#070707'],looseShare:48,density:32,size:96,angle:0,overhang:70,grain:100,syncPaletteToText:true,seed:4994,
    mask:[[
      [.40,.15],[.53,.085],[.72,.065],[.87,.11],[.89,.185],[.82,.235],
      [.73,.28],[.77,.403],[.81,.438],[.86,.369],[.91,.286],[.97,.335],
      [.99,.405],[.943,.503],[1,.503],[1,1],[.48,1],[.517,.965],[.455,.925],
      [.33,.897],[.236,.835],[.172,.76],[.105,.651],[.078,.557],[.12,.446],
      [.15,.407],[.127,.37],[.184,.297],[.275,.238],[.412,.214]
    ]]
  },
  ...submittedPresets,
  {
    id:'kitten', name:'KITTEN', asset:'./assets/kitten.png', maskAsset:'./assets/kitten-mask.png',
    phrases:['meow','hi'], activePhrase:1, ink:'#ff997a', inkMore:['#38d723'], letters:'#202738',
    density:13, size:20, angle:79, overhang:100, grain:0, rounding:100, stencilShare:100,
    imageShare:39, seed:457, brushSize:3, brushMode:'erase', exportFormat:'GIF',
    effects:{stop:true,fps:4,motion:28,color:true,hue:75,cycles:3,palette:true,stencil:false,targets:[true,true,true]}
  }
];


export function presetMask(preset,side) {
  if (preset?.maskRuns) {
    const bytes=atob(preset.maskRuns), baseSide=320;
    const mask=new Uint8ClampedArray(baseSide*baseSide);
    const word=i=>bytes.charCodeAt(i) | bytes.charCodeAt(i+1)<<8;
    let offset=0;
    for (let i=0;i<bytes.length;i+=4) {
      offset+=word(i);
      const end=offset+word(i+2);
      mask.fill(255,offset,end);
      offset=end;
    }
    if (side===baseSide) return mask;
    return Uint8ClampedArray.from({length:side*side},(_,i)=>
      mask[Math.floor(Math.floor(i/side)*baseSide/side)*baseSide+Math.floor((i%side)*baseSide/side)]);
  }
  if (!preset?.mask && !preset?.ellipse) return null;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  if (preset.ellipse) {
    ctx.beginPath();
    ctx.ellipse(...preset.ellipse.map(value=>value*side),0,0,Math.PI*2);
    ctx.fill();
  }
  for(const polygon of preset.mask ?? []) {
    ctx.beginPath();
    for(const [x,y] of polygon) ctx.lineTo(x*side,y*side);
    ctx.closePath();
    ctx.fill();
  }
  const {data}=ctx.getImageData(0,0,side,side);
  return Uint8ClampedArray.from({length:side*side},(_,i)=>data[4*i+3]);
}
