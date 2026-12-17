// A GIF89a writer with an adaptive color palette for each frame.
const word = n => [n & 255,n >> 8 & 255];
const text = s => [...s].map(c=>c.charCodeAt(0));
const bin = (r,g,b) => (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);

function quantize(rgba, reserved) {
  const histogram = new Uint32Array(32768);
  const stride = Math.max(1, Math.ceil(rgba.length / 4 / 150000)) | 1;
  for (let i=0; i<rgba.length; i+=stride*4) {
    histogram[bin(rgba[i],rgba[i+1],rgba[i+2])]++;
  }
  const colors = [];
  for (let key=0; key<histogram.length; key++) {
    if (histogram[key]) colors.push({rgb:[(key>>10)*8+4,((key>>5)&31)*8+4,(key&31)*8+4], count:histogram[key]});
  }
  function box(entries) {
    const min=[255,255,255], max=[0,0,0];
    let count=0;
    for (const entry of entries) {
      count+=entry.count;
      for(let channel=0;channel<3;channel++) {
        min[channel]=Math.min(min[channel],entry.rgb[channel]);
        max[channel]=Math.max(max[channel],entry.rgb[channel]);
      }
    }
    const ranges=max.map((value,i)=>value-min[i]);
    const range=Math.max(...ranges);
    return {entries,count,axis:ranges.indexOf(range),priority:range*range*count};
  }
  const boxes=[box(colors)];
  while (boxes.length < 256-reserved.length) {
    boxes.sort((a,b)=>b.priority-a.priority);
    const largest=boxes[0];
    if (!largest.priority) break;
    const {entries,axis,count}=largest;
    entries.sort((a,b)=>a.rgb[axis]-b.rgb[axis]);
    let split=1, weight=entries[0].count;
    while (split<entries.length-1 && weight<count/2) weight+=entries[split++].count;
    boxes.shift();
    boxes.push(box(entries.slice(0,split)),box(entries.slice(split)));
  }
  const palette=new Uint8Array(768);
  for (const [index,{entries,count}] of boxes.entries()) {
    for(let channel=0;channel<3;channel++) {
      palette[index*3+channel]=Math.round(entries.reduce((sum,c)=>sum+c.rgb[channel]*c.count,0)/count);
    }
  }
  const exact = new Map(reserved.map((value,i)=>{
    const index=boxes.length+i;
    palette.set([value>>16&255,value>>8&255,value&255],index*3);
    return [value,index];
  }));
  const lookup = new Int16Array(32768).fill(-1);
  const pixels = new Uint8Array(rgba.length/4);
  for(let i=0;i<pixels.length;i++) {
    const p=i*4, r=rgba[p], g=rgba[p+1], b=rgba[p+2];
    const fixed=exact.get(r<<16|g<<8|b);
    if (fixed!==undefined) {pixels[i]=fixed; continue;}
    const key=bin(r,g,b);
    if(lookup[key]<0) {
      let best=Infinity, nearest=0;
      const cr=(r&248)+4, cg=(g&248)+4, cb=(b&248)+4;
      for(let j=0;j<boxes.length+reserved.length;j++) {
        const index=j*3;
        const distance=(cr-palette[index])**2+(cg-palette[index+1])**2+(cb-palette[index+2])**2;
        if(distance<best) {best=distance; nearest=j;}
      }
      lookup[key]=nearest;
    }
    pixels[i]=lookup[key];
  }
  return {palette,pixels};
}

function lzw(pixels) {
  const table=new Int16Array(4096*256);
  const touched=new Int32Array(4096);
  let entries=0, width=9, next=258, accumulator=0, bits=0, used=0;
  const output=new Uint8Array(pixels.length*2+32);
  function put(code) {
    accumulator |= code << bits;
    bits+=width;
    while(bits>=8) { output[used++]=accumulator & 255; accumulator>>>=8; bits-=8; }
  }
  put(256);
  let prefix=pixels[0];
  for(let i=1;i<pixels.length;i++) {
    const value=pixels[i], key=prefix*256+value, match=table[key];
    if(match) { prefix=match; continue; }
    put(prefix);
    if(next===1<<width && width<12) width++;
    if(next<4096) {
      table[key]=next++;
      touched[entries++]=key;
    } else {
      put(256);
      for(let j=0;j<entries;j++) table[touched[j]]=0;
      entries=0; next=258; width=9;
    }
    prefix=value;
  }
  put(prefix);
  if(next===1<<width && width<12) width++;
  put(257);
  if(bits) output[used++]=accumulator & 255;
  // Container sub-blocks are each at most 255 bytes.
  const blocks=new Uint8Array(used+Math.ceil(used/255)+1);
  let pos=0;
  for(let i=0;i<used;i+=255) {
    const len=Math.min(255,used-i);
    blocks[pos++]=len;
    blocks.set(output.subarray(i,i+len),pos);
    pos+=len;
  }
  return blocks;
}

export function gifEncoder(width,height,loop,selectedColors=[]) {
  const values=[...new Set(selectedColors.filter(c=>/^#[0-9a-f]{6}$/i.test(c)).map(c=>parseInt(c.slice(1),16)))].slice(0,16);
  const bytes = a=>Uint8Array.from(a);
  const chunks=[bytes([...text('GIF89a'),...word(width),...word(height),112,0,0])];
  if(loop) chunks.push(bytes([33,255,11,...text('NETSCAPE2.0'),3,1,0,0,0]));
  return {
    add(rgba,delay) {
      const {palette,pixels}=quantize(rgba,values);
      chunks.push(bytes([33,249,4,4,...word(Math.max(2,Math.round(delay/10))),0,0,
        44,0,0,0,0,...word(width),...word(height),135]),palette,bytes([8]),lzw(pixels));
    },
    finish() {return new Blob([...chunks,bytes([59])],{type:'image/gif'});}
  };
}
