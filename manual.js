import {t, languageEvent} from './i18n.js?v=xp-ops-1';

const radians = Math.PI / 180;

export function createManual({board, preview, getSettings, update, commit, begin, sound}) {
  const el = id => document.getElementById(id);
  const canvas = el('manual-preview');
  const angle = el('manual-angle');
  const pin = el('pin-sticker');
  const remove = el('delete-sticker');
  const status = el('manual-status');
  const back = el('previous-sticker');
  const forward = el('next-sticker');
  let active = false;
  let selection = null;
  let items = [];
  let drag;

  const selected = () => items.find(item => item.id === selection);

  function switchMode(next, notify = false) {
    active = next;
    selection = null;
    canvas.hidden = !next;
    canvas.tabIndex = next ? 0 : -1;
    el('manual-tools').hidden = !next;
    el('manual-toggle').setAttribute('aria-pressed',String(next));
    board.classList.toggle('manual-mode',next);
    if (next && notify) begin();
    display(items);
    if (next && notify) {
      canvas.focus({preventScroll:true});
    }
  }

  function display(next) {
    items = next;
    if (!active) return;
    if (canvas.width !== preview.width || canvas.height !== preview.height) {
      canvas.width = preview.width;
      canvas.height = preview.height;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const item = selected();
    back.disabled = forward.disabled = !items.length;
    pin.disabled = remove.disabled = angle.disabled = !item;
    pin.setAttribute('aria-pressed',String(Boolean(item?.pinned)));
    pin.textContent = t(item?.pinned ? 'Открепить' : 'Закрепить');
    const deg = item ? Math.round(item.orientation / radians) : 0;
    if (document.activeElement !== angle || !item) angle.value = deg;
    el('manual-angle-value').value = deg + '°';
    const text = item ? (item.pinned ? 'Элемент закреплён' : 'Элемент выбран')
      : items.length ? 'Выберите элемент на холсте' : 'На холсте нет элементов';
    if (status.textContent !== t(text)) status.textContent = t(text);
    if (!item) return;
    const bounds = canvas.getBoundingClientRect();
    const scale = canvas.width / Math.max(1, bounds.width);
    const side = 4 * scale;
    const w = item.width + side * 2;
    const h = item.height + side * 2;
    ctx.save();
    ctx.translate(item.x,item.y);
    ctx.rotate(item.orientation);
    ctx.lineWidth = 2 * scale;
    ctx.strokeStyle = '#fffdf1';
    ctx.strokeRect(-w / 2,-h / 2,w,h);
    ctx.lineWidth = scale;
    ctx.strokeStyle = '#194aa9';
    ctx.strokeRect(-w / 2,-h / 2,w,h);
    ctx.fillStyle = item.pinned ? '#ffc863' : '#194aa9';
    for (const ox of [-w / 2,w / 2]) {
      for (const oy of [-h / 2,h / 2]) ctx.fillRect(ox - side / 2,oy - side / 2,side,side);
    }
    ctx.restore();
  }

  function select(id) {
    selection = id;
    angle.value = selected() ? Math.round(selected().orientation / radians) : 0;
    display(items);
  }

  function cycle(step) {
    const index = items.findIndex(item => item.id === selection);
    const at = index < 0 && step < 0 ? items.length - 1 : (index + step + items.length) % items.length;
    select(items[at]?.id ?? null);
  }

  function hit(x,y) {
    const side = 3 * canvas.width / canvas.getBoundingClientRect().width;
    for (let i=items.length-1;i>=0;i--) {
      const item = items[i];
      const dx=x-item.x, dy=y-item.y;
      const c=Math.cos(item.orientation), s=Math.sin(item.orientation);
      if (Math.abs(dx*c+dy*s) <= item.width / 2 + side && Math.abs(-dx*s+dy*c) <= item.height / 2 + side) return item;
    }
    return null;
  }

  function point(event) {
    const b = canvas.getBoundingClientRect();
    return {x:(event.clientX-b.left)*canvas.width/b.width, y:(event.clientY-b.top)*canvas.height/b.height};
  }

  function position(x,y) {
    return {
      x:Math.max(0,Math.min(1,x/canvas.width)),
      y:Math.max(0,Math.min(1,y/canvas.height))
    };
  }

  function patch(item, change) {
    update(item.id,{...position(item.x,item.y), ...change});
  }

  function deleteSelected() {
    const item = selected();
    if (!item) return;
    patch(item,{removed:true});
    select(null);
    commit();
  }

  el('manual-toggle').addEventListener('click',() => switchMode(!active,true));
  back.addEventListener('click',() => cycle(-1));
  forward.addEventListener('click',() => cycle(1));
  pin.addEventListener('click',() => {
    const item=selected();
    if (!item) return;
    if (item.pinned) {
      patch(item,{pinned:false,orientation:item.orientation});
    } else {
      const {rounding} = getSettings();
      const saved = {...item, width:item.width/canvas.width,height:item.height/canvas.height,style:item.style ?? {rounding}};
      patch(item,{pinned:true,item:saved,orientation:item.orientation});
    }
    commit();
  });
  remove.addEventListener('click', deleteSelected);
  angle.addEventListener('input', () => {
    const item = selected();
    if (item) patch(item,{orientation:+angle.value*radians});
  });
  angle.addEventListener('change', commit);
  canvas.addEventListener('pointerdown',event => {
    if (event.button !== 0 || drag) return;
    const {x,y} = point(event);
    const item = hit(x,y);
    select(item?.id ?? null);
    if (!item) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    drag={id:item.id,dx:x-item.x,dy:y-item.y,pointer:event.pointerId,changed:false,x,y};
    sound('click');
  });
  canvas.addEventListener('pointermove',event => {
    if (!drag || drag.pointer !== event.pointerId) return;
    const {x,y} = point(event);
    if (!drag.changed && Math.hypot(x-drag.x,y-drag.y)<2) return;
    drag.changed=true;
    update(drag.id,position(x-drag.dx,y-drag.dy));
  });
  canvas.addEventListener('lostpointercapture',event => {
    if (drag?.pointer !== event.pointerId) return;
    if (drag.changed) commit();
    drag=null;
  });
  canvas.addEventListener('keydown',event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const item = selected();
    const move = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if (move) {
      event.preventDefault();
      if (!item) {
        cycle(1);
        return;
      }
      const step = event.shiftKey ? 10 : 2;
      patch(item,position(item.x+move[0]*step,item.y+move[1]*step));
      commit();
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteSelected();
    }
    if (event.key === 'Escape') {
      select(null);
      el('manual-toggle').focus();
    }
  });

  document.addEventListener(languageEvent, () => display(items));
  return {display, stop:() => switchMode(false)};
}
