/* enhance.js — load AFTER app.js. Overrides/extends functions in app.js; no other file needs rewriting. */
const X = {stock:false, fav:false};
const AC = 'cat_autocrop';
const favs = () => LS.get('cat_fav', []);
const isFav = id => favs().includes(id);
function toggleFav(id){
  const f = favs(), i = f.indexOf(id);
  i > -1 ? f.splice(i,1) : f.push(id);
  LS.set('cat_fav', f); favCount();
  if(X.fav && currentPage === 'catalogue') renderCatalogue();
}
function favCount(){ const b = $('nav-fav'); if(b) b.textContent = '♥ ' + favs().filter(id => P.some(p => p.id === id)).length; }

/* ======= SMART CROP: finds the product against its background ======= */
function fitBox(x, y, bw, bh, W, H, ratio){ // expand box to ratio, keep inside image; returns fractions
  let w = bw, h = bh;
  if(ratio){
    w = Math.max(bw, bh * ratio); h = w / ratio;
    if(w > W){ w = W; h = Math.max(bh, w / ratio); }
    if(h > H){ h = H; w = Math.max(bw, h * ratio); }
    w = Math.min(w, W); h = Math.min(h, H);
  }
  const nx = Math.max(0, Math.min(W - w, x + bw / 2 - w / 2));
  const ny = Math.max(0, Math.min(H - h, y + bh / 2 - h / 2));
  return {x:nx / W, y:ny / H, w:w / W, h:h / H};
}
function smartBox(im, ratio){
  const W = im.width, H = im.height, s = Math.min(1, 180 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * s)), h = Math.max(8, Math.round(H * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(im, 0, 0, w, h);
  let d; try{ d = g.getImageData(0, 0, w, h).data; }catch(e){ return fitBox(0, 0, W, H, W, H, ratio); }
  // background colour = median of the border pixels
  const R = [], G = [], B = [];
  const edge = (x, y) => { const i = (y * w + x) * 4; R.push(d[i]); G.push(d[i+1]); B.push(d[i+2]); };
  for(let x = 0; x < w; x++){ edge(x,0); edge(x,1); edge(x,h-1); edge(x,h-2); }
  for(let y = 2; y < h - 2; y++){ edge(0,y); edge(1,y); edge(w-1,y); edge(w-2,y); }
  const med = a => [...a].sort((p,q) => p - q)[a.length >> 1];
  const br = med(R), bg = med(G), bb = med(B);
  let dev = 0; for(let i = 0; i < R.length; i++) dev += Math.abs(R[i]-br) + Math.abs(G[i]-bg) + Math.abs(B[i]-bb);
  dev /= R.length;
  const thr = Math.max(40, dev * 2.5 + 30); // noisier background -> stricter threshold
  const col = new Uint16Array(w), row = new Uint16Array(h);
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const i = (y * w + x) * 4;
    if(Math.abs(d[i]-br) + Math.abs(d[i+1]-bg) + Math.abs(d[i+2]-bb) > thr){ col[x]++; row[y]++; }
  }
  const cMin = Math.max(1, h * .012), rMin = Math.max(1, w * .012);
  let x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
  while(x0 < x1 && col[x0] < cMin) x0++;  while(x1 > x0 && col[x1] < cMin) x1--;
  while(y0 < y1 && row[y0] < rMin) y0++;  while(y1 > y0 && row[y1] < rMin) y1--;
  let bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if(bw * bh < w * h * .06){ x0 = w * .1; y0 = h * .1; bw = w * .8; bh = h * .8; } // nothing found
  const fx = W / w, fy = H / h, pad = .07;
  const px0 = Math.max(0, (x0 - bw * pad) * fx), py0 = Math.max(0, (y0 - bh * pad) * fy);
  const px1 = Math.min(W, (x0 + bw + bw * pad) * fx), py1 = Math.min(H, (y0 + bh + bh * pad) * fy);
  return fitBox(px0, py0, px1 - px0, py1 - py0, W, H, ratio);
}
async function autoCrop(src, ratio = .8){ // no dialog: detect + crop to 4:5
  const im = await loadImage(src); if(!im) return src;
  const b = smartBox(im, ratio), sw = b.w * im.width, sh = b.h * im.height, k = Math.min(1, 1200 / Math.max(sw, sh));
  const c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, b.x * im.width, b.y * im.height, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .88);
}

// Cropper dialog: same as before + "Smart" button, opens with the product pre-selected
cropImage = async function(src){
  const im = await loadImage(src); if(!im) return src;
  const cv = $('crop-cv'), cx = cv.getContext('2d');
  const sc = Math.min(Math.min(innerWidth*.82,580)/im.width, Math.min(innerHeight*.5,440)/im.height, 1);
  const CW = Math.round(im.width*sc), CH = Math.round(im.height*sc);
  cv.width = CW; cv.height = CH;
  let sel = {x:0,y:0,w:CW,h:CH}, drag = null, ratio = .8; const HS = 18;
  const bar = $('crop-ratio');
  if(!$('crop-smart')){
    const sb = document.createElement('button'); sb.type = 'button'; sb.id = 'crop-smart'; sb.className = 'smart-btn'; sb.textContent = '✨ Smart';
    bar.insertBefore(sb, bar.firstChild);
  }
  const mark = r => bar.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('active', (+b.dataset.r.split(':')[0] / (+b.dataset.r.split(':')[1] || Infinity) || 0) === r));
  const smart = () => { const b = smartBox(im, ratio); sel = {x:b.x*CW, y:b.y*CH, w:b.w*CW, h:b.h*CH}; };
  const fit = () => {
    if(!ratio){ sel = {x:0,y:0,w:CW,h:CH}; return; }
    let w = CW, h = w/ratio; if(h > CH){ h = CH; w = h*ratio; }
    sel = {x:(CW-w)/2, y:(CH-h)/2, w, h};
  };
  const corners = () => [[sel.x,sel.y],[sel.x+sel.w,sel.y],[sel.x,sel.y+sel.h],[sel.x+sel.w,sel.y+sel.h]];
  const draw = () => {
    cx.clearRect(0,0,CW,CH); cx.drawImage(im,0,0,CW,CH);
    cx.fillStyle = 'rgba(0,0,0,.55)'; cx.fillRect(0,0,CW,CH);
    cx.drawImage(im, sel.x/sc, sel.y/sc, sel.w/sc, sel.h/sc, sel.x, sel.y, sel.w, sel.h);
    cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.strokeRect(sel.x+1, sel.y+1, sel.w-2, sel.h-2);
    cx.lineWidth = 1; cx.strokeStyle = 'rgba(255,255,255,.45)';
    for(let i = 1; i < 3; i++){
      cx.beginPath(); cx.moveTo(sel.x+sel.w*i/3, sel.y); cx.lineTo(sel.x+sel.w*i/3, sel.y+sel.h); cx.stroke();
      cx.beginPath(); cx.moveTo(sel.x, sel.y+sel.h*i/3); cx.lineTo(sel.x+sel.w, sel.y+sel.h*i/3); cx.stroke();
    }
    cx.fillStyle = '#fff'; corners().forEach(c => cx.fillRect(c[0]-5, c[1]-5, 10, 10));
  };
  const pt = e => { const r = cv.getBoundingClientRect(); return [Math.max(0,Math.min(CW,(e.clientX-r.left)*CW/r.width)), Math.max(0,Math.min(CH,(e.clientY-r.top)*CH/r.height))]; };
  const stretch = (ax, ay, px, py) => {
    let dx = px-ax, dy = py-ay;
    if(ratio){
      if(Math.abs(dx)/ratio > Math.abs(dy)) dy = Math.sign(dy||1)*Math.abs(dx)/ratio; else dx = Math.sign(dx||1)*Math.abs(dy)*ratio;
      const k = Math.min(1, dx>0?(CW-ax)/dx:ax/-dx, dy>0?(CH-ay)/dy:ay/-dy); dx *= k; dy *= k;
    }
    sel = {x:Math.min(ax,ax+dx), y:Math.min(ay,ay+dy), w:Math.abs(dx), h:Math.abs(dy)};
  };
  cv.onpointerdown = e => {
    const [px,py] = pt(e); cv.setPointerCapture(e.pointerId);
    const cs = corners(), hit = cs.findIndex(c => Math.abs(c[0]-px) < HS && Math.abs(c[1]-py) < HS);
    if(hit > -1){ const o = cs[3-hit]; drag = {m:'size', ax:o[0], ay:o[1]}; }
    else if(px>sel.x && px<sel.x+sel.w && py>sel.y && py<sel.y+sel.h) drag = {m:'move', ox:px-sel.x, oy:py-sel.y};
    else drag = {m:'size', ax:px, ay:py};
  };
  cv.onpointermove = e => {
    if(!drag) return; const [px,py] = pt(e);
    if(drag.m === 'move') sel = {...sel, x:Math.max(0,Math.min(CW-sel.w,px-drag.ox)), y:Math.max(0,Math.min(CH-sel.h,py-drag.oy))};
    else stretch(drag.ax, drag.ay, px, py);
    draw();
  };
  cv.onpointerup = cv.onpointercancel = () => { drag = null; };
  bar.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    const [w,h] = b.dataset.r.split(':').map(Number); ratio = h ? w/h : 0; mark(ratio); ratio ? smart() : fit(); draw();
  });
  $('crop-smart').onclick = () => { smart(); draw(); toast('Product detected — adjust if needed'); };
  mark(ratio); smart(); draw();
  $('crop-modal').classList.add('open');
  return new Promise(res => {
    const done = v => { $('crop-modal').classList.remove('open'); document.removeEventListener('keydown', onKey); res(v); };
    const onKey = e => { if(e.key === 'Escape') done(null); };
    document.addEventListener('keydown', onKey);
    $('crop-cancel').onclick = () => done(null);
    $('crop-full').onclick = () => done(src);
    $('crop-ok').onclick = () => {
      if(sel.w < 12 || sel.h < 12){ toast('Select a larger area'); return; }
      const sw = sel.w/sc, sh = sel.h/sc, k = Math.min(1, 1200/Math.max(sw,sh));
      const o = document.createElement('canvas'); o.width = Math.round(sw*k); o.height = Math.round(sh*k);
      const g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,o.width,o.height);
      g.drawImage(im, sel.x/sc, sel.y/sc, sw, sh, 0, 0, o.width, o.height);
      done(o.toDataURL('image/jpeg', .88));
    };
  });
};

// Upload / paste: auto smart-crop when the toggle is on
addPhotoFiles = async function(files, crop){
  for(const f of files){
    if(formImgs.length >= 6){ toast('Up to 6 photos per product'); break; }
    try{
      let d = await shrink(f);
      if(LS.get(AC, true)) d = await autoCrop(d);
      else if(crop){ d = await cropImage(d); if(!d) continue; }
      formImgs.push(d);
    }catch(x){ toast('Could not read the image'); }
  }
  drawPhotos();
};
$('f-photos').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; await addPhotoFiles(fs, false); };
(function(){
  const l = document.createElement('label'); l.className = 'ac-toggle';
  l.innerHTML = '<input type="checkbox"/> ✨ Auto-crop new photos';
  const cb = l.firstChild; cb.checked = LS.get(AC, true); cb.onchange = () => LS.set(AC, cb.checked);
  $('photo-grid').before(l);
  $('f-desc').placeholder = 'Details. Put specs on their own lines as "Key: Value" (e.g. Capacity: 260 L, Warranty: 2 years) and they show as a table. Other lines show as highlights.';
})();

/* ======= PRODUCT PAGE ======= */
function parseDesc(d){
  const specs = [], notes = [];
  String(d || '').split('\n').forEach(l => {
    l = l.trim(); if(!l) return;
    const m = l.match(/^[-•*]?\s*([^:]{2,28}):\s*(.+)$/);
    if(m && !/^\/\//.test(m[2])) specs.push([m[1].trim(), m[2].trim()]); else notes.push(l.replace(/^[-•*]\s*/, ''));
  });
  return {specs, notes};
}
function lightbox(imgs, i){
  let o = $('lb'); if(!o){ o = document.createElement('div'); o.id = 'lb'; o.className = 'lb'; document.body.appendChild(o); }
  const n = imgs.length;
  const draw = () => { o.innerHTML = `<button class="lb-x">✕</button>${n>1?'<button class="lb-n lb-p">‹</button><button class="lb-n lb-nx">›</button>':''}<img src="${imgs[i]}" alt=""/>`; };
  const close = () => { o.classList.remove('open'); document.removeEventListener('keydown', key); };
  const key = e => { if(e.key==='Escape') close(); else if(e.key==='ArrowLeft'){ i=(i-1+n)%n; draw(); } else if(e.key==='ArrowRight'){ i=(i+1)%n; draw(); } };
  o.onclick = e => {
    if(e.target.closest('.lb-p')){ i = (i-1+n)%n; draw(); }
    else if(e.target.closest('.lb-nx')){ i = (i+1)%n; draw(); }
    else if(e.target.tagName !== 'IMG') close();
  };
  document.addEventListener('keydown', key); draw(); o.classList.add('open');
}
function shareFav(){
  const l = P.filter(p => isFav(p.id));
  const t = 'Hi, I am interested in these from ' + S.shopName + ':\n\n' + l.map((p,i) => `${i+1}. ${p.brand?p.brand+' ':''}${p.name} – ${priceTxt(p)}\n${prodLink(p)}`).join('\n\n');
  window.open('https://wa.me/' + (S.phone || '') + '?text=' + encodeURIComponent(t), '_blank');
}

renderProduct = async function(id){
  const p = P.find(x => x.id === id), box = $('product-content');
  if(!p){
    box.innerHTML = '<div class="empty-state">Product not found.<br/><button class="gd-act-primary" id="nf-back">Back to catalogue</button></div>';
    $('nf-back').onclick = () => showPage('catalogue'); return;
  }
  const imgs = await imgsOf(id), off = discount(p), save = off ? p.mrp - p.price : 0;
  const {specs, notes} = parseDesc(p.desc);
  const out = p.stock === 'Out of Stock', sCls = out ? 'out' : p.stock === 'Made to Order' ? 'mto' : 'in';
  const sHint = out ? 'Enquire to know when it is back' : p.stock === 'Made to Order' ? 'Ask us for the delivery time' : 'Ready to take home';
  const isNew = p.added && Date.now() - p.added < 14*864e5;
  const facts = [['Category',p.category],['Type',p.type],['Brand',p.brand],['Availability',p.stock||'In Stock']].filter(f => f[1]);
  const rel = P.filter(x => x.id !== id).map(x => ({x, s:(x.type && tk(x.type)===tk(p.type)?3:0)+(x.brand && tk(x.brand)===tk(p.brand)?2:0)+(x.category===p.category?1:0)}))
    .filter(o => o.s > 0).sort((a,b) => b.s - a.s).slice(0,4).map(o => o.x);
  box.innerHTML = `
  <div class="px-hero">
    <div class="px-gal">
      <div class="px-main" id="pd-main">${imgs[0]?`<img id="px-img" src="${imgs[0]}" alt="${esc(p.name)}"/>`:icon(p)}
        ${imgs.length>1?'<button class="px-arr l" data-d="-1">‹</button><button class="px-arr r" data-d="1">›</button>':''}
        ${imgs[0]?'<span class="px-zoom">🔍 Tap to zoom</span>':''}</div>
      ${imgs.length>1?`<div class="pd-thumbs">${imgs.map((s,i) => `<img src="${s}" data-i="${i}" class="${i===0?'on':''}" alt=""/>`).join('')}</div>`:''}
    </div>
    <div class="px-info">
      <div class="px-tags"><span class="gd-chip chip-cat">${esc(p.category)}</span>${p.type?`<span class="gd-chip">${esc(p.type)}</span>`:''}${isNew?'<span class="gd-chip chip-new">NEW</span>':''}</div>
      ${p.brand?`<div class="pd-brand">${esc(p.brand)}</div>`:''}
      <h1 class="px-name">${esc(p.name)}</h1>
      <div class="px-pricebox">
        <div class="pd-price-row"><span class="pd-price">${priceTxt(p)}</span>${off?`<span class="pd-mrp">${rs(p.mrp)}</span><span class="pd-off">${off}% OFF</span>`:''}</div>
        ${save?`<div class="px-save">You save ${rs(save)}</div>`:''}
        <div class="px-stock ${sCls}"><i></i><b>${esc(p.stock||'In Stock')}</b><small>${sHint}</small></div>
        ${admin?`<label class="px-adm">Stock status <select id="pd-stock" class="field">${STOCK.map(s => `<option ${p.stock===s?'selected':''}>${s}</option>`).join('')}</select></label>`:''}
      </div>
      <div class="gd-action-row">
        ${S.phone?'<button class="gd-act-primary" id="pd-enq">💬 Enquire on WhatsApp</button>':''}
        <button class="gd-act-icon wa-btn" id="pd-share">Share</button>
        <button class="gd-act-icon px-favbtn ${isFav(id)?'on':''}" id="pd-fav">${isFav(id)?'♥ Shortlisted':'♡ Shortlist'}</button>
        <button class="gd-act-icon" id="pd-copy">Copy link</button>
        ${admin?'<button class="gd-act-icon" id="pd-edit">✏️ Edit</button><button class="gd-act-icon" id="pd-dup">⧉ Duplicate</button><button class="gd-act-icon danger" id="pd-del">🗑 Delete</button>':''}
      </div>
      <div class="px-facts">${facts.map(f => `<div><span>${f[0]}</span><b>${esc(f[1])}</b></div>`).join('')}</div>
    </div>
  </div>
  ${specs.length?`<div class="gd-card px-card"><div class="gd-card-title">SPECIFICATIONS</div><table class="px-specs">${specs.map(s => `<tr><th>${esc(s[0])}</th><td>${esc(s[1])}</td></tr>`).join('')}</table></div>`:''}
  ${notes.length?`<div class="gd-card px-card"><div class="gd-card-title">${specs.length?'HIGHLIGHTS':'DETAILS'}</div><ul class="px-notes">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`:''}
  ${!specs.length && !notes.length?'<div class="gd-card px-card"><div class="gd-card-title">DETAILS</div><div class="pd-desc">No further details.</div></div>':''}
  ${rel.length?'<div class="dash-section-title" style="margin-top:1.4rem">YOU MAY ALSO LIKE</div><div class="product-grid" id="px-rel"></div>':''}
  <div class="px-sticky"><div><b>${priceTxt(p)}</b><small>${esc(p.stock||'In Stock')}</small></div>${S.phone?'<button class="gd-act-primary" id="pd-enq2">Enquire</button>':'<button class="gd-act-primary" id="pd-share2">Share</button>'}</div>`;

  // gallery
  let cur = 0;
  const show = i => {
    cur = (i + imgs.length) % imgs.length; $('px-img').src = imgs[cur];
    document.querySelectorAll('.pd-thumbs img').forEach((t,k) => t.classList.toggle('on', k === cur));
  };
  document.querySelectorAll('.pd-thumbs img').forEach(t => t.onclick = () => show(+t.dataset.i));
  document.querySelectorAll('.px-arr').forEach(b => b.onclick = e => { e.stopPropagation(); show(cur + +b.dataset.d); });
  if(imgs[0]) $('pd-main').onclick = e => { if(!e.target.closest('.px-arr')) lightbox(imgs, cur); };

  // actions
  const bn = p.brand ? p.brand + ' ' : '';
  const enq = () => window.open('https://wa.me/' + S.phone + '?text=' + encodeURIComponent(`Hi, I am interested in ${bn}${p.name}${p.price>0?' ('+rs(p.price)+')':''}.\n${prodLink(p)}`), '_blank');
  if(S.phone){ $('pd-enq').onclick = enq; $('pd-enq2').onclick = enq; }
  $('pd-share').onclick = () => shareProduct(p);
  if($('pd-share2')) $('pd-share2').onclick = () => shareProduct(p);
  $('pd-fav').onclick = () => { toggleFav(id); const on = isFav(id); $('pd-fav').classList.toggle('on', on); $('pd-fav').textContent = on ? '♥ Shortlisted' : '♡ Shortlist'; toast(on ? 'Added to shortlist' : 'Removed from shortlist'); };
  $('pd-copy').onclick = async () => { try{ await navigator.clipboard.writeText(prodLink(p)); toast('Link copied'); }catch(e){ prompt('Copy this link:', prodLink(p)); } };
  if(admin){
    $('pd-edit').onclick = () => openForm(p);
    $('pd-stock').onchange = e => { p.stock = e.target.value; saveP(); toast('Stock updated'); renderProduct(id); };
    $('pd-dup').onclick = async () => {
      const nid = 'p' + Date.now().toString(36), c = {...p, id:nid, name:p.name + ' (copy)', added:Date.now()};
      P.unshift(c); saveP(); const im = await imgsOf(id); await idbPut(nid, im); imgCache[nid] = [...im];
      updateShell(); toast('Duplicated — edit the copy'); location.hash = 'p-' + nid;
    };
    $('pd-del').onclick = async () => {
      if(!confirm(`Delete "${p.name}"?`)) return;
      P = P.filter(x => x.id !== id); saveP(); await idbDel(id); delete imgCache[id];
      updateShell(); toast('Product deleted'); showPage('catalogue');
    };
  }
  if(rel.length){ const g = $('px-rel'); rel.forEach((x,i) => g.appendChild(productCard(x,i))); hydrate(g); }
};

/* ======= CARDS: shortlist heart ======= */
const _card = productCard;
productCard = function(p, i){
  const el = _card(p, i), b = document.createElement('button');
  const paint = () => { const on = isFav(p.id); b.className = 'fav-btn' + (on ? ' on' : ''); b.textContent = on ? '♥' : '♡'; };
  b.setAttribute('aria-label', 'Shortlist'); paint();
  b.onclick = e => { e.stopPropagation(); toggleFav(p.id); paint(); };
  el.querySelector('.pc-img-wrap').appendChild(b);
  return el;
};

/* ======= CATALOGUE: extra filters + sort ======= */
const _fill = fillGrid;
fillGrid = function(grid, list, empty){
  if(grid.id === 'product-grid'){
    if(X.stock) list = list.filter(p => p.stock !== 'Out of Stock');
    if(X.fav) list = list.filter(p => isFav(p.id));
    if(fSort === 'off') list = [...list].sort((a,b) => discount(b) - discount(a));
    $('result-count').textContent = list.length + (list.length === 1 ? ' product' : ' products');
    $('fav-share').style.display = X.fav && list.length ? '' : 'none';
    if(X.fav && !list.length) empty = 'Your shortlist is empty. Tap ♡ on any product to save it here.';
  }
  _fill(grid, list, empty);
};
function syncChips(){ $('x-stock').classList.toggle('active', X.stock); $('x-fav').classList.toggle('active', X.fav); }
(function(){
  const sp = $('sort-pills');
  const dp = document.createElement('button'); dp.className = 'pill'; dp.dataset.sort = 'off'; dp.textContent = 'Biggest discount';
  dp.onclick = () => { sp.querySelectorAll('.pill').forEach(x => x.classList.remove('active')); dp.classList.add('active'); fSort = 'off'; renderCatalogue(); };
  sp.appendChild(dp);
  const xf = document.createElement('div'); xf.className = 'sort-pills';
  xf.innerHTML = '<button class="pill" id="x-stock">✓ In stock only</button><button class="pill" id="x-fav">♥ Shortlist</button>';
  sp.after(xf);
  $('x-stock').onclick = () => { X.stock = !X.stock; syncChips(); renderCatalogue(); };
  $('x-fav').onclick = () => { X.fav = !X.fav; syncChips(); renderCatalogue(); };
  const sb = document.createElement('button'); sb.className = 'link-btn'; sb.id = 'fav-share'; sb.style.display = 'none';
  sb.textContent = 'Send shortlist on WhatsApp'; sb.onclick = shareFav; $('clear-filters').before(sb);
  $('clear-filters').addEventListener('click', () => { X.stock = X.fav = false; if(fSort === 'off'){ fSort = 'added'; sp.querySelectorAll('.pill').forEach(x => x.classList.toggle('active', x.dataset.sort === 'added')); } syncChips(); renderCatalogue(); });
  const nf = document.createElement('button'); nf.className = 'nav-pill'; nf.id = 'nav-fav'; nf.title = 'Your shortlist';
  nf.onclick = () => { X.fav = true; syncChips(); showPage('catalogue'); };
  $('nav-dark').before(nf); favCount();
})();

// keep the shortlist counter fresh whenever the shell refreshes (login, import, delete...)
const _shell = updateShell;
updateShell = function(){ _shell(); favCount(); };
favCount();