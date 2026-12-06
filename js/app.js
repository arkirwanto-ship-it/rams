/* RAMS — app.js: router, shell, login, Group Leader (Input, Laporan Saya, Riwayat Km), Panduan, antrean kirim. */
'use strict';

const App = {
  boot: null,          // data boot (master, pengaturan, panduan, nama pengguna)
  rc: null,            // kode peran: GL | REV | ADM
  route: null,
  installPrompt: null,
  reviewLoaded: null
};

// ================================================================ master helpers
function M(jenis, all) { return ((App.boot && App.boot.master) || []).filter(m => m.j === jenis && (all || m.a)); }
function mLabel(jenis, kode) { const m = ((App.boot && App.boot.master) || []).find(x => x.j === jenis && x.k === kode); return m ? m.l : kode; }
function setNum(k, d) { const v = Number(App.boot && App.boot.settings && App.boot.settings[k]); return isFinite(v) && v > 0 ? v : d; }
function nameOf(u) { return (App.boot && App.boot.names && App.boot.names[u]) || u; }
function shiftShort(s) { return s; }

// ================================================================ navigasi per peran
const NAV = {
  GL: [['input', 'Input', 'pencil'], ['mine', 'Laporan Saya', 'clipboard'], ['km', 'Riwayat Km', 'pin'], ['panduan', 'Panduan', 'book']],
  REV: [['dash', 'Dashboard', 'dash'], ['rekap', 'Rekap', 'table'], ['km', 'Riwayat Km', 'pin'], ['panduan', 'Panduan', 'book']],
  ADM: [['dash', 'Dashboard', 'dash'], ['rekap', 'Rekap', 'table'], ['km', 'Riwayat Km', 'pin'], ['admin', 'Admin', 'shield'], ['panduan', 'Panduan', 'book']]
};
const SHORT = { input: 'Input Laporan', km: 'Riwayat Km', rekap: 'Rekap' };
const TITLES = { input: 'Input Laporan', mine: 'Laporan Saya', km: 'Riwayat per Km', panduan: 'Panduan', dash: 'Dashboard', rekap: 'Rekap Aktivitas', admin: 'Administrasi' };

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, q] = h.split('?');
  const params = {};
  (q || '').split('&').filter(Boolean).forEach(p => { const [k, v] = p.split('='); params[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
  return { name: name || '', params };
}
function go(name, params) {
  const q = params ? '?' + Object.keys(params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&') : '';
  const target = '#/' + name + q;
  if (location.hash === target) router(); else location.hash = target;
}

// ================================================================ shell
function shell(name, inner) {
  const s = Session.get();
  const nav = NAV[App.rc] || [];
  const u = s.user;
  const side = '<aside class="sidebar"><div class="side-brand"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span>' +
    '<div class="app">' + ic('route', 's24') + '<div><b>RAMS</b><small>Road Maintenance</small></div></div></div>' +
    '<nav aria-label="Menu utama">' + nav.map(n => '<a href="#/' + n[0] + '" class="' + (n[0] === name ? 'on' : '') + '"' + (n[0] === name ? ' aria-current="page"' : '') + '>' + ic(n[2]) + '<span>' + n[1] + '</span></a>').join('') + '</nav>' +
    '<div class="side-user"><div class="who"><b>' + esc(u.nama) + '</b><br>' + esc(u.peran) + '</div>' +
    '<a href="javascript:void 0" data-act="usermenu">' + ic('user') + '<span>Akun & PIN</span></a>' +
    '<a href="javascript:void 0" data-act="logout">' + ic('logout') + '<span>Keluar</span></a></div></aside>';
  const top = '<header class="topbar"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span>' +
    '<h1 class="h-sm">' + esc(SHORT[name] || TITLES[name] || 'RAMS') + '</h1><span id="syncSlot"></span>' +
    '<button class="icon-btn" data-act="usermenu" aria-label="Akun: ' + esc(u.nama) + '"><span class="avatar">' + esc(initials(u.nama)) + '</span></button></header>';
  const bottom = '<nav class="bottomnav" aria-label="Navigasi utama">' + nav.map(n => '<a href="#/' + n[0] + '" class="' + (n[0] === name ? 'on' : '') + '"' + (n[0] === name ? ' aria-current="page"' : '') + '>' + ic(n[2]) + '<span>' + n[1] + '</span></a>').join('') + '</nav>';
  const narrow = ['input', 'mine', 'km', 'panduan'].indexOf(name) >= 0 ? ' narrow' : '';
  $('#app').innerHTML = '<div class="layout has-side">' + side + top + '<main class="page' + narrow + '" id="page">' + inner + '</main>' + bottom + '</div>';
  updateSyncPill();
  return $('#page');
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'logout') { e.preventDefault(); doLogout(); }
  if (act === 'usermenu') { e.preventDefault(); userMenu(); }
  if (act === 'sync') { e.preventDefault(); syncSheet(); }
});

// ================================================================ router
async function router() {
  const s = Session.get();
  const { name, params } = parseHash();
  if (!s) { renderLogin(); return; }
  if (s.mustChange) { renderChangePin(true); return; }
  if (!App.boot) { renderSkeleton(); return; }
  const nav = (NAV[App.rc] || []).map(n => n[0]);
  let r = name;
  if (r === 'input' && params.edit && App.rc === 'ADM') { /* admin boleh membuka form untuk koreksi */ }
  else if (nav.indexOf(r) < 0) { r = nav[0]; history.replaceState(null, '', '#/' + r); }
  App.route = r;
  window.scrollTo(0, 0);
  if (['dash', 'rekap', 'admin'].indexOf(r) >= 0 || (r === 'km' && App.rc !== 'GL')) await loadReview();
  const views = { input: viewInput, mine: viewMine, km: viewKm, panduan: viewPanduan, dash: () => Review.dash(), rekap: () => Review.rekap(), admin: () => Review.admin() };
  try { views[r](params); }
  catch (e) { console.error(e); shell(r, '<div class="banner err">' + ic('alert') + '<span>Gagal menampilkan halaman: ' + esc(e.message) + '</span></div>'); }
}
window.addEventListener('hashchange', router);

function loadReview() {
  if (window.Review) return Promise.resolve();
  if (!App.reviewLoaded) App.reviewLoaded = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'js/review.js?v=' + (window.APP_VER || '1'); sc.onload = res; sc.onerror = () => rej(new Error('Gagal memuat modul peninjau'));
    document.head.appendChild(sc);
  });
  return App.reviewLoaded;
}

function renderSkeleton() {
  $('#app').innerHTML = '<div class="layout"><header class="topbar"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span><h1 class="h-sm">RAMS</h1></header><main class="page">' +
    [1, 2, 3].map(() => '<div class="card"><div class="sk" style="height:20px;width:55%"></div><div class="sk" style="height:14px;width:80%;margin-top:12px"></div><div class="sk" style="height:14px;width:40%;margin-top:8px"></div></div>').join('') + '</main></div>';
}

// ================================================================ start & boot
async function start() {
  onSessionExpired = () => { Session.clear(); App.boot = null; renderLogin('Sesi berakhir. Silakan masuk kembali.'); };
  const s = Session.get();
  if (s && !s.mustChange) {
    const cached = LS.get('boot:' + s.user.username);
    if (cached) { App.boot = cached; App.rc = cached.user.rc; }
    router();
    refreshBoot();
  } else router();
  Outbox.kick();
}

async function refreshBoot() {
  const s = Session.get();
  if (!s) return;
  const rcGuess = App.rc || roleOf(s.user.peran);
  let dsMeta = {};
  if (rcGuess !== 'GL') { await loadReview(); dsMeta = await Review.dsMeta(); }
  try {
    const b = await api('boot', { ds: dsMeta });
    const first = !App.boot;
    const mine = b.mine; delete b.mine;
    const ds = b.ds; delete b.ds;
    App.boot = b; App.rc = b.user.rc;
    LS.set('boot:' + s.user.username, b);
    if (mine) LS.set('mine:' + s.user.username, mine);
    if (ds && window.Review) await Review.dsApply(ds);
    if (first || ['input'].indexOf(App.route) < 0) router();
  } catch (e) {
    if (e.code === 'NET' && App.boot) { toast('Mode offline: menampilkan data tersimpan di perangkat.', 'warn'); return; }
    if (e.code === 'GANTI_PIN') { s.mustChange = true; Session.set(s); router(); return; }
    if (e.code !== 'SESI') { if (!App.boot) renderFatal(e.message); else toast(e.message, 'err'); }
  }
}
function roleOf(peran) { const p = String(peran || '').toLowerCase(); return p.indexOf('admin') === 0 ? 'ADM' : p.indexOf('peninjau') === 0 ? 'REV' : 'GL'; }
function renderFatal(msg) {
  $('#app').innerHTML = '<div class="layout"><header class="topbar"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span><h1 class="h-sm">RAMS</h1></header><main class="page"><div class="card"><div class="empty">' + ic('wifioff') + '<h3>Tidak dapat memuat aplikasi</h3><p class="b-md">' + esc(msg) + '</p><button class="btn btn-primary" onclick="location.reload()">' + ic('refresh') + ' Coba lagi</button> <button class="btn btn-sec" data-act="logout">Keluar</button></div></div></main></div>';
}

// ================================================================ login
function renderLogin(msg) {
  $('#app').innerHTML =
    '<div class="login-top"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span><div><div class="app">' + ic('route', 's24') + '<span class="h-lg">RAMS</span></div></div><p class="b-md" style="opacity:.85;margin:4px 0 0">Road Activity &amp; Maintenance System</p></div>' +
    '<div class="login-card"><section class="card pad-lg"><h2 class="h-md" style="margin-bottom:16px">Masuk</h2>' +
    '<form id="fLogin" class="stack" novalidate>' +
    '<label class="field"><span>Username</span><input class="in" id="lUser" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Masukkan username" required></label>' +
    '<label class="field"><span>PIN</span><div class="pin-wrap"><input class="in" id="lPin" type="password" autocomplete="current-password" placeholder="Minimal 6 karakter" required><button type="button" class="icon-btn" id="tPin" aria-label="Tampilkan PIN">' + ic('eye') + '</button></div></label>' +
    '<div id="lErr" class="banner err' + (msg ? '' : ' hidden') + '" role="alert">' + ic('alert') + '<span>' + esc(msg || '') + '</span></div>' +
    '<button class="btn btn-primary btn-lg" id="lBtn" type="submit">Masuk</button></form>' +
    '<p class="cap" style="text-align:center;margin:16px 0 0">Lupa PIN? Hubungi Admin.</p></section></div>';
  const last = LS.get('lastUser'); if (last) $('#lUser').value = last;
  ($('#lUser').value ? $('#lPin') : $('#lUser')).focus();
  $('#tPin').onclick = () => { const p = $('#lPin'); const show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('#tPin').innerHTML = ic(show ? 'eyeoff' : 'eye'); $('#tPin').setAttribute('aria-label', show ? 'Sembunyikan PIN' : 'Tampilkan PIN'); };
  $('#fLogin').onsubmit = async e => {
    e.preventDefault();
    const u = $('#lUser').value.trim().toLowerCase(), p = $('#lPin').value;
    const err = $('#lErr');
    if (!u || !p) { err.classList.remove('hidden'); err.lastChild.textContent = 'Username dan PIN wajib diisi.'; return; }
    const b = $('#lBtn'); b.disabled = true; b.innerHTML = ic('refresh', 'spin') + ' Memeriksa...';
    try {
      const r = await api('auth.login', { username: u, pin: p });
      LS.set('lastUser', u);
      Session.set(r);
      App.boot = LS.get('boot:' + r.user.username) || null; App.rc = roleOf(r.user.peran);
      if (r.mustChange) { router(); return; }
      location.hash = '#/';
      router(); refreshBoot();
    } catch (ex) {
      err.classList.remove('hidden'); err.lastChild.textContent = ex.message;
      b.disabled = false; b.textContent = 'Masuk';
    }
  };
}

function renderChangePin(forced) {
  const html = '<h2 class="h-md">' + (forced ? 'Buat PIN baru' : 'Ganti PIN') + '</h2>' +
    '<p class="b-md muted" style="margin:4px 0 16px">' + (forced ? 'Demi keamanan, ganti PIN sementara dari Admin sebelum memakai aplikasi.' : 'PIN minimal 6 karakter. Jangan pinjamkan PIN Anda.') + '</p>' +
    '<form id="fPin" class="stack" novalidate>' +
    '<label class="field"><span>PIN saat ini</span><input class="in" id="pOld" type="password" autocomplete="current-password" required></label>' +
    '<label class="field"><span>PIN baru</span><input class="in" id="pNew" type="password" autocomplete="new-password" minlength="6" required></label>' +
    '<label class="field"><span>Ulangi PIN baru</span><input class="in" id="pNew2" type="password" autocomplete="new-password" required></label>' +
    '<div id="pErr" class="ferr hidden" role="alert"></div>' +
    '<button class="btn btn-primary btn-lg" id="pBtn">Simpan PIN</button>' +
    (forced ? '<button type="button" class="btn btn-ghost" data-act="logout">Keluar</button>' : '') + '</form>';
  if (forced) {
    $('#app').innerHTML = '<div class="login-top"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span></div><div class="login-card"><section class="card pad-lg">' + html + '</section></div>';
  } else openSheet(html, { label: 'Ganti PIN' });
  $('#pOld').focus();
  $('#fPin').onsubmit = async e => {
    e.preventDefault();
    const o = $('#pOld').value, n = $('#pNew').value, n2 = $('#pNew2').value, er = $('#pErr');
    const fail = m => { er.textContent = m; er.classList.remove('hidden'); };
    if (n.length < 6) return fail('PIN baru minimal 6 karakter.');
    if (n !== n2) return fail('Ulangan PIN baru tidak sama.');
    const b = $('#pBtn'); b.disabled = true; b.textContent = 'Menyimpan...';
    try {
      const r = await api('auth.changePin', { pinLama: o, pinBaru: n });
      Session.set(r);
      toast('PIN berhasil diganti.');
      if (forced) { location.hash = '#/'; router(); refreshBoot(); } else closeSheet();
    } catch (ex) { fail(ex.message); b.disabled = false; b.textContent = 'Simpan PIN'; }
  };
}

async function doLogout() {
  const pending = (await Outbox.list()).length;
  if (pending && !(await confirmSheet('Keluar?', pending + ' laporan belum terkirim dan akan tetap tersimpan di perangkat ini sampai Anda masuk lagi.', 'Tetap keluar', true))) return;
  closeSheet();
  try { await api('auth.logout', {}, { timeout: 5000 }); } catch (e) { /* tetap keluar */ }
  Session.clear(); App.boot = null; App.rc = null; Form.F = null;
  if (window.Review) Review.reset();
  location.hash = '#/';
  renderLogin();
}

function userMenu() {
  const s = Session.get(); if (!s) return;
  const el = openSheet('<div class="row" style="gap:12px;margin-bottom:16px"><span class="avatar" style="background:var(--primary);width:48px;height:48px;font-size:16px">' + esc(initials(s.user.nama)) + '</span><div><div class="t-md">' + esc(s.user.nama) + '</div><div class="cap">' + esc(s.user.username) + ' · ' + esc(s.user.peran) + '</div></div></div>' +
    '<div class="stack sm">' +
    '<button class="btn btn-sec btn-block" data-u="pin">' + ic('key') + ' Ganti PIN</button>' +
    (App.installPrompt ? '<button class="btn btn-sec btn-block" data-u="install">' + ic('smartphone') + ' Pasang aplikasi di HP</button>' : '') +
    '<button class="btn btn-sec btn-block" data-u="sync">' + ic('refresh') + ' Muat ulang data</button>' +
    '<button class="btn btn-danger btn-block" data-act="logout">' + ic('logout') + ' Keluar</button></div>' +
    '<p class="cap" style="text-align:center;margin:16px 0 0">RAMS v' + esc(window.APP_VER || '1') + ' · Sesi berlaku sampai ' + fWaktu(s.exp) + '</p>', { label: 'Akun' });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-u]'); if (!b) return;
    if (b.dataset.u === 'pin') renderChangePin(false);
    if (b.dataset.u === 'install') { closeSheet(); App.installPrompt.prompt(); App.installPrompt = null; }
    if (b.dataset.u === 'sync') { closeSheet(); toast('Memuat ulang data...', 'info', 1500); await refreshBoot(); Outbox.kick(); }
  });
}

// ================================================================ antrean kirim (offline-first)
const Outbox = {
  busy: false, timer: null, lastOk: 0,
  async list() { return (await IDB.get('outbox')) || []; },
  async save(items) { await IDB.set('outbox', items); updateSyncPill(); },
  async add(item) { const l = await this.list(); l.push(item); await this.save(l); this.kick(); },
  async remove(k) { await this.save((await this.list()).filter(x => x.k !== k)); },
  kick() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 50); },
  async run() {
    if (this.busy || !Session.get() || Session.get().mustChange) return;
    this.busy = true; updateSyncPill();
    let again = false;
    try {
      let items = await this.list();
      for (const it of items) {
        if (it.status === 'error') continue;
        try {
          if (!it.id) {
            const r = it.type === 'update' ? await api('lap.update', it.payload, { timeout: 45000 }) : await api('lap.save', it.payload, { timeout: 45000 });
            it.id = r.id; it.row = r.row;
            mineUpsert(r.row);
            if (window.Review) Review.dsUpsert(r.row);
            await this.patch(it);
            toast((it.type === 'update' ? 'Perubahan ' : 'Laporan ') + r.id + ' tersimpan.' + (it.photos.length ? ' Mengunggah foto...' : ''));
          }
          for (const p of it.photos) {
            if (p.done) continue;
            try {
              const r = await api('foto.upload', { id: it.id, data: p.data, idKlienFoto: p.k }, { timeout: 60000 });
              p.done = true; p.data = null;
              if (r.row) mineUpsert(r.row);
            } catch (e) {
              if (e.code === 'NET' || e.code === 'SIBUK' || e.code === 'ERR') throw e;
              p.done = true; p.data = null; toast('Foto tidak terunggah: ' + e.message, 'err');
            }
            await this.patch(it);
          }
          await this.remove(it.k);
          this.lastOk = Date.now();
          if (App.route === 'mine') viewMine();
        } catch (e) {
          if (e.code === 'NET' || e.code === 'SIBUK' || e.code === 'ERR' || e.code === 'CONFIG') { again = true; break; }
          if (e.code === 'SESI') break;
          it.status = 'error'; it.err = e.message; it.fields = e.fields || null;
          await this.patch(it);
          toast('Laporan gagal dikirim: ' + e.message, 'err', 7000);
        }
      }
    } finally {
      this.busy = false; updateSyncPill();
      if (again) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 20000); }
    }
  },
  async patch(it) { const l = await this.list(); const i = l.findIndex(x => x.k === it.k); if (i >= 0) { l[i] = it; await this.save(l); } }
};
window.addEventListener('online', () => Outbox.kick());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Outbox.kick(); });

async function updateSyncPill() {
  const slot = $('#syncSlot'); if (!slot || App.rc !== 'GL') { if (slot) slot.innerHTML = ''; return; }
  const l = await Outbox.list();
  const errs = l.filter(x => x.status === 'error').length, pend = l.length - errs;
  let cls = 'p-ok', txt = 'Siap';
  if (errs) { cls = 'p-err'; txt = errs + ' gagal kirim'; }
  else if (pend && Outbox.busy && navigator.onLine) { cls = 'p-info'; txt = 'Mengirim...'; }
  else if (pend) { cls = 'p-warn'; txt = 'Menunggu (' + pend + ')'; }
  else if (App.route === 'input' && Form.dirty) { cls = 'p-info'; txt = 'Draf'; }
  else if (Outbox.lastOk && Date.now() - Outbox.lastOk < 60000) { txt = 'Tersimpan'; }
  slot.innerHTML = '<button class="pill ' + cls + '" data-act="sync" aria-label="Status kirim: ' + txt + '"><span class="dot"></span>' + txt + '</button>';
}
async function syncSheet() {
  const l = await Outbox.list();
  if (!l.length) { toast(navigator.onLine ? 'Semua laporan sudah terkirim.' : 'Offline — tidak ada antrean.', 'ok'); return; }
  const el = openSheet('<h2 class="h-sm" style="margin-bottom:12px">Antrean kirim</h2><div class="stack sm">' + l.map(it =>
    '<div class="sub"><div class="row between"><b>' + esc(fTgl(it.payload.tanggal)) + ' · ' + esc(it.payload.shift) + '</b>' +
    (it.status === 'error' ? '<span class="pill p-err">Gagal</span>' : '<span class="pill p-warn">Menunggu kirim</span>') + '</div>' +
    '<div class="b-md muted">' + esc(it.payload.kategori) + ' · STA ' + staR(Math.min(it.payload.kmAwal * 1000 + +it.payload.mAwal, it.payload.kmAkhir * 1000 + +it.payload.mAkhir), Math.max(it.payload.kmAwal * 1000 + +it.payload.mAwal, it.payload.kmAkhir * 1000 + +it.payload.mAkhir)) + (it.photos.filter(p => !p.done).length ? ' · ' + it.photos.filter(p => !p.done).length + ' foto' : '') + '</div>' +
    (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') +
    '<div class="row end">' + (it.status === 'error' && !it.id ? '<button class="btn btn-sm btn-sec" data-fix="' + it.k + '">Perbaiki</button>' : '') +
    (it.status === 'error' ? '<button class="btn btn-sm btn-danger" data-drop="' + it.k + '">Hapus</button>' : '') + '</div></div>').join('') + '</div>' +
    '<button class="btn btn-primary btn-block" style="margin-top:16px" data-retry>' + ic('upload') + ' Kirim sekarang</button>', { label: 'Antrean kirim' });
  el.addEventListener('click', async e => {
    const fix = e.target.closest('[data-fix]'), drop = e.target.closest('[data-drop]');
    if (e.target.closest('[data-retry]')) { const all = await Outbox.list(); all.forEach(x => { if (x.status === 'error' && x.id) x.status = 'pending'; }); await Outbox.save(all); closeSheet(); Outbox.kick(); }
    if (drop && await confirmSheet('Hapus dari antrean?', 'Laporan ini tidak akan dikirim dan isiannya hilang.', 'Hapus', true)) { await Outbox.remove(drop.dataset.drop); syncSheet(); }
    if (fix) { const it = (await Outbox.list()).find(x => x.k === fix.dataset.fix); closeSheet(); await Outbox.remove(it.k); Form.loadFrom(it); go('input'); }
  });
}

// ================================================================ cache "Laporan Saya"
function mineGet() { const s = Session.get(); return (s && LS.get('mine:' + s.user.username)) || { rows: [], editJam: setNum('EDIT_JAM', 24) }; }
function mineUpsert(row) {
  const s = Session.get(); if (!s || !row) return;
  const m = mineGet(); const i = m.rows.findIndex(r => r[DS.id] === row[DS.id]);
  if (i >= 0) m.rows[i] = row; else m.rows.unshift(row);
  LS.set('mine:' + s.user.username, m);
}

// ================================================================ FORM INPUT
const Form = {
  F: null, dirty: false, errs: {},
  blank() {
    const sh = M('SHIFT'); const hour = new Date(Date.now() + 7 * 3600e3).getUTCHours();
    return { editId: null, tanggal: todayWIB(), shift: sh.length > 1 && (hour >= 18 || hour < 6) ? sh[1].k : (sh[0] ? sh[0].k : ''), kategori: '',
      kmAwal: '', mAwal: '', kmAkhir: '', mAkhir: '', units: [{ tipe: '', no: '' }], kendala: [], keterangan: '', photos: [], fotoLama: [], idKlien: uuid() };
  },
  async load() {
    const s = Session.get();
    const d = await IDB.get('draft:' + s.user.username);
    this.F = d && d.F ? d.F : this.blank();
    this.dirty = !!(d && d.F);
  },
  persist: debounce(async function () { const s = Session.get(); if (!s || !Form.F) return; await IDB.set('draft:' + s.user.username, { F: Form.F, t: Date.now() }); Form.dirty = true; updateSyncPill(); }, 300),
  async clear() { const s = Session.get(); await IDB.del('draft:' + s.user.username); this.F = this.blank(); this.dirty = false; this.errs = {}; },
  loadFrom(it) { this.F = Object.assign(this.blank(), it.payload, { photos: it.photos.filter(p => !p.done), fotoLama: [], editId: it.type === 'update' ? it.payload.id : null, idKlien: uuid() }); this.errs = it.fields || {}; this.persist(); }
};

async function viewInput(params) {
  if (!Form.F) await Form.load();
  if (params.edit && Form.F.editId !== params.edit) {
    if (Form.dirty && !Form.F.editId && !(await confirmSheet('Ganti dengan laporan yang diedit?', 'Draf laporan baru yang belum disimpan akan diganti.', 'Lanjutkan'))) { go('input'); return; }
    shell('input', '<div class="card"><div class="sk" style="height:24px;width:60%"></div><div class="sk" style="height:200px;margin-top:12px"></div></div>');
    try {
      const d = await api('lap.detail', { id: params.edit });
      const r = d.row;
      Form.F = Object.assign(Form.blank(), { editId: r[DS.id], tanggal: r[DS.tgl], shift: r[DS.shift], kategori: r[DS.kat], kmAwal: d.kmAwal, mAwal: d.mAwal, kmAkhir: d.kmAkhir, mAkhir: d.mAkhir,
        units: d.units.length ? d.units : [{ tipe: '', no: '' }], kendala: d.kendala.map(k => ({ jenis: k.jenis, mulai: k.mulai, selesai: k.selesai, no: k.no })), keterangan: r[DS.ket], fotoLama: d.foto, owner: r[DS.gl] });
      Form.errs = {}; Form.persist();
    } catch (e) { toast(e.message, 'err'); go(App.rc === 'GL' ? 'mine' : 'rekap'); return; }
  }
  const F = Form.F;
  const maxFoto = setNum('MAKS_FOTO', 3);
  const title = F.editId ? 'Ubah ' + F.editId : '';
  const page = shell('input',
    (F.editId ? '<div class="banner info">' + ic('pencil') + '<span><b>Mode ubah</b> · ' + esc(F.editId) + (F.owner && F.owner !== Session.get().user.username ? ' · milik ' + esc(nameOf(F.owner)) : '') + '</span><button class="btn btn-sm btn-sec" id="fBatalEdit">Batal ubah</button></div>' : '') +
    '<form id="fLap" class="stack" novalidate>' +
    // 1 Waktu & kategori
    '<section class="card"><div class="card-h"><h2 class="t-md">Waktu &amp; Kategori</h2></div>' +
    '<div class="grid2"><label class="field"><span>Tanggal</span><input class="in" type="date" name="tanggal" value="' + esc(F.tanggal) + '" max="' + todayWIB() + '" min="' + todayWIB(-setNum('MUNDUR_HARI', 2)) + '"></label>' +
    '<label class="field"><span>Shift</span><select class="in" name="shift">' + M('SHIFT').map(s => '<option value="' + esc(s.k) + '"' + (s.k === F.shift ? ' selected' : '') + '>' + esc(s.l) + '</option>').join('') + '</select></label></div>' +
    '<div data-err="tanggal"></div><div data-err="shift"></div>' +
    '<p class="l-md" style="margin:16px 0 8px">Kategori Aktivitas</p><div class="chips" role="radiogroup" aria-label="Kategori Aktivitas" id="kat">' +
    M('KATEGORI').map(k => '<button type="button" class="chip" role="radio" aria-pressed="' + (k.k === F.kategori) + '" aria-checked="' + (k.k === F.kategori) + '" data-kat="' + esc(k.k) + '"><span>' + esc(k.l) + '</span>' + (k.k === F.kategori ? ic('check', 's16') : '') + '</button>').join('') + '</div><div data-err="kategori"></div></section>' +
    // 2 STA
    '<section class="card"><div class="card-h"><h2 class="t-md">Lokasi (STA)</h2><span class="pill p-info num" id="staPrev"></span></div>' +
    '<div class="grid2">' + [['kmAwal', 'Km awal', 78], ['mAwal', 'Meter awal', 999], ['kmAkhir', 'Km akhir', 78], ['mAkhir', 'Meter akhir', 999]].map(f =>
      '<label class="field"><span>' + f[1] + '</span><input class="in num" name="' + f[0] + '" type="number" inputmode="numeric" pattern="[0-9]*" min="0" max="' + f[2] + '" value="' + esc(F[f[0]]) + '" placeholder="0–' + f[2] + '"><div data-err="' + f[0] + '"></div></label>').join('') + '</div>' +
    '<p class="cap" style="margin:8px 0 0">Km 0–78, meter 0–999. Contoh: 12+300 diisi Km 12, meter 300.</p></section>' +
    // 3 Unit
    '<section class="card"><div class="card-h"><h2 class="t-md">Unit</h2><span class="cap" id="unitCount"></span></div><div class="stack" id="units"></div><div data-err="units"></div>' +
    '<button type="button" class="btn btn-dash" id="addUnit" style="margin-top:12px">' + ic('plus') + ' Tambah unit</button></section>' +
    // 4 Kendala
    '<section class="card"><div class="card-h"><h2 class="t-md">Kendala (opsional)</h2><span class="cap num" id="kendTot"></span></div><div class="stack" id="kendala"></div>' +
    '<button type="button" class="btn btn-dash" id="addKend" style="margin-top:12px">' + ic('plus') + ' Tambah kendala</button></section>' +
    // 5 Foto & keterangan
    '<section class="card" id="secFoto"><div class="card-h"><h2 class="t-md">Foto &amp; Keterangan</h2></div>' +
    '<label class="btn btn-dash" id="addFoto" style="min-height:56px">' + ic('camera') + ' <span id="fotoLbl"></span><input type="file" accept="image/*" capture="environment" class="sr" id="fotoIn"></label>' +
    '<div class="thumbs" id="thumbs" style="margin:12px 0"></div>' +
    '<label class="field"><div class="row between"><span class="l-md">Keterangan</span><span class="cap num" id="ketCount"></span></div><textarea class="in" name="keterangan" maxlength="500" rows="3" placeholder="Uraian singkat pekerjaan, kondisi jalan, dsb.">' + esc(F.keterangan) + '</textarea><div data-err="keterangan"></div></label></section>' +
    '<div id="fErrTop"></div>' +
    '<div class="row"><button type="button" class="btn btn-ghost" id="fReset">' + ic('trash', 's16') + (F.editId ? ' Batal' : ' Kosongkan') + '</button></div>' +
    '<button type="submit" class="btn btn-primary btn-lg" id="fSave" style="position:sticky;bottom:calc(var(--nav-h) + 12px + env(safe-area-inset-bottom));z-index:5;box-shadow:var(--sh-hover)">' + (F.editId ? 'Simpan Perubahan' : 'Simpan Laporan') + '</button>' +
    '</form>');
  void title; void maxFoto;
  const f = $('#fLap');
  const upd = () => { Form.persist(); };

  // isian dasar
  f.addEventListener('input', e => {
    const n = e.target.name; if (!n) return;
    if (['kmAwal', 'mAwal', 'kmAkhir', 'mAkhir'].indexOf(n) >= 0) { F[n] = e.target.value.replace(/[^\d]/g, '').slice(0, 3); staPrev(); }
    else if (n === 'keterangan') { F.keterangan = e.target.value; $('#ketCount').textContent = F.keterangan.length + ' / 500'; }
    else if (n === 'tanggal' || n === 'shift') F[n] = e.target.value;
    clearErr(n); upd();
    if (!Object.keys(Form.errs).length) $('#fErrTop').innerHTML = '';
  });
  f.addEventListener('change', e => { const n = e.target.name; if (n === 'tanggal' || n === 'shift') { F[n] = e.target.value; upd(); } });
  $('#kat').onclick = e => {
    const b = e.target.closest('[data-kat]'); if (!b) return;
    F.kategori = b.dataset.kat;
    $$('#kat .chip').forEach(c => { const on = c === b; c.setAttribute('aria-pressed', on); c.setAttribute('aria-checked', on); c.innerHTML = '<span>' + esc(c.textContent) + '</span>' + (on ? ic('check', 's16') : ''); c.classList.remove('err'); });
    clearErr('kategori'); upd();
  };
  function staPrev() {
    const ok = ['kmAwal', 'mAwal', 'kmAkhir', 'mAkhir'].every(k => F[k] !== '' && F[k] != null);
    const a = (+F.kmAwal) * 1000 + (+F.mAwal), b = (+F.kmAkhir) * 1000 + (+F.mAkhir);
    $('#staPrev').textContent = ok ? 'STA ' + staR(Math.min(a, b), Math.max(a, b)) + ' · Km ' + kmList(Math.min(a, b), Math.max(a, b)).join(', ') : 'STA belum lengkap';
  }

  // unit
  function renderUnits() {
    const tipe = M('TIPE_UNIT'), units = M('UNIT');
    const chosen = F.units.map(u => u.no);
    $('#units').innerHTML = F.units.map((u, i) =>
      '<div class="sub" data-i="' + i + '"><div class="grid2 tight">' +
      '<label class="field sm"><span>Tipe unit</span><select class="in" data-u="tipe"><option value="">Pilih tipe</option>' + tipe.map(t => '<option' + (t.k === u.tipe ? ' selected' : '') + ' value="' + esc(t.k) + '">' + esc(t.l) + '</option>').join('') + '</select></label>' +
      '<label class="field sm"><span>No. unit</span><select class="in" data-u="no"' + (u.tipe ? '' : ' disabled') + '><option value="">' + (u.tipe ? 'Pilih No.' : '—') + '</option>' +
      units.filter(x => x.g === u.tipe).map(x => '<option' + (x.k === u.no ? ' selected' : '') + ' value="' + esc(x.k) + '"' + (x.k !== u.no && chosen.indexOf(x.k) >= 0 ? ' disabled' : '') + '>' + esc(x.l) + (x.k !== u.no && chosen.indexOf(x.k) >= 0 ? ' (sudah dipilih)' : '') + '</option>').join('') + '</select></label></div>' +
      '<div data-err="units.' + i + '"></div>' +
      (F.units.length > 1 ? '<button type="button" class="btn btn-sm btn-danger" style="align-self:flex-end" data-del="' + i + '">Hapus</button>' : '') + '</div>').join('');
    $('#unitCount').textContent = F.units.filter(u => u.no).length + ' unit';
    showErrs();
  }
  $('#units').addEventListener('change', e => {
    const row = e.target.closest('[data-i]'); if (!row) return;
    const i = +row.dataset.i, k = e.target.dataset.u;
    F.units[i][k] = e.target.value;
    if (k === 'tipe') F.units[i].no = '';
    clearErr('units.' + i); clearErr('units'); renderUnits(); renderKendala(); upd();
  });
  $('#units').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (!d) return; F.units.splice(+d.dataset.del, 1); renderUnits(); renderKendala(); upd(); });
  $('#addUnit').onclick = () => { F.units.push({ tipe: '', no: '' }); renderUnits(); upd(); const last = $$('#units [data-u=tipe]').pop(); if (last) last.focus(); };

  // kendala
  function durasi(k) { const p = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : -1; }; const a = p(k.mulai), b = p(k.selesai); return a < 0 || b < 0 ? null : (b - a + 1440) % 1440; }
  function renderKendala() {
    const unitOpts = F.units.filter(u => u.no).map(u => u.no);
    $('#kendala').innerHTML = F.kendala.length ? F.kendala.map((k, i) => {
      const d = durasi(k);
      return '<div class="sub" data-i="' + i + '"><label class="field sm"><span>Jenis kendala</span><select class="in" data-k="jenis"><option value="">Pilih jenis</option>' + M('KENDALA').map(j => '<option' + (j.k === k.jenis ? ' selected' : '') + ' value="' + esc(j.k) + '">' + esc(j.l) + '</option>').join('') + '</select></label>' +
        '<div class="grid2 tight"><label class="field sm"><span>Jam mulai</span><input class="in num" type="time" data-k="mulai" value="' + esc(k.mulai) + '"></label><label class="field sm"><span>Jam selesai</span><input class="in num" type="time" data-k="selesai" value="' + esc(k.selesai) + '"></label></div>' +
        '<label class="field sm"><span>No. unit terkait (opsional)</span><select class="in" data-k="no"><option value="">Semua unit / cuaca</option>' + unitOpts.map(n => '<option' + (n === k.no ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>' +
        '<div class="row between"><span class="cap num">' + (d === null ? 'Durasi: —' : 'Durasi: ' + fMenit(d) + (k.selesai < k.mulai ? ' (melewati tengah malam)' : '')) + '</span>' +
        '<button type="button" class="btn btn-sm btn-danger" data-del="' + i + '">Hapus kendala</button></div><div data-err="kendala.' + i + '"></div></div>';
    }).join('') : '<p class="cap" style="margin:0">Tidak ada kendala. Tambahkan bila ada hujan, unit breakdown, atau hambatan lain.</p>';
    const tot = F.kendala.reduce((s, k) => s + (durasi(k) || 0), 0);
    $('#kendTot').textContent = tot ? 'Total ' + fMenit(tot) : '';
    showErrs();
  }
  $('#kendala').addEventListener('change', e => {
    const row = e.target.closest('[data-i]'); if (!row) return;
    F.kendala[+row.dataset.i][e.target.dataset.k] = e.target.value;
    clearErr('kendala.' + row.dataset.i); renderKendala(); upd();
  });
  $('#kendala').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (!d) return; F.kendala.splice(+d.dataset.del, 1); renderKendala(); upd(); });
  $('#addKend').onclick = () => { F.kendala.push({ jenis: '', mulai: '', selesai: '', no: '' }); renderKendala(); upd(); };

  // foto
  function renderFoto() {
    const max = setNum('MAKS_FOTO', 3), used = F.photos.length + F.fotoLama.length;
    $('#fotoLbl').textContent = used >= max ? 'Batas ' + max + ' foto tercapai' : 'Tambah foto (' + used + ' dari ' + max + ')';
    $('#addFoto').style.opacity = used >= max ? .55 : 1; $('#fotoIn').disabled = used >= max;
    $('#thumbs').innerHTML = F.fotoLama.map((p, i) => '<div class="thumb" data-lama="' + i + '"><img alt="Foto tersimpan ' + (i + 1) + '" data-fid="' + esc(p.id) + '"><button type="button" class="x" aria-label="Hapus foto tersimpan ' + (i + 1) + '">' + ic('x', 's16') + '</button></div>').join('') +
      F.photos.map((p, i) => '<div class="thumb" data-baru="' + i + '"><img src="' + p.data + '" alt="Foto baru ' + (i + 1) + '"><button type="button" class="x" aria-label="Hapus foto baru ' + (i + 1) + '">' + ic('x', 's16') + '</button></div>').join('');
    $$('#thumbs img[data-fid]').forEach(im => fotoCached(im.dataset.fid).then(u => { im.src = u; }).catch(() => { }));
  }
  $('#fotoIn').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const data = await compressImage(file, 1280, Math.min(setNum('MAKS_FOTO_KB', 700), 650));
      F.photos.push({ k: uuid(), data }); renderFoto(); upd();
    } catch (ex) { toast('Foto tidak dapat diproses. Coba foto lain.', 'err'); }
  };
  $('#thumbs').onclick = async e => {
    const x = e.target.closest('.x'); if (!x) return;
    const t = x.closest('.thumb');
    if (t.dataset.baru != null) { F.photos.splice(+t.dataset.baru, 1); renderFoto(); upd(); return; }
    const p = F.fotoLama[+t.dataset.lama];
    if (!(await confirmSheet('Hapus foto tersimpan?', 'Foto akan dihapus dari laporan ' + esc(F.editId) + '.', 'Hapus foto', true))) return;
    try { const r = await api('foto.delete', { idFoto: p.id }); F.fotoLama.splice(+t.dataset.lama, 1); if (r.row) mineUpsert(r.row); renderFoto(); upd(); toast('Foto dihapus.'); }
    catch (ex) { toast(ex.message, 'err'); }
  };

  // error helpers
  function clearErr(k) { delete Form.errs[k]; const el = f.querySelector('[data-err="' + k + '"]'); if (el) el.innerHTML = ''; const inp = f.querySelector('[name="' + k + '"]'); if (inp) inp.classList.remove('err'); }
  function showErrs() {
    $$('[data-err]', f).forEach(el => { const m = Form.errs[el.dataset.err]; el.innerHTML = m ? '<div class="ferr">' + esc(m) + '</div>' : ''; });
    Object.keys(Form.errs).forEach(k => { const inp = f.querySelector('[name="' + k + '"]'); if (inp) inp.classList.add('err'); });
    if (Form.errs.kategori) $$('#kat .chip').forEach(c => c.classList.add('err'));
  }
  function validate() {
    const e = {}, t = todayWIB();
    if (!F.tanggal) e.tanggal = 'Tanggal wajib diisi.';
    else if (F.tanggal > t) e.tanggal = 'Tanggal tidak boleh di masa depan.';
    else if (!F.editId && F.tanggal < todayWIB(-setNum('MUNDUR_HARI', 2))) e.tanggal = 'Tanggal maksimal ' + setNum('MUNDUR_HARI', 2) + ' hari ke belakang.';
    if (!F.shift) e.shift = 'Pilih shift.';
    if (!F.kategori) e.kategori = 'Pilih kategori aktivitas.';
    [['kmAwal', 78, 'Km 0–78.'], ['kmAkhir', 78, 'Km 0–78.'], ['mAwal', 999, 'Meter 0–999.'], ['mAkhir', 999, 'Meter 0–999.']].forEach(x => {
      const v = F[x[0]]; if (v === '' || v == null || isNaN(+v) || +v < 0 || +v > x[1]) e[x[0]] = x[2];
    });
    if (!e.kmAwal && !e.kmAkhir && !e.mAwal && !e.mAkhir && Math.max(+F.kmAwal * 1000 + +F.mAwal, +F.kmAkhir * 1000 + +F.mAkhir) > 78000) e.mAkhir = 'STA tertinggi 78+000.';
    if (!F.units.length) e.units = 'Tambahkan minimal satu unit.';
    F.units.forEach((u, i) => { if (!u.tipe) e['units.' + i] = 'Pilih tipe unit.'; else if (!u.no) e['units.' + i] = 'Pilih No. unit.'; });
    F.kendala.forEach((k, i) => {
      const d = durasi(k);
      if (!k.jenis) e['kendala.' + i] = 'Pilih jenis kendala.';
      else if (!k.mulai || !k.selesai) e['kendala.' + i] = 'Jam mulai dan jam selesai wajib diisi berpasangan.';
      else if (!d) e['kendala.' + i] = 'Durasi kendala harus lebih dari 0 menit.';
    });
    if (F.keterangan.length > 500) e.keterangan = 'Maksimal 500 karakter.';
    return e;
  }

  f.onsubmit = async e => {
    e.preventDefault();
    Form.errs = validate();
    showErrs();
    const n = Object.keys(Form.errs).length;
    if (n) {
      $('#fErrTop').innerHTML = '<div class="banner err" role="alert">' + ic('alert') + '<span>' + n + ' isian perlu diperbaiki.</span></div>';
      const first = f.querySelector('.ferr'); if (first) first.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    $('#fErrTop').innerHTML = '';
    const payload = { idKlien: F.idKlien, tanggal: F.tanggal, shift: F.shift, kategori: F.kategori, kmAwal: +F.kmAwal, mAwal: +F.mAwal, kmAkhir: +F.kmAkhir, mAkhir: +F.mAkhir,
      units: F.units.map(u => ({ tipe: u.tipe, no: u.no })), kendala: F.kendala.map(k => ({ jenis: k.jenis, mulai: k.mulai, selesai: k.selesai, no: k.no })), keterangan: F.keterangan.trim() };
    if (F.editId) payload.id = F.editId;
    const item = { k: F.idKlien, type: F.editId ? 'update' : 'save', payload, photos: F.photos.map(p => ({ k: p.k, data: p.data })), status: 'pending', created: Date.now(), id: null };
    if (F.editId) item.editOf = F.editId;
    const wasEdit = !!F.editId;
    await Outbox.add(item);
    await Form.clear();
    toast(navigator.onLine ? (wasEdit ? 'Perubahan dikirim...' : 'Laporan dikirim...') : 'Tidak ada sinyal. Laporan disimpan di perangkat dan dikirim otomatis.', navigator.onLine ? 'info' : 'warn', 2500);
    if (wasEdit) go(App.rc === 'ADM' ? 'rekap' : 'mine'); else { viewInput({}); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  };
  $('#fReset').onclick = async () => {
    if (F.editId) { await Form.clear(); go(App.rc === 'ADM' ? 'rekap' : 'mine'); return; }
    if (!(await confirmSheet('Kosongkan form?', 'Semua isian draf akan dihapus.', 'Kosongkan', true))) return;
    await Form.clear(); viewInput({});
  };
  const be = $('#fBatalEdit'); if (be) be.onclick = () => $('#fReset').click();

  $('#ketCount').textContent = F.keterangan.length + ' / 500';
  staPrev(); renderUnits(); renderKendala(); renderFoto(); showErrs();
  if (params.foto) setTimeout(() => $('#secFoto').scrollIntoView({ behavior: 'smooth' }), 100);
}

// ================================================================ LAPORAN SAYA
function editInfo(r, editJam) {
  if (r[DS.st] !== 'Aktif') return { cls: 'p-err', txt: 'Dibatalkan', can: false };
  const left = r[DS.ts] + editJam * 3600e3 - (Date.now() + (window.CLOCK_OFF || 0));
  if (left <= 0) return { cls: 'p-lock', txt: 'Terkunci', can: false, icon: 'lock' };
  const h = Math.floor(left / 3600e3), m = Math.floor(left % 3600e3 / 60000);
  return { cls: 'p-ok', txt: 'Bisa diedit · sisa ' + (h ? h + ' jam' : m + ' mnt'), can: true };
}
function lapCardBody(r, opt) {
  opt = opt || {};
  return '<p class="meta"><b style="color:var(--text)">' + esc(mLabel('KATEGORI', r[DS.kat])) + '</b> · <span class="sta">STA ' + staR(r[DS.min], r[DS.max]) + '</span></p>' +
    (opt.gl ? '<p class="meta">Pelapor: ' + esc(nameOf(r[DS.gl])) + '</p>' : '') +
    '<p class="meta">Unit: ' + esc(r[DS.unit] || '-') + '</p>' +
    '<div class="tags">' + (r[DS.menit] ? '<span class="pill p-warn">' + ic('clock', 's16') + ' Kendala: ' + fMenit(r[DS.menit]) + '</span>' : '<span class="pill p-lock">Kendala: tidak ada</span>') +
    '<span class="pill p-info">' + ic('image', 's16') + ' ' + r[DS.foto] + ' Foto</span></div>';
}

async function viewMine() {
  const s = Session.get();
  const m = mineGet();
  const box = await Outbox.list();
  const editJam = m.editJam || setNum('EDIT_JAM', 24);
  const pend = box.map(it => {
    const p = it.payload, a = p.kmAwal * 1000 + p.mAwal, b = p.kmAkhir * 1000 + p.mAkhir;
    return '<article class="card lcard" style="border-left:4px solid var(--accent)"><div class="row between"><h3>' + fTgl(p.tanggal) + ' · ' + esc(p.shift) + '</h3>' +
      (it.status === 'error' ? '<span class="pill p-err">Gagal kirim</span>' : '<span class="pill p-warn">' + ic('upload', 's16') + ' Menunggu kirim</span>') + '</div>' +
      '<p class="meta"><b style="color:var(--text)">' + esc(p.kategori) + '</b> · <span class="sta">STA ' + staR(Math.min(a, b), Math.max(a, b)) + '</span>' + (it.type === 'update' ? ' · perubahan ' + esc(p.id) : '') + '</p>' +
      (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') + '<div class="acts"><button class="btn btn-sm btn-sec" data-act="sync">Lihat antrean</button></div></article>';
  }).join('');
  const rows = m.rows;
  const page = shell('mine',
    '<div class="row between"><span class="cap">' + (rows.length ? rows.length + ' laporan · terbaru di atas' : '') + '</span><button class="btn btn-sm btn-ghost" id="mRef">' + ic('refresh', 's16') + ' Perbarui</button></div>' +
    pend + (rows.length ? rows.map(r => {
      const ei = editInfo(r, editJam);
      return '<article class="card lcard" data-id="' + esc(r[DS.id]) + '"><div class="row between" style="align-items:flex-start"><h3>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.shift]) + '</h3><span class="pill ' + ei.cls + '">' + (ei.icon ? ic(ei.icon, 's16') : '') + esc(ei.txt) + '</span></div>' +
        lapCardBody(r) +
        '<div class="acts"><button class="btn btn-sm btn-sec" data-m="detail">Detail</button>' +
        (ei.can ? '<button class="btn btn-sm btn-sec" data-m="edit">' + ic('pencil', 's16') + ' Edit</button>' + (r[DS.foto] < setNum('MAKS_FOTO', 3) ? '<button class="btn btn-sm btn-sec" data-m="foto">' + ic('camera', 's16') + ' Tambah foto</button>' : '') + '<button class="btn btn-sm btn-danger" data-m="cancel">Batalkan</button>' : '') + '</div></article>';
    }).join('') : (pend ? '' : '<div class="card"><div class="empty">' + ic('clipboard') + '<h3>Belum ada laporan</h3><p class="b-md">Laporan harian yang Anda kirim akan muncul di sini.</p><a class="btn btn-primary" href="#/input">Buat laporan pertama</a></div></div>')));
  page.onclick = async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id;
    const r = m.rows.find(x => x[DS.id] === id);
    if (b.dataset.m === 'detail') showDetail(r);
    if (b.dataset.m === 'edit') go('input', { edit: id });
    if (b.dataset.m === 'foto') go('input', { edit: id, foto: 1 });
    if (b.dataset.m === 'cancel') cancelSheet(r, () => viewMine());
  };
  $('#mRef').onclick = () => refreshMine(true);
  if (!viewMine._fresh || Date.now() - viewMine._fresh > 30000) refreshMine(false);
  void s;
}
async function refreshMine(manual) {
  const s = Session.get();
  try {
    const d = await api('lap.mine', {});
    viewMine._fresh = Date.now();
    const old = JSON.stringify(mineGet().rows);
    LS.set('mine:' + s.user.username, d);
    if (App.route === 'mine' && (manual || old !== JSON.stringify(d.rows))) viewMine();
    if (manual) toast('Data diperbarui.');
  } catch (e) { if (manual) toast(e.message, 'err'); }
}

function cancelSheet(r, after) {
  const el = openSheet('<h2 class="h-sm">Batalkan laporan?</h2><p class="b-md muted">' + esc(r[DS.id]) + ' · ' + fTgl(r[DS.tgl]) + '. Laporan tidak dihapus dari sistem, tetapi statusnya menjadi Dibatalkan dan tidak masuk riwayat maupun rekap aktif.</p>' +
    '<label class="field" style="margin-top:12px"><span>Alasan pembatalan (opsional)</span><input class="in" id="cAlasan" maxlength="200" placeholder="Contoh: Salah input rentang STA"></label>' +
    '<div class="grid2" style="margin-top:16px"><button class="btn btn-sec" data-c="no">Kembali</button><button class="btn btn-danger-solid" data-c="yes">Ya, batalkan</button></div>', { label: 'Batalkan laporan' });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    if (b.dataset.c === 'no') return closeSheet();
    b.disabled = true; b.textContent = 'Membatalkan...';
    try { const d = await api('lap.cancel', { id: r[DS.id], alasan: $('#cAlasan').value }); mineUpsert(d.row); if (window.Review) Review.dsUpsert(d.row); closeSheet(); toast('Laporan dibatalkan.'); after && after(d.row); }
    catch (ex) { toast(ex.message, 'err'); b.disabled = false; b.textContent = 'Ya, batalkan'; }
  });
}

// ================================================================ DETAIL (bottom sheet)
const _detailCache = {};
async function showDetail(r, opt) {
  opt = opt || {};
  const head = '<div class="row between"><span class="idtag">' + esc(r[DS.id]) + '</span><button class="icon-btn" data-d="close" aria-label="Tutup detail">' + ic('x') + '</button></div>' +
    '<h2 class="h-sm" style="margin:4px 0 12px">' + esc(mLabel('KATEGORI', r[DS.kat])) + '</h2>' +
    (r[DS.st] !== 'Aktif' ? '<div class="banner err" style="margin-bottom:12px">' + ic('alert') + '<span>Laporan dibatalkan</span></div>' : '') +
    '<div class="kv"><div><span>Tanggal</span><strong>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.shift]) + '</strong></div><div><span>STA</span><strong>' + staR(r[DS.min], r[DS.max]) + '</strong></div>' +
    '<div><span>Group Leader</span><strong>' + esc(nameOf(r[DS.gl])) + '</strong></div><div><span>Unit</span><strong>' + esc(r[DS.unit] || '-') + '</strong></div>' +
    '<div><span>Segmen Km</span><strong>' + kmList(r[DS.min], r[DS.max]).join(', ') + '</strong></div><div><span>Diinput</span><strong>' + fWaktu(r[DS.ts]) + '</strong></div></div>';
  const el = openSheet(head + '<div id="dBody" style="margin-top:12px"><div class="sk" style="height:60px"></div></div>', { label: 'Detail laporan' });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    if (b.dataset.d === 'close') closeSheet();
    if (b.dataset.d === 'foto') {
      const box = b.nextElementSibling;
      if (!box.classList.contains('hidden')) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      if (!box.querySelector('img')) {
        box.innerHTML = '<div class="sk" style="height:160px"></div>';
        try { const u = await fotoCached(b.dataset.id); box.innerHTML = '<img class="photo-full" src="' + u + '" alt="Foto lapangan ' + esc(b.dataset.id) + '">'; }
        catch (ex) { box.innerHTML = '<div class="ferr">' + esc(ex.message) + '</div>'; }
      }
    }
    if (b.dataset.d === 'act' && opt.onAction) opt.onAction(b.dataset.a, r);
  });
  const ck = r[DS.id] + '|' + r[DS.u];
  try {
    const d = _detailCache[ck] || await api('lap.detail', { id: r[DS.id] });
    _detailCache[ck] = d;
    if (!$('#dBody')) return;
    $('#dBody').innerHTML =
      '<div class="stack sm"><h3 class="l-md c-primary" style="margin:0">Kendala</h3>' + (d.kendala.length ? d.kendala.map(k => '<p class="b-md" style="margin:0">' + esc(mLabel('KENDALA', k.jenis)) + (k.no ? ' (' + esc(k.no) + ')' : '') + ' · <span class="num">' + esc(k.mulai) + ' – ' + esc(k.selesai) + '</span> (' + fMenit(k.durasi) + ')' + (k.ket ? ' — ' + esc(k.ket) : '') + '</p>').join('') : '<p class="b-md muted" style="margin:0">Tidak ada kendala</p>') +
      '<h3 class="l-md c-primary" style="margin:8px 0 0">Keterangan</h3><p class="b-md" style="margin:0;white-space:pre-line">' + (d.row[DS.ket] ? esc(d.row[DS.ket]) : '<span class="muted">—</span>') + '</p>' +
      (d.alasanBatal ? '<p class="b-md" style="margin:0"><b>Alasan batal:</b> ' + esc(d.alasanBatal) + '</p>' : '') +
      (d.diubahOleh ? '<p class="cap" style="margin:0">Terakhir diubah ' + fWaktu(d.diubahPada) + ' oleh ' + esc(nameOf(d.diubahOleh)) + '</p>' : '') +
      (d.foto.length ? '<h3 class="l-md c-primary" style="margin:8px 0 0">Foto (' + d.foto.length + ')</h3>' + d.foto.map((f, i) => '<button class="btn btn-sec btn-block" data-d="foto" data-id="' + esc(f.id) + '">' + ic('image') + ' Lihat foto ' + (i + 1) + '</button><div class="hidden"></div>').join('') : '') +
      (opt.actions || '') +
      '<button class="btn btn-primary btn-block" data-d="close" style="margin-top:8px">Tutup</button></div>';
  } catch (e) { if ($('#dBody')) $('#dBody').innerHTML = '<div class="ferr">' + esc(e.message) + '</div>'; }
}

// ================================================================ RIWAYAT PER KM
const _kmCache = {};
function viewKm(params) {
  const last = params.km != null ? +params.km : LS.get('lastKm', 0);
  const page = shell('km',
    '<section class="card"><span class="l-md">Pilih Segmen Km (0 – 78)</span><div class="stepper" style="margin-top:8px">' +
    '<button class="btn btn-sec" id="kMin" aria-label="Kurangi Km">' + ic('minus', 's24') + '</button>' +
    '<input class="in num" id="kIn" type="number" inputmode="numeric" pattern="[0-9]*" min="0" max="78" value="' + last + '" aria-label="Nomor Km">' +
    '<button class="btn btn-sec" id="kPlus" aria-label="Tambah Km">' + ic('plus', 's24') + '</button></div>' +
    '<button class="btn btn-primary btn-block" id="kGo" style="margin-top:12px">Tampilkan ' + setNum('RIWAYAT_N', 15) + ' aktivitas terbaru</button></section>' +
    '<p class="cap" id="kCap" style="margin:0" aria-live="polite"></p><div class="stack" id="kList"></div>');
  const inp = $('#kIn');
  const clamp = v => Math.max(0, Math.min(78, Math.round(+v || 0)));
  const show = () => { const km = clamp(inp.value); inp.value = km; LS.set('lastKm', km); loadKm(km); };
  const step = d => { inp.value = clamp(+inp.value + d); show(); };
  $('#kMin').onclick = () => step(-1); $('#kPlus').onclick = () => step(1);
  $('#kGo').onclick = show;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') show(); });
  $('#kList').onclick = e => { const c = e.target.closest('[data-id]'); if (!c) return; const r = (_kmCache[c.dataset.km] || {}).rows.find(x => x[DS.id] === c.dataset.id); if (r) showDetail(r); };
  show();
  void page;
}
async function loadKm(km) {
  const list = $('#kList'), cap = $('#kCap');
  const render = d => {
    if (!list || App.route !== 'km') return;
    cap.textContent = d.rows.length ? d.rows.length + ' aktivitas terbaru yang melewati Km ' + km + (d.total > d.rows.length ? ' (dari ' + d.total + ')' : '') : '';
    list.innerHTML = d.rows.length ? d.rows.map(r => '<article class="card lcard click" tabindex="0" role="button" data-id="' + esc(r[DS.id]) + '" data-km="' + km + '"><div class="row between" style="align-items:flex-start"><h3>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.shift]) + '</h3><span class="pill p-info">' + esc(mLabel('KATEGORI', r[DS.kat])) + '</span></div>' + lapCardBody(r, { gl: true }).replace(/<p class="meta"><b[^<]*<\/b> · /, '<p class="meta">') + '</article>').join('')
      : '<div class="card"><div class="empty">' + ic('pin') + '<h3>Belum ada aktivitas</h3><p class="b-md">Tidak ada aktivitas aktif yang melewati Km ' + km + '.</p></div></div>';
  };
  // Peninjau/Admin: dihitung lokal dari dataset (tanpa server)
  if (App.rc !== 'GL' && window.Review && Review.hasDs()) { const d = Review.kmHistory(km, setNum('RIWAYAT_N', 15)); _kmCache[km] = d; render(d); return; }
  const c = _kmCache[km];
  if (c) render(c); else list.innerHTML = [1, 2, 3].map(() => '<div class="card"><div class="sk" style="height:20px;width:55%"></div><div class="sk" style="height:14px;width:85%;margin-top:12px"></div><div class="sk" style="height:14px;width:60%;margin-top:8px"></div></div>').join('');
  if (c && Date.now() - c.t < 60000) return;
  try { const d = await api('km.history', { km }); d.t = Date.now(); _kmCache[km] = d; if (+$('#kIn').value === km) render(d); }
  catch (e) { if (!c) list.innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(e.message) + '</span></div>'; }
}

// ================================================================ PANDUAN
function viewPanduan() {
  const items = (App.boot && App.boot.panduan) || [];
  const page = shell('panduan', items.map((p, i) => '<article class="card acc" aria-expanded="' + (i === 0) + '"><button class="acc-h" aria-controls="acc' + i + '"><h2 class="t-md">' + (i + 1) + '. ' + esc(p.judul) + '</h2>' + ic('chevd', 'chev') + '</button><div class="acc-b" id="acc' + i + '">' + esc(p.isi) + '</div></article>').join('') +
    (App.installPrompt ? '<button class="btn btn-sec btn-block" id="pInstall">' + ic('smartphone') + ' Pasang aplikasi di HP</button>' : '') +
    '<button class="btn btn-ghost btn-block mob-only" data-act="logout">' + ic('logout') + ' Keluar</button>');
  page.onclick = e => { const b = e.target.closest('.acc-h'); if (!b) return; const a = b.closest('.acc'); a.setAttribute('aria-expanded', a.getAttribute('aria-expanded') !== 'true'); };
  const pi = $('#pInstall'); if (pi) pi.onclick = () => { App.installPrompt.prompt(); App.installPrompt = null; pi.remove(); };
}

// ================================================================ PWA
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); App.installPrompt = e; });
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Versi baru tersedia — tutup & buka ulang aplikasi untuk memperbarui.', 'info', 8000); });
    });
  }).catch(() => { }));
}

start();
