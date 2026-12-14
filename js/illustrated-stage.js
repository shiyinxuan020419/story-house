import { souvenirCanvas } from './souvenir-badge.js';

// Centres are in the uncropped artwork, independent of the reader's viewport.
const points = {
  stump: [
    { farmer:[.56,.34], rabbit:[.25,.72], stump:[.74,.63] },
    { hoe:[.33,.71], seedling:[.68,.71], farmer:[.47,.4] },
    { rabbit:[.34,.67], stump:[.75,.58], farmer:[.34,.28] },
    { farmer:[.38,.31], rabbit:[.53,.57] },
    { hoe:[.19,.75], stump:[.7,.53], farmer:[.32,.47] },
    { weeds:[.23,.71], seedling:[.63,.67], farmer:[.46,.36] },
    { rice:[.24,.41], farmer:[.6,.58] },
    { farmer:[.35,.51], hoe:[.3,.32], stump:[.76,.65] },
  ],
  boat: [
    {}, {boat:[.56,.77],guest:[.45,.44]}, {sword:[.75,.82],fish:[.5,.9],guest:[.48,.4]},
    {mark:[.56,.79],guest:[.39,.3]}, {boat:[.31,.7],mark:[.39,.64]}, {guest:[.44,.32],fish:[.7,.8]},
    {mark:[.66,.68],sword:[.31,.61],guest:[.77,.43]},
  ],
  jar: [
    {}, {guang:[.51,.55],butterfly:[.8,.28]}, {kid:[.54,.39],jar:[.8,.68],guang:[.16,.59]},
    {kid:[.7,.34],guang:[.25,.58]}, {guang:[.41,.55],stone:[.69,.91]}, {jar:[.8,.44],water:[.55,.84],guang:[.23,.38]},
    {guang:[.28,.38],kid:[.51,.5]},
  ],
  race: [
    {}, {rabbit:[.35,.52],turtle:[.69,.72]}, {start:[.11,.5],turtle:[.17,.7],rabbit:[.72,.44]},
    {rabbit:[.41,.69],tree:[.36,.24]}, {turtle:[.62,.72],rabbit:[.19,.47]},
    {finish:[.22,.61],turtle:[.62,.46],rabbit:[.23,.35]}, {rabbit:[.3,.49],turtle:[.71,.65]},
  ],
  crow: [
    {}, {crow:[.36,.32],sun:[.83,.11]}, {bottle:[.75,.45],water:[.69,.73],crow:[.29,.54]},
    {beak:[.54,.57],bottle:[.7,.79],crow:[.32,.22]}, {stone:[.57,.82],crow:[.32,.49],bottle:[.77,.5]},
    {stone:[.54,.46],water:[.56,.71],crow:[.32,.38]}, {crow:[.33,.42],water:[.58,.62]},
  ],
};
const dyes = { stump:'#285748', boat:'#265570', jar:'#923930', race:'#935625', crow:'#5a4062' };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = v => v * v * (3 - 2 * v);
const rectOf = selector => document.querySelector(selector)?.getBoundingClientRect();
const inside = (p, box) => box && p.x >= box.x && p.y >= box.y && p.x <= box.x + box.w && p.y <= box.y + box.h;

export async function createIllustratedStage(canvas, options) {
  const { books, editions, resolveAsset, resolveSceneAsset } = options;
  const ids = Object.keys(books);
  const root = canvas.parentElement;
  // A canvas cannot change context type once WebGL was requested, including after loss.
  const surface = document.createElement('canvas');
  surface.id = 'illustrated-canvas';
  surface.className = 'room-canvas';
  surface.setAttribute('aria-hidden', 'true');
  const ctx = surface.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  canvas.after(surface);
  root.classList.add('is-illustrated');
  const listeners = new AbortController();
  const listen = (event, fn) => surface.addEventListener(event, fn, { signal:listeners.signal });
  let story = ids[0], browsed = story, featured, phase = 'shelf', index = 0;
  let titles = options.titles, progress = {}, collected = new Set(), reduced = false;
  let width, height, scale, frame, turn, drag, selection, zoomed, spotlight, clock, disposed = false;
  let hits = [], currentBox, operation = 0, previousCueTime, cuePlayed = false;
  const art = new Map(), badges = new Map(), pending = new Map();
  const keyFor = (id, n) => id + '/' + n;
  const getImage = (id, n) => art.get(keyFor(id,n));
  function load(id, n) {
    const key = keyFor(id,n);
    const path = books[id].pages[n]?.image;
    if (!path) return Promise.resolve(null);
    if (!pending.has(key)) pending.set(key, (async () => {
      const url = await (path.startsWith('immersive/') ? resolveSceneAsset(path) : resolveAsset(path));
      if (!url) return null;
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!disposed) { art.set(key, image); invalidate(); }
      return image;
    })().catch(() => { pending.delete(key); return null; }));
    return pending.get(key);
  }

  function box(x,y,w,h,r,fill,stroke) {
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,Math.max(0, r));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function lift(blur, y = 6) {
    ctx.shadowColor = '#1c0d07a1';
    ctx.shadowBlur = blur * scale;
    ctx.shadowOffsetY = y * scale;
  }
  function stripe(x,y,w,h,colors) {
    const blend = ctx.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((color,i) => blend.addColorStop(i / (colors.length - 1),color));
    return blend;
  }
  function badge(key,x,y,r,hit) {
    if (!badges.has(key)) badges.set(key, souvenirCanvas(key, 128));
    ctx.save();
    lift(5,3);
    ctx.drawImage(badges.get(key), x-r,y-r,r*2,r*2);
    ctx.restore();
    hits.push({ key:hit, x,y,r:Math.max(21,r) });
  }

  function cover(id,x,y,w,h,active) {
    const art = getImage(id,0);
    ctx.save();
    ctx.translate(x,y);
    const edge = Math.max(3,w*.029);
    lift(active ? 19 : 10);
    box(-edge,0,w+edge,h+edge,edge,dyes[id]);
    ctx.shadowColor = 'transparent';
    box(0,h-edge,w-edge*.4,edge*1.44,2,'#e1c399');
    box(0,0,w,h,edge,dyes[id],active?'#ffdd88':'#f3daaf94');
    box(edge*1.76,edge,w-edge*2.75,h-edge*2,2,'#ffefc9','#e9af63');
    const bx = edge*2.1, by = edge*1.39, bw = w-bx-edge*1.4, bh = h-by*2;
    if (art) {
      const factor = Math.max(bw/art.width,bh/art.height);
      const sw = bw/factor, sh = bh/factor;
      ctx.drawImage(art,(art.width-sw)/2,(art.height-sh)/2,sw,sh,bx,by,bw,bh);
    }
    box(0,0,edge*1.85,h,2,stripe(0,0,edge*1.85,0,['#10090059','#fff6df36','#180c0840']));
    const center = bx + bw/2;
    const title = titles[id] || books[id].title;
    const titleH = Math.min(h*.255, h*(title.length>12?.238:.172));
    const titleY = by + h*.045;
    box(bx+bw*.054,titleY,bw*.892,titleH,edge*.72,'#fff4d7ee','#b68448');
    box(bx+bw*.054+2,titleY+2,bw*.892-4,titleH-4,edge*.6,null,'#b68e5680');
    let lines = [title];
    if (title.length > 12 && title.includes(' ')) {
      const split = title.split(' ');
      const mid = Math.ceil(split.length/2);
      lines = [split.slice(0,mid).join(' '),split.slice(mid).join(' ')];
    }
    const size = w * (lines.length>1?.111:.146);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font = 'bold '+size+'px "Noto Serif SC", Georgia, serif';
    ctx.fillStyle = '#4c301f';
    lines.forEach((line,i) => ctx.fillText(line, center, titleY+titleH*.53 + (i-(lines.length-1)/2)*size*1.18,bw*.76));
    if (progress[id]) {
      box(bx,by+bh-4,bw*progress[id],4,2,'#ffd367');
    }
    ctx.restore();
  }

  function shelf() {
    const top = rectOf('.room-shelf-caption')?.bottom || height*.2;
    const end = rectOf('.room-shelf-row')?.top || height*.83;
    const room = Math.max(70,end-top-26);
    const narrow = width < 760 || height > width*1.08;
    const step = Math.min(narrow ? width*.56 : width*.177, room*.653);
    const w = step*.875, h = w*1.36, rail = top + room*.51 + h*.48;
    const boards = Math.min(width*1.05,step*5.4);
    ctx.save(); lift(19,12);
    box((width-boards)/2,rail,boards,Math.max(13,step*.156),5,
      stripe(0,rail,0,Math.max(13,step*.156),['#edbf81','#b37645','#704124','#945636','#4a271c']));
    ctx.restore();
    const mid = ids.indexOf(browsed);
    ids.forEach((id,i) => {
      const slot = narrow ? (i-mid+7)%5-2 : i-2;
      const active = (featured || browsed) === id;
      const x = width/2 + slot*step - w/2;
      const y = rail - h - (active ? Math.min(14,w*.066) : 0);
      if (x+w<0 || x>width) return;
      cover(id,x,y,w,h,active);
      hits.push({key:id,x,y,w,h});
    });
    const r = Math.min(21, (end-rail-step*.15)*.35);
    if (r >= 12) [...collected].forEach((id,i) =>
      badge(id,width/2+(i-(collected.size-1)/2)*r*2.55,rail+step*.15+r+6,r,'souvenir-'+id));
  }

  function layout() {
    const intro = phase === 'intro';
    const card = rectOf(intro ? '#intro' : '#story-card');
    const portrait = width < height*.9;
    const margin = Math.min(width*.05,36);
    const top = Math.max(rectOf('.room-bar')?.bottom || 0, intro?0:rectOf('#reading-progress')?.bottom || 0,50) + 14;
    const bottom = portrait && card?.top ? card.top-16 : intro ? height-32 : (rectOf('.room-transport')?.top || height-110)-16;
    const left = portrait ? margin : (card?.right || width*.34)+margin;
    const right = width - Math.max(margin, portrait?0:width*.048);
    const w = Math.max(50,right-left), h = Math.max(56,bottom-top);
    return {w,h,x:left,y:top};
  }
  function pointers(n=index) {
    const anchors = {...points[story]?.[n]};
    const keys = options.targetsFor?.(books[story].pages[n]) || [];
    keys.forEach((key,i) => { if(!anchors[key]) anchors[key]=[.33+.34*i,.53]; });
    return anchors;
  }
  function illustration(n, bounds, interactive) {
    const image = getImage(story,n) || getImage(story,0);
    if (!image) return;
    const pad = Math.min(bounds.h*.044, bounds.w*.031,18);
    const fit = Math.min((bounds.w-2*pad)/image.width,(bounds.h-2*pad)/image.height);
    const w = image.width*fit, h = image.height*fit;
    const x = bounds.x+(bounds.w-w)/2, y = bounds.y+(bounds.h-h)/2;
    const anchors = pointers(n);
    const [u,v] = anchors[selection] || [.5,.5];
    const factor = interactive && zoomed ? 1.59 : interactive && selection ? 1.18 : 1;
    const ox = x-clamp(u*factor-.5,0,factor-1)*w, oy=y-clamp(v*factor-.5,0,factor-1)*h;
    ctx.save(); lift(21,9);
    box(x-pad-3,y-pad-3,w+pad*2+6,h+pad*2+12,6,dyes[story]);
    ctx.shadowColor='transparent';
    box(x-pad,y-pad,w+2*pad,h+2*pad+4,4,'#c5a369');
    box(x-pad,y-pad,w+2*pad,h+2*pad,4,'#fff3cf');
    box(x-pad*.46,y-pad*.46,w+pad*.92,h+pad*.92,3,null,'#ad824c');
    box(x,y,w,h,2);
    ctx.clip();
    ctx.drawImage(image,ox,oy,w*factor,h*factor);
    if(interactive) {
      currentBox = {x,y,w,h};
      const r = clamp(Math.min(w,h)*.083,22,56);
      for(const [key,[px,py]] of Object.entries(anchors)) {
        const cx = ox+px*w*factor, cy = oy+py*h*factor;
        if(cx<x || cx>x+w || cy<y || cy>y+h) continue;
        hits.push({key,x:cx,y:cy,r});
        const focus = key === spotlight || key === selection;
        ctx.save(); lift(3,1);
        ctx.strokeStyle = '#fff7d6';ctx.lineWidth=focus?3:1.5;
        ctx.beginPath();ctx.arc(cx,cy,focus?r*.82:6,0,Math.PI*2);
        if(!focus) {ctx.fillStyle='#c5792bc4';ctx.fill();}
        ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
    // In the farm story the last souvenir belongs to the harvest on page six.
    const slot = story === 'stump' ? [1, 2, 3, 4, 6].indexOf(n) : n - 1;
    const pin = editions?.[story]?.pins?.[slot]?.id;
    if(interactive && pin && !collected.has(pin)) {
      const radius=clamp(Math.min(w,h)*.066,17,29);
      badge(pin,x+w-radius-9,y+h-radius-9,radius,'pin-'+pin);
    }
  }
  function paint() {
    frame = 0;
    if (disposed) return;
    width = surface.clientWidth; height = surface.clientHeight;
    if(!width || !height) return;
    scale = Math.min(devicePixelRatio||1,2);
    const w = Math.round(width*scale),h=Math.round(height*scale);
    if(surface.width!==w || surface.height!==h) { surface.width=w; surface.height=h; }
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,width,height);
    hits = []; currentBox=null;
    if(phase==='shelf') return shelf();
    const area = layout();
    if(phase==='intro') {
      const cw = Math.min(area.w*.87,area.h*.69);
      cover(story,area.x+(area.w-cw)/2,area.y+(area.h-cw*1.36)/2,cw,cw*1.36,true);
    } else if(turn) {
      const {from,to,p} = turn;
      const side = Math.sign(to-from);
      ctx.save();box(area.x-8,area.y-6,area.w+16,area.h+20,0);ctx.clip();
      ctx.translate(-side*p*(area.w+15),0);
      illustration(from,area,false);
      ctx.translate(side*(area.w+15),0);
      illustration(to,area,false);
      ctx.restore();
    } else illustration(index, area, true);
  }
  // Only sample on a playing narration frame. Switching displays after the
  // word, or resuming a hidden tab, must never produce a late sound effect.
  function tickNarrationCue(time) {
    if (!clock || phase !== 'open') return;
    const last = previousCueTime;
    previousCueTime = time;
    if (time < .18 && last > time + .18) cuePlayed = false;
    if (cuePlayed || time < clock.impact) return;
    cuePlayed = true;
    if (!reduced && last < clock.impact && time - last < .32) {
      clock.onImpact?.();
      pulse(clock.target);
    }
  }
  function invalidate() { if(!frame && !disposed) frame=requestAnimationFrame(paint); }
  function show(where) {
    phase=where;
    root.dataset.illustration=where;
    selection=spotlight=clock=turn=drag=null;
    zoomed=false;
    options.onHover?.(null);
    invalidate();
  }
  let timer;
  function pulse(key) {
    if(!hasTarget(key)) return false;
    clearTimeout(timer); spotlight=key;
    timer=setTimeout(()=>{ spotlight=null;invalidate(); },1150);
    invalidate();return true;
  }
  function hasTarget(key) { return phase==='open' && Object.hasOwn(pointers(),key); }
  function screenAnchor(key) {
    const spot = hits.find(h=>h.key===key);
    return spot ? {x:spot.x,y:spot.y-spot.r*.64} : null;
  }
  async function prepareOpening(n, notify) {
    const id=story;
    notify?.({step:'illustration',completed:1,total:3});
    const image = await load(id,n);
    if(disposed || id!==story) return false;
    notify?.({step:'ready',completed:3,total:3});
    return !!image;
  }
  async function selectEdition(id) {
    const ticket=++operation;
    story=browsed=id;
    await load(id,0);
    if(disposed || ticket!==operation) return false;
    show('intro');
    return true;
  }
  async function open(n) {
    const ticket=++operation;
    if (!await load(story,n) || disposed || operation!==ticket) return false;
    index=n;
    show('open');
    void load(story,n+1);
    return true;
  }
  function scrub(from,to,p) {
    turn={from,to,p};void load(story,to);invalidate();
  }
  async function settle(from,to,p,commit,opts={}) {
    const ticket=++operation;
    if (commit && !await load(story,to)) {turn=null;invalidate();return false;}
    if(ticket!==operation||disposed) return false;
    const end=commit?1:0;
    const start=performance.now();
    if(!reduced && !opts.reduced) {
      await new Promise(resolve=>{
        const move=now=>{
          const t=clamp((now-start)/Math.max(85,325*Math.abs(end-p)),0,1);
          if(t>=1 || disposed || operation!==ticket || reduced) return resolve();
          scrub(from,to,p+(end-p)*ease(t));
          requestAnimationFrame(move);
        };
        requestAnimationFrame(move);
      });
    }
    if(disposed||operation!==ticket) return false;
    turn=null;
    if(commit) { index=to;show('open');void load(story,to+1); }
    invalidate();return true;
  }
  function pick(point) {
    let best, score=1;
    for(const h of hits) {
      if(h.r) {
        const distance=Math.hypot(point.x-h.x,point.y-h.y)/h.r;
        if(distance<=score) {best=h.key;score=distance;}
      } else if(inside(point,h)) best=h.key;
    }
    return best;
  }
  function pointer(e) {
    const rect=surface.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  }
  listen('pointerdown',e=>{
    if(drag||e.button!==0)return;
    drag={...pointer(e),id:e.pointerId};
    surface.setPointerCapture(e.pointerId);
  });
  function clearHover() {
    options.onHover?.(null);options.onShelfHover?.(null);surface.style.cursor='';
  }
  listen('pointerleave',clearHover);
  listen('pointermove',e=>{
    const point=pointer(e);
    if(!drag) {
      const key=pick(point);
      surface.style.cursor=key?'pointer':'';
      const shelfBook=phase==='shelf'&&ids.includes(key);
      options.onShelfHover?.(shelfBook?key:null);
      options.onHover?.(shelfBook?null:key,e.clientX,e.clientY);
      return;
    }
    if(e.pointerId!==drag.id)return;
    const dx=point.x-drag.x,dy=point.y-drag.y;
    if(!drag.direction && phase==='open' && Math.abs(dx)>10 && Math.abs(dx)>Math.abs(dy)*1.25) {
      const direction=-Math.sign(dx);
      if(options.onDragBegin?.(direction)) drag.direction=direction;
    }
    if(drag.direction) {
      drag.fraction=clamp(-drag.direction*dx/(width*.44),0,1);
      options.onDragProgress?.(drag.fraction);
    }
  });
  function release(e) {
    if(!drag||drag.id!==e.pointerId)return;
    const held=drag,point=pointer(e),dx=point.x-held.x;
    drag=null;
    const released=e.type==='pointerup';
    if(held.direction) { options.onDragEnd?.(released && held.fraction>.31);return; }
    if(!released)return;
    if(phase==='shelf' && Math.abs(dx)>36) { options.onBrowseShelf?.(-Math.sign(dx));return; }
    if(Math.hypot(dx,point.y-held.y)>12)return;
    const key=pick(point);
    if(phase==='shelf' && ids.includes(key)) { clearHover();options.onPickEdition?.(key); }
    else if(key) options.onHit?.(key,{x:e.clientX,y:e.clientY});
    else if(phase==='open') {
      if(currentBox && inside(point,currentBox) && !zoomed && !selection &&
        Math.abs((point.x-currentBox.x)/currentBox.w-.5)>.42)
        options.onTurnEdge?.(point.x>currentBox.x+currentBox.w/2?1:-1);
      else options.onHit?.('background');
    }
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture']) listen(name,release);
  listen('wheel',e=>{
    if(phase!=='shelf')return;
    e.preventDefault();
    if(performance.now()-(surface.lastWheel||0)>235) {
      surface.lastWheel=performance.now();
      options.onBrowseShelf?.(Math.sign(e.deltaX||e.deltaY));
    }
  });
  const observer = new ResizeObserver(invalidate);
  for(const node of [surface,...root.querySelectorAll('#story-card,#intro,.room-shelf-row,.room-shelf-caption,.room-transport,.room-bar,#reading-progress')]) observer.observe(node);
  document.fonts.ready.then(invalidate);
  show('shelf');
  await Promise.all(ids.map(id=>load(id,0)));
  return {
    selectEdition,prepareOpening,open,scrub,settle,hasTarget,screenAnchor,pulse,
    turn:(a,b,opts)=>settle(a,b,0,true,opts),
    async close(){operation++;show('shelf');return true;},
    setReducedMotion(value){reduced=value;invalidate();},
    setBook(id,n){if(!books[id])return false;story=id;index=0;void load(id,n);invalidate();return true;},
    setResumePage(n){void load(story,n);},
    updateTitles(next){titles=next;invalidate();},
    setLocale(){invalidate();},
    setShelfHover(id){if(id!==featured){featured=id;invalidate();}},
    setShelfProgress(next){progress=next;invalidate();},
    browseEdition(id){if(books[id])browsed=id;invalidate();},
    setCollected(next){collected=new Set(next);invalidate();},
    playShelfSouvenir(id){return collected.has(id);},
    tickNarrationCue,
    setNarrationCue(next){clock=next;previousCueTime=undefined;cuePlayed=false;invalidate();},
    focus(key,opts={}){selection=key;zoomed=!!opts.close;pulse(key);invalidate();return Promise.resolve(true);},
    guideNarration(key){return pulse(key);},
    resetFocus(){selection=null;zoomed=false;invalidate();return Promise.resolve(true);},
    zoom(){zoomed=true;invalidate();},
    dispose(){
      disposed=true;operation++;observer.disconnect();listeners.abort();
      clearTimeout(timer);cancelAnimationFrame(frame);
      art.clear();pending.clear();badges.clear();
      surface.remove();root.classList.remove('is-illustrated');delete root.dataset.illustration;
    },
  };
}

