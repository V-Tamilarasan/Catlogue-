// =====================================================================
// supabase-patch.js  — load AFTER app.js
// Replaces localStorage / IndexedDB / catalogue-data.json with Supabase.
// =====================================================================
const sbc = supabase.createClient(CFG.URL, CFG.KEY);
const BUCKET = 'product-images';
let synced = new Map();            // id -> JSON of the row last saved to the DB
let queue = Promise.resolve();     // all DB writes run one after another
const uploaded = new Map();        // dataURL -> public URL (avoids duplicate uploads)

function enqueue(fn){
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run.catch(e => { console.error(e); toast('Save failed: ' + (e.message || e)); });
}

// ---------- row mapping ----------
const toRow = p => ({
  id: p.id, name: p.name, price: +p.price || 0, mrp: +p.mrp || 0,
  category: p.category, type: p.type || '', brand: p.brand || '',
  stock: p.stock || 'In Stock', descr: p.desc || '', added: p.added || Date.now()
});
const fromRow = r => ({
  id: r.id, name: r.name, price: +r.price || 0, mrp: +r.mrp || 0,
  category: r.category, type: r.type || '', brand: r.brand || '',
  stock: r.stock || 'In Stock', desc: r.descr || '', added: +r.added || 0
});

// ---------- products sync (diff against what the DB already has) ----------
async function doSync(){
  if(!admin) return;
  const rows = P.map(toRow), cur = new Set(P.map(p => p.id));
  const up  = rows.filter(r => synced.get(r.id) !== JSON.stringify(r));
  const del = [...synced.keys()].filter(id => !cur.has(id));
  for(let i = 0; i < up.length; i += 200){
    const { error } = await sbc.from('products').upsert(up.slice(i, i + 200));
    if(error) throw error;
  }
  if(del.length){
    const { error } = await sbc.from('products').delete().in('id', del);
    if(error) throw error;
  }
  up.forEach(r => synced.set(r.id, JSON.stringify(r)));
  del.forEach(id => synced.delete(id));
}

// LS.set: products + shop settings go to Supabase, small UI prefs stay local
LS.set = (k, v) => {
  if(k === 'cat_products'){ enqueue(doSync); return; }
  if(k === 'cat_settings'){
    enqueue(async () => {
      if(!admin) return;
      const { password, ...pub } = S;
      const { error } = await sbc.from('settings').upsert({ id: 1, data: pub });
      if(error) throw error;
    });
    return;
  }
  try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){}
};

// ---------- photos -> Supabase Storage ----------
async function uploadImg(id, d, i){
  if(!String(d).startsWith('data:')) return d;           // already a URL
  if(uploaded.has(d)) return uploaded.get(d);
  const blob = await (await fetch(d)).blob();
  const path = `${id}/${Date.now().toString(36)}-${i}.jpg`;
  const { error } = await sbc.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
  if(error) throw error;
  const url = sbc.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  uploaded.set(d, url);
  return url;
}
idbPut = (id, arr) => enqueue(async () => {
  if(!admin) return;
  await doSync();                                         // make sure the product row exists first
  const urls = [];
  for(let i = 0; i < arr.length; i++) urls.push(await uploadImg(id, arr[i], i));
  const { error } = await sbc.from('products').update({ images: urls }).eq('id', id);
  if(error) throw error;
  imgCache[id] = urls;
});
idbGet   = id => Promise.resolve(imgCache[id] || []);
idbDel   = () => Promise.resolve();   // files are left in Storage (duplicates may share them)
idbClear = () => Promise.resolve();

// ---------- boot: load everything from Supabase ----------
boot = async function(){
  const { data: { session } } = await sbc.auth.getSession();
  admin = !!session;
  usingFile = false; fileData = null; imgCache = {};
  S = { ...DEF };
  try{
    const [pr, sr] = await Promise.all([
      sbc.from('products').select('*').order('added', { ascending: false }),
      sbc.from('settings').select('data').eq('id', 1).maybeSingle()
    ]);
    if(pr.error) throw pr.error;
    const rows = pr.data || [];
    P = rows.map(fromRow);
    rows.forEach(r => { imgCache[r.id] = r.images || []; });
    if(sr.data && sr.data.data) S = { ...DEF, ...sr.data.data };
  }catch(e){
    console.error(e); P = []; toast('Could not load the catalogue — check config.js');
  }
  normalize(P);
  synced = new Map(P.map(p => [p.id, JSON.stringify(toRow(p))]));
};

// ---------- admin login / logout / password (Supabase Auth) ----------
doLogin = async function(){
  const { error } = await sbc.auth.signInWithPassword({ email: CFG.ADMIN_EMAIL, password: $('login-pass').value });
  if(error){ $('login-err').textContent = 'Wrong password'; return; }
  closeLogin();
  await boot(); updateShell(); applyTheme();
  toast('Admin mode on'); showPage(currentPage === 'product' ? 'catalogue' : currentPage);
};
$('login-go').onclick = doLogin;
$('login-pass').onkeydown = e => { if(e.key === 'Enter') doLogin(); };

$('nav-auth').onclick = async () => {
  if(!admin){ openLogin(); return; }
  await sbc.auth.signOut();
  await boot(); updateShell(); applyTheme(); showPage('home'); toast('Logged out');
};

$('s-save-pass').onclick = async () => {
  const v = $('s-newpass').value;
  if(v.length < 6){ toast('Password must be at least 6 characters'); return; }
  const { error } = await sbc.auth.updateUser({ password: v });
  if(error){ toast(error.message); return; }
  $('s-newpass').value = ''; toast('Password changed');
};

// "Delete all" now wipes the shared catalogue, so ask clearly
$('clear-btn').onclick = async () => {
  if(!confirm('Delete ALL products for ALL visitors? This cannot be undone.')) return;
  P = []; saveP(); updateShell(); renderSettings(); toast('All products deleted');
};

// ---------- start ----------
(async function init(){
  await boot(); applyTheme(); updateShell();
  const h = location.hash.slice(1);
  if(h.startsWith('p-')) showPage('product', h.slice(2)); else showPage('home');
})();