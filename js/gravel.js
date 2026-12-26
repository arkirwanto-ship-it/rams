/* HARPA (dulu RAMS) V1.2 build 2 — Modul Gravel (Supply – Usage)
 * - Input transaksi gravel (tab ke-4 di menu Input; GL & Unit Head), bisa offline lewat antrean sendiri
 * - Historical Supply–Usage Gravel (semua peran): KPI, tren mingguan, sisa stock, rekap kategori, stock per area,
 *   Heat Map area × week, top Km & titik luar jalan, daftar transaksi, unduh Excel
 * - Ringkasan untuk Dashboard
 * Aturan hitung sama dengan "Dashboard_Gravel_Interaktif_v3.xlsx"; segmen jalan memakai zona HARPA (keputusan 16 Des 2026).
 * Baris dari server: [id, tgl, area, material, jenis, volume, lokasi K/T/'', km, titik, tujuan/asal langsir, pasangan, catatan, user, ts, tsUbah]
 */
(function () {
  'use strict';
  const G = { id: 0, tgl: 1, area: 2, mat: 3, jenis: 4, vol: 5, lok: 6, km: 7, titik: 8, tuj: 9, pas: 10, cat: 11, user: 12, ts: 13, u: 14, wk: 15, e: 16 };
  // Tanggal efektif untuk periode & week: tanggal transaksi; bila Week acuan (kolom Week Excel) berbeda dari week tanggalnya,
  // dipakai awal week acuan agar angka mingguan sama dengan Dashboard Excel (2 baris data impor).
  function prep(d) {
    (d && d.rows || []).forEach(r => {
      const w = Wk.parse(r[G.wk]); let e = r[G.tgl];
      if (w && w.w > 0 && Wk.key(Wk.of(e).y, Wk.of(e).w) !== r[G.wk]) e = Wk.range(w.y, w.w)[0];
      r[G.e] = e;
    });
    return d;
  }
  const NAVY = '#1B365D', ORANGE = '#C26A00', RED = '#C62828', GREEN = '#2E7D32';
  const MASUK = { 'Stock Awal': 1, 'Supply': 1, 'Langsir Masuk': 1 }, KELUAR = { 'Penggunaan': 1, 'Langsir Keluar': 1 };
  const KAT = ['SHR', 'UHR', 'LNR', 'BYPASS', 'Camp', 'Workshop', 'CSA', 'Waterfill', 'Akses ROM', 'Parking Bay', 'Other', 'Tanpa Keterangan']; // V1.3: + Waterfill
  const KAT_IC = { SHR: 'map', UHR: 'map', LNR: 'map', BYPASS: 'map', Camp: 'flag', Workshop: 'wrench', CSA: 'layers', Waterfill: 'drop', 'Akses ROM': 'truck', 'Parking Bay': 'pin', Other: 'flag', 'Tanpa Keterangan': 'alert' };
  const me = () => (Session.get() || { user: {} }).user.username;
  const f0 = n => fNum(Math.round(n), 0), fm3 = n => f0(n) + ' m³';
  const net = r => MASUK[r[G.jenis]] ? r[G.vol] : KELUAR[r[G.jenis]] ? -r[G.vol] : r[G.jenis] === 'Adjust' ? r[G.vol] : 0;
  const pakai = r => r[G.jenis] === 'Penggunaan' || r[G.jenis] === 'Langsung Hampar';
  const wkKey = t => { const w = Wk.of(t); return Wk.key(w.y, w.w); };
  const wkOf = r => r[G.wk] && !/-W00$/.test(r[G.wk]) ? r[G.wk] : wkKey(r[G.tgl]);

  // ------------------------------------------------------------ data (semua transaksi, versi + cache IndexedDB)
  const Grv = {
    d: null, p: null, t: 0,
    async cache() { if (!this.d) this.d = prep(await IDB.get('gravel:data')); return this.d; },
    meta() { return this.d || { area: [], titik: {}, material: ['LPA', 'LPC'], menipis: 500, mundur: 14, rows: [] }; },
    async load(force) {
      await this.cache();
      if (this.p) return this.p;
      if (!force && this.d && Date.now() - this.t < 60000) return this.d;
      this.p = api('gravel.list', { v: this.d && this.d.rows ? this.d.v : '' }).then(async r => {
        const d = r.sama ? Object.assign({}, this.d, r, { rows: this.d.rows }) : r;
        delete d.sama; this.d = prep(d); this.t = Date.now();
        await IDB.set('gravel:data', d);
        return d;
      }).finally(() => { this.p = null; });
      return this.p;
    },
    kat(r) {
      if (r[G.lok] === 'K') return zoneOf(Math.round(+r[G.km] * 1000), r[G.tgl]) || 'Tanpa Keterangan'; // V1.3: segmen versi tanggal transaksi
      if (r[G.lok] === 'T') { const k = this.meta().titik[r[G.titik]]; return KAT.indexOf(k) >= 0 ? k : 'Other'; }
      return 'Tanpa Keterangan';
    },
    /** Sisa stock per area|material s/d tanggal t (inklusif). */
    sisa(t, f) { const o = {}; this.meta().rows.forEach(r => { if (r[G.e] > t || (f && !f(r))) return; const k = r[G.area] + '|' + r[G.mat]; o[k] = (o[k] || 0) + net(r); }); return o; }
  };

  // ------------------------------------------------------------ antrean kirim (offline)
  const GravelBox = {
    busy: false, timer: null,
    async list() { return (await IDB.get('outboxGravel')) || []; },
    async save(l) { await IDB.set('outboxGravel', l); if (window.Alerts) Alerts.render(); },
    async add(it) { const l = await this.list(); l.push(it); await this.save(l); this.kick(); },
    kick() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 60); },
    async run() {
      const s = Session.get();
      if (this.busy || !s || s.stale || s.mustChange) return;
      this.busy = true; let again = false;
      try {
        for (const it of await this.list()) {
          if (it.status === 'error' || (it.user && it.user !== s.user.username)) continue;
          try {
            const r = await api('gravel.save', it.payload, { timeout: 45000 });
            await this.save((await this.list()).filter(x => x.k !== it.k));
            await Grv.load(true).catch(() => { });
            toast(r.duplikat ? 'Transaksi gravel ' + fTgl(it.payload.tanggal) + ' sudah tersimpan sebelumnya.' : 'Gravel ' + it.payload.jenis + ' ' + it.payload.area + ' tersimpan (' + it.payload.items.length + ' baris).', 'ok');
            if (App.route === 'gravel') GravelUI.hist();
            if (App.route === 'input' && LS.get('inTab') === 'GRAVEL' && !(document.activeElement && document.activeElement.matches('#fGrv input, #fGrv select'))) GravelUI.input();
          } catch (e) {
            if (['NET', 'SIBUK', 'ERR', 'CONFIG'].indexOf(e.code) >= 0) { again = true; break; }
            if (e.code === 'SESI') break;
            const all = await this.list(), x = all.find(y => y.k === it.k);
            if (x) { x.status = 'error'; x.err = e.message; x.fields = e.fields || null; await this.save(all); }
            toast('Transaksi gravel gagal dikirim: ' + e.message, 'err', 7000);
          }
        }
      } finally {
        this.busy = false;
        if (again) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 20000); }
      }
    }
  };
  window.addEventListener('online', () => GravelBox.kick());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') GravelBox.kick(); });

  // ------------------------------------------------------------ INPUT
  const JENIS_IN = [['Penggunaan', 'Penggunaan', 'Material diambil dari area stock lalu dipakai'], ['Supply', 'Supply', 'Material masuk ke area stock'],
    ['Langsung Hampar', 'Langsung hampar', 'Datang & langsung dihampar (stok tetap)'], ['Langsir', 'Langsir', 'Pindah ke area stock / lokasi lain'], ['Adjust', 'Adjust', 'Koreksi stok (±), wajib alasan']];
  const draftKey = () => 'grvDraft:' + me();
  const blankItem = () => ({ lokasi: 'K', km: '', m: '', titik: '', vol: '', tujuan: '', tujLain: '', tanda: '-', catatan: '' });
  function draft() { const d = LS.get(draftKey()); return d && d.tanggal ? d : { tanggal: todayWIB(), jenis: 'Penggunaan', area: '', material: 'LPC', items: [blankItem()] }; }
  function itemVol(D, x) { const v = parseFloat(String(x.vol || '').replace(',', '.')); return isFinite(v) ? (D.jenis === 'Adjust' && x.tanda === '-' ? -v : v) : NaN; }

  async function input() {
    if (!CAN.input(App.rc)) { LS.set('inTab', 'LAP'); go(navList()[0][0]); return; }
    await Grv.cache();
    const D = draft(), M0 = Grv.meta(), errs = (input.errs = input.errs || {});
    if (!D.area && M0.area.length) D.area = M0.area[0];
    if (!D.items || !D.items.length) D.items = [blankItem()];
    const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    const isPakai = D.jenis === 'Penggunaan' || D.jenis === 'Langsung Hampar';
    const itemHtml = (x, i) =>
      '<article class="grv-item" data-i="' + i + '"><div class="row between"><b class="l-md">Baris ' + (i + 1) + '</b>' + (D.items.length > 1 ? '<button type="button" class="icon-btn" data-del="' + i + '" aria-label="Hapus baris">' + ic('trash', 's16') + '</button>' : '') + '</div>' +
      (isPakai ? '<div class="seg sm" role="group" aria-label="Lokasi pakai">' + [['K', 'Km jalan'], ['T', 'Titik di luar jalan']].map(o => '<button type="button" data-lok="' + o[0] + '" aria-pressed="' + (x.lokasi === o[0]) + '">' + o[1] + '</button>').join('') + '</div>' +
        (x.lokasi === 'K' ? '<div class="grid2 tight"><label class="field sm"><span>Km <b class="req">*</b></span><input class="in num" data-f="km" inputmode="numeric" value="' + esc(x.km) + '" placeholder="0–78"></label><label class="field sm"><span>Meter</span><input class="in num" data-f="m" inputmode="numeric" value="' + esc(x.m) + '" placeholder="000"></label></div><p class="cap grv-zone" style="margin:0">' + zoneTxt(x) + '</p>'
          : '<label class="field sm"><span>Titik <b class="req">*</b></span><select class="in" data-f="titik">' + opt('', 'Pilih titik', !x.titik) + Object.keys(M0.titik).map(t => opt(t, t + ' · ' + M0.titik[t], x.titik === t)).join('') + '</select></label>') : '') +
      (D.jenis === 'Langsir' ? '<label class="field sm"><span>Tujuan langsir <b class="req">*</b></span><select class="in" data-f="tujuan">' + opt('', 'Pilih tujuan', !x.tujuan) + M0.area.filter(a => a !== D.area).map(a => opt(a, 'Area stock ' + a, x.tujuan === a)).join('') + opt('__lain', 'Lokasi lain (ketik)…', x.tujuan === '__lain') + '</select></label>' +
        (x.tujuan === '__lain' ? '<label class="field sm"><span>Lokasi tujuan</span><input class="in" data-f="tujLain" maxlength="60" value="' + esc(x.tujLain) + '" placeholder="mis. Tuhup, BMC, Road 1E"></label>' : '') : '') +
      '<div class="grid2 tight">' + (D.jenis === 'Adjust' ? '<div class="field sm"><span>Arah</span><div class="seg sm">' + [['+', 'Tambah'], ['-', 'Kurangi']].map(o => '<button type="button" data-tanda="' + o[0] + '" aria-pressed="' + (x.tanda === o[0]) + '">' + o[1] + '</button>').join('') + '</div></div>' : '') +
      '<label class="field sm"><span>Volume (m³) <b class="req">*</b></span><input class="in num" data-f="vol" inputmode="decimal" value="' + esc(x.vol) + '" placeholder="0"></label></div>' +
      '<label class="field sm"><span>' + (D.jenis === 'Adjust' ? 'Alasan adjust <b class="req">*</b>' : 'Catatan (opsional)') + '</span><input class="in" data-f="catatan" maxlength="200" value="' + esc(x.catatan) + '" placeholder="' + (D.jenis === 'Supply' ? 'mis. ritase / pemasok' : D.jenis === 'Adjust' ? 'mis. hasil opname stok' : 'opsional') + '"></label>' +
      '<div data-err="items.' + i + '">' + (errs['items.' + i] ? '<div class="ferr">' + esc(errs['items.' + i]) + '</div>' : '') + '</div></article>';
    const page = shell('input',
      '<section class="card" style="padding:12px">' + inputTabs('GRAVEL', false) + '</section>' +
      '<form id="fGrv" class="input-layout" novalidate><div class="stack">' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Transaksi gravel</h2><span class="cap">1 kirim = 1 area stock × 1 material</span></div>' +
      '<div class="seg seg-wrap" role="group" aria-label="Jenis transaksi">' + JENIS_IN.map(j => '<button type="button" data-jenis-g="' + j[0] + '" aria-pressed="' + (D.jenis === j[0]) + '" title="' + esc(j[2]) + '">' + j[1] + '</button>').join('') + '</div>' +
      '<p class="cap" style="margin:8px 0 0">' + esc((JENIS_IN.find(j => j[0] === D.jenis) || [])[2] || '') + '</p>' +
      '<div class="grid2" style="margin-top:12px"><label class="field"><span>Tanggal <b class="req">*</b></span><input class="in" type="date" name="tanggal" value="' + esc(D.tanggal) + '" max="' + todayWIB() + '" min="' + todayWIB(-(M0.mundur || 14)) + '"></label>' +
      '<label class="field"><span>' + (D.jenis === 'Langsir' ? 'Area stock asal' : 'Area stock') + ' <b class="req">*</b></span><select class="in" name="area">' + M0.area.map(a => opt(a, a, D.area === a)).join('') + '</select></label></div>' +
      '<div class="field" style="margin-top:8px"><span class="l-md">Material</span><div class="seg" role="group">' + (M0.material.length ? M0.material : ['LPA', 'LPC']).map(m => '<button type="button" data-mat="' + m + '" aria-pressed="' + (D.material === m) + '">' + m + '</button>').join('') + '</div></div>' +
      '<div data-err="tanggal">' + (errs.tanggal ? '<div class="ferr">' + esc(errs.tanggal) + '</div>' : '') + '</div></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Rincian</h2><span class="cap" id="gTot"></span></div><div class="stack sm" id="gItems">' + D.items.map(itemHtml).join('') + '</div>' +
      '<button type="button" class="btn btn-sec btn-block" id="gAdd" style="margin-top:10px">' + ic('plus', 's16') + ' Tambah baris</button></section>' +
      '</div><aside class="sum-panel"><section class="card sum-card" aria-label="Ringkasan stok"><div class="card-h"><h2 class="t-md">Stok ' + esc(D.area) + ' · ' + esc(D.material) + '</h2></div><dl class="sum" id="gSum"></dl></section>' +
      '<div id="gErrTop"></div><button type="submit" class="btn btn-primary btn-lg btn-save" id="gSave">' + ic('gravel') + ' Kirim transaksi gravel</button>' +
      '<button type="button" class="btn btn-ghost btn-block" id="gReset">' + ic('trash', 's16') + ' Kosongkan isian</button></aside></form>');
    setDeskSub('Supply, penggunaan, langsir & adjust gravel per area stock · tersimpan di perangkat bila offline');
    const f = $('#fGrv'), save = () => LS.set(draftKey(), D);
    function zoneTxt(x) { const k = parseFloat(x.km); if (!isFinite(k)) return 'Segmen mengikuti zona HARPA'; const m = Math.round(k * 1000 + (parseInt(x.m, 10) || 0)); return 'STA ' + staR(m, m) + ' · ' + (bypassAt(D.tanggal) && staLewat(m) ? 'tidak dipakai (bypass Km 27–32 → Km 36)' : (zoneOf(m, D.tanggal) || '—')); }
    const sum = async () => {
      const pend = await GravelBox.list(), k = D.area + '|' + D.material;
      let s0 = Grv.sisa(todayWIB())[k] || 0;
      pend.forEach(it => { const p = it.payload; it.payload.items.forEach(x => { const v = +x.vol; if (p.area === D.area && p.material === D.material) s0 += p.jenis === 'Supply' ? v : p.jenis === 'Penggunaan' || p.jenis === 'Langsir' ? -v : p.jenis === 'Adjust' ? v : 0; else if (p.jenis === 'Langsir' && x.tujuan === D.area && p.material === D.material) s0 += v; }); });
      let tot = 0, bad = 0; D.items.forEach(x => { const v = itemVol(D, x); if (isFinite(v)) tot += v; else if (String(x.vol).trim()) bad++; });
      const delta = D.jenis === 'Supply' || D.jenis === 'Adjust' ? tot : D.jenis === 'Langsung Hampar' ? 0 : -tot;
      const after = s0 + delta, menipis = M0.menipis || 500;
      $('#gSum').innerHTML = '<dt>Sisa saat ini</dt><dd class="num"><b>' + fNum(s0, 1) + ' m³</b>' + (pend.length ? ' <span class="cap">(termasuk antrean)</span>' : '') + '</dd>' +
        '<dt>Isian ini</dt><dd class="num">' + (D.jenis === 'Langsung Hampar' ? fNum(tot, 1) + ' m³ · stok tetap' : (delta >= 0 ? '+' : '−') + fNum(Math.abs(delta), 1) + ' m³') + (bad ? ' · <b style="color:' + RED + '">' + bad + ' belum valid</b>' : '') + '</dd>' +
        '<dt>Sisa sesudah</dt><dd class="num"><b' + (after < 0 ? ' style="color:' + RED + '"' : '') + '>' + fNum(after, 1) + ' m³</b> ' + (after <= 1 ? '<span class="pill p-err">Habis</span>' : after < menipis ? '<span class="pill p-warn">Menipis</span>' : '<span class="pill p-ok">Tersedia</span>') + '</dd>' +
        (after < 0 ? '<dd class="cap" style="grid-column:1/-1;color:' + RED + '">Stok tercatat akan negatif — periksa apakah supply belum diinput.</dd>' : '');
      $('#gTot').textContent = D.items.length + ' baris · ' + fNum(Math.abs(tot), 1) + ' m³';
    };
    sum();
    if (!Grv.d || Date.now() - Grv.t > 60000) Grv.load().then(() => { if (App.route === 'input' && LS.get('inTab') === 'GRAVEL' && $('#fGrv') && !(document.activeElement && document.activeElement.matches('#fGrv input'))) input(); }, () => { });
    f.addEventListener('click', e => {
      const j = e.target.closest('[data-jenis-g]'); if (j) { D.jenis = j.dataset.jenisG; D.items = D.items.map(x => Object.assign(x, { tujuan: '', tujLain: '' })); input.errs = {}; save(); input(); return; }
      const mt = e.target.closest('[data-mat]'); if (mt) { D.material = mt.dataset.mat; save(); input(); return; }
      const it = e.target.closest('[data-i]'), i = it ? +it.dataset.i : -1;
      const lk = e.target.closest('[data-lok]'); if (lk) { D.items[i].lokasi = lk.dataset.lok; save(); input(); return; }
      const td = e.target.closest('[data-tanda]'); if (td) { D.items[i].tanda = td.dataset.tanda; save(); $$('[data-tanda]', it).forEach(b => b.setAttribute('aria-pressed', b === td)); sum(); return; }
      const dl = e.target.closest('[data-del]'); if (dl) { D.items.splice(+dl.dataset.del, 1); input.errs = {}; save(); input(); return; }
      if (e.target.closest('#gAdd')) { const l = D.items[D.items.length - 1] || {}; D.items.push(Object.assign(blankItem(), { lokasi: l.lokasi || 'K', titik: l.titik || '', tujuan: l.tujuan || '' })); save(); input(); }
    });
    f.addEventListener('input', e => {
      const it = e.target.closest('[data-i]'), fld = e.target.dataset.f; if (!it || !fld) return;
      const x = D.items[+it.dataset.i]; x[fld] = e.target.value; delete errs['items.' + it.dataset.i]; save();
      if (fld === 'km' || fld === 'm') { const z = it.querySelector('.grv-zone'); if (z) z.textContent = zoneTxt(x); }
      sum();
    });
    f.addEventListener('change', e => {
      const n = e.target.name;
      if (n === 'tanggal') { D.tanggal = e.target.value || todayWIB(); save(); return; }
      if (n === 'area') { D.area = e.target.value; D.items.forEach(x => { if (x.tujuan === D.area) x.tujuan = ''; }); save(); input(); return; }
      if (e.target.dataset.f === 'tujuan' || e.target.dataset.f === 'titik') { const it = e.target.closest('[data-i]'); D.items[+it.dataset.i][e.target.dataset.f] = e.target.value; save(); if (e.target.dataset.f === 'tujuan') input(); }
    });
    $('#gReset').onclick = () => { LS.set(draftKey(), Object.assign(draft(), { items: [blankItem()] })); input.errs = {}; input(); };
    $$('[data-jenis]', page).forEach(b => b.onclick = () => { if (b.dataset.jenis !== 'GRAVEL') keLaporan(b.dataset.jenis); });
    f.onsubmit = async e => {
      e.preventDefault();
      const er = {}, items = [];
      if (!D.tanggal || D.tanggal > todayWIB()) er.tanggal = 'Tanggal tidak boleh kosong atau di masa depan.';
      if (!D.area) er.tanggal = 'Pilih area stock.';
      D.items.forEach((x, i) => {
        const sv = String(x.vol || '').trim().replace(',', '.');
        let e2 = '';
        if (!/^\d+(\.\d{1,3})?$/.test(sv) || +sv <= 0) e2 = 'Isi volume (m³, lebih dari 0).';
        const it = { vol: D.jenis === 'Adjust' && x.tanda === '-' ? -sv : +sv, catatan: String(x.catatan || '').trim() };
        if (!e2 && isPakai) {
          it.lokasi = x.lokasi;
          if (x.lokasi === 'K') { const k = parseInt(x.km, 10), m = parseInt(x.m || '0', 10); if (!(k >= 0 && k <= 78) || !(m >= 0 && m <= 999)) e2 = 'Isi Km (0–78) dan meter (0–999) lokasi pakai.'; else if (bypassAt(D.tanggal) && staLewat(k * 1000 + m)) e2 = 'Km 32–36 tidak dipakai lagi (bypass Km 27–32 langsung ke Km 36).'; else it.km = Math.round((k + m / 1000) * 1000) / 1000; }
          else if (!x.titik) e2 = 'Pilih titik di luar jalan.'; else it.titik = x.titik;
        }
        if (!e2 && D.jenis === 'Langsir') { it.tujuan = x.tujuan === '__lain' ? String(x.tujLain || '').trim() : x.tujuan; if (!it.tujuan || it.tujuan.length < 3) e2 = 'Pilih atau ketik tujuan langsir.'; }
        if (!e2 && D.jenis === 'Adjust' && it.catatan.length < 3) e2 = 'Tuliskan alasan adjust.';
        if (e2) er['items.' + i] = e2;
        items.push(it);
      });
      input.errs = er;
      if (Object.keys(er).length) { input(); const x = $('.ferr'); if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' }); toast('Periksa kembali isian yang ditandai.', 'err'); return; }
      await GravelBox.add({ k: uuid(), user: me(), t: Date.now(), payload: { idKlien: uuid(), tanggal: D.tanggal, area: D.area, material: D.material, jenis: D.jenis, items } });
      LS.set(draftKey(), Object.assign({}, D, { items: [blankItem()] })); input.errs = {};
      toast(navigator.onLine ? 'Mengirim transaksi gravel…' : 'Offline — tersimpan di perangkat, terkirim otomatis saat online.', navigator.onLine ? 'info' : 'warn', 4000);
      input();
    };
  }

  // ------------------------------------------------------------ HISTORICAL SUPPLY – USAGE GRAVEL
  const V = { dari: '', sampai: '', mat: '', area: '', sumber: '', lim: 30, mode: 'week' };
  function canEdit(r) { if (App.rc === 'ADM') return true; return r[G.user] === me() && Date.now() - r[G.ts] < setNum('EDIT_JAM', 24) * 3600e3; }

  /** Semua angka halaman Historical & Dashboard untuk periode + filter. */
  function hitung(rows, dari, sampai, f) {
    const cocok = r => (!f.mat || r[G.mat] === f.mat) && (!f.area || r[G.area] === f.area);
    const sumberOk = r => !f.sumber || (f.sumber === 'LH' ? r[G.jenis] === 'Langsung Hampar' : r[G.jenis] === 'Penggunaan');
    const H = { awal: 0, supply: 0, lh: 0, langsirM: 0, pakai: 0, pakaiVS: 0, langsirK: 0, adj: 0, n: 0, kat: {}, area: {}, wk: {}, km: {}, titik: {}, matSisa: {} };
    KAT.forEach(k => { H.kat[k] = { LPA: 0, LPC: 0, lh: 0 }; });
    const areaRow = k => H.area[k] || (H.area[k] = { awal: 0, supply: 0, lh: 0, pakai: 0, langsirK: 0, adj: 0, keluar4: 0 });
    const wk = k => H.wk[k] || (H.wk[k] = { supply: 0, pakai: 0, keluar: 0, net: 0, area: {} });
    const wEnd = Wk.of(sampai), w4 = []; let c = wEnd;
    for (let i = 0; i < 4; i++) { w4.push(Wk.key(c.y, c.w)); c = Wk.of(Wk.s(new Date(Wk.d(Wk.range(c.y, c.w)[0]) - 864e5))); }
    rows.forEach(r => {
      if (r[G.e] > sampai) return;
      const ar = r[G.area] + '|' + r[G.mat], n = net(r), jn = r[G.jenis];
      if (!f.area) H.matSisa[r[G.mat]] = (H.matSisa[r[G.mat]] || 0) + n; else if (r[G.area] === f.area) H.matSisa[r[G.mat]] = (H.matSisa[r[G.mat]] || 0) + n;
      if (!cocok(r)) return;
      const wkk = wkOf(r);
      // rata² keluar 4 week s/d akhir periode: KPI = pakai via stock (sama dengan Excel); per area = via stock + langsir keluar
      if (w4.indexOf(wkk) >= 0 && (jn === 'Penggunaan' || jn === 'Langsir Keluar')) { areaRow(ar).keluar4 += r[G.vol]; if (jn === 'Penggunaan') H.keluar4 = (H.keluar4 || 0) + r[G.vol]; }
      if (r[G.e] < dari) { H.awal += n; areaRow(ar).awal += n; return; }
      H.n++;
      const A = areaRow(ar), W = wk(wkk);
      W.net += n;
      if (jn === 'Supply' || jn === 'Langsir Masuk') { H.supply += r[G.vol]; A.supply += r[G.vol]; W.supply += r[G.vol]; if (jn === 'Langsir Masuk') H.langsirM += r[G.vol]; }
      if (jn === 'Langsung Hampar') { H.lh += r[G.vol]; A.lh += r[G.vol]; W.supply += r[G.vol]; }
      if (jn === 'Langsir Keluar') { H.langsirK += r[G.vol]; A.langsirK += r[G.vol]; W.keluar += r[G.vol]; }
      if (jn === 'Adjust') { H.adj += r[G.vol]; A.adj += r[G.vol]; }
      if (pakai(r)) {
        A.pakai += r[G.vol];
        if (jn === 'Penggunaan') { H.pakaiVS += r[G.vol]; W.keluar += r[G.vol]; }
        if (!sumberOk(r)) return;
        H.pakai += r[G.vol]; W.pakai += r[G.vol]; W.area[r[G.area]] = (W.area[r[G.area]] || 0) + r[G.vol];
        const k = Grv.kat(r), K = H.kat[k] || (H.kat[k] = { LPA: 0, LPC: 0, lh: 0 });
        K[r[G.mat]] = (K[r[G.mat]] || 0) + r[G.vol]; if (jn === 'Langsung Hampar') K.lh += r[G.vol];
        if (r[G.lok] === 'K') { const km = Math.floor(+r[G.km]), x = H.km[km] || (H.km[km] = { LPA: 0, LPC: 0 }); x[r[G.mat]] = (x[r[G.mat]] || 0) + r[G.vol]; }
        if (r[G.lok] === 'T') { const x = H.titik[r[G.titik]] || (H.titik[r[G.titik]] = { LPA: 0, LPC: 0 }); x[r[G.mat]] = (x[r[G.mat]] || 0) + r[G.vol]; }
      }
    });
    H.sisa = H.awal + H.supply + H.lh - H.pakaiVS - H.lh - H.langsirK + H.adj;
    H.avg4 = (H.keluar4 || 0) / 4;
    H.estWeek = H.avg4 > 0 ? H.sisa / H.avg4 : null;
    const kEnd = Wk.key(wEnd.y, wEnd.w), pv = Wk.of(Wk.s(new Date(Wk.d(Wk.range(wEnd.y, wEnd.w)[0]) - 864e5)));
    H.wkAkhir = (H.wk[kEnd] || {}).pakai || 0; H.wkSebelum = (H.wk[Wk.key(pv.y, pv.w)] || {}).pakai || 0; H.wEnd = wEnd; H.wPrev = pv;
    // daftar week dalam periode (maks. 60 terakhir)
    const ws = []; let a = Wk.of(dari); const end = Wk.key(wEnd.y, wEnd.w);
    for (let i = 0; i < 400; i++) { const k = Wk.key(a.y, a.w); ws.push(a); if (k >= end) break; a = Wk.of(Wk.s(new Date(Wk.d(Wk.range(a.y, a.w)[1]).getTime() + 864e5))); }
    H.weeks = ws.slice(-60);
    return H;
  }

  function status(sisa, menipis) { return sisa <= 1 ? ['Habis', 'p-err'] : sisa < menipis ? ['Menipis', 'p-warn'] : ['Tersedia', 'p-ok']; }

  function chartWeeks(H) {
    const ws = H.weeks; if (!ws.length) return '';
    const W = 760, Hh = 230, L = 48, B = 26, T = 10, n = ws.length;
    const val = w => H.wk[Wk.key(w.y, w.w)] || { supply: 0, pakai: 0 };
    const max = Math.max.apply(null, ws.map(w => Math.max(val(w).supply, val(w).pakai)).concat([1])) * 1.08;
    const X = i => L + (W - L - 6) * i / n, Y = v => T + (Hh - T - B) * (1 - v / max), bw = Math.max(2, Math.min(14, (W - L) / n / 2 - 2));
    let s = '<svg class="air-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Supply dan penggunaan gravel per week">';
    [0, .25, .5, .75, 1].forEach(g => { const v = max / 1.08 * g; s += '<line x1="' + L + '" x2="' + (W - 4) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" class="ax" text-anchor="end">' + f0(v) + '</text>'; });
    const step = Math.max(1, Math.ceil(n / 13));
    ws.forEach((w, i) => {
      const v = val(w), cx = X(i) + (W - L - 6) / n / 2;
      if (v.supply) s += '<rect x="' + (cx - bw - 1) + '" y="' + Y(v.supply) + '" width="' + bw + '" height="' + (Y(0) - Y(v.supply)) + '" rx="' + Math.min(3, bw / 2) + '" fill="' + NAVY + '"/>';
      if (v.pakai) s += '<rect x="' + (cx + 1) + '" y="' + Y(v.pakai) + '" width="' + bw + '" height="' + (Y(0) - Y(v.pakai)) + '" rx="' + Math.min(3, bw / 2) + '" fill="' + ORANGE + '"/>';
      if (i % step === 0) s += '<text x="' + cx + '" y="' + (Hh - 8) + '" class="ax" text-anchor="middle">W' + w.w + '</text>';
      const r = Wk.range(w.y, w.w);
      s += '<rect class="hit" x="' + X(i) + '" y="' + T + '" width="' + (W - L - 6) / n + '" height="' + (Hh - T - B) + '" data-tip="<b>W' + w.w + '</b> · ' + fTgl(r[0]).replace(/ \d{4}$/, '') + '–' + fTgl(r[1]) + '<br>Supply ' + fm3(v.supply) + '<br>Penggunaan ' + fm3(v.pakai) + '"/>';
    });
    return s + '</svg>';
  }
  function chartSisa(rows, H, f) {
    const ws = H.weeks; if (!ws.length) return '';
    const cocok = r => (!f.mat || r[G.mat] === f.mat) && (!f.area || r[G.area] === f.area);
    const ends = ws.map(w => Wk.range(w.y, w.w)[1]), vals = ends.map(() => 0);
    rows.forEach(r => { if (!cocok(r)) return; const n = net(r); for (let i = 0; i < ends.length; i++) if (r[G.e] <= ends[i]) vals[i] += n; });
    const W = 760, Hh = 180, L = 48, B = 26, T = 10, n = ws.length;
    const mx = Math.max.apply(null, vals.concat([1])) * 1.1, mn = Math.min(0, Math.min.apply(null, vals));
    const X = i => L + (W - L - 6) * (i + .5) / n, Y = v => T + (Hh - T - B) * (1 - (v - mn) / (mx - mn));
    let s = '<svg class="air-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Sisa stock akhir week">';
    [0, .5, 1].forEach(g => { const v = mn + (mx / 1.1 - mn) * g; s += '<line x1="' + L + '" x2="' + (W - 4) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" class="ax" text-anchor="end">' + f0(v) + '</text>'; });
    const pts = vals.map((v, i) => X(i) + ',' + Y(v));
    s += '<path d="M' + X(0) + ',' + Y(mn) + 'L' + pts.join('L') + 'L' + X(n - 1) + ',' + Y(mn) + 'Z" fill="rgba(27,54,93,.08)"/><path d="M' + pts.join('L') + '" class="ln-vol"/>';
    const step = Math.max(1, Math.ceil(n / 13));
    ws.forEach((w, i) => { if (i % step === 0) s += '<text x="' + X(i) + '" y="' + (Hh - 8) + '" class="ax" text-anchor="middle">W' + w.w + '</text>'; s += '<rect class="hit" x="' + (X(i) - (W - L) / n / 2) + '" y="' + T + '" width="' + (W - L) / n + '" height="' + (Hh - T - B) + '" data-tip="<b>Akhir W' + w.w + '</b> (' + fTgl(ends[i]) + ')<br>Sisa ' + fm3(vals[i]) + '"/>'; });
    return s + '</svg>';
  }
  // V1.4: kolom week mengikuti periode filter (bawaan 1 Jan s/d hari ini = W1 s/d week berjalan), maks. 60 week; digulir ke week terbaru
  function heatWeeks(dari, sampai) {
    const wE = Wk.of(sampai), kS = (w => Wk.key(w.y, w.w))(Wk.of(dari || sampai)), ws = []; let c = wE;
    for (let i = 0; i < 60; i++) { ws.unshift(c); if (Wk.key(c.y, c.w) <= kS) break; c = Wk.of(Wk.s(new Date(Wk.d(Wk.range(c.y, c.w)[0]) - 864e5))); }
    return ws;
  }
  function heat(H, rows, dari, sampai, f) {
    const ws = heatWeeks(dari, sampai);
    const keys = ws.map(w => Wk.key(w.y, w.w)), grid = {};
    rows.forEach(r => { if (!pakai(r) || (f.mat && r[G.mat] !== f.mat) || (f.sumber && (f.sumber === 'LH') !== (r[G.jenis] === 'Langsung Hampar'))) return; const k = wkOf(r); if (keys.indexOf(k) < 0) return; const g = grid[r[G.area]] || (grid[r[G.area]] = {}); g[k] = (g[k] || 0) + r[G.vol]; });
    const areas = Grv.meta().area.filter(a => !f.area || a === f.area), mx = Math.max.apply(null, areas.map(a => Math.max.apply(null, keys.map(k => (grid[a] || {})[k] || 0))).concat([1]));
    const col = v => { if (!v) return '#F1F4F8'; const t = Math.min(1, v / mx); return t > .75 ? '#8A4500' : t > .5 ? '#C26A00' : t > .25 ? '#E9A55A' : '#F6D6AE'; };
    return '<div class="hm-scroll grv-hm-scroll"><table class="hm grv-hm"><thead><tr><th class="hm-a"></th>' + ws.map(w => '<th>W' + w.w + '</th>').join('') + '<th class="hm-s">Σ</th></tr></thead><tbody>' +
      areas.map(a => { const tot = keys.reduce((s, k) => s + ((grid[a] || {})[k] || 0), 0); return '<tr><th class="hm-a">' + esc(a) + '</th>' + keys.map((k, i) => { const v = (grid[a] || {})[k] || 0; return '<td style="background:' + col(v) + '"' + (v / mx > .5 ? ' class="dk"' : '') + ' data-tip="<b>' + esc(a) + '</b> · W' + ws[i].w + '<br>' + fm3(v) + '">' + (v ? f0(v) : '') + '</td>'; }).join('') + '<td class="tot hm-s">' + (tot ? f0(tot) : '–') + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="hm-leg"><span><i style="background:#F1F4F8"></i>0</span><span><i style="background:#F6D6AE"></i>rendah</span><span><i style="background:#E9A55A"></i></span><span><i style="background:#C26A00"></i></span><span><i style="background:#8A4500"></i>tertinggi (' + fm3(mx) + ')</span></div>';
  }

  async function hist() {
    if (!V.dari) { V.sampai = todayWIB(); V.dari = V.sampai.slice(0, 4) + '-01-01'; }
    await Grv.cache();
    const M0 = Grv.meta(), opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    shell('gravel',
      '<section class="card fbar" aria-label="Filter Historical Gravel"><div class="filters" id="grvF">' + periodField(V.dari, V.sampai) +
      '<label class="field"><span>Material</span><select class="in" name="mat">' + opt('', 'Semua', !V.mat) + (M0.material.length ? M0.material : ['LPA', 'LPC']).map(m => opt(m, m, V.mat === m)).join('') + '</select></label>' +
      '<label class="field"><span>Area stock</span><select class="in" name="area">' + opt('', 'Semua area', !V.area) + M0.area.map(a => opt(a, a, V.area === a)).join('') + '</select></label>' +
      '<label class="field"><span>Sumber pakai</span><select class="in" name="sumber">' + opt('', 'Semua', !V.sumber) + opt('VS', 'Via stock', V.sumber === 'VS') + opt('LH', 'Langsung hampar', V.sumber === 'LH') + '</select></label>' +
      '<div class="field fb-keep"><span>&nbsp;</span><button type="button" class="btn btn-sec" id="grvX">' + ic('download', 's16') + ' Unduh Excel</button></div></div></section>' +
      '<div id="grvBody" class="stack"><div class="card"><div class="sk" style="height:180px"></div></div></div>');
    setDeskSub('Supply, penggunaan, langsir & sisa stock gravel per area · week Senin–Minggu (Week 1 = minggu berisi 1 Jan)');
    $('#grvF').addEventListener('change', e => { const n = e.target.name; if (!n) return; V[n] = e.target.value; V.lim = 30; clearTimeout(V.lt); V.lt = setTimeout(draw, 0); });
    $('#grvX').onclick = ekspor;
    if (Grv.d && Grv.d.rows) draw();
    try { await Grv.load(); if (App.route === 'gravel') draw(); }
    catch (e) { if (App.route !== 'gravel') return; if (!(Grv.d && Grv.d.rows)) $('#grvBody').innerHTML = '<div class="banner ' + (e.code === 'NET' ? 'warn' : 'err') + '">' + ic(e.code === 'NET' ? 'wifioff' : 'alert') + '<span>' + esc(e.code === 'NET' ? 'Offline dan data gravel belum pernah dimuat di perangkat ini.' : e.message) + '</span></div>'; }
  }

  function draw() {
    const body = $('#grvBody'); if (!body || !Grv.d || !Grv.d.rows) return;
    const M0 = Grv.meta(), rows = M0.rows, f = { mat: V.mat, area: V.area, sumber: V.sumber }, menipis = M0.menipis || 500;
    const H = hitung(rows, V.dari, V.sampai, f);
    const kpi = (icn, col, lab, val, sub) => '<div class="kpi-air"><span class="lab">' + tile(icn, col, 'soft', 'sm') + lab + '</span><b class="num">' + val + '</b><span class="cap">' + sub + '</span></div>';
    const st = status(H.sisa, menipis), pctLH = H.pakai ? H.lh / H.pakai : 0;
    const delta = H.wkSebelum ? (H.wkAkhir - H.wkSebelum) / H.wkSebelum : null;
    // stock per area × material
    const areas = M0.area.slice(); Object.keys(H.area).forEach(k => { const a = k.split('|')[0]; if (areas.indexOf(a) < 0) areas.push(a); });
    const mats = M0.material.length ? M0.material : ['LPA', 'LPC'];
    const stk = [];
    areas.forEach(a => mats.forEach(m => { if ((V.area && a !== V.area) || (V.mat && m !== V.mat)) return; const x = H.area[a + '|' + m]; if (!x) return; const sisa = x.awal + x.supply + x.lh - (x.pakai) - x.langsirK + x.adj; if (Math.abs(x.awal) + x.supply + x.lh + x.pakai + x.langsirK + Math.abs(x.adj) + Math.abs(sisa) < 0.01) return; stk.push({ a, m, x, sisa, est: x.keluar4 > 0 ? sisa / (x.keluar4 / 4) : null }); }));
    const T = stk.reduce((t, s) => { ['awal', 'supply', 'lh', 'pakai', 'langsirK', 'adj'].forEach(k => { t[k] += s.x[k]; }); t.sisa += s.sisa; return t; }, { awal: 0, supply: 0, lh: 0, pakai: 0, langsirK: 0, adj: 0, sisa: 0 });
    const katTot = KAT.reduce((s, k) => s + (H.kat[k].LPA || 0) + (H.kat[k].LPC || 0), 0);
    const topKm = Object.keys(H.km).map(k => ({ k: +k, LPA: H.km[k].LPA || 0, LPC: H.km[k].LPC || 0 })).map(x => Object.assign(x, { t: x.LPA + x.LPC })).sort((a, b) => b.t - a.t).slice(0, 10);
    const titik = Object.keys(M0.titik).map(t => ({ t, k: M0.titik[t], LPA: (H.titik[t] || {}).LPA || 0, LPC: (H.titik[t] || {}).LPC || 0 }));
    const recs = rows.filter(r => r[G.e] >= V.dari && r[G.e] <= V.sampai && (!V.mat || r[G.mat] === V.mat) && (!V.area || r[G.area] === V.area)).slice().reverse();
    const off = !navigator.onLine ? '<div class="banner warn">' + ic('wifioff') + '<span>Offline — menampilkan data gravel terakhir yang tersimpan di perangkat.</span></div>' : '';
    body.innerHTML = off +
      '<section class="kpi-air-row">' +
      kpi('layers', 'navy', 'Stock awal', fm3(H.awal), 'sisa s/d ' + fTgl(Wk.s(new Date(Wk.d(V.dari) - 864e5)))) +
      kpi('truck', 'blue', 'Supply masuk', fm3(H.supply + H.lh), 'incl. langsung hampar ' + f0(H.lh) + ' · langsir masuk ' + f0(H.langsirM)) +
      kpi('gravel', 'orange', 'Penggunaan', fm3(H.pakai), (H.supply + H.lh ? Math.round(H.pakai / (H.supply + H.lh) * 100) + '% dari supply · ' : '') + 'incl. langsung hampar') +
      kpi('refresh', 'purple', 'Langsir keluar', fm3(H.langsirK), 'pindah antar stock') +
      kpi('pencil', 'navy', 'Adjust (±)', (H.adj > 0 ? '+' : '') + fm3(H.adj), 'koreksi stok') +
      kpi('check', st[1] === 'p-ok' ? 'green' : st[1] === 'p-warn' ? 'orange' : 'red', 'Sisa stock', fm3(H.sisa), '<span class="pill ' + st[1] + '">' + st[0] + '</span> s/d ' + fTgl(V.sampai)) +
      '</section><section class="kpi-air-row">' +
      kpi('layers', (H.matSisa.LPA || 0) <= 1 ? 'red' : 'navy', 'Sisa LPA', fm3(H.matSisa.LPA || 0), status(H.matSisa.LPA || 0, menipis)[0] + (V.area ? ' · ' + esc(V.area) : '')) +
      kpi('layers', (H.matSisa.LPC || 0) <= 1 ? 'red' : 'navy', 'Sisa LPC', fm3(H.matSisa.LPC || 0), status(H.matSisa.LPC || 0, menipis)[0] + (V.area ? ' · ' + esc(V.area) : '')) +
      kpi('trend', 'purple', 'Rata² keluar / week', fm3(H.avg4), '4 week s/d W' + H.wEnd.w + ' · pakai via stock') +
      kpi('clock', H.estWeek !== null && H.estWeek < 2 ? 'red' : 'green', 'Estimasi stok cukup', H.estWeek === null ? '—' : fNum(H.estWeek, 1) + ' week', H.estWeek === null ? 'belum ada pemakaian 4 week terakhir' : 'perkiraan kasar dari rata² 4 week') +
      kpi('chart', 'orange', 'Pakai week akhir', fm3(H.wkAkhir), 'W' + H.wEnd.w + (delta === null ? '' : ' · ' + (delta >= 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(delta * 100)) + '% vs W' + H.wPrev.w)) +
      kpi('flag', 'blue', 'Transaksi', fNum(H.n), 'langsung hampar ' + Math.round(pctLH * 100) + '% dari penggunaan') +
      '</section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Tren mingguan</h2><span class="cap">m³ per week</span></div>' +
      '<div class="air-leg"><span><i style="background:' + NAVY + '"></i>Supply (incl. langsung hampar)</span><span><i style="background:' + ORANGE + '"></i>Penggunaan</span></div><div class="air-chart">' + chartWeeks(H) + '</div></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Sisa stock akhir week</h2><span class="cap">' + esc((V.area || 'semua area') + ' · ' + (V.mat || 'semua material')) + '</span></div><div class="air-chart">' + chartSisa(rows, H, f) + '</div></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Rekap penggunaan per kategori</h2><span class="cap">Segmen jalan = zona HARPA</span></div><div class="tbl-wrap"><table class="tbl air-tbl"><thead><tr><th>Kategori</th><th class="r">LPA</th><th class="r">LPC</th><th class="r">Total</th><th>Porsi</th><th class="r">dr. Langsung Hampar</th></tr></thead><tbody>' +
      KAT.map(k => { const x = H.kat[k], t = (x.LPA || 0) + (x.LPC || 0); return '<tr' + (t ? '' : ' class="dim"') + '><td>' + tile(KAT_IC[k] || 'pin', ['SHR', 'UHR', 'LNR', 'BYPASS'].indexOf(k) >= 0 ? 'navy' : 'orange', 'soft', 'sm') + ' <b>' + esc(k) + '</b>' + (['SHR', 'UHR', 'LNR', 'BYPASS'].indexOf(k) >= 0 ? ' <span class="cap">' + (zoneRanges(V.sampai)[k] || '—') + '</span>' : '') + '</td><td class="r num">' + f0(x.LPA || 0) + '</td><td class="r num">' + f0(x.LPC || 0) + '</td><td class="r num"><b>' + f0(t) + '</b></td><td><div class="sr-bar"><i style="width:' + (katTot ? t / katTot * 100 : 0) + '%;background:' + ORANGE + '"></i></div><span class="num cap">' + (katTot ? fNum(t / katTot * 100, 1) : 0) + '%</span></td><td class="r num">' + f0(x.lh) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td><b>Σ Penggunaan lapangan</b></td><td class="r num">' + f0(KAT.reduce((s, k) => s + (H.kat[k].LPA || 0), 0)) + '</td><td class="r num">' + f0(KAT.reduce((s, k) => s + (H.kat[k].LPC || 0), 0)) + '</td><td class="r num"><b>' + f0(katTot) + '</b></td><td></td><td class="r num">' + f0(KAT.reduce((s, k) => s + H.kat[k].lh, 0)) + '</td></tr>' +
      '<tr><td>Langsir keluar (antar stock)</td><td colspan="2"></td><td class="r num">' + f0(H.langsirK) + '</td><td colspan="2" class="cap">bukan pemakaian lapangan</td></tr>' +
      '<tr><td>Adjust (koreksi, ±)</td><td colspan="2"></td><td class="r num">' + f0(H.adj) + '</td><td colspan="2"></td></tr></tbody></table></div></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Stock & sisa stock per area</h2><span class="cap">Status: Habis ≤ 1 m³ · Menipis &lt; ' + f0(menipis) + ' m³</span></div><div class="tbl-wrap"><table class="tbl air-tbl grv-stk"><thead><tr><th>Area</th><th>Mat.</th><th class="r">Stock awal</th><th class="r">Supply (+langsir masuk)</th><th class="r">Langsung hampar</th><th class="r">Penggunaan</th><th class="r">Langsir keluar</th><th class="r">Adjust</th><th class="r">Sisa</th><th>Status</th><th class="r">Est. cukup</th></tr></thead><tbody>' +
      stk.map(s => { const z = status(s.sisa, menipis); return '<tr><td><b>' + esc(s.a) + '</b></td><td>' + esc(s.m) + '</td><td class="r num">' + fNum(s.x.awal, 0) + '</td><td class="r num">' + fNum(s.x.supply, 0) + '</td><td class="r num">' + fNum(s.x.lh, 0) + '</td><td class="r num">' + fNum(s.x.pakai, 0) + '</td><td class="r num">' + fNum(s.x.langsirK, 0) + '</td><td class="r num">' + fNum(s.x.adj, 0) + '</td><td class="r num"><b>' + fNum(s.sisa, 1) + '</b></td><td><span class="pill ' + z[1] + '">' + z[0] + '</span></td><td class="r num">' + (s.est === null || s.sisa <= 1 ? '–' : fNum(s.est, 1) + ' wk') + '</td></tr>'; }).join('') +
      '<tr class="tot"><td colspan="2"><b>Σ Total</b></td><td class="r num">' + fNum(T.awal, 0) + '</td><td class="r num">' + fNum(T.supply, 0) + '</td><td class="r num">' + fNum(T.lh, 0) + '</td><td class="r num">' + fNum(T.pakai, 0) + '</td><td class="r num">' + fNum(T.langsirK, 0) + '</td><td class="r num">' + fNum(T.adj, 0) + '</td><td class="r num"><b>' + fNum(T.sisa, 1) + '</b></td><td colspan="2"></td></tr></tbody></table></div>' +
      '<p class="cap" style="margin:8px 0 0">Sisa = stock awal + supply + langsung hampar − penggunaan − langsir keluar + adjust. Est. cukup = sisa ÷ rata² keluar 4 week terakhir (perkiraan kasar, sensitif terhadap week yang belum diinput).</p></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Heat Map penggunaan per area stock</h2><span class="cap">' + (ws => 'W' + ws[0].w + (ws[0].y !== ws[ws.length - 1].y ? ' ' + ws[0].y : '') + ' – W' + ws[ws.length - 1].w + ' · ' + ws.length + ' week · m³')(heatWeeks(V.dari, V.sampai)) + '</span></div>' + heat(H, rows, V.dari, V.sampai, f) + '</section>' +
      '<section class="charts2 eq"><article class="card"><div class="card-h"><h2 class="t-md">Top 10 Km jalan</h2><span class="cap">Penggunaan periode</span></div><div class="tbl-wrap"><table class="tbl air-tbl"><thead><tr><th>#</th><th>Km</th><th>Zona</th><th class="r">LPA</th><th class="r">LPC</th><th class="r">Total</th></tr></thead><tbody>' +
      (topKm.length ? topKm.map((x, i) => '<tr><td>' + (i + 1) + '</td><td class="num"><b>Km ' + x.k + '</b></td><td>' + zonePill(x.k * 1000 + 1) + '</td><td class="r num">' + f0(x.LPA) + '</td><td class="r num">' + f0(x.LPC) + '</td><td class="r num"><b>' + f0(x.t) + '</b></td></tr>').join('') : '<tr><td colspan="6" class="cap">Belum ada penggunaan di jalan.</td></tr>') + '</tbody></table></div></article>' +
      '<article class="card"><div class="card-h"><h2 class="t-md">Titik di luar jalan</h2><span class="cap">Kategori dari Master</span></div><div class="tbl-wrap"><table class="tbl air-tbl"><thead><tr><th>Titik</th><th>Kategori</th><th class="r">LPA</th><th class="r">LPC</th><th class="r">Total</th></tr></thead><tbody>' +
      titik.map(x => '<tr' + (x.LPA + x.LPC ? '' : ' class="dim"') + '><td><b>' + esc(x.t) + '</b></td><td>' + esc(x.k) + '</td><td class="r num">' + f0(x.LPA) + '</td><td class="r num">' + f0(x.LPC) + '</td><td class="r num"><b>' + f0(x.LPA + x.LPC) + '</b></td></tr>').join('') + '</tbody></table></div></article></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Transaksi</h2><span class="cap">' + fNum(recs.length) + ' transaksi · terbaru dulu</span></div><div id="grvRecs">' +
      recs.slice(0, V.lim).map(r => {
        const lok = pakai(r) ? (r[G.lok] === 'K' ? 'STA ' + staR(Math.round(+r[G.km] * 1000), Math.round(+r[G.km] * 1000)) + ' · ' + (zoneOf(Math.round(+r[G.km] * 1000), r[G.tgl]) || '') : r[G.lok] === 'T' ? r[G.titik] : 'tanpa keterangan') : r[G.jenis].indexOf('Langsir') === 0 ? (r[G.jenis] === 'Langsir Keluar' ? '→ ' : '← ') + r[G.tuj] : '';
        const cls = { Penggunaan: 'p-warn', 'Langsung Hampar': 'p-ok', Supply: 'p-info', 'Stock Awal': 'p-info', Adjust: 'p-lock', 'Langsir Keluar': 'p-lock', 'Langsir Masuk': 'p-lock' }[r[G.jenis]] || 'p-lock';
        const bisa = (canEdit(r) && r[G.user] !== 'impor-excel') || App.rc === 'ADM';
        return '<div class="air-rec"><div class="ar-m"><b>' + fTgl(r[G.tgl]) + ' · ' + esc(r[G.area]) + ' · ' + esc(r[G.mat]) + '</b><span class="cap"><span class="pill ' + cls + '">' + esc(r[G.jenis]) + '</span> ' + esc(lok) + ' · ' + (r[G.user] === 'impor-excel' ? 'impor Excel' : esc(nameOf(r[G.user]))) + (r[G.u] > r[G.ts] + 60000 ? ' · diubah' : '') + '</span>' + (r[G.cat] ? '<span class="cap ar-cat">' + esc(r[G.cat]) + '</span>' : '') + '</div>' +
          '<div class="ar-v"><b class="num">' + (r[G.jenis] === 'Adjust' && r[G.vol] > 0 ? '+' : '') + fNum(r[G.vol], 1) + ' m³</b></div>' +
          (bisa ? '<div class="ar-a"><button type="button" class="btn btn-sm btn-sec" data-ed="' + esc(r[G.id]) + '">' + ic('pencil', 's16') + ' Ubah</button><button type="button" class="btn btn-sm btn-ghost" data-cx="' + esc(r[G.id]) + '">Batalkan</button></div>' : '') + '</div>';
      }).join('') + (!recs.length ? '<p class="cap">Tidak ada transaksi pada periode & filter ini.</p>' : '') + '</div>' +
      (recs.length > V.lim ? '<button class="btn btn-sm btn-ghost btn-block" id="grvMore" style="margin-top:8px">Tampilkan ' + Math.min(30, recs.length - V.lim) + ' lagi</button>' : '') + '</section>';
    { const hs = body.querySelector('.grv-hm-scroll'); if (hs) hs.scrollLeft = hs.scrollWidth; } // V1.4: tampilkan week terbaru lebih dulu
    body.onclick = e => {
      if (e.target.closest('#grvMore')) { V.lim += 30; draw(); return; }
      const ed = e.target.closest('[data-ed]'), cx = e.target.closest('[data-cx]');
      if (ed) ubah(rows.find(r => r[G.id] === ed.dataset.ed));
      if (cx) batal(rows.find(r => r[G.id] === cx.dataset.cx));
    };
    V.last = { H, stk, recs };
  }

  function ubah(r) {
    if (!r) return;
    const M0 = Grv.meta(), isP = pakai(r), opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    const km = r[G.lok] === 'K' ? Math.floor(+r[G.km]) : '', mm = r[G.lok] === 'K' ? Math.round((+r[G.km] - Math.floor(+r[G.km])) * 1000) : '';
    const el = openSheet('<h2 class="h-sm">Ubah transaksi gravel</h2><p class="b-md muted" style="margin:4px 0 12px">' + esc(r[G.jenis]) + ' · ' + esc(r[G.area]) + ' · ' + esc(r[G.mat]) + ' · ' + fTgl(r[G.tgl]) + (r[G.pas] ? ' · pasangan langsir ikut berubah' : '') + '</p><form id="geF" class="stack sm" novalidate>' +
      '<label class="field"><span>Volume (m³)' + (r[G.jenis] === 'Adjust' ? ' · minus = kurangi' : '') + '</span><input class="in num" name="vol" inputmode="decimal" value="' + esc(Math.round(r[G.vol] * 1000) / 1000) + '"></label>' +
      (isP ? '<label class="field"><span>Lokasi pakai</span><select class="in" name="lokasi">' + opt('K', 'Km jalan', r[G.lok] !== 'T') + opt('T', 'Titik di luar jalan', r[G.lok] === 'T') + '</select></label>' +
        '<div class="grid2 tight" id="geK"><label class="field"><span>Km</span><input class="in num" name="km" inputmode="numeric" value="' + esc(km) + '"></label><label class="field"><span>Meter</span><input class="in num" name="m" inputmode="numeric" value="' + esc(mm) + '"></label></div>' +
        '<label class="field" id="geT"><span>Titik</span><select class="in" name="titik">' + Object.keys(M0.titik).map(t => opt(t, t, r[G.titik] === t)).join('') + '</select></label>' : '') +
      '<label class="field"><span>Catatan</span><input class="in" name="catatan" maxlength="200" value="' + esc(r[G.cat] || '') + '"></label><div id="geErr"></div>' +
      '<button class="btn btn-primary btn-block">Simpan perubahan</button></form>', { label: 'Ubah transaksi gravel' });
    const f = el.querySelector('#geF');
    const vis = () => { if (!isP) return; el.querySelector('#geK').hidden = f.lokasi.value !== 'K'; el.querySelector('#geT').hidden = f.lokasi.value !== 'T'; };
    vis(); if (isP) f.lokasi.onchange = vis;
    f.onsubmit = async e => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
      const d = { id: r[G.id], vol: f.vol.value.replace(',', '.'), catatan: f.catatan.value.trim() };
      if (isP) { d.lokasi = f.lokasi.value; d.km = (parseInt(f.km.value, 10) || 0) + (parseInt(f.m.value, 10) || 0) / 1000; d.titik = f.titik.value; }
      try { await api('gravel.update', d); closeSheet(); toast('Transaksi gravel diperbarui.', 'ok'); await Grv.load(true); draw(); }
      catch (x) { b.disabled = false; el.querySelector('#geErr').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(x.fields ? Object.values(x.fields).join(' ') : x.message) + '</span></div>'; }
    };
  }
  function batal(r) {
    if (!r) return;
    const el = openSheet('<h2 class="h-sm">Batalkan transaksi gravel?</h2><p class="b-md muted" style="margin:4px 0 12px">' + esc(r[G.jenis]) + ' · ' + esc(r[G.area]) + ' · ' + fNum(r[G.vol], 1) + ' m³ · ' + fTgl(r[G.tgl]) + (r[G.pas] ? '. Pasangan langsir di area tujuan ikut dibatalkan.' : '.') + ' Data tidak dihapus, hanya ditandai dibatalkan.</p>' +
      '<label class="field"><span>Alasan <b class="req">*</b></span><input class="in" id="gcA" maxlength="120" placeholder="mis. salah area / salah volume"></label><div id="gcE"></div>' +
      '<div class="grid2" style="margin-top:12px"><button class="btn btn-sec" data-a="no">Kembali</button><button class="btn btn-danger" data-a="ok">Batalkan transaksi</button></div>', { label: 'Batalkan transaksi gravel' });
    el.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'no') { closeSheet(); return; }
      const al = el.querySelector('#gcA').value.trim(); if (al.length < 3) { el.querySelector('#gcE').innerHTML = '<div class="ferr">Tuliskan alasan pembatalan.</div>'; return; }
      a.disabled = true;
      try { await api('gravel.update', { id: r[G.id], batal: true, alasan: al }); closeSheet(); toast('Transaksi gravel dibatalkan.', 'ok'); await Grv.load(true); draw(); }
      catch (x) { a.disabled = false; el.querySelector('#gcE').innerHTML = '<div class="ferr">' + esc(x.message) + '</div>'; }
    };
  }
  async function ekspor() {
    const L = V.last; if (!L) { toast('Data belum dimuat.', 'warn'); return; }
    const tx = L.recs.slice().reverse().map(r => ({ 'Tanggal': r[G.tgl], 'Week': wkOf(r), 'Area Stock': r[G.area], 'Material': r[G.mat], 'Jenis': r[G.jenis], 'Volume (m³)': r[G.vol],
      'Kategori': pakai(r) ? Grv.kat(r) : '', 'Km': r[G.lok] === 'K' ? +r[G.km] : '', 'Titik': r[G.titik] || '', 'Tujuan/Asal Langsir': r[G.tuj] || '', 'Catatan': r[G.cat] || '', 'Diinput oleh': r[G.user] === 'impor-excel' ? 'impor Excel' : nameOf(r[G.user]), 'ID': r[G.id] }));
    const st = L.stk.map(s => ({ 'Area': s.a, 'Material': s.m, 'Stock Awal': Math.round(s.x.awal * 100) / 100, 'Supply (+Langsir Masuk)': Math.round(s.x.supply * 100) / 100, 'Langsung Hampar': Math.round(s.x.lh * 100) / 100,
      'Penggunaan': Math.round(s.x.pakai * 100) / 100, 'Langsir Keluar': Math.round(s.x.langsirK * 100) / 100, 'Adjust': Math.round(s.x.adj * 100) / 100, 'Sisa Stock': Math.round(s.sisa * 100) / 100 }));
    const kt = KAT.map(k => ({ 'Kategori': k, 'LPA': Math.round((L.H.kat[k].LPA || 0) * 100) / 100, 'LPC': Math.round((L.H.kat[k].LPC || 0) * 100) / 100, 'Total': Math.round(((L.H.kat[k].LPA || 0) + (L.H.kat[k].LPC || 0)) * 100) / 100, 'dr. Langsung Hampar': Math.round(L.H.kat[k].lh * 100) / 100 }));
    const name = 'Gravel_Supply_Usage_' + V.dari + '_sd_' + V.sampai;
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tx.length ? tx : [{ Info: 'Tidak ada transaksi' }]), 'Transaksi');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(st.length ? st : [{ Info: '-' }]), 'Stock per Area');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kt), 'Rekap Kategori');
      XLSX.writeFile(wb, name + '.xlsx');
    } catch (e) {
      if (!tx.length) return;
      const keys = Object.keys(tx[0]);
      const csv = '﻿' + [keys.join(';')].concat(tx.map(o => keys.map(k => '"' + String(o[k]).replace(/"/g, '""') + '"').join(';'))).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name + '.csv'; a.click();
    }
  }

  // ------------------------------------------------------------ ringkasan Dashboard
  async function dashSection(el, dari, sampai) {
    if (!el) return;
    try { await Grv.load(); } catch (e) { if (!(Grv.d && Grv.d.rows)) { el.innerHTML = '<p class="cap" style="margin:0">Data gravel belum bisa dimuat: ' + esc(e.message) + '</p>'; return; } }
    if (!el.isConnected) return;
    const M0 = Grv.meta(), H = hitung(M0.rows, dari, sampai, {}), menipis = M0.menipis || 500;
    const per = []; Object.keys(H.area).forEach(k => { const x = H.area[k], s = x.awal + x.supply + x.lh - x.pakai - x.langsirK + x.adj; if (Math.abs(s) > 0.5 || x.pakai) per.push({ k: k.replace('|', ' · '), s }); });
    per.sort((a, b) => b.s - a.s);
    const mx = Math.max.apply(null, per.map(p => Math.abs(p.s)).concat([1]));
    el.innerHTML = '<div class="kpi-air-row mini">' +
      '<div class="kpi-air"><span class="lab">Sisa stock</span><b class="num">' + fm3(H.sisa) + '</b><span class="cap">LPA ' + f0(H.matSisa.LPA || 0) + ' · LPC ' + f0(H.matSisa.LPC || 0) + '</span></div>' +
      '<div class="kpi-air"><span class="lab">Penggunaan</span><b class="num">' + fm3(H.pakai) + '</b><span class="cap">' + fTgl(dari).replace(/ \d{4}$/, '') + ' – ' + fTgl(sampai) + '</span></div>' +
      '<div class="kpi-air"><span class="lab">Supply masuk</span><b class="num">' + fm3(H.supply + H.lh) + '</b><span class="cap">langsir keluar ' + f0(H.langsirK) + '</span></div>' +
      '<div class="kpi-air"><span class="lab">Estimasi stok cukup</span><b class="num">' + (H.estWeek === null ? '—' : fNum(H.estWeek, 1) + ' week') + '</b><span class="cap">rata² keluar ' + f0(H.avg4) + ' m³/week</span></div></div>' +
      '<h3 class="l-md" style="margin:4px 0 8px">Sisa stock per area (s/d ' + fTgl(sampai) + ')</h3><div class="hbars grv">' +
      per.map(p => { const z = status(p.s, menipis); return '<div class="hb" data-tip="<b>' + esc(p.k) + '</b><br>Sisa ' + fm3(p.s) + ' · ' + z[0] + '"><span class="hb-l">' + esc(p.k) + '</span><span class="hb-t"><i style="width:' + Math.max(1, Math.abs(p.s) / mx * 100) + '%;background:' + (z[0] === 'Tersedia' ? NAVY : z[0] === 'Menipis' ? ORANGE : RED) + '"></i></span><b class="num">' + f0(p.s) + '</b></div>'; }).join('') + '</div>' +
      '<p class="cap" style="margin:8px 0 0">Biru = tersedia · oranye = menipis (&lt; ' + f0(menipis) + ' m³) · merah = habis.</p>';
  }

  async function queue() {
    const l = await GravelBox.list();
    if (!l.length) { toast('Antrean gravel kosong — semua sudah terkirim.', 'ok'); return; }
    const el = openSheet('<h2 class="h-sm" style="margin-bottom:12px">Antrean transaksi gravel</h2><div class="stack sm">' + l.map(it =>
      '<div class="sub"><div class="row between"><b>' + fTgl(it.payload.tanggal) + ' · ' + esc(it.payload.jenis) + ' · ' + esc(it.payload.area) + ' ' + esc(it.payload.material) + '</b>' + (it.status === 'error' ? '<span class="pill p-err">Gagal</span>' : '<span class="pill p-warn">Menunggu kirim</span>') + '</div>' +
      '<div class="b-md muted">' + it.payload.items.length + ' baris · ' + fNum(it.payload.items.reduce((s, x) => s + Math.abs(+x.vol), 0), 1) + ' m³' + (it.user && it.user !== me() ? ' · milik ' + esc(it.user) : '') + '</div>' +
      (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') + (it.status === 'error' ? '<div class="row end"><button class="btn btn-sm btn-danger" data-drop="' + it.k + '">Hapus</button></div>' : '') + '</div>').join('') + '</div>' +
      '<button class="btn btn-primary btn-block" style="margin-top:16px" data-retry>' + ic('upload') + ' Kirim sekarang</button>', { label: 'Antrean gravel' });
    el.onclick = async e => {
      const drop = e.target.closest('[data-drop]');
      if (e.target.closest('[data-retry]')) { closeSheet(); GravelBox.kick(); }
      if (drop && await confirmSheet('Hapus dari antrean?', 'Transaksi gravel ini tidak akan dikirim.', 'Hapus', true)) { await GravelBox.save((await GravelBox.list()).filter(x => x.k !== drop.dataset.drop)); queue(); }
    };
  }

  window.Grv = Grv; window.GravelBox = GravelBox;
  window.GravelUI = { input, hist, dashSection, queue, hitung, reset() { V.dari = ''; V.mat = ''; V.area = ''; V.sumber = ''; } };
  if (document.readyState !== 'loading') GravelBox.kick(); else document.addEventListener('DOMContentLoaded', () => GravelBox.kick());
})();
