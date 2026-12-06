// ======= CONFIG (edit these lists if you want different categories) =======
const CATS  = ['Furniture', 'Electronics', 'Vessels'];
const CAT_ICON = {Furniture:'🛋️', Electronics:'📺', Vessels:'🍲'};
// Suggestions shown while typing a product type (you can still type anything new)
const TYPE_HINTS = {
  Furniture: ['Sofa','Bed','Wardrobe','Dining Table','Chair','Study Table','TV Unit','Shoe Rack','Dressing Table'],
  Electronics: ['Refrigerator','Washing Machine','Television','Air Conditioner','Microwave Oven','Mixer Grinder','Water Heater','Fan'],
  Vessels: ['Pressure Cooker','Kadai','Tawa','Cookware Set','Dinner Set','Water Bottle','Casserole','Idli Maker']
};
const STOCK = ['In Stock', 'Made to Order', 'Out of Stock'];
const DEF = {
  shopName: 'Our Showroom',
  tagline: 'Furniture, electronics & vessels',
  phone: '', siteUrl: '',
  accent: '#7a4a24', gridSize: 'medium',
  password: 'admin123'
};
const ACCENTS = [
  {name:'Walnut', hex:'#7a4a24'}, {name:'Navy', hex:'#123458'},
  {name:'Forest', hex:'#1b5e20'}, {name:'Crimson', hex:'#7f0000'},
  {name:'Plum', hex:'#4a148c'}, {name:'Teal', hex:'#006064'},
  {name:'Slate', hex:'#37474f'}, {name:'Rust', hex:'#bf360c'}
];
const GRID_SIZES = {small:'170px', medium:'220px', large:'270px'};
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

// ======= STORAGE =======
const LS = {
  get:(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v===null||v===undefined?d:v}catch(e){return d}},
  set:(k,v)=>localStorage.setItem(k,JSON.stringify(v))
};
let P = [];
let S = {...DEF};
let imgCache = {};
let admin = sessionStorage.getItem('cat_admin') === '1';
let usingFile = false;
let fileData = null;   // last hosted catalogue-data.json (used as a photo fallback)
let fileErr = '';      // why the hosted catalogue-data.json could not be used (shown to admin)

// ---- IndexedDB for photos ----
let _db = null;
function openDB(){
  return new Promise((res,rej)=>{
    if(_db) return res(_db);
    const r = indexedDB.open('cat_imgs',1);
    r.onupgradeneeded = e => e.target.result.createObjectStore('imgs');
    r.onsuccess = e => {_db=e.target.result;res(_db)};
    r.onerror = () => rej(r.error);
  });
}
const idbPut = (id,arr)=>openDB().then(db=>new Promise((res,rej)=>{const t=db.transaction('imgs','readwrite');t.objectStore('imgs').put(arr,id);t.oncomplete=res;t.onerror=()=>rej(t.error)}));
const idbGet = id=>openDB().then(db=>new Promise((res,rej)=>{const q=db.transaction('imgs').objectStore('imgs').get(id);q.onsuccess=()=>res(q.result||[]);q.onerror=()=>rej(q.error)}));
const idbDel = id=>openDB().then(db=>new Promise(res=>{const t=db.transaction('imgs','readwrite');t.objectStore('imgs').delete(id);t.oncomplete=res}));
const idbClear = ()=>openDB().then(db=>new Promise(res=>{const t=db.transaction('imgs','readwrite');t.objectStore('imgs').clear();t.oncomplete=res}));

async function imgsOf(id){
  if(imgCache[id]) return imgCache[id];
  let a = [];
  try{ a = await idbGet(id); }catch(e){}
  imgCache[id] = a;
  return a;
}
const saveP = ()=>LS.set('cat_products',P);
const saveS = ()=>LS.set('cat_settings',S);

// Old catalogues: "Home Appliances" becomes "Electronics", "own make" flag is dropped
function normalize(list){
  list.forEach(p=>{
    if(p.category==='Home Appliances') p.category = 'Electronics';
    if(!CATS.includes(p.category)) p.category = CATS[0];
    p.brand = (p.brand||'').trim();
    delete p.own;
  });
  return list;
}

// ======= BOOT =======
async function boot(){
  const localP  = LS.get('cat_products',null);
  const localAt = +localStorage.getItem('cat_updated') || 0;
  S = {...DEF, ...LS.get('cat_settings',{})};
  P = localP || [];
  imgCache = {}; usingFile = false; fileData = null; fileErr = '';
  let file = null;
  if(location.protocol === 'file:') fileErr = 'Opened from your computer (file://). Customers need the hosted web link; the hosted catalogue-data.json cannot be read this way.';
  else try{
    const r = await fetch('catalogue-data.json?t='+Date.now(),{cache:'no-store'});
    if(r.ok) file = await r.json();
    else fileErr = 'catalogue-data.json was not found on your hosting (error ' + r.status + '). Upload it next to index.html.';
  }catch(e){ fileErr = 'catalogue-data.json could not be loaded or is not valid/complete (' + e.message + '). Re-export and upload it again; if it is very large, use fewer or smaller photos.'; }
  if(file && !Array.isArray(file.products)) fileErr = 'catalogue-data.json has no products list. Re-export it from Settings.';
  if(file && Array.isArray(file.products)){
    fileData = file;
    const fileAt = Date.parse(file.exportedAt) || 0;
    // data imported/edited on THIS device after the hosted file was made wins
    const localIsNewer = localP && localP.length && localAt > fileAt;
    if(!admin && !localIsNewer){
      P = file.products; imgCache = file.imgs || {};
      S = {...S, ...file.settings, password: S.password};
      usingFile = true;
    } else if(admin && (!localP || !localP.length)){
      P = file.products; S = {...S, ...file.settings, password: S.password};
      normalize(P); saveP(); saveS();
      localStorage.setItem('cat_updated', fileAt);
      for(const [id,arr] of Object.entries(file.imgs||{})) await idbPut(id,arr);
    }
  }
  normalize(P);
}

// ======= THEME =======
const hexToRgb = h=>({r:parseInt(h.slice(1,3),16),g:parseInt(h.slice(3,5),16),b:parseInt(h.slice(5,7),16)});
const rgbToHex = (r,g,b)=>'#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
function mixWith(hex,ratio,t=[255,255,255]){const {r,g,b}=hexToRgb(hex);return rgbToHex(r+(t[0]-r)*ratio,g+(t[1]-g)*ratio,b+(t[2]-b)*ratio)}
function darken(hex,ratio){const {r,g,b}=hexToRgb(hex);return rgbToHex(r*(1-ratio),g*(1-ratio),b*(1-ratio))}
const isDark = ()=>LS.get('cat_dark',false);
function applyTheme(){
  const hex = S.accent, dark = isDark(), root = document.documentElement.style;
  document.documentElement.setAttribute('data-theme', dark?'dark':'light');
  root.setProperty('--accent', hex);
  root.setProperty('--accent-d', darken(hex,.25));
  root.setProperty('--accent-soft', mixWith(hex, dark?.78:.9, dark?[13,27,42]:[255,255,255]));
  if(dark){
    root.setProperty('--bg', mixWith(hex,.88,[13,27,42]));
    root.setProperty('--surface', mixWith(hex,.72,[13,27,42]));
    root.setProperty('--surface2', mixWith(hex,.6,[13,27,42]));
    root.setProperty('--text', mixWith(hex,.85,[255,255,255]));
    root.setProperty('--text-dim', mixWith(hex,.45,[200,220,240]));
    root.setProperty('--border', mixWith(hex,.5,[30,64,112]));
  } else {
    root.setProperty('--bg', mixWith(hex,.93));
    root.setProperty('--surface', mixWith(hex,.97));
    root.setProperty('--surface2', mixWith(hex,.82));
    root.setProperty('--text', darken(hex,.1));
    root.setProperty('--text-dim', mixWith(hex,.3,[120,160,200]));
    root.setProperty('--border', mixWith(hex,.65));
  }
  root.setProperty('--card-w', GRID_SIZES[S.gridSize] || '220px');
  $('nav-dark').textContent = dark ? '☀️' : '🌙';
}

// ======= HELPERS =======
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rs = n => '₹' + Number(n||0).toLocaleString('en-IN');
const priceTxt = p => p.price>0 ? rs(p.price) : 'Price on request';
const tk = s => String(s||'').trim().toLowerCase();
const prodLink = p => ((S.siteUrl || location.href.split('#')[0]).split('#')[0]) + '#p-' + p.id;
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),2800)}
function discount(p){return p.mrp && p.mrp>p.price ? Math.round((p.mrp-p.price)/p.mrp*100) : 0}
const icon = p => CAT_ICON[p.category] || '🛋️';

// Unique values (case-insensitive) of a field with counts
function facets(list, field){
  const m = new Map();
  list.forEach(p=>{
    const v = String(p[field]||'').trim(); if(!v) return;
    const k = v.toLowerCase(), e = m.get(k) || {k, label:v, n:0};
    e.n++; m.set(k,e);
  });
  return [...m.values()].sort((a,b)=>a.label.localeCompare(b.label));
}

function productCard(p,i){
  const el = document.createElement('article');
  const out = p.stock==='Out of Stock', off = discount(p);
  el.className = 'pcard' + (out?' is-out':'');
  el.style.animationDelay = Math.min(i,12)*30+'ms';
  const stockCls = out ? 'out' : p.stock==='Made to Order' ? 'mto' : 'in';
  el.innerHTML = `
    <div class="pc-img-wrap"><div class="pc-ph">${icon(p)}</div>
      <img class="pc-img" data-pid="${p.id}" src="${BLANK}" alt="${esc(p.name)}" loading="lazy"/>
      ${p.type?`<span class="pc-type">${esc(p.type)}</span>`:''}
      ${off?`<span class="pc-off">${off}% off</span>`:''}
      ${out?'<span class="pc-sold">Out of stock</span>':''}
    </div>
    <div class="pc-body">
      ${p.brand?`<div class="pc-brand">${esc(p.brand)}</div>`:`<div class="pc-brand pc-brand-none">${esc(p.category)}</div>`}
      <h3 class="pc-name">${esc(p.name)}</h3>
      <div class="pc-price-row"><span class="pc-price">${priceTxt(p)}</span>${off?`<s class="pc-mrp">${rs(p.mrp)}</s>`:''}</div>
      <div class="pc-foot">
        <span class="pc-stock ${stockCls}"><i></i>${esc(p.stock||'In Stock')}</span>
        <span class="pc-view">View details</span>
      </div>
    </div>`;
  el.tabIndex = 0;
  el.onclick = () => { location.hash = 'p-' + p.id; };
  el.onkeydown = e => { if(e.key==='Enter') el.click(); };
  return el;
}
function hydrate(container){
  container.querySelectorAll('img[data-pid]').forEach(img=>{
    imgsOf(img.dataset.pid).then(a=>{
      if(a && a[0]) img.src = a[0]; else img.style.opacity = 0;
    });
  });
}
function fillGrid(grid, list, emptyHtml){
  grid.innerHTML = '';
  if(!list.length){ grid.innerHTML = `<div class="empty-state">${emptyHtml}</div>`; return; }
  list.forEach((p,i)=>grid.appendChild(productCard(p,i)));
  hydrate(grid);
}

// ======= NAV =======
let currentPage = 'home', editId = null;
function showPage(page, extra){
  if((page==='form'||page==='settings') && !admin){ openLogin(); return; }
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active-page'));
  $('page-'+page).classList.add('active-page');
  currentPage = page;
  if(page !== 'product' && location.hash) history.replaceState(null,'',location.pathname+location.search);

  const bc = $('navbar-breadcrumb');
  const crumb = (last)=>{
    bc.innerHTML = `<span class="bc-item" data-bc="catalogue">Catalogue</span><span class="bc-sep">›</span><span class="bc-item active">${esc(last)}</span>`;
    bc.querySelector('[data-bc]').onclick = ()=>showPage('catalogue');
  };
  if(page==='product'){ const p=P.find(x=>x.id===extra); crumb(p?p.name:'Product'); }
  else if(page==='form'){ crumb(extra?'Edit Product':'Add Product'); }
  else {
    const labels = {home:'Home',catalogue:'Catalogue',settings:'Settings'};
    bc.innerHTML = `<span class="bc-item active">${labels[page]}</span>`;
  }
  const navKey = page==='product' ? 'catalogue' : page==='form' ? 'add' : page;
  document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active', b.dataset.page===navKey));

  if(page==='home') renderHome();
  if(page==='catalogue') renderCatalogue();
  if(page==='product') renderProduct(extra);
  if(page==='form') setupForm(extra);
  if(page==='settings') renderSettings();
  window.scrollTo(0,0);
}
document.querySelectorAll('.nav-item[data-page]').forEach(b=>{
  b.onclick = ()=>{ if(b.dataset.page==='add') openForm(null); else showPage(b.dataset.page); };
});
addEventListener('hashchange',()=>{
  const h = location.hash.slice(1);
  if(h.startsWith('p-')) showPage('product', h.slice(2));
});

// ======= SHELL =======
function updateShell(){
  const name = S.shopName || 'Our Showroom';
  const words = name.toUpperCase().split(' ');
  const mid = Math.ceil(words.length/2);
  $('sb-logo').innerHTML = words.length>1 ? esc(words.slice(0,mid).join(' '))+'<br/>'+esc(words.slice(mid).join(' ')) : esc(name.toUpperCase());
  document.title = name + ' — Catalogue';
  $('sb-count').textContent = P.length;
  $('sb-brands').textContent = facets(P,'brand').length;
  document.body.classList.toggle('admin', admin);
  $('nav-auth-label').textContent = admin ? 'Logout' : 'Admin Login';
  document.querySelector('#nav-auth .nav-icon').textContent = admin ? '🚪' : '🔐';
}

// ======= HOME =======
function renderHome(){
  $('h-title').textContent = S.shopName;
  $('h-tagline').textContent = S.tagline;
  $('h-wa').style.display = S.phone ? '' : 'none';
  const tiles = [`<div class="stat-tile"><div class="stat-val">${P.length}</div><div class="stat-lbl">All products</div></div>`]
    .concat(CATS.map(c=>`<button class="stat-tile tile-link" data-cat="${esc(c)}"><div class="stat-val">${P.filter(p=>p.category===c).length}</div><div class="stat-lbl">${icon({category:c})} ${esc(c)}</div></button>`));
  $('stat-grid').innerHTML = tiles.join('');
  $('stat-grid').querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{ fCat=b.dataset.cat; fType='all'; fBrand='all'; showPage('catalogue'); });
  const sorted = [...P].sort((a,b)=>(b.added||0)-(a.added||0));
  const addBtn = admin ? '<br/><button class="gd-act-primary" id="empty-add">+ Add your first product</button>' : '';
  fillGrid($('home-new'), sorted.slice(0,8), 'Products will appear here soon.'+addBtn);
  const eb = $('empty-add'); if(eb) eb.onclick = ()=>openForm(null);
}
$('h-browse').onclick = ()=>{ fCat='all'; fType='all'; fBrand='all'; showPage('catalogue'); };
$('h-wa').onclick = ()=>window.open('https://wa.me/'+S.phone+'?text='+encodeURIComponent('Hi, I would like to know more about your products.'),'_blank');

// ======= CATALOGUE (category → type → brand filters) =======
let fCat = 'all', fType = 'all', fBrand = 'all', fSort = 'added', fQuery = '';
function chips(el, items, cur, pick){
  el.innerHTML = items.map(i=>`<button class="chip ${i.k===cur?'active':''}" data-k="${esc(i.k)}">${esc(i.label)}${i.n!=null?`<em>${i.n}</em>`:''}</button>`).join('');
  el.querySelectorAll('.chip').forEach(b=>b.onclick=()=>pick(b.dataset.k));
}
function renderCatalogue(){
  const inCat = fCat==='all' ? P : P.filter(p=>p.category===fCat);
  // drop selections that no longer exist
  if(fType!=='all' && !facets(inCat,'type').some(f=>f.k===fType)) fType='all';
  if(fBrand!=='all' && !facets(inCat,'brand').some(f=>f.k===fBrand)) fBrand='all';

  // Category row
  chips($('f-cats'),
    [{k:'all',label:'All',n:P.length}, ...CATS.map(c=>({k:c,label:c,n:P.filter(p=>p.category===c).length}))],
    fCat, k=>{ fCat=k; fType='all'; fBrand='all'; renderCatalogue(); });
  // Type row: counts respect the chosen brand
  const typeF = facets(fBrand==='all' ? inCat : inCat.filter(p=>tk(p.brand)===fBrand), 'type');
  $('row-type').style.display = typeF.length ? '' : 'none';
  chips($('f-types'), [{k:'all',label:'All types'}, ...typeF], fType, k=>{ fType=k; renderCatalogue(); });
  // Brand row: counts respect the chosen type
  const brandF = facets(fType==='all' ? inCat : inCat.filter(p=>tk(p.type)===fType), 'brand');
  $('row-brand').style.display = brandF.length ? '' : 'none';
  chips($('f-brands'), [{k:'all',label:'All brands'}, ...brandF], fBrand, k=>{ fBrand=k; renderCatalogue(); });

  let list = inCat.filter(p=>(fType==='all'||tk(p.type)===fType) && (fBrand==='all'||tk(p.brand)===fBrand));
  if(fQuery){ const q=fQuery.toLowerCase(); list = list.filter(p=>[p.name,p.brand,p.type,p.desc].join(' ').toLowerCase().includes(q)); }
  if(fSort==='low') list.sort((a,b)=>a.price-b.price);
  else if(fSort==='high') list.sort((a,b)=>b.price-a.price);
  else if(fSort==='name') list.sort((a,b)=>a.name.localeCompare(b.name));
  else list.sort((a,b)=>(b.added||0)-(a.added||0));

  const filtered = fCat!=='all' || fType!=='all' || fBrand!=='all' || fQuery;
  $('result-count').textContent = list.length + (list.length===1 ? ' product' : ' products');
  $('clear-filters').style.display = filtered ? '' : 'none';
  const addBtn = admin ? '<br/><button class="gd-act-primary" id="empty-add2">+ Add product</button>' : '';
  fillGrid($('product-grid'), list, P.length ? 'No products match these filters. Try clearing one.' : 'Catalogue coming soon.'+addBtn);
  const eb = $('empty-add2'); if(eb) eb.onclick = ()=>openForm(null);
}
$('clear-filters').onclick = ()=>{ fCat='all'; fType='all'; fBrand='all'; fQuery=''; $('cat-search').value=''; renderCatalogue(); };
document.querySelectorAll('#sort-pills .pill').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('#sort-pills .pill').forEach(x=>x.classList.remove('active'));
  b.classList.add('active'); fSort=b.dataset.sort; renderCatalogue();
});
$('cat-search').oninput = e=>{ fQuery=e.target.value.trim(); renderCatalogue(); };

// ======= PRODUCT PAGE =======
async function renderProduct(id){
  const p = P.find(x=>x.id===id);
  const box = $('product-content');
  if(!p){
    box.innerHTML = '<div class="empty-state">Product not found.<br/><button class="gd-act-primary" id="nf-back">Back to catalogue</button></div>';
    $('nf-back').onclick = ()=>showPage('catalogue'); return;
  }
  const imgs = await imgsOf(id);
  const off = discount(p);
  box.innerHTML = `
    <div class="pd-hero">
      <div class="pd-gallery">
        <div class="pd-main" id="pd-main">${imgs[0]?`<img src="${imgs[0]}" alt="${esc(p.name)}"/>`:icon(p)}</div>
        ${imgs.length>1?`<div class="pd-thumbs">${imgs.map((s,i)=>`<img src="${s}" data-i="${i}" class="${i===0?'on':''}" alt=""/>`).join('')}</div>`:''}
      </div>
      <div class="pd-info">
        <div class="gd-meta-row">
          <span class="gd-chip chip-cat">${esc(p.category)}</span>
          ${p.type?`<span class="gd-chip">${esc(p.type)}</span>`:''}
          <span class="gd-chip ${p.stock==='Out of Stock'?'chip-out':''}">${esc(p.stock||'In Stock')}</span>
        </div>
        ${p.brand?`<div class="pd-brand">${esc(p.brand)}</div>`:''}
        <div class="pd-name">${esc(p.name)}</div>
        <div class="pd-price-row">
          <span class="pd-price">${priceTxt(p)}</span>
          ${off?`<span class="pd-mrp">${rs(p.mrp)}</span><span class="pd-off">${off}% OFF</span>`:''}
        </div>
        <div class="gd-action-row">
          <button class="gd-act-icon wa-btn" id="pd-share">Share on WhatsApp</button>
          ${S.phone?'<button class="gd-act-primary" id="pd-enq">Enquire</button>':''}
          <button class="gd-act-icon" id="pd-copy">Copy link</button>
          ${admin?'<button class="gd-act-icon" id="pd-edit">✏️ Edit</button><button class="gd-act-icon danger" id="pd-del">🗑 Delete</button>':''}
        </div>
      </div>
    </div>
    <div class="gd-card">
      <div class="gd-card-title">DETAILS</div>
      <div class="pd-desc">${p.desc?esc(p.desc):'No further details.'}</div>
    </div>`;
  document.querySelectorAll('.pd-thumbs img').forEach(t=>t.onclick=()=>{
    $('pd-main').innerHTML = `<img src="${imgs[+t.dataset.i]}" alt=""/>`;
    document.querySelectorAll('.pd-thumbs img').forEach(x=>x.classList.toggle('on',x===t));
  });
  $('pd-share').onclick = ()=>shareProduct(p);
  $('pd-copy').onclick = async()=>{
    try{await navigator.clipboard.writeText(prodLink(p));toast('Link copied')}catch(e){prompt('Copy this link:',prodLink(p))}
  };
  const bn = p.brand ? p.brand+' ' : '';
  if(S.phone) $('pd-enq').onclick = ()=>window.open('https://wa.me/'+S.phone+'?text='+encodeURIComponent(`Hi, I am interested in ${bn}${p.name}${p.price>0?' ('+rs(p.price)+')':''}.\n${prodLink(p)}`),'_blank');
  if(admin){
    $('pd-edit').onclick = ()=>openForm(p);
    $('pd-del').onclick = async()=>{
      if(!confirm(`Delete "${p.name}"?`)) return;
      P = P.filter(x=>x.id!==id); saveP(); await idbDel(id); delete imgCache[id];
      updateShell(); toast('Product deleted'); showPage('catalogue');
    };
  }
}

// ======= WHATSAPP SHARE CARD =======
function loadImage(src){return new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src})}
async function makeCard(p, src){
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d');
  g.fillStyle='#faf7f2';g.fillRect(0,0,W,H);
  if(src){
    const im=await loadImage(src);
    if(im){g.fillStyle='#fff';g.fillRect(0,0,W,960);const s=Math.min(W/im.width,960/im.height)*.92,w=im.width*s,h=im.height*s;
      g.save();g.beginPath();g.rect(0,0,W,960);g.clip();g.drawImage(im,(W-w)/2,(960-h)/2,w,h);g.restore();}
  } else { g.fillStyle='#e8dfd3';g.fillRect(0,0,W,960); }
  if(p.brand){
    g.font='bold 32px sans-serif';
    const bw = g.measureText(p.brand).width + 44;
    g.fillStyle=S.accent;g.fillRect(40,40,bw,64);
    g.fillStyle='#fff';g.fillText(p.brand,62,84);
  }
  g.fillStyle='#2b2118';
  let size=58;g.font=`bold ${size}px Georgia,serif`;
  while(g.measureText(p.name).width>W-100 && size>30){size-=2;g.font=`bold ${size}px Georgia,serif`}
  g.fillText(p.name,50,1040);
  g.fillStyle=S.accent;g.font='bold 70px sans-serif';g.fillText(priceTxt(p),50,1130);
  if(discount(p)){const w=g.measureText(priceTxt(p)).width;g.fillStyle='#7a6c5e';g.font='36px sans-serif';g.fillText(rs(p.mrp)+'  ('+discount(p)+'% off)',50+w+24,1128)}
  g.fillStyle='#7a6c5e';g.font='34px sans-serif';
  g.fillText(S.shopName,50,1210);
  if(S.phone) g.fillText('WhatsApp: +'+S.phone,50,1260);
  g.fillText('Tap the link below for details',50,1310);
  return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('card')),'image/png'));
}
async function shareProduct(p){
  const text = `*${p.name}*${p.brand?'\nBrand: '+p.brand:''}${p.price>0?'\n'+rs(p.price):''}\n${S.shopName}\n\n${prodLink(p)}`;
  try{
    const imgs = await imgsOf(p.id);
    const blob = await makeCard(p, imgs[0]);
    const file = new File([blob],(p.name||'product').replace(/[^\w]+/g,'-')+'.png',{type:'image/png'});
    if(navigator.canShare && navigator.canShare({files:[file]})){
      await navigator.share({files:[file], text}); return;
    }
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;
    document.body.appendChild(a);a.click();a.remove();
    toast('Card image saved — attach it in the WhatsApp chat');
  }catch(e){ if(e && e.name==='AbortError') return; }
  window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank');
}

// ======= ADD / EDIT FORM =======
let formImgs = [];
function openForm(p){ editId = p ? p.id : null; showPage('form', editId); }
function fillHints(){
  const cat = $('f-category').value;
  const types = [...new Set([...(TYPE_HINTS[cat]||[]), ...facets(P.filter(p=>p.category===cat),'type').map(f=>f.label)])];
  $('type-list').innerHTML = types.map(t=>`<option value="${esc(t)}">`).join('');
  $('brand-list').innerHTML = facets(P,'brand').map(f=>`<option value="${esc(f.label)}">`).join('');
}
async function setupForm(id){
  const p = id ? P.find(x=>x.id===id) : null;
  $('form-page-title').textContent = p ? 'EDIT PRODUCT' : 'ADD PRODUCT';
  $('f-name').value = p?.name || '';
  $('f-category').innerHTML = CATS.map(c=>`<option ${p?.category===c?'selected':''}>${c}</option>`).join('');
  $('f-stock').innerHTML = STOCK.map(c=>`<option ${p?.stock===c?'selected':''}>${c}</option>`).join('');
  $('f-type').value = p?.type || '';
  $('f-brand').value = p?.brand || '';
  $('f-price').value = p?.price ?? '';
  $('f-mrp').value = p?.mrp || '';
  $('f-desc').value = p?.desc || '';
  fillHints();
  formImgs = p ? [...await imgsOf(p.id)] : [];
  drawPhotos();
}
$('f-category').onchange = fillHints;
function drawPhotos(){
  const g = $('photo-grid');
  g.innerHTML = formImgs.map((s,i)=>`<div class="ph-item ${i===0?'cover':''}"><img src="${s}" alt=""/><button class="ph-rm" data-rm="${i}">✕</button>${i>0?`<button class="ph-cv" data-cv="${i}">★ cover</button>`:''}<button class="ph-cr" data-cr="${i}">✂ crop</button></div>`).join('');
  g.querySelectorAll('[data-cr]').forEach(b=>b.onclick=async()=>{const i=+b.dataset.cr;const r=await cropImage(formImgs[i]);if(r){formImgs[i]=r;drawPhotos()}});
  g.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{formImgs.splice(+b.dataset.rm,1);drawPhotos()});
  g.querySelectorAll('[data-cv]').forEach(b=>b.onclick=()=>{const [x]=formImgs.splice(+b.dataset.cv,1);formImgs.unshift(x);drawPhotos()});
}
function shrink(file){
  return new Promise((res,rej)=>{
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = ()=>{
      const s = Math.min(1, 1200/Math.max(im.width,im.height));
      const c = document.createElement('canvas'); c.width = im.width*s; c.height = im.height*s;
      c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg',.82));
    };
    im.onerror = rej; im.src = url;
  });
}
$('f-photos').onchange = async e=>{
  for(const f of e.target.files){
    if(formImgs.length>=6){toast('Up to 6 photos per product');break}
    try{formImgs.push(await shrink(f))}catch(x){toast('Could not read one of the photos')}
  }
  e.target.value=''; drawPhotos();
};
// Paste photos from clipboard (Ctrl+V anywhere on the form, or the Paste button)
async function addPhotoFiles(files, crop){
  for(const f of files){
    if(formImgs.length>=6){toast('Up to 6 photos per product');break}
    try{
      let d = await shrink(f);
      if(crop){ d = await cropImage(d); if(!d) continue; }
      formImgs.push(d);
    }catch(x){toast('Could not read the image')}
  }
  drawPhotos();
}
document.addEventListener('paste', e=>{
  if(currentPage!=='form' || $('crop-modal').classList.contains('open')) return;
  const files = [...(e.clipboardData?.items||[])].filter(i=>i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);
  if(!files.length) return;
  e.preventDefault(); addPhotoFiles(files,true);
});
$('btn-paste').onclick = async()=>{
  try{
    const items = await navigator.clipboard.read(), files = [];
    for(const it of items){ const t = it.types.find(x=>x.startsWith('image/')); if(t) files.push(await it.getType(t)); }
    if(files.length) addPhotoFiles(files,true); else toast('No image in the clipboard');
  }catch(e){ toast('Click on the page and press Ctrl+V to paste'); }
};

// ======= CROPPER =======
let _cropDone = null;
async function cropImage(src){
  const im = await loadImage(src);
  if(!im) return src;
  const cv = $('crop-cv'), cx = cv.getContext('2d');
  const sc = Math.min(Math.min(innerWidth*.82,580)/im.width, Math.min(innerHeight*.5,440)/im.height, 1);
  const CW = Math.round(im.width*sc), CH = Math.round(im.height*sc);
  cv.width = CW; cv.height = CH;
  let sel = {x:0,y:0,w:CW,h:CH}, drag = null, ratio = 0;
  const HS = 18;
  const fit = ()=>{ // largest centred box with the chosen ratio
    if(!ratio){ sel = {x:0,y:0,w:CW,h:CH}; return; }
    let w = CW, h = w/ratio; if(h>CH){ h = CH; w = h*ratio; }
    sel = {x:(CW-w)/2, y:(CH-h)/2, w, h};
  };
  const draw = ()=>{
    cx.clearRect(0,0,CW,CH);
    cx.drawImage(im,0,0,CW,CH);
    cx.fillStyle='rgba(0,0,0,.55)'; cx.fillRect(0,0,CW,CH);
    cx.drawImage(im, sel.x/sc, sel.y/sc, sel.w/sc, sel.h/sc, sel.x, sel.y, sel.w, sel.h);
    cx.strokeStyle='#fff'; cx.lineWidth=2; cx.strokeRect(sel.x+1,sel.y+1,sel.w-2,sel.h-2);
    cx.lineWidth=1; cx.strokeStyle='rgba(255,255,255,.45)';
    for(let i=1;i<3;i++){
      cx.beginPath(); cx.moveTo(sel.x+sel.w*i/3,sel.y); cx.lineTo(sel.x+sel.w*i/3,sel.y+sel.h); cx.stroke();
      cx.beginPath(); cx.moveTo(sel.x,sel.y+sel.h*i/3); cx.lineTo(sel.x+sel.w,sel.y+sel.h*i/3); cx.stroke();
    }
    cx.fillStyle='#fff';
    corners().forEach(c=>cx.fillRect(c[0]-5,c[1]-5,10,10));
  };
  const corners = ()=>[[sel.x,sel.y],[sel.x+sel.w,sel.y],[sel.x,sel.y+sel.h],[sel.x+sel.w,sel.y+sel.h]];
  const pt = e=>{ const r = cv.getBoundingClientRect(); return [Math.max(0,Math.min(CW,(e.clientX-r.left)*CW/r.width)), Math.max(0,Math.min(CH,(e.clientY-r.top)*CH/r.height))]; };
  const stretch = (ax,ay,px,py)=>{
    let dx = px-ax, dy = py-ay;
    if(ratio){
      if(Math.abs(dx)/ratio > Math.abs(dy)) dy = Math.sign(dy||1)*Math.abs(dx)/ratio; else dx = Math.sign(dx||1)*Math.abs(dy)*ratio;
      const k = Math.min(1, dx>0?(CW-ax)/dx:ax/-dx, dy>0?(CH-ay)/dy:ay/-dy);
      dx*=k; dy*=k;
    }
    sel = {x:Math.min(ax,ax+dx), y:Math.min(ay,ay+dy), w:Math.abs(dx), h:Math.abs(dy)};
  };
  cv.onpointerdown = e=>{
    const [px,py] = pt(e); cv.setPointerCapture(e.pointerId);
    const cs = corners(), hit = cs.findIndex(c=>Math.abs(c[0]-px)<HS && Math.abs(c[1]-py)<HS);
    if(hit>-1){ const o = cs[3-hit]; drag = {m:'size', ax:o[0], ay:o[1]}; }
    else if(px>sel.x&&px<sel.x+sel.w&&py>sel.y&&py<sel.y+sel.h) drag = {m:'move', ox:px-sel.x, oy:py-sel.y};
    else drag = {m:'size', ax:px, ay:py};
  };
  cv.onpointermove = e=>{
    if(!drag) return;
    const [px,py] = pt(e);
    if(drag.m==='move') sel = {...sel, x:Math.max(0,Math.min(CW-sel.w,px-drag.ox)), y:Math.max(0,Math.min(CH-sel.h,py-drag.oy))};
    else stretch(drag.ax,drag.ay,px,py);
    draw();
  };
  cv.onpointerup = cv.onpointercancel = ()=>{ drag = null; };
  $('crop-ratio').querySelectorAll('button').forEach(b=>{
    b.classList.toggle('active', b.dataset.r==='0');
    b.onclick = ()=>{
      $('crop-ratio').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));
      const [w,h] = b.dataset.r.split(':').map(Number); ratio = h ? w/h : 0; fit(); draw();
    };
  });
  draw();
  $('crop-modal').classList.add('open');
  return new Promise(res=>{
    const done = v=>{ $('crop-modal').classList.remove('open'); document.removeEventListener('keydown',esc_); res(v); };
    const esc_ = e=>{ if(e.key==='Escape') done(null); };
    document.addEventListener('keydown',esc_);
    $('crop-cancel').onclick = ()=>done(null);
    $('crop-full').onclick = ()=>done(src);
    $('crop-ok').onclick = ()=>{
      if(sel.w<12||sel.h<12){ toast('Select a larger area'); return; }
      const sw = sel.w/sc, sh = sel.h/sc, k = Math.min(1, 1200/Math.max(sw,sh));
      const o = document.createElement('canvas'); o.width = Math.round(sw*k); o.height = Math.round(sh*k);
      const g = o.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,o.width,o.height);
      g.drawImage(im, sel.x/sc, sel.y/sc, sw, sh, 0, 0, o.width, o.height);
      done(o.toDataURL('image/jpeg',.88));
    };
  });
}

// reuse existing spelling so "lg" and "LG" don't create two filters
function canon(value, field){
  const v = value.trim(); if(!v) return '';
  const hit = P.find(p=>tk(p[field])===tk(v));
  return hit ? hit[field] : v;
}
$('btn-save').onclick = async()=>{
  const name = $('f-name').value.trim();
  const price = parseFloat($('f-price').value);
  if(!name){ toast('Product name is required'); return; }
  if(isNaN(price)||price<0){ toast('Enter a valid price'); return; }
  const old = editId ? P.find(x=>x.id===editId) : null;
  const id = editId || 'p' + Date.now().toString(36);
  const prod = {
    id, name, price,
    mrp: parseFloat($('f-mrp').value) || 0,
    category: $('f-category').value,
    type: canon($('f-type').value,'type'),
    brand: canon($('f-brand').value,'brand'),
    stock: $('f-stock').value, desc: $('f-desc').value.trim(),
    added: old?.added || Date.now()
  };
  if(old) P[P.indexOf(old)] = prod; else P.unshift(prod);
  try{
    saveP(); await idbPut(id, formImgs); imgCache[id] = [...formImgs];
  }catch(e){ toast('Storage is full — remove some photos or old products'); return; }
  updateShell(); toast('Product saved');
  location.hash = 'p-' + id;
};
$('btn-cancel-form').onclick = ()=>{ if(editId) location.hash='p-'+editId; else showPage('catalogue'); };

// ======= SETTINGS =======
function renderSettings(){
  const d = isDark();
  $('dark-toggle').textContent = d ? 'ON' : 'OFF';
  $('dark-toggle').classList.toggle('on', d);
  document.querySelectorAll('.grid-size-btn').forEach(b=>b.classList.toggle('active', b.dataset.size===S.gridSize));
  $('s-shopname').value = S.shopName; $('s-tagline').value = S.tagline;
  $('s-phone').value = S.phone; $('s-url').value = S.siteUrl;
  buildSwatches();
}
function buildSwatches(){
  const w = $('swatches'); w.innerHTML = '';
  ACCENTS.forEach(c=>{
    const el = document.createElement('div');
    el.className = 'swatch' + (S.accent===c.hex?' active':'');
    el.style.background = c.hex; el.title = c.name;
    el.onclick = ()=>{S.accent=c.hex;saveS();applyTheme();buildSwatches()};
    w.appendChild(el);
  });
}
function toggleDark(){ LS.set('cat_dark', !isDark()); applyTheme(); if(currentPage==='settings') renderSettings(); }
$('dark-toggle').onclick = toggleDark;
$('nav-dark').onclick = toggleDark;
document.querySelectorAll('.grid-size-btn').forEach(b=>b.onclick=()=>{S.gridSize=b.dataset.size;saveS();applyTheme();renderSettings()});
$('s-save-shop').onclick = ()=>{
  S.shopName = $('s-shopname').value.trim() || DEF.shopName;
  S.tagline = $('s-tagline').value.trim();
  S.phone = $('s-phone').value.replace(/\D/g,'');
  S.siteUrl = $('s-url').value.trim().split('#')[0];
  saveS(); updateShell(); toast('Details saved');
};
$('s-save-pass').onclick = ()=>{
  const v = $('s-newpass').value;
  if(v.length<4){ toast('Password must be at least 4 characters'); return; }
  S.password = v; saveS(); $('s-newpass').value=''; toast('Password changed');
};
$('clear-btn').onclick = async()=>{
  if(!confirm('Delete ALL products, photos and settings on this device?')) return;
  ['cat_products','cat_settings','cat_updated'].forEach(k=>localStorage.removeItem(k));
  await idbClear(); location.reload();
};

// ======= EXPORT / IMPORT =======
let pendingImport = null;
$('import-file-input').onchange = e=>{
  const f = e.target.files[0]; if(!f) return;
  const r = new FileReader();
  r.onload = ev=>{
    try{
      const d = JSON.parse(ev.target.result);
      if(!Array.isArray(d.products)) throw new Error('Not a catalogue file');
      pendingImport = d;
      $('import-preview-text').innerHTML = `Found <strong>${d.products.length}</strong> products and <strong>${Object.keys(d.imgs||{}).length}</strong> photo sets.<br/><br/><strong>Merge</strong> keeps your products and adds or updates from the file.<br/><strong>Replace all</strong> deletes your products first.`;
      $('import-modal').classList.add('open');
    }catch(err){ alert('Could not read file: '+err.message); }
    e.target.value='';
  };
  r.readAsText(f);
};
function closeImport(){ $('import-modal').classList.remove('open'); pendingImport=null; }
$('import-modal-close').onclick = closeImport;
$('import-cancel-btn').onclick = closeImport;
async function applyImport(replace){
  const d = pendingImport; if(!d) return;
  if(replace){ await idbClear(); P = []; imgCache = {}; }
  for(const ip of d.products){
    const i = P.findIndex(x=>x.id===ip.id);
    if(i===-1) P.push(ip); else P[i] = ip;
  }
  normalize(P);
  for(const [id,arr] of Object.entries(d.imgs||{})){ await idbPut(id,arr); imgCache[id]=arr; }
  if(replace && d.settings) S = {...S, ...d.settings, password:S.password};
  saveP(); saveS(); closeImport(); updateShell(); applyTheme();
  toast('Catalogue imported'); renderSettings();
}
$('import-confirm-btn').onclick = ()=>applyImport(false);
$('import-replace-btn').onclick = ()=>{ if(confirm('Replace ALL current products with the file?')) applyImport(true); };

// ======= ADMIN LOGIN =======
function openLogin(){ $('login-err').textContent=''; $('login-pass').value=''; $('login-modal').classList.add('open'); setTimeout(()=>$('login-pass').focus(),50); }
function closeLogin(){ $('login-modal').classList.remove('open'); }
$('login-close').onclick = closeLogin;
async function doLogin(){
  if($('login-pass').value !== S.password){ $('login-err').textContent = 'Wrong password'; return; }
  admin = true; sessionStorage.setItem('cat_admin','1'); closeLogin();
  await boot(); updateShell(); applyTheme();
  toast('Admin mode on'); showPage(currentPage==='product' ? 'catalogue' : currentPage);
}
$('login-go').onclick = doLogin;
$('login-pass').onkeydown = e=>{ if(e.key==='Enter') doLogin(); };
$('nav-auth').onclick = async()=>{
  if(!admin){ openLogin(); return; }
  admin = false; sessionStorage.removeItem('cat_admin');
  await boot(); updateShell(); applyTheme(); showPage('home'); toast('Logged out');
};
document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',e=>{ if(e.target===o && o.id!=='crop-modal') o.classList.remove('open'); }));

// =====================================================================
// ENHANCEMENTS: shortlist, smart crop, product page, filters
// (overrides some functions defined above)
// =====================================================================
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

// =====================================================================
// FIXES: photos, export/import, WhatsApp messages
// =====================================================================
// remember when products were last changed on this device
const _lsSet = LS.set;
LS.set = (k,v) => { _lsSet(k,v); if(k === 'cat_products') localStorage.setItem('cat_updated', Date.now()); };

/* ---------- photos: never cache "empty", fall back to the hosted file ---------- */
imgsOf = async function(id){
  if(imgCache[id] && imgCache[id].length) return imgCache[id];
  let a = [];
  try{ a = await idbGet(id); }catch(e){}
  if(!a.length && fileData && fileData.imgs && fileData.imgs[id]) a = fileData.imgs[id];
  if(a.length) imgCache[id] = a;
  return a;
};

/* ---------- EXPORT: reads photos straight from the database ---------- */
$('export-btn').onclick = async () => {
  const btn = $('export-btn'), label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Preparing…';
  try{
    const imgs = {}, missing = [];
    for(const p of P){
      let a = [];
      try{ a = await idbGet(p.id); }catch(e){}
      if(!a.length && imgCache[p.id] && imgCache[p.id].length) a = imgCache[p.id];
      if(!a.length && fileData && fileData.imgs && fileData.imgs[p.id]){ a = fileData.imgs[p.id]; await idbPut(p.id, a); }
      if(a.length) imgs[p.id] = a; else missing.push(p.name);
    }
    const {password, ...pub} = S;
    // build the file in pieces so big catalogues don't need one giant string
    const parts = ['{"version":3,"exportedAt":' + JSON.stringify(new Date().toISOString()) +
      ',"products":' + JSON.stringify(P) + ',"settings":' + JSON.stringify(pub) + ',"imgs":{'];
    Object.keys(imgs).forEach((id,i) => parts.push((i ? ',' : '') + JSON.stringify(id) + ':' + JSON.stringify(imgs[id])));
    parts.push('}}');
    const blob = new Blob(parts, {type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'catalogue-data.json';
    document.body.appendChild(a); a.click(); a.remove();
    toast(`Exported ${P.length} products, ${Object.keys(imgs).length} with photos (${(blob.size/1048576).toFixed(1)} MB)`);
    if(missing.length) alert('These products have NO photos saved on this device, so they were exported without photos:\n\n• ' +
      missing.slice(0,15).join('\n• ') + (missing.length > 15 ? '\n…and ' + (missing.length-15) + ' more' : '') +
      '\n\nOpen each one, tap Edit and add the photos again.');
  }catch(e){ alert('Export failed: ' + e.message); }
  btn.disabled = false; btn.textContent = label;
};

/* ---------- IMPORT: saves everything, then refreshes the screen ---------- */
applyImport = async function(replace){
  const d = pendingImport; if(!d) return;
  let withPics = 0;
  try{
    if(replace){ await idbClear(); P = []; imgCache = {}; }
    for(const ip of d.products){
      const i = P.findIndex(x => x.id === ip.id);
      if(i === -1) P.push(ip); else P[i] = {...P[i], ...ip};
    }
    normalize(P);
    for(const [id,arr] of Object.entries(d.imgs || {})){
      if(Array.isArray(arr) && arr.length){ await idbPut(id, arr); imgCache[id] = arr; withPics++; }
    }
    if(replace && d.settings) S = {...S, ...d.settings, password:S.password};
    saveP(); saveS();
  }catch(e){ alert('Import failed: ' + e.message); return; }
  fileData = d;                       // keep as photo fallback
  closeImport(); updateShell(); applyTheme(); favCount();
  renderSettings();
  toast(`Imported ${d.products.length} products, ${withPics} with photos` + (withPics ? '' : ' — this file has no photos'));
};

/* ---------- WHATSAPP: nicer messages ---------- */
function waHighlights(p, n = 4){
  const {specs, notes} = parseDesc(p.desc);
  const l = specs.slice(0,n).map(s => `• ${s[0]}: ${s[1]}`);
  if(!l.length) notes.slice(0,3).forEach(x => l.push('• ' + x));
  return l;
}
function waTitle(p){ return (p.brand ? p.brand + ' ' : '') + p.name; }

function shareText(p){
  const off = discount(p), st = p.stock || 'In Stock', l = [];
  l.push(`${icon(p)} *${waTitle(p)}*`);
  if(p.type) l.push(`_${p.type}_`);
  l.push('');
  l.push(p.price > 0
    ? `💰 *${rs(p.price)}*` + (off ? `   ~${rs(p.mrp)}~  🏷️ *${off}% OFF* (save ${rs(p.mrp - p.price)})` : '')
    : '💰 *Price on request*');
  l.push(st === 'Out of Stock' ? '⏳ Currently out of stock — message us to know when it is back'
       : st === 'Made to Order' ? '🛠️ Made to order — ask us for the delivery time'
       : '✅ In stock — ready to take home');
  const h = waHighlights(p);
  if(h.length) l.push('', '*Highlights*', ...h);
  l.push('', '👉 Photos & full details:', prodLink(p), '', `🏬 *${S.shopName}*`);
  if(S.phone) l.push(`📞 +${S.phone}`);
  return l.join('\n');
}
function enquiryText(p){
  return [`Hello ${S.shopName}! 👋`, '', "I'm interested in this product:",
    `*${waTitle(p)}*` + (p.price > 0 ? ` — ${rs(p.price)}` : ''), prodLink(p), '',
    'Could you please confirm availability and share the delivery details? Thank you 🙏'].join('\n');
}
function shortlistText(){
  const l = P.filter(p => isFav(p.id));
  return [`Hello ${S.shopName}! 👋`, '', `I've shortlisted ${l.length} item${l.length > 1 ? 's' : ''}:`, '',
    ...l.map((p,i) => `*${i+1}. ${waTitle(p)}*\n    ${p.price > 0 ? rs(p.price) : 'Price on request'} · ${p.stock || 'In Stock'}\n    ${prodLink(p)}`),
    '', 'Please let me know availability and the best price. Thank you 🙏'].join('\n');
}

shareProduct = async function(p){
  const text = shareText(p);
  try{
    const imgs = await imgsOf(p.id);
    const blob = await makeCard(p, imgs[0]);
    const file = new File([blob], (p.name || 'product').replace(/[^\w]+/g,'-') + '.png', {type:'image/png'});
    if(navigator.canShare && navigator.canShare({files:[file]})){ await navigator.share({files:[file], text}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Card image saved — attach it in the WhatsApp chat');
  }catch(e){ if(e && e.name === 'AbortError') return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
};

$('fav-share').onclick = () =>
  window.open('https://wa.me/' + (S.phone || '') + '?text=' + encodeURIComponent(shortlistText()), '_blank');

$('h-wa').onclick = () =>
  window.open('https://wa.me/' + S.phone + '?text=' + encodeURIComponent(
    `Hello ${S.shopName}! 👋\n\nI'd like to know more about your products. Could you share your latest offers?`), '_blank');

// "Enquire" buttons on the product page
const _rp = renderProduct;
renderProduct = async function(id){
  await _rp(id);
  const p = P.find(x => x.id === id); if(!p || !S.phone) return;
  const go = () => window.open('https://wa.me/' + S.phone + '?text=' + encodeURIComponent(enquiryText(p)), '_blank');
  ['pd-enq','pd-enq2'].forEach(k => { const b = $(k); if(b) b.onclick = go; });
};

// ======= INIT =======
(async function init(){
  await boot(); applyTheme(); updateShell();
  if(fileErr){ console.warn('[catalogue] ' + fileErr); if(admin) setTimeout(()=>alert('Customers cannot see your catalogue yet:\n\n' + fileErr), 600); }
  const h = location.hash.slice(1);
  if(h.startsWith('p-')) showPage('product', h.slice(2)); else showPage('home');
})();
