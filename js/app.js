/* HARPA (dulu RAMS) — app.js: router, shell, login, Group Leader (Input, Laporan Saya), Historical Maintenance, Historical BD, Panduan, antrean kirim. */
'use strict';

const APP_NAMA = 'HARPA', APP_PANJANG = 'Hauling, Road &amp; Port Activity';

const App = {
  boot: null,          // data boot (master, pengaturan, panduan, nama pengguna)
  rc: null,            // kode peran: GL | UH | SH | ADM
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
// [rute, label, ikon, label pendek nav HP, (tidak dipakai), warna ubin, kelompok]
// V1.6: menu umum (berlaku untuk ketiga sub section) lebih dulu, lalu kelompok Road Maintenance (kolom ke-7 = 'RM')
const N_ = {
  input: ['input', 'Input', 'pencil', '', false, 'navy', ''], mine: ['mine', 'Laporan Saya', 'clipboard', 'Laporan', false, 'navy', ''], lineup: ['lineup', 'Line Up', 'users', '', false, 'blue', ''], dop: ['dop', 'Daily Operation Plan', 'calendar', 'Daily Plan', false, 'green', ''], lph: ['lph', 'Laporan Pekerjaan Harian', 'layers', 'LPH', false, 'purple', ''], aturan: ['aturan', 'Kompetensi & Peraturan', 'award', 'Kompetensi', false, 'orange', ''],
  dash: ['dash', 'Dashboard', 'dash', '', false, 'blue', 'RM'], rekap: ['rekap', 'Rekap', 'table', '', false, 'purple', 'RM'], km: ['km', 'Historical Maintenance', 'pin', 'Hist. Maint.', false, 'blue', 'RM'], bd: ['bd', 'Historical BD', 'wrench', 'Hist. BD', false, 'red', 'RM'], air: ['air', 'Historical Air', 'drop', 'Hist. Air', false, 'blue', 'RM'], gravel: ['gravel', 'Historical Gravel', 'gravel', 'Hist. Gravel', false, 'orange', 'RM'],
  admin: ['admin', 'Pengaturan', 'shield', '', false, 'navy', ' '], panduan: ['panduan', 'Panduan', 'book', '', false, 'navy', ' ']
};
const NAV = {};
[['GL', 'input mine lineup dop lph km bd air gravel panduan'], ['UH', 'input mine lineup dop lph aturan dash rekap km bd air gravel panduan'], ['SH', 'lineup dop lph aturan dash rekap km bd air gravel panduan'], ['ADM', 'lineup dop lph aturan dash rekap km bd air gravel admin panduan']].forEach(x => { NAV[x[0]] = x[1].split(' ').map(k => N_[k]); });
/** V1.4.3: menu sesuai peran; Dashboard & Rekap tampil hanya bila akunnya diizinkan (CAN.ds). */
function navList() {
  const nav = (NAV[App.rc] || []).filter(n => bukaModul(n[0])).filter(n => (n[0] !== 'dash' && n[0] !== 'rekap') || CAN.ds(App.rc)).filter(n => n[0] !== 'lineup' || App.rc === 'ADM' || !App.boot || LineUpUI.siap()); // V1.6.4: Line Up muncul setelah servernya siap
  if (CAN.ds(App.rc) && !nav.some(n => n[0] === 'dash')) {
    const i = nav.findIndex(n => n[6] === 'RM');
    nav.splice(i < 0 ? nav.length : i, 0, ['dash', 'Dashboard', 'dash', '', false, 'blue', 'RM'], ['rekap', 'Rekap', 'table', '', false, 'purple', 'RM']);
  }
  return nav;
}
const SHORT = { lineup: 'Line Up', air: 'Hist. Air', gravel: 'Hist. Gravel', input: 'Input Laporan', km: 'Hist. Maintenance', rekap: 'Rekap', dash: 'Dashboard', dop: 'Daily Plan', lph: 'LPH', aturan: 'Kompetensi' };
const TITLES = { lineup: 'Line Up Kepengawasan', aturan: 'Kompetensi & Peraturan', dop: 'Daily Operation Plan', lph: 'Laporan Pekerjaan Harian', input: 'Input Laporan', mine: 'Laporan Saya', km: 'Historical Maintenance', bd: 'Historical BD', air: 'Historical Air', gravel: 'Historical Supply – Usage Gravel', panduan: 'Panduan', dash: 'Dashboard Road Maintenance', rekap: 'Rekap Road Maintenance', admin: 'Pengaturan' };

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
  const nav = navList();
  const u = s.user;
  const sideMin = !!LS.get('sideMin');
  const bellBtn = cls => '<button class="bell ' + (cls || '') + '" data-act="bell" aria-label="Notifikasi">' + ic('bell') + '<span class="badge hidden"></span></button>';
  const side = '<aside class="sidebar">' +
    '<div class="sb-logo"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span>' +
    '<button type="button" class="sb-tog" data-act="sidetog" aria-expanded="' + !sideMin + '" aria-label="' + (sideMin ? 'Tampilkan menu samping' : 'Sembunyikan menu samping') + '" title="' + (sideMin ? 'Tampilkan menu samping' : 'Sembunyikan menu samping') + '">' + ic(sideMin ? 'sidebaro' : 'sidebar') + '</button></div>' +
    '<div class="sb-brand">' + tile('route', 'navy', 'solid', 'lg') + '<div><b>' + APP_NAMA + '</b><small>' + APP_PANJANG + '</small></div></div>' +
    '<nav aria-label="Menu utama">' + nav.map((n, i) => (n[6] !== (nav[i - 1] || [])[6] && i ? (n[6] === 'RM' ? '<p class="sb-grp"><span>Road Maintenance</span></p>' : '<p class="sb-grp kosong"></p>') : '') + '<a href="#/' + n[0] + '" class="' + (n[0] === name ? 'on' : '') + '"' + (n[0] === name ? ' aria-current="page"' : '') + ' title="' + esc(n[1]) + '">' + tile(n[2], n[5], 'solid', 'sm') + '<span>' + n[1] + '</span></a>').join('') + '</nav>' +
    '<div class="sb-user"><span class="av">' + esc(initials(u.nama)) + '</span><div class="who" title="' + esc(u.nama) + '"><b>' + esc(u.nama) + '</b><span>' + esc(u.peran) + '</span></div>' +
    '<button class="icon-btn" data-act="usermenu" aria-label="Akun &amp; PIN">' + ic('user') + '</button><button class="icon-btn" data-act="logout" aria-label="Keluar">' + ic('logout') + '</button></div></aside>';
  const top = '<header class="topbar"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span>' +
    '<h1 class="h-sm">' + esc(SHORT[name] || TITLES[name] || APP_NAMA) + '</h1><span id="syncSlot"></span>' +
    '<button class="tb-btn" data-act="search" aria-label="Cari">' + ic('search') + '</button>' + bellBtn() +
    '<button class="icon-btn" data-act="usermenu" aria-label="Akun: ' + esc(u.nama) + '"><span class="avatar">' + esc(initials(u.nama)) + '</span></button></header>';
  // V1.3: semua menu di navigasi bawah HP, bisa digeser kiri-kanan (menu aktif digeser ke tengah)
  const bottom = '<nav class="bottomnav" aria-label="Navigasi utama">' + nav.map(n => '<a href="#/' + n[0] + '" class="' + (n[0] === name ? 'on' : '') + '"' + (n[0] === name ? ' aria-current="page"' : '') + (n[3] ? ' aria-label="' + n[1] + '"' : '') + '>' + tile(n[2], n[5], 'solid', 'sm') + '<span>' + (n[3] || n[1]) + '</span></a>').join('') + '</nav>';
  const primary = CAN.input(App.rc) ? (name !== 'input' ? '<a class="btn btn-grad" href="#/input">' + ic('plus') + ' Laporan baru</a>' : '')
    : (name !== 'rekap' && CAN.ds(App.rc) ? '<a class="btn btn-grad" href="#/rekap">' + ic('download') + ' Rekap &amp; Unduh</a>' : '');
  const deskbar = '<div class="deskbar"><div><h1>' + esc(TITLES[name] || APP_NAMA) + '</h1><p class="b-md muted" id="deskSub" style="margin:4px 0 0"></p></div>' +
    '<div class="acts"><button class="search-trigger" data-act="search">' + ic('search') + '<span>Cari laporan, unit, STA…</span><kbd>Ctrl K</kbd></button>' + bellBtn() + primary + '</div></div>';
  $('#app').innerHTML = '<div class="layout has-side' + (sideMin ? ' side-min' : '') + '">' + side + top + '<main class="page" id="page"><div class="off-banner" id="offBan" role="status" hidden>' + ic('wifioff', 's16') + '<span></span></div>' + deskbar + siapBanner(name) + SubUI.bilah(name) + inner + '</main>' + bottom + '</div>';
  setDeskSub(DSUB[name]);
  navGeser();
  offBanner();
  updateSyncPill();
  Alerts.render();
  return $('#page');
}
// V1.6.1: server yang belum lengkap diberitahukan, bukan sekadar menyembunyikan pilihan RTP/Port atau menu Kompetensi
const siapKunci = b => JSON.stringify([b && b.siap, !!(b && b.sub), (b && b.sub && b.sub.izin) || [], (b && b.user && b.user.tutup) || []]);
function siapBanner(name) {
  if (!App.bootSegar || !App.boot || (App.rc !== 'ADM' && ['input', 'mine', 'dop', 'lph', 'aturan'].indexOf(name) < 0)) return '';
  const z = App.boot.siap;
  if (z && z.sub && z.atur) { // V1.6.2 – V1.6.8: hanya Admin, menu yang ada tetap bisa dipakai
    if ((z.rtp && z.rm && z.lu && z.pgw && z.pkh && z.ttd && z.risk) || App.rc !== 'ADM') return '';
    const tua = z.rtp === undefined ? 'V1.6.1' : z.rm === undefined ? 'V1.6.2' : z.lu === undefined ? 'V1.6.3' : z.pgw === undefined ? 'V1.6.4' : z.pkh === undefined ? 'V1.6.5' : z.ttd === undefined ? 'V1.6.6' : z.risk === undefined ? 'V1.6.7' : '';
    return '<div class="banner warn siap-b">' + ic('server') + '<span>' + (tua ? '<b>Server masih ' + tua + '.</b> Di Apps Script: ganti berkas backend, lalu Deploy, Kelola deployment, Versi baru.</span>' : '<b>' + (z.ttd ? 'Pilihan tingkat risiko (Critical, High, Medium, Low)' : z.pkh ? 'Pilihan Dibuat oleh dan Kepada, serta tanda tangan PKH,' : z.pgw ? 'Kegiatan RTP dari draft PKH 29 Des dan tanda tangan PKH' : z.lu ? 'Batas laporan susulan 10 hari dan kegiatan RTP yang baru' : z.rm ? 'Line up, area Patrol Zona, dan batas laporan 10 hari' : z.rtp ? 'Profil risiko, line up, dan batas laporan 10 hari' : 'Data awal PKH RTP, profil risiko, dan line up') + ' belum disiapkan di server.</b> Rencana dan laporan yang ada tidak berubah. Profil risiko yang lama dikosongkan, lalu dipilih ulang.</span><button class="btn btn-sm btn-primary" data-act="siapkan">Siapkan sekarang</button>') + '</div>';
  }
  const apa = !z || !z.sub ? 'RTP, Port, serta Kompetensi & Peraturan' : 'Kompetensi & Peraturan', adm = App.rc === 'ADM';
  return '<div class="banner warn siap-b">' + ic('server') + '<span>' + (!z ? '<b>Server masih versi lama.</b> ' + esc(apa) + ' belum bisa dipakai. ' + (adm ? 'Di Apps Script: ganti berkas backend, lalu Deploy, Kelola deployment, Versi baru.' : 'Beri tahu Admin.') : '<b>' + esc(apa) + ' belum disiapkan di server.</b> ' + (adm ? 'Data yang ada tidak berubah.' : 'Admin perlu membuka aplikasi dan menekan Siapkan sekarang.')) + '</span>' + (z && adm ? '<button class="btn btn-sm btn-primary" data-act="siapkan">Siapkan sekarang</button>' : '') + '</div>';
}
async function siapkan(b) {
  b.disabled = true; b.textContent = 'Menyiapkan…'; toast('Menyiapkan server. Bisa sampai 2 menit, jangan tutup aplikasi.', 'info', 8000);
  try { await api('admin.siapkan', {}, { timeout: 300000 }); toast('Server siap dipakai.', 'ok'); } catch (e) { toast(e.message, 'err', 8000); }
  await refreshBoot();
}
const DSUB = { dash: 'Pemeliharaan jalan hauling', input: 'Draf tersimpan otomatis di perangkat', mine: 'Laporan Anda, terbaru di atas · bisa diubah 24 jam setelah dikirim', km: 'Aktivitas terbaru yang melewati satu segmen Km', panduan: 'Cara mengisi laporan dan memakai aplikasi', admin: 'Pengguna, data master, panduan, sistem, audit log, dan migrasi' };
function setDeskSub(t) { const el = $('#deskSub'); if (el) el.textContent = t || ''; }
/** Navigasi bawah HP: menu aktif ke tengah + penanda pudar di tepi yang masih bisa digeser. */
function navGeser() {
  const nv = $('.bottomnav'); if (!nv) return;
  const upd = () => { nv.classList.toggle('fade-l', nv.scrollLeft > 4); nv.classList.toggle('fade-r', nv.scrollLeft + nv.clientWidth < nv.scrollWidth - 4); };
  const on = nv.querySelector('a.on'); if (on) nv.scrollLeft = on.offsetLeft - (nv.clientWidth - on.offsetWidth) / 2;
  nv.addEventListener('scroll', upd, { passive: true }); upd();
}
function sideToggle() {
  const min = !LS.get('sideMin'); LS.set('sideMin', min);
  const l = $('.layout.has-side'); if (l) l.classList.toggle('side-min', min);
  const b = $('.sb-tog'); if (b) { const t = min ? 'Tampilkan menu samping' : 'Sembunyikan menu samping'; b.setAttribute('aria-expanded', !min); b.setAttribute('aria-label', t); b.title = t; b.innerHTML = ic(min ? 'sidebaro' : 'sidebar'); }
  window.dispatchEvent(new Event('resize')); // grafik menyesuaikan lebar baru
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'logout') { e.preventDefault(); doLogout(); }
  if (act === 'usermenu') { e.preventDefault(); userMenu(); }
  if (act === 'sync') { e.preventDefault(); syncSheet(); }
  if (act === 'bell') { e.preventDefault(); bellSheet(); }
  if (act === 'search') { e.preventDefault(); openSearch(''); }
  if (act === 'siapkan') { e.preventDefault(); siapkan(a); }
  if (act === 'sidetog') { e.preventDefault(); sideToggle(); }
});

document.addEventListener('keydown', e => {
  if (!Session.get() || !App.boot) return;
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openSearch(''); }
});

// ================================================================ LONCENG (opsi B): antrean kirim + unit masih BD
// Data BD per rentang tanggal, dipakai bersama Historical BD, Dashboard, dan lonceng (segar 60 detik).
function bdRange(dari, sampai, force) {
  const k = dari + '|' + sampai, c = BdView.cache[k];
  if (c && !force && c.t && Date.now() - c.t < 60000) return Promise.resolve(c);
  if (c && c.p) return c.p;
  const p = api('bd.list', { dari, sampai }).then(d => { d.t = Date.now(); BdView.cache[k] = d; return d; });
  if (c) c.p = p;
  return p;
}
// Unit yang catatan BD terakhirnya berstatus "Masih BD" (baris sudah urut terbaru)
function masihBd(rows) {
  const seen = {}, out = [];
  rows.forEach(r => {
    const u = r[BD.unit]; if (!u) return;
    if (!seen[u]) { seen[u] = { unit: u, last: r, menit: 0 }; if (r[BD.st] === 'BD') out.push(seen[u]); }
    seen[u].menit += bdMenit(r);
  });
  return out;
}
// V1.2: unit yang AKTUAL masih BD sekarang (status terakhir per unit = BD), tanpa melihat kapan BD dimulai
const BdAktif = {
  t: 0, p: null,
  key() { const s = Session.get(); return 'bdAktif:' + (s ? s.user.username : ''); },
  rows() { const c = LS.get(this.key()); if (c && c.rows) return c.rows; return (App.boot && App.boot.bdAktif) || []; },
  set(rows) { LS.set(this.key(), { rows: rows || [], t: Date.now() }); },
  masih() { return this.rows().map(r => ({ unit: r[BD.unit], last: r, menit: bdMenit(r) })).sort((a, b) => b.menit - a.menit); },
  refresh(force) {
    if (!force && this.p) return this.p;
    if (!force && Date.now() - this.t < 60000) return Promise.resolve(this.rows());
    if (!bacaModul('bd')) { this.t = Date.now(); this.set([]); return Promise.resolve([]); } // V1.6.5
    this.p = api('bd.aktif', {}).then(d => { this.t = Date.now(); this.set(d.rows); return d.rows; }).catch(() => this.rows()).finally(() => { this.p = null; });
    return this.p;
  }
};
/** V1.5.4: BD & servis pada satu tanggal + shift, termasuk yang sudah ready. Dipakai mengisi kendala Laporan Harian; { unit: { 'GD 35': [kejadian] } } dari server. */
const BdShift = {
  d: {}, kunci: (t, s, e) => [t, s, e || ''].join('|'),
  get(t, s, e) { const c = this.d[this.kunci(t, s, e)]; return c ? c.unit : null; },
  async muat(t, s, e) {
    if (!t || !s) return false;
    try { const r = await api('bd.shift', { tanggal: t, shift: s, kecuali: e || '' }); this.d[this.kunci(t, s, e)] = { t: Date.now(), unit: r.unit || {} }; return true; } catch (x) { return false; }
  }
};
const Alerts = {
  masih: [], t: 0, pend: 0,
  async refresh(force) {
    if (!Session.get() || !App.boot) return;
    if (force || Date.now() - this.t > 300000) {
      this.t = Date.now();
      await BdAktif.refresh(force);
    }
    this.masih = bukaModul('bd') ? BdAktif.masih() : [];
    this.render();
  },
  async render() {
    this.pend = (await Outbox.list()).length + (window.AirBox ? (await AirBox.list()).length : 0) + (window.GravelBox ? (await GravelBox.list()).length : 0);
    const n = this.pend + this.masih.length + TtdUI.antre().length; // V1.6.7: PKH yang menunggu persetujuan akun ini
    $$('.bell .badge').forEach(b => { b.textContent = n > 9 ? '9+' : String(n); b.classList.toggle('hidden', !n); });
    $$('.bell').forEach(b => b.setAttribute('aria-label', 'Notifikasi: ' + (n ? n + ' perlu perhatian' : 'tidak ada')));
  }
};
async function bellSheet() {
  const l = await Outbox.list(), la = window.AirBox ? await AirBox.list() : [], laErr = la.filter(x => x.status === 'error').length, lg = window.GravelBox ? await GravelBox.list() : [], lgErr = lg.filter(x => x.status === 'error').length;
  const err = l.filter(x => x.status === 'error').length;
  const it = (t, title, sub, attr) => '<button class="it" ' + attr + '>' + t + '<span class="tx"><b>' + title + '</b><br><span class="m">' + sub + '</span></span>' + ic('chevr', 's16') + '</button>';
  const tt = TtdUI.antre(), SN = { RTP: 'Hauling RTP', RM: 'Road Maintenance', PORT: 'Port' };
  const html = '<div class="row between" style="margin-bottom:8px"><h2 class="h-sm">Perlu perhatian</h2><button class="icon-btn" data-b="close" aria-label="Tutup">' + ic('x') + '</button></div>' +
    (tt.length ? '<p class="sr-group">PKH menunggu persetujuan Anda</p><div class="ilist">' + tt.map((a, i) => it(tile('pencil', 'orange', 'soft', 'md'), 'PKH ' + SN[a.sub], fTgl(a.tgl) + (a.shift ? ' · ' + esc(a.shift) : '') + (a.ubah ? ' · berubah setelah disetujui' : ''), 'data-tt="' + i + '"')).join('') + '</div>' : '') +
    '<p class="sr-group">Antrean kirim di perangkat ini</p><div class="ilist">' +
    (l.length ? it(tile('upload', err ? 'red' : 'orange', 'soft', 'md'), (err ? err + ' laporan gagal kirim' : '') + (err && l.length - err ? ' · ' : '') + (l.length - err ? (l.length - err) + ' menunggu kirim' : ''), 'Ketuk untuk melihat & mengirim ulang', 'data-b="queue"')
      : '<div class="it" style="cursor:default">' + tile('check', 'green', 'soft', 'md') + '<span class="tx"><b>Semua laporan terkirim</b></span></div>') +
    (la.length ? it(tile('drop', laErr ? 'red' : 'blue', 'soft', 'md'), 'Penggunaan air: ' + (laErr ? laErr + ' gagal kirim' : '') + (laErr && la.length - laErr ? ' · ' : '') + (la.length - laErr ? (la.length - laErr) + ' menunggu kirim' : ''), 'Ketuk untuk melihat antrean air', 'data-b="airq"') : '') +
    (lg.length ? it(tile('gravel', lgErr ? 'red' : 'orange', 'soft', 'md'), 'Gravel: ' + (lgErr ? lgErr + ' gagal kirim' : '') + (lgErr && lg.length - lgErr ? ' · ' : '') + (lg.length - lgErr ? (lg.length - lgErr) + ' menunggu kirim' : ''), 'Ketuk untuk melihat antrean gravel', 'data-b="grvq"') : '') + '</div>' +
    (!bukaModul('bd') ? '' : '<p class="sr-group">Unit masih breakdown / servis · aktual saat ini</p><div class="ilist">' +
    (Alerts.masih.length ? Alerts.masih.map(m => it(tile('wrench', isServis(m.last) ? 'blue' : 'red', 'soft', 'md'), esc(m.unit) + ' <span class="m" style="font-weight:500">' + esc(tipeUnit(m.unit)) + '</span>', esc(m.last[BD.komp] || 'Komponen belum diisi') + ' · sejak ' + (m.last[BD.a] ? fJamTgl(m.last[BD.a]) : fTgl(m.last[BD.tmul] || m.last[BD.tgl])) + ' · ' + fMenit(m.menit), 'data-unit="' + esc(m.unit) + '"')).join('')
      : '<div class="it" style="cursor:default">' + tile('check', 'green', 'soft', 'md') + '<span class="tx"><b>Tidak ada unit yang masih BD atau diservis</b></span></div>') + '</div>');
  const el = openSheet(html, { label: 'Notifikasi' });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-b],[data-unit],[data-tt]'); if (!b) return;
    if (b.dataset.tt) { const a = tt[+b.dataset.tt]; closeSheet(); go('dop', Object.assign({ sub: a.sub, tgl: a.tgl }, a.shift ? { shift: a.shift } : {})); return; }
    if (b.dataset.b === 'close') return closeSheet();
    if (b.dataset.b === 'queue') { closeSheet(); syncSheet(); }
    if (b.dataset.b === 'airq') { closeSheet(); AirUI.queue(); }
    if (b.dataset.b === 'grvq') { closeSheet(); GravelUI.queue(); }
    if (b.dataset.unit) { closeSheet(); BdView.unit = b.dataset.unit; BdView.tipe = ''; BdView.st = ''; go('bd'); }
  });
  Alerts.refresh();
}

// ================================================================ PENCARIAN GLOBAL (Ctrl+K)
function normQ(s) { return String(s || '').toLowerCase().replace(/[\s\-_.]/g, ''); }
function openSearch(q0) {
  const el = openSheet('<div class="row" style="gap:8px"><div class="sr-in" style="flex:1">' + ic('search') + '<input class="in" id="srQ" type="search" autocomplete="off" placeholder="Cari ID laporan, unit (GD 34), STA (12+300), keterangan…" aria-label="Cari" autofocus></div><button class="icon-btn" data-sr="close" aria-label="Tutup">' + ic('x') + '</button></div><div id="srRes" style="margin-top:8px"></div>', { label: 'Pencarian' });
  const inp = $('#srQ'); inp.value = q0 || ''; inp.focus();
  let items = [];
  const draw = () => {
    const q = inp.value.trim(), nq = normQ(q);
    items = [];
    const groups = [];
    if (!q) { $('#srRes').innerHTML = '<p class="cap" style="margin:12px 0 0">Contoh: <b>GD 34</b> · <b>12+300</b> · <b>Km 35</b> · <b>LAP-2026</b> · <b>hidrolik</b></p>'; return; }
    const menu = navList().filter(n => normQ(n[1]).indexOf(nq) >= 0).map(n => ({ html: tile(n[2], n[5], 'soft', 'md') + '<span class="tx"><b>' + esc(n[1]) + '</b><br><span class="m">Buka menu</span></span>', go: () => go(n[0]) }));
    if (menu.length) groups.push(['Menu', menu]);
    const m = /^(?:km\s*)?(\d{1,2})(?:\s*\+\s*(\d{1,3}))?$/i.exec(q);
    if (m && +m[1] <= 78 && bukaModul('km')) { const km = +m[1]; groups.push(['Lokasi', [{ html: tile('pin', 'blue', 'soft', 'md') + '<span class="tx"><b>Historical Maintenance Km ' + km + '</b><br><span class="m">' + setNum('RIWAYAT_N', 15) + ' aktivitas terbaru yang melewati Km ' + km + '</span></span>', go: () => go('km', { km }) }]]); }
    const units = (bukaModul('bd') ? M('UNIT', true) : []).filter(u => normQ(u.k).indexOf(nq) >= 0 || normQ(u.l).indexOf(nq) >= 0).slice(0, 6).map(u => ({ html: tile('truck', 'red', 'soft', 'md') + '<span class="tx"><b>' + esc(u.l) + '</b> <span class="m">' + esc(u.g) + '</span><br><span class="m">Lihat riwayat breakdown unit ini</span></span>', go: () => { BdView.unit = u.k; BdView.tipe = ''; BdView.st = ''; go('bd'); } }));
    if (units.length) groups.push(['Unit', units]);
    const rows = (CAN.ds(App.rc) && window.Review && Review.rows().length) ? Review.rows() : mineGet().rows;
    const hits = rows.filter(r => normQ(r[DS.id] + ' ' + r[DS.unit] + ' ' + r[DS.kat] + ' ' + r[DS.ket] + ' ' + nameOf(r[DS.gl]) + ' ' + lokasiLap(r) + ' ' + kjNames(r[DS.kj])).indexOf(nq) >= 0)
      .sort((a, b) => b[DS.ts] - a[DS.ts]).slice(0, 15)
      .map(r => ({ html: catTile(r[DS.kat], 'soft', 'md') + '<span class="tx"><b>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.kat]) + '</b><br><span class="m">' + esc(lokasiLap(r)) + ' · ' + esc(r[DS.unit]) + ' · ' + esc(nameOf(r[DS.gl])) + '</span></span>' + (r[DS.st] !== 'Aktif' ? '<span class="pill p-err">Dibatalkan</span>' : ''), go: () => showDetail(r) }));
    if (hits.length) groups.push([CAN.ds(App.rc) ? 'Laporan' : 'Laporan saya', hits]);
    let i = 0;
    $('#srRes').innerHTML = groups.length ? groups.map(g => '<p class="sr-group">' + g[0] + '</p><div class="ilist">' + g[1].map(x => { items.push(x); return '<button class="it" data-i="' + (i++) + '">' + x.html + '</button>'; }).join('') + '</div>').join('')
      : '<div class="empty">' + ic('search') + '<p class="b-md">Tidak ada hasil untuk “' + esc(q) + '”.' + (!CAN.ds(App.rc) ? ' Pencarian laporan hanya mencakup laporan Anda.' : '') + '</p></div>';
  };
  inp.addEventListener('input', debounce(draw, 120));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && items[0]) { e.preventDefault(); closeSheet(); items[0].go(); } });
  el.addEventListener('click', e => {
    if (e.target.closest('[data-sr=close]')) return closeSheet();
    const b = e.target.closest('[data-i]'); if (!b) return;
    const x = items[+b.dataset.i]; closeSheet(); x.go();
  });
  draw();
}

// ================================================================ KARTU STATUS SINKRON (sidebar)
async function router() {
  const s = Session.get();
  const { name, params } = parseHash();
  if (!s) { renderLogin(); return; }
  if (s.mustChange) { renderChangePin(true); return; }
  if (!App.boot) { renderSkeleton(); return; }
  const nav = navList().map(n => n[0]);
  let r = name; const awal = CAN.input(App.rc) || nav.indexOf('dash') < 0 ? nav.find(x => x !== 'lineup') : 'dash'; // V1.6: menu umum kini di urutan pertama, halaman pembuka SH/Admin tetap Dashboard
  if (r === 'input' && params.edit && App.rc === 'ADM') { /* admin boleh membuka form untuk koreksi */ }
  else if (nav.indexOf(r) < 0) { if (!bukaModul(r)) toast((TITLES[r] || 'Menu ini') + ' tidak dibuka untuk peran ' + App.boot.user.peran + '.', 'warn', 5000); r = awal; history.replaceState(null, '', '#/' + r); }
  App.route = r;
  window.scrollTo(0, 0);
  if (['dash', 'rekap', 'admin'].indexOf(r) >= 0 || (r === 'km' && CAN.ds(App.rc))) await loadReview();
  const views = { lineup: () => LineUpUI.page(), aturan: p => AturUI.page(p), dop: p => SubUI.kini('dop', p) === 'RM' ? DopUI.plan(p) : SubUI.plan(p), lph: p => SubUI.kini('lph', p) === 'RM' ? DopUI.lph(p) : SubUI.lph(p), input: viewInput, mine: viewMine, km: viewKm, bd: viewBd, air: () => AirUI.hist(), gravel: () => GravelUI.hist(), panduan: viewPanduan, dash: () => Review.dash(), rekap: () => Review.rekap(), admin: () => Review.admin() };
  try { views[r](params); }
  catch (e) { console.error(e); shell(r, '<div class="banner err">' + ic('alert') + '<span>Gagal menampilkan halaman: ' + esc(e.message) + '</span></div>'); }
}
window.addEventListener('hashchange', router);

function loadReview() {
  if (window.Review) return Promise.resolve();
  if (!App.reviewLoaded) App.reviewLoaded = new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = 'js/review.js?v=' + (window.APP_BUILD || window.APP_VER || '1'); sc.onload = res; sc.onerror = () => rej(new Error('Gagal memuat modul peninjau'));
    document.head.appendChild(sc);
  });
  return App.reviewLoaded;
}

function renderSkeleton() {
  $('#app').innerHTML = '<div class="layout"><header class="topbar"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span><h1 class="h-sm">' + APP_NAMA + '</h1></header><main class="page">' +
    [1, 2, 3].map(() => '<div class="card"><div class="sk" style="height:20px;width:55%"></div><div class="sk" style="height:14px;width:80%;margin-top:12px"></div><div class="sk" style="height:14px;width:40%;margin-top:8px"></div></div>').join('') + '</main></div>';
}

// ================================================================ start & boot
async function start() {
  onSessionExpired = e => { Session.clear(); App.boot = null; App.bootSegar = false; renderLogin((e && e.message && /tersimpan/.test(e.message)) ? e.message : 'Sesi berakhir. Silakan masuk kembali.'); };
  const s = Session.get();
  if (s && !s.mustChange) {
    const cached = LS.get('boot:' + s.user.username);
    if (cached) { App.boot = cached; App.rc = cached.user.rc; }
    router();
    refreshBoot();
  } else router();
  Outbox.kick();
  if (navigator.onLine) cekSesiOnline();
}

async function refreshBoot() {
  const s = Session.get();
  if (!s) return;
  const rcGuess = App.rc || roleOf(s.user.peran);
  let dsMeta = {}; const dsLama = CAN.ds(rcGuess);
  if (CAN.ds(rcGuess)) { await loadReview(); dsMeta = await Review.dsMeta(); }
  try {
    const b = await api('boot', { ds: dsMeta });
    const first = !App.boot, ubahSiap = siapKunci(App.boot) !== siapKunci(b) || (!App.bootSegar && !(b.siap && b.siap.sub && b.siap.atur && b.siap.rtp && b.siap.rm && b.siap.lu && b.siap.pgw && b.siap.pkh && b.siap.ttd)); App.bootSegar = true; // V1.6.1: form Input digambar ulang hanya bila pilihan RTP/Port atau peringatannya berubah
    const mine = b.mine; delete b.mine;
    const ds = b.ds; delete b.ds;
    App.boot = b; App.rc = b.user.rc; const kini = Session.raw(); // V1.6.5: peran yang diganti Admin langsung tampil, tanpa masuk ulang
    if (kini && kini.user.username === b.user.username && (kini.user.peran !== b.user.peran || kini.user.nama !== b.user.nama)) { Object.assign(kini.user, { peran: b.user.peran, nama: b.user.nama }); Session.set(kini); }
    LS.set('boot:' + s.user.username, b);
    if (b.settings && b.settings.SESI_JAM) LS.set('sesiJam', b.settings.SESI_JAM);
    SubUI.boot(b.sub); // V1.6
    if (b.bdAktif) { BdAktif.set(b.bdAktif); BdAktif.t = Date.now(); }
    if (mine) LS.set('mine:' + s.user.username, mine);
    if (ds && !window.Review) await loadReview().catch(() => { }); // V1.3: izin Dashboard baru diberikan → modul belum dimuat
    if (ds && window.Review) await Review.dsApply(ds);
    if (!CAN.ds(App.rc) && dsLama) { if (!window.Review) await loadReview().catch(() => { }); if (window.Review) await Review.hapus(); } // V1.4.3: izin ditutup → data rekap di perangkat ikut dihapus
    Alerts.refresh(true);
    if (first || ['input'].indexOf(App.route) < 0 || (ubahSiap && !$('#sheet'))) router(); else Peta.ulang(); // V1.5.2: ikon unit di peta Input mengikuti rencana terbaru
  } catch (e) {
    if (e.code === 'NET' && App.boot) { toast('Mode offline: menampilkan data tersimpan di perangkat.', 'warn'); return; }
    if (e.code === 'GANTI_PIN') { s.mustChange = true; Session.set(s); router(); return; }
    if (e.code !== 'SESI') { if (!App.boot) renderFatal(e.message); else toast(e.message, 'err'); }
  }
}
function roleOf(peran) { const p = String(peran || '').toLowerCase(); return p.indexOf('admin') === 0 ? 'ADM' : p.indexOf('unit head') === 0 ? 'UH' : (p.indexOf('section head') === 0 || p.indexOf('peninjau') === 0) ? 'SH' : 'GL'; }
function renderFatal(msg) {
  $('#app').innerHTML = '<div class="layout"><header class="topbar"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span><h1 class="h-sm">' + APP_NAMA + '</h1></header><main class="page"><div class="card"><div class="empty">' + ic('wifioff') + '<h3>Tidak dapat memuat aplikasi</h3><p class="b-md">' + esc(msg) + '</p><button class="btn btn-primary" onclick="location.reload()">' + ic('refresh') + ' Coba lagi</button> <button class="btn btn-sec" data-act="logout">Keluar</button></div></div></main></div>';
}

// ================================================================ login
function renderLogin(msg) {
  const feats = [['pencil', 'Laporan harian tiga sub section', 'Produksi hauling RTP, road maintenance, dan port per shift'],
    ['layers', 'Daily Operation Plan & LPH', 'Rencana dibandingkan dengan laporan, unduh Excel dan PDF'],
    ['map', 'Historical Maintenance & BD', 'Riwayat per Km dan per unit di sepanjang Km 0–78']];
  $('#app').innerHTML = '<div class="auth">' +
    '<section class="auth-brand"><div><div class="top"><span class="logo-plate"><img src="img/logo.png" alt="AlamTri Geo"></span><div class="nm"><b>' + APP_NAMA + '</b><span>' + APP_PANJANG + '</span></div></div>' +
    '<div class="brand-mid"><span class="eyebrow">' + ic('shield', 's16') + ' Produksi Hauling · RTP · Road Maintenance · Port</span>' +
    '<ul class="feats">' + feats.map(f => '<li><span class="fi">' + ic(f[0]) + '</span><span><b>' + f[1] + '</b><span>' + f[2] + '</span></span></li>').join('') + '</ul></div></div></section>' +
    '<section class="auth-form"><div class="box">' +
    '<div class="srv" id="srv" aria-live="polite"><span><i class="d"></i><span id="srvTx">Memeriksa server…</span></span><span class="v">V' + esc(String(window.APP_VER || '1.0.0').replace(/\.0$/, '')) + '</span></div>' +
    '<h2>Masuk ke ' + APP_NAMA + '</h2><p class="lead">Gunakan username dan PIN dari Admin. Akun karyawan memakai NRP sebagai username dan PIN awal; PIN bisa diganti kapan saja lewat menu Akun.</p>' +
    '<section class="card"><form id="fLogin" class="stack" novalidate>' +
    '<label class="field"><span class="lbl-row"><span>Username</span><small>Wajib diisi</small></span><span class="ic-in">' + ic('user') + '<input class="in" id="lUser" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="NRP atau username" required></span></label>' +
    '<label class="field"><span class="lbl-row"><span>PIN</span><small>Minimal 6 karakter</small></span><div class="pin-wrap ic-in">' + ic('lock') + '<input class="in" id="lPin" type="password" autocomplete="current-password" placeholder="Masukkan PIN" required><button type="button" class="icon-btn" id="tPin" aria-label="Tampilkan PIN">' + ic('eye') + '</button></div></label>' +
    '<div id="lErr" class="banner err' + (msg ? '' : ' hidden') + '" role="alert">' + ic('alert') + '<span>' + esc(msg || '') + '</span></div>' +
    '<button class="btn btn-primary btn-lg" id="lBtn" type="submit">Masuk</button></form></section>' +
    '<ul class="auth-notes"><li>' + ic('lock') + '<span><b>Keamanan:</b> akun terkunci sementara setelah beberapa kali salah PIN. Sesi login berlaku ' + esc(String(LS.get('sesiJam') || 12)) + ' jam.</span></li>' +
    '<li>' + ic('user') + '<span>Lupa PIN atau akun terkunci? Hubungi <b>Admin ' + APP_NAMA + '</b>. Pendaftaran pengguna hanya lewat Admin.</span></li></ul>' +
    '</div></section></div>';
  // Cek server sekaligus "membangunkan" Apps Script agar login pertama lebih cepat
  (async () => {
    const el = $('#srv'), tx = $('#srvTx'); if (!el) return;
    if (!navigator.onLine) { el.className = 'srv off'; tx.textContent = 'Offline — masuk pertama kali butuh koneksi'; return; }
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch(window.GAS_URL + '?action=ping', { signal: ctl.signal }); clearTimeout(t);
      const j = await r.json(); if (!$('#srv')) return;
      el.className = 'srv ' + (j.ok ? 'ok' : 'off'); tx.textContent = j.ok ? 'Server operasional aktif' : 'Server membalas tidak normal';
    } catch (e) { if ($('#srv')) { el.className = 'srv off'; tx.textContent = 'Server belum terjangkau — coba lagi sebentar'; } }
  })();
  (async () => { // antrean yang menunggu pengguna masuk
    const l = (await Outbox.list()).concat(window.AirBox ? await AirBox.list() : [], window.GravelBox ? await GravelBox.list() : []);
    if (!l.length || !$('#fLogin')) return;
    const by = {}; l.forEach(x => { const u = x.user || '?'; by[u] = (by[u] || 0) + 1; });
    const b = document.createElement('div'); b.className = 'banner info'; b.style.marginBottom = '12px';
    b.innerHTML = ic('upload') + '<span>' + Object.keys(by).map(u => '<b>' + by[u] + '</b> data milik <b>' + esc(u) + '</b>').join(', ') + ' tersimpan di perangkat ini dan dikirim otomatis setelah pemiliknya masuk.</span>';
    $('#fLogin').prepend(b);
  })();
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
      router(); refreshBoot(); Outbox.kick(); if (window.AirBox) AirBox.kick(); if (window.GravelBox) GravelBox.kick();
      if (r.pinNrp && !LS.get('pinNrpOk:' + r.user.username)) setTimeout(pinNrpSheet, 600);
    } catch (ex) {
      err.classList.remove('hidden'); err.lastChild.textContent = ex.message;
      b.disabled = false; b.textContent = 'Masuk';
    }
  };
}

/** V1.4: akun impor boleh tetap memakai NRP sebagai PIN — beri tahu risikonya sekali, pilihan tetap di pengguna. */
function pinNrpSheet() {
  const s = Session.get(); if (!s || !s.pinNrp || document.getElementById('sheet')) return;
  const el = openSheet('<h2 class="h-sm">' + ic('key', 's16') + ' PIN Anda masih sama dengan NRP</h2>' +
    '<p class="b-md" style="margin:8px 0">NRP mudah diketahui rekan kerja. Siapa pun yang tahu NRP Anda bisa masuk dan membuat atau mengubah laporan atas nama Anda.</p>' +
    '<p class="b-md muted" style="margin:0 0 14px">Disarankan mengganti PIN, tetapi Anda boleh tetap memakai NRP.</p>' +
    '<div class="stack sm"><button class="btn btn-primary btn-block" data-pn="ganti">Ganti PIN sekarang</button><button class="btn btn-sec btn-block" data-pn="tetap">Tetap pakai NRP</button></div>' +
    '<p class="cap" style="margin:10px 0 0">Bila memilih tetap, pengingat ini tidak muncul lagi di perangkat ini. PIN bisa diganti kapan saja lewat menu Akun → Ganti PIN.</p>', { label: 'PIN masih NRP' });
  el.querySelector('[data-pn=ganti]').onclick = () => { closeSheet(); setTimeout(() => renderChangePin(false), 250); };
  el.querySelector('[data-pn=tetap]').onclick = () => { LS.set('pinNrpOk:' + s.user.username, 1); closeSheet(); };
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
  Session.clear(); App.boot = null; App.bootSegar = false; App.rc = null; Form.F = null;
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
    '<a class="btn btn-sec btn-block" href="#/panduan" data-u="guide">' + ic('book') + ' Panduan</a>' +
    '<button class="btn btn-danger btn-block" data-act="logout">' + ic('logout') + ' Keluar</button></div>' +
    '<p class="cap" style="text-align:center;margin:16px 0 0">' + APP_NAMA + ' v' + esc(window.APP_VER || '1') + ' · Sesi berlaku sampai ' + fWaktu(s.exp) + '</p>', { label: 'Akun' });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-u]'); if (!b) return;
    if (b.dataset.u === 'guide') { closeSheet(); return; }
    if (b.dataset.u === 'pin') renderChangePin(false);
    if (b.dataset.u === 'install') { closeSheet(); App.installPrompt.prompt(); App.installPrompt = null; }
    if (b.dataset.u === 'sync') { closeSheet(); toast('Memuat ulang data...', 'info', 1500); await refreshBoot(); Outbox.kick(); }
  });
}

// ================================================================ antrean kirim (offline-first)
/** V1.6.5: laporan susulan untuk LPH yang sudah dikirim. Dokumennya dibekukan, jadi pembuatnya perlu tahu bahwa isinya belum ikut berubah. */
function lphSudah(r, it) { if (r && r.lph) setTimeout(() => toast('LPH ' + fTgl(it.payload.tanggal) + ' ' + it.payload.shift + ' sudah dikirim, jadi laporan ini belum masuk ke dokumennya. Minta Unit Head membuka kembali LPH-nya.', 'warn', 12000), 2600); }
const Outbox = {
  busy: false, timer: null, lastOk: 0,
  async list() { return (await IDB.get('outbox')) || []; },
  async save(items) { await IDB.set('outbox', items); updateSyncPill(); },
  async add(item) { const s = Session.get(); if (s && !item.user) item.user = s.user.username; const l = await this.list(); l.push(item); await this.save(l); this.kick(); },
  async remove(k) { await this.save((await this.list()).filter(x => x.k !== k)); },
  kick() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 50); },
  async run() {
    const ss = Session.get();
    if (this.busy || !ss || ss.stale || ss.mustChange) return;
    this.busy = true; updateSyncPill();
    let again = false;
    try {
      let items = await this.list();
      for (const it of items) {
        if (it.status === 'error' || (it.user && it.user !== ss.user.username)) continue; // milik pengguna lain: dikirim saat ia masuk
        try {
          if (!it.id && (it.type === 'sub' || it.type === 'subupd')) { // V1.6: laporan RTP / Port
            const r = await api(it.type === 'sub' ? 'sub.lap.save' : 'sub.lap.update', it.payload, { timeout: 45000 }); it.id = r.id; SubUI.mineUpsert(r.row); await this.patch(it); lphSudah(r, it);
            toast((it.type === 'sub' ? 'Laporan ' : 'Perubahan ') + r.id + ' tersimpan.' + (it.photos.length ? ' Mengunggah foto...' : ''));
          }
          if (!it.id && it.type === 'lph') { it.id = (await api('lph.save', it.payload, { timeout: 45000 })).id; await this.patch(it); } // V1.5: hasil LPH yang diisi saat offline
          if (!it.id) {
            const r = it.type === 'update' ? await api('lap.update', it.payload, { timeout: 45000 }) : await api('lap.save', it.payload, { timeout: 45000 });
            it.id = r.id; it.row = r.row;
            mineUpsert(r.row);
            if (window.Review) Review.dsUpsert(r.row);
            BdView.cache = {}; _kmCacheClear(); Alerts.t = 0; BdAktif.t = 0;
            await this.patch(it); lphSudah(r, it);
            toast((it.type === 'update' ? 'Perubahan ' : 'Laporan ') + r.id + ' tersimpan.' + (it.photos.length ? ' Mengunggah foto...' : ''));
          }
          for (const p of it.photos) {
            if (p.done) continue;
            try {
              const r = await api(it.type === 'lph' ? 'lph.foto' : 'foto.upload', { id: it.id, data: p.data, idKlienFoto: p.k, ket: p.ket || '', src: p.src || '' }, { timeout: 60000 });
              p.done = true; p.data = null;
              if (r.row) mineUpsert(r.row);
              if (r.sub) SubUI.mineUpsert(r.sub);
            } catch (e) {
              if (e.code === 'NET' || e.code === 'SIBUK' || e.code === 'ERR') throw e;
              p.done = true; p.data = null; toast('Foto tidak terunggah: ' + e.message, 'err');
            }
            await this.patch(it);
          }
          await this.remove(it.k);
          this.lastOk = Date.now();
          if (App.route === 'mine') viewMine();
          DopUI.segarkan(); SubUI.segarkan();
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
window.addEventListener('online', () => { cekSesiOnline(); Outbox.kick(); offBanner(); });
window.addEventListener('offline', () => offBanner());
/** V1.2: sesi kedaluwarsa saat offline tetap dipakai; begitu online, minta masuk ulang agar antrean bisa terkirim. */
async function cekSesiOnline() {
  const raw = Session.raw();
  if (!raw || raw.exp > Date.now() || !App.boot) return;
  const n = (await Outbox.list()).length + (window.AirBox ? (await AirBox.list()).length : 0) + (window.GravelBox ? (await GravelBox.list()).length : 0);
  if (!n) { router(); return; } // tidak ada antrean: halaman masuk tampil lewat router seperti biasa
  onSessionExpired({ message: 'Sesi berakhir. Masuk lagi untuk mengirim ' + n + ' data yang tersimpan di perangkat.' });
}
function offBanner() {
  const el = $('#offBan'); if (!el) return;
  const s = Session.get();
  el.hidden = navigator.onLine !== false;
  el.querySelector('span').textContent = s && s.stale ? 'Offline · sesi sudah berakhir — input tetap tersimpan di perangkat; masuk lagi saat online untuk mengirim.' : 'Offline · input tersimpan di perangkat dan terkirim otomatis saat online.';
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Outbox.kick(); });

async function updateSyncPill() {
  Alerts.render();
  const slot = $('#syncSlot'); if (!slot || !CAN.input(App.rc)) { if (slot) slot.innerHTML = ''; return; }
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
    '<div class="b-md muted">' + esc(it.payload.kategori) + ' · ' + (it.payload.lokasiLain ? esc(it.payload.lokasiLain) : 'STA ' + staR(Math.min(it.payload.kmAwal * 1000 + +it.payload.mAwal, it.payload.kmAkhir * 1000 + +it.payload.mAkhir), Math.max(it.payload.kmAwal * 1000 + +it.payload.mAwal, it.payload.kmAkhir * 1000 + +it.payload.mAkhir))) + (it.photos.filter(p => !p.done).length ? ' · ' + it.photos.filter(p => !p.done).length + ' foto' : '') + '</div>' +
    (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') +
    '<div class="row end">' + (it.status === 'error' && !it.id && it.type !== 'lph' ? '<button class="btn btn-sm btn-sec" data-fix="' + it.k + '">Perbaiki</button>' : '') +
    (it.status === 'error' ? '<button class="btn btn-sm btn-danger" data-drop="' + it.k + '">Hapus</button>' : '') + '</div></div>').join('') + '</div>' +
    '<button class="btn btn-primary btn-block" style="margin-top:16px" data-retry>' + ic('upload') + ' Kirim sekarang</button>', { label: 'Antrean kirim' });
  el.addEventListener('click', async e => {
    const fix = e.target.closest('[data-fix]'), drop = e.target.closest('[data-drop]');
    if (e.target.closest('[data-retry]')) { const all = await Outbox.list(); all.forEach(x => { if (x.status === 'error' && x.id) x.status = 'pending'; }); await Outbox.save(all); closeSheet(); Outbox.kick(); }
    if (drop && await confirmSheet('Hapus dari antrean?', 'Laporan ini tidak akan dikirim dan isiannya hilang.', 'Hapus', true)) { await Outbox.remove(drop.dataset.drop); syncSheet(); }
    if (fix) { const it = (await Outbox.list()).find(x => x.k === fix.dataset.fix); closeSheet(); await Outbox.remove(it.k); if (/^sub/.test(it.type)) await SubUI.perbaiki(it); else Form.loadFrom(it); go('input'); }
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
    return { editId: null, tanggal: sh.length > 1 && hour < 6 ? todayWIB(-1) : todayWIB(), shift: sh.length > 1 && (hour >= 18 || hour < 6) ? sh[1].k : (sh[0] ? sh[0].k : ''), // Shift 2 bertanggal shift mulai (V1.2 b2)
      kategori: '',
      jenis: 'HARIAN', lokMode: 'STA', lokasiLain: '', kmAwal: '', mAwal: '', kmAkhir: '', mAkhir: '', units: [{ tipe: '', no: '' }], kendala: [], bd: [], keterangan: '', photos: [], fotoLama: [], idKlien: uuid(), refDop: '', refNama: '' }; // refDop: job Daily Plan asal (V1.5)
  },
  async load() {
    const s = Session.get();
    const d = await IDB.get('draft:' + s.user.username);
    this.F = d && d.F ? Object.assign(this.blank(), d.F) : this.blank();
    this.dirty = !!(d && d.F);
  },
  _t: null,
  persist() {
    clearTimeout(Form._t);
    Form._t = setTimeout(async () => { const s = Session.get(); if (!s || !Form.F) return; await IDB.set('draft:' + s.user.username, { F: Form.F, t: Date.now() }); Form.dirty = true; updateSyncPill(); }, 300);
  },
  async clear() { clearTimeout(Form._t); const s = Session.get(); await IDB.del('draft:' + s.user.username); const j = this.F && !this.F.editId ? this.F.jenis : 'HARIAN'; this.F = this.blank(); if (j === 'BD') { this.F.jenis = 'BD'; this.F.bd = [blankBd()]; } this.dirty = false; this.errs = {}; updateSyncPill(); },
  loadFrom(it) {
    // V1.3: kembalikan juga jenis Laporan BD, lokasi area, dan kondisi BD (ready/masih BD) dari antrean
    const p = it.payload, bd = p.jenisLap === 'BD' || p.kategori === LAP_BD, sv = v => v === '' || v == null ? '' : String(v);
    const kk = (p.kendala || []).map(k => Object.assign({}, k, { tglMulaiSet: !!k.tglMulai, tglSelesaiSet: !!k.tglSelesai, kondisi: k.selesai && k.status !== 'BD' ? 'READY' : 'BD', auto: !!k.refBd, ubah: !!k.refBd, live: k.status === 'BD' }));
    this.F = Object.assign(this.blank(), p, { jenis: bd ? 'BD' : 'HARIAN', kategori: bd ? '' : p.kategori, lokMode: p.lokasiLain ? 'LAIN' : 'STA', lokasiLain: p.lokasiLain || '',
      kmAwal: sv(p.kmAwal), mAwal: sv(p.mAwal), kmAkhir: sv(p.kmAkhir), mAkhir: sv(p.mAkhir), kendala: bd ? [] : kk, bd: bd ? kk : [],
      photos: it.photos.filter(x => !x.done), fotoLama: [], editId: it.type === 'update' ? p.id : null, idKlien: uuid() });
    this.errs = it.fields || {}; this.persist();
  }
};

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function heroInput() {
  const u = Session.get().user, d = new Date(Date.now() + 7 * 3600e3 + (window.CLOCK_OFF || 0));
  const sh = Form.F && Form.F.shift ? mLabel('SHIFT', Form.F.shift) : '';
  return '<div class="hero"><div class="row"><span class="sb-user" style="padding:0;background:none"><span class="av">' + esc(initials(u.nama)) + '</span></span>' +
    '<div><div class="sub">' + HARI[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()] + (sh ? ' · ' + esc(sh) : '') + '</div><div class="hi">Halo, ' + esc(String(u.nama).split(' ')[0]) + '</div></div></div></div>';
}
function katChips(sel) {
  return M('KATEGORI').map(k => { const on = k.k === sel;
    return '<button type="button" class="chip cat" role="radio" aria-pressed="' + on + '" aria-checked="' + on + '" data-kat="' + esc(k.k) + '">' + catTile(k.k, on ? 'solid' : 'soft', 'md') + '<span>' + esc(k.l) + '</span>' + (on ? ic('check', 's16') : '') + '</button>'; }).join('');
}
/** V1.3: pilihan "Area di luar jalan" (master bersama dengan gravel), urut alfabet dengan angka wajar; nilai lama tetap ada. */
function areaOpts(cur) {
  const ls = M('GRAVEL_TITIK').map(m => m.k).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  if (cur && ls.indexOf(cur) < 0) ls.unshift(cur);
  return '<option value="">Pilih area…</option>' + ls.map(a => '<option value="' + esc(a) + '"' + (a === cur ? ' selected' : '') + '>' + esc(a) + '</option>').join('');
}
function blankBd() { return { jenis: BD_JENIS, mulai: '', selesai: '', no: '', komponen: '', ket: '', tindakan: '', status: 'BD', kondisi: 'BD', tglSelesai: '' }; } // V1.3: kondisi BD | READY
/** Pindah tab Input. Mengembalikan true bila tab bukan Laporan Harian/BD (sudah ditangani). */
function pilihTabInput(j) {
  if (j === 'AIR' || j === 'GRAVEL') { LS.set('inTab', j); viewInput({}); return true; }
  LS.set('inTab', 'LAP');
  return false;
}
/** Dari tab Air/Gravel ke Laporan Harian / Laporan BD. */
function keLaporan(j) {
  if (pilihTabInput(j)) return;
  if (Form.F && !Form.F.editId) { Form.F.jenis = j; if (j === 'BD' && !Form.F.bd.length) Form.F.bd.push(blankBd()); Form.persist(); }
  viewInput({});
}
// Tab jenis input: Laporan Harian · Laporan BD · Penggunaan Air (V1.2) · Gravel (V1.2 b2)
function inputTabs(aktif, edit) {
  const T = [['HARIAN', 'clipboard', 'navy', 'Laporan Harian', 'Aktivitas maintenance + kendala'], ['BD', 'wrench', 'red', 'Laporan BD / Servis', 'Unit breakdown atau servis berkala']];
  if (!edit) T.push(['AIR', 'drop', 'blue', 'Penggunaan Air', 'HM meter waterfill harian'], ['GRAVEL', 'gravel', 'orange', 'Gravel', 'Supply & penggunaan gravel']);
  return '<div class="lap-tabs" role="group" aria-label="Jenis input">' + T.map(t =>
    '<button type="button" class="' + (t[0] === 'BD' ? 'bd' : t[0] === 'AIR' ? 'air' : t[0] === 'GRAVEL' ? 'grv' : '') + '" data-jenis="' + t[0] + '" aria-pressed="' + (aktif === t[0]) + '"' + (edit && aktif !== t[0] ? ' disabled' : '') + '>' + tile(t[1], t[2], aktif === t[0] ? 'solid' : 'soft', 'md') + '<span><b>' + t[3] + '</b><small>' + t[4] + '</small></span></button>').join('') + '</div>';
}
async function viewInput(params) {
  if (!params.edit && SubUI.kini('input') !== 'RM') return SubUI.input({}); if (params.edit && SubUI.idSub(params.edit)) return SubUI.input(params); // V1.6: RTP & Port
  if (!Form.F) { await Form.load(); if (App.route !== 'input') return; } // V1.3: jangan menimpa menu lain yang dibuka selama draf dimuat
  if (LS.get('inTab') === 'AIR' && !params.edit && window.AirUI) { AirUI.input(); return; }
  if (LS.get('inTab') === 'GRAVEL' && !params.edit && window.GravelUI) { GravelUI.input(); return; }
  if (params.edit && Form.F.editId !== params.edit) {
    if (Form.dirty && !Form.F.editId && !(await confirmSheet('Ganti dengan laporan yang diedit?', 'Draf laporan baru yang belum disimpan akan diganti.', 'Lanjutkan'))) { go('input'); return; }
    shell('input', '<div class="card"><div class="sk" style="height:24px;width:60%"></div><div class="sk" style="height:200px;margin-top:12px"></div></div>');
    try {
      const d = await api('lap.detail', { id: params.edit });
      const r = d.row;
      const kk = d.kendala.map(k => ({ jenis: k.jenis, mulai: k.mulai, selesai: k.selesai, no: k.no, ket: k.ket, komponen: k.komponen, tindakan: k.tindakan, status: k.status, tglMulai: k.tglMulai || '', tglMulaiSet: !!k.tglMulai, refBd: k.refBd || '', auto: !!k.refBd, ubah: !!k.refBd, live: k.status === 'BD',
        tglSelesai: k.tglSelesai || '', tglSelesaiSet: !!k.tglSelesai, kondisi: k.selesai && k.status !== 'BD' ? 'READY' : 'BD' }));
      const bdSaja = r[DS.kat] === LAP_BD;
      Form.F = Object.assign(Form.blank(), { editId: r[DS.id], jenis: bdSaja ? 'BD' : 'HARIAN', lokMode: d.lokasiLain ? 'LAIN' : 'STA', lokasiLain: d.lokasiLain || '', tanggal: r[DS.tgl], shift: r[DS.shift], kategori: bdSaja ? '' : r[DS.kat], kmAwal: d.kmAwal, mAwal: d.mAwal, kmAkhir: d.kmAkhir, mAkhir: d.mAkhir,
        units: d.units.length ? d.units : [{ tipe: '', no: '' }], kendala: bdSaja ? [] : kk, bd: bdSaja ? kk : [], keterangan: r[DS.ket], fotoLama: d.foto, owner: r[DS.gl], refDop: r[DS.ref] || '', bdCek: Math.max(r[DS.ts] || 0, r[DS.u] || 0) });
      Form.errs = {}; Form.persist();
    } catch (e) { toast(e.message, 'err'); go(CAN.input(App.rc) ? 'mine' : 'rekap'); return; }
  }
  const F = Form.F;
  const maxFoto = setNum('MAKS_FOTO', 3);
  const title = F.editId ? 'Ubah ' + F.editId : '';
  const isBd = F.jenis === 'BD';
  const staBox = (lab, kn, mn) => '<div class="field"><span>' + lab + ' <b class="req">*</b></span><div class="sta-in">' +
    '<label><input name="' + kn + '" type="number" inputmode="numeric" pattern="[0-9]*" min="0" max="78" value="' + esc(F[kn]) + '" placeholder="0" aria-label="' + lab + ' — Km"><span class="u">Km</span></label><span class="plus">+</span>' +
    '<label><input name="' + mn + '" type="number" inputmode="numeric" pattern="[0-9]*" min="0" max="999" value="' + esc(F[mn]) + '" placeholder="000" aria-label="' + lab + ' — meter"><span class="u">meter</span></label></div>' +
    '<div data-err="' + kn + '"></div><div data-err="' + mn + '"></div></div>';
  const tabs = inputTabs(F.jenis, !!F.editId);
  const page = shell('input',
    (F.editId ? '' : heroInput()) +
    (F.editId ? '' : '<div class="card progress-card" id="prog"></div>') +
    (F.editId ? '<div class="banner info">' + ic('pencil') + '<span><b>Mode ubah</b> · ' + esc(F.editId) + (F.owner && F.owner !== Session.get().user.username ? ' · milik ' + esc(nameOf(F.owner)) : '') + '</span><button class="btn btn-sm btn-sec" id="fBatalEdit">Batal ubah</button></div>' : '') +
    '<section class="card" style="padding:12px">' + tabs + '</section><div id="dpWrap">' + DopUI.pilihRencana(F) + '</div>' +
    '<form id="fLap" class="input-layout" novalidate><div class="form-cols"><div class="stack">' +
    // 1 Waktu & kategori
    '<section class="card"><div class="card-h"><h2 class="t-md">' + (isBd ? 'Waktu' : 'Waktu &amp; Kategori') + '</h2></div>' +
    '<div class="grid2"><label class="field"><span>Tanggal <b class="req">*</b></span><input class="in" type="date" name="tanggal" value="' + esc(F.tanggal) + '" max="' + todayWIB() + '" min="' + todayWIB(-setNum('MUNDUR_HARI', 2)) + '"></label>' +
    '<label class="field"><span>Shift <b class="req">*</b></span><select class="in" name="shift">' + M('SHIFT').map(s => '<option value="' + esc(s.k) + '"' + (s.k === F.shift ? ' selected' : '') + '>' + esc(s.l) + '</option>').join('') + '</select></label></div>' +
    '<div data-err="tanggal"></div><div data-err="shift"></div>' +
    (isBd ? '' : '<p class="l-md" style="margin:16px 0 8px">Kategori Aktivitas <b class="req">*</b></p><div class="chips" role="radiogroup" aria-label="Kategori Aktivitas" id="kat">' +
    katChips(F.kategori) + '</div><div data-err="kategori"></div>') + '</section>' +
    // 2 STA
    // V1.3: laporan harian juga bisa berlokasi di area di luar jalan hauling (daftar master + ketik manual)
    '<section class="card"><div class="card-h"><h2 class="t-md">' + (isBd ? 'Lokasi Unit' : 'Lokasi Pekerjaan') + '</h2><span class="pill p-info num" id="staPrev"></span></div>' +
    '<div class="seg lok-seg" role="group" aria-label="Jenis lokasi" style="margin-bottom:12px">' + [['STA', 'STA jalan hauling'], ['LAIN', 'Area di luar jalan']].map(x => '<button type="button" data-lok="' + x[0] + '" aria-pressed="' + (F.lokMode === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
    (F.lokMode === 'LAIN'
      ? '<label class="field"><span>' + (isBd ? 'Lokasi unit' : 'Area pekerjaan') + ' <b class="req">*</b></span><select class="in" name="lokasiLain" data-combo data-combo-free data-ph="Pilih atau ketik nama area">' + areaOpts(F.lokasiLain) + '</select><div data-err="lokasiLain"></div></label>' +
        '<p class="cap" style="margin:6px 0 0">Pilih dari daftar (Workshop, CSA, Waterfill, Parking Bay, dst.) atau ketik nama area baru. Laporan di area tidak dihitung di statistik per Km.</p>'
      : (isBd ? '<div class="sta-row one">' + staBox('Posisi unit', 'kmAwal', 'mAwal') + '</div>' : '<div class="sta-row">' + staBox('STA awal', 'kmAwal', 'mAwal') + staBox('STA akhir', 'kmAkhir', 'mAkhir') + '</div>') +
        '<div class="pt pt-sta" id="staMap"></div>' +
        '<p class="cap" style="margin:6px 0 0">Km 0–78, meter 0–999. Contoh: 12+300 diisi Km 12, meter 300. Pilih <b>Area di luar jalan</b> bila ' + (isBd ? 'unit' : 'pekerjaan') + ' tidak di jalan hauling.</p>') + '</section>' +
    // 3 Unit (harian)
    (isBd ? '' : '<section class="card"><div class="card-h"><h2 class="t-md">Unit</h2><span class="cap" id="unitCount"></span></div><div class="stack" id="units"></div><div data-err="units"></div>' +
    '<button type="button" class="btn btn-dash" id="addUnit" style="margin-top:12px">' + ic('plus') + ' Tambah unit</button></section>') +
    '</div><div class="stack">' +
    // 4 Kendala / Unit BD
    (isBd ? '<section class="card"><div class="card-h"><h2 class="t-md">Unit Breakdown / Servis</h2><span class="cap num" id="kendTot"></span></div><div class="stack" id="kendala"></div><div data-err="kendala"></div>' +
      '<button type="button" class="btn btn-dash" id="addKend" style="margin-top:12px">' + ic('plus') + ' Tambah unit</button></section>'
      : '<section class="card"><div class="card-h"><h2 class="t-md">Kendala (opsional)</h2><span class="cap num" id="kendTot"></span></div><div class="stack" id="kendala"></div>' +
      '<button type="button" class="btn btn-dash" id="addKend" style="margin-top:12px">' + ic('plus') + ' Tambah kendala</button></section>') +
    // 5 Foto & keterangan
    '<section class="card" id="secFoto"><div class="card-h"><h2 class="t-md">Foto &amp; Keterangan</h2></div>' +
    fotoTombol() + '<p class="cap ft-n" id="fotoLbl"></p>' +
    '<div class="thumbs" id="thumbs" style="margin:12px 0"></div>' +
    '<label class="field"><div class="row between"><span class="l-md">Keterangan</span><span class="cap num" id="ketCount"></span></div><textarea class="in" name="keterangan" maxlength="500" rows="3" placeholder="' + (isBd ? 'Catatan tambahan, mis. menunggu mekanik / suku cadang.' : 'Uraian singkat pekerjaan, kondisi jalan, dsb.') + '">' + esc(F.keterangan) + '</textarea><div data-err="keterangan"></div></label></section>' +
    '</div></div>' +
    '<aside class="sum-panel"><section class="card sum-card desk-only" aria-label="Ringkasan laporan"><div class="card-h"><h2 class="t-md">' + (isBd ? 'Ringkasan BD / Servis' : 'Ringkasan Laporan') + '</h2><span class="pill p-info" id="sumReady"></span></div><dl class="sum" id="sum"></dl></section>' +
    '<div id="fErrTop"></div>' +
    '<button type="submit" class="btn btn-primary btn-lg btn-save" id="fSave">' + (F.editId ? 'Simpan Perubahan' : isBd ? 'Kirim Laporan' : 'Simpan Laporan') + '</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="fReset">' + ic('trash', 's16') + (F.editId ? ' Batal ubah' : ' Kosongkan form') + '</button>' +
    '</aside></form>');
  $$('[data-lok]', page).forEach(b => b.onclick = () => { if (F.lokMode === b.dataset.lok) return; F.lokMode = b.dataset.lok; Form.errs = {}; Form.persist(); viewInput({}); });
  $$('[data-jenis]', page).forEach(b => b.onclick = () => {
    if (pilihTabInput(b.dataset.jenis)) return;
    if (b.disabled || F.jenis === b.dataset.jenis) return;
    F.jenis = b.dataset.jenis;
    if (F.jenis === 'BD' && !F.bd.length) F.bd.push(blankBd());
    Form.errs = {}; Form.persist(); viewInput({});
  });
  void title; void maxFoto; DopUI.pasangRencana(page, F);
  const f = $('#fLap');
  const KL = () => isBd ? F.bd : F.kendala; // daftar kendala aktif (harian) atau unit BD (laporan BD)
  const srv = k => k.komponen === BD_SERVIS; // V1.5.3 b2: servis berkala, uraian boleh kosong
  function bdOk(k) { return !!(k.no && k.komponen && (srv(k) || String(k.ket || '').trim().length > 0) && (k.status || (isBd && !k.selesai))); }
  function renderSum() {
    const el = $('#sum'); if (!el) return;
    const lokLain = F.lokMode === 'LAIN';
    const okSta = lokLain ? String(F.lokasiLain).trim().length >= 3 : isBd ? (F.kmAwal !== '' && F.mAwal !== '') : ['kmAwal', 'mAwal', 'kmAkhir', 'mAkhir'].every(k => F[k] !== '' && F[k] != null);
    const a = (+F.kmAwal) * 1000 + (+F.mAwal), b = isBd ? a : (+F.kmAkhir) * 1000 + (+F.mAkhir);
    const units = F.units.filter(u => u.no).map(u => u.no);
    const kTot = KL().reduce((t, k) => t + (durasi(k) || 0), 0);
    const kOk = KL().every(k => (k.jenis || isBd) && (isBd ? jamValid(k.mulai) && (!k.selesai || durasi(k) > 0) : durasi(k) > 0) && (k.jenis !== BD_JENIS || bdOk(k)));
    const row = (lab, val, ok) => '<div><dt>' + (ok ? ic('check', 's16') : '<i class="dot-empty"></i>') + lab + '</dt><dd>' + val + '</dd></div>';
    const lok = lokLain ? (okSta ? '<b>' + esc(F.lokasiLain.trim()) + '</b>' : '<span class="muted">Lokasi belum diisi</span>') : okSta ? '<b class="num">STA ' + staR(Math.min(a, b), Math.max(a, b)) + '</b> ' + zonePill(Math.min(a, b), Math.max(a, b), F.tanggal) + (isBd ? '' : '<br><span class="cap">' + (k => k.length > 4 ? k.length + ' segmen · Km ' + k[0] + '–' + k[k.length - 1] : 'Km ' + k.join(', '))(kmList(Math.min(a, b), Math.max(a, b), F.tanggal)) + '</span>') : '<span class="muted">STA belum lengkap</span>';
    const bdUnits = F.bd.filter(k => k.no).map(k => k.no);
    const bdLengkap = F.bd.length > 0 && kOk;
    const items = isBd ? [
      row('Tanggal & shift', F.tanggal ? esc(fTgl(F.tanggal)) + ' · ' + esc(mLabel('SHIFT', F.shift)) : '<span class="muted">Belum diisi</span>', !!(F.tanggal && F.shift)),
      row('Lokasi unit', lok, okSta),
      row(F.bd.length && F.bd.every(srv) ? 'Unit servis' : 'Unit BD', bdUnits.length ? esc(bdUnits.join(', ')) + ' · ' + (F.bd.some(k => !k.selesai) ? F.bd.filter(k => !k.selesai).length + ' belum ready' + (kTot ? ' · ' + fMenit(kTot) + ' selesai' : '') : fMenit(kTot)) + (kOk ? '' : '<br><span class="cap" style="color:var(--on-accent-c)">Lengkapi komponen, uraian, jam & status</span>') : '<span class="muted">Belum ada unit</span>', bdLengkap),
      row('Foto', (F.photos.length + F.fotoLama.length) + ' dari ' + setNum('MAKS_FOTO', 3), true)
    ] : [
      row('Tanggal & shift', F.tanggal ? esc(fTgl(F.tanggal)) + ' · ' + esc(mLabel('SHIFT', F.shift)) : '<span class="muted">Belum diisi</span>', !!(F.tanggal && F.shift)),
      row('Kategori', F.kategori ? esc(mLabel('KATEGORI', F.kategori)) : '<span class="muted">Belum dipilih</span>', !!F.kategori),
      row(lokLain ? 'Area' : 'Lokasi', lok, okSta),
      row('Unit', units.length ? esc(units.join(', ')) : '<span class="muted">Belum ada unit</span>', units.length > 0),
      row('Kendala', F.kendala.length ? fMenit(kTot) + ' · ' + F.kendala.length + ' catatan' + (kOk ? '' : '<br><span class="cap" style="color:var(--on-accent-c)">Lengkapi jenis, jam & detail BD</span>') : 'Tidak ada', kOk),
      row('Foto', (F.photos.length + F.fotoLama.length) + ' dari ' + setNum('MAKS_FOTO', 3), true)
    ];
    el.innerHTML = items.join('');
    const flagsW = isBd ? [!!(F.tanggal && F.shift), okSta, bdLengkap] : [!!(F.tanggal && F.shift), !!F.kategori, okSta, units.length > 0];
    const wajib = flagsW.filter(Boolean).length, nW = flagsW.length;
    $('#sumReady').textContent = wajib === nW ? 'Siap dikirim' : wajib + ' dari ' + nW + ' wajib';
    $('#sumReady').className = 'pill ' + (wajib === nW ? 'p-ok' : 'p-warn');
    const pg = $('#prog');
    if (pg) {
      const flags = flagsW.concat([F.photos.length + F.fotoLama.length > 0]);
      const labs = isBd ? ['Waktu', 'Lokasi', 'Unit', 'Foto'] : ['Waktu', 'Kategori', 'Lokasi', 'Unit', 'Foto'];
      pg.innerHTML = '<div class="row between" style="font-size:13px;font-weight:600"><span>' + (isBd ? 'Laporan BD / servis baru' : 'Laporan baru') + '</span><span style="color:' + (wajib === nW ? 'var(--on-success-c)' : 'var(--on-accent-c)') + '">' + wajib + ' dari ' + nW + ' isian wajib</span></div>' +
        '<div class="bars" style="grid-template-columns:repeat(' + flags.length + ',1fr)">' + flags.map(f => '<span class="' + (f ? 'ok' : '') + '"></span>').join('') + '</div>' +
        '<div class="labs" style="grid-template-columns:repeat(' + flags.length + ',1fr)">' + labs.map(l => '<span>' + l + '</span>').join('') + '</div>';
    }
  }
  const upd = () => { Form.persist(); renderSum(); };

  // isian dasar
  f.addEventListener('input', e => {
    const n = e.target.name; if (!n) return;
    if (['kmAwal', 'mAwal', 'kmAkhir', 'mAkhir'].indexOf(n) >= 0) {
      F[n] = e.target.value.replace(/[^\d]/g, '').slice(0, n[0] === 'k' ? 2 : 3);
      if (e.target.value !== F[n]) e.target.value = F[n];
      staPrev();
      // Km 2 digit (atau > 7) → lompat ke isian meter
      if (n[0] === 'k' && (F[n].length === 2 || +F[n] > 7)) { const m = f.querySelector('[name="m' + n.slice(2) + '"]'); if (m && document.activeElement === e.target) m.focus(); }
    }
    else if (n === 'lokasiLain') { F.lokasiLain = e.target.value; clearErr('lokasiLain'); }
    else if (n === 'keterangan') { F.keterangan = e.target.value; $('#ketCount').textContent = F.keterangan.length + ' / 500'; }
    else if (n === 'tanggal' || n === 'shift') F[n] = e.target.value;
    clearErr(n); upd();
    if (!Object.keys(Form.errs).length) $('#fErrTop').innerHTML = '';
  });
  f.addEventListener('change', e => { const n = e.target.name; if (n === 'lokasiLain') { F.lokasiLain = e.target.value; clearErr('lokasiLain'); staPrev(); upd(); return; } if (n === 'tanggal' || n === 'shift') { F[n] = e.target.value; if (!isBd) { F.kendala.forEach(k => { if (k.auto) k.ubah = false; }); syncBdOtomatis(); renderKendala(); segarBd(); } if (isBd) renderKendala(); else { const w = $('#dpWrap'); if (w) w.innerHTML = DopUI.pilihRencana(F); } upd(); } });
  if ($('#kat')) $('#kat').onclick = e => {
    const b = e.target.closest('[data-kat]'); if (!b) return;
    F.kategori = b.dataset.kat;
    $('#kat').innerHTML = katChips(F.kategori);
    clearErr('kategori'); upd();
  };
  function staPrev() {
    if (F.lokMode === 'LAIN') { $('#staPrev').textContent = F.lokasiLain.trim() ? F.lokasiLain.trim() : 'Area belum dipilih'; return; }
    const ok = isBd ? (F.kmAwal !== '' && F.mAwal !== '') : ['kmAwal', 'mAwal', 'kmAkhir', 'mAkhir'].every(k => F[k] !== '' && F[k] != null);
    const a = (+F.kmAwal) * 1000 + (+F.mAwal), b = isBd ? a : (+F.kmAkhir) * 1000 + (+F.mAkhir);
    const lo = Math.min(a, b), hi = Math.max(a, b), valid = ok && hi <= 78000 && +F.mAwal <= 999 && (isBd || +F.mAkhir <= 999);
    const zs = valid ? Array.from(new Set(zonesAt(F.tanggal).filter(z => z.a < Math.max(hi, lo + 1) && z.b > lo && z.k !== 'NA').map(z => z.k))) : []; // V1.3: segmen versi tanggal laporan
    const kl = valid ? kmList(lo, hi, F.tanggal) : [], lewat = valid && bypassAt(F.tanggal) && (staLewat(a) || staLewat(b)); // V1.4.1
    if (lewat) { $('#staPrev').textContent = STA_BYPASS_PESAN; const mp = $('#staMap'); if (mp) Peta.pasang(mp, 'sta', { tgl: F.tanggal }); return; }
    $('#staPrev').textContent = valid ? 'STA ' + staR(lo, hi) + (isBd ? '' : ' · Km ' + (kl.length > 3 ? kl[0] + '–' + kl[kl.length - 1] : kl.join(', '))) + (zs.length ? ' · ' + zs.join(' / ') : '') : 'STA belum lengkap';
    const mp = $('#staMap'); if (mp) Peta.pasang(mp, 'sta', { mark: valid ? [lo, hi] : null, markTeks: valid ? (hi - lo > 1 ? sta(lo) + ' – ' + sta(hi) : sta(lo)) : '', tgl: F.tanggal });
  }
  // unit
  function renderUnits() {
    if (!$('#units')) return;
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
  if ($('#units')) $('#units').addEventListener('change', e => {
    const row = e.target.closest('[data-i]'); if (!row) return;
    const i = +row.dataset.i, k = e.target.dataset.u;
    F.units[i][k] = e.target.value;
    if (k === 'tipe') F.units[i].no = '';
    clearErr('units.' + i); clearErr('units'); syncBdOtomatis(true); renderUnits(); renderKendala(); upd();
  });
  if ($('#units')) $('#units').addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (!d) return; F.units.splice(+d.dataset.del, 1); syncBdOtomatis(); renderUnits(); renderKendala(); upd(); });
  if ($('#addUnit')) $('#addUnit').onclick = () => { F.units.push({ tipe: '', no: '' }); renderUnits(); upd(); const last = $$('#units [data-u=tipe]').pop(); if (last) last.focus(); };

  /** BD & servis pada tanggal + shift form ini. Tanpa sinyal: hanya unit yang masih BD menurut data di perangkat (sisanya dilengkapi server saat laporan terkirim). */
  function bdForm() {
    const s = BdShift.get(F.tanggal, F.shift, F.editId); if (s) return { server: true, unit: s };
    const j = SHIFT_JAM[F.shift], o = {}, ms = (t, x) => Date.UTC(+t.slice(0, 4), t.slice(5, 7) - 1, +t.slice(8, 10), +x.slice(0, 2), +x.slice(3)) - 7 * 3600e3; if (!F.tanggal) return { unit: o };
    const w = j ? [ms(F.tanggal, j[0]), ms(j[1] < j[0] ? tglPlus(F.tanggal, 1) : F.tanggal, j[1])] : null;
    BdAktif.rows().slice().sort((x, y) => isServis(x) - isServis(y)).forEach(r => { // BD didahulukan dari servis
      const u = unitKey(r[BD.unit]); if (o[u] || (w && r[BD.a] >= w[1]) || (F.editId && r[BD.lap] === F.editId)) return;
      const jam = t => new Date(t + 7 * 3600e3).toISOString().slice(11, 16);
      o[u] = [{ id: bdLive(r) ? r[BD.idk] : '', unit: r[BD.unit], komp: r[BD.komp] || '', ket: r[BD.uraian] || '', mulai: w ? jam(Math.max(w[0], r[BD.a])) : '', selesai: w ? j[1] : '', status: 'BD', sejak: r[BD.a] || 0, live: 1, ts: r[BD.ts] || 0 }];
    });
    return { unit: o };
  }
  /**
   * V1.2: unit di laporan yang masih BD otomatis masuk kendala. V1.5.4: semua BD/servis yang terjadi pada tanggal + shift laporan (juga yang sudah ready),
   * juga saat form dibuka dari rencana, dan jamnya mengikuti Historical BD. Kendala yang sudah diubah pengguna tidak ditimpa. → true bila ada yang berubah.
   */
  function syncBdOtomatis(notify) {
    if (isBd) return false;
    const asal = bdForm(), kini = F.tanggal + '|' + F.shift, pilih = F.units.map(u => u.no).filter(Boolean), baru = [], ev = no => asal.unit[unitKey(no)] || []; let beda = false;
    if (F.editId && F.bdCek && !asal.server) return false; // edit tanpa sinyal: kendala yang tersimpan tidak disentuh
    if (asal.server && F.editId && F.bdCek) { // laporan lama: BD yang sudah tercatat saat laporan terakhir disimpan tetapi tidak ada di kendalanya = sengaja dihapus
      F.bdSkip = (F.bdSkip || []).concat(pilih.filter(no => ev(no).length && ev(no).every(x => x.ts <= F.bdCek) && !F.kendala.some(k => k.jenis === BD_JENIS && k.no === no))); F.bdCek = 0;
    }
    const sisa = F.kendala.filter(k => !k.auto || (pilih.indexOf(k.no) >= 0 && (k.ubah || (asal.server ? ev(k.no).some(x => x.id === k.refBd) : k.untuk === kini || ev(k.no).length))));
    if (sisa.length !== F.kendala.length) { F.kendala = sisa; beda = true; }
    pilih.forEach(no => {
      if ((F.bdSkip || []).indexOf(no) >= 0) return;
      const punya = F.kendala.filter(k => k.jenis === BD_JENIS && k.no === no), l = ev(no); if (!l.length || punya.some(k => !k.auto || k.ubah)) return;
      const isi = l.map(x => ({ jenis: BD_JENIS, no, mulai: x.mulai, selesai: x.selesai, komponen: x.komp, ket: x.ket, tindakan: '', status: x.status, refBd: x.id, auto: true, sejak: x.sejak || 0, live: !!x.live, untuk: kini }));
      const sidik = k => [k.mulai, k.selesai, k.komponen, k.ket, k.status, k.refBd].join('~'); if (punya.length && !asal.server && punya[0].untuk === kini) return;
      if (punya.map(sidik).join('|') === isi.map(sidik).join('|')) return;
      if (!punya.length) baru.push(l); const di = punya.length ? F.kendala.indexOf(punya[0]) : F.kendala.length; F.kendala = F.kendala.filter(k => punya.indexOf(k) < 0); F.kendala.splice(di, 0, ...isi); beda = true;
    });
    if (baru.length && notify) {
      const x = baru[0][0], semuaBd = baru.every(l => l.every(y => y.status === 'BD')), sv = baru.every(l => l.every(y => y.komp === BD_SERVIS));
      toast(baru.map(l => l[0].unit).join(', ') + (semuaBd ? (sv ? ' masih diservis' : ' masih BD') : (sv ? ' diservis' : ' BD') + (baru.length === 1 && baru[0].length === 1 ? ' ' + x.mulai + '–' + x.selesai : ' di shift ini')) + ' — otomatis masuk kendala.', 'info', 5000);
    }
    return beda;
  }
  /** Ambil BD shift ini dari server, lalu sesuaikan kendala otomatis tanpa mengganggu yang sedang diketik. */
  function segarBd() {
    if (isBd || !F.tanggal || !F.shift) return; const k = F.tanggal + F.shift;
    BdShift.muat(F.tanggal, F.shift, F.editId).then(ada => { if (!ada || !f.isConnected || Form.F !== F || F.tanggal + F.shift !== k) return; if (syncBdOtomatis(true)) { renderKendala(); upd(); } });
  }
  // kendala
  function durasi(k) {
    const p = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : -1; }; const a = p(k.mulai), b = p(k.selesai);
    if (a < 0 || b < 0) return null;
    // V1.3: Laporan BD "Sudah ready" → durasi dari tanggal+jam mulai s/d tanggal+jam ready
    if (F.jenis === 'BD') { const t1 = tglMulaiBd(k), t2 = tglSelesaiBd(k); if (!t1 || !t2) return null; const m = (Date.UTC(+t2.slice(0, 4), t2.slice(5, 7) - 1, +t2.slice(8, 10)) - Date.UTC(+t1.slice(0, 4), t1.slice(5, 7) - 1, +t1.slice(8, 10))) / 60000 + b - a; return m > 0 ? m : null; }
    // V1.2: BD yang mulai di tanggal lebih awal → durasi sampai jam selesai di tanggal laporan
    const tm = F.jenis === 'BD' ? tglMulaiBd(k) : '';
    if (tm && F.tanggal && tm < F.tanggal) { const hari = Math.round((new Date(F.tanggal) - new Date(tm)) / 864e5); let d = hari * 1440 + b - a; if (d <= 0) d += 1440; return d; }
    return (b - a + 1440) % 1440;
  }
  function tglMulaiBd(k) { return k.tglMulaiSet && k.tglMulai ? k.tglMulai : tglJamShift(F.tanggal, F.shift, k.mulai); }
  // V1.3: tanggal ready otomatis = tanggal mulai (hari berikutnya bila jam ready < jam mulai), kecuali diubah pengguna
  function tglSelesaiBd(k) { if (k.tglSelesaiSet && k.tglSelesai) return k.tglSelesai; const t = tglMulaiBd(k); return t && jamValid(k.mulai) && jamValid(k.selesai) && k.selesai < k.mulai ? tglPlus(t, 1) : t; }
  function bdLiveMin(k) { const t = F.jenis === 'BD' ? tglMulaiBd(k) : F.tanggal; if (!t || !jamValid(k.mulai)) return 0; const p = t.split('-'); return Math.max(0, (Date.now() + (window.CLOCK_OFF || 0) - (Date.UTC(+p[0], p[1] - 1, +p[2], +k.mulai.slice(0, 2), +k.mulai.slice(3)) - 7 * 3600e3)) / 60000); }
  function sejak(k) { const t = F.jenis === 'BD' ? tglMulaiBd(k) : F.tanggal; return (t !== F.tanggal ? fTgl(t) + ' ' : '') + esc(k.mulai); }
  function kPill(k) { return F.jenis !== 'BD' ? '' : k.kondisi === 'READY' ? '<span class="pill p-ok">Sudah ready</span>' : srv(k) ? '<span class="pill p-info">Masih diservis</span>' : '<span class="pill p-err">Masih BD</span>'; }
  function kDur(k) { const d = durasi(k); return F.jenis === 'BD' && jamValid(k.mulai) && k.kondisi !== 'READY' ? '<b style="color:' + (srv(k) ? '#1D5FA8' : 'var(--on-error-c)') + '">Berjalan sejak ' + sejak(k) + ' · ' + fDur(bdLiveMin(k)) + '</b>' : d === null ? 'Durasi: —' : 'Durasi: ' + (F.jenis === 'BD' ? fDur(d) + ' (' + fTgl(tglMulaiBd(k)) + ' ' + esc(k.mulai) + ' → ' + fTgl(tglSelesaiBd(k)) + ' ' + esc(k.selesai) + ')' : fMenit(d) + (k.selesai < k.mulai ? ' (melewati tengah malam)' : '')); }
  // perbarui satu baris tanpa merender ulang (fokus tidak pindah saat mengetik jam)
  function updKRow(row) { const k = KL()[+row.dataset.i]; if (!k) return; const tmi = row.querySelector('[data-k=tglMulai]'); if (tmi && !k.tglMulaiSet) tmi.value = tglMulaiBd(k); const tsi = row.querySelector('[data-k=tglSelesai]'); if (tsi) { if (!k.tglSelesaiSet) tsi.value = tglSelesaiBd(k); tsi.min = tglMulaiBd(k); } row.classList.toggle('ongoing', F.jenis === 'BD' && k.kondisi !== 'READY'); const dd = row.querySelector('.kdur'); if (dd) dd.innerHTML = kDur(k); const pp = row.querySelector('.kpill'); if (pp) pp.innerHTML = kPill(k);
    const tot = KL().reduce((s, x) => s + (durasi(x) || 0), 0); $('#kendTot').textContent = tot ? 'Total ' + fMenit(tot) : ''; }
  /** Penjelasan kendala yang diisi dari Historical BD. */
  function autoTeks(k, sv) {
    const n = sv ? 'servis' : 'BD', sj = k.sejak ? ' sejak ' + fJamTgl(k.sejak) : '';
    if (k.live !== false && (k.status === 'BD' || k.ubah)) return (sv ? ' masih diservis' : ' masih BD') + sj + (k.refBd ? '. Pilih <b>Sudah normal</b> bila unit ready di shift ini — ' + n + ' berjalan ditutup otomatis pada jam selesai.' : '.');
    if (k.status === 'RFU') return (sv ? ' diservis ' : ' BD ') + esc(k.mulai) + '–' + esc(k.selesai) + ', sudah ready. Jam mengikuti Historical BD.';
    return (sv ? ' diservis' : ' BD') + sj + ', belum ready sampai jam selesai di bawah. Jam mengikuti Historical BD.';
  }
  function renderKendala() {
    const unitOpts = F.units.filter(u => u.no).map(u => u.no);
    const lain = M('UNIT').map(u => u.k).filter(k => unitOpts.indexOf(k) < 0);
    $('#kendala').innerHTML = KL().length ? KL().map((k, i) => {
      const isBd = k.jenis === BD_JENIS || F.jenis === 'BD', sv = isBd && srv(k), kt = sv ? 'servis' : 'breakdown';
      const unitSel = F.jenis === 'BD'
        ? '<label class="field sm"><span>No. unit yang ' + (sv ? 'diservis' : 'breakdown') + ' <b class="req">*</b></span><select class="in" data-k="no"><option value="">Pilih unit</option>' +
          M('TIPE_UNIT').map(t => '<optgroup label="' + esc(t.l) + '">' + M('UNIT').filter(u => u.g === t.k).map(u => { const dipakai = u.k !== k.no && F.bd.some(x => x.no === u.k); return '<option value="' + esc(u.k) + '"' + (u.k === k.no ? ' selected' : '') + (dipakai ? ' disabled' : '') + '>' + esc(u.l) + (dipakai ? ' (sudah dicatat)' : '') + '</option>'; }).join('') + '</optgroup>').join('') + '</select></label>'
        : isBd
        ? '<label class="field sm"><span>No. unit yang ' + (sv ? 'diservis' : 'breakdown') + ' <b class="req">*</b></span><select class="in" data-k="no"' + (k.auto ? ' disabled' : '') + '><option value="">Pilih unit</option>' +
          (unitOpts.length ? '<optgroup label="Unit di laporan ini">' + unitOpts.map(n => '<option' + (n === k.no ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</optgroup>' : '') +
          '<optgroup label="Unit lain">' + lain.map(n => '<option' + (n === k.no ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</optgroup></select></label>'
        : '<label class="field sm"><span>No. unit terkait (opsional)</span><select class="in" data-k="no"><option value="">Semua unit / cuaca</option>' + unitOpts.map(n => '<option' + (n === k.no ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>';
      const bdBox = isBd ? '<div class="bd-box">' +
        '<p class="l-sm" style="margin:0;color:var(--on-accent-c)">' + ic('truck', 's16') + ' Detail ' + kt + ' — tampil di Historical BD' + (sv ? ', mengurangi PA' : '') + '</p>' +
        (F.jenis === 'BD' && sv ? '' : '<label class="field sm"><span>Komponen yang rusak <b class="req">*</b></span><select class="in" data-k="komponen"><option value="">Pilih komponen</option>' + (F.jenis === 'BD' ? M('KOMPONEN_BD').filter(c => c.k !== BD_SERVIS) : kompBd()).map(c => '<option' + (c.k === k.komponen ? ' selected' : '') + ' value="' + esc(c.k) + '">' + esc(c.l) + '</option>').join('') + '</select></label>') +
        '<label class="field sm"><span>' + (sv ? 'Jenis servis (opsional)' : 'Uraian kerusakan <b class="req">*</b>') + ' <span class="cap num" style="float:right">' + String(k.ket || '').length + ' / 300</span></span><textarea class="in" rows="2" maxlength="300" data-k="ket" placeholder="' + (sv ? 'Contoh: Servis 250 jam, ganti oli mesin dan filter' : 'Contoh: Selang hidrolik lift cylinder kiri pecah, oli bocor, blade tidak bisa naik') + '">' + esc(k.ket || '') + '</textarea></label>' +
        '<label class="field sm"><span>Tindakan / perbaikan (opsional)</span><input class="in" maxlength="200" data-k="tindakan" value="' + esc(k.tindakan || '') + '" placeholder="' + (sv ? 'Contoh: Ada rembesan oli' : 'Contoh: Ganti selang oleh mekanik, unit ditarik ke workshop') + '"></label>' +
        (F.jenis === 'BD'
          // V1.3: Laporan BD — kondisi sekarang: Masih BD (berjalan) atau Sudah ready (tanggal & jam ready, boleh jauh di masa lalu)
          ? '<div class="field sm bd-stfield"><span>Kondisi unit sekarang <b class="req">*</b></span><div class="grid2 tight" role="radiogroup" aria-label="Kondisi unit sekarang">' +
            [['BD', sv ? 'Masih servis' : 'Masih BD'], ['READY', 'Sudah ready']].map(x => '<button type="button" class="chip" role="radio" data-kond="' + x[0] + '" aria-pressed="' + ((k.kondisi || 'BD') === x[0]) + '" aria-checked="' + ((k.kondisi || 'BD') === x[0]) + '"><span>' + x[1] + '</span>' + ((k.kondisi || 'BD') === x[0] ? ic('check', 's16') : '') + '</button>').join('') + '</div></div>' +
            (k.kondisi === 'READY'
              ? '<div class="grid2 tight"><label class="field sm"><span>Tanggal ready <b class="req">*</b></span><input class="in" type="date" data-k="tglSelesai" value="' + esc(tglSelesaiBd(k)) + '" min="' + esc(tglMulaiBd(k)) + '" max="' + todayWIB() + '"></label>' +
                '<label class="field sm"><span>Jam ready <b class="req">*</b></span>' + jamIn('data-k="selesai" aria-label="Jam unit ready, format JJ:MM"', k.selesai) + '</label></div>'
              : '<div class="banner ' + (sv ? 'info' : 'err') + ' bd-ongo" style="margin:0">' + ic('clock') + '<span><b>Unit masih ' + (sv ? 'diservis' : 'BD') + '</b> — durasi dihitung terus sampai unit ditandai <b>Unit ready</b> di Historical BD. Pilih <b>Sudah ready</b> bila unit sudah normal (untuk ' + (sv ? 'servis' : 'BD') + ' lama, isi tanggal ready-nya).</span></div>')
          : '<div class="field sm bd-stfield"><span>Status unit di akhir shift <b class="req">*</b></span><div class="grid2 tight" role="radiogroup">' +
            Object.keys(BD_STATUS).map(st => '<button type="button" class="chip" role="radio" data-st="' + st + '" aria-pressed="' + (k.status === st) + '" aria-checked="' + (k.status === st) + '"><span>' + BD_STATUS[st] + '</span>' + (k.status === st ? ic('check', 's16') : '') + '</button>').join('') + '</div>' +
            (k.status === 'BD' ? '<span class="cap">Isi jam selesai = jam akhir shift. Shift berikutnya mencatat lanjutan BD unit ini.</span>' : '') + '</div>') + '</div>' : '';
      return '<div class="sub' + (isBd ? ' is-bd' : '') + (F.jenis === 'BD' && k.kondisi !== 'READY' ? ' ongoing' : '') + (sv ? ' is-sv' : '') + '" data-i="' + i + '">' + (F.jenis === 'BD'
        ? '<div class="row between"><b class="l-md">' + tile('wrench', sv ? 'blue' : 'red', 'soft', 'sm') + ' Unit ' + (sv ? 'servis ' : 'BD ') + (i + 1) + (k.no ? ' · ' + esc(k.no) : '') + '</b>' + '<span class="kpill">' + kPill(k) + '</span></div>'
        : (k.auto ? '<div class="auto-note">' + ic('link', 's16') + '<span><b>Otomatis</b> · ' + esc(k.no) + autoTeks(k, sv) + '</span></div>' : '') +
          '<label class="field sm"><span>Jenis kendala</span><select class="in" data-k="jenis"' + (k.auto ? ' disabled' : '') + '><option value="">Pilih jenis</option>' + M('KENDALA').map(j => '<option' + (j.k === k.jenis ? ' selected' : '') + ' value="' + esc(j.k) + '">' + esc(j.l) + '</option>').join('') + '</select></label>') +
        (F.jenis === 'BD' ? '<div class="field sm"><span>Unit berhenti karena <b class="req">*</b></span><div class="grid2 tight" role="radiogroup" aria-label="Unit berhenti karena">' +
          [['BD', 'Breakdown'], ['SV', 'Servis berkala']].map(x => { const on = (x[0] === 'SV') === sv; return '<button type="button" class="chip" role="radio" data-henti="' + x[0] + '" aria-pressed="' + on + '" aria-checked="' + on + '"><span>' + x[1] + '</span>' + (on ? ic('check', 's16') : '') + '</button>'; }).join('') + '</div></div>' + unitSel : '') +
        (F.jenis === 'BD'
          ? '<p class="l-sm bd-mulai-h">' + ic('calendar', 's16') + ' Mulai ' + kt + ' <span class="cap" style="font-weight:500">— boleh jauh sebelum tanggal laporan (' + (sv ? 'servis' : 'BD') + ' lama yang belum diinput)</span></p>' +
            '<div class="grid2 tight"><label class="field sm"><span>Tanggal mulai ' + (sv ? 'servis' : 'BD') + ' <b class="req">*</b></span><input class="in" type="date" data-k="tglMulai" value="' + esc(tglMulaiBd(k)) + '" max="' + esc(tglPlus(F.tanggal || todayWIB(), SHIFT_JAM[F.shift] && SHIFT_JAM[F.shift][1] < SHIFT_JAM[F.shift][0] ? 1 : 0)) + '"></label>' +
            '<label class="field sm"><span>Jam mulai <b class="req">*</b></span>' + jamIn('data-k="mulai" aria-label="Jam mulai breakdown, format JJ:MM"', k.mulai) + '</label></div>'
          : '<div class="grid2 tight"><label class="field sm"><span>Jam mulai <b class="req">*</b></span>' + jamIn('data-k="mulai" aria-label="Jam mulai, format JJ:MM"', k.mulai) + '</label><label class="field sm"><span>Jam selesai <b class="req">*</b></span>' + jamIn('data-k="selesai" aria-label="Jam selesai, format JJ:MM"', k.selesai) + '</label></div>') +
        (F.jenis === 'BD' ? '' : unitSel) + bdBox +
        (isBd ? '' : '<label class="field sm"><span>Keterangan (opsional)</span><input class="in" maxlength="300" data-k="ket" value="' + esc(k.ket || '') + '" placeholder="Contoh: hujan lebat, jalan licin"></label>') +
        '<div class="row between"><span class="cap num kdur">' + kDur(k) + '</span>' +
        '<button type="button" class="btn btn-sm btn-danger" data-del="' + i + '">' + (F.jenis === 'BD' ? 'Hapus unit' : 'Hapus kendala') + '</button></div><div data-err="kendala.' + i + '"></div></div>';
    }).join('') : '<p class="cap" style="margin:0">' + (F.jenis === 'BD' ? 'Belum ada unit. Tekan Tambah unit.' : 'Tidak ada kendala. Tambahkan bila ada hujan, unit breakdown, atau hambatan lain.') + '</p>';
    const tot = KL().reduce((s, k) => s + (durasi(k) || 0), 0);
    $('#kendTot').textContent = tot ? 'Total ' + fMenit(tot) : '';
    showErrs();
  }
  $('#kendala').addEventListener('change', e => {
    const row = e.target.closest('[data-i]'); if (!row) return;
    KL()[+row.dataset.i][e.target.dataset.k] = e.target.value; KL()[+row.dataset.i].ubah = true;
    if (e.target.dataset.k === 'tglMulai') KL()[+row.dataset.i].tglMulaiSet = true; // diubah pengguna → tidak mengikuti aturan shift lagi
    if (e.target.dataset.k === 'tglSelesai') KL()[+row.dataset.i].tglSelesaiSet = true;
    if (e.target.classList.contains('jam') || e.target.dataset.k === 'tglMulai' || e.target.dataset.k === 'tglSelesai') { clearErr('kendala.' + row.dataset.i); updKRow(row); upd(); return; }
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') { upd(); return; }
    clearErr('kendala.' + row.dataset.i); renderKendala(); upd();
  });
  $('#kendala').addEventListener('input', e => { // simpan ketikan uraian tanpa merender ulang (fokus tidak hilang)
    const row = e.target.closest('[data-i]'); if (!row || !e.target.dataset.k || e.target.tagName === 'SELECT') return;
    KL()[+row.dataset.i][e.target.dataset.k] = e.target.value; KL()[+row.dataset.i].ubah = true; upd();
    if (e.target.classList.contains('jam')) updKRow(row);
    if (e.target.dataset.k === 'ket' && e.target.tagName === 'TEXTAREA') { const c = e.target.closest('label').querySelector('.cap'); if (c) c.textContent = e.target.value.length + ' / 300'; }
  });
  $('#kendala').addEventListener('click', e => {
    const kd0 = e.target.closest('[data-kond]');
    if (kd0) { const i = +kd0.closest('[data-i]').dataset.i, k = KL()[i]; k.kondisi = kd0.dataset.kond; k.status = k.kondisi === 'READY' ? 'RFU' : 'BD'; if (k.kondisi === 'BD') { k.selesai = ''; k.tglSelesai = ''; k.tglSelesaiSet = false; } clearErr('kendala.' + i); renderKendala(); upd(); return; }
    const hn = e.target.closest('[data-henti]');
    if (hn) { const i = +hn.closest('[data-i]').dataset.i, k = KL()[i], s = hn.dataset.henti === 'SV'; if (s !== srv(k)) k.komponen = s ? BD_SERVIS : ''; clearErr('kendala.' + i); renderKendala(); upd(); return; }
    const st = e.target.closest('[data-st]');
    if (st) { const i = +st.closest('[data-i]').dataset.i; KL()[i].status = st.dataset.st; KL()[i].ubah = true; clearErr('kendala.' + i); renderKendala(); upd(); return; }
    const d = e.target.closest('[data-del]'); if (!d) return; const kd = KL()[+d.dataset.del]; if (kd && kd.auto) (F.bdSkip = F.bdSkip || []).push(kd.no); KL().splice(+d.dataset.del, 1); renderKendala(); upd();
  });
  $('#addKend').onclick = () => { KL().push(F.jenis === 'BD' ? blankBd() : { jenis: '', mulai: '', selesai: '', no: '', komponen: '', ket: '', tindakan: '', status: '' }); renderKendala(); upd(); };

  // foto
  function renderFoto() {
    const max = setNum('MAKS_FOTO', 3), used = F.photos.length + F.fotoLama.length;
    $('#fotoLbl').textContent = used >= max ? 'Batas ' + max + ' foto tercapai' : used + ' dari ' + max + ' foto'; fotoSisa($('#secFoto'), max - used);
    $('#thumbs').innerHTML = F.fotoLama.map((p, i) => '<div class="thumb" data-lama="' + i + '"><img alt="Foto tersimpan ' + (i + 1) + '" data-fid="' + esc(p.id) + '"><button type="button" class="x" aria-label="Hapus foto tersimpan ' + (i + 1) + '">' + ic('x', 's16') + '</button></div>').join('') +
      F.photos.map((p, i) => '<div class="thumb' + (p.lama ? ' lama' : '') + '" data-baru="' + i + '"' + (p.src ? ' title="' + esc(fotoAsal(p.src)) + '"' : '') + '><img src="' + p.data + '" alt="Foto baru ' + (i + 1) + '"><button type="button" class="x" aria-label="Hapus foto baru ' + (i + 1) + '">' + ic('x', 's16') + '</button></div>').join('');
    $$('#thumbs img[data-fid]').forEach(im => fotoCached(im.dataset.fid).then(u => { im.src = u; }).catch(() => { }));
  }
  pasangFoto($('#secFoto'), { sisa: () => setNum('MAKS_FOTO', 3) - F.photos.length - F.fotoLama.length, tgl: () => F.tanggal, tambah: p => { F.photos.push(p); renderFoto(); upd(); } }); // V1.6: kamera & galeri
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
  function clearErr(k) { delete Form.errs[k]; const el = f.querySelector('[data-err="' + k + '"]'); if (el) el.innerHTML = ''; const inp = f.querySelector('[name="' + k + '"]'); if (inp) { inp.classList.remove('err'); const b = inp.closest('.sta-in'); if (b) b.classList.remove('err'); } }
  function showErrs() {
    $$('[data-err]', f).forEach(el => { const m = Form.errs[el.dataset.err]; el.innerHTML = m ? '<div class="ferr">' + esc(m) + '</div>' : ''; });
    Object.keys(Form.errs).forEach(k => { const inp = f.querySelector('[name="' + k + '"]'); if (inp) { inp.classList.add('err'); const b = inp.closest('.sta-in'); if (b) b.classList.add('err'); } });
    if (Form.errs.kategori && $('#kat')) $$('#kat .chip').forEach(c => c.classList.add('err'));
  }
  function validate() {
    const e = {}, t = todayWIB();
    if (!F.tanggal) e.tanggal = 'Tanggal wajib diisi.';
    else if (F.tanggal > t) e.tanggal = 'Tanggal tidak boleh di masa depan.';
    else if (!F.editId && F.tanggal < todayWIB(-setNum('MUNDUR_HARI', 2))) e.tanggal = 'Tanggal maksimal ' + setNum('MUNDUR_HARI', 2) + ' hari ke belakang.';
    if (!F.shift) e.shift = 'Pilih shift.';
    if (!isBd && !F.kategori) e.kategori = 'Pilih kategori aktivitas.';
    if (F.lokMode === 'LAIN' && String(F.lokasiLain).trim().length < 3) e.lokasiLain = F.lokasiLain.trim() ? 'Nama area minimal 3 huruf.' : (isBd ? 'Pilih atau ketik lokasi unit.' : 'Pilih atau ketik area pekerjaan.');
    [['kmAwal', 78, 'Km 0–78.'], ['kmAkhir', 78, 'Km 0–78.'], ['mAwal', 999, 'Meter 0–999.'], ['mAkhir', 999, 'Meter 0–999.']].filter(x => F.lokMode !== 'LAIN' && (!isBd || x[0].indexOf('Akhir') < 0)).forEach(x => {
      const v = F[x[0]]; if (v === '' || v == null || isNaN(+v) || +v < 0 || +v > x[1]) e[x[0]] = x[2];
    });
    if (F.lokMode !== 'LAIN' && !e.kmAwal && !e.kmAkhir && !e.mAwal && !e.mAkhir && Math.max(+F.kmAwal * 1000 + +F.mAwal, isBd ? 0 : +F.kmAkhir * 1000 + +F.mAkhir) > 78000) e[isBd ? 'mAwal' : 'mAkhir'] = 'STA tertinggi 78+000.';
    // V1.4.1: sejak bypass Km 27–32 dipakai, STA 32+000 langsung 36+000 (sama dengan validasi server)
    if (F.lokMode !== 'LAIN' && !e.tanggal && !e.kmAwal && !e.mAwal && F.tanggal && bypassAt(F.tanggal)) {
      if (staLewat(+F.kmAwal * 1000 + +F.mAwal)) e.mAwal = STA_BYPASS_PESAN;
      if (!isBd && !e.kmAkhir && !e.mAkhir && staLewat(+F.kmAkhir * 1000 + +F.mAkhir)) e.mAkhir = STA_BYPASS_PESAN;
    }
    if (isBd && !F.bd.length) e.kendala = 'Tambahkan minimal satu unit.';
    if (!isBd && !F.units.length) e.units = 'Tambahkan minimal satu unit.';
    if (!isBd) F.units.forEach((u, i) => { if (!u.tipe) e['units.' + i] = 'Pilih tipe unit.'; else if (!u.no) e['units.' + i] = 'Pilih No. unit.'; });
    KL().forEach((k, i) => {
      if (isBd) { k.jenis = BD_JENIS; k.kondisi = k.kondisi || (k.selesai && k.status !== 'BD' ? 'READY' : 'BD'); k.status = k.kondisi === 'READY' ? 'RFU' : 'BD'; if (k.kondisi === 'BD') k.selesai = ''; }
      const d = durasi(k);
      const readyMs = isBd && k.kondisi === 'READY' && jamValid(k.selesai) ? (t => Date.UTC(+t.slice(0, 4), t.slice(5, 7) - 1, +t.slice(8, 10), +k.selesai.slice(0, 2), +k.selesai.slice(3)) - 7 * 3600e3)(tglSelesaiBd(k)) : 0;
      if (!k.jenis) e['kendala.' + i] = 'Pilih jenis kendala.';
      else if (isBd && !jamValid(k.mulai)) e['kendala.' + i] = 'Isi jam mulai ' + (srv(k) ? 'servis' : 'breakdown') + ' (format JJ:MM, mis. 07:30).';
      else if (isBd && k.kondisi === 'READY' && !jamValid(k.selesai)) e['kendala.' + i] = 'Isi jam unit ready (format JJ:MM, mis. 15:30).';
      else if (isBd && k.kondisi === 'READY' && !d) e['kendala.' + i] = 'Waktu ready harus sesudah mulai ' + (srv(k) ? 'servis' : 'BD') + '.';
      else if (isBd && readyMs > Date.now() + (window.CLOCK_OFF || 0) + 10 * 60e3) e['kendala.' + i] = 'Waktu ready tidak boleh di masa depan.';
      else if (isBd && d > 366 * 1440) e['kendala.' + i] = 'Durasi BD lebih dari 1 tahun. Periksa tanggal mulai dan ready.';
      else if (k.selesai && !jamValid(k.selesai)) e['kendala.' + i] = 'Jam selesai tidak valid (format JJ:MM).';
      else if (!isBd && (!jamValid(k.mulai) || !jamValid(k.selesai))) e['kendala.' + i] = 'Jam mulai dan jam selesai wajib diisi berpasangan (format JJ:MM).';
      else if (k.selesai && !d) e['kendala.' + i] = 'Durasi kendala harus lebih dari 0 menit.';
      else if (k.jenis === BD_JENIS) {
        if (!k.no) e['kendala.' + i] = srv(k) ? 'Servis: pilih No. unit.' : 'Breakdown: pilih No. unit yang rusak.';
        else if (!k.komponen) e['kendala.' + i] = 'Breakdown: pilih komponen yang rusak.';
        else if (!srv(k) && !String(k.ket || '').trim()) e['kendala.' + i] = 'Breakdown: tuliskan uraian kerusakan.';
        else if (isBd && k.tglMulai && k.tglMulai > F.tanggal) e['kendala.' + i] = 'Tanggal mulai BD tidak boleh sesudah tanggal laporan.';
        else if (!k.status && !(isBd && !k.selesai)) e['kendala.' + i] = 'Breakdown: pilih status unit di akhir shift.';
        else if (isBd && !k.selesai && k.status === 'RFU') e['kendala.' + i] = 'Unit sudah normal: isi jam selesai.';
        else if (isBd && F.bd.findIndex(x => x.no === k.no) !== i) e['kendala.' + i] = 'Unit ' + k.no + ' sudah dicatat di atas.';
      }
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
    const payload = { idKlien: F.idKlien, tanggal: F.tanggal, shift: F.shift, kategori: isBd ? LAP_BD : F.kategori, kmAwal: +F.kmAwal, mAwal: +F.mAwal, kmAkhir: isBd ? +F.kmAwal : +F.kmAkhir, mAkhir: isBd ? +F.mAwal : +F.mAkhir,
      units: isBd ? [] : F.units.map(u => ({ tipe: u.tipe, no: u.no })), kendala: KL().map(k => ({ jenis: k.jenis, mulai: k.mulai, selesai: k.selesai, no: k.no, ket: String(k.ket || '').trim(), komponen: k.komponen || '', tindakan: String(k.tindakan || '').trim(), status: isBd && !k.selesai ? 'BD' : (k.status || ''), tglMulai: isBd ? tglMulaiBd(k) : '', tglSelesai: isBd && k.selesai ? tglSelesaiBd(k) : '', refBd: !isBd && k.refBd ? k.refBd : '' })), keterangan: F.keterangan.trim() };
    if (isBd) payload.jenisLap = 'BD'; else { payload.refDop = F.refDop || ''; if (!(F.editId && F.bdCek)) payload.bdSkip = (F.bdSkip || []).filter(u => payload.units.some(x => x.no === u)); } // V1.5.4: unit yang kendala BD otomatisnya sengaja dihapus
    if (F.lokMode === 'LAIN') { payload.lokasiLain = String(F.lokasiLain).trim().replace(/\s+/g, ' '); payload.kmAwal = payload.mAwal = payload.kmAkhir = payload.mAkhir = ''; } // V1.3: juga laporan harian
    if (F.editId) payload.id = F.editId;
    const item = { k: F.idKlien, type: F.editId ? 'update' : 'save', payload, photos: F.photos.map(p => ({ k: p.k, data: p.data, src: p.src || '' })), status: 'pending', created: Date.now(), id: null };
    if (F.editId) item.editOf = F.editId;
    const wasEdit = !!F.editId;
    await Outbox.add(item);
    await Form.clear();
    toast(navigator.onLine ? (wasEdit ? 'Perubahan dikirim...' : isBd ? 'Laporan BD / servis dikirim...' : 'Laporan dikirim...') : 'Tidak ada sinyal. Laporan disimpan di perangkat dan dikirim otomatis.', navigator.onLine ? 'info' : 'warn', 2500);
    if (wasEdit) go(App.rc === 'ADM' ? 'rekap' : 'mine'); else if (App.route === 'input') { viewInput({}); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  };
  $('#fReset').onclick = async () => {
    if (F.editId) { await Form.clear(); go(App.rc === 'ADM' ? 'rekap' : 'mine'); return; }
    if (!(await confirmSheet('Kosongkan form?', 'Semua isian draf akan dihapus.', 'Kosongkan', true))) return;
    await Form.clear(); viewInput({});
  };
  const be = $('#fBatalEdit'); if (be) be.onclick = () => $('#fReset').click();

  $('#ketCount').textContent = F.keterangan.length + ' / 500';
  if (syncBdOtomatis()) Form.persist(); // V1.5.4: unit sudah terisi dari rencana / draf
  staPrev(); renderUnits(); renderKendala(); renderFoto(); showErrs(); renderSum(); segarBd();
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
  const bd = isLapBd(r);
  return '<p class="meta"><b style="color:' + (bd ? 'var(--on-error-c)' : 'var(--text)') + '">' + esc(bd ? 'Laporan BD / Servis' : mLabel('KATEGORI', r[DS.kat])) + '</b> · <span class="sta">' + esc(lokasiLap(r)) + '</span> ' + (r[DS.lok] ? '' : zonePill(r[DS.min], r[DS.max], r[DS.tgl])) + '</p>' +
    (opt.gl ? '<p class="meta">Pelapor: ' + esc(nameOf(r[DS.gl])) + '</p>' : '') +
    '<p class="meta">' + 'Unit: ' + esc(r[DS.unit] || '-') + '</p>' +
    '<div class="tags">' + (bd ? '<span class="pill p-err">' + ic('wrench', 's16') + ' BD: ' + fMenit(r[DS.menit]) + '</span>' : r[DS.menit] ? '<span class="pill p-warn">' + ic('clock', 's16') + ' Kendala: ' + fMenit(r[DS.menit]) + '</span>' : '<span class="pill p-lock">Kendala: tidak ada</span>') +
    '<span class="pill p-info">' + ic('image', 's16') + ' ' + r[DS.foto] + ' Foto</span></div>';
}

async function viewMine() {
  if (SubUI.kini('mine') !== 'RM') return SubUI.mine(); // V1.6
  const s = Session.get();
  const m = mineGet();
  const box = (await Outbox.list()).filter(x => !/^sub/.test(x.type)); // laporan RTP/Port tampil di sub section-nya
  if (App.route !== 'mine') return; // V1.3: pengguna sudah pindah menu selama antrean dibaca — jangan menimpa halaman baru
  const editJam = m.editJam || setNum('EDIT_JAM', 24);
  const pend = box.map(it => {
    const p = it.payload, a = p.kmAwal * 1000 + p.mAwal, b = p.kmAkhir * 1000 + p.mAkhir;
    return '<article class="card lcard" style="border-left:4px solid var(--accent)"><div class="row between"><h3>' + fTgl(p.tanggal) + ' · ' + esc(p.shift) + '</h3>' +
      (it.status === 'error' ? '<span class="pill p-err">Gagal kirim</span>' : '<span class="pill p-warn">' + ic('upload', 's16') + ' Menunggu kirim</span>') + '</div>' +
      '<p class="meta"><b style="color:var(--text)">' + esc(p.kategori) + '</b> · <span class="sta">' + (p.lokasiLain ? esc(p.lokasiLain) : 'STA ' + staR(Math.min(a, b), Math.max(a, b))) + '</span>' + (it.type === 'update' ? ' · perubahan ' + esc(p.id) : '') + '</p>' +
      (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') + '<div class="acts"><button class="btn btn-sm btn-sec" data-act="sync">Lihat antrean</button></div></article>';
  }).join('');
  const rows = m.rows;
  const page = shell('mine',
    '<div class="row between"><span class="cap">' + (rows.length ? rows.length + ' laporan · terbaru di atas' : '') + '</span><button class="btn btn-sm btn-ghost" id="mRef">' + ic('refresh', 's16') + ' Perbarui</button></div>' +
    '<div class="cards">' + pend + (rows.length ? rows.map(r => {
      const ei = editInfo(r, editJam);
      return '<article class="card lcard" data-id="' + esc(r[DS.id]) + '"><div class="lc-head">' + catTile(r[DS.kat], 'soft', 'lg') + '<div><div class="row between wrap" style="align-items:flex-start"><h3>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.shift]) + '</h3><span class="pill ' + ei.cls + '">' + (ei.icon ? ic(ei.icon, 's16') : '') + esc(ei.txt) + '</span></div>' +
        lapCardBody(r) + '</div></div>' +
        '<div class="acts"><button class="btn btn-sm btn-sec" data-m="detail">Detail</button>' +
        (ei.can ? '<button class="btn btn-sm btn-sec" data-m="edit">' + ic('pencil', 's16') + ' Edit</button>' + (r[DS.foto] < setNum('MAKS_FOTO', 3) ? '<button class="btn btn-sm btn-sec" data-m="foto">' + ic('camera', 's16') + ' Tambah foto</button>' : '') + '<button class="btn btn-sm btn-danger" data-m="cancel">Batalkan</button>' : '') + '</div></article>';
    }).join('') : (pend ? '' : '<div class="card"><div class="empty">' + ic('clipboard') + '<h3>Belum ada laporan</h3><p class="b-md">Laporan harian yang Anda kirim akan muncul di sini.</p><a class="btn btn-primary" href="#/input">Buat laporan pertama</a></div></div>')) + '</div>');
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
    '<h2 class="h-sm" style="margin:4px 0 12px">' + esc(isLapBd(r) ? 'Laporan BD / Servis (tanpa aktivitas maintenance)' : mLabel('KATEGORI', r[DS.kat])) + '</h2>' +
    (r[DS.st] !== 'Aktif' ? '<div class="banner err" style="margin-bottom:12px">' + ic('alert') + '<span>Laporan dibatalkan</span></div>' : '') +
    '<div class="kv"><div><span>Tanggal</span><strong>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.shift]) + '</strong></div><div><span>' + (isLapBd(r) ? 'Lokasi unit' : 'STA') + '</span><strong>' + (r[DS.lok] ? esc(r[DS.lok]) : staR(r[DS.min], r[DS.max]) + ' ' + zonePill(r[DS.min], r[DS.max], r[DS.tgl])) + '</strong></div>' +
    '<div><span>Pelapor</span><strong>' + esc(nameOf(r[DS.gl])) + '</strong></div><div><span>Unit</span><strong>' + esc(r[DS.unit] || '-') + '</strong></div>' +
    (r[DS.lok] ? '' : '<div><span>Segmen Km</span><strong>' + kmList(r[DS.min], r[DS.max], r[DS.tgl]).join(', ') + '</strong></div>') + '<div><span>Diinput</span><strong>' + fWaktu(r[DS.ts]) + '</strong></div></div>';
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
      '<div class="stack sm"><h3 class="l-md c-primary" style="margin:0">Kendala</h3>' + (d.kendala.length ? d.kendala.map(k => k.jenis === BD_JENIS
        ? '<div class="bd-box"><p class="b-md" style="margin:0"><b>' + ic('truck', 's16') + (k.komponen === BD_SERVIS ? ' Servis berkala ' : ' Breakdown ') + esc(k.no || '-') + '</b> · <span class="num">' + esc(k.mulai) + ' – ' + (k.selesai ? esc(k.selesai) + (k.tglSelesai ? ' (' + fTgl(k.tglSelesai) + ')' : '') + '</span> (' + fMenit(k.durasi) + ')' : 'sekarang</span> <b style="color:var(--on-error-c)">masih berjalan</b>') + (k.status ? ' <span class="pill ' + (k.status === 'BD' ? 'p-err' : 'p-ok') + '">' + esc(BD_STATUS[k.status] || k.status) + '</span>' : '') + '</p>' +
          (k.komponen && k.komponen !== BD_SERVIS ? '<p class="b-md" style="margin:0"><b>Komponen:</b> ' + esc(k.komponen) + '</p>' : '') + (k.ket && k.ket !== BD_SERVIS ? '<p class="b-md" style="margin:0"><b>' + (k.komponen === BD_SERVIS ? 'Servis' : 'Kerusakan') + ':</b> ' + esc(k.ket) + '</p>' : '') + (k.tindakan ? '<p class="b-md" style="margin:0"><b>Tindakan:</b> ' + esc(k.tindakan) + '</p>' : '') + '</div>'
        : '<p class="b-md" style="margin:0">' + esc(mLabel('KENDALA', k.jenis)) + (k.no ? ' (' + esc(k.no) + ')' : '') + ' · <span class="num">' + esc(k.mulai) + ' – ' + esc(k.selesai) + '</span> (' + fMenit(k.durasi) + ')' + (k.ket ? ' — ' + esc(k.ket) : '') + '</p>').join('') : '<p class="b-md muted" style="margin:0">Tidak ada kendala</p>') +
      '<h3 class="l-md c-primary" style="margin:8px 0 0">Keterangan</h3><p class="b-md" style="margin:0;white-space:pre-line">' + (d.row[DS.ket] ? esc(d.row[DS.ket]) : '<span class="muted">—</span>') + '</p>' +
      (d.alasanBatal ? '<p class="b-md" style="margin:0"><b>Alasan batal:</b> ' + esc(d.alasanBatal) + '</p>' : '') +
      (d.diubahOleh ? '<p class="cap" style="margin:0">Terakhir diubah ' + fWaktu(d.diubahPada) + ' oleh ' + esc(nameOf(d.diubahOleh)) + '</p>' : '') +
      (d.foto.length ? '<h3 class="l-md c-primary" style="margin:8px 0 0">Foto (' + d.foto.length + ')</h3>' + d.foto.map((f, i) => '<button class="btn btn-sec btn-block" data-d="foto" data-id="' + esc(f.id) + '">' + ic('image') + ' Lihat foto ' + (i + 1) + (f.src ? ' <small class="cap">' + esc(fotoAsal(f.src)) + '</small>' : '') + '</button><div class="hidden"></div>').join('') : '') +
      (opt.actions || '') +
      '<button class="btn btn-primary btn-block" data-d="close" style="margin-top:8px">Tutup</button></div>';
  } catch (e) { if ($('#dBody')) $('#dBody').innerHTML = '<div class="ferr">' + esc(e.message) + '</div>'; }
}

// ================================================================ RIWAYAT PER KM
const _kmCache = {};
function _kmCacheClear() { Object.keys(_kmCache).forEach(k => delete _kmCache[k]); }
const KmView = { dari: '', sampai: '', mode: '', area: null, unit: null }; // V1.2 b2: periode (kosong = terbaru); V1.3: mode km | area; V1.4: unit
function viewKm(params) {
  const last = params.km != null ? +params.km : LS.get('lastKm', 0);
  // V1.3: mode "Area di luar jalan" untuk laporan harian tanpa STA (Workshop, CSA, Waterfill, Parking Bay, dst.)
  if (params.unit) { KmView.mode = 'unit'; KmView.unit = params.unit; } else if (params.area) { KmView.mode = 'area'; KmView.area = params.area; } else if (params.km != null) KmView.mode = 'km';
  if (!KmView.mode) KmView.mode = LS.get('kmMode', 'km');
  if (KmView.area == null) KmView.area = LS.get('lastArea', '');
  if (KmView.unit == null) KmView.unit = LS.get('lastUnit', '');
  // V1.4: pilihan unit = Master UNIT (aktif & nonaktif, agar riwayat unit lama tetap bisa dibuka) + unit yang pernah muncul di laporan
  const units = Array.from(new Set(M('UNIT', true).map(m => unitKey(m.k)).concat(window.Review && Review.hasDs() ? Review.unitList() : []).concat(KmView.unit ? [unitKey(KmView.unit)] : []))).filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  const areas = Array.from(new Set(M('GRAVEL_TITIK', true).map(m => m.k).concat(window.Review && Review.hasDs() ? Review.areaList() : []).concat(KmView.area ? [KmView.area] : []))).sort((a, b) => a.localeCompare(b, 'id'));
  const sv = segAt(), zr = zoneRanges();
  const page = shell('km',
    '<section class="card"><div class="card-h"><h2 class="t-md">' + ic('map', 's16') + ' Denah rute Tuhup – CHPP</h2><span class="cap" id="kZone"></span></div>' +
    '<div class="pt pt-km" id="kMap"></div>' +
    '<div class="rm-legend">' + ['UHR', 'SHR', 'LNR', 'BYPASS'].filter(z => zr[z]).map(z => '<span><i style="background:' + ZONE_STYLE[z].bg + '"></i>' + z + ' · ' + zr[z] + '</span>').join('') +
    (isBypassSeg(sv.seg) ? '<span><i class="lg-lama"></i>Jalur lama Km 27–36 tidak dipakai · 32+000 langsung 36+000</span>' : '') +
    '<span>' + (sv.mulai > '2000-01-01' ? 'Segmen berlaku sejak ' + fTgl(sv.mulai) + ' · ' : '') + 'Geser untuk memindah, cubit atau tombol + dan − untuk memperbesar, ketuk jalan untuk memilih Km · ' + (window.RUTE ? 'rute aktual dari peta DXF (utara ke kanan)' : 'posisi jembatan & junction perkiraan dari peta') + '</span></div></section>' +
    '<div class="km-layout"><aside class="km-side"><section class="card"><div class="seg km-mode" role="group" aria-label="Jenis lokasi" style="width:100%;margin-bottom:12px">' +
    [['km', 'Km jalan'], ['area', 'Area luar jalan'], ['unit', 'Per unit']].map(x => '<button type="button" data-kmode="' + x[0] + '" aria-pressed="' + (KmView.mode === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
    '<div id="kModeKm"' + (KmView.mode === 'km' ? '' : ' hidden') + '><span class="l-md">Pilih Segmen Km (0 – 78)</span><div class="stepper" style="margin-top:8px">' +
    '<button class="btn btn-sec" id="kMin" aria-label="Kurangi Km">' + ic('minus', 's24') + '</button>' +
    '<input class="in num" id="kIn" type="number" inputmode="numeric" pattern="[0-9]*" min="0" max="78" value="' + last + '" aria-label="Nomor Km">' +
    '<button class="btn btn-sec" id="kPlus" aria-label="Tambah Km">' + ic('plus', 's24') + '</button></div></div>' +
    '<div id="kModeArea"' + (KmView.mode === 'area' ? '' : ' hidden') + '><label class="field"><span>Area di luar jalan</span><select class="in" id="kArea" data-combo data-combo-free data-ph="Pilih atau ketik area" aria-label="Area di luar jalan">' +
    '<option value="">Pilih area…</option>' + areas.map(a => '<option value="' + esc(a) + '"' + (normArea(a) === normArea(KmView.area) ? ' selected' : '') + '>' + esc(a) + '</option>').join('') + '</select></label></div>' +
    '<div id="kModeUnit"' + (KmView.mode === 'unit' ? '' : ' hidden') + '><label class="field"><span>No. unit</span><select class="in" id="kUnit" data-combo data-ph="Pilih atau ketik No. unit" aria-label="No. unit">' +
    '<option value="">Pilih unit…</option>' + units.map(u => '<option value="' + esc(u) + '"' + (u === unitKey(KmView.unit) ? ' selected' : '') + '>' + esc(u) + (tipeUnit(u) ? ' · ' + esc(tipeUnit(u)) : '') + '</option>').join('') + '</select></label></div>' +
    '<button class="btn btn-primary btn-block" id="kGo" style="margin-top:12px">Tampilkan aktivitas</button></section>' +
    '<section class="card fbar" aria-label="Periode Historical Maintenance"><div class="filters km-period" id="kPer">' + periodField(KmView.dari, KmView.sampai, { terbaru: true }) + '</div></section>' +
    '<p class="cap" id="kCap" style="margin:12px 0 0" aria-live="polite"></p><p class="cap desk-only" style="margin:8px 0 0">Satu aktivitas tampil di setiap Km yang dilewati. Laporan di area luar jalan tidak punya Km — pilih <b>Area luar jalan</b>. <b>Per unit</b> menampilkan semua laporan harian yang memakai unit itu. Ketuk kartu untuk detail &amp; foto.</p></aside><div class="cards" id="kList"></div></div>');
  const inp = $('#kIn'), sel = $('#kArea'), selU = $('#kUnit');
  const clamp = v => Math.max(0, Math.min(78, Math.round(+v || 0)));
  const pilihKm = km => { inp.value = km; if (KmView.mode !== 'km') setMode('km'); else show(); };
  const peta = o => Peta.pasang($('#kMap'), 'km', Object.assign({ onKm: pilihKm }, o));
  const map = () => {
    if (KmView.mode === 'area') { peta({ area: KmView.area }); $('#kZone').innerHTML = ic('pin', 's16') + ' ' + esc(KmView.area || 'Pilih area'); return; }
    if (KmView.mode === 'unit') { const c = _kmCache[kmKey({ unit: KmView.unit })]; peta({ heat: c && c.ringkas ? c.ringkas.km : null }); $('#kZone').innerHTML = ic('truck', 's16') + ' ' + esc(unitKey(KmView.unit) || 'Pilih unit'); return; }
    const km = clamp(inp.value); peta({ mark: [km * 1000, km * 1000 + 999], markTeks: 'Km ' + km }); $('#kZone').innerHTML = 'Km ' + km + ' ' + zonePill(km * 1000 + 1);
  };
  const show = () => {
    if (KmView.mode === 'area') { KmView.area = sel.value; LS.set('lastArea', KmView.area); map(); loadKm({ area: KmView.area }); return; }
    if (KmView.mode === 'unit') { KmView.unit = unitKey(selU.value); LS.set('lastUnit', KmView.unit); map(); loadKm({ unit: KmView.unit }); return; }
    const km = clamp(inp.value); inp.value = km; LS.set('lastKm', km); map(); loadKm({ km });
  };
  const setMode = m => { KmView.mode = m; LS.set('kmMode', m); $$('[data-kmode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kmode === m)); $('#kModeKm').hidden = m !== 'km'; $('#kModeArea').hidden = m !== 'area'; $('#kModeUnit').hidden = m !== 'unit'; show(); };
  $$('[data-kmode]').forEach(b => b.onclick = () => { if (KmView.mode !== b.dataset.kmode) setMode(b.dataset.kmode); });
  const step = d => { inp.value = clamp(+inp.value + d); show(); };
  $('#kMin').onclick = () => step(-1); $('#kPlus').onclick = () => step(1);
  $('#kGo').onclick = show;
  sel.addEventListener('change', show); selU.addEventListener('change', show);
  $('#kPer').addEventListener('change', e => { if (!e.target.name) return; KmView[e.target.name] = e.target.value; clearTimeout(KmView.t); KmView.t = setTimeout(show, 0); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') show(); });
  $('#kList').onclick = e => { const g = e.target.closest('[data-go-bd]'); if (g) { BdView.unit = g.dataset.goBd; go('bd', { unit: g.dataset.goBd }); return; } const c = e.target.closest('[data-id]'); if (!c) return; const r = (_kmCache[c.dataset.ck] || { rows: [] }).rows.find(x => x[DS.id] === c.dataset.id); if (r) showDetail(r); };
  show();
  void page;
}
/** Kunci cache Historical Maintenance untuk mode km / area / unit + periode aktif. */
function kmKey(q) { return (q.unit != null ? 'U:' + unitKey(q.unit) : q.area != null ? 'A:' + normArea(q.area) : q.km) + '|' + KmView.dari + '|' + KmView.sampai; }
async function loadKm(q) {
  const area = q.area != null ? String(q.area).trim() : '', unit = q.unit != null ? unitKey(q.unit) : '', km = q.km;
  const list = $('#kList'), cap = $('#kCap'), per = !!(KmView.dari || KmView.sampai);
  const ck = kmKey(q);
  const tempat = unit ? 'dengan unit ' + unit : area ? 'di area ' + area : 'yang melewati Km ' + km;
  if (q.area != null && !area) { cap.textContent = ''; list.innerHTML = '<div class="card"><div class="empty">' + ic('pin') + '<h3>Pilih area</h3><p class="b-md">Pilih atau ketik nama area di luar jalan hauling, mis. Workshop Haju atau Waterfill 42.</p></div></div>'; return; }
  if (q.unit != null && !unit) { cap.textContent = ''; list.innerHTML = '<div class="card"><div class="empty">' + ic('truck') + '<h3>Pilih unit</h3><p class="b-md">Pilih atau ketik No. unit, mis. GD 35 atau CP 08, untuk melihat semua aktivitas maintenance unit itu.</p></div></div>'; return; }
  const current = () => { const ki = $('#kIn'); return App.route === 'km' && !!ki && ck === kmKey(KmView.mode === 'unit' ? { unit: KmView.unit } : KmView.mode === 'area' ? { area: KmView.area } : { km: Math.max(0, Math.min(78, +ki.value || 0)) }); };
  const render = d => {
    if (!list || !current()) return;
    if (unit && d.ringkas) { const m = $('#kMap'); if (m) Peta.pasang(m, 'km', { heat: d.ringkas.km }); }
    cap.textContent = d.rows.length ? d.rows.length + (per ? ' aktivitas ' + fTgl(KmView.dari) + ' – ' + fTgl(KmView.sampai) : ' aktivitas terbaru') + ' ' + tempat + (d.total > d.rows.length ? ' (dari ' + d.total + ')' : '') : '';
    list.innerHTML = d.rows.length ? d.rows.map(r => '<article class="card lcard click" tabindex="0" role="button" data-id="' + esc(r[DS.id]) + '" data-ck="' + esc(ck) + '"><div class="lc-head">' + catTile(r[DS.kat], 'soft', 'lg') + '<div><div class="row between wrap" style="align-items:flex-start"><h3>' + fTgl(r[DS.tgl]) + ' · ' + esc(r[DS.shift]) + '</h3><span class="pill p-info">' + esc(mLabel('KATEGORI', r[DS.kat])) + '</span></div>' + lapCardBody(r, { gl: true }).replace(/<p class="meta"><b[^<]*<\/b> · /, '<p class="meta">') + '</div></div></article>').join('')
      : '<div class="card"><div class="empty">' + ic('pin') + '<h3>Belum ada aktivitas</h3><p class="b-md">Tidak ada aktivitas aktif ' + esc(tempat) + (per ? ' pada periode ini' : '') + '.</p></div></div>';
    if (unit) list.insertAdjacentHTML('afterbegin', unitSummary(unit, d));
  };
  // Unit Head/Section Head/Admin (dan akun berizin Dashboard): dihitung lokal dari dataset (tanpa server)
  if (CAN.ds(App.rc) && window.Review && Review.hasDs()) { const d = Review.kmHistory(km, setNum('RIWAYAT_N', 15), KmView.dari, KmView.sampai, area, unit); _kmCache[ck] = d; render(d); return; }
  const c = _kmCache[ck];
  if (c) render(c); else list.innerHTML = [1, 2, 3].map(() => '<div class="card"><div class="sk" style="height:20px;width:55%"></div><div class="sk" style="height:14px;width:85%;margin-top:12px"></div><div class="sk" style="height:14px;width:60%;margin-top:8px"></div></div>').join('');
  if (c && Date.now() - c.t < 60000) return;
  try { const d = await api('km.history', unit ? { unit, dari: KmView.dari, sampai: KmView.sampai } : area ? { area, dari: KmView.dari, sampai: KmView.sampai } : { km, dari: KmView.dari, sampai: KmView.sampai }); d.t = Date.now(); _kmCache[ck] = d; render(d); }
  catch (e) { if (!c && current()) list.innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(e.message) + '</span></div>'; }
}

/** V1.4: kartu ringkasan jejak satu unit (atas semua laporan yang cocok dengan periode, bukan hanya kartu yang tampil). */
function unitSummary(unit, d) {
  const r = d.ringkas; if (!r || !d.total) return '';
  const kat = Object.keys(r.kat).sort((a, b) => r.kat[b] - r.kat[a]), area = Object.keys(r.area).sort((a, b) => r.area[b] - r.area[a]);
  // rentang Km yang dikerjakan, digabung bila bersebelahan: "Km 27–31 (9×), Km 40 (2×)"
  // hanya Km dengan aktivitas ≥ separuh Km tersibuk, supaya unit yang bekerja di mana-mana tidak tampil "Km 0–77"
  const mx = Math.max.apply(null, r.km.concat([0])), ambang = Math.max(1, mx / 2), rg = [];
  r.km.forEach((n, k) => { if (n < ambang) return; const l = rg[rg.length - 1]; if (l && l.b === k - 1) { l.b = k; l.n += n; } else rg.push({ a: k, b: k, n }); });
  const rgTx = rg.sort((x, y) => y.n - x.n).slice(0, 4).map(x => 'Km ' + x.a + (x.b > x.a ? '–' + x.b : '')).join(', ');
  const tipe = tipeUnit(unit);
  return '<section class="card unit-sum"><div class="us-h">' + tile('truck', 'orange', 'soft', 'lg') + '<div><h3>' + esc(unit) + (tipe ? ' <span class="cap">· ' + esc(tipe) + '</span>' : '') + '</h3>' +
    '<p class="cap">' + (r.awal ? fTgl(r.awal) + (r.akhir !== r.awal ? ' – ' + fTgl(r.akhir) : '') : '') + '</p></div>' +
    '<button type="button" class="btn btn-sm btn-sec" data-go-bd="' + esc(unit) + '">' + ic('wrench', 's16') + ' Riwayat BD unit</button></div>' +
    '<dl class="us-kv"><div><dt>Aktivitas</dt><dd class="num">' + fNum(d.total) + '</dd></div><div><dt>Hari kerja</dt><dd class="num">' + fNum(r.hari) + '</dd></div>' +
    '<div><dt>Kegiatan utama</dt><dd>' + (kat.slice(0, 2).map(k => esc(mLabel('KATEGORI', k)) + ' <span class="cap">' + r.kat[k] + '×</span>').join(', ') || '—') + '</dd></div>' +
    '<div><dt>Lokasi tersering</dt><dd>' + (rgTx || area.slice(0, 2).map(esc).join(', ') || '—') + (rgTx && area.length ? '<span class="cap"> · ' + esc(area[0]) + '</span>' : '') + '</dd></div></dl></section>';
}

// ================================================================ HISTORICAL BD
// Riwayat breakdown unit dari laporan Group Leader (kendala berjenis Unit Breakdown).
const BdView = { dari: '', sampai: '', unit: '', tipe: '', komp: '', st: '', q: '', cache: {} };
function tipeUnit(no) { const m = ((App.boot && App.boot.master) || []).find(x => x.j === 'UNIT' && x.k === no); return m ? m.g : ''; }
async function viewBd(params) {
  const V = BdView;
  if (!V.dari) [V.dari, V.sampai] = periodeAwal('bulan');
  if (!V.pa) V.pa = LS.get('bdPa') === 'S1' ? 'S1' : '24'; // V1.5.3: jam operasi untuk PA, diingat per perangkat
  if (params && params.unit) V.unit = params.unit;
  V.lim = 30; V.ulim = 6;
  const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
  shell('bd',
    '<div class="bd-top"><div class="qchips" role="group" aria-label="Status unit">' + [['', 'Semua'], ['BD', 'Masih BD'], ['RFU', 'Normal']].map(x => '<button type="button" data-qst="' + x[0] + '" aria-pressed="' + (V.st === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<section class="card fbar" id="bdFC" aria-label="Filter Historical BD"><div class="filters" id="bdF">' +
    periodField(V.dari, V.sampai) +
    '<label class="field"><span>Tipe unit</span><select class="in" name="tipe">' + opt('', 'Semua tipe', !V.tipe) + M('TIPE_UNIT', true).map(t => opt(t.k, t.l, V.tipe === t.k)).join('') + '</select></label>' +
    '<label class="field"><span>No. unit</span><select class="in" name="unit">' + opt('', 'Semua unit', !V.unit) + M('UNIT', true).filter(u => !V.tipe || u.g === V.tipe).map(u => opt(u.k, u.l, V.unit === u.k)).join('') + '</select></label>' +
    '<label class="field"><span>Komponen</span><select class="in" name="komp">' + opt('', 'Semua komponen', !V.komp) + kompBd(true).map(c => opt(c.k, c.l, V.komp === c.k)).join('') + '</select></label>' +
    '<label class="field"><span>Status</span><select class="in" name="st">' + opt('', 'Semua status', !V.st) + Object.keys(BD_STATUS).map(k => opt(k, BD_STATUS[k], V.st === k)).join('') + '</select></label>' +
    '<label class="field"><span>Cari uraian</span><input class="in" type="search" name="q" value="' + esc(V.q) + '" placeholder="mis. hidrolik, ban, selang"></label>' +
    '</div></section><div id="bdBody" class="stack"><div class="card"><div class="sk" style="height:160px"></div></div></div>');
  const f = $('#bdF');
  f.addEventListener('change', e => {
    const n = e.target.name; if (!n) return;
    V[n] = e.target.value; V.lim = 30;
    if (n === 'tipe') { V.unit = ''; viewBd({}); return; }
    if (n === 'dari' || n === 'sampai') loadBd(); else drawBd();
  });
  f.querySelector('[name=q]').addEventListener('input', debounce(e => { V.q = e.target.value; V.lim = 30; drawBd(); }, 200));
  $('.qchips').onclick = e => { const b = e.target.closest('[data-qst]'); if (!b) return; V.st = b.dataset.qst; V.lim = 30; f.querySelector('[name=st]').value = V.st; drawBd(); };
  loadBd();
}
async function loadBd(force) {
  const V = BdView, k = V.dari + '|' + V.sampai, c = V.cache[k];
  if (c && !force) drawBd(c);
  if (c && !force && Date.now() - c.t < 60000) return;
  try { const r = await Promise.all([bdRange(V.dari, V.sampai, true), BdAktif.refresh(true)]); if (App.route === 'bd') drawBd(r[0]); }
  catch (e) { if (!c && $('#bdBody')) $('#bdBody').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(e.message) + '</span></div>'; }
}
function bdFiltered(rows) {
  const V = BdView, q = V.q.trim().toLowerCase();
  return rows.filter(r => (!V.unit || r[BD.unit] === V.unit) && (!V.tipe || tipeUnit(r[BD.unit]) === V.tipe) && (!V.komp || r[BD.komp] === V.komp) && (!V.st || r[BD.st] === V.st) &&
    (!q || (r[BD.uraian] + ' ' + r[BD.tindakan] + ' ' + r[BD.komp] + ' ' + r[BD.unit] + ' ' + (r[BD.lok] || '')).toLowerCase().indexOf(q) >= 0));
}
const bdCanReady = () => CAN.input(App.rc) || App.rc === 'ADM';
function fDur(m) { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), mm = m % 60; return h >= 24 ? Math.floor(h / 24) + ' hr ' + (h % 24) + ' j' : h ? h + ' j ' + String(mm).padStart(2, '0') + ' m' : mm + ' m'; }
function drawBd(d) {
  const V = BdView, body = $('#bdBody'); if (!body) return;
  d = d || V.cache[V.dari + '|' + V.sampai]; if (!d) return;
  const rows = bdFiltered(d.rows), lint = bdFiltered(d.lintas || []); // lint: mulai di luar periode, sebagian jamnya di dalam periode (V1.5.3)
  BdView.last = rows;
  setDeskSub('Breakdown, servis, dan PA unit · ' + fTgl(V.dari) + ' – ' + fTgl(V.sampai));
  $$('.qchips button').forEach(x => x.setAttribute('aria-pressed', x.dataset.qst === V.st));
  // Ringkasan per unit (baris urut terbaru → status terakhir = kemunculan pertama). V1.5.3: waktu BD = bagian yang jatuh di periode ini.
  const per = {}, wPa = { 24: PA.jendela(V.dari, V.sampai, '24'), S1: PA.jendela(V.dari, V.sampai, 'S1') }, win = wPa['24'];
  rows.concat(lint).forEach(r => {
    const u = r[BD.unit] || '(tanpa No.)', p = per[u] || (per[u] = { unit: u, n: 0, nS: 0, rows: [], komp: {}, last: null, lastS: null }), sv = isServis(r);
    p.rows.push(r); if (sv) { p.nS++; p.lastS = p.lastS || r; } else { p.n++; p.last = p.last || r; }
    p.komp[r[BD.komp] || '—'] = (p.komp[r[BD.komp] || '—'] || 0) + PA.menitBd([r], win);
  });
  // PA selalu dari SEMUA catatan BD unit itu, tidak ikut filter komponen / status / pencarian
  const semua = {}, saring = !!(V.komp || V.st || V.q.trim());
  // Sebelum laporan pertama di aplikasi, unit tanpa catatan BD tidak bisa dianggap 100% siap
  const pra = !d.awal || V.sampai < d.awal;
  d.rows.concat(d.lintas || []).forEach(r => (semua[r[BD.unit]] = semua[r[BD.unit]] || []).push(r));
  const units = Object.values(per);
  // menit = tidak siap (BD + servis, tumpang tindih dihitung sekali); mBd = breakdown saja (V1.5.3 b2)
  units.forEach(u => { u.menit = PA.menitBd(u.rows, win); u.mBd = PA.menitBd(u.rows.filter(r => !isServis(r)), win); u.mS = PA.menitBd(u.rows.filter(isServis), win); });
  const nol = saring || !d.lintas ? [] : M('UNIT').filter(u => !per[u.k] && (!V.tipe || u.g === V.tipe) && (!V.unit || u.k === V.unit)).map(u => u.k);
  if (V.unit && nol.length) units.push({ unit: V.unit, n: 0, nS: 0, rows: [], menit: 0, mBd: 0, mS: 0, komp: {}, last: null, lastS: null });
  units.forEach(u => { u.mode = PA.selalu24(u.unit) ? '24' : V.pa; u.h = PA.hitung(semua[u.unit] || [], wPa[u.mode]); u.hS = (semua[u.unit] || []).some(isServis); if (pra && !u.rows.length) u.h.pa = null; });
  units.sort((a, b) => b.menit - a.menit);
  // Kartu angka: breakdown saja, kecuali filter komponen dipilih Servis Berkala
  const fs = V.komp === BD_SERVIS, pilihan = r => isServis(r) === fs, stR = rows.filter(pilihan), stL = lint.filter(pilihan), totS = units.reduce((s, u) => s + u.mS, 0);
  const tot = units.reduce((s, u) => s + (fs ? u.mS : u.mBd), 0), kena = units.filter(u => u.rows.length).length, adaS = totS > 0;
  // V1.2: "Masih BD" & "Sedang breakdown" = kondisi aktual sekarang, tidak terikat periode filter
  const cocok = r => (!V.tipe || tipeUnit(r[BD.unit]) === V.tipe) && (!V.unit || r[BD.unit] === V.unit);
  const aktif = BdAktif.rows().filter(cocok);
  const masih = aktif.filter(r => !isServis(r)).map(r => ({ unit: r[BD.unit], last: r })), srvKini = aktif.filter(isServis);
  const note = d.from && V.dari < d.from ? '<div class="banner info">' + ic('clock') + '<span>Data BD tersedia mulai ' + fTgl(d.from) + '. Catatan lebih lama ada di spreadsheet (sheet Kendala).</span></div>' : '';
  if (!d.rows.length && !(d.lintas || []).length && !aktif.length) { body.innerHTML = note + '<div class="card"><div class="empty">' + ic('wrench') + '<h3>Tidak ada breakdown atau servis</h3><p class="b-md">Belum ada catatan pada ' + fTgl(V.dari) + ' – ' + fTgl(V.sampai) + '.</p></div></div>'; return; }
  const maxM = Math.max.apply(null, units.map(u => u.menit).concat([1]));
  const stat = (lab, val, sub, cls) => '<div class="bd-stat' + (cls ? ' ' + cls : '') + '"><span class="lab">' + lab + '</span><b class="num">' + val + '</b><span class="bd-sub">' + sub + '</span></div>';
  const stPill = r => isServis(r) ? (bdLive(r) ? '<span class="pill p-info">Servis berjalan</span>' : '<span class="pill ' + (r[BD.st] === 'BD' ? 'p-info' : 'p-ok') + '">' + (r[BD.st] === 'BD' ? 'Masih diservis' : 'Servis selesai') + '</span>') : bdLive(r) ? '<span class="pill p-err"><i class="live-dot"></i>Berjalan</span>' : '<span class="pill ' + (r[BD.st] === 'BD' ? 'p-err' : r[BD.st] ? 'p-ok' : 'p-lock') + '">' + esc(r[BD.st] === 'BD' ? 'Masih BD' : r[BD.st] === 'RFU' ? 'Normal' : '—') + '</span>';
  // V1.3: tampilkan tanggal mulai BD (dasar periode) dan tanggal ready bila berbeda hari
  const tPendek = t => fTgl(t).replace(' ' + todayWIB().slice(0, 4), '');
  const jamTxt = r => { const t0 = bdTglMulai(r), t1 = r[BD.b] ? new Date(r[BD.b] + 7 * 3600e3).toISOString().slice(0, 10) : '';
    return tPendek(t0) + ' ' + esc(r[BD.mulai]) + ' → ' + (bdLive(r) ? 'sekarang' : (t1 && t1 !== t0 ? tPendek(t1) + ' ' : '') + esc(r[BD.selesai])); };
  const live = aktif.slice().sort((a, b) => (a[BD.a] || 0) - (b[BD.a] || 0));
  const recs = rows.slice(0, V.lim);
  // V1.5.3: PA per unit
  const adaPa = !!d.lintas && units.some(u => u.unit !== '(tanpa No.)'), wtSaja = units.length > 0 && units.every(u => PA.selalu24(u.unit)), jam = m => { const h = Math.round(m / 6) / 10; return h >= 100 ? fNum(h) : fNum(h, h % 1 ? 1 : 0); };
  const paKol = u => !d.lintas || u.unit === '(tanpa No.)' ? '' : '<span class="bd-pa">PA' + (V.pa === 'S1' ? ' ' + (u.mode === 'S1' ? '06–18' : '24 jam') : '') + ' <b class="num">' + PA.teks(u.h.pa) + '</b></span>' +
    (u.h.pa == null ? '' : '<span class="m num">' + (u.hS ? 'Henti ' : 'BD ') + jam(u.h.bd) + ' dari ' + jam(u.h.total) + ' j</span>');
  const ujung = w => fJamTgl(w[0][0]) + ' – ' + (w[w.length - 1][1] >= Date.now() + (window.CLOCK_OFF || 0) - 6e4 ? 'sekarang' : fJamTgl(w[w.length - 1][1]));
  const paKet = !adaPa ? '' : '<div class="bd-ket"><p>' + (!win.length ? 'PA belum bisa dihitung: hari operasi baru mulai pukul 06:00.' : '<b>PA = (jam periode − jam BD − jam servis) ÷ jam periode.</b> Periode ' + ujung(win) + '.') + '</p>' +
    (d.awal && d.awal > V.dari ? '<p class="awas">Laporan pertama di aplikasi tanggal ' + fTgl(d.awal) + '. Sebelum itu hanya BD dan servis yang diinput susulan yang terhitung, jadi PA bisa terlalu tinggi.</p>' : '') +
    (V.pa === 'S1' && !wtSaja ? '<p>06–18 = hanya jam 06:00–18:00 tiap hari. Water Truck tetap 24 jam.</p>' : '') +
    (saring ? '<p>PA memakai semua catatan BD dan servis unit, tidak ikut filter komponen, status, dan pencarian.</p>' : '') +
    (Object.values(semua).some(l => l.some(r => r[BD.b] && r[BD.pa] > r[BD.b])) ? '<p>Jeda antara dua laporan shift yang mencatat unit masih BD (paling lama 24 jam) ikut dihitung sebagai BD.</p>' : '') +
    (d.rows.concat(d.lintas || []).some(isServis) ? '<p>Henti = BD + servis, jam yang bersamaan dihitung sekali. Servis mengurangi PA hanya bila dicatat lewat Input → Laporan BD / Servis.</p>'
      : '<p class="awas">Belum ada servis berkala yang tercatat di periode ini. Bila ada unit yang diservis, catat lewat Input → Laporan BD / Servis agar PA tidak terlalu tinggi.</p>') + '</div>';
  const rec = r => '<details class="bd-rec ' + (isServis(r) ? 'bd-sv' : r[BD.st] === 'BD' ? 'bad' : r[BD.st] ? 'good' : '') + '"><summary><span class="tx"><b>' + esc(r[BD.unit] || '—') + '</b> <span class="m">· ' + esc(r[BD.komp] || 'Komponen —') + '</span><br>' +
    '<span class="m num">' + jamTxt(r) + (bdTglMulai(r) < tglPlus(r[BD.tgl], -1) ? ' · dilaporkan ' + tPendek(r[BD.tgl]) : '') + '</span></span>' +
    '<span class="bd-r">' + stPill(r) + '<b class="num">' + fDur(bdMenit(r)) + '</b></span>' + ic('chevd', 'chev') + '</summary>' +
    '<div class="bd-more"><p><b>' + (isServis(r) ? 'Servis' : 'Kerusakan') + '</b>' + (uraianBd(r) ? esc(uraianBd(r)) : '<span class="muted">tidak diuraikan</span>') + '</p>' +
    (r[BD.tindakan] ? '<p><b>Tindakan</b>' + esc(r[BD.tindakan]) + '</p>' : '') +
    '<p><b>Lokasi</b>' + esc(lokasiBd(r)) + '</p><p><b>Pelapor</b>' + esc(nameOf(r[BD.gl])) + ' · <span class="idtag">' + esc(r[BD.lap]) + '</span></p>' +
    (r[BD.jamLap] && (bdLive(r) || r[BD.ready]) ? '<p><b>Laporan shift</b>' + esc(r[BD.mulai]) + '–' + esc(r[BD.jamLap]) + ' (jam kendala laporan) · unit masih ' + (isServis(r) ? 'diservis' : 'BD') + ' di akhir shift</p>' : '') +
    ((r[BD.ready] || (r[BD.tsel] && r[BD.st] === 'RFU')) && r[BD.b] ? '<p><b>Unit ready</b>' + fJamTgl(r[BD.b]) + ' · total ' + fDur(r[BD.menit]) + '</p>' : '') +
    (bdCanReady() ? '<div class="row" style="gap:8px;flex-wrap:wrap">' + (bdLive(r) ? '<button type="button" class="btn btn-primary" style="flex:1 1 160px" data-ready="' + esc(r[BD.idk]) + '">' + ic('check', 's16') + ' Tandai unit ready</button>' : '') +
      '<button type="button" class="btn btn-sec" style="flex:1 1 120px" data-revisi="' + esc(r[BD.idk]) + '">' + ic('pencil', 's16') + ' Revisi</button></div>' : '') + '</div></details>';
  body.innerHTML = note +
    '<section class="card bd-stats">' +
    stat('Total waktu ' + (fs ? 'servis' : 'BD'), fNum(tot / 60, 1) + ' j', fNum(stR.length) + ' catatan' + (stL.length ? ' + ' + fNum(stL.length) + ' lintas periode' : '') + (adaS && !fs ? ' · servis ' + fNum(totS / 60, 1) + ' j' : '')) +
    stat('Unit terdampak', fNum(kena), 'dari ' + M('UNIT', true).length + ' unit') +
    stat('Masih BD saat ini', fNum(masih.length), (masih.length ? esc(masih.slice(0, 3).map(u => u.unit).join(', ')) + (masih.length > 3 ? ', …' : '') : srvKini.length ? 'tidak ada BD' : 'semua normal') + (srvKini.length ? ' · ' + srvKini.length + ' diservis' : ''), masih.length ? 'bad' : 'good') +
    stat('Rata-rata', fDur(stR.reduce((s, r) => s + bdMenit(r), 0) / Math.max(1, stR.length)), 'per catatan ' + (fs ? 'servis' : 'BD')) + '</section>' +
    (live.length ? '<section class="card bd-live"><div class="card-h"><h2 class="t-md"><i class="live-dot"></i> Sedang breakdown' + (srvKini.length ? ' / servis' : '') + '</h2><span class="cap">Aktual saat ini · tidak terikat periode</span></div><div class="ilist">' +
      live.map(r => '<div class="it bd-lv' + (isServis(r) ? ' bd-sv' : '') + '">' + tile('wrench', isServis(r) ? 'blue' : 'red', 'soft', 'md') + '<span class="tx"><b>' + esc(r[BD.unit]) + '</b> <span class="m">' + esc(r[BD.komp]) + '</span><br><span class="m">' + esc(lokasiBd(r)) + ' · sejak ' + fJamTgl(r[BD.a]) + '</span></span>' +
        '<span class="bd-run">' + (bdLive(r) ? '<b class="num" data-live="' + r[BD.a] + '">' + fDur(bdMenit(r)) + '</b>' : '<span class="pill ' + (isServis(r) ? 'p-info">Masih diservis' : 'p-err">Masih BD') + '</span>') + (bdLive(r) && bdCanReady() ? '<button type="button" class="btn btn-sm btn-primary" data-ready="' + esc(r[BD.idk]) + '">' + ic('check', 's16') + ' Unit ready</button>' : '') + '</span></div>').join('') + '</div></section>' : '') +
    '<section class="bd-layout"><article class="card"><div class="card-h bd-uh"><h2 class="t-md">Per unit</h2>' +
    (adaPa && !wtSaja ? '<div class="seg sm" role="group" aria-label="Jam operasi untuk PA">' + [['24', '24 jam'], ['S1', '06:00–18:00']].map(x => '<button type="button" data-pa="' + x[0] + '" aria-pressed="' + (V.pa === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' : adaPa ? '<span class="pill p-info">PA 24 jam</span>' : '') +
    '</div><p class="cap bd-us">' + (adaS ? 'Urut waktu tidak siap di periode ini <span class="bd-lg"><i></i>BD <i class="s"></i>Servis</span>' : 'Urut total waktu BD di periode ini') + (d.lintas ? '' : ' · PA perlu backend V1.5.3') + '</p>' +
    '<div class="ilist bd-units">' + units.slice(0, V.ulim || 6).map(u => { const kd = Object.keys(u.komp).filter(k => k !== BD_SERVIS || !u.n).sort((a, b) => u.komp[b] - u.komp[a])[0];
      return '<button type="button" class="it" data-unit="' + esc(u.unit) + '"><span class="bd-dot ' + (u.last && u.last[BD.st] === 'BD' ? 'bad' : u.lastS && u.lastS[BD.st] === 'BD' ? 'bd-sv' : 'good') + '" aria-hidden="true"></span><span class="tx"><b>' + esc(u.unit) + '</b> <span class="m">' + esc(tipeUnit(u.unit) || '') + (u.n ? ' · ' + u.n + '×' : u.nS ? ' · ' + u.nS + '× servis' : '') + '</span><br>' +
        '<span class="bd-bar">' + (u.mBd ? '<i style="width:' + Math.max(3, u.mBd / maxM * 100) + '%"></i>' : '') + (u.menit - u.mBd >= 1 ? '<i class="s" style="width:' + Math.max(3, (u.menit - u.mBd) / maxM * 100) + '%"></i>' : '') + '</span><span class="m">' + esc(kd || 'Tanpa catatan BD/servis di periode ini') + (u.n && u.nS ? ' · <span class="nw">servis ' + fDur(u.mS) + '</span>' : '') + '</span></span><span class="bd-kol"><span class="num bd-tot">' + fDur(u.menit) + '</span>' + paKol(u) + '</span></button>'; }).join('') + '</div>' +
    (units.length > (V.ulim || 6) ? '<button class="btn btn-sm btn-ghost btn-block" id="bdUMore" style="margin-top:6px">Lihat semua ' + units.length + ' unit</button>'
      : adaPa && !V.unit && nol.length && win.length && !pra ? '<p class="bd-nol"><b>' + nol.length + ' unit lain tanpa catatan BD/servis (PA 100%):</b> ' + nol.map(x => esc(x).replace(/ /g, '&nbsp;')).join(', ') + '</p>' : '') + paKet +
    (V.unit ? '<button class="btn btn-sm btn-sec btn-block" id="bdAll" style="margin-top:8px">Tampilkan semua unit</button>' : '') + '</article>' +
    '<article class="card"><div class="card-h"><h2 class="t-md">Catatan ' + (rows.concat(lint).some(isServis) ? 'BD & servis' : 'breakdown') + ' <span class="cap">(' + fNum(rows.length) + ')</span></h2>' +
    (CAN.ds(App.rc) ? '<button class="btn btn-sm btn-sec" id="bdXls">' + ic('download', 's16') + ' Excel</button>' : '') + '</div>' +
    '<div class="bd-recs">' + recs.map(rec).join('') +
    (rows.length > V.lim ? '<button class="btn btn-sec btn-block" id="bdMore">Tampilkan ' + Math.min(30, rows.length - V.lim) + ' lagi · ' + (rows.length - V.lim) + ' tersisa</button>' : '') +
    (lint.length ? '<p class="bd-grp">Mulai di luar periode ini <span class="cap">(' + fNum(lint.length) + ') · jam yang jatuh di periode ini ikut dihitung</span></p>' + lint.map(rec).join('') : '') +
    (!rows.length && !lint.length ? '<div class="empty">' + ic('search') + '<p class="b-md">Tidak ada catatan yang cocok dengan filter.</p></div>' : '') + '</div></article></section>';
  body.onclick = e => {
    const rd = e.target.closest('[data-ready]'); if (rd) { e.preventDefault(); bdReadySheet(rows.concat(lint, BdAktif.rows()).find(r => r[BD.idk] === rd.dataset.ready)); return; }
    const rv = e.target.closest('[data-revisi]'); if (rv) { e.preventDefault(); bdRevisiSheet(rows.concat(lint, BdAktif.rows()).find(r => r[BD.idk] === rv.dataset.revisi)); return; }
    const jp = e.target.closest('[data-pa]'); if (jp) { V.pa = jp.dataset.pa; LS.set('bdPa', V.pa); drawBd(); const f = $('[data-pa="' + V.pa + '"]'); if (f) f.focus({ preventScroll: true }); return; }
    const u = e.target.closest('[data-unit]'); if (u) { BdView.unit = u.dataset.unit; BdView.tipe = ''; viewBd({}); return; }
    if (e.target.closest('#bdAll')) { BdView.unit = ''; viewBd({}); return; }
    if (e.target.closest('#bdMore')) { BdView.lim += 30; drawBd(); return; }
    if (e.target.closest('#bdUMore')) { BdView.ulim = 999; drawBd(); return; }
    if (e.target.closest('#bdXls')) exportBd();
  };
  clearInterval(BdView.tick);
  if (live.length) BdView.tick = setInterval(() => { if (App.route !== 'bd') { clearInterval(BdView.tick); return; } $$('[data-live]').forEach(el => { el.textContent = fDur((Date.now() + (window.CLOCK_OFF || 0) - +el.dataset.live) / 60000); }); }, 30000);
}
/** V1.2 b2: revisi catatan BD tanpa batas 24 jam (GL / Unit Head / Admin; tercatat di Audit Log). */
function bdRevisiSheet(r) {
  if (!r) return;
  const sudahReady = (r[BD.ready] || (r[BD.tsel] && r[BD.st] === 'RFU')) && r[BD.b];
  const rd = sudahReady ? new Date(r[BD.b] + 7 * 3600e3).toISOString() : '';
  const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
  const el = openSheet('<div class="row between" style="margin-bottom:4px"><h2 class="h-sm">Revisi ' + (isServis(r) ? 'servis' : 'BD') + ' · ' + esc(r[BD.unit]) + '</h2><button class="icon-btn" data-x aria-label="Tutup">' + ic('x') + '</button></div>' +
    '<p class="b-md muted" style="margin:0 0 12px">' + fTgl(r[BD.tgl]) + ' · ' + esc(r[BD.shift]) + ' · ' + esc(nameOf(r[BD.gl])) + '. Perubahan tercatat di Audit Log.</p>' +
    '<form id="fRev" class="stack" novalidate>' +
    '<label class="field"><span>Komponen</span><select class="in" name="komponen">' + kompBd().map(m => opt(m.k, m.l, m.k === r[BD.komp])).join('') + '</select></label>' +
    '<label class="field"><span>Uraian kerusakan</span><textarea class="in" name="uraian" rows="2" maxlength="300">' + esc(r[BD.uraian]) + '</textarea></label>' +
    '<label class="field"><span>Tindakan</span><input class="in" name="tindakan" maxlength="200" value="' + esc(r[BD.tindakan]) + '"></label>' +
    '<div class="grid2 tight">' + (r[BD.lapBd] ? '<label class="field"><span>Tanggal mulai BD</span><input class="in" type="date" name="tglMulai" value="' + esc(r[BD.tmul] || r[BD.tgl]) + '" max="' + esc(tglPlus(r[BD.tgl], 1)) + '"></label>' : '') +
    '<label class="field"><span>Jam mulai BD</span>' + jamIn('name="mulai"', r[BD.mulai]) + '</label></div>' +
    (sudahReady ? '<fieldset class="rev-ready"><legend class="l-md">Waktu unit ready</legend><div class="grid2 tight"><label class="field"><span>Tanggal</span><input class="in" type="date" name="rTgl" value="' + rd.slice(0, 10) + '" max="' + todayWIB() + '"></label>' +
      '<label class="field"><span>Jam</span>' + jamIn('name="rJam"', rd.slice(11, 16)) + '</label></div>' +
      '<label class="check"><input type="checkbox" name="batal"> Batalkan ready (unit ternyata masih BD)</label></fieldset>' : '') +
    '<div id="rvErr"></div><button class="btn btn-primary btn-lg" type="submit">' + ic('check') + ' Simpan revisi</button></form>', { label: 'Revisi BD' });
  const f = el.querySelector('#fRev');
  el.querySelector('[data-x]').onclick = closeSheet;
  f.onsubmit = async e => {
    e.preventDefault();
    if (!navigator.onLine) { el.querySelector('#rvErr').innerHTML = '<div class="banner err">' + ic('alert') + '<span>Butuh koneksi internet untuk merevisi BD.</span></div>'; return; }
    const d = { id: r[BD.idk], komponen: f.komponen.value, uraian: f.uraian.value.trim(), tindakan: f.tindakan.value.trim(), mulai: fmtJam(f.mulai.value, true) };
    if (f.tglMulai) d.tglMulai = f.tglMulai.value;
    if (sudahReady) d.ready = f.batal.checked ? '' : f.rTgl.value + ' ' + fmtJam(f.rJam.value, true);
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    try {
      const res = await api('bd.revisi', d);
      closeSheet(); toast(res.berubah.length ? 'BD ' + r[BD.unit] + ' direvisi: ' + res.berubah.join(', ') + '.' : 'Tidak ada perubahan.', res.berubah.length ? 'ok' : 'info');
      BdView.cache = {}; Alerts.t = 0; await Alerts.refresh(true); loadBd(true);
    } catch (x) {
      b.disabled = false;
      el.querySelector('#rvErr').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(x.fields ? Object.values(x.fields).join(' ') : x.message) + '</span></div>';
    }
  };
}
function bdReadySheet(r) {
  if (!r) return;
  const now = new Date(Date.now() + (window.CLOCK_OFF || 0) + 7 * 3600e3), jam = String(now.getUTCHours()).padStart(2, '0') + ':' + String(now.getUTCMinutes()).padStart(2, '0');
  const el = openSheet('<div class="row between" style="margin-bottom:4px"><h2 class="h-sm">Unit ready · ' + esc(r[BD.unit]) + '</h2><button class="icon-btn" data-x aria-label="Tutup">' + ic('x') + '</button></div>' +
    '<p class="b-md muted" style="margin:0 0 12px">' + (isServis(r) ? 'Servis berkala' : esc(r[BD.komp]) + ' · breakdown') + ' sejak ' + fJamTgl(r[BD.a]) + '. Isi waktu unit kembali siap operasi.</p>' +
    '<form id="fReady" class="stack" novalidate><div class="grid2 tight"><label class="field"><span>Tanggal ready</span><input class="in" type="date" name="tanggal" value="' + todayWIB() + '" max="' + todayWIB() + '" min="' + bdTglMulai(r) + '"></label>' +
    '<label class="field"><span>Jam ready</span>' + jamIn('name="selesai" autofocus', jam) + '</label></div>' +
    '<label class="field"><span>Tindakan / perbaikan (opsional)</span><input class="in" name="tindakan" maxlength="200" placeholder="Contoh: ganti selang hidrolik, uji jalan OK"></label>' +
    '<p class="cap" id="rDur" style="margin:0"></p><div id="rErr"></div>' +
    '<button class="btn btn-primary btn-lg" type="submit">' + ic('check') + ' Simpan unit ready</button></form>', { label: 'Tandai unit ready' });
  const f = el.querySelector('#fReady');
  const dur = () => { const t = f.tanggal.value, j = fmtJam(f.selesai.value, true); if (!t || !jamValid(j)) { el.querySelector('#rDur').textContent = ''; return; }
    const p = t.split('-'), b = Date.UTC(+p[0], p[1] - 1, +p[2], +j.slice(0, 2), +j.slice(3)) - 7 * 3600e3, m = (b - r[BD.a]) / 60000;
    el.querySelector('#rDur').innerHTML = m > 0 ? 'Total durasi ' + (isServis(r) ? 'servis' : 'BD') + ': <b>' + fDur(m) + '</b>' : '<span style="color:var(--on-error-c)">Waktu ready harus sesudah unit berhenti.</span>'; };
  f.addEventListener('input', dur); f.addEventListener('change', dur); dur();
  el.querySelector('[data-x]').onclick = closeSheet;
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('[type=submit]'), j = fmtJam(f.selesai.value, true);
    if (!navigator.onLine) { el.querySelector('#rErr').innerHTML = '<div class="banner err">' + ic('alert') + '<span>Butuh koneksi internet untuk menandai unit ready.</span></div>'; return; }
    b.disabled = true; b.innerHTML = ic('refresh', 'spin') + ' Menyimpan...';
    try {
      const res = await api('bd.close', { id: r[BD.idk], tanggal: f.tanggal.value, selesai: j, tindakan: f.tindakan.value.trim() });
      closeSheet(); toast(r[BD.unit] + ' ready · durasi ' + fDur(res.menit), 'ok');
      BdView.cache = {}; Alerts.t = 0; await Alerts.refresh(true);
      loadBd(true);
    } catch (x) {
      b.disabled = false; b.innerHTML = ic('check') + ' Simpan unit ready';
      el.querySelector('#rErr').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(x.message) + '</span></div>';
    }
  };
}
async function exportBd() {
  const rows = BdView.last || [];
  if (!rows.length) { toast('Tidak ada data untuk diekspor.', 'warn'); return; }
  const data = rows.map(r => ({ 'Tanggal Mulai BD': bdTglMulai(r), 'Tanggal Laporan': r[BD.tgl], 'Shift': r[BD.shift], 'No. Unit': r[BD.unit], 'Tipe Unit': tipeUnit(r[BD.unit]), 'Jenis': isServis(r) ? 'Servis' : 'Breakdown', 'Komponen': r[BD.komp], 'Jam Mulai': r[BD.mulai], 'Jam Selesai': bdLive(r) ? 'masih BD' : r[BD.selesai], 'Tanggal Selesai': r[BD.tsel] || '',
    'Durasi (menit)': bdMenit(r), 'Uraian Kerusakan': r[BD.uraian], 'Tindakan': r[BD.tindakan], 'Status Akhir Shift': BD_STATUS[r[BD.st]] || '', 'Lokasi': lokasiBd(r), 'Pelapor': nameOf(r[BD.gl]), 'ID Laporan': r[BD.lap] }));
  const name = 'Historical_BD_' + BdView.dari + '_sd_' + BdView.sampai;
  try {
    if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    const ws = XLSX.utils.json_to_sheet(data); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Historical BD'); XLSX.writeFile(wb, name + '.xlsx');
  } catch (e) {
    const keys = Object.keys(data[0]);
    const csv = '﻿' + [keys.join(';')].concat(data.map(o => keys.map(k => '"' + String(o[k]).replace(/"/g, '""') + '"').join(';'))).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name + '.csv'; a.click();
    toast('Pustaka Excel tidak termuat; diekspor sebagai CSV.', 'warn');
  }
}

// ================================================================ PANDUAN
function viewPanduan() {
  const items = (App.boot && App.boot.panduan) || [];
  const page = shell('panduan', '<div class="guide-grid">' + items.map((p, i) => '<article class="card acc" aria-expanded="' + (i === 0) + '"><button class="acc-h" aria-controls="acc' + i + '"><h2 class="t-md">' + (i + 1) + '. ' + esc(p.judul) + '</h2>' + ic('chevd', 'chev') + '</button><div class="acc-b" id="acc' + i + '">' + esc(p.isi) + '</div></article>').join('') + '</div>' +
    (App.installPrompt ? '<button class="btn btn-sec btn-block" id="pInstall">' + ic('smartphone') + ' Pasang aplikasi di HP</button>' : '') +
    '<button class="btn btn-ghost btn-block mob-only" data-act="logout">' + ic('logout') + ' Keluar</button>');
  page.onclick = e => { const b = e.target.closest('.acc-h'); if (!b) return; const a = b.closest('.acc'); a.setAttribute('aria-expanded', a.getAttribute('aria-expanded') !== 'true'); };
  const pi = $('#pInstall'); if (pi) pi.onclick = () => { App.installPrompt.prompt(); App.installPrompt = null; pi.remove(); };
}

// ================================================================ PWA
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); App.installPrompt = e; });
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
  if ('serviceWorker' in navigator) window.addEventListener('load', () => { App.swHadCtl = !!navigator.serviceWorker.controller; }, { once: true });
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) App.swBaru = true; });
    });
    // V1.2: versi baru dipasang otomatis bila tidak sedang mengisi form; draf tetap aman di perangkat
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (App.swReload || !App.swHadCtl) return; // pemasangan pertama: tidak perlu muat ulang
      const sibuk = () => (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) || $('#sheet');
      const muat = () => { if (App.swReload) return; App.swReload = true; location.reload(); };
      if (!sibuk()) { muat(); return; }
      toast('Versi baru ' + APP_NAMA + ' siap — dipasang setelah Anda selesai mengisi.', 'info', 6000);
      const t = setInterval(() => { if (!sibuk()) { clearInterval(t); muat(); } }, 15000);
    });
    setInterval(() => { if (navigator.onLine) reg.update().catch(() => { }); }, 30 * 60000);
  }).catch(() => { }));
}

start();
