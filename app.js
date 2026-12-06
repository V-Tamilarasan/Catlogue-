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
  const localP = LS.get('cat_products',null);
  S = {...DEF, ...LS.get('cat_settings',{})};
  P = localP || [];
  imgCache = {};
  usingFile = false;
  let file = null;
  try{
    const r = await fetch('catalogue-data.json',{cache:'no-store'});
    if(r.ok) file = await r.json();
  }catch(e){}
  if(file && Array.isArray(file.products)){
    if(!admin){
      P = file.products; imgCache = file.imgs || {};
      S = {...S, ...file.settings, password: S.password};
      usingFile = true;
    } else if(localP === null){
      P = file.products; S = {...S, ...file.settings, password: S.password};
      normalize(P); saveP(); saveS();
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
  ['cat_products','cat_settings'].forEach(k=>localStorage.removeItem(k));
  await idbClear(); location.reload();
};

// ======= EXPORT / IMPORT =======
$('export-btn').onclick = async()=>{
  try{
    const imgs = {};
    for(const p of P) imgs[p.id] = await imgsOf(p.id);
    const {password, ...pubSettings} = S;
    const payload = {version:2, exportedAt:new Date().toISOString(), products:P, settings:pubSettings, imgs};
    const blob = new Blob([JSON.stringify(payload)],{type:'application/json'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'catalogue-data.json';
    document.body.appendChild(a); a.click(); a.remove();
    toast('Exported catalogue-data.json — upload it next to index.html');
  }catch(e){ alert('Export failed: '+e.message); }
};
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

// ======= INIT =======
(async function init(){
  await boot(); applyTheme(); updateShell();
  const h = location.hash.slice(1);
  if(h.startsWith('p-')) showPage('product', h.slice(2)); else showPage('home');
})();