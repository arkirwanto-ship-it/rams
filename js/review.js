/* HARPA (dulu RAMS) — review.js (dimuat untuk Unit Head, Section Head & Admin): dataset lokal, Dashboard, Rekap, Pengaturan (admin).
   Semua filter, grafik, pencarian, dan paging dihitung di perangkat → instan tanpa panggilan server. */
'use strict';

// Warna seri kategori: urutan tetap (tervalidasi CVD: biru, oranye, ungu, hijau)
const CAT_COLORS = ['#1E6FD9', '#C26A00', '#7A4FB5', '#2E8B3E'];

const Review = (() => {
  // ============================================================ dataset lokal
  let D = null; // { rev, from, rows, idx: Map }
  const dsKey = () => 'ds:' + (Session.get() || { user: {} }).user.username;
  const persist = debounce(() => { if (D) IDB.set(dsKey(), { rev: D.rev, from: D.from, rows: D.rows }); }, 800);
  async function ensure() {
    if (D) return D;
    const c = await IDB.get(dsKey());
    D = c && c.rows ? c : { rev: '', from: '', rows: [] };
    reindex();
    return D;
  }
  function reindex() { D.idx = new Map(); D.rows.forEach((r, i) => D.idx.set(r[DS.id], i)); }
  async function dsMeta() { await ensure(); return D.rows.length ? { rev: D.rev, since: Math.max.apply(null, D.rows.map(r => r[DS.u])) } : {}; }
  async function dsApply(res) {
    await ensure();
    if (!res || res.nm) return false;
    if (res.full) { D.rows = res.rows; }
    else (res.delta || []).forEach(r => { const i = D.idx.get(r[DS.id]); if (i == null) { D.idx.set(r[DS.id], D.rows.length); D.rows.push(r); } else D.rows[i] = r; });
    D.rev = res.rev; D.from = res.from;
    if (res.from) D.rows = D.rows.filter(r => r[DS.tgl] >= res.from);
    reindex(); persist();
    return true;
  }
  function dsUpsert(row) {
    if (!D || !row) return;
    const i = D.idx.get(row[DS.id]);
    if (i == null) { D.idx.set(row[DS.id], D.rows.length); D.rows.push(row); } else D.rows[i] = row;
    persist();
  }
  function hasDs() { return !!(D && D.rows.length); }
  /** V1.4.3: hapus dataset rekap dari perangkat (izin Dashboard akun ditutup). */
  async function hapus() { D = null; Object.keys(arsip).forEach(k => delete arsip[k]); try { await IDB.set(dsKey(), null); } catch (e) { /* abaikan */ } }
  function reset() { D = null; Cache.users = null; Cache.audit = null; }
  // V1.3: area = mode "Area di luar jalan" (laporan tanpa STA); mode Km tidak memuat laporan area
  function kmHistory(km, n, dari, sampai, area, unit) {
    const na = normArea(area), nu = unitKey(unit);
    const hits = D.rows.filter(r => {
      if (r[DS.st] !== 'Aktif' || r[DS.kat] === LAP_BD) return false;
      if ((dari && r[DS.tgl] < dari) || (sampai && r[DS.tgl] > sampai)) return false;
      if (nu) return unitsOf(r[DS.unit]).indexOf(nu) >= 0; // V1.4: mode unit
      if (na) return normArea(r[DS.lok]) === na;
      if (r[DS.lok]) return false;
      return kmList(r[DS.min], r[DS.max], r[DS.tgl]).indexOf(km) >= 0; // V1.4.1: Km yang dilewati bypass tidak ikut
    });
    hits.sort((a, b) => a[DS.tgl] < b[DS.tgl] ? 1 : a[DS.tgl] > b[DS.tgl] ? -1 : b[DS.ts] - a[DS.ts]);
    const out = { km: na || nu ? null : km, area: na, unit: nu, total: hits.length, dari: dari || '', sampai: sampai || '', rows: hits.slice(0, dari || sampai ? 300 : n), t: Date.now() };
    if (nu) out.ringkas = ringkasUnit(hits);
    return out;
  }
  /** V1.4: No. unit yang pernah muncul di laporan harian (untuk pilihan Per unit di Historical Maintenance). */
  function unitList() { const o = {}; (D ? D.rows : []).forEach(r => { if (r[DS.kat] !== LAP_BD) unitsOf(r[DS.unit]).forEach(u => { o[u] = 1; }); }); return Object.keys(o); }
  /** Area di luar jalan yang pernah dipakai laporan harian (untuk pilihan di Historical Maintenance). */
  function areaList() { const o = {}; (D ? D.rows : []).forEach(r => { if (r[DS.lok] && r[DS.kat] !== LAP_BD && r[DS.st] === 'Aktif') o[String(r[DS.lok]).replace(/\s+/g, ' ').trim()] = 1; }); return Object.keys(o).sort(); }
  async function syncNow(manual) {
    try {
      const res = await api('ds.sync', await dsMeta());
      const changed = await dsApply(res);
      if (manual) toast(changed ? 'Data diperbarui.' : 'Data sudah terbaru.');
      return changed;
    } catch (e) { if (manual) toast(e.message, 'err'); if (e.code === 'FORBIDDEN') refreshBoot(); return false; } // V1.4.3: izin baru saja ditutup Admin
  }
  // Sinkron berkala selama tab aktif (adaptif: 60 dtk, berhenti saat tab tersembunyi)
  setInterval(async () => {
    if (document.visibilityState !== 'visible' || !Session.get() || ['dash', 'rekap', 'km'].indexOf(App.route) < 0) return;
    if (await syncNow(false)) { if (App.route === 'dash') renderDashBody(); if (App.route === 'rekap') renderRekapBody(); }
  }, 60000);

  // ============================================================ arsip (di luar jendela cache)
  const arsip = {};
  async function rowsFor(dari, sampai) {
    await ensure();
    let rows = D.rows;
    if (D.from && dari && dari < D.from) {
      const k = dari + '|' + sampai;
      if (!arsip[k]) {
        toast('Mengambil data arsip sebelum ' + fTgl(D.from) + '...', 'info', 2500);
        arsip[k] = api('rekap.arsip', { dari, sampai: D.from > sampai ? sampai : D.from }, { timeout: 120000 }).catch(e => { delete arsip[k]; throw e; });
      }
      const a = await arsip[k];
      if (a.terpotong) toast('Arsip dibatasi ' + fNum(a.rows.length) + ' baris pertama. Persempit rentang tanggal.', 'warn', 6000);
      const seen = new Set(rows.map(r => r[DS.id]));
      rows = rows.concat(a.rows.filter(r => !seen.has(r[DS.id])));
    }
    return rows.filter(r => (!dari || r[DS.tgl] >= dari) && (!sampai || r[DS.tgl] <= sampai));
  }

  // ============================================================ util UI
  const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
  function head(title, sub) {
    // V1.0: judul ada di header atas (laptop) / topbar (HP); di sini hanya keterangan & tombol perbarui
    return '<div class="page-head"><div><p class="b-md muted" id="pSub" style="margin:0">' + (sub || '') + '</p>' + '</div>' +
      '<div class="row no-print"><span class="cap" id="syncInfo"></span><button class="btn btn-sm btn-sec" id="dsRef">' + ic('refresh', 's16') + ' Perbarui</button></div></div>';
  }
  function bindRef(after) {
    const b = $('#dsRef'); if (!b) return;
    b.onclick = async () => { b.disabled = true; b.innerHTML = ic('refresh', 'spin s16') + ' Memperbarui'; await syncNow(true); b.disabled = false; b.innerHTML = ic('refresh', 's16') + ' Perbarui'; after(); };
  }
  let tipEl = null;
  function tip(html, ev) {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); }
    if (!html) { tipEl.style.display = 'none'; return; }
    tipEl.innerHTML = html; tipEl.style.display = 'block';
    const x = Math.min(ev.clientX + 14, innerWidth - tipEl.offsetWidth - 8), y = Math.max(8, ev.clientY - tipEl.offsetHeight - 12);
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  function bindTips(root) {
    root.addEventListener('mousemove', e => { const t = e.target.closest('[data-tip]'); tip(t ? t.dataset.tip : '', e); });
    root.addEventListener('mouseleave', () => tip(''));
  }
  function ticksOf(max) { const n = max / Math.pow(10, Math.floor(Math.log10(max))); return n === 2 ? 4 : 5; }
  function niceMax(v) { if (v <= 5) return 5; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

  // ============================================================ DASHBOARD
  const DF = { dari: '', sampai: '', shift: '', kat: '' };
  async function dash() {
    await ensure();
    if (!DF.dari) [DF.dari, DF.sampai] = periodeAwal('bulan');
    const page = shell('dash', head('Dashboard Road Maintenance', '') +
      '<section class="card fbar no-print" aria-label="Filter Dashboard"><div class="filters">' +
      periodField(DF.dari, DF.sampai, { idDari: 'dDari', idSampai: 'dSampai' }) +
      '<label class="field"><span>Shift</span><select class="in" id="dShift">' + opt('', 'Semua shift', !DF.shift) + M('SHIFT', true).map(s => opt(s.k, s.l, DF.shift === s.k)).join('') + '</select></label>' +
      '<label class="field"><span>Kategori</span><select class="in" id="dKat">' + opt('', 'Semua kategori', !DF.kat) + M('KATEGORI', true).map(s => opt(s.k, s.l, DF.kat === s.k)).join('') + '</select></label>' +
      '</div></section><div id="dBody" class="stack"></div>');
    const upd = () => { DF.dari = $('#dDari').value; DF.sampai = $('#dSampai').value; DF.shift = $('#dShift').value; DF.kat = $('#dKat').value; renderDashBody(); };
    ['dDari', 'dSampai', 'dShift', 'dKat'].forEach(id => $('#' + id).addEventListener('change', upd));
    bindRef(renderDashBody);
    bindTips(page);
    renderDashBody();
    if (!D.rows.length) { $('#dBody').innerHTML = '<div class="card"><div class="sk" style="height:240px"></div></div>'; }
  }
  async function renderDashBody() {
    const body = $('#dBody'); if (!body) return;
    let all;
    try { all = await rowsFor(DF.dari, DF.sampai); } catch (e) { body.innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(e.message) + '</span></div>'; return; }
    if (!body.isConnected) return; // pengguna sudah pindah halaman
    const rows = all.filter(r => r[DS.st] === 'Aktif' && r[DS.kat] !== LAP_BD && (!DF.shift || r[DS.shift] === DF.shift) && (!DF.kat || r[DS.kat] === DF.kat));
    $('#pSub').textContent = 'Periode: ' + fTgl(DF.dari) + ' – ' + fTgl(DF.sampai) + ' · Segmen jalan tambang Km 0–78';
    $('#syncInfo').textContent = D.rows.length ? fNum(D.rows.length) + ' laporan di perangkat' : '';
    // periode pembanding dengan panjang sama
    const days = Math.max(1, Math.round((new Date(DF.sampai) - new Date(DF.dari)) / 86400e3) + 1);
    const pd = new Date(new Date(DF.dari).getTime() - days * 86400e3).toISOString().slice(0, 10), ps = new Date(new Date(DF.dari).getTime() - 86400e3).toISOString().slice(0, 10);
    const prev = D.from && pd >= D.from ? D.rows.filter(r => r[DS.st] === 'Aktif' && r[DS.kat] !== LAP_BD && r[DS.tgl] >= pd && r[DS.tgl] <= ps && (!DF.shift || r[DS.shift] === DF.shift) && (!DF.kat || r[DS.kat] === DF.kat)).length : null;
    const menit = rows.reduce((s, r) => s + r[DS.menit], 0);
    const perJenis = {};
    rows.forEach(r => { const o = kjParse(r[DS.kj]); Object.keys(o).forEach(k => { perJenis[k] = (perJenis[k] || 0) + o[k]; }); });
    const kms = new Array(79).fill(0);
    rows.forEach(r => { if (!r[DS.lok]) kmList(r[DS.min], r[DS.max], r[DS.tgl]).forEach(k => kms[k]++); }); // V1.3: laporan area tidak punya Km
    const luar = {}; rows.forEach(r => { if (r[DS.lok]) { const a = String(r[DS.lok]).replace(/\s+/g, ' ').trim(); luar[a] = (luar[a] || 0) + 1; } });
    const luarK = Object.keys(luar).sort((a, b) => luar[b] - luar[a]);
    const covered = kms.filter(x => x).length;
    const units = new Set(); rows.forEach(r => String(r[DS.unit]).split(',').map(x => x.trim()).filter(Boolean).forEach(u => units.add(u)));
    const tipeOf = {}; M('UNIT', true).forEach(u => { tipeOf[u.k] = u.g; });
    const tipeSet = new Set(Array.from(units).map(u => tipeOf[u]).filter(Boolean));
    const foto = rows.filter(r => r[DS.foto] > 0).length;
    const topJ = Object.keys(perJenis).sort((a, b) => perJenis[b] - perJenis[a]).slice(0, 2).map(k => k + ' ' + Math.round(perJenis[k] / (menit || 1) * 100) + '%').join(' · ');
    const delta = prev == null || !prev ? '' : (rows.length >= prev ? '+' : '') + Math.round((rows.length - prev) / prev * 100) + '% vs periode sebelumnya';
    // Deret harian (mingguan bila > 120 hari) untuk sparkline
    const dayList = []; for (let t = DF.dari; t <= DF.sampai && dayList.length < 400; t = new Date(new Date(t + 'T00:00:00Z').getTime() + 86400e3).toISOString().slice(0, 10)) dayList.push(t);
    const step = dayList.length > 120 ? 7 : 1, nb = Math.ceil(dayList.length / step);
    const bi = t => Math.floor(dayList.indexOf(t) / step);
    const sCount = new Array(nb).fill(0), sMenit = new Array(nb).fill(0), kmSeen = new Array(nb).fill(null).map(() => new Set());
    rows.forEach(r => { const i = bi(r[DS.tgl]); if (i < 0) return; sCount[i]++; sMenit[i] += r[DS.menit]; if (!r[DS.lok]) kmList(r[DS.min], r[DS.max], r[DS.tgl]).forEach(k => kmSeen[i].add(k)); });
    const cum = new Set(), sKm = kmSeen.map(st => { st.forEach(k => cum.add(k)); return cum.size; });
    const prevMenit = D.from && pd >= D.from ? D.rows.filter(r => r[DS.st] === 'Aktif' && r[DS.kat] !== LAP_BD && r[DS.tgl] >= pd && r[DS.tgl] <= ps && (!DF.shift || r[DS.shift] === DF.shift) && (!DF.kat || r[DS.kat] === DF.kat)).reduce((t, r) => t + r[DS.menit], 0) : null;
    const pct = (a, b) => b ? Math.round((a - b) / b * 100) : null;
    const dTot = prev ? pct(rows.length, prev) : null, dMen = prevMenit ? pct(menit, prevMenit) : null;
    const foot = (d, goodUp, sub) => d == null ? '<span>' + sub + '</span>' : '<b class="' + ((d >= 0) === goodUp ? 'up-good' : 'up-bad') + '">' + (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + '%</b><span>' + sub + '</span>';
    const kpi = (icn, color, lab, val, sp, spc, ft, id) => '<article class="card kpi2"' + (id ? ' id="' + id + '"' : '') + '><div class="top">' + tile(icn, color, 'solid', 'lg') + '<div style="min-width:0"><div class="lab">' + lab + '</div><div class="v">' + val + '</div></div></div>' + spark(sp, spc) + '<div class="foot">' + ft + '</div></article>';
    if (!rows.length && !D.rows.length) { body.innerHTML = '<div class="card"><div class="empty">' + ic('dash') + '<h3>Belum ada data</h3><p class="b-md">Laporan dari pengawas akan tampil di sini.</p></div></div>'; return; }
    setDeskSub('Pemeliharaan jalan tambang Km 0–78 · ' + fTgl(DF.dari) + ' – ' + fTgl(DF.sampai));
    { const ps0 = $('#pSub'); if (ps0) ps0.classList.add('desk-hide'); }
    // kategori
    const cats = M('KATEGORI', true).map(k => k.k); rows.forEach(r => { if (cats.indexOf(r[DS.kat]) < 0) cats.push(r[DS.kat]); });
    const cc = cats.map(c => rows.filter(r => r[DS.kat] === c).length), cmax = Math.max.apply(null, cc.concat([1]));
    // laporan terbaru
    const AVC = ['#1E6FD9', '#7A4FB5', '#2E8B3E', '#C26A00', '#1B365D'];
    const avc = u => AVC[Array.from(String(u)).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % AVC.length];
    const ago = ms => { const m = Math.max(0, Math.round((Date.now() + (window.CLOCK_OFF || 0) - ms) / 60000)); return m < 60 ? m + ' mnt' : m < 1440 ? Math.round(m / 60) + ' jam' : Math.round(m / 1440) + ' hari'; };
    const latest = D.rows.slice().sort((a, b) => b[DS.u] - a[DS.u]).slice(0, 6);
    body.innerHTML =
      '<section class="kpis">' +
      kpi('file', 'blue', 'Total laporan', fNum(rows.length), sCount, '#1E6FD9', foot(dTot, true, dTot == null ? days + ' hari' : 'vs periode sebelumnya')) +
      kpi('clock', 'orange', 'Jam kendala', fNum(menit / 60, 1), sMenit, '#C26A00', foot(dMen, false, topJ || 'Tidak ada kendala')) +
      kpi('wrench', 'red', 'Unit masih BD', '…', [0, 0], '#C62828', '<span>Memuat data breakdown…</span>', 'kBd') +
      kpi('pin', 'green', 'Km tercakup', covered + ' / 79', sKm, '#2E8B3E', '<b class="up-good">' + Math.round(covered / 79 * 100) + '%</b><span>segmen terlayani · ' + fNum(units.size) + ' unit · ' + (rows.length ? Math.round(foto / rows.length * 100) : 0) + '% berfoto</span>') +
      '</section>' +
      '<section class="charts2"><article class="card"><div class="card-h"><div><h2 class="t-md">Aktivitas per segmen Km</h2><p class="cap" style="margin:4px 0 0">' + kmHeadline(kms) + '</p></div></div><div class="chart" id="cKm"></div><p class="cap" style="margin:8px 0 0">Latar biru muda = segmen UHR (versi segmen per ' + fTgl(DF.sampai) + '). Satu aktivitas dihitung di setiap Km yang dilewati. Klik batang untuk membuka Historical Maintenance Km itu.</p>' +
      '<div class="luar"><span class="l-sm">' + ic('pin', 's16') + ' Di luar jalan hauling</span>' + (luarK.length ? luarK.slice(0, 8).map(a => '<a class="chip sm" href="#/km?area=' + encodeURIComponent(a) + '">' + esc(a) + ' <b class="num">' + luar[a] + '</b></a>').join('') + (luarK.length > 8 ? '<span class="cap">+' + (luarK.length - 8) + ' area lain</span>' : '') : '<span class="cap">Belum ada laporan di area luar jalan pada periode ini</span>') + '</div></article>' +
      '<article class="card"><div class="card-h"><h2 class="t-md">Kategori aktivitas</h2><span class="cap">' + fNum(rows.length) + ' laporan</span></div><div class="stack">' +
      cats.map((c, i) => '<div class="catbar">' + catTile(c, 'soft', 'md') + '<div class="tx"><div class="row1"><span>' + esc(mLabel('KATEGORI', c)) + '</span><span class="num">' + fNum(cc[i]) + ' · ' + (rows.length ? Math.round(cc[i] / rows.length * 100) : 0) + '%</span></div><div class="track"><div class="fill" style="width:' + (cc[i] / cmax * 100) + '%;background:' + (CAT_COLORS[i] || '#8A97A6') + '"></div></div></div></div>').join('') + '</div></article></section>' +
      '<section class="charts2"><article class="card"><div class="card-h"><h2 class="t-md">Aktivitas per kategori per periode</h2><span class="cap" id="perLbl"></span></div><div class="chart" id="cPer"></div><div class="legend" id="perLeg" style="margin-top:8px"></div></article>' +
      '<article class="card"><div class="card-h"><h2 class="t-md">Total jam kendala per jenis</h2></div><div id="cKend"></div></article></section>' +
      '<section class="charts2 eq"><article class="card"><div class="card-h"><h2 class="t-md">Unit masih breakdown <span class="cap" style="font-weight:500">· aktual saat ini</span></h2><a href="#/bd" class="l-md">Lihat Historical BD</a></div><div class="ilist" id="bdList"><div class="sk" style="height:120px"></div></div></article>' +
      '<article class="card"><div class="card-h"><h2 class="t-md">Laporan masuk terbaru</h2><span class="live">Langsung</span></div><div class="ilist">' +
      (latest.length ? latest.map(r => '<button class="it" data-lap="' + esc(r[DS.id]) + '"><span class="av" style="background:' + avc(r[DS.gl]) + '">' + esc(initials(nameOf(r[DS.gl]))) + '</span><span class="tx"><b>' + esc(nameOf(r[DS.gl])) + '</b> ' + (r[DS.st] !== 'Aktif' ? 'membatalkan' : r[DS.u] > r[DS.ts] + 60000 ? 'memperbarui' : 'mengirim') + ' ' + esc(r[DS.kat]) + '<br><span class="m mono" style="font-size:12px">STA ' + staR(r[DS.min], r[DS.max]) + '</span></span><span class="cap">' + ago(r[DS.u]) + '</span></button>').join('') : '<p class="cap">Belum ada laporan.</p>') +
      '</div></article></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">' + tile('drop', 'blue', 'soft', 'sm') + ' Penggunaan air waterfill</h2><a href="#/air" class="l-md">Lihat Historical Air</a></div><div id="dashAir"><div class="sk" style="height:140px"></div></div></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">' + tile('gravel', 'orange', 'soft', 'sm') + ' Supply – usage gravel</h2><a href="#/gravel" class="l-md">Lihat Historical Gravel</a></div><div id="dashGrv"><div class="sk" style="height:140px"></div></div></section>';
    chartKm(kms); chartPeriode(rows); chartKendala(perJenis, menit);
    if (window.AirUI) AirUI.dashSection($('#dashAir'), DF.dari, DF.sampai);
    if (window.GravelUI) GravelUI.dashSection($('#dashGrv'), DF.dari, DF.sampai);
    body.onclick = e => { const b = e.target.closest('[data-lap]'); if (b) { const r = D.rows[D.idx.get(b.dataset.lap)]; if (r) showDetail(r); } const u = e.target.closest('[data-bdunit]'); if (u) { BdView.unit = u.dataset.bdunit; BdView.tipe = ''; BdView.st = ''; go('bd'); } };
    // Breakdown: data dari Historical BD pada rentang yang sama
    try {
      const bd = (await Promise.all([bdRange(DF.dari, DF.sampai), BdAktif.refresh()]))[0];
      if (!body.isConnected) return;
      // V1.2: unit masih BD = kondisi aktual sekarang (tidak dibatasi periode filter)
      const semuaKini = BdAktif.masih(), masih = semuaKini.filter(m => !isServis(m.last)), nSrv = semuaKini.length - masih.length; // V1.5.3 b2: servis tidak dihitung BD
      const daftar = masih.concat(semuaKini.filter(m => isServis(m.last)));
      const sBd = new Array(nb).fill(0); bd.rows.forEach(r => { const i = isServis(r) ? -1 : bi(r[BD.tgl]); if (i >= 0) sBd[i]++; });
      const el = $('#kBd');
      el.outerHTML = kpi('wrench', 'red', 'Unit masih BD', fNum(masih.length), sBd, '#C62828', masih.length ? '<b class="up-bad">' + esc(masih.slice(0, 3).map(m => m.unit).join(', ')) + (masih.length > 3 ? ', …' : '') + '</b>' + (nSrv ? '<span>' + nSrv + ' unit diservis</span>' : '') : '<b class="up-good">' + (nSrv ? 'Tidak ada BD' : 'Semua unit normal') + '</b><span>' + (nSrv ? nSrv + ' unit diservis' : fNum(bd.rows.filter(r => !isServis(r)).length) + ' catatan BD') + '</span>');
      $('#bdList').innerHTML = daftar.length ? daftar.slice(0, 5).map(m => '<button class="it" data-bdunit="' + esc(m.unit) + '">' + tile('wrench', isServis(m.last) ? 'blue' : 'red', 'soft', 'md') + '<span class="tx"><b>' + esc(m.unit) + '</b> <span class="m">' + esc(tipeUnit(m.unit)) + '</span><br><span class="m">' + esc(m.last[BD.komp] || '—') + (t => t ? ' · ' + esc(t.length > 64 ? t.slice(0, 62).replace(/\s+\S*$/, '') + '…' : t) : '')(String(uraianBd(m.last) || '')) + '</span></span><span class="pill ' + (isServis(m.last) ? 'p-info">Servis ' : 'p-err">BD ') + fMenit(m.menit) + '</span></button>').join('')
        : '<div class="it" style="cursor:default">' + tile('check', 'green', 'soft', 'md') + '<span class="tx"><b>Tidak ada unit yang masih BD</b><br><span class="m">Kondisi saat ini</span></span></div>';
    } catch (e) { const el = $('#bdList'); if (el) el.innerHTML = '<p class="cap">Data breakdown belum bisa dimuat: ' + esc(e.message) + '</p>'; }
  }
  function kmHeadline(kms) {
    let best = -1, bi = 0;
    for (let i = 0; i <= 70; i += 10) { const s = kms.slice(i, i + 10).reduce((a, b) => a + b, 0); if (s > best) { best = s; bi = i; } }
    return best > 0 ? 'Rentang terpadat Km ' + bi + '–' + Math.min(78, bi + 9) + ' (' + fNum(best) + ' aktivitas-Km)' : 'Belum ada aktivitas pada periode ini';
  }
  function chartKm(kms) {
    const W = 760, H = 240, L = 36, B = 24, T = 8, n = 79, bw = (W - L) / n;
    const max = niceMax(Math.max.apply(null, kms) || 1);
    let band = 0, bestB = -1; for (let i = 0; i <= 70; i += 10) { const t = kms.slice(i, i + 10).reduce((a, b) => a + b, 0); if (t > bestB) { bestB = t; band = i; } }
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik batang jumlah aktivitas per Km, segmen UHR diberi latar">';
    // Sorot segmen UHR sebagai latar — V1.3: versi segmen yang berlaku di akhir periode
    const xm = m => L + (m / 1000) * bw;
    zonesMerged(DF.sampai).filter(z => z.k === 'UHR').forEach(z => {
      s += '<rect x="' + xm(z.a).toFixed(1) + '" y="' + T + '" width="' + (xm(z.b) - xm(z.a)).toFixed(1) + '" height="' + (H - B - T) + '" fill="#E4EBF5"/>' +
        '<rect x="' + xm(z.a).toFixed(1) + '" y="' + (H - B + 1) + '" width="' + (xm(z.b) - xm(z.a)).toFixed(1) + '" height="4" fill="#1B365D"/>' +
        '<text x="' + (xm(z.a) + 4).toFixed(1) + '" y="' + (T + 12) + '" font-size="11" font-weight="700" fill="#1B365D">UHR ' + (z.a % 1000 ? sta(z.a) : z.a / 1000) + '–' + (z.b % 1000 ? sta(z.b) : z.b / 1000) + '</text>';
    });
    for (let g = 0, nt = ticksOf(max); g <= nt; g++) { const v = max * g / nt, y = T + (H - B - T) * (1 - g / nt); s += '<line class="grid" x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + fNum(v) + '</text>'; }
    kms.forEach((v, k) => {
      const h = (H - B - T) * v / max, x = L + k * bw + 1, y = H - B - h;
      if (v) s += '<path d="M' + x + ',' + (H - B) + 'v-' + Math.max(0, h - 3) + 'q0,-3 3,-3h' + Math.max(0, bw - 8) + 'q3,0 3,3v' + Math.max(0, h - 3) + 'z" fill="' + (k >= band && k <= band + 9 ? '#1B365D' : '#5A8BD0') + '"/>';
      s += '<rect class="hit" x="' + (L + k * bw) + '" y="' + T + '" width="' + bw + '" height="' + (H - B - T) + '" data-km="' + k + '" data-tip="&lt;b&gt;Km ' + k + ' · ' + zoneNama(zoneOf(k * 1000 + 999, DF.sampai)) + '&lt;/b&gt;' + fNum(v) + ' aktivitas" style="cursor:pointer"/>';
      if (k % 10 === 0 || k === 78) s += '<text class="ax" x="' + (L + k * bw + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + k + '</text>';
    });
    s += '<line x1="' + L + '" x2="' + W + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="var(--input-border)"/></svg>';
    const el = $('#cKm'); el.innerHTML = s;
    el.onclick = e => { const r = e.target.closest('[data-km]'); if (r) { tip(''); go('km', { km: r.dataset.km }); } };
  }
  function chartDonut(rows) {
    const cats = M('KATEGORI', true).map(k => k.k);
    rows.forEach(r => { if (cats.indexOf(r[DS.kat]) < 0) cats.push(r[DS.kat]); });
    const cnt = cats.map(c => rows.filter(r => r[DS.kat] === c).length), tot = cnt.reduce((a, b) => a + b, 0);
    const R = 15.915; let off = 0;
    let svg = '<svg viewBox="0 0 42 42" role="img" aria-label="Grafik donat aktivitas per kategori"><circle cx="21" cy="21" r="' + R + '" fill="none" stroke="var(--bg)" stroke-width="6"/>';
    cnt.forEach((c, i) => {
      if (!c) return; const p = c / tot * 100, gap = cnt.filter(x => x).length > 1 ? 0.6 : 0;
      svg += '<circle cx="21" cy="21" r="' + R + '" fill="none" stroke="' + (CAT_COLORS[i] || '#8A97A6') + '" stroke-width="6" stroke-dasharray="' + Math.max(0, p - gap) + ' ' + (100 - p + gap) + '" stroke-dashoffset="' + (25 - off) + '" data-tip="&lt;b&gt;' + esc(cats[i]) + '&lt;/b&gt;' + fNum(c) + ' (' + fNum(p, 1) + '%)"/>';
      off += p;
    });
    svg += '<text x="21" y="21" text-anchor="middle" style="font-size:7px;font-weight:700;fill:var(--text)" class="num">' + fNum(tot) + '</text><text x="21" y="26.5" text-anchor="middle" style="font-size:2.6px;fill:var(--text-2)">Total aktivitas</text></svg>';
    $('#cDonut').innerHTML = '<div class="donut-wrap">' + svg + '<ul class="dlist">' + cats.map((c, i) => '<li><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:' + (CAT_COLORS[i] || '#8A97A6') + '"></i>' + esc(mLabel('KATEGORI', c)) + '</span><b class="num">' + fNum(cnt[i]) + ' (' + (tot ? fNum(cnt[i] / tot * 100, 1) : '0') + '%)</b></li>').join('') + '</ul></div>';
  }
  function bucketOf(t, mode) {
    if (mode === 'd') return t;
    if (mode === 'm') return t.slice(0, 7);
    const d = new Date(t + 'T00:00:00Z'); const wd = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - wd); return d.toISOString().slice(0, 10);
  }
  function chartPeriode(rows) {
    const days = Math.round((new Date(DF.sampai) - new Date(DF.dari)) / 86400e3) + 1;
    const mode = days <= 31 ? 'd' : days <= 190 ? 'w' : 'm';
    $('#perLbl').textContent = { d: 'per hari', w: 'per minggu (mulai Senin)', m: 'per bulan' }[mode];
    const cats = M('KATEGORI', true).map(k => k.k);
    const buckets = []; const seen = {};
    for (let t = DF.dari; t <= DF.sampai; t = new Date(new Date(t + 'T00:00:00Z').getTime() + 86400e3).toISOString().slice(0, 10)) { const b = bucketOf(t, mode); if (!seen[b]) { seen[b] = 1; buckets.push(b); } if (buckets.length > 400) break; }
    const data = buckets.map(b => cats.map(c => 0));
    rows.forEach(r => { const bi = buckets.indexOf(bucketOf(r[DS.tgl], mode)); const ci = cats.indexOf(r[DS.kat]); if (bi >= 0 && ci >= 0) data[bi][ci]++; });
    const sums = data.map(d => d.reduce((a, b) => a + b, 0));
    const W = 760, H = 220, L = 36, B = 24, T = 8, n = buckets.length, bw = (W - L) / n;
    const max = niceMax(Math.max.apply(null, sums) || 1);
    const lab = b => mode === 'm' ? BULAN[+b.slice(5, 7) - 1] + ' ' + b.slice(2, 4) : (+b.slice(8, 10)) + ' ' + BULAN[+b.slice(5, 7) - 1];
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik batang bertumpuk aktivitas per kategori per periode">';
    for (let g = 0, nt = ticksOf(max); g <= nt; g++) { const v = max * g / nt, y = T + (H - B - T) * (1 - g / nt); s += '<line class="grid" x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + fNum(v) + '</text>'; }
    const every = Math.ceil(n / 10);
    buckets.forEach((b, i) => {
      let y = H - B; const x = L + i * bw + Math.min(2, bw * .15), w = Math.max(1, bw - Math.min(4, bw * .3));
      const segs = data[i].map((v, ci) => ({ v, ci })).filter(o => o.v);
      segs.forEach((o, si) => {
        const h = (H - B - T) * o.v / max; const top = si === segs.length - 1;
        const hh = Math.max(0, h - (segs.length > 1 ? 2 : 0));
        s += top && hh > 4 ? '<path d="M' + x + ',' + y + 'v-' + (hh - 3) + 'q0,-3 3,-3h' + Math.max(0, w - 6) + 'q3,0 3,3v' + (hh - 3) + 'z" fill="' + CAT_COLORS[o.ci] + '"/>' : '<rect x="' + x + '" y="' + (y - hh) + '" width="' + w + '" height="' + hh + '" fill="' + CAT_COLORS[o.ci] + '"/>';
        y -= h;
      });
      const t = '&lt;b&gt;' + (mode === 'w' ? 'Minggu ' : '') + lab(b) + '&lt;/b&gt;' + cats.map((c, ci) => esc(c) + ': ' + data[i][ci]).join('&lt;br&gt;') + '&lt;br&gt;Total: ' + sums[i];
      s += '<rect class="hit" x="' + (L + i * bw) + '" y="' + T + '" width="' + bw + '" height="' + (H - B - T) + '" data-tip="' + t + '"/>';
      if (i % every === 0) s += '<text class="ax" x="' + (L + i * bw + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + lab(b) + '</text>';
    });
    s += '<line x1="' + L + '" x2="' + W + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="var(--input-border)"/></svg>';
    $('#cPer').innerHTML = s;
    $('#perLeg').innerHTML = cats.map((c, i) => '<span><i style="background:' + CAT_COLORS[i] + '"></i>' + esc(mLabel('KATEGORI', c)) + '</span>').join('');
  }
  function chartKendala(per, tot) {
    const ks = Object.keys(per).sort((a, b) => per[b] - per[a]);
    const max = Math.max.apply(null, ks.map(k => per[k]).concat([1]));
    $('#cKend').innerHTML = ks.length ? '<div class="hbar">' + ks.map(k => '<div data-tip="&lt;b&gt;' + esc(k) + '&lt;/b&gt;' + fNum(per[k]) + ' menit"><div class="lab"><span>' + esc(mLabel('KENDALA', k)) + '</span><span class="num">' + fNum(per[k] / 60, 1) + ' jam (' + Math.round(per[k] / (tot || 1) * 100) + '%)</span></div><div class="track"><div class="fill" style="width:' + (per[k] / max * 100) + '%"></div></div></div>').join('') + '</div>'
      : '<div class="empty" style="padding:16px">' + ic('check') + '<p class="b-md">Tidak ada kendala pada periode ini.</p></div>';
  }

  // ============================================================ REKAP
  const RF = { dari: '', sampai: '', shift: '', kat: '', kmD: 0, kmS: 78, gl: '', unit: '', kend: '', batal: false, q: '', page: 1, sort: 'tgl', dir: -1 };
  let lastRows = [];
  async function rekap() {
    await ensure();
    if (!RF.dari) [RF.dari, RF.sampai] = periodeAwal('week');
    const gls = Object.keys(App.boot.names || {}).sort();
    const page = shell('rekap', head('Rekap Aktivitas', 'Filter, telusuri, dan ekspor data pemeliharaan jalan tambang') +
      '<section class="card fbar no-print" aria-label="Filter Rekap"><div class="filters" id="rf">' +
      periodField(RF.dari, RF.sampai) +
      '<label class="field"><span>Shift</span><select class="in" name="shift">' + opt('', 'Semua shift', !RF.shift) + M('SHIFT', true).map(s => opt(s.k, s.l, RF.shift === s.k)).join('') + '</select></label>' +
      '<label class="field"><span>Kategori</span><select class="in" name="kat">' + opt('', 'Semua kategori', !RF.kat) + M('KATEGORI', true).map(s => opt(s.k, s.l, RF.kat === s.k)).join('') + opt(LAP_BD, 'Laporan BD (tanpa aktivitas)', RF.kat === LAP_BD) + '</select></label>' +
      '<label class="field fb-km"><span>Km dari</span><input class="in num" type="number" min="0" max="78" name="kmD" value="' + RF.kmD + '" placeholder="Km dari" aria-label="Km dari"></label>' +
      '<label class="field fb-km"><span>Km sampai</span><input class="in num" type="number" min="0" max="78" name="kmS" value="' + RF.kmS + '" placeholder="Km s/d" aria-label="Km sampai"></label>' +
      '<label class="field"><span>Pelapor</span><select class="in" name="gl">' + opt('', 'Semua pelapor', !RF.gl) + gls.map(u => opt(u, u + ' (' + App.boot.names[u] + ')', RF.gl === u)).join('') + '</select></label>' +
      '<label class="field"><span>Tipe / No. unit</span><select class="in" name="unit">' + opt('', 'Semua unit', !RF.unit) + M('TIPE_UNIT', true).map(t => '<optgroup label="' + esc(t.l) + '">' + opt('T:' + t.k, 'Semua ' + t.l, RF.unit === 'T:' + t.k) + M('UNIT', true).filter(u => u.g === t.k).map(u => opt(u.k, u.l, RF.unit === u.k)).join('') + '</optgroup>').join('') + '</select></label>' +
      '<label class="field"><span>Kendala</span><select class="in" name="kend">' + opt('', 'Semua', !RF.kend) + opt('ada', 'Ada kendala', RF.kend === 'ada') + opt('tidak', 'Tanpa kendala', RF.kend === 'tidak') + M('KENDALA', true).map(k => opt('J:' + k.k, 'Jenis: ' + k.l, RF.kend === 'J:' + k.k)).join('') + '</select></label>' +
      '<label class="check"><input type="checkbox" name="batal"' + (RF.batal ? ' checked' : '') + '> Tampilkan dibatalkan</label>' +
      '<button class="btn btn-sec" id="rReset">Reset filter</button></div></section>' +
      '<section class="card"><div class="row between wrap no-print" style="margin-bottom:12px"><p class="b-md" style="margin:0" id="rCount"></p>' +
      '<div class="row wrap"><div class="pin-wrap" style="min-width:220px"><input class="in" type="search" id="rQ" placeholder="Cari keterangan, ID, unit..." value="' + esc(RF.q) + '" aria-label="Cari"></div>' +
      '<button class="btn btn-sec" id="rXls">' + ic('download') + ' Unduh Excel</button><button class="btn btn-sec" id="rPdf">' + ic('printer') + ' Cetak / PDF</button></div></div>' +
      '<div class="print-only" id="rPrintHead"></div><div id="rTable"></div></section>');
    const f = $('#rf');
    const read = () => {
      const g = n => f.querySelector('[name=' + n + ']');
      RF.dari = g('dari').value; RF.sampai = g('sampai').value; RF.shift = g('shift').value; RF.kat = g('kat').value;
      RF.kmD = Math.max(0, Math.min(78, +g('kmD').value || 0)); RF.kmS = Math.max(0, Math.min(78, g('kmS').value === '' ? 78 : +g('kmS').value));
      RF.gl = g('gl').value; RF.unit = g('unit').value; RF.kend = g('kend').value; RF.batal = g('batal').checked; RF.page = 1;
      renderRekapBody();
    };
    f.addEventListener('change', read);
    $('#rReset').onclick = () => { const w = periodeAwal('week'); Object.assign(RF, { dari: w[0], sampai: w[1], shift: '', kat: '', kmD: 0, kmS: 78, gl: '', unit: '', kend: '', batal: false, q: '', page: 1 }); rekap(); };
    $('#rQ').addEventListener('input', debounce(e => { RF.q = e.target.value; RF.page = 1; renderRekapBody(); }, 200));
    $('#rXls').onclick = exportXlsx;
    $('#rPdf').onclick = () => { $('#rPrintHead').innerHTML = '<h2 class="h-sm">Rekap Aktivitas HARPA</h2><p class="cap">' + esc(filterSummary()) + '</p>'; RF._print = true; renderRekapBody(); setTimeout(() => { window.print(); RF._print = false; renderRekapBody(); }, 150); };
    bindRef(renderRekapBody);
    $('#rTable').innerHTML = '<div class="sk" style="height:300px"></div>';
    renderRekapBody();
    void page;
  }
  function filterSummary() {
    return 'Periode ' + fTgl(RF.dari) + ' – ' + fTgl(RF.sampai) + (RF.shift ? ' · ' + RF.shift : '') + (RF.kat ? ' · ' + RF.kat : '') + ' · Km ' + RF.kmD + '–' + RF.kmS +
      (RF.gl ? ' · GL ' + RF.gl : '') + (RF.unit ? ' · Unit ' + RF.unit.replace('T:', 'tipe ') : '') + (RF.kend ? ' · Kendala: ' + RF.kend.replace('J:', '') : '') + (RF.batal ? ' · termasuk dibatalkan' : '') + (RF.q ? ' · cari "' + RF.q + '"' : '');
  }
  async function filtered() {
    const rows = await rowsFor(RF.dari, RF.sampai);
    const tipeOf = {}; M('UNIT', true).forEach(u => { tipeOf[u.k] = u.g; });
    const q = RF.q.trim().toLowerCase();
    const kd = Math.min(RF.kmD, RF.kmS), ks = Math.max(RF.kmD, RF.kmS);
    return rows.filter(r => {
      if (!RF.batal && r[DS.st] !== 'Aktif') return false;
      if (RF.shift && r[DS.shift] !== RF.shift) return false;
      if (RF.kat ? r[DS.kat] !== RF.kat : r[DS.kat] === LAP_BD) return false; // Laporan BD hanya tampil bila dipilih
      if (RF.gl && r[DS.gl] !== RF.gl) return false;
      if (!kmList(r[DS.min], r[DS.max], r[DS.tgl]).some(x => x >= kd && x <= ks)) return false;
      if (RF.unit) { const us = String(r[DS.unit]).split(',').map(x => x.trim()); if (RF.unit.indexOf('T:') === 0 ? !us.some(u => tipeOf[u] === RF.unit.slice(2)) : us.indexOf(RF.unit) < 0) return false; }
      if (RF.kend === 'ada' && !r[DS.menit]) return false;
      if (RF.kend === 'tidak' && r[DS.menit]) return false;
      if (RF.kend.indexOf('J:') === 0 && !(RF.kend.slice(2) in kjParse(r[DS.kj]))) return false;
      if (q && (r[DS.ket] + ' ' + r[DS.id] + ' ' + r[DS.unit] + ' ' + nameOf(r[DS.gl])).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  const COLS = [['tgl', 'Tanggal'], ['shift', 'Shift'], ['gl', 'Pelapor'], ['kat', 'Kategori'], ['min', 'STA awal'], ['max', 'STA akhir'], ['unit', 'Unit'], ['kj', 'Kendala'], ['menit', 'Menit', 'r'], ['foto', 'Foto', 'r'], ['st', 'Status'], ['id', 'ID']];
  async function renderRekapBody() {
    const box = $('#rTable'); if (!box) return;
    let rows;
    try { rows = await filtered(); } catch (e) { box.innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(e.message) + '</span></div>'; return; }
    if (!box.isConnected) return;
    const k = DS[RF.sort];
    rows.sort((a, b) => { const x = a[k], y = b[k]; const c = x < y ? -1 : x > y ? 1 : 0; return (c || (b[DS.ts] - a[DS.ts]) * -RF.dir) * RF.dir; });
    lastRows = rows;
    const per = 50, pages = Math.max(1, Math.ceil(rows.length / per));
    RF.page = Math.min(RF.page, pages);
    const slice = RF._print ? rows.slice(0, setNum('BATAS_EKSPOR', 5000)) : rows.slice((RF.page - 1) * per, RF.page * per);
    $('#rCount').innerHTML = 'Menampilkan <b>' + fNum(slice.length) + '</b> dari <b>' + fNum(rows.length) + '</b> laporan · Klik baris untuk detail';
    $('#syncInfo').textContent = D.from ? 'Data cepat sejak ' + fTgl(D.from) : '';
    if (!rows.length) { box.innerHTML = '<div class="empty">' + ic('search') + '<h3>Tidak ada laporan</h3><p class="b-md">Ubah atau reset filter untuk melihat data.</p></div>'; return; }
    box.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + COLS.map(c => '<th scope="col" class="sortable ' + (c[2] || '') + '" data-sort="' + c[0] + '" aria-sort="' + (RF.sort === c[0] ? (RF.dir > 0 ? 'ascending' : 'descending') : 'none') + '">' + c[1] + (RF.sort === c[0] ? (RF.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>').join('') + '<th scope="col">Keterangan</th></tr></thead><tbody>' +
      slice.map(r => '<tr class="clk" data-id="' + esc(r[DS.id]) + '" tabindex="0"><td>' + fTgl(r[DS.tgl]) + '</td><td>' + esc(r[DS.shift]) + '</td><td>' + esc(nameOf(r[DS.gl])) + '</td><td>' + esc(r[DS.kat]) + '</td><td>' + (r[DS.lok] ? esc(r[DS.lok]) : sta(r[DS.min])) + '</td><td>' + (r[DS.lok] ? '—' : sta(r[DS.max])) + '</td><td>' + esc(r[DS.unit]) + '</td><td>' + (esc(kjNames(r[DS.kj])) || '—') + '</td><td class="r">' + r[DS.menit] + '</td><td class="r">' + r[DS.foto] + '</td><td><span class="pill ' + (r[DS.st] === 'Aktif' ? 'p-ok' : 'p-err') + '">' + esc(r[DS.st]) + '</span></td><td class="idtag">' + esc(r[DS.id]) + '</td><td class="wrap">' + esc(String(r[DS.ket]).slice(0, 120)) + '</td></tr>').join('') +
      '</tbody></table></div>' +
      (RF._print ? '' : '<div class="pager no-print"><span class="cap">' + (rows.length > setNum('BATAS_EKSPOR', 5000) ? 'Ekspor dibatasi ' + fNum(setNum('BATAS_EKSPOR', 5000)) + ' baris pertama — persempit filter untuk sisanya.' : 'Halaman ' + RF.page + ' dari ' + pages) + '</span><div class="row">' +
        '<button class="btn btn-sm btn-sec" data-pg="-1"' + (RF.page <= 1 ? ' disabled' : '') + ' aria-label="Halaman sebelumnya">' + ic('chevl', 's16') + '</button><span class="l-md num">' + RF.page + ' / ' + pages + '</span><button class="btn btn-sm btn-sec" data-pg="1"' + (RF.page >= pages ? ' disabled' : '') + ' aria-label="Halaman berikutnya">' + ic('chevr', 's16') + '</button></div></div>');
    box.onclick = e => {
      const th = e.target.closest('[data-sort]'); if (th) { if (RF.sort === th.dataset.sort) RF.dir *= -1; else { RF.sort = th.dataset.sort; RF.dir = th.dataset.sort === 'tgl' ? -1 : 1; } renderRekapBody(); return; }
      const pg = e.target.closest('[data-pg]'); if (pg) { RF.page += +pg.dataset.pg; renderRekapBody(); return; }
      const tr = e.target.closest('tr[data-id]'); if (tr) openRow(tr.dataset.id);
    };
    box.onkeydown = e => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-id]'); if (tr) openRow(tr.dataset.id); } };
  }
  function openRow(id) {
    const r = lastRows.find(x => x[DS.id] === id); if (!r) return;
    let actions = '';
    if (App.rc === 'ADM') actions = '<div class="row wrap" style="margin-top:8px"><button class="btn btn-sec" data-d="act" data-a="edit">' + ic('pencil', 's16') + ' Koreksi (Admin)</button>' +
      (r[DS.st] === 'Aktif' ? '<button class="btn btn-danger" data-d="act" data-a="cancel">Batalkan</button>' : '<button class="btn btn-sec" data-d="act" data-a="restore">' + ic('undo', 's16') + ' Pulihkan</button>') + '</div>' +
      '<p class="cap" style="margin:4px 0 0">Koreksi oleh Admin tercatat di Audit Log.</p>';
    showDetail(r, { actions, onAction: async (a) => {
      if (a === 'edit') { closeSheet(); go('input', { edit: id }); }
      if (a === 'cancel') cancelSheet(r, row => { dsUpsert(row); renderRekapBody(); });
      if (a === 'restore') { try { const d = await api('lap.restore', { id }); dsUpsert(d.row); closeSheet(); toast('Laporan dipulihkan.'); renderRekapBody(); } catch (e) { toast(e.message, 'err'); } }
    } });
  }
  function exportRows() {
    const lim = setNum('BATAS_EKSPOR', 5000);
    return lastRows.slice(0, lim).map(r => ({
      'ID Laporan': r[DS.id], 'Tanggal': r[DS.tgl], 'Shift': r[DS.shift], 'Username GL': r[DS.gl], 'Nama GL': nameOf(r[DS.gl]), 'Kategori': r[DS.kat],
      'STA Awal': r[DS.lok] ? '' : sta(r[DS.min]), 'STA Akhir': r[DS.lok] ? '' : sta(r[DS.max]), 'STA Min (m)': r[DS.lok] ? '' : r[DS.min], 'STA Max (m)': r[DS.lok] ? '' : r[DS.max], 'Km Dilewati': r[DS.lok] ? '' : kmList(r[DS.min], r[DS.max], r[DS.tgl]).join(', '),
      'Lokasi di luar jalan': r[DS.lok] || '', 'Zona': r[DS.lok] ? '' : zonesIn(r[DS.min], r[DS.max], r[DS.tgl]).join(', '),
      'Unit': r[DS.unit], 'Jenis Kendala': kjNames(r[DS.kj]), 'Menit Kendala': r[DS.menit], 'Jumlah Foto': r[DS.foto], 'Status': r[DS.st], 'Keterangan': r[DS.ket], 'Waktu Input': fWaktu(r[DS.ts])
    }));
  }
  async function exportXlsx() {
    if (!lastRows.length) { toast('Tidak ada data untuk diekspor.', 'warn'); return; }
    if (lastRows.length > setNum('BATAS_EKSPOR', 5000)) toast('Hanya ' + fNum(setNum('BATAS_EKSPOR', 5000)) + ' baris pertama yang diekspor. Persempit filter untuk sisanya.', 'warn', 6000);
    const data = exportRows();
    const name = 'Rekap_HARPA_' + RF.dari + '_sd_' + RF.sampai;
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const ws = XLSX.utils.json_to_sheet(data);
      ws['!cols'] = Object.keys(data[0]).map(k => ({ wch: Math.min(40, Math.max(10, k.length + 2)) }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Rekap');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Filter'], [filterSummary()], ['Diekspor'], [fWaktu(Date.now()) + ' oleh ' + Session.get().user.username]]), 'Info');
      XLSX.writeFile(wb, name + '.xlsx');
    } catch (e) {
      // Cadangan bila pustaka Excel tidak bisa dimuat: CSV (bisa dibuka di Excel)
      const keys = Object.keys(data[0]);
      const csv = '﻿' + [keys.join(';')].concat(data.map(o => keys.map(k => '"' + String(o[k]).replace(/"/g, '""') + '"').join(';'))).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name + '.csv'; a.click();
      toast('Pustaka Excel tidak termuat; diekspor sebagai CSV.', 'warn');
    }
  }

  // ============================================================ ADMINISTRASI
  const Cache = { users: null, audit: null, tab: 'users' };
  function admin() {
    const tabs = [['users', 'Pengguna'], ['master', 'Master'], ['segmen', 'Segmen jalan'], ['guide', 'Panduan'], ['settings', 'Sistem'], ['audit', 'Audit Log'], ['migrasi', 'Migrasi']];
    const page = shell('admin',
      '<div class="tabs" role="tablist">' + tabs.map(t => '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (Cache.tab === t[0]) + '">' + t[1] + '</button>').join('') + '</div><div id="aBody" class="stack"></div>');
    page.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; Cache.tab = b.dataset.tab; $$('.tabs [data-tab]').forEach(x => x.setAttribute('aria-selected', x === b)); renderTab(); };
    renderTab();
  }
  function renderTab() { ({ users: tUsers, master: tMaster, segmen: tSegmen, guide: tGuide, settings: tSettings, audit: tAudit, migrasi: tMigrasi })[Cache.tab](); }
  /** V1.4: baca tabel karyawan yang ditempel (tab dari Excel, atau ; / ,). Kolom NRP, NAMA, POSISI; kolom NO di depan diabaikan. */
  function parseTabelKaryawan(t) {
    const judul = s => String(s).toLowerCase().replace(/(^|[\s'.-])\S/g, m => m.toUpperCase());
    let col = null; // hanya dipakai bila barisnya memang terbagi menjadi kolom
    return String(t || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
      const c = (l.indexOf('\t') >= 0 ? l.split('\t') : l.indexOf(';') >= 0 ? l.split(';') : l.split(/\s{2,}|,/)).map(x => x.trim().replace(/^'/, ''));
      const up = c.map(x => x.toUpperCase());
      if (/^(NO\s+)?NRP\s+NAMA\s+POSISI$/i.test(l.replace(/\t/g, ' ').replace(/\s+/g, ' ')) && c.length < 3) return null;
      if (up.indexOf('NRP') >= 0) { col = { nrp: up.indexOf('NRP'), nama: up.indexOf('NAMA'), pos: up.indexOf('POSISI') }; return null; }
      if (col && col.nrp >= 0 && col.nama >= 0 && col.pos >= 0) return { nrp: c[col.nrp] || '', nama: judul(c[col.nama] || ''), posisi: c[col.pos] || '' };
      const d = c.length >= 4 && /^\d{1,4}$/.test(c[0]) ? c.slice(1) : c;
      if (d.length >= 3) return { nrp: d[0], nama: judul(d[1]), posisi: d[2] };
      const m = /^(?:\d{1,4}[.)]?\s+)?([A-Za-z0-9._-]{5,32})\s+(.+?)\s+((?:SH|UH|GL|MPS|SECTION HEAD|UNIT HEAD|GROUP LEADER|PENGAWAS)[\s_].*)$/i.exec(l); // V1.6.5: tab berubah menjadi satu spasi saat disalin dari chat
      return m ? { nrp: m[1], nama: judul(m[2]), posisi: m[3].trim() } : null;
    }).filter(Boolean);
  }
  function pinSheet(username, pin, isNew) {
    const el = openSheet('<h2 class="h-sm">PIN sementara</h2><p class="b-md muted">' + (isNew ? 'Akun <b>' + esc(username) + '</b> dibuat.' : 'PIN <b>' + esc(username) + '</b> direset; semua sesinya dicabut.') + ' Berikan PIN ini langsung ke pemilik akun. Pengguna wajib menggantinya saat login.</p>' +
      '<div class="pinbox" style="margin:12px 0">' + esc(pin.slice(0, 3) + '-' + pin.slice(3)) + '</div><p class="cap">Catat sekarang. PIN ini tidak akan ditampilkan lagi.</p><button class="btn btn-primary btn-block" data-ok autofocus>Saya sudah mencatat</button>', { sticky: true, label: 'PIN sementara' });
    el.querySelector('[data-ok]').onclick = closeSheet;
  }
  const dashAkun = u => typeof u.dash === 'boolean' ? u.dash : dashBawaan(roleOf(u.peran)) || (u.akses || []).indexOf('DASH') >= 0; // V1.4.3
  // V1.6: sub section per akun; tidak ada yang dicentang = semua
  const SUBK = [['RTP', 'RTP'], ['RM', 'Road Maintenance'], ['PORT', 'Port']];
  const subTeks = l => l && l.length ? SUBK.filter(k => l.indexOf(k[0]) >= 0).map(k => k[1]).join(', ') : 'Semua';
  async function tUsers() {
    const box = $('#aBody');
    box.innerHTML = '<section class="card"><h2 class="t-md c-primary" style="margin-bottom:12px" id="uTitle">Tambah pengguna</h2><form id="uF" class="filters" novalidate>' +
      '<label class="field"><span>Username</span><input class="in" name="username" placeholder="gl.rizky" autocapitalize="none" required></label>' +
      '<label class="field"><span>Nama lengkap</span><input class="in" name="nama" placeholder="Rizky Pratama" required></label>' +
      '<label class="field u-peran"><span>Peran</span><select class="in" name="peran">' + opt('', 'Pilih peran') + ['RTP', 'RM', 'PORT'].map(k => opt(PERAN_PENGAWAS[k], PERAN_PENGAWAS[k])).concat(['Group Leader', 'Unit Head', 'Section Head', 'Admin'].map(p => opt(p, p))).join('') + '</select></label>' +
      '<label class="field"><span>Zona / Shift</span><input class="in" name="zona" placeholder="Shift 1 · Km 0–40"></label>' +
      '<label class="field"><span>Email (opsional)</span><input class="in" type="email" name="email" placeholder="nama@perusahaan.co.id"></label>' +
      '<fieldset class="u-sub"><legend>Sub section untuk input</legend>' + SUBK.map(k => '<label class="check"><input type="checkbox" name="sub" value="' + k[0] + '"> ' + k[1] + '</label>').join('') + '<span class="cap" id="uSubK">Kosong = semua</span></fieldset>' +
      '<label class="check"><input type="checkbox" name="aktif" checked> Aktif</label>' +
      '<label class="check" id="uDashW" title="Bisa diatur untuk setiap akun — peran tidak berubah"><input type="checkbox" name="dash"> Boleh membuka Dashboard &amp; Rekap</label>' +
      '<div class="row"><button class="btn btn-primary" id="uSave">Simpan pengguna</button><button type="button" class="btn btn-ghost hidden" id="uCancel">Batal</button></div></form><div id="uErr"></div></section>' +
      '<section class="card" id="uImp"><div class="row between wrap" style="gap:8px;margin-bottom:8px"><h2 class="t-md c-primary">' + ic('user', 's16') + ' Impor akun dari tabel karyawan</h2><span class="cap">Username & PIN awal = NRP</span></div>' +
      '<p class="b-md muted" style="margin:0 0 10px">Salin baris dari Excel (kolom <b>NO, NRP, NAMA, POSISI</b> atau <b>NRP, NAMA, POSISI</b>) lalu tempel di sini. Posisi <b>GL</b> dengan akhiran <b>_RTP</b>, <b>_RM</b>, atau <b>_PORT</b> menjadi Pengawas sub section itu, <b>MPS</b> menjadi Pengawas Hauling RTP, <b>UH</b> Unit Head, <b>SH</b> Section Head. PIN akun yang sudah ada tidak berubah.</p>' +
      '<textarea class="in" id="uImpT" rows="5" placeholder="1&#9;0123456&#9;NAMA KARYAWAN&#9;GL PRODUKSI" spellcheck="false"></textarea>' +
      '<div class="row wrap" style="gap:12px;margin-top:10px"><label class="check"><input type="checkbox" id="uImpW"> Wajibkan ganti PIN saat pertama masuk</label><label class="check"><input type="checkbox" id="uImpS" checked> Samakan peran akun yang sudah ada</label><span style="flex:1"></span><button type="button" class="btn btn-sec" id="uImpP">' + ic('search', 's16') + ' Pratinjau</button></div>' +
      '<div id="uImpR"></div></section>' +
      '<section class="card"><div class="row between" style="margin-bottom:12px"><h2 class="t-md c-primary">Daftar pengguna</h2><button class="btn btn-sm btn-ghost" id="uRef">' + ic('refresh', 's16') + ' Muat ulang</button></div><div id="uList"><div class="sk" style="height:160px"></div></div></section>';
    const f = $('#uF'); let mode = 'baru';
    /** V1.6.5: sub section Pengawas melekat pada perannya; yang lain boleh dicentang sebagai tambahan. */
    const subPeran = () => { const k = subPengawas(f.peran.value); $$('[name=sub]', f).forEach(c => { if (c.disabled && c.value !== k) c.checked = false; c.disabled = c.value === k; if (c.disabled) c.checked = true; }); $('#uSubK').textContent = k ? 'Sub section lain boleh dicentang sebagai tambahan. Menu tetap mengikuti peran.' : 'Kosong = semua'; };
    const fill = u => { mode = u ? 'ubah' : 'baru'; f.username.value = u ? u.username : ''; f.username.readOnly = !!u; f.nama.value = u ? u.nama : ''; f.peran.value = u ? (u.peran === 'Peninjau' ? 'Section Head' : u.peran) : ''; f.zona.value = u ? u.zona : ''; f.email.value = u ? u.email : ''; f.aktif.checked = u ? u.aktif : true; f.dash.checked = u ? dashAkun(u) : dashBawaan(roleOf(f.peran.value)); $$('[name=sub]', f).forEach(c => { c.checked = !!(u && u.sub && u.sub.indexOf(c.value) >= 0); }); subPeran(); $('#uTitle').textContent = u ? 'Ubah pengguna ' + u.username : 'Tambah pengguna'; $('#uCancel').classList.toggle('hidden', !u); $('#uErr').innerHTML = ''; };
    // V1.4.3: izin Dashboard & Rekap untuk semua peran; ganti peran → centang mengikuti bawaan peran itu, lalu bisa diubah
    f.peran.addEventListener('change', () => { f.dash.checked = dashBawaan(roleOf(f.peran.value)); subPeran(); });
    $('#uCancel').onclick = () => fill(null);
    f.onsubmit = async e => {
      e.preventDefault(); if (!f.peran.value) { $('#uErr').innerHTML = '<div class="ferr" style="margin-top:8px">Pilih peran.</div>'; f.peran.focus(); return; }
      const b = $('#uSave'); b.disabled = true;
      try {
        const r = await api('admin.users.save', { mode, username: f.username.value.trim().toLowerCase(), nama: f.nama.value.trim(), peran: f.peran.value, zona: f.zona.value.trim(), email: f.email.value.trim(), aktif: f.aktif.checked, dash: f.dash.checked, sub: $$('[name=sub]:checked', f).map(c => c.value) });
        if (r.username === Session.get().user.username) refreshBoot();
        if (r.pin) pinSheet(r.username, r.pin, true); else toast('Pengguna disimpan.');
        Cache.users = null; fill(null); loadUsers();
        App.boot.names[r.username] = f.nama.value.trim() || App.boot.names[r.username];
      } catch (ex) { $('#uErr').innerHTML = '<div class="ferr" style="margin-top:8px">' + esc(ex.message) + '</div>'; }
      b.disabled = false;
    };
    $('#uRef').onclick = () => { Cache.users = null; loadUsers(); };
    // V1.4: impor massal dari tabel karyawan (tempel dari Excel)
    let impRows = [];
    const impRun = async dry => {
      const t = $('#uImpT').value, out = $('#uImpR');
      impRows = parseTabelKaryawan(t);
      if (!impRows.length) { out.innerHTML = '<div class="ferr" style="margin-top:8px">Tidak ada baris yang terbaca. Tempel minimal kolom NRP, NAMA, POSISI.</div>'; return; }
      const bP = $('#uImpP'); bP.disabled = true;
      try {
        const r = await api('admin.users.import', { rows: impRows, dry, wajibGanti: $('#uImpW').checked, samakan: $('#uImpS').checked }), sama = $('#uImpS').checked;
        const n = st => r.rows.filter(x => x.status === st).length;
        const pill = x => x.status === 'baru' ? '<span class="pill ' + (dry ? 'p-info">Akan dibuat' : 'p-ok">Dibuat') + '</span>' : x.status === 'ubah' ? '<span class="pill ' + (sama ? dry ? 'p-info">Peran akan disamakan' : 'p-ok">Peran disamakan' : 'p-lock">Sudah ada, peran tetap') + '</span>' : x.status === 'ada' ? '<span class="pill p-lock">Sudah terdaftar</span>' : '<span class="pill p-err" title="' + esc(x.pesan) + '">' + esc(x.pesan) + '</span>';
        out.innerHTML = '<div class="tbl-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>NRP (username)</th><th>Nama</th><th>Posisi</th><th>Peran HARPA</th><th>Sub section</th><th>Status</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td class="idtag">' + esc(x.nrp) + '</td><td>' + esc(x.nama) + '</td><td class="cap">' + esc(x.posisi) + '</td><td>' + esc((x.status === 'ada' || (x.status === 'ubah' && !sama) ? x.dari : x.peran) || '—') + (x.status === 'ubah' && sama ? '<span class="cap imp-ket">dulu ' + esc(x.dari) + '</span>' : x.catat && !/angka/.test(x.catat) ? '<span class="cap imp-ket">Di tabel: ' + esc(x.peran) + '. Tidak diubah lewat impor.</span>' : '') + (/angka/.test(x.catat || '') ? '<small class="imp-cat">' + ic('alert', 's16') + '<span>NRP ' + esc(x.catat.charAt(0).toLowerCase() + x.catat.slice(1)) + '</span></small>' : '') + '</td><td>' + esc(subTeks(x.sub)) + '</td><td>' + pill(x) + '</td></tr>').join('') + '</tbody></table></div>' +
          (dry ? '<p class="cap" style="margin:8px 0">Periksa NRP yang diawali 0 (mis. 0123456) — harus tetap tampil dengan 0 di atas. ' + (n('ada') + n('ubah')) + ' sudah terdaftar · ' + n('gagal') + ' perlu diperbaiki.</p>' +
            (n('baru') || (sama && n('ubah')) ? '<button type="button" class="btn btn-primary" id="uImpGo">' + ic('check', 's16') + ' ' + [n('baru') ? 'Buat ' + n('baru') + ' akun' : '', sama && n('ubah') ? 'samakan peran ' + n('ubah') + ' akun' : ''].filter(Boolean).join(', ').replace(/^s/, 'S') + '</button>' : '')
            : '<div class="banner ok" style="margin-top:10px">' + ic('check') + '<span><b>' + r.dibuat + ' akun dibuat' + (r.diubah ? ', peran ' + r.diubah + ' akun disamakan' : '') + '.</b> Username & PIN awal = NRP' + ($('#uImpW').checked ? '; wajib ganti PIN saat pertama masuk.' : '. Pengguna boleh tetap memakai NRP atau mengganti PIN lewat menu Akun.') + '</span></div>');
        const go = $('#uImpGo'); if (go) go.onclick = () => impRun(false);
        if (!dry) { Cache.users = null; loadUsers(); r.rows.filter(x => x.status === 'baru').forEach(x => { App.boot.names[x.nrp] = x.nama; }); }
      } catch (ex) { out.innerHTML = '<div class="ferr" style="margin-top:8px">' + esc(ex.message) + '</div>'; }
      bP.disabled = false;
    };
    $('#uImpP').onclick = () => impRun(true);
    async function loadUsers() {
      if (!Cache.users) { try { Cache.users = await api('admin.users.list', {}); } catch (e) { if ($('#uList')) $('#uList').innerHTML = '<div class="ferr">' + esc(e.message) + '</div>'; return; } }
      if (!$('#uList')) return;
      const us = Cache.users;
      $('#uList').innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Username</th><th>Nama</th><th>Peran</th><th>Sub section</th><th>Dashboard &amp; Rekap</th><th>Zona / Shift</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        us.map(u => '<tr data-u="' + esc(u.username) + '"><td class="idtag">' + esc(u.username) + '</td><td>' + esc(u.nama) + '</td><td>' + esc(u.peran) + '</td><td>' + esc(u.peran === 'Admin' ? 'Semua' : subTeks(u.sub)) + '</td><td><label class="sw"><input type="checkbox" role="switch" data-udash aria-label="Dashboard & Rekap untuk ' + esc(u.nama) + '"' + (dashAkun(u) ? ' checked' : '') + '><i></i><span>' + (dashAkun(u) ? 'Bisa' : 'Tidak') + '</span></label></td><td>' + esc(u.zona || '—') + '</td><td>' +
          (u.aktif ? (u.terkunci ? '<span class="pill p-warn">' + ic('lock', 's16') + ' Terkunci</span>' : u.wajibGanti ? '<span class="pill p-info">Menunggu ganti PIN</span>' : '<span class="pill p-ok">Aktif</span>') : '<span class="pill p-lock">Nonaktif</span>') +
          '</td><td><div class="row"><button class="btn btn-sm btn-sec" data-ua="edit">Ubah</button><button class="btn btn-sm btn-sec" data-ua="pin">' + ic('key', 's16') + ' Reset PIN</button></div></td></tr>').join('') + '</tbody></table></div>';
      $('#uList').onchange = async e => {
        const c = e.target.closest('[data-udash]'); if (!c) return;
        const u = us.find(x => x.username === c.closest('[data-u]').dataset.u), mau = c.checked, tx = c.parentNode.querySelector('span');
        c.disabled = true;
        try {
          await api('admin.users.dash', { username: u.username, boleh: mau });
          u.dash = mau; tx.textContent = mau ? 'Bisa' : 'Tidak';
          if (f.username.value === u.username) f.dash.checked = mau;
          toast('Dashboard & Rekap ' + (mau ? 'dibuka' : 'ditutup') + ' untuk ' + u.nama + '.');
          if (u.username === Session.get().user.username) refreshBoot();
        } catch (ex) { c.checked = !mau; toast(ex.message, 'err'); }
        c.disabled = false;
      };
      $('#uList').onclick = async e => {
        const b = e.target.closest('[data-ua]'); if (!b) return;
        const u = us.find(x => x.username === b.closest('[data-u]').dataset.u);
        if (b.dataset.ua === 'edit') { fill(u); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        if (b.dataset.ua === 'pin' && await confirmSheet('Reset PIN ' + u.username + '?', 'PIN lama tidak berlaku lagi, akun dibuka bila terkunci, dan semua sesi pengguna ini dicabut.', 'Reset PIN', true)) {
          try { const r = await api('admin.users.resetPin', { username: u.username }); Cache.users = null; loadUsers(); pinSheet(r.username, r.pin, false); } catch (ex) { toast(ex.message, 'err'); }
        }
      };
    }
    loadUsers();
  }
  function tMaster() {
    const J = [['UNIT', 'Unit alat berat', 'No. unit'], ['TIPE_UNIT', 'Tipe unit', 'Tipe'], ['KATEGORI', 'Kategori aktivitas', 'Kategori'], ['KENDALA', 'Jenis kendala', 'Jenis'], ['KOMPONEN_BD', 'Komponen breakdown', 'Komponen'], ['SHIFT', 'Shift', 'Kode shift'], ['WATERFILL', 'Waterfill & pagu harian', 'Nama waterfill'], ['GRAVEL_AREA', 'Area stock gravel', 'Nama area'], ['GRAVEL_MATERIAL', 'Material gravel', 'Kode material'], ['GRAVEL_TITIK', 'Area di luar jalan (laporan harian, Laporan BD, gravel)', 'Nama area'], ['RTP_AREA', 'RTP: area', 'Nama area'], ['RTP_KEGIATAN', 'RTP: kegiatan bawaan', 'Kegiatan']];
    const kmG = g => { const p = String(g).split('-').map(Number); return p.length === 2 && isFinite(p[0]) && isFinite(p[1]) ? 'Km ' + fNum(p[0] / 1000, p[0] % 1000 ? 1 : 0) + ' – ' + fNum(p[1] / 1000, p[1] % 1000 ? 1 : 0) : g; };
    const all = App.boot.master;
    $('#aBody').innerHTML = '<div class="banner info">' + ic('alert') + '<span>Item yang sudah dipakai tidak dihapus, melainkan dinonaktifkan agar laporan lama tetap utuh. Item nonaktif tidak muncul di form input.</span></div>' +
      '<div class="charts2 eq">' + J.map(j => '<section class="card"><h2 class="t-md c-primary" style="margin-bottom:12px">' + j[1] + '</h2>' +
        '<div class="stack sm">' + all.filter(m => m.j === j[0]).map(m => '<div class="sub" style="flex-direction:row;align-items:center;justify-content:space-between"><span><b>' + esc(m.k) + '</b>' + (m.l !== m.k ? ' · ' + esc(m.l) : '') + (m.g ? ' <span class="cap">(' + (m.j === 'WATERFILL' ? 'pagu ' + fNum(+m.g) + ' m³/hari' : m.j === 'RTP_AREA' ? kmG(m.g) : esc(m.g)) + ')</span>' : '') + '</span>' +
          '<button class="btn btn-sm ' + (m.a ? 'btn-sec' : 'btn-ghost') + '" data-tog="' + esc(j[0]) + '|' + esc(m.k) + '">' + (m.a ? '<span class="pill p-ok">Aktif</span> Nonaktifkan' : '<span class="pill p-lock">Nonaktif</span> Aktifkan') + '</button></div>').join('') + '</div>' +
        '<form class="row wrap" data-add="' + j[0] + '" style="margin-top:12px;align-items:flex-end">' +
        (j[0] === 'RTP_KEGIATAN' ? '<label class="field" style="flex:1 1 130px"><span>Area</span><select class="in" name="grup" required>' + M('RTP_AREA').map(a => opt(a.k, a.k)).join('') + '</select></label><label class="field" style="flex:1 1 100%"><span>Kegiatan</span><textarea class="in" name="label" rows="2" maxlength="300" required></textarea></label>' : '<label class="field" style="flex:1 1 120px"><span>' + j[2] + '</span><input class="in" name="kode" required maxlength="60"' + (j[0] === 'WATERFILL' ? ' list="wfList" placeholder="Waterfill Km 35"><datalist id="wfList">' + all.filter(m => m.j === 'WATERFILL').map(m => '<option value="' + esc(m.k) + '">').join('') + '</datalist' : '') + '></label>') +
        (j[0] === 'RTP_AREA' ? ['Dari Km', 'Sampai Km'].map((t, i) => '<label class="field" style="flex:1 1 90px"><span>' + t + '</span><input class="in num" name="km' + (i + 1) + '" type="number" min="0" max="78" step="0.1" required inputmode="decimal"></label>').join('') : '') +
        (j[0] === 'GRAVEL_TITIK' ? '<label class="field" style="flex:1 1 130px"><span>Kategori</span><select class="in" name="grup" required>' + ['Camp', 'Workshop', 'CSA', 'Waterfill', 'Akses ROM', 'Parking Bay', 'Other'].map(k => '<option>' + k + '</option>').join('') + '</select></label>' : '') +
        (j[0] === 'WATERFILL' ? '<label class="field" style="flex:1 1 110px"><span>Pagu (m³/hari)</span><input class="in num" name="grup" type="number" min="1" step="1" required inputmode="numeric"></label>' : '') +
        (j[0] === 'SHIFT' || j[0] === 'UNIT' ? '<label class="field" style="flex:1 1 140px"><span>Label</span><input class="in" name="label" placeholder="' + (j[0] === 'SHIFT' ? 'Shift 3 (Malam)' : 'opsional') + '"></label>' : '') +
        (j[0] === 'UNIT' ? '<label class="field" style="flex:1 1 140px"><span>Tipe</span><select class="in" name="grup">' + M('TIPE_UNIT', true).map(t => opt(t.k, t.l)).join('') + '</select></label>' : '') +
        '<button class="btn btn-primary">' + ic('plus', 's16') + (j[0] === 'WATERFILL' ? ' Simpan' : ' Tambah') + '</button></form>' + (j[0] === 'RTP_AREA' ? '<p class="cap" style="margin:8px 0 0">Ketik nama yang sudah ada untuk mengubah batas Km-nya, misalnya PATROL ZONA 3. Pos patrol muncul di Input Laporan dan di lembar PKH Patrol. Tulisan CSA di belakang batas Km ikut tercetak di kolom Area; tulisan itu hilang bila batas Km-nya diubah lewat form ini.</p>' : j[0] === 'WATERFILL' ? '<p class="cap" style="margin:8px 0 0">Ketik nama yang sudah ada untuk mengubah pagunya. Pagu baru berlaku untuk input berikutnya; data lama tetap memakai pagu saat diinput.</p>' : '') + '</section>').join('') + '</div>';
    const save = async d => { try { const r = await api('admin.master.save', d); App.boot.master = r.master; LS.set('boot:' + Session.get().user.username, App.boot); toast('Master disimpan.'); tMaster(); } catch (e) { toast(e.message, 'err'); } };
    $('#aBody').onclick = e => { const b = e.target.closest('[data-tog]'); if (!b) return; const [j, k] = b.dataset.tog.split('|'); const m = all.find(x => x.j === j && x.k === k); save({ jenis: j, kode: k, label: m.l, grup: m.g, aktif: !m.a }); };
    $('#aBody').onsubmit = e => { e.preventDefault(); const f = e.target, jn = f.dataset.add;
      if (jn === 'RTP_AREA') { const a = Math.round(+f.km1.value * 1000), b = Math.round(+f.km2.value * 1000); if (!(a < b)) { toast('Km awal harus lebih kecil dari Km akhir.', 'err'); return; } save({ jenis: jn, kode: f.kode.value.trim().toUpperCase(), label: 'Km ' + f.km1.value + ' - Km ' + f.km2.value, grup: a + '-' + b, aktif: true }); return; }
      if (jn === 'RTP_KEGIATAN') { const g = f.grup.value, n = all.filter(m => m.j === jn && m.g === g).reduce((x, m) => Math.max(x, +(/(\d+)$/.exec(m.k) || [0, 0])[1]), 0) + 1; save({ jenis: jn, kode: g + ' ' + String(n).padStart(2, '0'), label: f.label.value.trim(), grup: g, aktif: true }); return; }
      save({ jenis: f.dataset.add, kode: f.kode.value.trim(), label: f.label ? f.label.value.trim() : '', grup: f.grup ? f.grup.value.trim() : '', aktif: true }); };
  }
  // ---------------------------------------------------------------- V1.3: segmen jalan berversi
  function tSegmen(editMulai) {
    const vers = segVersi(), now = segAt();
    const staTx = m => m % 1000 ? sta(m) : String(m / 1000);
    const verCard = v => {
      const st = v === now ? '<span class="pill p-ok">Berlaku sekarang</span>' : v.mulai > todayWIB() ? '<span class="pill p-info">Terjadwal</span>' : '<span class="pill p-lock">Riwayat</span>';
      return '<section class="card seg-ver" data-v="' + esc(v.mulai) + '"><div class="row between wrap" style="gap:8px"><h3 class="t-md c-primary" style="margin:0">' + (v.mulai === '2000-01-01' ? 'Versi awal (semua data lama)' : 'Berlaku mulai ' + fTgl(v.mulai)) + '</h3>' + st + '</div>' +
        '<div class="rm-scroll compact" style="margin:10px 0 6px">' + routeMap({ compact: true, zones: v.seg.map(x => ({ a: x[0], b: x[1], k: x[2] })) }) + '</div>' +
        '<div class="seg-list">' + v.seg.map(x => '<span class="zp"><i style="background:' + (ZONE_STYLE[x[2]] || ZONE_STYLE.SHR).bg + '"></i><b>' + esc(x[2] === 'NA' ? 'Tidak dipakai' : x[2]) + '</b> <span class="num">' + staTx(x[0]) + ' – ' + staTx(x[1]) + '</span></span>').join('') +
        (isBypassSeg(v.seg) ? '<span class="zp"><b>Lewat bypass Km 27–32</b> <span class="cap">32+000 langsung 36+000</span></span>' : '') + '</div>' +
        '<div class="row wrap" style="margin-top:10px"><button class="btn btn-sm btn-sec" data-sv="edit">' + ic('pencil', 's16') + ' Ubah</button><button class="btn btn-sm btn-sec" data-sv="copy">' + ic('plus', 's16') + ' Jadikan dasar versi baru</button>' +
        (v.mulai === '2000-01-01' ? '' : '<button class="btn btn-sm btn-danger" data-sv="del">Hapus versi</button>') + '</div></section>';
    };
    $('#aBody').innerHTML = '<div class="banner info">' + ic('alert') + '<span><b>Segmen berversi:</b> buat versi baru dengan tanggal berlaku setiap kali batas UHR/SHR/LNR berubah. Laporan & penggunaan gravel memakai versi yang berlaku pada tanggalnya, jadi rekap bulan lalu tidak ikut berubah.</span></div>' +
      '<section class="card" id="segEd"></section>' +
      '<h2 class="t-md c-primary" style="margin:8px 0 0">Daftar versi</h2>' + vers.slice().reverse().map(verCard).join('');
    const ed = $('#segEd');
    const open = (base, mulaiLama) => {
      let rows = base.seg.map(x => [x[0], x[1], x[2]]);
      const draw = () => {
        const valid = segCek(rows);
        ed.innerHTML = '<h2 class="t-md c-primary" style="margin-bottom:4px">' + (mulaiLama ? 'Ubah versi ' + (mulaiLama === '2000-01-01' ? 'awal' : fTgl(mulaiLama)) : 'Versi segmen baru') + '</h2>' +
          '<p class="b-md muted" style="margin:0 0 12px">Isi STA akhir tiap segmen (Km+meter). STA awal otomatis = akhir segmen sebelumnya; segmen terakhir selalu sampai 78+000.</p>' +
          '<div class="grid2" style="max-width:520px"><label class="field"><span>Berlaku mulai</span><input class="in" type="date" id="sgMulai" value="' + esc(mulaiLama || base.next || todayWIB()) + '"' + (mulaiLama === '2000-01-01' ? ' disabled' : '') + '></label></div>' +
          '<div class="tbl-wrap" style="margin-top:12px"><table class="tbl seg-tbl"><thead><tr><th>#</th><th>STA awal</th><th>STA akhir</th><th>Zona</th><th></th></tr></thead><tbody>' +
          rows.map((x, i) => '<tr data-i="' + i + '"><td class="num">' + (i + 1) + '</td><td class="num">' + sta(x[0]) + '</td><td>' + (i === rows.length - 1 ? '<span class="num">78+000</span>' :
            '<span class="sta-in"><input class="in num" data-sk="km" inputmode="numeric" maxlength="2" value="' + Math.floor(x[1] / 1000) + '" aria-label="Km akhir segmen ' + (i + 1) + '"><b>+</b><input class="in num" data-sk="m" inputmode="numeric" maxlength="3" value="' + String(x[1] % 1000).padStart(3, '0') + '" aria-label="Meter akhir segmen ' + (i + 1) + '"></span>') + '</td>' +
            '<td><select class="in" data-sk="z" aria-label="Zona segmen ' + (i + 1) + '">' + [['SHR', 'SHR'], ['UHR', 'UHR'], ['LNR', 'LNR'], ['BYPASS', 'BYPASS (Km 27–32)'], ['NA', 'Tidak dipakai']].map(z => '<option value="' + z[0] + '"' + (z[0] === x[2] ? ' selected' : '') + '>' + z[1] + '</option>').join('') + '</select></td>' +
            '<td><div class="row" style="gap:4px"><button type="button" class="btn btn-sm btn-sec" data-sr="split" title="Bagi segmen ini menjadi dua" aria-label="Bagi segmen ' + (i + 1) + '">' + ic('plus', 's16') + '</button>' + (rows.length > 1 ? '<button type="button" class="btn btn-sm btn-ghost" data-sr="del" title="Gabung ke segmen sebelumnya" aria-label="Hapus segmen ' + (i + 1) + '">' + ic('trash', 's16') + '</button>' : '') + '</div></td></tr>').join('') +
          '</tbody></table></div>' +
          (isBypassSeg(rows) ? '<div class="seg-byp"><span class="b-md"><b>Lewat bypass Km 27–32:</b> STA 32+000 langsung 36+000, jalur lama Km 27–36 tidak dipakai.</span><button type="button" class="btn btn-sm btn-sec" data-byp="off">Kembali ke jalur lama</button></div>'
            : '<div class="seg-byp"><span class="b-md">Jalur Km 27–36 lewat jalan lama.</span><button type="button" class="btn btn-sm btn-sec" data-byp="on">' + ic('map', 's16') + ' Pakai bypass Km 27–32</button></div>') +
          '<div class="rm-scroll compact" style="margin:12px 0 4px">' + routeMap({ compact: true, zones: rows.map(x => ({ a: x[0], b: x[1], k: x[2] })) }) + '</div>' +
          '<div id="sgErr">' + (valid ? '<div class="ferr">' + esc(valid) + '</div>' : '') + '</div>' +
          '<div class="row" style="margin-top:12px"><button class="btn btn-primary" id="sgSave"' + (valid ? ' disabled' : '') + '>Simpan versi</button><button class="btn btn-ghost" id="sgBatal">Batal</button></div>';
      };
      const fix = () => { for (let i = 0; i < rows.length; i++) { rows[i][0] = i ? rows[i - 1][1] : 0; if (i === rows.length - 1) rows[i][1] = 78000; } };
      ed.oninput = e => { const tr = e.target.closest('tr[data-i]'); if (!tr || !e.target.dataset.sk || e.target.dataset.sk === 'z') return; const i = +tr.dataset.i, km = tr.querySelector('[data-sk=km]'), m = tr.querySelector('[data-sk=m]'); rows[i][1] = (+km.value.replace(/\D/g, '') || 0) * 1000 + (+m.value.replace(/\D/g, '') || 0); };
      ed.onchange = e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; if (e.target.dataset.sk === 'z') rows[+tr.dataset.i][2] = e.target.value; fix(); draw(); };
      ed.onclick = async e => {
        const by = e.target.closest('[data-byp]');
        if (by) { // V1.4.1
          if (by.dataset.byp === 'on') rows = segBypass(rows, 'BYPASS'); // V1.4.2
          else rows = segBypass(rows, 'SHR').map(x => x[2] === 'NA' ? [x[0], x[1], 'SHR'] : x).reduce((g, x) => { const l = g[g.length - 1]; if (l && l[2] === x[2] && l[1] === x[0]) l[1] = x[1]; else g.push(x.slice()); return g; }, []);
          fix(); draw(); return;
        }
        const b = e.target.closest('[data-sr]');
        if (b) { const i = +b.closest('tr').dataset.i; if (b.dataset.sr === 'split') { const x = rows[i], mid = Math.round((x[0] + x[1]) / 2000) * 1000 || x[0] + 500; rows.splice(i + 1, 0, [mid, x[1], x[2]]); rows[i][1] = mid; } else { rows.splice(i, 1); } fix(); draw(); return; }
        if (e.target.closest('#sgBatal')) { ed.innerHTML = ''; ed.hidden = true; return; }
        if (e.target.closest('#sgSave')) {
          const mulai = $('#sgMulai').value; const err = segCek(rows); if (err) return;
          if (!mulai) { $('#sgErr').innerHTML = '<div class="ferr">Isi tanggal berlaku.</div>'; return; }
          try {
            const r = await api('seg.save', { mulai, mulaiLama: mulaiLama || '', seg: rows });
            App.boot.segmen = r.segmen; LS.set('boot:' + Session.get().user.username, App.boot); toast('Segmen jalan disimpan.'); tSegmen();
          } catch (ex) { $('#sgErr').innerHTML = '<div class="ferr">' + esc(ex.message) + '</div>'; }
        }
      };
      ed.hidden = false; fix(); draw(); ed.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    ed.hidden = true;
    $('#aBody').onclick = async e => {
      const b = e.target.closest('[data-sv]'); if (!b) return;
      const v = vers.find(x => x.mulai === b.closest('[data-v]').dataset.v); if (!v) return;
      if (b.dataset.sv === 'edit') open(v, v.mulai);
      if (b.dataset.sv === 'copy') open({ seg: v.seg, next: todayWIB() > v.mulai ? todayWIB() : tglPlus(v.mulai, 1) }, '');
      if (b.dataset.sv === 'del' && await confirmSheet('Hapus versi ' + fTgl(v.mulai) + '?', 'Data pada tanggal tersebut akan memakai versi sebelumnya. Tercatat di Audit Log.', 'Hapus versi', true)) {
        try { const r = await api('seg.delete', { mulai: v.mulai }); App.boot.segmen = r.segmen; LS.set('boot:' + Session.get().user.username, App.boot); toast('Versi dihapus.'); tSegmen(); } catch (ex) { toast(ex.message, 'err'); }
      }
    };
    if (editMulai) { const v = vers.find(x => x.mulai === editMulai); if (v) open(v, v.mulai); }
  }
  /** Validasi versi segmen di perangkat (sama dengan server). '' = valid. */
  function segCek(rows) {
    for (let i = 0; i < rows.length; i++) {
      const x = rows[i];
      if (!(x[1] > x[0])) return 'Segmen ke-' + (i + 1) + ': STA akhir (' + sta(x[1]) + ') harus lebih besar dari STA awal (' + sta(x[0]) + ').';
      if (x[1] > 78000) return 'Segmen ke-' + (i + 1) + ': STA akhir maksimal 78+000.';
      if (i < rows.length - 1 && x[1] % 1000 > 999) return 'Meter 0–999.';
      if (x[2] === 'NA' && !(x[0] === BYPASS_LEWAT[0] && x[1] === BYPASS_LEWAT[1])) return 'Segmen ke-' + (i + 1) + ': "Tidak dipakai" hanya untuk 32+000 – 36+000 (dilewati bypass Km 27–32).';
      if (x[2] === 'BYPASS' && !(x[0] >= 27000 && x[1] <= BYPASS_LEWAT[0])) return 'Segmen ke-' + (i + 1) + ': zona BYPASS hanya untuk STA 27+000 – 32+000.';
    }
    if (rows.some(x => x[2] === 'BYPASS') && !isBypassSeg(rows)) return 'Zona BYPASS dipakai bersama segmen 32+000 – 36+000 "Tidak dipakai". Tekan Pakai bypass Km 27–32.';
    return '';
  }
  /** V1.4.1: ubah daftar segmen menjadi versi bypass (Km 27–32 = zonaByp, 32–36 = tidak dipakai) — sama dengan segBypass_ di backend. */
  function segBypass(rows, zonaByp) {
    const cut = [27000, BYPASS_LEWAT[0], BYPASS_LEWAT[1]], out = [];
    rows.forEach(x => { let a = x[0]; cut.forEach(c => { if (c > a && c < x[1]) { out.push([a, c, x[2]]); a = c; } }); out.push([a, x[1], x[2]]); });
    const res = out.map(x => x[0] >= 27000 && x[1] <= BYPASS_LEWAT[0] ? [x[0], x[1], zonaByp] : x[0] >= BYPASS_LEWAT[0] && x[1] <= BYPASS_LEWAT[1] ? [x[0], x[1], 'NA'] : x);
    const gab = []; res.forEach(x => { const l = gab[gab.length - 1]; if (l && l[2] === x[2] && l[1] === x[0]) l[1] = x[1]; else gab.push(x.slice()); });
    return gab;
  }
  function tGuide() {
    let items = (App.boot.panduan || []).map(p => ({ judul: p.judul, isi: p.isi }));
    const render = () => {
      $('#aBody').innerHTML = '<section class="card"><h2 class="t-md c-primary">Editor Panduan Lapangan</h2><p class="b-md muted" style="margin:4px 0 12px">Isi panduan tampil di menu Panduan untuk semua pengguna. Perubahan berlaku tanpa mengubah kode.</p><div class="stack" id="gList">' +
        items.map((it, i) => '<div class="sub" data-i="' + i + '"><div class="row between"><span class="l-md">Bagian ' + (i + 1) + '</span><div class="row"><button type="button" class="btn btn-sm btn-sec" data-g="up" aria-label="Naikkan"' + (i ? '' : ' disabled') + '>▲</button><button type="button" class="btn btn-sm btn-sec" data-g="down" aria-label="Turunkan"' + (i < items.length - 1 ? '' : ' disabled') + '>▼</button><button type="button" class="btn btn-sm btn-danger" data-g="del">Hapus</button></div></div>' +
          '<input class="in" data-f="judul" value="' + esc(it.judul) + '" placeholder="Judul" maxlength="150"><textarea class="in" data-f="isi" rows="4" maxlength="5000" placeholder="Isi panduan">' + esc(it.isi) + '</textarea></div>').join('') +
        '</div><div class="row" style="margin-top:12px"><button class="btn btn-dash" id="gAdd" style="flex:1">' + ic('plus') + ' Tambah bagian</button><button class="btn btn-primary" id="gSave">Simpan panduan</button></div></section>';
      $('#gList').oninput = e => { const r = e.target.closest('[data-i]'); if (r) items[+r.dataset.i][e.target.dataset.f] = e.target.value; };
      $('#gList').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; const i = +b.closest('[data-i]').dataset.i; if (b.dataset.g === 'del') items.splice(i, 1); if (b.dataset.g === 'up') items.splice(i - 1, 0, items.splice(i, 1)[0]); if (b.dataset.g === 'down') items.splice(i + 1, 0, items.splice(i, 1)[0]); render(); };
      $('#gAdd').onclick = () => { items.push({ judul: '', isi: '' }); render(); };
      $('#gSave').onclick = async () => { try { const r = await api('admin.panduan.save', { items }); App.boot.panduan = r.panduan; LS.set('boot:' + Session.get().user.username, App.boot); toast('Panduan disimpan.'); } catch (e) { toast(e.message, 'err'); } };
    };
    render();
  }
  async function tSettings() {
    const S = App.boot.settings;
    const F = [['EDIT_JAM', 'Jendela edit laporan (jam)', 'Batas waktu pembuat laporan mengubah, membatalkan, atau menambah foto.'], ['MUNDUR_HARI', 'Batas tanggal mundur (hari)', 'Tanggal kerja paling lama ke belakang untuk laporan harian, input air, dan LPH yang diisi pengawas.'], ['AMBANG_AIR', 'Ambang waspada air (% pagu)', 'Penggunaan air harian ≥ nilai ini ditandai WASPADA; di atas 100% = OVER PAGU.'], ['GRAVEL_MENIPIS', 'Batas stok gravel menipis (m³)', 'Sisa stock area × material di bawah nilai ini ditandai Menipis.'], ['GRAVEL_MUNDUR_HARI', 'Batas tanggal mundur input gravel (hari)', 'Transaksi gravel boleh diinput untuk tanggal sejauh ini ke belakang.'], ['MAKS_FOTO', 'Maksimal foto per laporan', 'Jumlah foto lapangan per laporan.'], ['MAKS_FOTO_KB', 'Batas ukuran foto (KB)', 'Setelah dikompres di ponsel.'], ['MAKS_GAGAL_LOGIN', 'Batas gagal login', 'Akun dikunci setelah gagal berturut-turut.'], ['KUNCI_MENIT', 'Lama kunci akun (menit)', ''], ['SESI_JAM', 'Masa sesi (jam)', 'Berlaku untuk login berikutnya.'], ['RIWAYAT_N', 'Jumlah aktivitas di Historical Maintenance', ''], ['BATAS_EKSPOR', 'Batas baris per ekspor', ''], ['JENDELA_DATA_HARI', 'Jendela data cepat (hari)', 'Data lebih lama diambil dari arsip (lebih lambat).']];
    $('#aBody').innerHTML = '<section class="card"><h2 class="t-md c-primary" style="margin-bottom:12px">Pengaturan sistem</h2><form id="sF"><div class="filters">' +
      F.map(f => '<label class="field"><span>' + f[1] + '</span><input class="in num" type="number" min="0" name="' + f[0] + '" value="' + esc(S[f[0]]) + '">' + (f[2] ? '<span class="cap" style="font-weight:500">' + f[2] + '</span>' : '') + '</label>').join('') +
      '</div><div class="row" style="margin-top:16px"><button class="btn btn-primary">Simpan pengaturan</button></div></form></section>' +
      (S.DOK_DIBUAT_RM === undefined ? '' : '<section class="card"><h2 class="t-md c-primary">Dokumen PKH dan LPH Road Maintenance</h2><form id="dF" class="row wrap" style="align-items:flex-end;margin-top:12px"><label class="field" style="flex:1 1 260px"><span>Dibuat oleh</span><input class="in" name="nama" maxlength="60" value="' + esc(S.DOK_DIBUAT_RM) + '" placeholder="' + esc((App.boot.dop && App.boot.dop.dibuat) || 'Pembuat rencana') + '"><span class="cap" style="font-weight:500">Kosong = nama akun Section Head. LPH yang sudah dikirim tidak berubah.</span></label><button class="btn btn-sec">Simpan nama</button></form></section>') +
      '<section class="card"><div class="row between"><h2 class="t-md c-primary">Notifikasi WhatsApp</h2><span class="pill p-lock">Disiapkan untuk v2</span></div><p class="b-md muted">Sesuai PRD, notifikasi WhatsApp belum aktif di versi 1. Token Fonnte dapat disimpan sekarang; nilainya disimpan di Script Properties dan hanya ditampilkan tersamar.</p>' +
      '<form id="tF" class="row wrap" style="align-items:flex-end"><label class="field" style="flex:1 1 260px"><span>Token Fonnte <span class="cap" id="tStat"></span></span><input class="in" name="tok" type="password" autocomplete="off" placeholder="Kosongkan = tidak berubah"></label><button class="btn btn-sec">Simpan token</button></form></section>';
    $('#sF').onsubmit = async e => { e.preventDefault(); const v = {}; F.forEach(f => { v[f[0]] = e.target[f[0]].value; }); try { const r = await api('admin.settings.save', { values: v }); App.boot.settings = r.settings; LS.set('boot:' + Session.get().user.username, App.boot); toast('Pengaturan disimpan.'); } catch (ex) { toast(ex.message, 'err'); } };
    if ($('#dF')) $('#dF').onsubmit = async e => { e.preventDefault(); try { await api('admin.settings.save', { values: { DOK_DIBUAT_RM: e.target.nama.value.trim() } }); await refreshBoot(); toast('Nama pembuat disimpan.', 'ok'); if ($('#dF')) tSettings(); } catch (ex) { toast(ex.message, 'err'); } };
    const st = s => { if ($('#tStat')) $('#tStat').textContent = s.FONNTE_TOKEN && s.FONNTE_TOKEN.ada ? '· tersimpan ' + s.FONNTE_TOKEN.samar : '· belum diisi'; };
    api('admin.secret.status', {}).then(st).catch(() => { });
    $('#tF').onsubmit = async e => { e.preventDefault(); try { st(await api('admin.secret.save', { values: { FONNTE_TOKEN: e.target.tok.value } })); e.target.tok.value = ''; toast('Token disimpan.'); } catch (ex) { toast(ex.message, 'err'); } };
  }
  async function tAudit() {
    $('#aBody').innerHTML = '<section class="card"><div class="row between wrap" style="margin-bottom:12px"><h2 class="t-md c-primary">Audit Log (300 terbaru)</h2><div class="row"><input class="in" type="search" id="aQ" placeholder="Cari pengguna, aksi, ID..." style="min-width:220px"><button class="btn btn-sm btn-ghost" id="aRef">' + ic('refresh', 's16') + '</button></div></div><div id="aList"><div class="sk" style="height:200px"></div></div></section>';
    const draw = () => {
      const q = $('#aQ').value.toLowerCase();
      const rows = (Cache.audit || []).filter(r => !q || r.join(' ').toLowerCase().indexOf(q) >= 0);
      $('#aList').innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>ID</th><th>Ringkasan</th></tr></thead><tbody>' +
        rows.map(r => '<tr><td>' + fWaktu(r[0]) + '</td><td>' + esc(r[1]) + '</td><td><span class="pill ' + (/GAGAL|BATAL|HAPUS|RESET|LAMBAT/.test(r[2]) ? 'p-warn' : 'p-info') + '">' + esc(r[2]) + '</span></td><td>' + esc(r[3]) + '</td><td class="idtag">' + esc(r[4]) + '</td><td class="wrap">' + esc(r[5]) + '</td></tr>').join('') + '</tbody></table></div>';
    };
    const load = async () => { try { Cache.audit = (await api('admin.audit.list', { limit: 300 })).rows; if ($('#aList')) draw(); } catch (e) { if ($('#aList')) $('#aList').innerHTML = '<div class="ferr">' + esc(e.message) + '</div>'; } };
    $('#aQ').oninput = debounce(draw, 150); $('#aRef').onclick = load;
    if (Cache.audit) draw();
    load();
  }
  function tMigrasi() {
    $('#aBody').innerHTML = '<section class="card"><h2 class="t-md c-primary">Migrasi dari spreadsheet RAMS (versi lama)</h2>' +
      '<p class="b-md muted">Dipakai saat pindah dari akun Gmail pribadi ke akun khusus aplikasi. Spreadsheet lama hanya dibaca. Aman diulang (tidak menggandakan data). Langkah: bagikan spreadsheet lama ke akun ini → <b>Pindai</b> → <b>Jalankan</b> → ulangi Jalankan tepat sebelum pindah (delta-sync).</p>' +
      '<form id="mF" class="row wrap" style="align-items:flex-end"><label class="field" style="flex:1 1 320px"><span>ID atau URL spreadsheet lama</span><input class="in" name="src" required placeholder="https://docs.google.com/spreadsheets/d/..."></label>' +
      '<button class="btn btn-sec" data-m="pindai">' + ic('search', 's16') + ' Pindai (simulasi)</button><button class="btn btn-primary" data-m="jalan">' + ic('upload', 's16') + ' Jalankan migrasi</button></form><div id="mRes" style="margin-top:12px"></div></section>';
    let mode = 'pindai';
    $('#mF').onclick = e => { const b = e.target.closest('[data-m]'); if (b) mode = b.dataset.m; };
    $('#mF').onsubmit = async e => {
      e.preventDefault();
      if (mode === 'jalan' && !(await confirmSheet('Jalankan migrasi?', 'Data dari spreadsheet lama akan ditambahkan / diperbarui ke database aplikasi ini. Spreadsheet lama tidak diubah.', 'Jalankan'))) return;
      $('#mRes').innerHTML = '<div class="sk" style="height:120px"></div>';
      try {
        const r = await api(mode === 'jalan' ? 'admin.migrasi.jalankan' : 'admin.migrasi.pindai', { sourceId: e.target.src.value.trim() }, { timeout: 330000 });
        $('#mRes').innerHTML = '<p class="b-md"><b>' + (r.dryRun ? 'Hasil pindai (belum ada yang ditulis)' : 'Migrasi selesai') + '</b> · sumber: ' + esc(r.sumber) + ' · ' + fNum(r.ms / 1000, 1) + ' dtk</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sheet</th><th class="r">Baris sumber</th><th class="r">Tambah</th><th class="r">Perbarui</th><th class="r">Lewati</th><th>Catatan</th></tr></thead><tbody>' +
          r.hasil.map(h => '<tr><td>' + esc(h.sheet) + '</td><td class="r">' + fNum(h.sumber || 0) + '</td><td class="r">' + fNum(h.tambah || 0) + '</td><td class="r">' + fNum(h.perbarui || 0) + '</td><td class="r">' + fNum(h.lewati || 0) + '</td><td>' + esc(h.catatan || '') + '</td></tr>').join('') + '</tbody></table></div>';
        if (!r.dryRun) { await syncNow(false); }
      } catch (ex) { $('#mRes').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(ex.message) + '</span></div>'; }
    };
  }

  return { dsMeta, dsApply, dsUpsert, hasDs, reset, hapus, kmHistory, areaList, unitList, dash, rekap, admin, ensure, rows: () => (D ? D.rows : []) };
})();
window.Review = Review;
