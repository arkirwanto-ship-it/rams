/* HARPA (dulu RAMS) V1.5, diperbarui V1.6.4 — Daily Operation Plan (DOP) & Laporan Pekerjaan Harian (LPH).
   DopUI.plan()  = menu Daily Plan (tempel teks WA → pratinjau → simpan)
   DopUI.lph()   = menu LPH (dirakit dari Laporan Harian yang cocok dengan job DOP)
   DopUI.pilihRencana(F) = kartu "Rencana hari ini" di form Laporan Harian */
window.DopUI = (() => {
  const T = DopTeks;
  const ST = { OK: ['Terlaksana', 'p-ok', 'check'], SBG: ['Terlaksana sebagian', 'p-warn', 'clock'], TDK: ['Tidak terlaksana', 'p-err', 'x'], CEK: ['Perlu dicek', 'p-warn', 'alert'], BELUM: ['Belum ada laporan', 'p-lock', 'clock'] };
  const ISSUE = () => (App.boot && App.boot.dop && App.boot.dop.issue) || ['Delay BD', 'Delay rain', 'Tidak ada operator', 'Menunggu material', 'Perubahan prioritas', 'Lainnya'];
  const CARA = { REF: '', COCOK: '', TAUT: 'Ditautkan manual', UNIT: 'Lokasi beda dari rencana', LOKASI: 'Unit beda dari rencana' };
  const bolehDop = () => App.rc === 'UH' || App.rc === 'ADM';
  const bolehInput = () => App.rc === 'GL' || App.rc === 'UH';
  const unitM = () => M('UNIT', true).map(m => m.k), wfM = () => M('WATERFILL').map(m => m.k);
  const tipeOf = no => (M('UNIT', true).find(m => m.k === no) || {}).g || '';
  const wfAngka = w => (/\d+/.exec(w) || [w])[0];
  const katLabel = j => j.jenis === 'WTF' ? 'Waterfill' : j.kategori;
  const jobIkon = j => j.jenis === 'WTF' ? tile('drop', 'blue', 'soft', 'md') : j.jenis === 'RUTIN' ? tile(j.kategori === 'Penyiraman' ? 'truck' : 'eye', 'blue', 'soft', 'md') : catTile(j.kategori, 'soft', 'md');
  // V1.6.3: pekerjaan rutin pengawas (penyiraman + 2 observasi). Hanya bila server sudah V1.6.3, server lama menolaknya
  const adaRutin = () => !!(App.boot && App.boot.siap && App.boot.siap.rm !== undefined), rutin = j => j.jenis === 'RUTIN', siram = j => rutin(j) && j.kategori === 'Penyiraman';
  const wtM = () => M('UNIT', true).filter(m => /^WT\b/i.test(m.k)).map(m => m.k).sort((a, b) => parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10));
  const normA = s => String(s || '').toLowerCase().replace(/&/g, ' dan ').replace(/[^a-z0-9]+/g, ' ').trim(), kodeA = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=.)/, '');
  /** Nomor WT & LV untuk pekerjaan rutin satu area: isi rencana yang sedang dibuka, lalu rencana terakhir, lalu LV = nomor di belakang nama pengawas. */
  function rutinIsi(a, D) {
    const g = (D && D.rutin) || { wt: {}, lv: {} }, R = ((D && D.rows) || []).filter(r => rutin(r) && normA(r.area) === normA(a.area)), s = R.find(siram), l = R.find(r => !siram(r) && kodeA(r.kode) === kodeA(a.kode) && normA(r.pengawas) === normA(a.pengawas));
    return { wt: (s && s.unit.length ? s.unit : g.wt[normA(a.area)] || []).slice(), lv: (l && l.unit[0]) || g.lv[normA(a.pengawas) + '|' + kodeA(a.kode)] || (/^\d{1,4}$/.test(String(a.kode || '').trim()) ? T.lvRapi(a.kode) : '') };
  }
  const hariNama = t => HARI[new Date(t + 'T00:00:00Z').getUTCDay()];

  // ---------------------------------------------------------------- cache perangkat (dibuka saat offline)
  const Kas = {
    get(k) { const c = LS.get('dopkas') || {}; return c[k] ? c[k].d : null; },
    set(k, d) { const c = LS.get('dopkas') || {}; c[k] = { t: Date.now(), d }; Object.keys(c).sort((a, b) => c[b].t - c[a].t).slice(8).forEach(x => delete c[x]); LS.set('dopkas', c); }
  };
  async function ambil(aksi, tgl, shift) {
    const k = aksi + tgl + shift;
    try { const d = await api(aksi, { tanggal: tgl, shift }); Kas.set(k, d); d.offline = false; return d; }
    catch (e) { const d = e.code === 'NET' && Kas.get(k); if (!d) throw e; d.offline = true; return d; }
  }

  // ---------------------------------------------------------------- bilah tanggal (dipakai kedua menu)
  function bilah(S, opt) {
    const q = opt.cepat.map(n => { const t = todayWIB(n); return '<button type="button" data-hari="' + t + '" aria-pressed="' + (S.tgl === t) + '">' + ({ '-1': 'Kemarin', 0: 'Hari ini', 1: 'Besok' })[n] + '</button>'; }).join('');
    return '<section class="card fbar dp-bar" data-fb="1" aria-label="Tanggal"><div class="dp-nav"><button type="button" class="dp-ar" data-geser="-1" aria-label="Hari sebelumnya">' + ic('chevl') + '</button>' +
      '<label class="dp-tgl"><span class="sr">Tanggal</span><input type="date" class="dp-date" value="' + S.tgl + '"' + (opt.maks ? ' max="' + opt.maks + '"' : '') + ' aria-label="Pilih tanggal"><b>' + hariNama(S.tgl) + '</b><span class="num">' + fTgl(S.tgl) + '</span></label>' +
      '<button type="button" class="dp-ar" data-geser="1" aria-label="Hari berikutnya"' + (opt.maks && S.tgl >= opt.maks ? ' disabled' : '') + '>' + ic('chevr') + '</button></div>' +
      '<div class="seg" role="group" aria-label="Pilih cepat">' + q + '</div>' + (opt.tanpaShift ? '' : '<div class="seg" role="group" aria-label="Shift">' + M('SHIFT').map(s => '<button type="button" data-shift="' + esc(s.k) + '" aria-pressed="' + (S.shift === s.k) + '">' + esc(s.k) + '</button>').join('') + '</div>') + '</section>';
  }
  function pasangBilah(page, S, ganti) {
    const b = $('.dp-bar', page); if (!b) return;
    b.addEventListener('click', e => { const h = e.target.closest('[data-hari],[data-geser],[data-shift]'); if (!h) return; if (h.dataset.hari) ganti(h.dataset.hari, S.shift); else if (h.dataset.geser) ganti(tglPlus(S.tgl, +h.dataset.geser), S.shift); else ganti(S.tgl, h.dataset.shift); });
    $('.dp-date', b).addEventListener('change', e => { if (e.target.value) ganti(e.target.value, S.shift); });
    const l = $('.dp-tgl', b); l.addEventListener('click', e => { const i = $('.dp-date', b); if (e.target !== i) { e.preventDefault(); try { i.showPicker(); } catch (x) { i.focus(); } } });
  }
  const kosong = (ikon, h, p, btn) => '<section class="card"><div class="empty">' + ic(ikon) + '<h3>' + h + '</h3><p class="b-md">' + p + '</p>' + (btn || '') + '</div></section>';
  const lokTeks = j => j.lokasi || (j.seg.length ? j.seg.map(s => 'STA ' + staR(s[0], s[1])).join(', ') : '');
  const zona = j => j.seg.length ? Array.from(new Set([].concat.apply([], j.seg.map(s => zonesIn(s[0], s[1], j.tgl))))).slice(0, 3).map(z => { const c = ZONE_STYLE[z] || ZONE_STYLE.NA; return '<span class="zpill" style="background:' + c.bg + ';color:' + c.fg + '">' + z + '</span>'; }).join('') : '';
  const kompPendek = k => (/\(([A-Z]{2,5})\)/.exec(k) || [0, k])[1];
  /** PIC di kartu: nama + kompetensi singkat. Yang belum terdaftar ditandai, karena di dokumen tercetak "-". */
  const picTeks = j => !j.tm ? '' : '<span class="dp-pic">' + ic('user', 's16') + 'PIC ' + esc(j.tm) + (j.pic ? (j.pic.every(p => p.k) ? ' <small>' + esc(Array.from(new Set(j.pic.map(p => kompPendek(p.k)))).join(', ')) + '</small>' : App.rc === 'GL' ? '' : ' <small class="kurang" title="' + esc(j.pic.filter(p => p.x).map(p => p.n + ': ' + p.x).join('. ')) + '">kompetensi belum ada</small>') : '') + '</span>';
  function rincian(j) {
    const u = j.jenis === 'WTF' ? j.unit.map(w => 'WTF ' + wfAngka(w)) : j.unit;
    return '<div class="dp-meta">' + (u.length ? '<span class="dp-units">' + u.map(x => '<i' + ((j.bd || []).indexOf(x) >= 0 ? ' class="bd" title="Unit breakdown / servis"' : '') + '>' + esc(x) + '</i>').join('') + '</span>' : '') +
      (lokTeks(j) ? '<span>' + ic('pin', 's16') + '<b class="num">' + esc(lokTeks(j)) + '</b>' + zona(j) + '</span>' : '') + picTeks(j) + '</div>' + (j.catatan ? '<p class="cap" style="margin:4px 0 0">' + esc(j.catatan) + '</p>' : '');
  }

  // ================================================================ DAILY OPERATION PLAN
  const P = { tgl: '', shift: '', data: null, draf: null, tm: 0 };
  const clone = o => JSON.parse(JSON.stringify(o));
  function keAreas(rows) {
    const o = [];
    rows.forEach(r => { let a = o.find(x => x.ai === r.ai); if (!a) o.push(a = { ai: r.ai, area: r.area, pengawas: r.pengawas, kode: r.kode, komp: r.komp, kompX: r.kompX, jobs: [] }); a.jobs.push({ id: r.id, atur: r.atur, pic: r.pic, risiko: r.risiko, jenis: r.jenis, kategori: r.kategori, kerja: r.kerja, unit: r.unit.slice(), lokasi: r.lokasi, seg: clone(r.seg), tm: r.tm, catatan: r.catatan, teks: '', info: [] }); });
    return o;
  }
  const kunci = j => j.jenis + '|' + j.unit.map(unitKey).sort().join('+') + '|' + JSON.stringify(j.seg) + '|' + (j.unit.length || j.seg.length ? '' : j.kerja.toLowerCase());
  /** Tempel ulang DOP yang sudah ada: job yang sama memakai ID lama agar laporan yang sudah tertaut tidak putus. */
  function samakanId(areas, rows) {
    const sisa = rows.slice(); const ambilId = f => { const i = sisa.findIndex(f); return i < 0 ? '' : sisa.splice(i, 1)[0].id; };
    const semua = [].concat.apply([], areas.map(a => a.jobs));
    areas.forEach(a => a.jobs.filter(rutin).forEach(j => { j.id = ambilId(r => rutin(r) && r.kategori === j.kategori && normA(r.area) === normA(a.area)); }));
    semua.filter(j => !rutin(j)).forEach(j => { j.id = ambilId(r => !rutin(r) && kunci(r) === kunci(j)); });
    semua.filter(j => !rutin(j) && !j.id && j.unit.length).forEach(j => { j.id = ambilId(r => r.jenis === j.jenis && r.unit.some(u => j.unit.map(unitKey).indexOf(unitKey(u)) >= 0)); });
  }
  /** Hal yang perlu dilihat sebelum disimpan: unit ganda, unit masih BD, unit/lokasi/trafficman kosong. */
  function periksa(areas) {
    const dipakai = {}, bd = {}, tahu = {}; unitM().forEach(u => { tahu[unitKey(u)] = 1; });
    BdAktif.rows().forEach(r => { const k = unitKey(r[BD.unit]); if (!bd[k] || isServis(bd[k])) bd[k] = r; }); // BD didahulukan dari servis
    areas.forEach((a, ai) => a.jobs.forEach((j, ji) => { if (j.jenis !== 'WTF' && !(rutin(j) && !siram(j))) j.unit.forEach(u => { (dipakai[unitKey(u)] = dipakai[unitKey(u)] || []).push([ai, ji]); }); }));
    let n = 0;
    areas.forEach((a, ai) => a.jobs.forEach((j, ji) => {
      const w = (j.info || []).filter(x => x.t === 'info' || !/belum ada di Master/.test(x.m)).slice();
      if (rutin(j) && !j.unit.length) w.push({ t: 'warn', m: siram(j) ? 'Nomor WT belum dipilih' : 'Nomor LV belum diisi' });
      if (j.jenis !== 'WTF' && !(rutin(j) && !siram(j))) {
        j.unit.forEach(u => {
          const k = unitKey(u);
          if (!tahu[k]) w.push({ t: 'warn', m: u + ' belum ada di Master unit' });
          if (dipakai[k].length > 1) w.push({ t: 'warn', m: u + ' juga dipakai di ' + dipakai[k].filter(x => x[0] !== ai || x[1] !== ji).map(x => (x[0] === ai ? 'no. ' + (x[1] + 1) : areas[x[0]].area + ' no. ' + (x[1] + 1))).join(', ') });
          if (bd[k]) w.push({ t: 'warn', m: u + (isServis(bd[k]) ? ' masih diservis' : ' masih breakdown') + (bd[k][BD.a] ? ' sejak ' + fJamTgl(bd[k][BD.a]) : '') });
        });
        if (!j.unit.length && !rutin(j)) w.push({ t: 'info', m: 'Tanpa unit' });
        if (j.seg.some(s => s[0] > BYPASS_LEWAT[0] && s[1] < BYPASS_LEWAT[1]) && bypassAt(P.tgl)) w.push({ t: 'warn', m: 'STA 32+001 – 35+999 tidak dipakai lagi' });
        if (j.seg.length && j.unit.length && !j.tm) w.push({ t: 'info', m: 'PIC kosong, dicetak nama pengawas' });
      }
      j._w = w; n += w.filter(x => x.t === 'warn').length;
    }));
    return n;
  }
  // ---------------------------------------------------------------- V1.6.4: pengawas dan nomor LV dari line up
  /** Isi pengawas + LV setiap area dari line up → daftar yang berubah. Pos kosong tidak menghapus nama. LV di pekerjaan rutin ikut berubah, kecuali sengaja dibedakan dari LV pengawas. */
  function isiLineup(areas, shift, lu, kunciA) {
    const L = LuTeks, R = LineUpUI.efektif(Object.assign({ rm: 0 }, lu)), s = /2/.test(shift) ? 2 : 1, beda = [], no = x => kodeA(String(x || '').replace(/[^0-9]/g, ''));
    areas.forEach(a => {
      if (a.ai && kunciA && kunciA[a.ai]) return; const n = L.isiArea(R, 'RM', a.area, null, s); if (!n.o) return; n.o = n.o.slice(0, 60);
      const nama = !L.samaIsi(a.pengawas, n.o), lv = !!n.lv && no(n.lv) !== no(a.kode); if (!nama && !lv) return;
      const tulisO = (p, k) => p ? p + (k ? ' (LV ' + k + ')' : '') : '', dulu = tulisO(a.pengawas, a.kode), lama = no(a.kode); if (nama) a.pengawas = n.o; if (nama || lv) a.kode = n.lv || '';
      a.jobs.filter(j => rutin(j) && !siram(j)).forEach(j => { if (nama || !j.unit.length || no(j.unit[0]) === lama) { const v = a.kode ? T.lvRapi(a.kode) : ''; j.unit = v ? [v] : []; j.kerja = T.rutinDef(j).kerja(v); } });
      beda.push({ apa: a.area, dari: dulu, ke: tulisO(a.pengawas, a.kode) });
    });
    return beda;
  }
  const kirimAreas = areas => areas.map(a => ({ area: a.area, pengawas: a.pengawas, kode: a.kode, jobs: a.jobs.map(j => ({ id: j.id || '', jenis: j.jenis, kategori: j.kategori, kerja: j.kerja, unit: j.unit, lokasi: j.lokasi, seg: j.seg, tm: j.tm, catatan: j.catatan, teks: j.teks || '' })) }));
  /** Dipanggil menu Line Up: isi pengawas di PKH Road Maintenance yang sudah tersimpan → { st, beda, tak: pos line up tanpa area yang cocok }. */
  async function dariLineup(tgl, shift, lu) {
    if (!bolehDop() || !SubUI.bolehSub('RM')) return { st: 'IZIN' };
    const d = await api('dop.get', { tanggal: tgl, shift }); if (!d.rows.length) return { st: 'KOSONG' };
    const A = keAreas(d.rows), k = d.kunci || {}, s = /2/.test(shift) ? 2 : 1, tak = LuTeks.kelompok(lu.rows.filter(r => r.b === 'RM' && r.j === 'AREA' && r.o && (!r.s || r.s === s))).filter(g => !A.some(a => { const p = LuTeks.posArea(lu.rows, 'RM', a.area, null); return p && p.t === g.t && p.km === g.km; })).map(g => g.t + ' (' + g.rows.map(r => r.o).join(', ') + ')');
    const beda = isiLineup(A, shift, lu, k); if (!beda.length) return { st: A.every(a => k[a.ai]) ? 'KUNCI' : 'SAMA', tak };
    const r = await api('dop.save', { tanggal: tgl, shift, rev: d.rev, areas: kirimAreas(A) }, { timeout: 45000 }); Kas.set('dop.get' + tgl + shift, r); perbaruiBoot(r);
    if (P.tgl === tgl && P.shift === shift) { P.data = r; if (P.draf) { isiLineup(P.draf.areas, shift, lu, k); P.draf.rev = r.rev; simpanDraf(); } }
    return { st: 'ISI', beda, tak };
  }
  /** Buka rencana tanggal + shift tertentu (tombol di menu Line Up). Draf yang belum disimpan tidak ditinggalkan. */
  function buka(tgl, shift) { if (P.draf) return; if (P.tgl !== tgl || P.shift !== shift) P.data = null; P.tgl = tgl; P.shift = shift; }
  const drafKey = () => 'dopdraf:' + Session.get().user.username;
  function simpanDraf() { if (P.draf) LS.set(drafKey(), { tgl: P.tgl, shift: P.shift, draf: P.draf }); else LS.del(drafKey()); }

  async function plan(params) {
    if (!P.tgl) {
      const d = LS.get(drafKey());
      if (d && d.draf && bolehDop()) { P.tgl = d.tgl; P.shift = d.shift; P.draf = d.draf; }
      else { P.tgl = bolehDop() ? todayWIB(1) : todayWIB(); P.shift = (M('SHIFT')[0] || { k: 'Shift 1' }).k; }
    }
    if (params && params.tgl && !P.draf) { if (params.shift && params.shift !== P.shift) { P.shift = params.shift; P.data = null; } if (params.tgl !== P.tgl) P.data = null; P.tgl = params.tgl; if (params.sub) history.replaceState(null, '', '#/dop'); }
    gambarPlan();
    await muatPlan();
  }
  async function muatPlan() {
    const t = P.tgl, s = P.shift, no = ++P.tm;
    try { const d = await ambil('dop.get', t, s); if (no !== P.tm) return; P.data = d; P.err = ''; }
    catch (e) { if (no !== P.tm) return; P.data = null; P.err = e.message; }
    if (App.route === 'dop' && !$('#sheet')) gambarPlan();
  }
  function gantiHari(t, s) {
    const lanjut = () => { P.draf = null; simpanDraf(); P.tgl = t; P.shift = s; P.data = null; P.err = ''; gambarPlan(); muatPlan(); };
    if (P.draf) { confirmSheet('Tinggalkan perubahan?', 'Perubahan DOP ' + fTgl(P.tgl) + ' belum disimpan dan akan hilang.', 'Tinggalkan', true).then(y => { if (y) lanjut(); else gambarPlan(); }); return; }
    lanjut();
  }
  function gambarPlan() {
    const d = P.data, areas = P.draf ? P.draf.areas : d ? keAreas(d.rows) : [], n = areas.reduce((t, a) => t + a.jobs.length, 0), warn = periksa(areas), edit = bolehDop(), kunciA = (d && d.kunci) || {}, bisaA = a => edit && !(a.ai && kunciA[a.ai]);
    const units = Array.from(new Set([].concat.apply([], areas.map(a => [].concat.apply([], a.jobs.filter(j => j.jenis !== 'WTF' && !(rutin(j) && !siram(j))).map(j => j.unit))))));
    const kepala = P.draf
      ? '<div class="banner warn dp-draf">' + ic('pencil') + '<span><b>Pratinjau, belum disimpan.</b> ' + (warn ? warn + ' hal perlu dicek, ditandai kuning.' : 'Periksa isinya, lalu simpan.') + '</span></div>' : '';
    const aksi = '<div class="dp-aksi">' + (edit ? '<button class="btn btn-primary" data-p="tempel">' + ic('clipboard') + ' Tempel teks WA</button><button class="btn btn-sec" data-p="area">' + ic('plus') + ' Tambah area</button>' : '') +
      (n && !P.draf ? '<button class="btn btn-sec" data-p="salin">' + ic('link') + ' Salin teks WA</button><button class="btn btn-sec" data-p="unduh">' + ic('download') + ' Unduh PKH</button>' : '') + '</div>';
    const lu = edit && !(d && d.offline) ? LineUpUI.hari(P.tgl, d && d.lu) : null, bedaLu = lu && areas.length ? isiLineup(clone(areas), P.shift, lu, kunciA) : [];
    const tanpaRutin = edit && adaRutin() ? areas.filter(a => bisaA(a) && a.jobs.length && !a.jobs.some(rutin)) : [];
    const kTtd = { sub: 'RM', tgl: P.tgl, shift: P.shift, info: d && d.ttd, draf: P.draf ? P.draf.ttd || TtdUI.awal(d && d.ttd) : null, edit, kunci: Object.keys(kunciA).length > 0, offline: !!(d && d.offline) && !P.draf };
    let isi;
    if (!P.draf && !d) isi = P.err ? kosong('wifioff', 'DOP belum bisa dimuat', esc(P.err), '<button class="btn btn-sec" data-p="ulang">Coba lagi</button>') : '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:140px;margin-top:12px"></div></section>';
    else if (!areas.length) isi = kosong('calendar', 'Belum ada rencana ' + fTgl(P.tgl), edit ? 'Salin pesan DOP dari WhatsApp, lalu tekan <b>Tempel teks WA</b>. Tanggalnya dibaca dari teks.' : 'Unit Head belum mengisi Daily Operation Plan untuk tanggal dan shift ini.');
    else isi = (Object.keys(kunciA).length && edit ? '<div class="banner info">' + ic('lock') + '<span>Rencana area yang LPH-nya sudah dikirim tidak bisa diubah. Buka kembali di menu LPH bila perlu.</span></div>' : '') + '<div class="dp-sum"><span><b class="num">' + n + '</b> pekerjaan</span><span><b class="num">' + areas.length + '</b> area</span><span><b class="num">' + units.length + '</b> unit</span></div>' + TtdUI.kartu(kTtd) + (tanpaRutin.length ? '<div class="banner info dp-rutin">' + ic('truck') + '<span>' + (tanpaRutin.length === areas.length ? 'Rencana ini' : tanpaRutin.length + ' area') + ' belum memuat pekerjaan rutin pengawas: penyiraman dan dua observasi.</span><button class="btn btn-sm btn-sec" data-p="rutin">Tambahkan</button></div>' : '') + areas.map((a, ai) =>
      '<section class="card dp-area"><header><div><h2 class="t-md">' + esc(a.area) + '</h2><p class="cap" style="margin:2px 0 0">Pengawas: <b>' + esc(a.pengawas || 'belum diisi') + '</b>' + (a.kode ? ', LV ' + esc(a.kode) : '') + (P.draf ? '' : AturUI.komp(a.komp, a.kompX)) + '</p></div>' + (bisaA(a) ? '<button class="btn btn-sm btn-ghost" data-ea="' + ai + '" aria-label="Ubah area ' + esc(a.area) + '">' + ic('pencil', 's16') + ' Area</button>' : a.ai && kunciA[a.ai] ? '<span class="pill p-ok">' + ic('lock', 's16') + 'LPH terkirim</span>' : '') + '</header>' +
      '<ol class="dp-list">' + a.jobs.map((j, ji) => '<li><span class="dp-no num">' + (ji + 1) + '</span>' + jobIkon(j) + '<div class="dp-main"><h3>' + esc(j.kerja) + '</h3>' + rincian(Object.assign({ tgl: P.tgl }, j)) + (P.draf ? '' : AturUI.kartu(j.atur) + AturUI.risiko(j.risiko)) +
        ((j._w || []).length && edit ? '<div class="dp-warn">' + j._w.map(w => '<span class="' + w.t + '">' + (w.t === 'warn' ? ic('alert', 's16') : '') + esc(w.m) + '</span>').join('') + '</div>' : '') + '</div>' +
        (bisaA(a) ? '<button class="icon-btn" data-ej="' + ai + '.' + ji + '" aria-label="Ubah pekerjaan ' + (ji + 1) + '">' + ic('pencil') + '</button>' : '') + '</li>').join('') + '</ol>' +
      (bisaA(a) ? '<button class="btn btn-dash btn-block" data-tj="' + ai + '">' + ic('plus') + ' Tambah pekerjaan</button>' : '') + '</section>').join('');
    const simpan = P.draf ? '<div class="dp-save"><button class="btn btn-ghost" data-p="batal">Batalkan</button><button class="btn btn-primary btn-lg" data-p="simpan"' + (n ? '' : ' disabled') + '>Simpan DOP ' + fTgl(P.tgl) + '</button></div>' : '';
    const lain = !P.draf && d && d.hari && d.hari.length ? '<section class="card"><h2 class="t-md">DOP tersimpan</h2><div class="dp-hari">' + d.hari.slice(0, 14).map(h => '<button type="button" data-buka="' + h[0] + '|' + esc(h[1]) + '" aria-pressed="' + (h[0] === P.tgl && h[1] === P.shift) + '"><b class="num">' + fTgl(h[0]) + '</b><span>' + esc(h[1]) + ' · ' + h[2] + ' pekerjaan</span></button>').join('') + '</div></section>' : '';
    const page = shell('dop', bilah(P, { cepat: [0, 1] }) + (d && d.offline ? '<div class="banner info">' + ic('wifioff') + '<span>Menampilkan data yang tersimpan di perangkat.</span></div>' : '') + kepala + aksi + (bedaLu.length ? LineUpUI.pita(P.tgl, bedaLu, 'data-p="lineup"') : '') + isi + simpan + lain);
    setDeskSub('Rencana kerja harian per area, diisi H-1 oleh Unit Head');
    pasangBilah(page, P, gantiHari);
    TtdUI.pasang(page, kTtd, (info, v) => { if (P.draf) { if (v) { P.draf.ttd = v; simpanDraf(); } return; } if (info === 'MUAT') { P.data = null; muatPlan(); } else if (P.data) { P.data.ttd = info; Kas.set('dop.get' + P.tgl + P.shift, P.data); } gambarPlan(); });
    page.onclick = e => {
      const b = e.target.closest('[data-p],[data-ea],[data-ej],[data-tj],[data-buka]'); if (!b) return;
      if (b.dataset.buka) { const [t, s] = b.dataset.buka.split('|'); gantiHari(t, s); return; }
      if (b.dataset.ea != null) return formArea(+b.dataset.ea);
      if (b.dataset.tj != null) return formJob(+b.dataset.tj, -1);
      if (b.dataset.ej) { const [a, j] = b.dataset.ej.split('.').map(Number); return formJob(a, j); }
      ({ tempel: () => tempel(), area: () => formArea(-1), ulang: () => { P.err = ''; gambarPlan(); muatPlan(); }, rutin: () => { const D = drafkan(); D.areas.forEach(a => { if (!(a.ai && kunciA[a.ai]) && a.jobs.length && !a.jobs.some(rutin)) T.rutinLengkapi(a, rutinIsi(a, P.data)); }); simpanDraf(); gambarPlan(); toast('Pekerjaan rutin ditambahkan. Periksa nomor WT dan LV, lalu simpan.', 'info', 5000); },
        lineup: () => { const n = isiLineup(drafkan().areas, P.shift, lu, kunciA).length; simpanDraf(); gambarPlan(); toast('Pengawas ' + n + ' area diisi dari line up. Periksa, lalu simpan.', 'info', 4000); },
        salin: () => salin(T.tulis({ tanggal: P.tgl, shift: P.shift, areas })), unduh: () => unduh('PKH'),
        batal: async () => { if (await confirmSheet('Batalkan perubahan?', 'Isi yang belum disimpan akan hilang.', 'Batalkan perubahan', true)) { P.draf = null; simpanDraf(); gambarPlan(); } }, simpan: () => simpanDop(b) })[b.dataset.p]();
    };
  }
  /** Mulai mengubah: salin isi server ke draf. */
  function drafkan() { if (!P.draf) P.draf = { areas: keAreas(P.data ? P.data.rows : []), rev: P.data ? P.data.rev : '' }; return P.draf; }
  async function salin(t) {
    try { await navigator.clipboard.writeText(t); toast('Teks disalin. Tempel di WhatsApp.', 'ok'); }
    catch (e) { const el = openSheet('<h2 class="h-sm">Salin teks</h2><p class="b-md muted">Tekan lama teks di bawah, lalu pilih Salin.</p><textarea class="in" rows="12" readonly style="font-size:14px">' + esc(t) + '</textarea>', { label: 'Salin teks' }); const a = $('textarea', el); a.focus(); a.select(); }
  }

  function tempel(awal) {
    const el = openSheet('<div class="row between"><h2 class="h-sm">Tempel teks DOP</h2><button class="icon-btn" data-t="tutup" aria-label="Tutup">' + ic('x') + '</button></div>' +
      '<div class="seg" role="group" aria-label="Cara mengisi" style="margin:8px 0 12px"><button type="button" data-m="wa" aria-pressed="true">Teks WhatsApp</button><button type="button" data-m="ketik" aria-pressed="false">Ketik singkat</button></div>' +
      '<p class="cap" id="tpK"></p><label class="field"><span class="sr">Teks DOP</span><textarea class="in dp-teks" id="tpT" rows="11" spellcheck="false" autocapitalize="off" placeholder="Tempel di sini…">' + esc(awal || '') + '</textarea></label><div id="tpE"></div>' +
      '<div class="row wrap" style="margin-top:12px"><button class="btn btn-sec" data-t="klip">' + ic('clipboard') + ' Tempel</button><button class="btn btn-sec" data-t="contoh" hidden>Isi contoh</button><button class="btn btn-primary" data-t="baca" style="flex:1">Baca teks</button></div>', { label: 'Tempel teks DOP' });
    const ta = $('#tpT', el), ket = m => { $('#tpK', el).innerHTML = m === 'wa' ? 'Salin pesan DOP dari WhatsApp apa adanya. Emoji dan garis tidak masalah.' : 'Satu baris satu pekerjaan: <b>unit | pekerjaan STA | PIC</b>. Baris area diawali <b>#</b>.<br>RM Regular Maintenance · GM General Maintenance · RG Resheeting Gravel · DR Drainase · BW Bundwall'; if (adaRutin()) $('#tpK', el).innerHTML += '<br>Pekerjaan rutin (penyiraman dan dua observasi) ditambahkan sendiri di setiap area.'; $$('[data-m]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('[data-t=contoh]', el).hidden = m === 'wa'; };
    ket('wa'); ta.focus();
    el.addEventListener('click', async e => {
      const m = e.target.closest('[data-m]'); if (m) { ket(m.dataset.m); return; }
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'tutup') closeSheet();
      if (b.dataset.t === 'contoh') { const [y, mo, h] = todayWIB(1).split('-'); ta.value = T.CONTOH.replace(/^DOP .*$/m, 'DOP ' + h + '/' + mo + '/' + y + ' S1'); ta.focus(); }
      if (b.dataset.t === 'klip') { try { ta.value = await navigator.clipboard.readText(); } catch (x) { ta.focus(); toast('Tekan lama di kotak teks, lalu pilih Tempel.', 'info', 4000); } }
      if (b.dataset.t === 'baca') {
        const h = T.parse(ta.value, { units: unitM(), wf: wfM() });
        if (!h.areas.some(a => a.jobs.length)) { $('#tpE', el).innerHTML = '<div class="ferr">' + esc(h.masalah[h.masalah.length - 1]) + '</div>'; return; }
        b.disabled = true;
        const tgl = h.tanggal || P.tgl, shift = h.shift || (h.tanggal && h.tanggal !== P.tgl ? (M('SHIFT')[0] || {}).k : P.shift) || 'Shift 1';
        let lama = null; try { lama = await ambil('dop.get', tgl, shift); } catch (x) { /* offline: pratinjau tetap bisa dibuat */ }
        if (adaRutin()) h.areas.forEach(a => { if (!a.jobs.length) return; const isi = rutinIsi(a, lama || P.data); a.jobs.filter(rutin).forEach(j => { if (!j.unit.length && (siram(j) ? isi.wt.length : isi.lv)) { j.unit = siram(j) ? isi.wt : [isi.lv]; j.kerja = T.rutinDef(j).kerja(isi.lv); } }); T.rutinLengkapi(a, isi); });
        else h.areas.forEach(a => a.jobs.forEach(j => { if (rutin(j)) Object.assign(j, { jenis: 'KERJA', kategori: 'General' }); })); // server sebelum V1.6.3
        if (lama && lama.rows.length) samakanId(h.areas, lama.rows);
        P.tgl = tgl; P.shift = shift; P.data = lama; P.tm++; P.err = '';
        P.draf = { areas: h.areas, rev: lama ? lama.rev : '', ganti: lama ? lama.rows.length : 0 };
        simpanDraf(); closeSheet(); gambarPlan(); window.scrollTo(0, 0);
        if (!h.tanggal) toast('Tanggal tidak ada di teks. Dipakai ' + fTgl(tgl) + ', ubah di atas bila salah.', 'warn', 6000);
        else if (P.draf.ganti) toast('DOP ' + fTgl(tgl) + ' sudah ada. Bila disimpan, isinya diganti dengan teks ini.', 'warn', 6000);
      }
    });
  }

  // V1.6.1: saran nama dari database pengawas. V1.6.4: namanya saja; angka di belakang nama di rencana adalah nomor LV hari itu
  const PGW = () => (App.boot && App.boot.pgw) || [], tulisPgw = p => p[0];
  const daftarPgw = id => '<datalist id="' + id + '">' + PGW().map(p => '<option value="' + esc(tulisPgw(p)) + '">').join('') + '</datalist>';

  /** Pilihan nomor WT dari Master (ketuk). Nomor yang dipakai tetapi tidak ada di Master tetap tampil. */
  const pilihWt = pakai => { const L = wtM().concat(pakai.filter(x => wtM().indexOf(x) < 0)); return L.length ? '<div class="dp-wf dp-wt">' + L.map(w => '<label><input type="checkbox" name="wt" value="' + esc(w) + '"' + (pakai.indexOf(w) >= 0 ? ' checked' : '') + '><span>' + esc(w) + '</span></label>').join('') + '</div>' : '<p class="cap" style="margin:0">Belum ada unit WT di Master.</p>'; };
  function formArea(ai) {
    const a = ai < 0 ? { area: '', pengawas: '', kode: '', jobs: [] } : (P.draf ? P.draf.areas : keAreas(P.data.rows))[ai];
    const saran = Array.from(new Set((P.data ? P.data.rows : []).map(r => r.area)));
    const R = a.jobs.filter(rutin), pakaiR = adaRutin() && (ai < 0 || R.length > 0), s0 = R.find(siram), l0 = R.find(j => !siram(j)), awal = R.length ? { wt: s0 ? s0.unit : [], lv: l0 ? l0.unit[0] || '' : '' } : rutinIsi(a, P.data);
    const el = openSheet('<h2 class="h-sm">' + (ai < 0 ? 'Tambah area' : 'Ubah area') + '</h2><form class="stack" style="margin-top:12px"><label class="field"><span>Nama area <b class="req">*</b></span><input class="in" name="area" maxlength="80" list="dlArea" value="' + esc(a.area) + '" placeholder="KM 49 - KM 78"></label><datalist id="dlArea">' + saran.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
      '<div class="grid2"><label class="field"><span>Pengawas <b class="req">*</b></span><input class="in" name="pengawas" maxlength="60" list="dlPgw" autocomplete="off" value="' + esc(a.pengawas) + '"></label><label class="field"><span>No. LV</span><input class="in" name="kode" maxlength="20" value="' + esc(a.kode) + '" placeholder="145"></label></div>' + daftarPgw('dlPgw') +
      (adaRutin() ? '<fieldset class="at-set dp-rt"><legend>Pekerjaan rutin pengawas</legend><label class="sw"><input type="checkbox" name="rutin"' + (pakaiR ? ' checked' : '') + '><i></i><span>Penyiraman, observasi jalan, dan observasi trafficman</span></label><div class="stack sm" data-rt' + (pakaiR ? '' : ' hidden') + '><div class="field"><span>Nomor WT</span>' + pilihWt(awal.wt) + '</div><label class="field"><span>Nomor LV</span><input class="in" name="lv" maxlength="30" autocapitalize="characters" autocomplete="off" value="' + esc(awal.lv) + '" placeholder="LV SIS - 145"><small class="cap">Awalnya sama dengan No. LV di atas. Ubah bila pekerjaan rutin memakai LV lain.</small></label></div></fieldset>' : '') + '<div class="err"></div>' +
      '<div class="row">' + (ai >= 0 ? '<button type="button" class="btn btn-danger" data-h>' + ic('trash', 's16') + ' Hapus area</button>' : '') + '<button class="btn btn-primary" style="flex:1">Pakai</button></div></form>', { label: 'Area' });
    const f = $('form', el), RT = adaRutin(); let lvOto = awal.lv, wtOto = awal.wt.join();
    // nomor LV & WT ikut berubah saat pengawas/area diganti, selama belum diubah tangan
    const ikut = () => { if (!RT) return; const n = rutinIsi({ area: f.area.value, pengawas: f.pengawas.value.trim(), kode: f.kode.value.trim() }, P.data), kini = $$('[name=wt]:checked', el).map(x => x.value); if (f.lv.value.trim() === lvOto && n.lv) { f.lv.value = n.lv; lvOto = n.lv; } if (kini.join() === wtOto && n.wt.length) { $$('[name=wt]', el).forEach(x => { x.checked = n.wt.indexOf(x.value) >= 0; }); wtOto = $$('[name=wt]:checked', el).map(x => x.value).join(); } };
    f.pengawas.addEventListener('change', ikut); f.kode.addEventListener('change', ikut);
    f.area.addEventListener('change', () => { const lu = LineUpUI.hari(P.tgl, P.data && P.data.lu), n = lu && !f.pengawas.value.trim() ? LuTeks.isiArea(LineUpUI.efektif(lu), 'RM', f.area.value, null, /2/.test(P.shift) ? 2 : 1) : null; if (n && n.o) { f.pengawas.value = n.o; if (!f.kode.value.trim()) f.kode.value = n.lv; } ikut(); }); // V1.6.4: area baru langsung memakai pengawas dari line up
    if (RT) f.rutin.addEventListener('change', () => { $('[data-rt]', el).hidden = !f.rutin.checked; });
    f.onsubmit = e => {
      e.preventDefault(); const v = { area: f.area.value.trim(), pengawas: f.pengawas.value.trim(), kode: f.kode.value.trim() }; if (!v.area || !v.pengawas) { $('.err', el).innerHTML = '<div class="ferr">Nama area dan pengawas wajib diisi.</div>'; return; }
      const D = drafkan(), lama = ai < 0 ? null : D.areas[ai].area; if (ai < 0) D.areas.push(Object.assign({ jobs: [] }, v)); else Object.assign(D.areas[ai], v);
      if (RT) {
        const A = D.areas[ai < 0 ? D.areas.length - 1 : ai], isi = { wt: $$('[name=wt]:checked', el).map(x => x.value), lv: T.lvRapi(f.lv.value) }, ada = A.jobs.some(rutin);
        if (!f.rutin.checked) A.jobs = A.jobs.filter(j => !rutin(j));
        else {
          A.jobs.filter(rutin).forEach(j => { const r = T.rutinDef(j); j.unit = siram(j) ? isi.wt : isi.lv ? [isi.lv] : []; j.kerja = r.kerja(isi.lv); if (lama !== null && j.lokasi === T.rutinBaru(j.kategori, { area: lama }, []).lokasi) j.lokasi = T.rutinBaru(j.kategori, A, []).lokasi; });
          if (!ada) T.rutinLengkapi(A, isi); // yang sengaja dihapus satu per satu tidak muncul lagi
        }
      }
      simpanDraf(); closeSheet(); gambarPlan();
    };
    const h = $('[data-h]', el); if (h) h.onclick = () => { drafkan().areas.splice(ai, 1); simpanDraf(); closeSheet(); gambarPlan(); };
  }

  /** V1.6.3: pekerjaan rutin punya form sendiri; uraiannya baku. */
  function formRutin(ai, ji) {
    const D = P.draf ? P.draf.areas : keAreas(P.data.rows), a = D[ai], j = clone(a.jobs[ji]), s = siram(j);
    const el = openSheet('<h2 class="h-sm">Ubah pekerjaan ' + (ji + 1) + '</h2><p class="cap" style="margin:2px 0 12px">' + esc(a.area) + ' · ' + esc(j.kerja) + '</p><form class="stack">' +
      (s ? '<div class="field"><span>Nomor WT</span>' + pilihWt(j.unit) + '</div>' : '<label class="field"><span>Nomor LV</span><input class="in" name="lv" maxlength="30" autocapitalize="characters" value="' + esc(j.unit[0] || '') + '" placeholder="LV SIS - 145"></label>') +
      '<label class="field"><span>Lokasi</span><input class="in" name="lokasi" maxlength="120" value="' + esc(j.lokasi) + '"></label><label class="field"><span>PIC</span><input class="in" name="tm" maxlength="80" list="dlPic" autocomplete="off" value="' + esc(j.tm) + '" placeholder="' + esc(a.pengawas) + '"><small class="cap">Kosong = pengawas area.</small></label>' + daftarPgw('dlPic') +
      '<label class="field"><span>Catatan</span><input class="in" name="catatan" maxlength="300" value="' + esc(j.catatan) + '" placeholder="Opsional"></label><div class="row"><button type="button" class="btn btn-danger" data-h aria-label="Hapus pekerjaan">' + ic('trash', 's16') + ' Hapus</button><button class="btn btn-primary" style="flex:1">Pakai</button></div></form>', { label: 'Pekerjaan rutin' });
    const f = $('form', el), tutup = () => { simpanDraf(); closeSheet(); gambarPlan(); };
    f.onsubmit = e => { e.preventDefault(); const lv = s ? '' : T.lvRapi(f.lv.value); drafkan().areas[ai].jobs[ji] = Object.assign(j, { unit: s ? $$('[name=wt]:checked', el).map(x => x.value) : lv ? [lv] : [], kerja: T.rutinDef(j).kerja(lv), lokasi: f.lokasi.value.trim() || T.rutinBaru(j.kategori, a, []).lokasi, tm: f.tm.value.trim(), catatan: f.catatan.value.trim() }); tutup(); };
    $('[data-h]', el).onclick = () => { drafkan().areas[ai].jobs.splice(ji, 1); tutup(); };
  }

  function formJob(ai, ji) {
    if (ji >= 0 && rutin((P.draf ? P.draf.areas : keAreas(P.data.rows))[ai].jobs[ji])) return formRutin(ai, ji);
    const D = P.draf ? P.draf.areas : keAreas(P.data.rows), j = ji < 0 ? { jenis: 'KERJA', kategori: '', kerja: '', unit: [], lokasi: '', seg: [], tm: '', catatan: '', info: [] } : clone(D[ai].jobs[ji]);
    const lokAwal = j.lokasi || j.seg.map(s => 'KM ' + sta(s[0]) + ' - KM ' + sta(s[1])).join(', ');
    const el = openSheet('<h2 class="h-sm">' + (ji < 0 ? 'Tambah pekerjaan' : 'Ubah pekerjaan ' + (ji + 1)) + '</h2><p class="cap" style="margin:2px 0 12px">' + esc(D[ai].area) + '</p><form class="stack">' +
      '<div class="seg" role="group" aria-label="Jenis pekerjaan"><button type="button" data-jn="KERJA">Pekerjaan jalan</button><button type="button" data-jn="WTF">Papan waterfill</button></div>' +
      '<label class="field"><span>Uraian pekerjaan <b class="req">*</b></span><input class="in" name="kerja" maxlength="200" value="' + esc(j.kerja) + '" placeholder="Regular Maintenance"></label>' +
      '<div class="k-kerja stack"><label class="field"><span>Kategori <b class="req">*</b></span><select class="in" name="kategori"><option value="">Pilih kategori</option>' + M('KATEGORI').map(k => '<option value="' + esc(k.k) + '"' + (k.k === j.kategori ? ' selected' : '') + '>' + esc(k.l) + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>Unit</span><input class="in" name="unit" autocapitalize="characters" value="' + esc(j.unit.join(', ')) + '" placeholder="GD 34, CP 09"><small class="cap" data-b="unit"></small></label>' +
      '<label class="field"><span>Lokasi</span><input class="in" name="lokasi" value="' + esc(j.jenis === 'WTF' ? '' : lokAwal) + '" placeholder="KM 68+000 - KM 69+000"><small class="cap" data-b="lokasi"></small></label>' +
      '<label class="field"><span>PIC</span><input class="in" name="tm" maxlength="80" list="dlPic" autocomplete="off" value="' + esc(j.tm) + '" placeholder="' + esc(D[ai].pengawas) + '"><small class="cap">Nama di kolom PIC. Kosong = pengawas area.</small></label></div>' + daftarPgw('dlPic') +
      '<div class="k-wtf"><p class="l-md" style="margin:0 0 8px">Waterfill <b class="req">*</b></p><div class="dp-wf">' + wfM().map(w => '<label><input type="checkbox" name="wf" value="' + esc(w) + '"' + (j.unit.indexOf(w) >= 0 ? ' checked' : '') + '><span>' + esc(w) + '</span></label>').join('') + '</div></div>' +
      '<label class="field"><span>Catatan</span><input class="in" name="catatan" maxlength="300" value="' + esc(j.catatan) + '" placeholder="Opsional"></label><div class="err"></div>' +
      '<div class="row">' + (ji >= 0 ? '<button type="button" class="btn btn-danger" data-h aria-label="Hapus pekerjaan">' + ic('trash', 's16') + ' Hapus</button>' : '') + '<button class="btn btn-primary" style="flex:1">Pakai</button></div></form>', { label: 'Pekerjaan' });
    const f = $('form', el); let baca = {};
    const cek = () => {
      baca = { unit: f.unit.value.trim() ? T.bacaJob(f.unit.value + ' : x', { units: unitM(), wf: [] }).unit : [], l: T.lokasi(f.lokasi.value, true) };
      const u = $('[data-b=unit]', el), l = $('[data-b=lokasi]', el), tak = baca.unit.filter(x => unitM().indexOf(x) < 0);
      u.textContent = f.unit.value.trim() ? (baca.unit.length ? 'Terbaca: ' + baca.unit.join(', ') + (tak.length ? ' (' + tak.join(', ') + ' belum ada di Master)' : '') : 'Belum terbaca. Contoh: GD 34, CP 09') : 'Pisahkan dengan koma. Boleh kosong.';
      l.textContent = f.lokasi.value.trim() ? (baca.l.seg.length ? (baca.l.ok ? 'Terbaca: ' + baca.l.seg.map(s => 'STA ' + staR(s[0], s[1])).join(', ') : 'STA harus 0+000 – 78+000') : 'Tanpa STA. Laporan dicocokkan lewat unit.') : 'Rentang atau titik, mis. Km 6, Km 13. Boleh kosong.';
    };
    const jenis = x => { j.jenis = x; $$('[data-jn]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.jn === x)); $('.k-kerja', el).hidden = x === 'WTF'; $('.k-wtf', el).hidden = x !== 'WTF'; if (x === 'WTF' && !f.kerja.value) f.kerja.value = 'Update papan waterfill'; };
    jenis(j.jenis); cek();
    f.addEventListener('input', e => { if (e.target.name === 'unit' || e.target.name === 'lokasi') cek(); if (e.target.name === 'kerja' && !f.kategori.value && f.kerja.value.length > 5) { const k = T.kategori(f.kerja.value); if (k !== 'General') f.kategori.value = k; } });
    el.addEventListener('click', e => { const b = e.target.closest('[data-jn]'); if (b) jenis(b.dataset.jn); });
    f.onsubmit = e => {
      e.preventDefault(); cek(); const er = m => { $('.err', el).innerHTML = '<div class="ferr">' + m + '</div>'; };
      if (!f.kerja.value.trim()) return er('Uraian pekerjaan wajib diisi.');
      const v = { id: j.id, jenis: j.jenis, kerja: f.kerja.value.trim(), catatan: f.catatan.value.trim(), teks: j.teks || '', info: [] };
      if (j.jenis === 'WTF') { v.unit = $$('[name=wf]:checked', el).map(x => x.value); if (!v.unit.length) return er('Pilih minimal satu waterfill.'); Object.assign(v, { kategori: 'Waterfill', lokasi: '', seg: [], tm: '' }); }
      else {
        if (!f.kategori.value) return er('Pilih kategori pekerjaan.');
        if (f.unit.value.trim() && !baca.unit.length) return er('No. unit belum terbaca. Contoh: GD 34, CP 09');
        if (!baca.l.ok) return er('STA harus 0+000 – 78+000.');
        Object.assign(v, { kategori: f.kategori.value, unit: baca.unit, lokasi: f.lokasi.value.trim(), seg: baca.l.seg, tm: f.tm.value.trim() });
      }
      const A = drafkan().areas; if (ji < 0) { const k = A[ai].jobs.findIndex(rutin); A[ai].jobs.splice(k < 0 ? A[ai].jobs.length : k, 0, v); } else A[ai].jobs[ji] = v; // pekerjaan rutin tetap di urutan terakhir
      simpanDraf(); closeSheet(); gambarPlan();
    };
    const h = $('[data-h]', el); if (h) h.onclick = () => { drafkan().areas[ai].jobs.splice(ji, 1); simpanDraf(); closeSheet(); gambarPlan(); };
  }

  async function simpanDop(btn, tambah) {
    const D = P.draf; if (!D) return;
    const kosongA = D.areas.find(a => !a.pengawas || !a.jobs.length); if (kosongA) { toast(kosongA.jobs.length ? 'Isi pengawas area ' + kosongA.area + '.' : 'Area ' + kosongA.area + ' belum punya pekerjaan.', 'err'); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan…'; }
    try {
      const r = await api('dop.save', Object.assign({ tanggal: P.tgl, shift: P.shift, rev: D.rev, areas: kirimAreas(D.areas), ttd: TtdUI.siap() ? D.ttd || TtdUI.awal(P.data && P.data.ttd) : undefined }, tambah || {}), { timeout: 45000 });
      P.data = r; P.draf = null; simpanDraf(); Kas.set('dop.get' + P.tgl + P.shift, r); perbaruiBoot(r); toast('DOP ' + fTgl(P.tgl) + ' tersimpan, ' + r.rows.length + ' pekerjaan.', 'ok'); gambarPlan();
    } catch (e) {
      if (App.route === 'dop') gambarPlan();
      if (e.code === 'KONFLIK') { if (await confirmSheet('DOP sudah berubah', esc(e.message), 'Ganti seluruhnya', true)) { try { const l = await api('dop.get', { tanggal: P.tgl, shift: P.shift }); samakanId(D.areas, l.rows); D.rev = l.rev; } catch (x) { toast(x.message, 'err'); return; } simpanDop(null, tambah); } return; }
      if (e.code === 'ADA_LPH') { if (await confirmSheet('Hapus pekerjaan yang sudah dilaporkan?', esc(e.message) + ' Laporan Harian-nya tetap ada, tetapi pindah ke bagian Di luar rencana.', 'Tetap hapus', true)) simpanDop(null, Object.assign({}, tambah, { hapusLph: true })); return; }
      toast(e.code === 'NET' ? 'Tidak ada sinyal. DOP tersimpan sebagai draf di perangkat, tekan Simpan lagi saat online.' : e.message, 'err', 6000);
    }
  }
  function perbaruiBoot(r) {
    delete HL[r.tanggal + '|' + r.shift]; const b = App.boot && App.boot.dop; if (!b) return;
    b.rows = b.rows.filter(x => !(x.tgl === r.tanggal && x.shift === r.shift)); if (r.tanggal >= todayWIB(-1) && r.tanggal <= todayWIB(1)) b.rows = b.rows.concat(r.rows);
    LS.set('boot:' + Session.get().user.username, App.boot);
  }

  // ================================================================ LAPORAN PEKERJAAN HARIAN
  const L = { tgl: '', shift: '', data: null, err: '', tm: 0, saring: '' };
  async function lph(params) {
    if (!L.tgl) { L.tgl = shiftMalamNow() ? todayWIB(-1) : todayWIB(); L.shift = (M('SHIFT')[0] || { k: 'Shift 1' }).k; }
    if (params && params.tgl) { L.tgl = params.tgl; if (params.shift) L.shift = params.shift; L.data = null; history.replaceState(null, '', '#/lph'); }
    gambarLph(); await muatLph();
  }
  async function muatLph(diam) {
    const no = ++L.tm;
    try { const d = await ambil('lph.get', L.tgl, L.shift); if (no !== L.tm) return; L.data = d; L.err = ''; }
    catch (e) { if (no !== L.tm) return; if (!diam) { L.data = null; L.err = e.message; } }
    if (App.route === 'lph' && !$('#sheet')) gambarLph();
  }
  // V1.5.4: BD & servis unit yang terlibat, dibaca server dari Historical BD (LPH yang dikirim sebelum V1.5.4 tidak punya bdl)
  const bdUraian = e => e.komp === BD_SERVIS ? (e.ket && e.ket !== e.komp ? e.ket : '') : [e.komp, e.ket !== e.komp ? e.ket : ''].filter(Boolean).join(', ');
  const bdJam = e => e.mulai + '–' + e.selesai + (e.status === 'BD' ? ' (' + (e.komp === BD_SERVIS ? 'belum selesai' : 'belum ready') + ')' : '') + ', ' + fMenit(e.menit);
  const bdTeks = e => (e.komp === BD_SERVIS ? 'Servis berkala ' : 'Delay BD ') + e.unit + ' ' + bdJam(e) + (bdUraian(e) ? ': ' + bdUraian(e) : '');
  const bdKartu = j => j.bdl && j.bdl.length ? '<ul class="lp-bd">' + j.bdl.map(e => '<li' + (e.komp === BD_SERVIS ? ' class="sv"' : '') + '>' + ic('wrench', 's16') + '<span><b>' + (e.komp === BD_SERVIS ? 'Servis berkala' : 'Delay BD') + ' · ' + esc(e.unit) + '</b> <span class="num">' + esc(bdJam(e)) + '</span>' + (bdUraian(e) ? '<br>' + esc(bdUraian(e)) : '') + '</span></li>').join('') + '</ul>' : '';
  function lapBaris(l, adaBd) {
    const kj = kjParse(l.kj), dr = l.bd.map(b => b[0] + (b[1] ? ' (' + b[1] + ')' : '')), bd = dr.length ? dr : (l.bdl || []).filter(e => unitsOf(l.unit).indexOf(unitKey(e.unit)) >= 0).map(e => e.unit + ' (' + e.komp + ')');
    const k = Object.keys(kj).filter(x => !(adaBd && x === BD_JENIS)).map(x => x + ' ' + fMenit(kj[x]) + (x === BD_JENIS && bd.length ? ': ' + bd.join(', ') : ''));
    return '<button type="button" class="lp-lap" data-lap="' + esc(l.id) + '"><span class="lp-l1"><b class="num">' + (l.lok ? esc(l.lok) : 'STA ' + staR(l.min, l.max)) + '</b>' + (CARA[l.cara] ? '<em>' + CARA[l.cara] + '</em>' : '') + '</span><span>' + esc(l.unit) + ' · ' + esc(nameOf(l.gl)) + '</span>' + (k.length ? '<span class="lp-k">' + ic('clock', 's16') + esc(k.join(' · ')) + '</span>' : '') + (l.ket ? '<span class="lp-ket">' + esc(l.ket) + '</span>' : '') + '</button>';
  }
  /** Nama orang di LPH yang dibekukan memakai nama saat dikirim. */
  /** V1.5.2: air di LPH = data H-1. LPH yang dikirim sebelum V1.5.2 tidak punya airTgl: isinya tetap air pada tanggal LPH. */
  const airJudul = j => 'Penggunaan air ' + fTgl(j.airTgl || j.tgl) + (j.airTgl ? ' (H-1)' : '');
  const nm = (F, u) => (F && F.nama && F.nama[u]) || nameOf(u);
  const fotoJob = j => [].concat.apply([], j.laporan.map(l => l.foto.map(f => ({ id: f.id, ket: '' })))).concat(j.foto);
  /** Kotak flow meter. lain = dipakai kemarin tetapi tidak ada di rencana hari ini (V1.5.2 b3). */
  const kotakAir = (a, lain) => '<div' + (lain ? ' class="lain"' : '') + '><span>WTF ' + esc(wfAngka(a.wf)) + (lain ? ' <em>di luar rencana</em>' : '') + '</span>' + (a.vol != null ? '<b class="num">' + fNum(a.hm2, 2) + '</b><small class="num">' + fM3(a.vol) + ' dari pagu ' + fM3(a.pagu, 0) + '</small>' : '<b class="muted">Belum</b><small>' + (a.prev ? 'HM terakhir ' + fNum(a.prev.hm, 2) : 'HM belum ada') + '</small>') + '</div>';
  const airKosong = (l, tgl) => l && l.length ? '<p class="lp-airk">Belum ada data ' + fTgl(tgl) + ' untuk ' + l.map(w => 'WTF ' + esc(wfAngka(w))).join(', ') + '. Bila hari itu dipakai, isi lewat Input → Penggunaan Air agar ikut masuk LPH.</p>' : '';
  const airBaris = (a, lain) => 'WTF ' + wfAngka(a.wf) + (lain ? ' (di luar rencana)' : '') + ': ' + (a.vol != null ? 'flow meter ' + fNum(a.hm2, 2) + ' (pemakaian ' + fM3(a.vol) + ')' : 'flow meter belum diisi');
  function kartuJob(j, D) {
    const st = ST[j.status] || ST.BELUM, fs = fotoJob(j), kunciA = D.area[j.ai] && D.area[j.ai].final, bisa = !!D.boleh && !D.offline && !kunciA; // V1.5.1: terkirim = terkunci untuk semua peran
    const wtf = j.jenis === 'WTF';
    return '<article class="lp-job s-' + j.status + '" data-job="' + j.id + '"><div class="lp-h"><span class="dp-no num">' + j.no + '</span>' + jobIkon(j) + '<div class="dp-main"><h3>' + esc(j.kerja) + '</h3>' + rincian(j) + AturUI.kartu(j.atur) + AturUI.risiko(j.risiko) + '</div><span class="pill ' + st[1] + '">' + ic(st[2], 's16') + (j.status === 'BELUM' && (wtf || rutin(j)) ? (wtf ? 'Belum diisi' : 'Belum dipastikan') : st[0]) + '</span></div>' +
      (j.laporan.length ? '<div class="lp-laps">' + j.laporan.map(l => lapBaris(l, !!(j.bdl && j.bdl.length))).join('') + '</div>' : '') +
      (wtf ? '<p class="cap lp-airt">' + ic('drop', 's16') + airJudul(j) + '</p><div class="lp-air">' + j.air.map(a => kotakAir(a)).concat((j.airLain || []).map(a => kotakAir(a, true))).join('') + '</div>' + (kunciA ? '' : airKosong(j.airKosong, j.airTgl)) : '') +
      bdKartu(j) +
      (!j.manual && j.oto.ket && j.status !== 'BELUM' ? '<p class="lp-oto">' + esc(j.oto.ket) + '</p>' : '') +
      (j.issue || j.catLph ? '<p class="lp-cat">' + (j.issue ? '<b>' + esc(j.issue) + '</b>' + (j.catLph ? ': ' : '') : '') + esc(j.catLph) + (j.olehLph ? '<small>' + esc(nameOf(j.olehLph)) + ', ' + fWaktu(j.padaLph) + '</small>' : '') + '</p>' : '') +
      (fs.length ? '<div class="thumbs lp-foto">' + fs.map(f => '<button type="button" class="thumb" data-foto="' + esc(f.id) + '" aria-label="Buka foto' + (f.ket ? ' ' + esc(f.ket) : '') + '"><img alt="" data-fid="' + esc(f.id) + '"></button>').join('') + '</div>' : '') +
      (bisa ? '<div class="lp-act">' + (!wtf && !rutin(j) && bolehInput() ? '<button class="btn btn-sm ' + (j.status === 'BELUM' ? 'btn-primary' : 'btn-sec') + '" data-l="buat">' + ic('pencil', 's16') + (j.laporan.length ? ' Tambah laporan' : ' Buat Laporan Harian') + '</button>' : '') + '<button class="btn btn-sm ' + (wtf && j.status !== 'OK' || rutin(j) && j.status === 'BELUM' ? 'btn-primary' : 'btn-sec') + '" data-l="isi">' + (wtf ? ic('drop', 's16') + ' Flow meter & foto' : ic('clipboard', 's16') + ' Status & catatan') + '</button></div>' : '') + '</article>';
  }
  function gambarLph() {
    const D = L.data; let isi;
    if (!D) isi = L.err ? kosong('wifioff', 'LPH belum bisa dimuat', esc(L.err), '<button class="btn btn-sec" data-l="ulang">Coba lagi</button>') : '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:180px;margin-top:12px"></div></section>';
    else if (!D.jobs.length) isi = kosong('calendar', 'Belum ada Daily Plan ' + fTgl(L.tgl), 'LPH dibuat dari Daily Operation Plan. ' + (bolehDop() ? 'Isi rencananya dulu.' : 'Unit Head belum mengisi rencana tanggal ini.'), bolehDop() ? '<a class="btn btn-primary" href="#/dop?tgl=' + L.tgl + '">Isi Daily Plan</a>' : '');
    else {
      const hit = k => D.jobs.filter(j => k.indexOf(j.status) >= 0).length, n = D.jobs.length, G = [['OK', 'Terlaksana', hit(['OK'])], ['SBG', 'Sebagian', hit(['SBG'])], ['TDK', 'Tidak', hit(['TDK'])], ['BELUM', 'Belum pasti', hit(['BELUM', 'CEK'])]];
      const areas = []; D.jobs.forEach(j => { let a = areas.find(x => x.ai === j.ai); if (!a) areas.push(a = { ai: j.ai, area: j.area, pengawas: j.pengawas, kode: j.kode, komp: j.komp, kompX: j.kompX, jobs: [] }); a.jobs.push(j); });
      isi = '<section class="card lp-sum"><div class="lp-bar" role="img" aria-label="' + G.map(g => g[1] + ' ' + g[2]).join(', ') + '">' + G.filter(g => g[2]).map(g => '<i class="s-' + g[0] + '" style="flex:' + g[2] + '"></i>').join('') + '</div><div class="lp-leg">' + G.map(g => '<button type="button" data-saring="' + g[0] + '" aria-pressed="' + (L.saring === g[0]) + '"><i class="s-' + g[0] + '"></i><b class="num">' + g[2] + '</b> ' + g[1] + '</button>').join('') + '<span class="cap">dari ' + n + ' pekerjaan</span></div></section>' +
        '<div class="dp-aksi"><button class="btn btn-primary" data-l="unduh">' + ic('download') + ' Unduh LPH</button><button class="btn btn-sec" data-l="salin">' + ic('link') + ' Salin teks WA</button><button class="btn btn-ghost" data-l="ulang">' + ic('refresh') + ' Perbarui</button></div>' +
        areas.map(a => {
          const F = D.area[a.ai] || {}, rt = a.jobs.filter(j => rutin(j) && j.status === 'BELUM').length, kurang = a.jobs.filter(j => j.status === 'BELUM' || j.status === 'CEK').length, tampil = a.jobs.filter(j => !L.saring || j.status === L.saring || (L.saring === 'BELUM' && j.status === 'CEK'));
          return '<section class="card dp-area" data-area="' + a.ai + '"><header><div><h2 class="t-md">' + esc(a.area) + '</h2><p class="cap" style="margin:2px 0 0">Pengawas: <b>' + esc(a.pengawas) + '</b>' + (a.kode ? ' (' + esc(a.kode) + ')' : '') + AturUI.komp(a.komp, a.kompX) + '</p></div>' + (F.final ? '<span class="pill p-ok">' + ic('check', 's16') + 'Terkirim' + (F.rev ? ' · Revisi ' + F.rev : '') + '</span>' : '<span class="pill p-lock">' + (kurang ? kurang + ' belum pasti' : 'Siap dikirim') + '</span>') + '</header>' +
            (F.final && F.beda && F.beda.length ? '<div class="banner warn lp-beda">' + ic('alert') + '<span><b>Laporan Harian berubah setelah LPH dikirim: pekerjaan no. ' + F.beda.join(', ') + '.</b> Isi di bawah dan dokumennya tetap seperti saat dikirim. ' + (bolehDop() ? 'Bila perlu diperbarui, tekan Buka kembali lalu kirim ulang.' : 'Beri tahu Unit Head bila dokumennya perlu diperbarui.') + '</span></div>' : '') +
            (tampil.length ? tampil.map(j => kartuJob(j, D)).join('') : '<p class="cap">Tidak ada pekerjaan dengan status ini.</p>') +
            (F.final ? '<div class="lp-kirim"><p class="b-md" style="margin:0">Dikirim ' + esc(nm(F, F.oleh)) + ', ' + fWaktu(F.pada) + (F.beku ? '<br><span class="cap">' + ic('lock', 's16') + ' Isi dibekukan · Revisi ' + F.rev + '</span>' : '') + (F.cat ? '<br><span class="muted">' + esc(F.cat) + '</span>' : '') + '</p>' + (D.boleh && !D.offline && App.rc !== 'GL' ? '<button class="btn btn-sm btn-ghost" data-l="buka">' + ic('undo', 's16') + ' Buka kembali</button>' : '') + '</div>'
              : D.boleh && !D.offline ? '<div class="lp-kirim"><p class="cap" style="margin:0">' + (kurang ? 'Pastikan status ' + kurang + ' pekerjaan dulu, lalu kirim.' : 'Semua pekerjaan sudah punya status.') + '</p>' + (rt ? '<button class="btn btn-sm btn-sec" data-l="rutin">' + ic('check', 's16') + ' Tandai ' + rt + ' rutin terlaksana</button>' : '') + '<button class="btn btn-sm btn-primary" data-l="kirim"' + (kurang ? ' disabled' : '') + '>Kirim LPH area ini</button></div>' : '') + '</section>';
        }).join('');
    }
    if (D && D.airLuar && (D.airLuar.air.length || (D.airLuar.kosong || []).length || D.airLuar.beda)) isi += '<section class="card dp-area lp-airl"><header><div><h2 class="t-md">Penggunaan air ' + fTgl(D.airLuar.tgl) + ' (H-1)</h2><p class="cap" style="margin:2px 0 0">Rencana hari ini tidak punya pekerjaan waterfill. Ikut tercetak bila mengunduh semua area.' + (D.luarBeku ? ' Dibekukan bersama LPH.' : '') + (D.airLuar.beda ? '<br><b class="lp-telat">Data air berubah setelah LPH dikirim.</b>' : '') + '</p></div></header>' + (D.airLuar.air.length ? '<div class="lp-air">' + D.airLuar.air.map(a => kotakAir(a)).join('') + '</div>' : '') + airKosong(D.airLuar.kosong, D.airLuar.tgl) + '</section>';
    if (D && D.luar.length) isi += '<section class="card dp-area"><header><div><h2 class="t-md">Di luar rencana</h2><p class="cap" style="margin:2px 0 0">Laporan Harian yang tidak ada di Daily Plan. Ikut tercetak bila mengunduh semua area.' + (D.luarBeku ? ' Dibekukan bersama LPH.' : '') + (D.luarBeda ? '<br><b class="lp-telat">Ada Laporan Harian yang masuk atau berubah setelah LPH dikirim.</b>' : '') + '</p></div><span class="pill p-info">' + D.luar.length + ' laporan</span></header><div class="lp-laps">' + D.luar.map(l => lapBaris(l).replace('<span class="lp-l1">', '<span class="lp-l1"><i>' + esc(l.kat) + '</i>')).join('') + '</div></section>';
    const page = shell('lph', bilah(L, { cepat: [-1, 0], maks: todayWIB() }) + (D && D.offline ? '<div class="banner info">' + ic('wifioff') + '<span>Menampilkan data yang tersimpan di perangkat. Perlu sinyal untuk mengisi.</span></div>' : '') + isi);
    setDeskSub('Rencana dibandingkan dengan Laporan Harian yang masuk');
    pasangBilah(page, L, (t, s) => { L.tgl = t > todayWIB() ? todayWIB() : t; L.shift = s; L.data = null; L.saring = ''; gambarLph(); muatLph(); });
    $$('img[data-fid]', page).forEach(im => fotoCached(im.dataset.fid).then(u => { im.src = u; }).catch(() => { im.closest('.thumb').classList.add('gagal'); }));
    page.onclick = async e => {
      const fo = e.target.closest('[data-foto]'); if (fo) { openSheet('<img class="photo-full" alt="Foto pekerjaan" src="' + $('img', fo).src + '"><button class="btn btn-sec btn-block" style="margin-top:12px" onclick="closeSheet()">Tutup</button>', { label: 'Foto' }); return; }
      const lp = e.target.closest('[data-lap]'); if (lp) { const l = [].concat.apply(D.luar, D.jobs.map(j => j.laporan)).find(x => x.id === lp.dataset.lap); showDetail([l.id, D.tanggal, D.shift, l.gl, l.kat, l.min, l.max, l.unit, l.menit, l.foto.length, 'Aktif', l.ts, l.ts, l.ket, l.kj, l.lok, '']); return; }
      const sr = e.target.closest('[data-saring]'); if (sr) { L.saring = L.saring === sr.dataset.saring ? '' : sr.dataset.saring; gambarLph(); return; }
      const b = e.target.closest('[data-l]'); if (!b) return;
      const jn = b.closest('[data-job]'), j = jn && D.jobs.find(x => x.id === jn.dataset.job), ar = b.closest('[data-area]');
      const a = b.dataset.l;
      if (a === 'ulang') { L.err = ''; b.disabled = true; muatLph(); }
      if (a === 'buat') keInput(j);
      if (a === 'isi') formHasil(j);
      if (a === 'rutin') { const n = D.jobs.filter(x => x.ai === +ar.dataset.area && rutin(x) && x.status === 'BELUM'); if (await confirmSheet('Pekerjaan rutin terlaksana?', n.map(x => 'No. ' + x.no + ' ' + esc(x.kerja) + (x.unit.length ? ' (' + esc(x.unit.join(', ')) + ')' : '')).join('<br>') + '<br><br>Tercatat atas nama Anda. Bila ada yang tidak terlaksana, isi satu per satu lewat Status &amp; catatan.', 'Ya, terlaksana')) { b.disabled = true; try { const r = await api('lph.rutin', { tanggal: L.tgl, shift: L.shift, area: +ar.dataset.area }, { timeout: 45000 }); toast(r.n + ' pekerjaan rutin ditandai terlaksana.', 'ok'); } catch (x) { toast(x.message, 'err', 6000); } muatLph(true); } }
      if (a === 'unduh') unduh('LPH');
      if (a === 'salin') salin(teksLph(D));
      if (a === 'kirim') { const el = openSheet('<h2 class="h-sm">Kirim LPH area ini?</h2><p class="b-md muted">Nama Anda tercatat sebagai pelapor. Isi LPH dibekukan: koreksi Laporan Harian sesudahnya tidak mengubah dokumen ini.</p><label class="field"><span>Catatan area (opsional)</span><textarea class="in" rows="3" maxlength="500"></textarea></label><div class="grid2" style="margin-top:16px"><button class="btn btn-sec" data-a="no">Kembali</button><button class="btn btn-primary" data-a="ya">Kirim LPH</button></div>', { label: 'Kirim LPH' }); el.onclick = async ev => { const x = ev.target.closest('[data-a]'); if (!x) return; if (x.dataset.a === 'no') { closeSheet(); return; } x.disabled = true; const cat = $('textarea', el).value; closeSheet(); await areaFinal(+ar.dataset.area, true, cat); }; }
      if (a === 'buka' && await confirmSheet('Buka kembali LPH?', 'Isinya kembali mengikuti Laporan Harian terbaru dan perlu dikirim ulang. Nomor revisinya naik, revisi sebelumnya tetap tersimpan.', 'Buka kembali')) areaFinal(+ar.dataset.area, false, '');
    };
  }
  async function areaFinal(no, final, catatan) {
    try { await api('lph.area', { tanggal: L.tgl, shift: L.shift, area: no, final, catatan }, { timeout: 45000 }); toast(final ? 'LPH terkirim dan isinya dibekukan.' : 'LPH dibuka kembali.', 'ok'); } catch (x) { toast(x.message, 'err', 6000); }
    muatLph(true);
  }

  // ---------------------------------------------------------------- isi hasil satu pekerjaan
  function formHasil(j) {
    const D = L.data, wtf = j.jenis === 'WTF', fotoBaru = [], maks = Math.max(setNum('MAKS_FOTO', 3), wtf ? j.unit.length : 0); let fotoLama = j.foto.slice();
    let status = j.manual ? j.status : '';
    const kosongAir = j.air.filter(a => a.vol == null), luar = D.luar;
    const el = openSheet('<h2 class="h-sm">' + esc(j.kerja) + '</h2><p class="cap" style="margin:2px 0 12px">' + esc(j.jenis === 'WTF' ? j.unit.map(w => 'WTF ' + wfAngka(w)).join(', ') : [j.unit.join(', '), lokTeks(j)].filter(Boolean).join(' · ')) + '</p><form class="stack">' +
      (wtf ? '<div class="stack sm"><p class="l-md" style="margin:0">' + airJudul(j) + '</p>' + (kosongAir.length ? (App.rc === 'ADM' ? '<div class="banner info">' + ic('drop') + '<span>Flow meter diisi Pengawas atau Unit Head.</span></div>' : kosongAir.map((a, i) => '<div class="sub" data-air="' + i + '"><b>' + esc(a.wf) + '</b><div class="grid2 tight"><label class="field sm"><span>' + (a.prev ? 'HM awal · otomatis' : 'HM awal') + '</span><input class="in num" name="a' + i + '" inputmode="decimal" autocomplete="off" value="' + (a.prev ? a.prev.hm : '') + '"></label><label class="field sm"><span>Flow meter (HM akhir)</span><input class="in num" name="b' + i + '" inputmode="decimal" autocomplete="off" placeholder="' + (a.prev ? a.prev.hm : '0') + '"></label></div><small class="cap num" data-v>' + (a.prev ? 'HM akhir ' + fTgl(a.prev.tgl) + ': ' + fNum(a.prev.hm, 2) : 'Belum ada HM sebelumnya') + '</small></div>').join('') + '<p class="cap" style="margin:0">Angka ini langsung masuk ke Penggunaan Air tanggal <b>' + fTgl(j.airTgl || j.tgl) + '</b>, bukan tanggal LPH ini.</p>') : '<div class="banner info">' + ic('check') + '<span>Semua flow meter sudah terisi. Ubah angkanya lewat Historical Air.</span></div>') + '</div>' : '') +
      '<div class="field"><span>Status</span><div class="lp-st" role="radiogroup" aria-label="Status pekerjaan">' + [['', 'Otomatis: ' + (j.oto.s === 'BELUM' && (wtf || rutin(j)) ? (wtf ? 'belum diisi' : 'belum dipastikan') : ST[j.oto.s][0].toLowerCase())], ['OK', ST.OK[0]], ['SBG', ST.SBG[0]], ['TDK', ST.TDK[0]]].map(x => '<button type="button" role="radio" class="chip" data-st="' + x[0] + '">' + x[1] + '</button>').join('') + '</div></div>' +
      '<label class="field" data-iss><span>Penyebab <b class="req">*</b></span><select class="in" name="issue"><option value="">Pilih penyebab</option>' + ISSUE().map(i => '<option' + (i === (j.issue || (j.bdl && j.bdl.length ? 'Delay BD' : '')) ? ' selected' : '') + '>' + esc(i) + '</option>').join('') + '</select></label>' +
      '<label class="field"><span>Catatan</span><textarea class="in" name="catatan" rows="3" maxlength="500" placeholder="' + (wtf ? 'Kondisi papan, meter, atau pompa' : 'Kondisi lapangan, tindak lanjut') + '">' + esc(j.catLph) + '</textarea></label>' +
      (!wtf && (j.laporan.length || luar.length) ? '<details class="lp-taut"' + (j.status === 'CEK' ? ' open' : '') + '><summary>Laporan Harian yang dipakai (' + j.laporan.length + ')</summary><div class="stack sm">' + j.laporan.concat(luar).map(l => '<label><input type="checkbox" name="taut" value="' + esc(l.id) + '"' + (j.laporan.indexOf(l) >= 0 ? ' checked' : '') + '><span><b class="num">' + (l.lok ? esc(l.lok) : 'STA ' + staR(l.min, l.max)) + '</b> ' + esc(l.unit) + ' · ' + esc(nameOf(l.gl)) + '</span></label>').join('') + '</div></details>' : '') +
      '<div data-fb><div class="thumbs" data-th></div>' + fotoTombol() + '<p class="cap ft-n"></p></div>' +
      '<div class="err"></div><div class="grid2"><button type="button" class="btn btn-sec" data-x>Batal</button><button class="btn btn-primary">Simpan</button></div></form>', { label: 'Hasil pekerjaan', sticky: true });
    const f = $('form', el), er = m => { $('.err', el).innerHTML = m ? '<div class="ferr">' + esc(m) + '</div>' : ''; };
    const setSt = s => { status = s; $$('[data-st]', el).forEach(b => { b.setAttribute('aria-pressed', b.dataset.st === s); b.setAttribute('aria-checked', b.dataset.st === s); }); $('[data-iss]', el).hidden = s !== 'SBG' && s !== 'TDK'; };
    setSt(status);
    const gFoto = () => {
      $('[data-th]', el).innerHTML = fotoLama.map((p, i) => '<div class="thumb"><img data-fid="' + esc(p.id) + '" alt="' + esc(p.ket || 'Foto tersimpan') + '"><button type="button" class="x" data-hl="' + i + '" aria-label="Hapus foto">' + ic('x', 's16') + '</button></div>').join('') +
        fotoBaru.map((p, i) => '<div class="lp-fb"><div class="thumb"><img src="' + p.data + '" alt="Foto baru"><button type="button" class="x" data-hb="' + i + '" aria-label="Hapus foto">' + ic('x', 's16') + '</button></div>' + (wtf ? '<select class="in" data-kt="' + i + '" aria-label="Waterfill di foto">' + j.unit.map(w => '<option value="' + esc(w) + '"' + (w === p.ket ? ' selected' : '') + '>WTF ' + esc(wfAngka(w)) + '</option>').join('') + '</select>' : '') + '</div>').join('');
      $$('img[data-fid]', el).forEach(im => fotoCached(im.dataset.fid).then(u => { im.src = u; }).catch(() => { }));
      const n = fotoLama.length + fotoBaru.length, l = $('[data-fb]', el); $('.ft-n', l).textContent = n >= maks ? 'Batas ' + maks + ' foto tercapai' : n + ' dari ' + maks + ' foto'; fotoSisa(l, maks - n);
    };
    gFoto();
    pasangFoto($('[data-fb]', el), { sisa: () => maks - fotoLama.length - fotoBaru.length, tgl: () => j.airTgl || j.tgl, tambah: p => { const pakai = fotoLama.concat(fotoBaru).map(x => x.ket); fotoBaru.push(Object.assign(p, { ket: wtf ? j.unit.find(w => pakai.indexOf(w) < 0) || j.unit[0] : '' })); gFoto(); } });
    el.addEventListener('change', e => { if (e.target.dataset.kt != null) fotoBaru[+e.target.dataset.kt].ket = e.target.value; });
    const ang = s => { const t = String(s || '').trim().replace(',', '.'); return t === '' ? null : /^\d+(\.\d{1,2})?$/.test(t) ? +t : NaN; };
    f.addEventListener('input', e => { const s = e.target.closest('[data-air]'); if (!s) return; const i = s.dataset.air, a = ang(f['a' + i].value), b = ang(f['b' + i].value), v = $('[data-v]', s); if (b == null) return; v.textContent = a == null || isNaN(a) || isNaN(b) ? 'Isi angka, maksimal 2 desimal' : b < a ? 'HM akhir lebih kecil dari HM awal' : 'Volume ' + fM3(b - a, 2); v.style.color = b >= a ? '' : 'var(--error)'; });
    el.addEventListener('click', async e => {
      const s = e.target.closest('[data-st]'); if (s) { setSt(s.dataset.st); return; }
      if (e.target.closest('[data-x]')) { closeSheet(); return; }
      const hb = e.target.closest('[data-hb]'); if (hb) { fotoBaru.splice(+hb.dataset.hb, 1); gFoto(); return; }
      const hl = e.target.closest('[data-hl]'); if (hl) { if (hl.dataset.yakin !== '1') { hl.dataset.yakin = '1'; toast('Tekan sekali lagi untuk menghapus foto tersimpan.', 'warn'); return; } const p = fotoLama[+hl.dataset.hl]; try { await api('lph.fotoHapus', { idFoto: p.id }); fotoLama = fotoLama.filter(x => x !== p); gFoto(); L.kotor = true; } catch (x) { toast(x.message, 'err'); } }
    });
    const idK = uuid();
    f.onsubmit = async e => {
      e.preventDefault(); er('');
      const p = { idJob: j.id, idKlien: idK, status, issue: status === 'SBG' || status === 'TDK' ? f.issue.value : '', catatan: f.catatan.value.trim(), tautan: j.tautan, air: [] };
      if ((status === 'SBG' || status === 'TDK') && !p.issue) return er('Pilih penyebabnya.');
      if (p.issue === 'Lainnya' && p.catatan.length < 3) return er('Jelaskan penyebabnya di catatan.');
      for (let i = 0; i < kosongAir.length && App.rc !== 'ADM'; i++) {
        const a = ang(f['a' + i].value), b = ang(f['b' + i].value); if (b == null) continue; const w = kosongAir[i].wf;
        if (isNaN(b) || a == null || isNaN(a)) return er(w + ': isi HM awal dan HM akhir dengan angka.'); if (b < a) return er(w + ': HM akhir lebih kecil dari HM awal.');
        p.air.push({ wf: w, hmAwal: a, hmAkhir: b });
      }
      const ck = $$('[name=taut]', el); if (ck.length) {
        const t = []; ck.forEach(c => { const asal = j.laporan.some(l => l.id === c.value), manual = j.tautan.indexOf(c.value) >= 0; if (c.checked && (!asal || manual)) t.push(c.value); if (!c.checked && asal && !manual) t.push('-' + c.value); if (!c.checked && j.tautan.indexOf('-' + c.value) >= 0) t.push('-' + c.value); });
        p.tautan = Array.from(new Set(t));
      }
      const b = $('button.btn-primary', f); b.disabled = true; b.textContent = 'Menyimpan…';
      const antre = async id => Outbox.add({ k: uuid(), type: 'lph', id, payload: Object.assign({ tanggal: j.tgl, shift: j.shift, kategori: 'Hasil LPH', lokasiLain: j.kerja }, p), photos: fotoBaru.map(x => ({ k: x.k, data: x.data, ket: x.ket, src: x.src || '' })), status: 'pending', created: Date.now() });
      try { await api('lph.save', p, { timeout: 45000 }); if (fotoBaru.length) await antre(j.id); closeSheet(); toast('Hasil pekerjaan tersimpan.' + (fotoBaru.length ? ' Mengunggah foto…' : ''), 'ok'); if (p.air.length) { Air.cache = {}; } muatLph(true); }
      catch (x) {
        if (x.code === 'NET') { await antre(null); closeSheet(); toast('Tidak ada sinyal. Disimpan di perangkat dan dikirim otomatis.', 'warn', 5000); return; }
        b.disabled = false; b.textContent = 'Simpan'; er(x.fields ? x.fields[Object.keys(x.fields)[0]] : x.message);
      }
    };
  }

  // ---------------------------------------------------------------- Laporan Harian dari rencana
  function isiForm(F, j) {
    const s = j.seg.length ? j.seg[0] : null, titik = s && s[1] - s[0] === 999 && s[0] % 1000 === 0;
    Object.assign(F, { tanggal: j.tgl, shift: j.shift, kategori: j.kategori, refDop: j.id, refNama: j.kerja + (j.unit.length ? ' · ' + j.unit.join(', ') : '') });
    const u = j.unit.filter(x => tipeOf(x)).map(x => ({ tipe: tipeOf(x), no: x })); F.units = u.length ? u : [{ tipe: '', no: '' }];
    if (s) Object.assign(F, { lokMode: 'STA', kmAwal: String(Math.floor(s[0] / 1000)), mAwal: String(s[0] % 1000), kmAkhir: titik ? '' : String(Math.floor(s[1] / 1000)), mAkhir: titik ? '' : String(s[1] % 1000) });
    else Object.assign(F, { kmAwal: '', mAwal: '', kmAkhir: '', mAkhir: '' });
    F.kendala = []; F.bdSkip = [];
  }
  async function keInput(j) {
    if (!Form.F) await Form.load();
    if (Form.F.editId || (Form.dirty && (Form.F.keterangan || Form.F.photos.length || Form.F.kendala.some(k => !k.auto)) && Form.F.refDop !== j.id)) { if (!(await confirmSheet('Ganti isi form?', 'Form Laporan Harian masih berisi draf lain. Isinya akan diganti dengan rencana ini.', 'Ganti'))) return; }
    if (!(Form.F.refDop === j.id && Form.dirty)) { Form.F = Form.blank(); isiForm(Form.F, j); Form.errs = {}; Form.persist(); }
    LS.set('inTab', 'LAP'); go('input');
  }
  /** V1.6.5: boot hanya memuat rencana kemarin sampai besok. Tanggal lain dimuat saat dipilih di form, supaya laporan susulan tetap tertaut ke pekerjaannya. → { st: ADA | MUAT | GAGAL, rows, kunci: { no area: nama } } */
  const HL = {}, diBoot = (tgl, a) => { const t = (App.boot && App.boot.today) || todayWIB(); return tgl >= tglPlus(t, a) && tgl <= tglPlus(t, 1); };
  const lphBeku = apa => '<div class="banner warn">' + ic('lock') + '<span><b>' + esc(apa) + ' sudah dikirim.</b> Laporan susulan tetap tersimpan, tetapi dokumennya baru berubah setelah Unit Head membuka kembali LPH-nya.</span></div>';
  function gambarRencana() { const w = $('#dpWrap'), F = Form.F; if (w && F && App.route === 'input' && !F.editId) w.innerHTML = pilihRencana(F); }
  function hariRencana(tgl, shift) {
    if (!tgl || diBoot(tgl, -1)) return { st: 'ADA', rows: ((App.boot && App.boot.dop && App.boot.dop.rows) || []).filter(r => r.tgl === tgl && r.shift === shift) };
    const k = tgl + '|' + shift; if (HL[k] && !(HL[k].st === 'ADA' && Date.now() - HL[k].t > 300000)) return HL[k];
    if (!App.boot || !App.boot.dop) return { st: 'ADA', rows: [] };
    const lama = HL[k]; HL[k] = { st: 'MUAT', rows: [] };
    ambil('dop.get', tgl, shift).then(d => { HL[k] = { st: 'ADA', rows: d.rows, kunci: d.kunci, t: Date.now() }; }, () => { HL[k] = lama || { st: 'GAGAL', rows: [] }; }).then(gambarRencana);
    return HL[k];
  }
  /** Kartu pilihan rencana di atas form Laporan Harian. */
  function pilihRencana(F) {
    if (F.editId || F.jenis === 'BD') return '';
    if (F.refDop) return '<div class="banner info dp-ref">' + ic('calendar') + '<span>Dari rencana: <b>' + esc(F.refNama || F.refDop) + '</b></span><button type="button" class="btn btn-sm btn-sec" data-rlepas>Lepas</button></div>';
    const H = hariRencana(F.tanggal, F.shift);
    if (H.st === 'MUAT') return '<div class="banner info dp-muat">' + ic('refresh', 'spin') + '<span>Memuat rencana ' + fTgl(F.tanggal) + '…</span></div>';
    if (H.st === 'GAGAL') return '<div class="banner warn dp-muat">' + ic('wifioff') + '<span><b>Rencana ' + fTgl(F.tanggal) + ' belum termuat.</b> Tanpa itu laporan tidak tertaut ke pekerjaannya.</span><button type="button" class="btn btn-sm btn-sec" data-rmuat>Muat lagi</button></div>';
    const beku = Object.keys(H.kunci || {}).map(k => H.kunci[k]), tandaBeku = beku.length ? lphBeku('LPH ' + beku.join(', ')) : '';
    const rows = H.rows.filter(r => r.jenis === 'KERJA'); if (!rows.length) return tandaBeku;
    const sudah = {}; mineGet().rows.forEach(r => { if (r[DS.ref] && r[DS.st] === 'Aktif') sudah[r[DS.ref]] = 1; });
    return tandaBeku + '<section class="card dp-pilih"><div class="card-h"><h2 class="t-md">Rencana ' + (F.tanggal === todayWIB() ? 'hari ini' : fTgl(F.tanggal)) + '</h2><span class="cap">Pilih agar form terisi sendiri</span></div><div class="dp-pil">' + rows.map(r => '<button type="button" data-rpilih="' + r.id + '"' + (sudah[r.id] ? ' class="ok"' : '') + '><b>' + (sudah[r.id] ? ic('check', 's16') : '') + esc(r.unit.join(', ') || r.kerja) + '</b><span>' + esc(r.unit.length ? r.kerja : r.area) + '</span><span class="num">' + esc(lokTeks(r)) + '</span></button>').join('') + '</div></section>';
  }
  function pasangRencana(page, F) {
    page.addEventListener('click', e => {
      const p = e.target.closest('[data-rpilih]'), l = e.target.closest('[data-rlepas]');
      if (e.target.closest('[data-rmuat]')) { delete HL[F.tanggal + '|' + F.shift]; gambarRencana(); }
      if (p) { const j = hariRencana(F.tanggal, F.shift).rows.find(r => r.id === p.dataset.rpilih), simpan = { photos: F.photos, keterangan: F.keterangan }; isiForm(F, j); Object.assign(F, simpan); Form.errs = {}; Form.persist(); viewInput({}); }
      if (l) { F.refDop = ''; F.refNama = ''; Form.persist(); viewInput({}); }
    });
  }

  // ---------------------------------------------------------------- teks & dokumen
  const stTeks = j => j.status === 'BELUM' && j.jenis !== 'KERJA' ? (rutin(j) ? 'Belum dipastikan' : 'Belum diisi') : ST[j.status][0];
  /** Isi kolom "Laporan pelaksanaan" satu pekerjaan: { aktual: [], catatan: [] } */
  function pelaksanaan(j) {
    const ak = [], ct = [];
    if (j.jenis === 'WTF') { ak.push(airJudul(j) + ':'); j.air.forEach(a => ak.push(airBaris(a))); (j.airLain || []).forEach(a => ak.push(airBaris(a, true))); }
    // V1.5.4: Delay BD ditulis sekali per unit dari Historical BD; menit "Unit Breakdown" di laporan tidak diulang. Unit yang sudah dijelaskan di catatan manual dilewati.
    const bdl = (j.bdl || []).filter(e => !(j.catLph && /\b(BD|breakdown|servis)\b/i.test(j.catLph) && j.catLph.toUpperCase().indexOf(unitKey(e.unit)) >= 0)), adaBd = !!(j.bdl && j.bdl.length);
    bdl.forEach(e => ct.push(bdTeks(e)));
    j.laporan.forEach(l => {
      ak.push((l.lok ? l.lok : 'KM ' + sta(l.min) + ' - KM ' + sta(l.max)) + (l.unit ? ' | ' + l.unit : '') + (CARA[l.cara] && l.cara !== 'TAUT' ? ' (' + CARA[l.cara].toLowerCase() + ')' : ''));
      const kj = kjParse(l.kj); Object.keys(kj).filter(k => k !== BD_JENIS || !adaBd).forEach(k => ct.push((k === 'Hujan' ? 'Delay rain' : k === BD_JENIS ? 'Delay BD' : k) + ' ' + fMenit(kj[k]) + (k === BD_JENIS && l.bd.length ? ': ' + l.bd.map(b => b[0] + ' ' + (b[2] || b[1])).join(', ') : '')));
      if (l.ket) ct.push(l.ket);
    });
    if (!j.manual && j.oto.ket && j.status !== 'BELUM' && !(j.oto.s === 'TDK' && adaBd)) ct.push(j.oto.ket);
    if (j.issue || j.catLph) ct.unshift((j.issue || '') + (j.issue && j.catLph ? ': ' : '') + (j.catLph || ''));
    return { aktual: ak, catatan: ct };
  }
  function teksLph(D) {
    const A = []; D.jobs.forEach(j => { let a = A.find(x => x.ai === j.ai); if (!a) A.push(a = { ai: j.ai, area: j.area, pengawas: j.pengawas, kode: j.kode, jobs: [] }); a.jobs.push(j); });
    return T.tulis({ tanggal: D.tanggal, shift: D.shift, areas: A }, j => { const p = pelaksanaan(j); return stTeks(j) + (p.aktual.length ? ' | ' + p.aktual.join('; ') : '') + (p.catatan.length ? ' | ' + p.catatan.join('; ') : ''); }) +
      (D.airLuar && D.airLuar.air.length ? '\n\nPenggunaan air ' + fTgl(D.airLuar.tgl) + ' (H-1):\n' + D.airLuar.air.map(a => airBaris(a)).join('\n') : '');
  }
  /** Isi kolom PIC: nama, lalu kompetensinya di baris bawah. LPH yang dibekukan sebelum V1.6.3 tidak punya data pic: hanya nama yang tersimpan. */
  const picBaris = j => !j.pic ? (j.tm ? [j.tm] : []) : [].concat.apply([], j.pic.map(p => [p.n, 'Kompetensi : ' + (p.k || '-')]));
  const loadSkrip = (nama, ada) => ada() ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/' + nama + '.js?v=' + (window.APP_BUILD || '1'); s.onload = res; s.onerror = () => rej(new Error('Gagal memuat pembuat dokumen. Periksa sinyal.')); document.head.appendChild(s); });
  const loadDok = () => loadSkrip('dokumen', () => window.Dok), loadPkh = () => loadDok().then(() => loadSkrip('pkh', () => window.Pkh));
  // ---------------------------------------------------------------- V1.6.6: PKH Road Maintenance, semua area satu lembar per shift (js/pkh.js)
  /** Uraian, lokasi, dan unit dalam satu kalimat: "Resheeting KM 60 - KM 62, GD 35, CP 11". */
  function teksKegiatan(j) {
    if (j.jenis === 'WTF') return [j.kerja].concat(j.unit.map(w => 'WTF ' + wfAngka(w)), j.catatan || []).join(', ');
    const r = T.rutinDef(j), lok = T.adaDiTeks(j) ? '' : lokTeks(j); // uraian rutin sudah memuat nomor LV: dipindah ke belakang supaya tidak tertulis dua kali
    return [(r ? j.kerja.replace(/\s+dengan mengoperasikan\s+LV.*$/i, '') : j.kerja) + (lok ? ' ' + lok : '')].concat(j.unit, j.catatan || []).join(', ') + (r && r.alat ? ' ' + r.alat : '');
  }
  /** TD = tanda tangan dari TtdUI.dok(). Rencana sebelum V1.6.7 tidak punya pilihan nama: pembuat dan pengawasnya dicetak seperti dulu. */
  function isiPkh(D, areas, TD) {
    const no = String(D.shift).replace(/\D/g, '') || D.shift, sama = (x, y) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '') === String(y).toLowerCase().replace(/[^a-z0-9]/g, '');
    /** PIC lain dari pengawasnya: nama dan kompetensi. PIC = pengawas area: namanya saja, kompetensinya sudah ada di kolom sebelah. */
    const pic = (a, j) => !j.pic ? (j.tm ? [[j.tm]] : []) : [].concat.apply([], j.pic.map(p => !j.tm || sama(p.n, a.pengawas) ? [[p.n]] : [[p.n], [p.k || 'Kompetensi : -', 1]]));
    return { K: Dok.alat.kop({ jenis: 'PKH', set: (App.boot && App.boot.settings) || {} }), tanggal: D.tanggal, shift: no, shiftLapor: no, orang: TtdUI.orang((TD && TD.ttd) || D.ttd, TD && TD.gambar, D.dibuat || nameOf(areas[0].oleh), Array.from(new Set(areas.map(a => a.pengawas))).join(', ')), kanan: '', plan: null, pic: true,
      lembar: [{ nama: '', areas: areas.map(a => {
        const m = /^(.*[A-Za-z]{3,}.*?)[\s,:(-]*((?:km|sta)\b.*?)\)?$/i.exec(a.area); // "BYPASS KM 27 - KM 32": nama di pita, Km di kolom Area
        return { nama: m ? m[1] : a.area, ket: m ? ['(' + m[2] + ')'] : [], awas: [['', a.pengawas + (a.kode ? ' (' + a.kode + ')' : ''), a.komp]], jobs: a.jobs.map(j => ({ no: j.no, kerja: teksKegiatan(j), pic: pic(a, j), risiko: (j.risiko || []).join('\n'), dok: j.atur && j.atur.map(r => [AturUI.label(r), AturUI.singkat(r)]) })) };
      }) }] };
  }
  function unduh(jenis) {
    const D = jenis === 'LPH' ? L.data : P.data, rows = jenis === 'LPH' ? D.jobs : D.rows, areas = []; rows.forEach(r => { let a = areas.find(x => x.ai === r.ai); if (!a) areas.push(a = { ai: r.ai, area: r.area, pengawas: r.pengawas, kode: r.kode, komp: r.komp, oleh: r.oleh, jobs: [] }); a.jobs.push(r); });
    const draf = jenis === 'LPH' ? areas.filter(a => !(D.area[a.ai] || {}).final).length : 0;
    const nFoto = jenis === 'LPH' ? D.jobs.reduce((t, j) => t + fotoJob(j).length, 0) : 0;
    const el = openSheet('<h2 class="h-sm">Unduh ' + (jenis === 'LPH' ? 'Laporan Pekerjaan Harian' : 'Perintah Kerja Harian') + '</h2><p class="cap" style="margin:2px 0 12px">' + fTgl(D.tanggal) + ' · ' + esc(D.shift) + '</p><div class="stack"><label class="field"><span>Area pengawas</span><select class="in" id="udA"><option value="">Semua area (' + (jenis === 'LPH' ? 'satu lembar per area' : 'satu lembar') + ')</option>' + areas.map(a => '<option value="' + a.ai + '">' + esc(a.area) + ' · ' + esc(a.pengawas) + '</option>').join('') + '</select></label>' + (draf ? '<p class="cap" style="margin:0">' + draf + ' area belum dikirim. Dokumennya bertanda DRAF.</p>' : '') +
      (nFoto ? '<label class="sw"><input type="checkbox" id="udF" checked><i></i><span>Sertakan ' + nFoto + ' foto</span></label>' : '') + '<div class="grid2"><button class="btn btn-sec btn-lg" data-u="excel">' + ic('table') + ' Excel</button><button class="btn btn-primary btn-lg" data-u="pdf">' + ic('file') + ' PDF</button></div><div class="cap" id="udS" role="status"></div></div>', { label: 'Unduh dokumen' });
    el.onclick = async e => {
      const b = e.target.closest('[data-u]'); if (!b) return; $$('[data-u]', el).forEach(x => { x.disabled = true; });
      const st = t => { const s = $('#udS'); if (s) s.textContent = t; };
      try {
        st('Menyiapkan dokumen…'); const no = +$('#udA').value, pilih = areas.filter(a => !no || a.ai === no), namaA = no ? '_' + pilih[0].area.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
        if (jenis === 'PKH') { const nama = 'PKH_' + D.tanggal + '_' + D.shift.replace(/\s/g, '') + namaA; await loadPkh(); const TD = await TtdUI.dok({ sub: 'RM', tgl: D.tanggal, shift: D.shift, sidik: D.ttd && D.ttd.sidik }); st('Membuat file…'); await Pkh[b.dataset.u](isiPkh(D, pilih, TD), nama); closeSheet(); const L0 = TtdUI.pesanLuring(TD, D.ttd); toast(nama + (b.dataset.u === 'pdf' ? '.pdf' : '.xlsx') + ' diunduh.' + L0, L0 ? 'warn' : 'ok', 5000); return; }
        await loadDok(); const foto = !!($('#udF') && $('#udF').checked), S = (App.boot && App.boot.settings) || {};
        const dok = { jenis, tanggal: D.tanggal, shift: D.shift, set: S, areas: [] }; let k = 0, gagal = 0; const tot = pilih.reduce((t, a) => t + (foto ? a.jobs.reduce((x, j) => x + fotoJob(j).length, 0) : 0), 0);
        const TD = await TtdUI.dok({ sub: 'RM', tgl: D.tanggal, shift: D.shift, lph: true, sidik: D.ttd && D.ttd.sidik });
        for (const a of pilih) {
          const F = D.area[a.ai] || {}, dibuat = F.beku ? (F.nama && F.nama['*dibuat']) || nm(F, a.oleh) : D.dibuat || nm(F, a.oleh), TA = F.beku ? (TD && !TD.luring ? TD.area[a.ai] : F.ttd) : (TD && TD.ttd) || D.ttd, o = { area: a.area, pengawas: a.pengawas, kode: a.kode, komp: a.komp, orang: TtdUI.orang(TA, TD && TD.gambar, dibuat, a.pengawas), dilaporkan: F.final ? nm(F, F.oleh) : '', rev: !F.final ? 'DRAF, BELUM DIKIRIM' : F.beku ? 'REVISI : ' + F.rev : '', waktu: F.final ? fWaktu(F.pada) : '', catatan: F.cat || '', jobs: [] };
          for (const j of a.jobs) {
            const p = pelaksanaan(j), fs = [];
            if (foto) for (const f of fotoJob(j)) { st('Memuat foto ' + (++k) + ' dari ' + tot + '…'); try { fs.push({ data: await kecilkan(await fotoCached(f.id)), ket: f.ket ? 'WTF ' + wfAngka(f.ket) : '' }); } catch (x) { gagal++; } }
            o.jobs.push({ no: j.no, kerja: j.kerja, lokasi: j.jenis === 'WTF' ? j.unit.map(w => 'Km ' + wfAngka(w)).join(', ') : lokTeks(j), unit: j.jenis === 'WTF' ? j.unit.map(w => 'WTF ' + wfAngka(w)).join(', ') : j.unit.join(', ') + ((T.rutinDef(j) || {}).alat ? (j.unit.length ? '\n' : '') + T.rutinDef(j).alat : ''), pic: picBaris(j), risiko: (j.risiko || []).join('\n'), atur: AturUI.baris(j.atur), ket: j.catatan, st: j.status, status: stTeks(j), aktual: p.aktual, catatan: p.catatan, foto: fs });
          }
          dok.areas.push(o);
        }
        if (!no) dok.luar = D.luar.map(l => { const p = pelaksanaan({ laporan: [l], oto: {}, status: 'OK', bdl: l.bdl }); return { kerja: l.kat, atur: AturUI.baris(l.atur), lokasi: l.lok || 'KM ' + sta(l.min) + ' - KM ' + sta(l.max), unit: l.unit, oleh: (D.luarNama && D.luarNama[l.gl]) || nameOf(l.gl), catatan: p.catatan }; }).concat(D.airLuar && D.airLuar.air.length ? [{ kerja: 'Penggunaan air ' + fTgl(D.airLuar.tgl) + ' (H-1)', aktual: D.airLuar.air.map(a => airBaris(a)), catatan: [] }] : []);
        st('Membuat file…'); const nama = jenis + '_' + D.tanggal + '_' + D.shift.replace(/\s/g, '') + namaA + (dok.areas.some(a => /^DRAF/.test(a.rev)) ? '_DRAF' : no && (D.area[no] || {}).rev ? '_Rev' + D.area[no].rev : '');
        await Dok[b.dataset.u](dok, nama); closeSheet(); toast(nama + (b.dataset.u === 'pdf' ? '.pdf' : '.xlsx') + ' diunduh.' + (gagal ? ' ' + gagal + ' foto gagal dimuat.' : '') + TtdUI.pesanLuring(TD, D.ttd), gagal || TtdUI.pesanLuring(TD, D.ttd) ? 'warn' : 'ok', 5000);
      } catch (x) { if (x.code === 'BERUBAH') { closeSheet(); if (jenis === 'LPH') muatLph(); else muatPlan(); } st(''); $$('[data-u]', el).forEach(y => { y.disabled = false; }); toast(x.message || 'Dokumen gagal dibuat.', 'err', 6000); console.error(x); }
    };
  }
  /** Perkecil foto untuk dokumen (sisi terpanjang 900 px) → { url, w, h }. */
  async function kecilkan(url) {
    const im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = url; }), s = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return { url: c.toDataURL('image/jpeg', .72), w: c.width, h: c.height };
  }
  return { plan, lph, buka, dariLineup, segarkan: () => { if (App.route === 'lph') muatLph(true); }, pilihRencana, pasangRencana, _P: P, _L: L, alat: { diBoot, lphBeku, ambil, bilah, pasangBilah, kosong, salin, kecilkan, loadDok, loadPkh, loadSkrip, Kas, daftarPgw, tulisPgw } }; // alat: dipakai js/sub.js (V1.6)
})();
