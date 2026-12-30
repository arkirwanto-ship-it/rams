/* HARPA V1.6 — sub section Produksi Hauling RTP (ROM to Port) dan Port Management.
   SubUI.bilah(menu)  = pemilih sub section (RTP · Road Maintenance · Port) di Input, Laporan Saya, Daily Plan, dan LPH
   SubUI.input()      = laporan harian: satu form per shift; RTP dari daftar kegiatan PKH, Port dari jenis pekerjaan
   SubUI.plan() / lph() / mine() = rencana, LPH, dan daftar laporan sub section itu
   Road Maintenance tetap memakai layar lama (viewInput, DopUI, viewMine); modul ini tidak menyentuh datanya. */
window.SubUI = (() => {
  const { diBoot, lphBeku, bilah: bilahTgl, pasangBilah, kosong, salin, kecilkan, loadDok, loadPkh, loadSkrip, Kas, daftarPgw } = DopUI.alat;
  const SUB = { RTP: { n: 'Produksi Hauling RTP', a: 'RTP', b: 'ROM to Port', ik: 'truck' }, RM: { n: 'Road Maintenance', a: 'Road', b: 'Maintenance', ik: 'route' }, PORT: { n: 'Port Management', a: 'Port', b: 'Management', ik: 'ship' } };
  const ST = { OK: ['Terlaksana', 'p-ok', 'check'], SBG: ['Sebagian', 'p-warn', 'clock'], TDK: ['Tidak terlaksana', 'p-err', 'x'], BELUM: ['Belum ada laporan', 'p-lock', 'clock'] };
  const ST_SU = { OK: 'Selesai', SBG: 'Masih proses', TDK: 'Belum ditindak' }; // Speak Up: status tindak lanjut
  const KERJA = { // Port: jenis pekerjaan. u = bertonase (jam, unit, ritase, tonase)
    BARGING: { l: 'Barging', ik: 'ship', w: 'blue', u: 1, ket: 'Muat batu bara ke tongkang' }, REHANDLING: { l: 'Rehandling', ik: 'repeat', w: 'orange', u: 1, ket: 'Pindah stok di port' }, TRIMMING: { l: 'Trimming', ik: 'sliders', w: 'purple', u: 1, ket: 'Perataan muatan atau stok' },
    GENERAL: { l: 'General', ik: 'plusc', w: 'green', ket: 'Pekerjaan umum' }, OBSERVASI: { l: 'Observasi', ik: 'search', w: 'navy', ket: 'Hasil pengamatan' }, SPEAKUP: { l: 'Speak Up', ik: 'mega', w: 'red', ket: 'Laporan bahaya atau usulan' }
  };
  const R = { id: 0, sub: 1, tgl: 2, shift: 3, area: 4, gl: 5, n: 6, ring: 7, ton: 8, foto: 9, st: 10, ts: 11, u: 12, ket: 13 };
  const LAIN = ['RTP', 'PORT'], PORT_AREA = 'Port Tuhup';
  const kata = sub => sub === 'PORT' ? 'pekerjaan' : 'kegiatan';
  const stL = (st, kode) => (kode === 'SPEAKUP' && ST_SU[st]) || (ST[st] || ST.BELUM)[0];
  const pil = (st, kode) => { const s = ST[st] || ST.BELUM; return '<span class="pill ' + s[1] + '">' + ic(s[2], 's16') + esc(stL(st, kode)) + '</span>'; };
  const kmT = seg => seg && seg.length ? 'Km ' + fNum(seg[0][0] / 1000, seg[0][0] % 1000 ? 1 : 0) + ' – Km ' + fNum(seg[0][1] / 1000, seg[0][1] % 1000 ? 1 : 0) : '';
  const rapat = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const user = () => Session.get().user.username;
  const clone = o => JSON.parse(JSON.stringify(o));
  /** "7.500" → 7500, "12,5" → 12.5, "" → '', selain angka → NaN. Titik sebagai pemisah ribuan mengikuti kebiasaan menulis di lapangan. */
  function angka(s) {
    const t = String(s == null ? '' : s).trim().replace(/\s/g, ''); if (!t) return '';
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return +t.replace(/\./g, '').replace(',', '.');
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) && !/^\d+,\d{3}$/.test(t)) return +t.replace(/,/g, '');
    return /^\d+([.,]\d{1,3})?$/.test(t) ? +t.replace(',', '.') : NaN;
  }
  const des = n => n === '' || n == null ? '' : fNum(n, n % 1 ? (Math.abs(n * 10 % 1) > 1e-9 ? 2 : 1) : 0);
  const durasi = (a, b) => { if (!jamValid(a) || !jamValid(b)) return 0; const m = t => +t.slice(0, 2) * 60 + +t.slice(3); return (m(b) - m(a) + 1440) % 1440; };
  /** Label dua angka kegiatan RTP, menyesuaikan jenis kegiatannya. */
  function labelAngka(t) {
    if (/speak\s*up/i.test(t)) return ['Operator ditemui', 'Temuan']; // V1.6.4: kegiatan patrol
    if (/\bKTA\b|\bTTA\b/i.test(t)) return ['KTA & TTA ditemukan', 'Belum selesai']; // V1.6.6: kegiatan dari draft 29 Des 2026
    if (/rest time/i.test(t)) return ['Operator diperiksa', 'Tidak patuh'];
    if (/kepatuhan berkendara|ketertiban parkir/i.test(t)) return ['Unit diamati', 'Temuan'];
    if (/fatigue|harvard/i.test(t)) return ['Operator dicek', 'Tidak fit'];
    if (/\bWUC\b|wake\s*up\s*call/i.test(t)) return ['Operator hadir', 'Temuan'];
    if (/screening|extend trip/i.test(t)) return ['Operator di-screening', 'Tidak lolos'];
    if (/unit berhenti/i.test(t)) return ['Unit', 'Belum selesai'];
    if (/unit di ws|pengecekan unit/i.test(t)) return ['Unit dicek', 'Temuan'];
    if (/pelanggaran/i.test(t)) return ['Pelanggaran', 'Belum selesai'];
    if (/speed|kecepatan|jarak iring|perlambatan/i.test(t)) return ['Unit diamati', 'Temuan'];
    return ['Jumlah', 'Temuan'];
  }

  // ================================================================ pemilih sub section
  const S6 = () => (App.boot && App.boot.sub) || null;
  const izin = () => { const z = S6(); return z && z.izin && z.izin.length ? z.izin : ['RTP', 'RM', 'PORT']; };
  const daftar = menu => !S6() ? ['RM'] : ['RTP', 'RM', 'PORT'].filter(k => menu === 'dop' || menu === 'lph' || izin().indexOf(k) >= 0);
  const bolehSub = sub => izin().indexOf(sub) >= 0;
  function kini(menu, p) {
    if (!S6()) return 'RM';
    if (p && SUB[p.sub]) LS.set('sub', p.sub); else if (p && p.tgl) LS.set('sub', 'RM'); // tautan lama tanpa sub section = Road Maintenance
    const d = daftar(menu), s = LS.get('sub') || (izin().length < 3 ? izin()[0] : 'RM');
    return d.indexOf(s) >= 0 ? s : d[0];
  }
  const idSub = id => /^LRT-/.test(id || '') ? 'RTP' : /^LPM-/.test(id || '') ? 'PORT' : '';
  function bilah(menu) {
    if (['input', 'mine', 'dop', 'lph'].indexOf(menu) < 0) return '';
    const d = daftar(menu), s = kini(menu); if (d.length < 2) return '';
    if (menu === 'input' && (s === 'RM' ? Form.F && Form.F.editId : FS[s] && FS[s].editId)) return '';
    return '<nav class="sb-bar" aria-label="Sub section">' + d.map(k => '<button type="button" data-subpilih="' + k + '" aria-pressed="' + (k === s) + '" aria-label="' + SUB[k].n + '">' + ic(SUB[k].ik) + '<span><b>' + SUB[k].a + '</b><small>' + SUB[k].b + '</small></span></button>').join('') + '</nav>';
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-subpilih]'); if (!b || b.getAttribute('aria-pressed') === 'true') return; LS.set('sub', b.dataset.subpilih); router(); });

  // ================================================================ LAPORAN HARIAN
  const FS = { RTP: null, PORT: null }, errs = { RTP: {}, PORT: {} }, tKirim = {};
  const drafK = sub => 'draftsub:' + sub + ':' + user();
  const itemBaru = o => Object.assign({ u: uuid().slice(0, 8), ref: '', kode: 'KEG', kerja: '', st: '', buka: false, mulai: '', selesai: '', lokasi: '', tongkang: '', jetty: '', unit: '', rit: '', ton: '', jml: '', tmu: '', cat: '', lain: false }, o);
  function blank(sub) { const b = Form.blank(); return { sub, idKlien: uuid(), editId: '', tanggal: b.tanggal, shift: b.shift, area: sub === 'PORT' ? LS.get('subArea:PORT') || PORT_AREA : LineUpUI.areaSaya(b.tanggal, b.shift, areaRtp(b.tanggal)) || LS.get('subArea:RTP') || '', items: [], buang: [], keterangan: '', photos: [], fotoLama: [], owner: '' }; }
  const terisi = i => !!(i.st || i.cat || i.ton || i.rit || i.jml || i.tmu || i.mulai);
  function persist(sub) { clearTimeout(tKirim[sub]); tKirim[sub] = setTimeout(() => { if (Session.get() && FS[sub]) IDB.set(drafK(sub), { F: FS[sub], t: Date.now() }); }, 300); }
  async function hapusDraf(sub) { clearTimeout(tKirim[sub]); FS[sub] = blank(sub); errs[sub] = {}; await IDB.del(drafK(sub)); }
  /** V1.6.5: boot memuat rencana dua hari lalu sampai besok. Tanggal lain (laporan susulan) dimuat saat dipilih di form → { st: ADA | MUAT | GAGAL, jobs, kunci: [shift yang LPH-nya sudah dikirim] } */
  const HS = {};
  function hariSub(sub, tgl) {
    if (!tgl || !S6() || diBoot(tgl, -2)) return { st: 'ADA', jobs: ((S6() && S6().job) || []).filter(j => j.sub === sub && j.tgl === tgl), kunci: [] };
    const k = sub + tgl; if (HS[k] && !(HS[k].st === 'ADA' && Date.now() - HS[k].t > 300000)) return HS[k];
    const lama = HS[k], pakai = d => { HS[k] = { st: 'ADA', jobs: d.jobs, kunci: d.kunci || [], t: Date.now() }; if (sub === 'RTP') LineUpUI.ingat(tgl, d.lu); };
    HS[k] = { st: 'MUAT', jobs: [], kunci: [] };
    api('sub.get', { sub, tanggal: tgl }).then(d => { Kas.set('sub.get' + sub + tgl, d); pakai(d); }, () => { const c = Kas.get('sub.get' + sub + tgl); if (c) pakai(c); else HS[k] = lama || { st: 'GAGAL', jobs: [], kunci: [] }; }).then(() => {
      const F = FS[sub]; if (App.route === 'input' && !$('#sheet') && F && !F.editId && F.tanggal === tgl && kini('input') === sub && $('#fSub')) gambarForm(sub, {});
    });
    return HS[k];
  }
  const rencanaHari = (sub, tgl) => hariSub(sub, tgl).jobs;
  /** V1.6.4: pos patrol (PATROL ZONA 1 – 3) ada di Master seperti area lain, tetapi tidak menjadi area di PKH. */
  const patroli = a => /^\s*patrol/i.test(a);
  /** Area RTP pada tanggal itu: dari PKH bila sudah diisi, selain itu dari daftar bawaan di Master. Pos patrol selalu ikut. */
  function areaRtp(tgl) {
    const B = ((S6() && S6().bawaan) || []).map(a => ({ area: a.area, seg: a.seg, dariPlan: false, jobs: a.jobs.map(t => ({ kerja: t })) })), J = rencanaHari('RTP', tgl); if (!J.length) return B;
    const o = []; J.forEach(j => { let a = o.find(x => x.area === j.area); if (!a) o.push(a = { area: j.area, seg: j.seg, dariPlan: true, s1: j.s1, s2: j.s2, jobs: [] }); a.jobs.push(j); }); return o.concat(B.filter(b => patroli(b.area) && !o.some(x => rapat(x.area) === rapat(b.area))));
  }
  /** Samakan daftar kegiatan dengan rencana terbaru tanpa menghapus isian. */
  function sinkron(F) {
    if (F.editId) return;
    if (F.sub === 'RTP') {
      const A = areaRtp(F.tanggal); if (!A.some(a => a.area === F.area)) F.area = '';
      const a = A.find(x => x.area === F.area), lama = F.items.slice(), ambil = f => { const i = lama.findIndex(f); return i < 0 ? null : lama.splice(i, 1)[0]; };
      F.items = (a ? a.jobs : []).map(j => { const o = (j.id && ambil(x => x.ref === j.id)) || ambil(x => !x.lain && rapat(x.kerja) === rapat(j.kerja)); return Object.assign(o || itemBaru(), { ref: j.id || '', kerja: j.kerja, lokasi: j.lokasi || (o && o.lokasi) || '', lain: false }); });
      lama.filter(x => x.lain || (a && terisi(x))).forEach(x => F.items.push(Object.assign(x, { lain: true, ref: '' })));
    } else {
      const J = rencanaHari('PORT', F.tanggal);
      F.items = F.items.filter(x => !x.ref || terisi(x) || J.some(j => j.id === x.ref));
      J.forEach(j => { if (F.buang.indexOf(j.id) >= 0 || F.items.some(x => x.ref === j.id)) return; F.items.push(itemBaru({ ref: j.id, kode: j.kode, kerja: j.kerja, lokasi: j.lokasi, unit: j.unit, tongkang: j.tongkang, jetty: j.jetty, target: j.ton })); });
    }
  }
  const saran = k => { const z = S6() || {}, F = FS.PORT; const l = (z[k] || []).slice(); if (F) F.items.forEach(i => { if (i[k] && l.indexOf(i[k]) < 0) l.push(i[k]); }); return l; };
  const maksFoto = () => (S6() && S6().maksFoto) || 12;

  async function input(params) {
    const sub = params.edit ? idSub(params.edit) : kini('input');
    if (!FS[sub]) { const d = await IDB.get(drafK(sub)); if (App.route !== 'input') return; FS[sub] = d && d.F ? Object.assign(blank(sub), d.F) : blank(sub); }
    if (params.edit && FS[sub].editId !== params.edit) {
      if (!FS[sub].editId && FS[sub].items.some(terisi) && !(await confirmSheet('Ganti dengan laporan yang diedit?', 'Draf laporan baru yang belum dikirim akan diganti.', 'Lanjutkan'))) { go('input'); return; }
      shell('input', '<div class="card"><div class="sk" style="height:24px;width:60%"></div><div class="sk" style="height:200px;margin-top:12px"></div></div>');
      try {
        const d = await api('sub.lap.detail', { id: params.edit }), r = d.row, t = v => v === '' || v == null ? '' : des(v);
        FS[sub] = Object.assign(blank(sub), { editId: r[R.id], tanggal: r[R.tgl], shift: r[R.shift], area: r[R.area], keterangan: r[R.ket], owner: r[R.gl], fotoLama: d.foto, items: d.items.map(i => itemBaru(Object.assign({}, i, { u: uuid().slice(0, 8), rit: t(i.rit), ton: t(i.ton), jml: t(i.jml), tmu: t(i.tmu), lama: true }))) });
        LS.set('sub', sub); errs[sub] = {}; persist(sub);
      } catch (e) { toast(e.message, 'err'); go(CAN.input(App.rc) ? 'mine' : 'lph', { sub }); return; }
    }
    gambarForm(sub, params);
  }
  function dobel(F) { return F.editId ? null : mineAmbil().rows.find(r => r[R.sub] === F.sub && r[R.tgl] === F.tanggal && r[R.shift] === F.shift && r[R.area] === F.area && r[R.st] === 'Aktif'); }

  function gambarForm(sub, params) {
    const F = FS[sub], rtp = sub === 'RTP', H = F.editId ? { st: 'ADA', kunci: [] } : hariSub(sub, F.tanggal), muat = H.st === 'MUAT'; if (!muat) sinkron(F); // rencananya masih dimuat: isian tidak disentuh dulu
    const A = rtp && !F.editId ? areaRtp(F.tanggal) : [], adaPlan = F.editId || (rencanaHari(sub, F.tanggal).length > 0 && !(rtp && patroli(F.area))), luSaya = rtp && !F.editId ? LineUpUI.kalimatSaya(F.tanggal, F.shift) : '';
    const page = shell('input',
      (F.editId ? '<div class="banner info">' + ic('pencil') + '<span><b>Mode ubah</b> · ' + esc(F.editId) + (F.owner && F.owner !== user() ? ' · milik ' + esc(nameOf(F.owner)) : '') + '</span><button class="btn btn-sm btn-sec" data-f="batal">Batal ubah</button></div>' : heroInput()) +
      '<form id="fSub" class="input-layout" novalidate><div class="stack sb-form">' +
      '<section class="card"><div class="card-h"><h2 class="t-md">' + (rtp ? 'Waktu &amp; area' : 'Waktu &amp; lokasi') + '</h2>' + (daftar('input').length < 2 ? '<span class="cap">' + SUB[sub].n + '</span>' : '') + '</div><div class="grid2"><label class="field"><span>Tanggal <b class="req">*</b></span><input class="in" type="date" name="tanggal" value="' + esc(F.tanggal) + '" max="' + todayWIB() + '" min="' + todayWIB(-setNum('MUNDUR_HARI', 2)) + '"></label>' +
      '<label class="field"><span>Shift <b class="req">*</b></span><select class="in" name="shift">' + M('SHIFT').map(s => '<option value="' + esc(s.k) + '"' + (s.k === F.shift ? ' selected' : '') + '>' + esc(s.l) + '</option>').join('') + '</select></label></div><div data-err="tanggal"></div><div data-err="shift"></div>' +
      (rtp ? (F.editId ? '<p class="b-md" style="margin:12px 0 0">Area <b>' + esc(F.area) + '</b></p>' : '<p class="l-md" style="margin:16px 0 8px">Area <b class="req">*</b></p><div class="sb-area" role="radiogroup" aria-label="Area">' + A.filter(a => !patroli(a.area)).concat(A.filter(a => patroli(a.area))).map(a => '<button type="button" role="radio" class="chip' + (patroli(a.area) ? ' ptr' : '') + '" data-area="' + esc(a.area) + '" aria-pressed="' + (a.area === F.area) + '" aria-checked="' + (a.area === F.area) + '"><span><b>' + esc(a.area) + '</b>' + (a.seg.length ? '<small class="num">' + (patroli(a.area) ? kmT(a.seg).replace('– Km ', '– ') : kmT(a.seg)) + '</small>' : '') + '</span></button>').join('') + '</div>' + (luSaya ? '<p class="cap lu-saya">' + ic('users', 's16') + '<span>Line up: ' + esc(luSaya) + '</span></p>' : ''))
        : '<label class="field" style="margin-top:12px"><span>Area kerja <b class="req">*</b></span><input class="in" name="area" maxlength="60" list="dlPA" value="' + esc(F.area) + '" placeholder="' + PORT_AREA + '"></label><datalist id="dlPA">' + Array.from(new Set([PORT_AREA, 'Jetty', 'Stockpile port'].concat(rencanaHari('PORT', F.tanggal).map(j => j.area)))).map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>') +
      '<div data-err="area"></div></section>' + (H.kunci.indexOf(F.shift) >= 0 ? lphBeku('LPH ' + SUB[sub].a + ' ' + fTgl(F.tanggal) + ' ' + F.shift) : '') + (H.st === 'GAGAL' ? '<div class="banner warn dp-muat">' + ic('wifioff') + '<span><b>Rencana ' + fTgl(F.tanggal) + ' belum termuat.</b> Daftar di bawah bukan dari PKH tanggal itu.</span><button type="button" class="btn btn-sm btn-sec" data-f="muatlagi">Muat lagi</button></div>' : '') + '<div id="sbDobel"></div>' +
      '<section class="card" id="secKeg"><div class="card-h"><h2 class="t-md">' + (rtp ? 'Kegiatan' : 'Pekerjaan') + '</h2><span class="cap num" id="sbHit"></span></div>' +
      (F.editId || muat || H.st === 'GAGAL' || (rtp && !F.area) ? '' : '<p class="cap" style="margin:-6px 0 12px">' + (adaPlan ? 'Dari rencana ' + fTgl(F.tanggal) + '.' : rtp && patroli(F.area) ? 'Kegiatan patrol bawaan. Admin bisa mengubahnya di Pengaturan, Data Master.' : rtp ? 'PKH ' + fTgl(F.tanggal) + ' belum diisi. Daftar ini memakai kegiatan bawaan area.' : 'Belum ada rencana ' + fTgl(F.tanggal) + '. Tambahkan pekerjaan yang dilakukan.') + '</p>') +
      '<div id="sbItems"></div><div data-err="items"></div>' + (rtp ? '' : '<p class="l-md" style="margin:16px 0 8px">Tambah pekerjaan</p><div class="sb-jenis">' + Object.keys(KERJA).map(k => '<button type="button" data-tambah="' + k + '">' + tile(KERJA[k].ik, KERJA[k].w, 'soft', 'md') + '<span><b>' + KERJA[k].l + '</b><small>' + KERJA[k].ket + '</small></span></button>').join('') + '</div>') + '</section>' +
      '<section class="card" id="secFoto"><div class="card-h"><h2 class="t-md">Foto umum &amp; keterangan</h2></div><div data-fotobox="">' + '<div class="thumbs" data-th></div>' + fotoTombol() + '<p class="cap ft-n"></p></div>' +
      '<label class="field" style="margin-top:12px"><span>Keterangan</span><textarea class="in" name="keterangan" maxlength="500" rows="3" placeholder="' + (rtp ? 'Kondisi hauling, cuaca, antrean, dan hal yang perlu diteruskan ke shift berikutnya' : 'Kondisi port, cuaca, antrean tongkang, dan hal yang perlu diteruskan') + '">' + esc(F.keterangan) + '</textarea></label><div data-err="keterangan"></div></section></div>' +
      '<aside class="sum-panel"><section class="card sum-card desk-only" aria-label="Ringkasan laporan"><div class="card-h"><h2 class="t-md">Ringkasan</h2></div><dl class="sum" id="sbSum"></dl></section><div id="fErrTop"></div>' +
      '<button type="submit" class="btn btn-primary btn-lg btn-save">' + (F.editId ? 'Simpan Perubahan' : 'Kirim Laporan') + '</button><button type="button" class="btn btn-ghost btn-block" data-f="' + (F.editId ? 'batal' : 'reset') + '">' + ic('trash', 's16') + (F.editId ? ' Batal ubah' : ' Kosongkan form') + '</button></aside>' +
      ['tongkang', 'jetty'].map(k => '<datalist id="dl-' + k + '">' + saran(k).map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>').join('') + '<datalist id="dl-unit">' + M('UNIT').map(u => '<option value="' + esc(u.k) + '">').join('') + '</datalist></form>');
    setDeskSub(rtp ? 'Satu laporan per shift untuk satu area: tandai setiap kegiatan PKH' : 'Satu laporan per shift, berisi satu atau beberapa pekerjaan port');
    const f = $('#fSub', page), item = u => F.items.find(i => i.u === u);
    const simpan = () => persist(sub);

    // ---------------------------------------------------------------- kartu kegiatan
    const tbSt = (i, n) => '<div class="sb-st" role="group" aria-label="Status ' + (rtp ? 'kegiatan ' : 'pekerjaan ') + n + '">' + ['OK', 'SBG', 'TDK'].map(s => '<button type="button" class="s-' + s + '" data-st="' + s + '" aria-pressed="' + (i.st === s) + '">' + ic(ST[s][2], 's16') + '<span>' + (i.kode === 'SPEAKUP' ? ST_SU[s] : s === 'TDK' ? 'Tidak' : ST[s][0]) + '</span></button>').join('') + '</div>';
    const isiAng = (i, k, l, ph) => '<label class="field sm"><span>' + l + '</span><input class="in num" data-k="' + k + '" inputmode="decimal" autocomplete="off" maxlength="12" value="' + esc(i[k]) + '" placeholder="' + (ph || '0') + '"></label>';
    const isiTeks = (i, k, l, ph, o) => '<label class="field sm' + (o && o.lebar ? ' penuh' : '') + '"><span>' + l + '</span><input class="in" data-k="' + k + '" autocomplete="off" maxlength="' + ((o && o.maks) || 120) + '"' + (o && o.list ? ' list="dl-' + o.list + '"' : '') + ' value="' + esc(i[k]) + '" placeholder="' + esc(ph || '') + '"></label>';
    const isiCat = i => { const wajib = i.st === 'SBG' || i.st === 'TDK'; return '<label class="field sm penuh"><span>' + (i.kode === 'SPEAKUP' ? 'Tindak lanjut' : wajib ? 'Alasan' : 'Catatan') + (wajib ? ' <b class="req">*</b>' : '') + '</span><textarea class="in" data-k="cat" rows="2" maxlength="300" placeholder="' + (i.kode === 'SPEAKUP' ? 'Siapa menindaklanjuti dan kapan' : wajib ? 'Mengapa belum selesai, dan tindak lanjutnya' : 'Opsional') + '">' + esc(i.cat) + '</textarea></label>'; };
    const kotakFoto = i => '<div class="penuh" data-fotobox="' + i.u + '"><div class="thumbs" data-th></div>' + fotoTombol(true) + '</div>';
    const fotoItem = i => F.photos.some(p => p.it === i.u) || F.fotoLama.some(p => p.ket === String(F.items.indexOf(i) + 1));
    function kartuRtp(i, x) {
      const L = labelAngka(i.kerja), penuh = i.st && (i.buka || i.st !== 'OK' || i.jml || i.tmu || i.cat || fotoItem(i));
      return '<li class="sb-it' + (i.st ? ' s-' + i.st : '') + '" data-u="' + i.u + '"><div class="sb-h"><span class="dp-no num">' + (x + 1) + '</span>' + (i.lain && !F.editId ? '<label class="field"><span class="sr">Uraian kegiatan</span><textarea class="in" data-k="kerja" rows="2" maxlength="300" placeholder="Kegiatan di luar PKH">' + esc(i.kerja) + '</textarea></label><button type="button" class="icon-btn" data-buang aria-label="Hapus kegiatan ' + (x + 1) + '">' + ic('trash', 's16') + '</button>' : '<p>' + esc(i.kerja) + (i.lokasi ? ' <span class="cap">· ' + esc(i.lokasi) + '</span>' : '') + '</p>') + '</div>' + tbSt(i, x + 1) +
        (penuh ? '<div class="sb-det">' + isiAng(i, 'jml', L[0]) + isiAng(i, 'tmu', L[1]) + isiCat(i) + kotakFoto(i) + '</div>' : i.st ? '<button type="button" class="sb-more" data-buka>' + ic('plus', 's16') + ' Jumlah, temuan, catatan, atau foto</button>' : '') + '<div data-err="i.' + x + '"></div></li>';
    }
    function kartuPort(i, x) {
      const K = KERJA[i.kode] || KERJA.GENERAL, tdk = i.st === 'TDK'; let isi = '';
      if (K.u && !tdk) {
        const d = durasi(i.mulai, i.selesai), t = angka(i.ton);
        isi = (i.kode === 'BARGING' ? isiTeks(i, 'tongkang', 'Nama tongkang <b class="req">*</b>', 'BG …', { list: 'tongkang', maks: 60 }) + isiTeks(i, 'jetty', 'Jetty', 'Jetty 1', { list: 'jetty', maks: 40 }) : i.kode === 'TRIMMING' ? isiTeks(i, 'tongkang', 'Tongkang', 'Bila di tongkang', { list: 'tongkang', maks: 60 }) + isiTeks(i, 'lokasi', 'Lokasi', 'Stockpile …') : isiTeks(i, 'lokasi', 'Dari – ke', 'Stockpile A – hopper', { lebar: 1 })) +
          '<label class="field sm"><span>Jam mulai <b class="req">*</b></span>' + jamIn('data-k="mulai"', i.mulai) + '</label><label class="field sm"><span>Jam selesai' + (i.st === 'SBG' ? '' : ' <b class="req">*</b>') + '</span>' + jamIn('data-k="selesai"', i.selesai) + '</label>' +
          isiAng(i, 'ton', 'Tonase (ton)' + (i.kode === 'TRIMMING' ? '' : ' <b class="req">*</b>')) + isiAng(i, 'rit', 'Ritase') + isiTeks(i, 'unit', 'Unit' + (i.kode === 'BARGING' ? '' : ' <b class="req">*</b>'), 'Pisahkan dengan koma', { lebar: 1, maks: 200 }) +
          '<p class="cap num penuh sb-hit" data-hit>' + hitung(i) + '</p>'; void d; void t;
      } else if (!K.u) {
        isi = '<label class="field sm penuh"><span>' + (i.kode === 'SPEAKUP' ? 'Isi Speak Up' : i.kode === 'OBSERVASI' ? 'Yang diobservasi' : 'Uraian pekerjaan') + ' <b class="req">*</b></span><textarea class="in" data-k="kerja" rows="2" maxlength="300" placeholder="' + (i.kode === 'SPEAKUP' ? 'Bahaya, kondisi tidak aman, atau usulan' : i.kode === 'OBSERVASI' ? 'Perilaku, alat, atau area yang diamati' : 'Contoh: perapian area jetty') + '">' + esc(i.kerja) + '</textarea></label>' +
          (tdk ? '' : isiTeks(i, 'lokasi', 'Lokasi', 'Area kerja', { lebar: i.kode !== 'GENERAL' }) + (i.kode === 'GENERAL' ? isiTeks(i, 'unit', 'Unit', 'Bila ada') : i.kode === 'OBSERVASI' ? isiAng(i, 'jml', 'Jumlah diamati') + isiAng(i, 'tmu', 'Temuan') : ''));
      }
      return '<li class="sb-it port' + (i.st ? ' s-' + i.st : '') + '" data-u="' + i.u + '"><div class="sb-h">' + tile(K.ik, K.w, 'soft', 'md') + '<p><b>' + (x + 1) + '. ' + K.l + '</b>' + (i.ref && (i.target || rapat(i.kerja) !== rapat(K.l)) ? '<span class="cap">' + [rapat(i.kerja) !== rapat(K.l) ? esc(i.kerja) : '', i.target ? 'Target ' + des(i.target) + ' ton' : ''].filter(Boolean).join(' · ') + '</span>' : '') + '</p><button type="button" class="icon-btn" data-buang aria-label="Hapus pekerjaan ' + (x + 1) + '">' + ic('trash', 's16') + '</button></div>' + tbSt(i, x + 1) + '<div class="sb-det">' + isi + isiCat(i) + kotakFoto(i) + '</div><div data-err="i.' + x + '"></div></li>';
    }
    function hitung(i) {
      const d = durasi(i.mulai, i.selesai), t = angka(i.ton), o = []; if (d) o.push('Durasi ' + fMenit(d)); if (typeof t === 'number' && t > 0) { o.push(des(t) + ' ton'); if (d) o.push(fNum(t / (d / 60), 0) + ' ton/jam'); }
      return isNaN(t) && i.ton !== '' ? 'Tonase harus angka, mis. 7.500' : o.join(' · ');
    }
    function gambarItems() {
      if (muat) { $('#sbItems').innerHTML = '<div class="banner info dp-muat">' + ic('refresh', 'spin') + '<span>Memuat rencana ' + fTgl(F.tanggal) + '…</span></div>'; ringkas(); return; }
      const kosongT = rtp ? (F.area ? 'Area ini belum punya kegiatan.' : 'Pilih area untuk menampilkan kegiatannya.') : 'Belum ada pekerjaan.';
      $('#sbItems').innerHTML = F.items.length ? (rtp && F.items.some(i => !i.st) ? '<button type="button" class="btn btn-sec btn-block sb-semua" data-f="semua">' + ic('check') + ' Tandai yang kosong sebagai terlaksana</button>' : '') + '<ol class="sb-list">' + F.items.map(rtp ? kartuRtp : kartuPort).join('') + '</ol>' + (rtp ? '<button type="button" class="btn btn-dash" data-f="lain" style="margin-top:12px">' + ic('plus') + ' Kegiatan di luar PKH</button>' : '') : '<p class="cap sb-kosong">' + kosongT + '</p>';
      gambarFoto(); ringkas(); tampilErr();
    }
    function gambarFoto() {
      $$('[data-fotobox]', f).forEach(w => {
        const u = w.dataset.fotobox, x = u ? F.items.findIndex(i => i.u === u) + 1 : 0, lama = F.fotoLama.filter(p => (p.ket || '') === (x ? String(x) : '') || (!x && p.ket && !(+p.ket <= F.items.length && +p.ket > 0)));
        $('[data-th]', w).innerHTML = lama.map(p => '<div class="thumb"><img alt="Foto tersimpan" data-fid="' + esc(p.id) + '" title="' + esc(fotoAsal(p.src)) + '"><button type="button" class="x" data-hl="' + esc(p.id) + '" aria-label="Hapus foto tersimpan">' + ic('x', 's16') + '</button></div>').join('') +
          F.photos.filter(p => (p.it || '') === u).map(p => '<div class="thumb' + (p.lama ? ' lama' : '') + '" title="' + esc(fotoAsal(p.src)) + '"><img src="' + p.data + '" alt="Foto baru, ' + esc(fotoAsal(p.src)) + '"><button type="button" class="x" data-hb="' + p.k + '" aria-label="Hapus foto">' + ic('x', 's16') + '</button></div>').join('');
        $$('img[data-fid]', w).forEach(im => fotoCached(im.dataset.fid).then(s => { im.src = s; }).catch(() => { }));
      });
      const n = F.photos.length + F.fotoLama.length, m = maksFoto(); fotoSisa(f, m - n); $('#secFoto .ft-n').textContent = n >= m ? 'Batas ' + m + ' foto tercapai' : n + ' dari ' + m + ' foto untuk seluruh laporan';
    }
    function ringkas() {
      const n = F.items.length, c = s => F.items.filter(i => i.st === s).length, isi = n - F.items.filter(i => !i.st).length, ton = {}; F.items.forEach(i => { const t = angka(i.ton); if (KERJA[i.kode] && KERJA[i.kode].u && i.st !== 'TDK' && t > 0) ton[i.kode] = (ton[i.kode] || 0) + t; });
      $('#sbHit').textContent = n ? isi + ' dari ' + n + ' ditandai' : '';
      const b = (l, v) => '<div><dt>' + l + '</dt><dd class="num">' + v + '</dd></div>';
      $('#sbSum').innerHTML = b('Waktu', fTgl(F.tanggal) + ', ' + esc(F.shift)) + b('Area', esc(F.area) || '<span class="muted">Belum dipilih</span>') + b('Terlaksana', c('OK')) + b('Sebagian', c('SBG')) + b('Tidak', c('TDK')) + b('Belum ditandai', n - isi) + Object.keys(ton).map(k => b(KERJA[k].l, des(Math.round(ton[k] * 100) / 100) + ' ton')).join('') + b('Foto', F.photos.length + F.fotoLama.length);
      const d = dobel(F); $('#sbDobel').innerHTML = d ? '<div class="banner warn">' + ic('alert') + '<span>Anda sudah mengirim laporan <b>' + esc(F.area) + '</b> untuk ' + esc(F.shift) + ' tanggal ini (' + esc(d[R.id]) + '). Ubah laporan itu bila hanya menambah isi.</span>' + (editInfo2(d).can ? '<button type="button" class="btn btn-sm btn-sec" data-ubah="' + esc(d[R.id]) + '">Ubah</button>' : '') + '</div>' : '';
    }
    function tampilErr() {
      const E = errs[sub]; $$('[data-err]', f).forEach(d => { const m = E[d.dataset.err]; d.innerHTML = m ? '<div class="ferr">' + esc(m) + '</div>' : ''; const li = d.closest('.sb-it'); if (li) li.classList.toggle('salah', !!m); });
      const w = $('#fErrTop'), n = Object.keys(E).length; if (w && w.innerHTML) w.innerHTML = n ? '<div class="banner err" role="alert">' + ic('alert') + '<span>' + n + ' isian perlu diperbaiki.</span></div>' : '';
    }
    function hapusErr(k) { if (errs[sub][k]) { delete errs[sub][k]; tampilErr(); } }

    f.addEventListener('input', e => {
      const t = e.target, li = t.closest('[data-u]'), k = t.dataset.k;
      if (li && k) { const i = item(li.dataset.u), x = F.items.indexOf(i); i[k] = t.value; if (KERJA[i.kode] && KERJA[i.kode].u) { const h = $('[data-hit]', li); if (h) h.textContent = hitung(i); } hapusErr('i.' + x); ringkas(); simpan(); return; }
      if (t.name === 'keterangan' || (t.name === 'area' && !rtp)) { F[t.name] = t.value; hapusErr(t.name); if (t.name === 'area') ringkas(); simpan(); }
    });
    f.addEventListener('change', e => {
      const t = e.target; if (t.name !== 'tanggal' && t.name !== 'shift') return;
      F[t.name] = t.value; if (t.name === 'tanggal') F.buang = []; simpan(); errs[sub] = {}; if (F.editId) { ringkas(); tampilErr(); } else gambarForm(sub, {});
    });
    pasangFoto(f, { sisa: () => maksFoto() - F.photos.length - F.fotoLama.length, tgl: () => F.tanggal, konteks: l => l.closest('[data-fotobox]').dataset.fotobox, tambah: (p, u) => { F.photos.push(Object.assign(p, { it: u })); gambarFoto(); ringkas(); simpan(); } });
    f.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return; const D = b.dataset, li = b.closest('[data-u]'), i = li && item(li.dataset.u);
      if (D.area != null && b.closest('.sb-area')) {
        if (D.area === F.area) return; const isi = F.items.filter(terisi).length + F.photos.filter(p => p.it).length;
        if (isi && !(await confirmSheet('Ganti area?', 'Isian kegiatan ' + esc(F.area) + ' yang sudah ditandai akan dikosongkan.', 'Ganti area', true))) return;
        F.area = D.area; F.items = []; F.photos = F.photos.filter(p => !p.it); LS.set('subArea:RTP', F.area); errs[sub] = {}; simpan(); gambarForm(sub, {}); return;
      }
      if (D.st) { i.st = i.st === D.st ? '' : D.st; delete errs[sub]['i.' + F.items.indexOf(i)]; simpan(); gambarItems(); const s = $('[data-u="' + i.u + '"]', f); if (s && (i.st === 'SBG' || i.st === 'TDK') && rtp && !i.cat) $('[data-k=cat]', s).focus({ preventScroll: true }); return; }
      if (D.buka != null) { i.buka = true; simpan(); gambarItems(); return; }
      if (D.tambah) { const n = itemBaru({ kode: D.tambah, kerja: KERJA[D.tambah].u ? KERJA[D.tambah].l : '' }); F.items.push(n); hapusErr('items'); simpan(); gambarItems(); $('[data-u="' + n.u + '"]', f).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (D.buang != null) {
        const x = F.items.indexOf(i), gambar = F.photos.filter(p => p.it === i.u);
        if (F.editId && F.fotoLama.some(p => +p.ket > x)) { toast('Hapus dulu foto tersimpan pada pekerjaan ini dan yang di bawahnya, agar foto tidak tertukar.', 'warn', 5000); return; }
        if ((terisi(i) || gambar.length) && !(await confirmSheet('Hapus ' + kata(sub) + ' ini?', 'Isian dan fotonya ikut terhapus.', 'Hapus', true))) return;
        if (i.ref) F.buang.push(i.ref); F.items.splice(x, 1); F.photos = F.photos.filter(p => p.it !== i.u); errs[sub] = {}; simpan(); gambarItems(); return;
      }
      if (D.hb) { F.photos = F.photos.filter(p => p.k !== D.hb); simpan(); gambarFoto(); ringkas(); return; }
      if (D.hl) {
        if (!(await confirmSheet('Hapus foto tersimpan?', 'Foto akan dihapus dari laporan ' + esc(F.editId) + '.', 'Hapus foto', true))) return;
        try { const r = await api('foto.delete', { idFoto: D.hl }); F.fotoLama = F.fotoLama.filter(p => p.id !== D.hl); if (r.sub) mineUp(r.sub); simpan(); gambarFoto(); ringkas(); toast('Foto dihapus.'); } catch (x) { toast(x.message, 'err'); } return;
      }
      if (D.ubah) { go('input', { edit: D.ubah }); return; }
      if (D.f === 'muatlagi') { delete HS[sub + F.tanggal]; gambarForm(sub, {}); return; }
      if (D.f === 'semua') { const k = F.items.filter(x => !x.st); k.forEach(x => { x.st = 'OK'; }); errs[sub] = {}; simpan(); gambarItems(); toast(k.length + ' kegiatan ditandai terlaksana. Ubah yang tidak sesuai.', 'info', 4000); }
      if (D.f === 'lain') { const n = itemBaru({ lain: true }); F.items.push(n); simpan(); gambarItems(); $('[data-u="' + n.u + '"] textarea', f).focus(); }
      if (D.f === 'reset' && await confirmSheet('Kosongkan form?', 'Semua isian draf akan dihapus.', 'Kosongkan', true)) { await hapusDraf(sub); gambarForm(sub, {}); }
      if (D.f === 'batal') keluarEdit();
    });
    const bt = $('.banner [data-f=batal]', page); if (bt) bt.onclick = keluarEdit;
    async function keluarEdit() { await hapusDraf(sub); if (App.rc === 'ADM') go('lph', { sub }); else go('mine'); }

    f.onsubmit = async e => {
      e.preventDefault(); if (muat) { toast('Tunggu sebentar, rencana ' + fTgl(F.tanggal) + ' masih dimuat.', 'info'); return; } errs[sub] = periksa(F); tampilErr(); const n = Object.keys(errs[sub]).length;
      if (n) { $('#fErrTop').innerHTML = '<div class="banner err" role="alert">' + ic('alert') + '<span>' + n + ' isian perlu diperbaiki.</span></div>'; const p = $('.ferr', f); if (p) (p.closest('.sb-it') || p.closest('.card')).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (dobel(F) && !(await confirmSheet('Kirim laporan kedua?', 'Laporan Anda untuk area dan shift ini sudah ada. LPH akan menggabungkan keduanya.', 'Tetap kirim'))) return;
      const no = {}; F.items.forEach((i, x) => { no[i.u] = x + 1; }); const ed = !!F.editId;
      const payload = { sub, idKlien: F.idKlien, tanggal: F.tanggal, shift: F.shift, area: F.area.trim(), keterangan: F.keterangan.trim(), kategori: 'Laporan ' + SUB[sub].n, lokasiLain: F.area.trim() + ' · ' + F.items.length + ' ' + kata(sub),
        items: F.items.map(i => { const K = KERJA[i.kode] || {}, tdk = i.st === 'TDK', u = K.u && !tdk, o = { ref: i.ref, kode: i.kode, kerja: i.kerja.trim() || (K.u ? K.l : ''), st: i.st, cat: i.cat.trim(), lokasi: tdk ? '' : i.lokasi, unit: tdk ? '' : i.unit };
          return Object.assign(o, u ? { mulai: i.mulai, selesai: i.selesai, tongkang: i.kode === 'REHANDLING' ? '' : i.tongkang.trim(), jetty: i.kode === 'BARGING' ? i.jetty.trim() : '', ton: angka(i.ton), rit: angka(i.rit) } : { mulai: '', selesai: '', tongkang: K.u ? i.tongkang : '', jetty: '', ton: '', rit: '' }, K.u || i.kode === 'GENERAL' || i.kode === 'SPEAKUP' ? { jml: '', tmu: '' } : { jml: angka(i.jml), tmu: angka(i.tmu) }); }) };
      if (ed) payload.id = F.editId;
      const it = { k: F.idKlien, type: ed ? 'subupd' : 'sub', payload, photos: F.photos.map(p => ({ k: p.k, data: p.data, src: p.src || '', ket: p.it && no[p.it] ? String(no[p.it]) : '' })), status: 'pending', created: Date.now(), id: null };
      if (!rtp) LS.set('subArea:PORT', payload.area);
      await Outbox.add(it); await hapusDraf(sub);
      toast(navigator.onLine ? (ed ? 'Perubahan dikirim...' : 'Laporan dikirim...') : 'Tidak ada sinyal. Laporan disimpan di perangkat dan dikirim otomatis.', navigator.onLine ? 'info' : 'warn', 2500);
      if (ed) { if (App.rc === 'ADM') go('lph', { sub }); else go('mine'); } else if (App.route === 'input') { gambarForm(sub, {}); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    };
    gambarItems();
    if (params && params.foto) setTimeout(() => $('#secFoto').scrollIntoView({ behavior: 'smooth' }), 100);
  }
  /** Aturan sama dengan backend subCekLap_; server tetap memeriksa ulang. */
  function periksa(F) {
    const E = {}; if (!F.tanggal) E.tanggal = 'Tanggal wajib diisi.'; else if (F.tanggal > todayWIB()) E.tanggal = 'Tanggal tidak boleh di masa depan.'; else if (!F.editId && F.tanggal < todayWIB(-setNum('MUNDUR_HARI', 2))) E.tanggal = 'Tanggal maksimal ' + setNum('MUNDUR_HARI', 2) + ' hari ke belakang.';
    if (!F.shift) E.shift = 'Pilih shift.'; if (!F.area.trim()) E.area = F.sub === 'RTP' ? 'Pilih area.' : 'Isi area kerja.';
    if (!F.items.length && F.area) E.items = F.sub === 'RTP' ? 'Area ini belum punya kegiatan.' : 'Tambahkan minimal satu pekerjaan.';
    F.items.forEach((i, x) => {
      const K = KERJA[i.kode], P = F.sub === 'PORT' && K && K.u, bul = v => { const n = angka(v); return n === '' || (n >= 0 && n === Math.floor(n)); }, t = angka(i.ton); let e = '';
      if (!i.st) e = 'Pilih status ' + kata(F.sub) + ' ini.';
      else if (!i.kerja.trim() && !P) e = i.kode === 'SPEAKUP' ? 'Tulis isi Speak Up.' : 'Uraian wajib diisi.';
      else if (i.st !== 'OK' && i.cat.trim().length < 3) e = i.kode === 'SPEAKUP' ? 'Tulis tindak lanjutnya (minimal 3 huruf).' : 'Tulis alasannya (minimal 3 huruf).';
      else if (!bul(i.jml) || !bul(i.tmu) || !bul(i.rit)) e = 'Jumlah, temuan, dan ritase harus angka bulat.';
      else if (P && i.st !== 'TDK') {
        if (i.kode === 'BARGING' && !i.tongkang.trim()) e = 'Isi nama tongkang.'; else if (!jamValid(i.mulai)) e = 'Isi jam mulai (JJ:MM).'; else if (i.selesai && !jamValid(i.selesai)) e = 'Jam selesai memakai format JJ:MM.';
        else if (i.st === 'OK' && !i.selesai) e = 'Isi jam selesai. Bila berlanjut ke shift berikutnya, pilih Sebagian.'; else if (i.mulai === i.selesai) e = 'Jam mulai dan selesai tidak boleh sama.';
        else if (isNaN(t) && i.ton !== '') e = 'Tonase harus angka, mis. 7.500.'; else if (i.st === 'OK' && i.kode !== 'TRIMMING' && !(t > 0)) e = 'Isi tonase.'; else if (i.kode !== 'BARGING' && !i.unit.trim()) e = 'Isi unit yang dipakai.';
      }
      if (e) E['i.' + x] = e;
    });
    return E;
  }
  /** Laporan gagal kirim → dibuka lagi di form (dari Antrean kirim). */
  async function perbaiki(it) {
    const p = it.payload, sub = p.sub, t = v => v === '' || v == null ? '' : des(v), F = blank(sub);
    Object.assign(F, { tanggal: p.tanggal, shift: p.shift, area: p.area, keterangan: p.keterangan, editId: it.type === 'subupd' ? p.id : '', items: p.items.map(i => itemBaru(Object.assign({}, i, { ton: t(i.ton), rit: t(i.rit), jml: t(i.jml), tmu: t(i.tmu), lain: sub === 'RTP' && !i.ref })) ) });
    F.photos = it.photos.filter(x => !x.done).map(x => ({ k: x.k, data: x.data, src: x.src, it: x.ket && F.items[+x.ket - 1] ? F.items[+x.ket - 1].u : '' }));
    FS[sub] = F; errs[sub] = it.fields || {}; LS.set('sub', sub); persist(sub);
  }

  // ================================================================ LAPORAN SAYA
  const mineK = () => 'minesub:' + user();
  const mineAmbil = () => LS.get(mineK()) || { rows: [], editJam: setNum('EDIT_JAM', 24) };
  function mineUp(row) { if (!row || !Session.get() || row[R.gl] !== user()) return; const m = mineAmbil(), i = m.rows.findIndex(r => r[R.id] === row[R.id]); if (i >= 0) m.rows[i] = row; else m.rows.unshift(row); LS.set(mineK(), m); }
  const editInfo2 = r => editInfo([r[R.id], 0, 0, 0, 0, 0, 0, 0, 0, 0, r[R.st], r[R.ts]], mineAmbil().editJam || setNum('EDIT_JAM', 24));
  function ringPil(s) { return String(s || '').split('|').map(x => x.split(':')).filter(x => +x[1]).map(x => '<span class="pill ' + ST[x[0]][1] + '">' + x[1] + ' ' + (x[0] === 'OK' ? 'terlaksana' : x[0] === 'SBG' ? 'sebagian' : 'tidak') + '</span>').join(''); }
  let segar = 0;
  async function mine() {
    const sub = kini('mine'), box = (await Outbox.list()).filter(x => /^sub/.test(x.type) && x.payload.sub === sub); if (App.route !== 'mine') return;
    const rows = mineAmbil().rows.filter(r => r[R.sub] === sub), ik = tile(SUB[sub].ik, sub === 'RTP' ? 'navy' : 'blue', 'soft', 'lg');
    const page = shell('mine', '<div class="row between"><span class="cap">' + (rows.length ? rows.length + ' laporan · terbaru di atas' : '') + '</span><button class="btn btn-sm btn-ghost" id="mRef">' + ic('refresh', 's16') + ' Perbarui</button></div><div class="cards">' +
      box.map(it => '<article class="card lcard" style="border-left:4px solid var(--accent)"><div class="row between"><h3>' + fTgl(it.payload.tanggal) + ' · ' + esc(it.payload.shift) + '</h3>' + (it.status === 'error' ? '<span class="pill p-err">Gagal kirim</span>' : '<span class="pill p-warn">' + ic('upload', 's16') + ' Menunggu kirim</span>') + '</div><p class="meta"><b style="color:var(--text)">' + esc(it.payload.lokasiLain) + '</b>' + (it.type === 'subupd' ? ' · perubahan ' + esc(it.payload.id) : '') + '</p>' + (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') + '<div class="acts"><button class="btn btn-sm btn-sec" data-act="sync">Lihat antrean</button></div></article>').join('') +
      (rows.length ? rows.map(r => { const ei = editInfo2(r); return '<article class="card lcard" data-id="' + esc(r[R.id]) + '"><div class="lc-head">' + ik + '<div><div class="row between wrap" style="align-items:flex-start"><h3>' + fTgl(r[R.tgl]) + ' · ' + esc(r[R.shift]) + '</h3><span class="pill ' + ei.cls + '">' + (ei.icon ? ic(ei.icon, 's16') : '') + esc(ei.txt) + '</span></div><p class="meta"><b style="color:var(--text)">' + esc(r[R.area]) + '</b> · ' + r[R.n] + ' ' + kata(sub) + (r[R.ton] ? ' · <span class="num">' + des(r[R.ton]) + ' ton barging</span>' : '') + '</p><div class="tags">' + ringPil(r[R.ring]) + '<span class="pill p-info">' + ic('image', 's16') + ' ' + r[R.foto] + ' Foto</span></div></div></div>' +
        '<div class="acts"><button class="btn btn-sm btn-sec" data-m="detail">Detail</button>' + (ei.can ? '<button class="btn btn-sm btn-sec" data-m="edit">' + ic('pencil', 's16') + ' Edit</button><button class="btn btn-sm btn-danger" data-m="batal">Batalkan</button>' : '') + '</div></article>'; }).join('')
        : box.length ? '' : '<div class="card"><div class="empty">' + ic('clipboard') + '<h3>Belum ada laporan ' + SUB[sub].n + '</h3><p class="b-md">Laporan yang Anda kirim akan muncul di sini.</p><a class="btn btn-primary" href="#/input">Buat laporan pertama</a></div></div>') + '</div>');
    page.onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; const id = b.closest('[data-id]').dataset.id; if (b.dataset.m === 'detail') detail(id); if (b.dataset.m === 'edit') go('input', { edit: id }); if (b.dataset.m === 'batal') batalkan(id, () => mine()); };
    const ambil = async m => { try { const d = await api('sub.lap.mine', {}), l = JSON.stringify(mineAmbil().rows); segar = Date.now(); LS.set(mineK(), d); if (App.route === 'mine' && kini('mine') !== 'RM' && (m || l !== JSON.stringify(d.rows))) mine(); if (m) toast('Data diperbarui.'); } catch (x) { if (m) toast(x.message, 'err'); } };
    $('#mRef').onclick = () => ambil(true); if (Date.now() - segar > 30000) ambil(false);
  }
  function batalkan(id, sesudah) {
    const el = openSheet('<h2 class="h-sm">Batalkan laporan?</h2><p class="b-md muted">' + esc(id) + '. Laporan tidak dihapus dari sistem, tetapi tidak lagi dihitung di LPH.</p><label class="field" style="margin-top:12px"><span>Alasan pembatalan (opsional)</span><input class="in" id="cAlasan" maxlength="200" placeholder="Contoh: salah pilih area"></label><div class="grid2" style="margin-top:16px"><button class="btn btn-sec" data-c="no">Kembali</button><button class="btn btn-danger-solid" data-c="yes">Ya, batalkan</button></div>', { label: 'Batalkan laporan' });
    el.addEventListener('click', async e => { const b = e.target.closest('[data-c]'); if (!b) return; if (b.dataset.c === 'no') return closeSheet(); b.disabled = true; try { const d = await api('sub.lap.cancel', { id, alasan: $('#cAlasan').value }); mineUp(d.row); closeSheet(); toast('Laporan dibatalkan.'); sesudah(d.row); } catch (x) { toast(x.message, 'err'); b.disabled = false; } });
  }
  /** Baris-baris hasil satu kegiatan: ['BG Contoh 01 · Jetty 1', '08:00–13:20 (5 j 20 mnt)', '7.500 ton', …] */
  function hasilTeks(x) {
    const K = KERJA[x.kode], o = [], L = labelAngka(x.kerja), ada = v => v !== '' && v != null;
    if (K) { if (x.tongkang) o.push(x.tongkang + (x.jetty ? ' di ' + x.jetty : '')); if (x.mulai) { const d = durasi(x.mulai, x.selesai); o.push(x.mulai + (x.selesai ? '–' + x.selesai + (d ? ' (' + fMenit(d) + ')' : '') : ', belum selesai')); } if (ada(x.ton)) o.push(des(x.ton) + ' ton'); if (ada(x.rit)) o.push(des(x.rit) + ' rit'); if (x.unit) o.push(x.unit); if (x.lokasi) o.push(x.lokasi); if (ada(x.jml)) o.push('Diamati ' + des(x.jml)); if (ada(x.tmu)) o.push('Temuan ' + des(x.tmu)); return o; }
    if (ada(x.jml)) o.push(L[0] + ' ' + des(x.jml)); if (ada(x.tmu)) o.push(L[1] + ' ' + des(x.tmu)); return o;
  }
  const namaKerja = x => { const K = KERJA[x.kode]; return !K ? x.kerja : rapat(x.kerja) === rapat(K.l) || !x.kerja ? K.l : K.l + ': ' + x.kerja; };
  async function detail(id) {
    const el = openSheet('<div class="row between"><span class="idtag">' + esc(id) + '</span><button class="icon-btn" data-d="x" aria-label="Tutup detail">' + ic('x') + '</button></div><div id="dBody"><div class="sk" style="height:120px"></div></div>', { label: 'Detail laporan' });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-d]'); if (!b) return; if (b.dataset.d === 'x') return closeSheet();
      if (b.dataset.d === 'ubah') { closeSheet(); go('input', { edit: id }); }
      if (b.dataset.d === 'foto') { const w = b.nextElementSibling; w.classList.toggle('hidden'); if (!w.innerHTML) { w.innerHTML = '<div class="sk" style="height:160px"></div>'; try { w.innerHTML = '<img class="photo-full" alt="Foto lapangan" src="' + await fotoCached(b.dataset.id) + '">'; } catch (x) { w.innerHTML = '<div class="ferr">' + esc(x.message) + '</div>'; } } }
    });
    try {
      const d = await api('sub.lap.detail', { id }), r = d.row, sub = r[R.sub]; if (!$('#dBody', el)) return;
      const tb = fs => fs.map(p => '<button class="btn btn-sm btn-sec" data-d="foto" data-id="' + esc(p.id) + '">' + ic('image', 's16') + ' Lihat foto' + (p.src ? ' <small class="cap">' + esc(fotoAsal(p.src)) + '</small>' : '') + '</button><div class="hidden"></div>').join('');
      const bisa = (r[R.gl] === user() && editInfo2(r).can) || (App.rc === 'ADM' && r[R.st] === 'Aktif'), sisa = d.foto.filter(p => !(+p.ket >= 1 && +p.ket <= d.items.length));
      $('#dBody', el).innerHTML = '<h2 class="h-sm" style="margin:4px 0 12px">' + SUB[sub].n + '</h2>' + (r[R.st] !== 'Aktif' ? '<div class="banner err" style="margin-bottom:12px">' + ic('alert') + '<span>Laporan dibatalkan' + (d.alasanBatal ? ': ' + esc(d.alasanBatal) : '') + '</span></div>' : '') +
        '<div class="kv"><div><span>Tanggal</span><strong>' + fTgl(r[R.tgl]) + ' · ' + esc(r[R.shift]) + '</strong></div><div><span>Area</span><strong>' + esc(r[R.area]) + '</strong></div><div><span>Pelapor</span><strong>' + esc(nameOf(r[R.gl])) + '</strong></div><div><span>Diinput</span><strong>' + fWaktu(r[R.ts]) + '</strong></div></div>' +
        '<ol class="sb-lihat">' + d.items.map((i, x) => '<li><div class="row between" style="align-items:flex-start"><b>' + (x + 1) + '. ' + esc(namaKerja(i)) + '</b>' + pil(i.st, i.kode) + '</div>' + (hasilTeks(i).length ? '<p class="num">' + hasilTeks(i).map(esc).join(' · ') + '</p>' : '') + (i.cat ? '<p>' + esc(i.cat) + '</p>' : '') + tb(d.foto.filter(p => +p.ket === x + 1)) + '</li>').join('') + '</ol>' +
        (r[R.ket] ? '<h3 class="l-md c-primary" style="margin:8px 0 0">Keterangan</h3><p class="b-md" style="margin:0;white-space:pre-line">' + esc(r[R.ket]) + '</p>' : '') + (sisa.length ? '<h3 class="l-md c-primary" style="margin:8px 0">Foto umum</h3><div class="stack sm">' + tb(sisa) + '</div>' : '') +
        (d.diubahOleh ? '<p class="cap" style="margin:8px 0 0">Terakhir diubah ' + fWaktu(d.diubahPada) + ' oleh ' + esc(nameOf(d.diubahOleh)) + '</p>' : '') +
        '<div class="grid2" style="margin-top:16px">' + (bisa ? '<button class="btn btn-sec" data-d="ubah">' + ic('pencil', 's16') + ' Ubah</button>' : '<span></span>') + '<button class="btn btn-primary" data-d="x">Tutup</button></div>';
    } catch (e) { if ($('#dBody', el)) $('#dBody', el).innerHTML = '<div class="ferr">' + esc(e.message) + '</div>'; }
  }

  // ================================================================ DAILY OPERATION PLAN (PKH)
  const PS = {}, LSt = {}; LAIN.forEach(s => { PS[s] = { tgl: '', shift: '', data: null, draf: null, err: '', tm: 0 }; LSt[s] = { tgl: '', shift: '', data: null, err: '', tm: 0, saring: '' }; });
  const bolehPlan = sub => (App.rc === 'UH' || App.rc === 'ADM') && (App.rc === 'ADM' || bolehSub(sub));
  const drafPK = sub => 'subdraf:' + sub + ':' + user();
  const ANG = { bulan: 'Plan bulan (ton)', hari: 'Plan hari (ton)', mtd: 'Achievement MTD (ton)', achv: 'Achievement hari (ton)', agreed: 'Unit run agreed', plan: 'Unit plan daily', mp: 'MP hauling', onsite: 'MP on site' };
  const angPakai = sub => sub === 'RTP' ? Object.keys(ANG) : ['bulan', 'hari', 'mtd', 'achv'];
  const isiA = v => v !== '' && v != null, adaAngka = (a, sub) => !!a && (angPakai(sub).concat('sisaB', 'sisaH').some(k => isiA(a[k])) || !!a.patrol || !!a.catatan);
  const sisaT = (x, y) => x === '' || y === '' || x == null || y == null ? '' : x - y;
  const minus = n => n === '' ? '' : n < 0 ? '(' + des(-n) + ')' : des(n);
  /** V1.6.2: Remaining [bulan, hari]. Yang diketik manual didahulukan, selain itu achievement dikurangi plan. */
  const sisaOto = a => [minus(sisaT(a.mtd, a.bulan)), minus(sisaT(a.achv, a.hari))], sisaPakai = a => { const o = sisaOto(a); return [isiA(a.sisaB) ? minus(a.sisaB) : o[0], isiA(a.sisaH) ? minus(a.sisaH) : o[1]]; };
  /** "(105.308)" atau "-105.308" → -105308; selain itu sama dengan angka(). */
  const angkaMinus = s => { const m = /^\s*(?:\((.+)\)|[-−–]\s*(.+))\s*$/.exec(String(s == null ? '' : s)); if (!m) return angka(s); const v = angka(m[1] || m[2]); return v === '' ? NaN : -v; };
  // V1.6.2: patrol per baris. Disimpan di kolom Patrol sebagai "JUDUL | S1: nama | S2: nama; …"; teks bebas V1.6 ("Zona 1: nama") tetap terbaca
  const PATROL = [['PATROL ZONA 1 (KM 46 - 78)', /zona\s*1/i], ['PATROL ZONA 2 (KM 00 - 46)', /zona\s*2/i], ['PATROL ZONA 3', /zona\s*3/i], ['CTMS', /^\s*ctms/i], ['UNIT HEAD', /unit\s*head/i]];
  const bacaPatrol = t => String(t || '').split(/\s*[;\n]\s*/).filter(Boolean).map(p => { const b = p.split(/\s*\|\s*/), n = k => { const x = b.find(y => new RegExp('^' + k + '\\s*:', 'i').test(y)); return x ? x.replace(/^[^:]*:\s*/, '') : ''; }, m = /^([^:]+?)\s*:\s*(.*)$/.exec(p); return b.length > 1 ? { judul: b[0], s1: n('S1'), s2: n('S2') } : m ? { judul: m[1], s1: m[2], s2: '' } : { judul: p, s1: '', s2: '' }; });
  const tulisPatrol = L => L.filter(x => x.s1 || x.s2).map(x => [x.judul, x.s1 && 'S1: ' + x.s1, x.s2 && 'S2: ' + x.s2].filter(Boolean).join(' | ')).join('; ');
  /** Baris form (Zona 1 – 3, CTMS, Unit Head) dengan isian yang ada; baris lain dari data lama ikut di bawahnya. */
  const barisPatrol = t => { const L = bacaPatrol(judulPatrol(t)); return PATROL.map(p => { const i = L.findIndex(x => p[1].test(x.judul)); return i < 0 ? { judul: p[0], s1: '', s2: '' } : L.splice(i, 1)[0]; }).concat(L); };
  /** V1.6.6: judul bawaan sebelum batas zona berubah (Km 39) diganti saat rencananya disalin, diubah, atau dicetak bersama lembar patrol. */
  const judulPatrol = t => String(t || '').replace('PATROL ZONA 1 (KM 39 - 78)', PATROL[0][0]).replace('PATROL ZONA 2 (KM 00 - 39)', PATROL[1][0]);
  function keAreas(jobs) { const o = []; jobs.forEach(j => { let a = o.find(x => x.ai === j.ai); if (!a) o.push(a = { ai: j.ai, area: j.area, seg: clone(j.seg || []), s1: j.s1, s2: j.s2, k1: j.k1, k2: j.k2, k1x: j.k1x, k2x: j.k2x, jobs: [] }); a.jobs.push({ id: j.id, atur: j.atur, risiko: j.risiko, tm: j.tm, pic: j.pic, kode: j.kode, kerja: j.kerja, lokasi: j.lokasi, unit: j.unit, tongkang: j.tongkang, jetty: j.jetty, ton: j.ton, catatan: j.catatan }); }); return o; }
  async function ambil(aksi, d) { const k = aksi + d.sub + d.tanggal + (d.shift || ''); try { const r = await api(aksi, d); Kas.set(k, r); r.offline = false; return r; } catch (e) { const r = e.code === 'NET' && Kas.get(k); if (!r) throw e; r.offline = true; return r; } }
  const simpanDrafP = sub => { const P = PS[sub]; if (P.draf) LS.set(drafPK(sub), { tgl: P.tgl, draf: P.draf }); else LS.del(drafPK(sub)); };

  async function plan(params) {
    const sub = kini('dop', params), P = PS[sub];
    if (!P.tgl) { const d = LS.get(drafPK(sub)); if (d && d.draf && bolehPlan(sub)) { P.tgl = d.tgl; P.draf = d.draf; } else P.tgl = bolehPlan(sub) ? todayWIB(1) : todayWIB(); }
    if (params && params.tgl && params.sub) { if (!P.draf && params.tgl !== P.tgl) { P.tgl = params.tgl; P.data = null; } history.replaceState(null, '', '#/dop'); }
    gambarPlan(sub); await muatPlan(sub);
  }
  const diPlan = sub => App.route === 'dop' && kini('dop') === sub, diLph = sub => App.route === 'lph' && kini('lph') === sub;
  async function muatPlan(sub) {
    const P = PS[sub], no = ++P.tm; try { const d = await ambil('sub.get', { sub, tanggal: P.tgl }); if (no !== P.tm) return; P.data = d; P.err = ''; } catch (e) { if (no !== P.tm) return; P.data = null; P.err = e.message; }
    if (diPlan(sub) && !$('#sheet')) gambarPlan(sub);
  }
  function gantiHari(sub, t) {
    const P = PS[sub], lanjut = () => { P.draf = null; simpanDrafP(sub); P.tgl = t; P.data = null; P.err = ''; gambarPlan(sub); muatPlan(sub); };
    if (P.draf) { confirmSheet('Tinggalkan perubahan?', 'Perubahan rencana ' + fTgl(P.tgl) + ' belum disimpan dan akan hilang.', 'Tinggalkan', true).then(y => { if (y) lanjut(); else gambarPlan(sub); }); return; } lanjut();
  }
  const drafkan = sub => { const P = PS[sub]; if (!P.draf) P.draf = { areas: keAreas(P.data ? P.data.jobs : []), angka: Object.assign({}, (P.data && P.data.angka) || {}), rev: P.data ? P.data.rev : '' }; return P.draf; };
  const templatRtp = () => ((S6() && S6().bawaan) || []).filter(a => !patroli(a.area)).map((a, i) => ({ ai: i + 1, area: a.area, seg: clone(a.seg), s1: '', s2: '', jobs: a.jobs.map(t => ({ id: '', kode: 'KEG', kerja: t, lokasi: '', unit: '', tongkang: '', jetty: '', ton: '', catatan: '' })) }));
  // ---------------------------------------------------------------- V1.6.4: pengawas dari line up
  /** Isi pengawas area, patrol, CTMS, dan Unit Head di X = { areas, angka } dari line up → daftar yang berubah. Pos kosong tidak menghapus nama; nama yang sama orangnya tidak ditimpa. */
  function isiLineup(X, lu) {
    const T = LuTeks, R = LineUpUI.efektif(Object.assign({ rm: 0 }, lu)), beda = [], ubah = (o, k, n, apa) => { n = n.replace(/[|;]/g, ' ').slice(0, 60); if (!n || T.samaIsi(o[k], n)) return; beda.push({ apa, dari: o[k] || '', ke: n }); o[k] = n; };
    X.areas.forEach(a => [1, 2].forEach(s => ubah(a, 's' + s, T.isiArea(R, 'RTP', a.area, a.seg, s).o, a.area + ' Shift ' + s)));
    const L = barisPatrol(X.angka.patrol), n0 = beda.length, baris = (re, judul, f, apa) => { const n = [1, 2].map(s => T.isiPos(R, f, s).o); if (!n[0] && !n[1]) return; let x = L.find(y => re.test(y.judul)); if (!x) L.push(x = { judul, s1: '', s2: '' }); n.forEach((v, i) => ubah(x, 's' + (i + 1), v, apa + ' Shift ' + (i + 1))); };
    R.filter(r => r.j === 'PATROL' && r.b === 'RTP').map(r => (/\d+/.exec(r.g) || [])[0]).filter((z, i, a) => z && a.indexOf(z) === i).forEach(z => baris(new RegExp('zona\\s*' + z + '\\b', 'i'), 'PATROL ZONA ' + z, r => r.j === 'PATROL' && r.b === 'RTP' && (/\d+/.exec(r.g) || [])[0] === z, 'Patrol Zona ' + z));
    baris(/^\s*ctms/i, 'CTMS', r => r.j === 'CTRL', 'CTMS'); baris(/unit\s*head/i, 'UNIT HEAD', r => r.j === 'UH' && r.b === 'RTP', 'Unit Head');
    if (beda.length > n0) X.angka.patrol = tulisPatrol(L); return beda;
  }
  const kirimAreas = areas => areas.map(a => ({ area: a.area, seg: a.seg, s1: a.s1, s2: a.s2, jobs: a.jobs.map(j => Object.assign({}, j, { atur: undefined, risiko: undefined, pic: undefined })) }));
  /** Dipanggil menu Line Up: isi pengawas di PKH RTP yang sudah tersimpan → { st: IZIN | KOSONG | SAMA | KUNCI | ISI, beda }. */
  async function dariLineup(tgl, lu) {
    if (!bolehPlan('RTP')) return { st: 'IZIN' };
    const d = await api('sub.get', { sub: 'RTP', tanggal: tgl }); if (!d.jobs.length) return { st: 'KOSONG' };
    const X = { areas: keAreas(d.jobs), angka: Object.assign({}, d.angka) }, beda = isiLineup(X, lu), P = PS.RTP; if (!beda.length) return { st: 'SAMA' }; if (d.kunci.length) return { st: 'KUNCI' };
    const r = await api('sub.save', { sub: 'RTP', tanggal: tgl, rev: d.rev, angka: X.angka, areas: kirimAreas(X.areas) }, { timeout: 45000 });
    Kas.set('sub.getRTP' + tgl, r); perbaruiBoot('RTP', r); if (P.tgl === tgl) { P.data = r; if (P.draf) { isiLineup(P.draf, lu); P.draf.rev = r.rev; simpanDrafP('RTP'); } }
    return { st: 'ISI', beda };
  }
  function kartuAngka(a, sub) {
    if (!adaAngka(a, sub)) return '';
    const v = k => a[k] === '' || a[k] == null ? '–' : des(a[k]), b = (l, x, y) => '<tr><th scope="row">' + l + '</th><td class="num">' + (x || '–') + '</td><td class="num">' + (y || '–') + '</td></tr>';
    return '<section class="card"><div class="card-h"><h2 class="t-md">Plan produksi</h2></div><div class="sb-angka"><table><thead><tr><th>' + (sub === 'RTP' ? 'Coal RTP' : 'Barging') + ' (ton)</th><th>Bulan</th><th>Hari</th></tr></thead><tbody>' + b('Plan', v('bulan'), v('hari')) + b('Achievement', v('mtd'), v('achv')) + b.apply(null, ['Remaining'].concat(sisaPakai(a))) + '</tbody></table>' +
      (sub === 'RTP' ? '<dl><div><dt>Unit run</dt><dd class="num">' + v('plan') + '<small>agreed ' + v('agreed') + '</small></dd></div><div><dt>MP on site</dt><dd class="num">' + v('onsite') + '<small>dari ' + v('mp') + ' hauling</small></dd></div>' + (a.patrol ? '<div class="lbr"><dt>Patrol</dt>' + bacaPatrol(a.patrol).map(x => '<dd class="sb-ptr"><b>' + esc(x.judul) + '</b>' + (x.s1 ? '<span>S1: ' + esc(x.s1) + '</span>' : '') + (x.s2 ? '<span>S2: ' + esc(x.s2) + '</span>' : '') + '</dd>').join('') + '</div>' : '') + '</dl>' : '') + '</div>' + (a.catatan ? '<p class="b-md" style="margin:12px 0 0;white-space:pre-line"><b>Catatan:</b> ' + esc(a.catatan) + '</p>' : '') + '</section>';
  }
  // V1.6.2: angka plan produksi diketik langsung di tabelnya, susunannya sama dengan tabel PLAN PRODUKSI DAILY di form PKH
  const nilaiA = (X, k) => X.salah && k in X.salah ? X.salah[k] : /^sisa/.test(k) ? (isiA(X.angka[k]) ? minus(X.angka[k]) : '') : des(X.angka[k]);
  function kartuIsi(X, sub) {
    const oto = sisaOto(X.angka), n = (k, l, ph) => '<input class="in num' + (X.salah && k in X.salah ? ' err' : '') + '" data-ak="' + k + '" inputmode="' + (/^sisa/.test(k) ? 'text' : 'decimal') + '" autocomplete="off" aria-label="' + l + '" placeholder="' + (ph || '') + '" value="' + esc(nilaiA(X, k)) + '">', b = (l, k1, k2, p1, p2) => '<tr><th scope="row">' + l + '</th><td>' + n(k1, l + ' bulan', p1) + '</td><td>' + n(k2, l + ' hari', p2) + '</td></tr>', f = (l, k) => '<label class="field sm"><span>' + l + '</span>' + n(k, l) + '</label>';
    return '<section class="card sb-isi"><div class="card-h"><h2 class="t-md">Plan produksi</h2></div><table><thead><tr><th>Ton</th><th>Bulan</th><th>Hari</th></tr></thead><tbody>' + b(sub === 'RTP' ? 'Coal RTP' : 'Barging', 'bulan', 'hari') + b('Achievement MTD', 'mtd', 'achv') + b('Remaining', 'sisaB', 'sisaH', oto[0], oto[1]) + '</tbody></table>' +
      '<p class="cap">Titik = pemisah ribuan. Remaining dihitung otomatis; ketik hanya bila angkanya berbeda, tulis (105.308) untuk kurang.</p>' +
      (sub === 'RTP' ? '<div class="sb-em"><fieldset><legend>Plan unit run</legend>' + f('Agreed', 'agreed') + f('Plan daily', 'plan') + '</fieldset><fieldset><legend>MP</legend>' + f('MP hauling', 'mp') + f('On site', 'onsite') + '</fieldset></div>' : '') + '</section>';
  }
  function kartuKaki(X, sub) {
    const p = (l, i, k, v) => '<label class="field sm"><span>' + l + '</span><input class="in" data-pt="' + i + '.' + k + '" maxlength="60" list="dlPgP" autocomplete="off" value="' + esc(v) + '"></label>';
    return '<section class="card sb-isi">' + (sub === 'RTP' ? '<div class="card-h"><h2 class="t-md">Patrol, CTMS, dan Unit Head</h2></div>' + barisPatrol(X.angka.patrol).map((x, i) => '<fieldset class="sb-pt">' + (/zona/i.test(PATROL[i] && PATROL[i][0]) ? '<legend class="sr">Patrol zona ' + (i + 1) + '</legend><input class="in sb-jd" data-pt="' + i + '.judul" maxlength="60" aria-label="Nama dan Km patrol zona ' + (i + 1) + '" value="' + esc(x.judul) + '">' : '<legend>' + esc(x.judul) + '</legend><input type="hidden" data-pt="' + i + '.judul" value="' + esc(x.judul) + '">') + '<div class="grid2 tight">' + p('Shift 1', i, 's1', x.s1) + p('Shift 2', i, 's2', x.s2) + '</div></fieldset>').join('') + daftarPgw('dlPgP') : '') +
      '<label class="field"><span>Catatan</span><textarea class="in" data-ct rows="3" maxlength="500" placeholder="Tercetak di kolom Catatan PKH">' + esc(X.angka.catatan || '') + '</textarea></label></section>';
  }
  /** Ketikan di kartu isian masuk ke draf tanpa menggambar ulang halaman, supaya fokus dan papan ketik HP tidak hilang. */
  function pasangIsi(page, sub) {
    page.oninput = e => {
      const t = e.target, d = t.dataset; if (d.ak === undefined && d.pt === undefined && d.ct === undefined) return; const X = drafkan(sub);
      if (d.ak) { const v = /^sisa/.test(d.ak) ? angkaMinus(t.value) : angka(t.value), buruk = v !== '' && isNaN(v); X.salah = X.salah || {}; if (buruk) X.salah[d.ak] = t.value; else { delete X.salah[d.ak]; X.angka[d.ak] = v; } t.classList.toggle('err', buruk); t.setAttribute('aria-invalid', buruk); const o = sisaOto(X.angka); ['sisaB', 'sisaH'].forEach((k, i) => { $('[data-ak=' + k + ']', page).placeholder = o[i]; }); }
      else if (d.ct !== undefined) X.angka.catatan = t.value.trim();
      else { const L = []; $$('[data-pt]', page).forEach(x => { const p = x.dataset.pt.split('.'); (L[+p[0]] = L[+p[0]] || {})[p[1]] = x.value.replace(/[|;]/g, ' ').replace(/\s+/g, ' ').trim(); }); X.angka.patrol = tulisPatrol(L); }
      simpanDrafP(sub); $$('[data-draf]', page).forEach(x => { x.hidden = x.dataset.draf !== '1'; });
    };
    page.onchange = e => { const k = e.target.dataset && e.target.dataset.ak, X = PS[sub].draf; if (k && X && !(X.salah && k in X.salah)) e.target.value = nilaiA(X, k); }; // 21062 → 21.062 setelah pindah kolom
  }
  const metaJob = j => { const o = []; if (j.tongkang) o.push(ic('ship', 's16') + '<b>' + esc(j.tongkang + (j.jetty ? ' · ' + j.jetty : '')) + '</b>'); if (j.lokasi) o.push(ic('pin', 's16') + '<b>' + esc(j.lokasi) + '</b>'); if (j.unit) o.push(ic('truck', 's16') + esc(j.unit)); if (j.tm) o.push('PIC <b>' + esc(j.tm) + '</b>'); if (j.ton !== '' && j.ton != null) o.push('Target <b class="num">' + des(j.ton) + ' ton</b>'); return (o.length ? '<div class="dp-meta">' + o.map(x => '<span>' + x + '</span>').join('') + '</div>' : '') + (j.catatan ? '<p class="cap" style="margin:4px 0 0">' + esc(j.catatan) + '</p>' : ''); };
  const ikonJob = j => KERJA[j.kode] ? tile(KERJA[j.kode].ik, KERJA[j.kode].w, 'soft', 'md') : '';
  const kompDua = a => a.k1 === undefined && a.k2 === undefined ? '' : (a.s1 ? AturUI.komp(a.k1 ? 'S1 ' + a.k1 : 'S1 -', a.k1x) : '') + (a.s2 ? AturUI.komp(a.k2 ? 'S2 ' + a.k2 : 'S2 -', a.k2x) : ''); // V1.6.1
  const awasT = a => [a.s1 && 'S1: ' + a.s1, a.s2 && 'S2: ' + a.s2].filter(Boolean).join(' · ');

  function gambarPlan(sub) {
    const P = PS[sub], d = P.data, areas = P.draf ? P.draf.areas : d ? keAreas(d.jobs) : [], ang = P.draf ? P.draf.angka : d && d.angka, n = areas.reduce((t, a) => t + a.jobs.length, 0), kunci = (d && d.kunci) || [], edit = bolehPlan(sub) && !kunci.length, rtp = sub === 'RTP';
    const kTtd = { sub, tgl: P.tgl, shift: '', info: d && d.ttd, draf: P.draf ? P.draf.ttd || TtdUI.awal(d && d.ttd) : null, edit, kunci: kunci.length > 0, offline: !!(d && d.offline) && !P.draf };
    let isi; const lalu = d && d.lalu, lu = rtp && edit ? LineUpUI.hari(P.tgl, d && d.lu) : null, bedaLu = lu && areas.length ? isiLineup({ areas: clone(areas), angka: Object.assign({}, ang) }, lu) : [];
    if (!P.draf && !d) isi = P.err ? kosong('wifioff', 'Rencana belum bisa dimuat', esc(P.err), '<button class="btn btn-sec" data-p="ulang">Coba lagi</button>') : '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:140px;margin-top:12px"></div></section>';
    else if (!areas.length) isi = kosong('calendar', 'Belum ada rencana ' + fTgl(P.tgl), edit ? (rtp ? 'Mulai dari daftar kegiatan bawaan empat area, atau salin rencana terakhir lalu ubah yang berbeda. Angka plan produksi dan patrol diketik di halaman yang sama.' : 'Salin rencana terakhir, atau tambahkan pekerjaan satu per satu.') : 'Unit Head belum mengisi rencana ' + SUB[sub].n + ' untuk tanggal ini. Laporan harian tetap bisa dibuat.',
      edit ? '<div class="sb-mulai">' + (lalu && lalu.jobs.length ? '<button class="btn btn-primary" data-p="lalu">' + ic('repeat') + ' Salin rencana ' + fTgl(lalu.tgl) + '</button>' : '') + (rtp ? '<button class="btn ' + (lalu && lalu.jobs.length ? 'btn-sec' : 'btn-primary') + '" data-p="templat">' + ic('clipboard') + ' Pakai kegiatan bawaan</button>' : '<button class="btn ' + (lalu && lalu.jobs.length ? 'btn-sec' : 'btn-primary') + '" data-p="job1">' + ic('plus') + ' Tambah pekerjaan</button>') + '</div>' : '');
    else isi = '<div class="dp-sum"><span><b class="num">' + n + '</b> ' + kata(sub) + '</span><span><b class="num">' + areas.length + '</b> area</span></div>' + TtdUI.kartu(kTtd) + (edit ? kartuIsi(P.draf || { angka: ang || {} }, sub) : kartuAngka(ang, sub)) + areas.map((a, ai) => '<section class="card dp-area"><header><div><h2 class="t-md">' + esc(a.area) + (a.seg.length ? ' <span class="num sb-km">' + kmT(a.seg) + '</span>' : '') + '</h2><p class="cap" style="margin:2px 0 0">Pengawas: <b>' + esc(awasT(a) || 'belum diisi') + '</b>' + (P.draf ? '' : kompDua(a)) + '</p></div>' + (edit ? '<button class="btn btn-sm btn-ghost" data-ea="' + ai + '" aria-label="Ubah area ' + esc(a.area) + '">' + ic('pencil', 's16') + ' Area</button>' : '') + '</header><ol class="dp-list">' +
      a.jobs.map((j, ji) => '<li><span class="dp-no num">' + (ji + 1) + '</span>' + ikonJob(j) + '<div class="dp-main"><h3>' + esc(namaKerja(j)) + '</h3>' + metaJob(j) + (P.draf ? '' : AturUI.kartu(j.atur) + AturUI.risiko(j.risiko)) + '</div>' + (edit ? '<button class="icon-btn" data-ej="' + ai + '.' + ji + '" aria-label="Ubah ' + kata(sub) + ' ' + (ji + 1) + '">' + ic('pencil') + '</button>' : '') + '</li>').join('') + '</ol>' + (edit ? '<button class="btn btn-dash btn-block" data-tj="' + ai + '">' + ic('plus') + ' Tambah ' + kata(sub) + '</button>' : '') + '</section>').join('') + (edit ? kartuKaki(P.draf || { angka: ang || {} }, sub) : '');
    const sbl = ya => ' data-draf="' + (ya ? 1 : 0) + '"' + (!!P.draf === ya ? '' : ' hidden'), aksi = n ? '<div class="dp-aksi">' + (edit ? '<button class="btn btn-sec" data-p="area">' + ic('plus') + ' Tambah area</button>' : '') + (d && d.jobs.length ? '<button class="btn btn-sec" data-p="salin"' + sbl(false) + '>' + ic('link') + ' Salin teks WA</button><button class="btn btn-sec" data-p="unduh"' + sbl(false) + '>' + ic('download') + ' Unduh PKH</button>' : '') + '</div>' : '';
    const lain = !P.draf && d && d.hari && d.hari.length ? '<section class="card"><h2 class="t-md">Rencana tersimpan</h2><div class="dp-hari">' + d.hari.slice(0, 14).map(h => '<button type="button" data-buka="' + h[0] + '" aria-pressed="' + (h[0] === P.tgl) + '"><b class="num">' + fTgl(h[0]) + '</b><span>' + h[1] + ' ' + kata(sub) + '</span></button>').join('') + '</div></section>' : '';
    const page = shell('dop', bilahTgl(P, { cepat: [0, 1], tanpaShift: true }) + (d && d.offline ? '<div class="banner info">' + ic('wifioff') + '<span>Menampilkan data yang tersimpan di perangkat.</span></div>' : '') + (edit ? '<div class="banner warn dp-draf"' + sbl(true) + '>' + ic('pencil') + '<span><b>Belum disimpan.</b> Periksa isinya, lalu simpan.</span></div>' : '') +
      (kunci.length ? '<div class="banner info">' + ic('lock') + '<span>LPH ' + kunci.map(esc).join(' dan ') + ' sudah dikirim, jadi rencana ini terkunci. Buka kembali LPH-nya bila perlu mengubah.</span></div>' : '') + (bedaLu.length ? LineUpUI.pita(P.tgl, bedaLu, 'data-p="lineup"') : '') + aksi + isi +
      (edit ? '<div class="dp-save"' + sbl(true) + '><button class="btn btn-ghost" data-p="batal">Batalkan</button><button class="btn btn-primary btn-lg" data-p="simpan"' + (n ? '' : ' disabled') + '>Simpan rencana ' + fTgl(P.tgl) + '</button></div>' : '') + lain);
    setDeskSub('Rencana ' + SUB[sub].n + ', berlaku untuk Shift 1 dan 2');
    pasangBilah(page, P, t => gantiHari(sub, t)); if (edit) pasangIsi(page, sub);
    TtdUI.pasang(page, kTtd, (info, v) => { if (P.draf) { if (v) { P.draf.ttd = v; simpanDrafP(sub); } if (kTtd.draf) return; } if (info === 'MUAT') { P.data = null; muatPlan(sub); } else if (info && P.data) { P.data.ttd = info; Kas.set('sub.get' + sub + P.tgl, P.data); } gambarPlan(sub); });
    page.onclick = async e => {
      const b = e.target.closest('[data-p],[data-ea],[data-ej],[data-tj],[data-buka]'); if (!b) return; const D = b.dataset;
      if (D.buka) return gantiHari(sub, D.buka); if (D.ea != null) return formArea(sub, +D.ea); if (D.tj != null) return formJob(sub, +D.tj, -1); if (D.ej) { const [a, j] = D.ej.split('.').map(Number); return formJob(sub, a, j); }
      const pakaiLalu = () => { let X = keAreas(P.data.lalu.jobs); X.forEach(a => a.jobs.forEach(j => { j.id = ''; })); const g = P.data.lalu.angka || {}, ganti = rtp && lalu.jobs.every(j => j.u < P.data.baru);
        if (ganti) X = templatRtp().map(a => { const l = X.find(x => rapat(x.area) === rapat(a.area)); return l ? Object.assign(a, { s1: l.s1, s2: l.s2 }) : a; }); // V1.6.6: rencana terakhir dibuat sebelum kegiatan bawaan diganti, jadi yang disalin angka dan pengawasnya
        P.draf = { areas: X, angka: { bulan: g.bulan, hari: g.hari, agreed: g.agreed, plan: g.plan, mp: g.mp, onsite: g.onsite, mtd: '', achv: '', patrol: judulPatrol(g.patrol), catatan: '' }, rev: P.data.rev }; if (lu) isiLineup(P.draf, lu); simpanDrafP(sub); gambarPlan(sub); toast((ganti ? 'Angka dan pengawas disalin dari ' + fTgl(P.data.lalu.tgl) + ', kegiatannya memakai daftar bawaan yang baru. ' : 'Disalin dari ' + fTgl(P.data.lalu.tgl) + '. ') + (lu ? 'Pengawas diisi dari line up. Isi' : 'Periksa pengawas, patrol, dan isi') + ' achievement terbaru.', 'info', 5000); };
      ({ ulang: () => { P.err = ''; gambarPlan(sub); muatPlan(sub); }, lalu: pakaiLalu, templat: () => { P.draf = { areas: templatRtp(), angka: {}, rev: P.data ? P.data.rev : '' }; if (lu) { isiLineup(P.draf, lu); toast('Pengawas diisi dari line up ' + fTgl(P.tgl) + '.', 'info', 4000); } simpanDrafP(sub); gambarPlan(sub); },
        lineup: () => { const n = isiLineup(drafkan(sub), lu).length; simpanDrafP(sub); gambarPlan(sub); toast(n + ' nama diisi dari line up. Periksa, lalu simpan.', 'info', 4000); },
        job1: () => { const X = drafkan(sub); if (!X.areas.length) X.areas.push({ area: PORT_AREA, seg: [], s1: '', s2: '', jobs: [] }); formJob(sub, 0, -1, true); }, area: () => formArea(sub, -1), salin: () => salin(teksPlan(sub, P.data)), unduh: () => unduh(sub, 'PKH'), simpan: () => simpanPlan(sub, b),
        batal: async () => { if (await confirmSheet('Batalkan perubahan?', 'Isi yang belum disimpan akan hilang.', 'Batalkan perubahan', true)) { P.draf = null; simpanDrafP(sub); gambarPlan(sub); } } })[D.p]();
    };
  }
  const pasangTanda = sub => { simpanDrafP(sub); closeSheet(); gambarPlan(sub); };
  function formArea(sub, ai) {
    const P = PS[sub], X = P.draf ? P.draf.areas : keAreas(P.data ? P.data.jobs : []), a = ai < 0 ? { area: '', seg: [], s1: '', s2: '' } : X[ai], km = i => a.seg.length ? String(a.seg[0][i] / 1000).replace('.', ',') : '';
    const el = openSheet('<h2 class="h-sm">' + (ai < 0 ? 'Tambah area' : 'Ubah area') + '</h2><form class="stack" style="margin-top:12px"><label class="field"><span>Nama area <b class="req">*</b></span><input class="in" name="area" maxlength="60" value="' + esc(a.area) + '" placeholder="' + (sub === 'RTP' ? 'UPPER' : PORT_AREA) + '"></label>' + (sub === 'RTP' ? '<div class="grid2"><label class="field"><span>Dari Km</span><input class="in num" name="k1" inputmode="decimal" value="' + km(0) + '" placeholder="58"></label><label class="field"><span>Sampai Km</span><input class="in num" name="k2" inputmode="decimal" value="' + km(1) + '" placeholder="78"></label></div>' : '') +
      '<div class="grid2"><label class="field"><span>Pengawas Shift 1</span><input class="in" name="s1" maxlength="60" list="dlPgS" autocomplete="off" value="' + esc(a.s1) + '"></label><label class="field"><span>Pengawas Shift 2</span><input class="in" name="s2" maxlength="60" list="dlPgS" autocomplete="off" value="' + esc(a.s2) + '"></label></div>' + daftarPgw('dlPgS') + '<div class="err"></div><div class="row">' + (ai >= 0 ? '<button type="button" class="btn btn-danger" data-h>' + ic('trash', 's16') + ' Hapus area</button>' : '') + '<button class="btn btn-primary" style="flex:1">Pakai</button></div></form>', { label: 'Area' });
    const f = $('form', el), er = m => { $('.err', el).innerHTML = '<div class="ferr">' + m + '</div>'; };
    f.onsubmit = e => { e.preventDefault(); const v = { area: f.area.value.trim(), s1: f.s1.value.trim(), s2: f.s2.value.trim(), seg: a.seg }; if (!v.area) return er('Nama area wajib diisi.'); if (sub === 'RTP') { const p = angka(f.k1.value), q = angka(f.k2.value); if (p === '' && q === '') v.seg = []; else if (!(p >= 0 && q <= KM_MAX && p < q)) return er('Isi Km 0 – 78, dari yang kecil ke yang besar.'); else v.seg = [[Math.round(p * 1000), Math.round(q * 1000)]]; } const D = drafkan(sub); if (D.areas.some((x, i) => i !== ai && rapat(x.area) === rapat(v.area))) return er('Area ' + esc(v.area) + ' sudah ada.'); if (ai < 0) D.areas.push(Object.assign({ jobs: [] }, v)); else Object.assign(D.areas[ai], v); pasangTanda(sub); };
    const h = $('[data-h]', el); if (h) h.onclick = () => { drafkan(sub).areas.splice(ai, 1); pasangTanda(sub); };
  }
  function formJob(sub, ai, ji, baru) {
    const P = PS[sub], X = P.draf ? P.draf.areas : keAreas(P.data.jobs), j = ji < 0 ? { id: '', kode: sub === 'PORT' ? '' : 'KEG', kerja: '', lokasi: '', unit: '', tongkang: '', jetty: '', ton: '', catatan: '', tm: '' } : clone(X[ai].jobs[ji]), port = sub === 'PORT', z = S6() || {}, adaPic = port && !!(App.boot.siap && App.boot.siap.pkh);
    const el = openSheet('<h2 class="h-sm">' + (ji < 0 ? 'Tambah ' : 'Ubah ') + kata(sub) + '</h2><p class="cap" style="margin:2px 0 12px">' + esc(X[ai].area) + '</p><form class="stack">' + (port ? '<div class="sb-kode" role="radiogroup" aria-label="Jenis pekerjaan">' + Object.keys(KERJA).map(k => '<button type="button" role="radio" class="chip" data-kd="' + k + '">' + KERJA[k].l + '</button>').join('') + '</div>' : '') +
      '<label class="field"><span>Uraian <b class="req">*</b></span><textarea class="in" name="kerja" rows="3" maxlength="300">' + esc(j.kerja) + '</textarea></label>' + (port ? '<div class="grid2" data-u="tk"><label class="field"><span>Tongkang</span><input class="in" name="tongkang" maxlength="60" list="dl-pt" value="' + esc(j.tongkang) + '"></label><label class="field"><span>Jetty</span><input class="in" name="jetty" maxlength="40" list="dl-pj" value="' + esc(j.jetty) + '"></label></div><datalist id="dl-pt">' + (z.tongkang || []).map(x => '<option value="' + esc(x) + '">').join('') + '</datalist><datalist id="dl-pj">' + (z.jetty || []).map(x => '<option value="' + esc(x) + '">').join('') + '</datalist><label class="field" data-u="tn"><span>Target tonase</span><input class="in num" name="ton" inputmode="decimal" value="' + (j.ton === '' || j.ton == null ? '' : des(j.ton)) + '" placeholder="7.500"></label>' : '') +
      '<div class="grid2"><label class="field"><span>Lokasi</span><input class="in" name="lokasi" maxlength="120" value="' + esc(j.lokasi) + '" placeholder="' + (port ? 'Stockpile …' : 'Km 68, Km 76+200') + '"></label><label class="field"><span>Unit</span><input class="in" name="unit" maxlength="150" value="' + esc(j.unit) + '" placeholder="Opsional"></label></div>' + (adaPic ? '<label class="field"><span>PIC atau trafficman</span><input class="in" name="tm" maxlength="120" list="dlPgJ" autocomplete="off" value="' + esc(j.tm || '') + '" placeholder="Kosong = pengawas area"></label>' + daftarPgw('dlPgJ') : '') + '<label class="field"><span>Catatan</span><input class="in" name="catatan" maxlength="300" value="' + esc(j.catatan) + '" placeholder="Opsional"></label><div class="err"></div>' +
      '<div class="row">' + (ji >= 0 ? '<button type="button" class="btn btn-danger" data-h>' + ic('trash', 's16') + ' Hapus</button>' : '') + '<button class="btn btn-primary" style="flex:1">Pakai</button></div></form>', { label: 'Uraian rencana' });
    const f = $('form', el), er = m => { $('.err', el).innerHTML = '<div class="ferr">' + m + '</div>'; }, setK = k => { const L = KERJA[j.kode] && KERJA[j.kode].l; j.kode = k; $$('[data-kd]', el).forEach(b => { const s = b.dataset.kd === k; b.setAttribute('aria-pressed', s); b.setAttribute('aria-checked', s); }); const K = KERJA[k]; $('[data-u=tk]', el).hidden = k !== 'BARGING' && k !== 'TRIMMING'; $('[data-u=tn]', el).hidden = !(K && K.u); if (K && (!f.kerja.value.trim() || f.kerja.value.trim() === L)) f.kerja.value = K.u ? K.l : ''; };
    if (port) { setK(j.kode); el.addEventListener('click', e => { const b = e.target.closest('[data-kd]'); if (b) setK(b.dataset.kd); }); }
    f.onsubmit = e => { e.preventDefault(); if (port && !KERJA[j.kode]) return er('Pilih jenis pekerjaan.'); if (!f.kerja.value.trim()) return er('Uraian wajib diisi.'); const v = { id: j.id, kode: j.kode, kerja: f.kerja.value.trim().replace(/\s+/g, ' '), lokasi: f.lokasi.value.trim(), unit: f.unit.value.trim(), catatan: f.catatan.value.trim(), tongkang: '', jetty: '', ton: '', tm: adaPic ? f.tm.value.trim() : j.tm || '' };
      if (port) { if (!$('[data-u=tk]', el).hidden) { v.tongkang = f.tongkang.value.trim(); v.jetty = f.jetty.value.trim(); } if (KERJA[j.kode].u) { v.ton = angka(f.ton.value); if (v.ton !== '' && isNaN(v.ton)) return er('Target tonase harus angka, mis. 7.500.'); } }
      const A = drafkan(sub).areas; if (ji < 0) A[ai].jobs.push(v); else A[ai].jobs[ji] = v; pasangTanda(sub); };
    const h = $('[data-h]', el); if (h) h.onclick = () => { drafkan(sub).areas[ai].jobs.splice(ji, 1); pasangTanda(sub); }; void baru;
  }
  async function simpanPlan(sub, btn, tambah) {
    const P = PS[sub], D = P.draf; if (!D) return; const kos = D.areas.find(a => !a.jobs.length); if (kos) { toast('Area ' + kos.area + ' belum punya ' + kata(sub) + '. Tambahkan atau hapus areanya.', 'err'); return; }
    const sl = Object.keys(D.salah || {})[0]; if (sl) { toast((ANG[sl] || (sl === 'sisaB' ? 'Remaining bulan' : 'Remaining hari')) + ' harus angka, mis. 21.062.', 'err'); const x = $('[data-ak=' + sl + ']'); if (x) x.focus(); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan…'; }
    try {
      const r = await api('sub.save', Object.assign({ sub, tanggal: P.tgl, rev: D.rev, angka: D.angka, areas: kirimAreas(D.areas), ttd: TtdUI.siap() ? D.ttd || TtdUI.awal(P.data && P.data.ttd) : undefined }, tambah || {}), { timeout: 45000 });
      P.data = r; P.draf = null; simpanDrafP(sub); Kas.set('sub.get' + sub + P.tgl, r); perbaruiBoot(sub, r); toast('Rencana ' + fTgl(P.tgl) + ' tersimpan, ' + r.jobs.length + ' ' + kata(sub) + '.', 'ok'); if (diPlan(sub)) gambarPlan(sub);
    } catch (e) {
      if (diPlan(sub)) gambarPlan(sub);
      if (e.code === 'KONFLIK') { if (await confirmSheet('Rencana sudah berubah', esc(e.message), 'Ganti seluruhnya', true)) simpanPlan(sub, null, Object.assign({}, tambah, { paksa: true })); return; }
      if (e.code === 'ADA_LPH') { if (await confirmSheet('Hapus ' + kata(sub) + ' yang sudah dilaporkan?', esc(e.message) + ' Laporannya tetap ada, tetapi pindah ke bagian Di luar rencana.', 'Tetap hapus', true)) simpanPlan(sub, null, Object.assign({}, tambah, { hapus: true })); return; }
      toast(e.code === 'NET' ? 'Tidak ada sinyal. Rencana tersimpan sebagai draf di perangkat, tekan Simpan lagi saat online.' : e.fields ? e.fields[Object.keys(e.fields)[0]] : e.message, 'err', 6000);
    }
  }
  function perbaruiBoot(sub, r) { delete HS[sub + r.tanggal]; const z = S6(); if (!z) return; z.job = (z.job || []).filter(j => !(j.sub === sub && j.tgl === r.tanggal)); if (r.tanggal >= todayWIB(-2) && r.tanggal <= todayWIB(1)) z.job = z.job.concat(r.jobs); LS.set('boot:' + user(), App.boot); }

  // ================================================================ LPH
  async function lph(params) {
    const sub = kini('lph', params), L = LSt[sub];
    if (!L.tgl) { L.tgl = shiftMalamNow() ? todayWIB(-1) : todayWIB(); L.shift = (M('SHIFT')[0] || { k: 'Shift 1' }).k; }
    if (params && params.sub) { if (params.tgl) { L.tgl = params.tgl; if (params.shift) L.shift = params.shift; L.data = null; } history.replaceState(null, '', '#/lph'); }
    gambarLph(sub); await muatLph(sub);
  }
  async function muatLph(sub, diam) {
    const L = LSt[sub], no = ++L.tm; try { const d = await ambil('sub.lph.get', { sub, tanggal: L.tgl, shift: L.shift }); if (no !== L.tm) return; L.data = d; L.err = ''; } catch (e) { if (no !== L.tm) return; if (!diam) { L.data = null; L.err = e.message; } }
    if (diLph(sub) && !$('#sheet')) gambarLph(sub);
  }
  const nm = (D, u) => (D.kirim && D.kirim.nama && D.kirim.nama[u]) || nameOf(u);
  const tonase = D => { const o = {}; D.jobs.reduce((t, j) => t.concat(j.hasil), []).concat(D.luar).forEach(x => { if (KERJA[x.kode] && KERJA[x.kode].u && x.ton !== '' && x.ton != null) o[x.kode] = Math.round(((o[x.kode] || 0) + +x.ton) * 100) / 100; }); return o; };
  const nShift = s => /2/.test(s) ? 2 : 1;
  const barisHasil = (D, x, judul) => '<button type="button" class="lp-lap' + (!judul && !x.cat && !hasilTeks(x).length ? ' ringkas' : '') + '" data-lap="' + esc(x.lap) + '">' + (judul ? '<span class="lp-l1"><i>' + esc(namaKerja(x)) + '</i>' + pil(x.st, x.kode) + '</span>' : '') + (hasilTeks(x).length ? '<span class="lp-l1"><b class="num">' + hasilTeks(x).map(esc).join(' · ') + '</b></span>' : '') + (x.cat ? '<span class="lp-ket">' + esc(x.cat) + '</span>' : '') + '<span>' + esc(nm(D, x.gl)) + ', ' + fWaktu(x.ts) + '</span></button>';
  /** V1.6.4: laporan patrol di satu LPH, dikelompokkan per zona → [{ area, s1, s2, jobs: [{ no, kerja, st, hasil }] }]. Zona yang ada petugasnya tetapi belum melapor ikut dengan jobs kosong. */
  function patrolLph(D) {
    const no = nShift(D.shift), P = bacaPatrol(D.angka && D.angka.patrol), o = [], z = t => (/zona\s*(\d+)/i.exec(t) || [])[1], petugas = a => P.find(p => z(p.judul) && z(p.judul) === z(a)) || {};
    D.luar.filter(x => patroli(x.area)).forEach(x => { let a = o.find(y => rapat(y.area) === rapat(x.area)); if (!a) o.push(a = { area: x.area, jobs: [] }); let j = a.jobs.find(y => rapat(y.kerja) === rapat(x.kerja)); if (!j) a.jobs.push(j = { no: a.jobs.length + 1, kode: x.kode, kerja: x.kerja, atur: x.atur, hasil: [] }); j.hasil.push(x); });
    P.forEach(p => { const n = z(p.judul); if (n && p['s' + no] && !o.some(a => z(a.area) === n)) o.push({ area: 'PATROL ZONA ' + n, jobs: [] }); });
    o.forEach(a => { const p = petugas(a.area); a.s1 = p.s1 || ''; a.s2 = p.s2 || ''; a.jobs.forEach(j => { j.st = j.hasil.every(x => x.st === j.hasil[0].st) ? j.hasil[0].st : 'SBG'; }); });
    return o.sort((a, b) => a.area < b.area ? -1 : 1);
  }
  const luarLph = D => D.luar.filter(x => D.sub !== 'RTP' || !patroli(x.area));
  const barisFoto = fs => fs.length ? '<div class="thumbs lp-foto">' + fs.map(f => '<button type="button" class="thumb" data-foto="' + esc(f.id) + '" aria-label="Buka foto"><img alt="" data-fid="' + esc(f.id) + '"></button>').join('') + '</div>' : '';
  function gambarLph(sub) {
    const L = LSt[sub], D = L.data, rtp = sub === 'RTP'; let isi;
    if (!D) isi = L.err ? kosong('wifioff', 'LPH belum bisa dimuat', esc(L.err), '<button class="btn btn-sec" data-l="ulang">Coba lagi</button>') : '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:180px;margin-top:12px"></div></section>';
    else if (!D.jobs.length && !D.luar.length) isi = kosong('calendar', 'Belum ada rencana dan laporan', 'LPH ' + SUB[sub].n + ' dirakit dari rencana dan laporan harian ' + fTgl(L.tgl) + ', ' + esc(L.shift) + '.', bolehPlan(sub) ? '<a class="btn btn-primary" href="#/dop?sub=' + sub + '&tgl=' + L.tgl + '">Isi rencana</a>' : App.rc !== 'SH' && bolehSub(sub) ? '<a class="btn btn-primary" href="#/input">Buat laporan harian</a>' : '');
    else {
      const K = D.kirim, bisa = D.boleh && !D.offline && !K.final && App.rc !== 'SH', c = k => D.jobs.filter(j => j.status === k).length, n = D.jobs.length, G = [['OK', 'Terlaksana'], ['SBG', 'Sebagian'], ['TDK', 'Tidak'], ['BELUM', 'Belum']], areas = []; D.jobs.forEach(j => { let a = areas.find(x => x.ai === j.ai); if (!a) areas.push(a = { ai: j.ai, area: j.area, seg: j.seg, s1: j.s1, s2: j.s2, k1: j.k1, k2: j.k2, k1x: j.k1x, k2x: j.k2x, jobs: [] }); a.jobs.push(j); });
      const no = nShift(L.shift), a = D.angka || {}, tn = tonase(D), v = x => x === '' || x == null ? '–' : des(x), kotak = (l, b, s) => '<div><span>' + l + '</span><b class="num">' + b + '</b><small>' + (s || '') + '</small></div>';
      const real = rtp ? kotak('Tonase RTP ' + esc(L.shift), v(a['ton' + no]) + (a['ton' + no] === '' || a['ton' + no] == null ? '' : ' ton'), 'plan hari ' + v(a.hari) + ' ton') + kotak('Unit run ' + esc(L.shift), v(a['unit' + no]), 'plan ' + v(a.plan) + ', agreed ' + v(a.agreed)) : Object.keys(KERJA).filter(k => KERJA[k].u).map(k => kotak(KERJA[k].l, tn[k] ? des(tn[k]) + ' ton' : '–', 'dari laporan harian')).join('') ;
      isi = (n ? '<section class="card lp-sum"><div class="lp-bar" role="img" aria-label="' + G.map(g => g[1] + ' ' + c(g[0])).join(', ') + '">' + G.filter(g => c(g[0])).map(g => '<i class="s-' + g[0] + '" style="flex:' + c(g[0]) + '"></i>').join('') + '</div><div class="lp-leg">' + G.map(g => '<button type="button" data-saring="' + g[0] + '" aria-pressed="' + (L.saring === g[0]) + '"><i class="s-' + g[0] + '"></i><b class="num">' + c(g[0]) + '</b> ' + g[1] + '</button>').join('') + '<span class="cap">dari ' + n + ' ' + kata(sub) + '</span></div></section>' : '<div class="banner info">' + ic('calendar') + '<span>Rencana ' + fTgl(L.tgl) + ' belum diisi. LPH ini hanya berisi laporan yang masuk.</span></div>') +
        '<div class="dp-aksi"><button class="btn btn-primary" data-l="unduh">' + ic('download') + ' Unduh LPH</button><button class="btn btn-sec" data-l="salin">' + ic('link') + ' Salin teks WA</button><button class="btn btn-ghost" data-l="ulang">' + ic('refresh') + ' Perbarui</button></div>' +
        (K.final && K.beda ? '<div class="banner warn">' + ic('alert') + '<span><b>Laporan harian berubah setelah LPH dikirim.</b> Isi di bawah dan dokumennya tetap seperti saat dikirim. ' + (App.rc === 'GL' ? 'Beri tahu Unit Head bila perlu diperbarui.' : 'Bila perlu diperbarui, tekan Buka kembali lalu kirim ulang.') + '</span></div>' : '') +
        '<section class="card"><div class="card-h"><h2 class="t-md">Realisasi produksi</h2>' + (rtp && bisa ? '<button class="btn btn-sm btn-sec" data-l="real">' + ic('pencil', 's16') + ' Isi</button>' : '') + '</div><div class="lp-air">' + real + '</div></section>' +
        areas.map(A => { const t = A.jobs.filter(j => !L.saring || j.status === L.saring); return '<section class="card dp-area"><header><div><h2 class="t-md">' + esc(A.area) + (A.seg.length ? ' <span class="num sb-km">' + kmT(A.seg) + '</span>' : '') + '</h2><p class="cap" style="margin:2px 0 0">Pengawas ' + esc(L.shift) + ': <b>' + esc((no === 2 ? A.s2 : A.s1) || 'belum diisi') + '</b>' + ((no === 2 ? A.s2 : A.s1) ? AturUI.komp(A['k' + no], A['k' + no + 'x']) : '') + '</p></div>' + (bisa && A.jobs.filter(j => j.status === 'BELUM').length > 1 ? '<button class="btn btn-sm btn-sec" data-l="tetapA" data-ai="' + A.ai + '">Tetapkan ' + A.jobs.filter(j => j.status === 'BELUM').length + ' yang belum</button>' : '') + '</header>' + (t.length ? t.map(j => '<article class="lp-job sb-lj" data-job="' + j.id + '"><div class="lp-h"><span class="dp-no num">' + j.no + '</span>' + ikonJob(j) + '<div class="dp-main"><h3>' + esc(namaKerja(j)) + '</h3>' + metaJob(j) + AturUI.kartu(j.atur) + '</div>' + pil(j.status, j.kode) + '</div>' + (j.hasil.length ? '<div class="lp-laps">' + j.hasil.map(x => barisHasil(D, x)).join('') + '</div>' : '') + barisFoto(j.hasil.reduce((s, x) => s.concat(x.foto), [])) +
          (j.manual ? '<p class="lp-cat">' + esc(j.manual.cat || 'Ditetapkan tanpa laporan harian') + '<small>' + esc(nm(D, j.manual.oleh)) + ', ' + fWaktu(j.manual.pada) + '</small></p>' : '') + (bisa && !j.hasil.length ? '<div class="lp-act"><button class="btn btn-sm btn-sec" data-l="tetap">' + ic('clipboard', 's16') + (j.manual ? ' Ubah status' : ' Tetapkan status') + '</button></div>' : '') + '</article>').join('') : '<p class="cap">Tidak ada ' + kata(sub) + ' dengan status ini.</p>') + '</section>'; }).join('') +
        (rtp ? patrolLph(D).map(A => { const w = no === 2 ? A.s2 : A.s1; return '<section class="card dp-area"><header><div><h2 class="t-md">' + esc(A.area) + '</h2><p class="cap" style="margin:2px 0 0">Petugas ' + esc(L.shift) + ': <b>' + esc(w || 'belum diisi') + '</b></p></div></header>' + (A.jobs.length ? A.jobs.map(j => '<article class="lp-job sb-lj"><div class="lp-h"><span class="dp-no num">' + j.no + '</span><div class="dp-main"><h3>' + esc(j.kerja) + '</h3>' + AturUI.kartu(j.atur || []) + '</div>' + pil(j.st, j.kode) + '</div><div class="lp-laps">' + j.hasil.map(x => barisHasil(D, x)).join('') + '</div>' + barisFoto(j.hasil.reduce((s, x) => s.concat(x.foto), [])) + '</article>').join('') : '<p class="cap" style="margin:0">Belum ada laporan. Tidak menahan pengiriman LPH.</p>') + '</section>'; }).join('') : '') +
        (luarLph(D).length ? '<section class="card dp-area"><header><div><h2 class="t-md">Di luar rencana</h2><p class="cap" style="margin:2px 0 0">Dilaporkan tetapi tidak ada di rencana. Ikut tercetak di dokumen.</p></div><span class="pill p-info">' + luarLph(D).length + '</span></header><div class="lp-laps">' + luarLph(D).map(x => barisHasil(D, x, true).replace('<span class="lp-l1"><i>', '<span class="lp-l1"><em>' + esc(x.area) + '</em><i>') + barisFoto(x.foto)).join('') + '</div></section>' : '') +
        (D.laps.some(l => l.ket || l.foto.length) ? '<section class="card dp-area"><header><h2 class="t-md">Keterangan pelapor</h2></header><div class="lp-laps">' + D.laps.filter(l => l.ket || l.foto.length).map(l => '<button type="button" class="lp-lap" data-lap="' + esc(l.id) + '"><span class="lp-l1"><b>' + esc(l.area) + '</b><i>' + esc(nm(D, l.gl)) + '</i></span>' + (l.ket ? '<span class="lp-ket">' + esc(l.ket) + '</span>' : '') + '</button>' + barisFoto(l.foto)).join('') + '</div></section>' : '') +
        '<section class="card"><div class="lp-kirim" style="padding:0">' + (K.final ? '<p class="b-md" style="margin:0"><b>LPH terkirim</b> oleh ' + esc(nm(D, K.oleh)) + ', ' + fWaktu(K.pada) + (K.beku ? '<br><span class="cap">' + ic('lock', 's16') + ' Isi dibekukan · Revisi ' + K.rev + '</span>' : '') + (K.cat ? '<br><span class="muted">' + esc(K.cat) + '</span>' : '') + '</p>' + (D.boleh && !D.offline && (App.rc === 'UH' || App.rc === 'ADM') ? '<button class="btn btn-sm btn-ghost" data-l="buka">' + ic('undo', 's16') + ' Buka kembali</button>' : '')
          : '<p class="cap" style="margin:0">' + (c('BELUM') ? c('BELUM') + ' ' + kata(sub) + ' belum punya status. Tunggu laporannya atau tetapkan statusnya.' : 'Semua ' + kata(sub) + ' sudah punya status.') + '</p>' + (bisa ? '<button class="btn btn-primary" data-l="kirim"' + (c('BELUM') ? ' disabled' : '') + '>Kirim LPH ' + esc(L.shift) + '</button>' : '')) + '</div></section>';
    }
    const page = shell('lph', bilahTgl(L, { cepat: [-1, 0], maks: todayWIB() }) + (D && D.offline ? '<div class="banner info">' + ic('wifioff') + '<span>Menampilkan data yang tersimpan di perangkat. Perlu sinyal untuk mengisi.</span></div>' : '') + isi);
    setDeskSub('Rencana ' + SUB[sub].n + ' dibandingkan dengan laporan yang masuk');
    pasangBilah(page, L, (t, s) => { L.tgl = t > todayWIB() ? todayWIB() : t; L.shift = s; L.data = null; L.saring = ''; gambarLph(sub); muatLph(sub); });
    $$('img[data-fid]', page).forEach(im => fotoCached(im.dataset.fid).then(u => { im.src = u; }).catch(() => { im.closest('.thumb').classList.add('gagal'); }));
    page.onclick = async e => {
      const fo = e.target.closest('[data-foto]'); if (fo) { openSheet('<img class="photo-full" alt="Foto kegiatan" src="' + $('img', fo).src + '"><button class="btn btn-sec btn-block" style="margin-top:12px" onclick="closeSheet()">Tutup</button>', { label: 'Foto' }); return; }
      const lp = e.target.closest('[data-lap]'); if (lp) return detail(lp.dataset.lap);
      const sr = e.target.closest('[data-saring]'); if (sr) { L.saring = L.saring === sr.dataset.saring ? '' : sr.dataset.saring; gambarLph(sub); return; }
      const b = e.target.closest('[data-l]'); if (!b) return; const k = b.dataset.l, j = b.closest('[data-job]') && D.jobs.find(x => x.id === b.closest('[data-job]').dataset.job);
      if (k === 'ulang') { L.err = ''; b.disabled = true; muatLph(sub); } if (k === 'unduh') unduh(sub, 'LPH'); if (k === 'salin') salin(teksLph(sub, D)); if (k === 'tetap') formTetap(sub, [j]); if (k === 'tetapA') formTetap(sub, D.jobs.filter(x => x.ai === +b.dataset.ai && x.status === 'BELUM')); if (k === 'real') formReal(sub);
      if (k === 'kirim') { const el = openSheet('<h2 class="h-sm">Kirim LPH ' + esc(L.shift) + '?</h2><p class="b-md muted">Nama Anda tercatat sebagai pelapor untuk semua area. Isi LPH dibekukan: koreksi laporan harian sesudahnya tidak mengubah dokumen ini.</p><label class="field"><span>Catatan (opsional)</span><textarea class="in" rows="3" maxlength="500"></textarea></label><div class="grid2" style="margin-top:16px"><button class="btn btn-sec" data-a="no">Kembali</button><button class="btn btn-primary" data-a="ya">Kirim LPH</button></div>', { label: 'Kirim LPH' }); el.onclick = ev => { const x = ev.target.closest('[data-a]'); if (!x) return; const cat = $('textarea', el).value; closeSheet(); if (x.dataset.a === 'ya') kirim(sub, true, cat); }; }
      if (k === 'buka' && await confirmSheet('Buka kembali LPH?', 'Isinya kembali mengikuti laporan harian terbaru dan perlu dikirim ulang. Revisi sebelumnya tetap tersimpan.', 'Buka kembali')) kirim(sub, false, '');
    };
  }
  async function kirim(sub, final, catatan) { const L = LSt[sub]; try { await api('sub.lph.kirim', { sub, tanggal: L.tgl, shift: L.shift, final, catatan }, { timeout: 45000 }); toast(final ? 'LPH terkirim dan isinya dibekukan.' : 'LPH dibuka kembali.', 'ok'); } catch (x) { toast(x.message, 'err', 6000); } PS[sub].data = null; muatLph(sub, true); }
  function formTetap(sub, js) { // satu kegiatan, atau semua yang belum dilaporkan di satu area
    const L = LSt[sub], j = js[0], n = js.length; let st = j.manual ? j.status : '';
    const el = openSheet('<h2 class="h-sm">Tetapkan status</h2><p class="b-md muted" style="margin:2px 0 12px">' + (n > 1 ? esc(j.area) + ', ' + n + ' ' + kata(sub) + ' yang belum dilaporkan' : j.no + '. ' + esc(namaKerja(j))) + '</p><p class="cap">Dipakai bila tidak ada laporan harian' + (n > 1 ? '' : ' untuk ' + kata(sub) + ' ini') + '. Laporan yang masuk kemudian menggantikannya.</p><form class="stack"><div class="lp-st" role="radiogroup" aria-label="Status">' + ['OK', 'SBG', 'TDK'].map(s => '<button type="button" role="radio" class="chip" data-st="' + s + '">' + stL(s, n > 1 ? '' : j.kode) + '</button>').join('') + (j.manual ? '<button type="button" role="radio" class="chip" data-st="">Kosongkan</button>' : '') + '</div><label class="field"><span>Alasan / catatan</span><textarea class="in" rows="3" maxlength="300">' + esc(j.manual ? j.manual.cat : '') + '</textarea></label><div class="err"></div><div class="grid2"><button type="button" class="btn btn-sec" data-x>Batal</button><button class="btn btn-primary">Simpan</button></div></form>', { label: 'Tetapkan status' });
    const set = s => { st = s; $$('[data-st]', el).forEach(b => { b.setAttribute('aria-pressed', b.dataset.st === s); b.setAttribute('aria-checked', b.dataset.st === s); }); }; if (st) set(st); let pilih = !!st;
    el.addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) { set(b.dataset.st); pilih = true; } if (e.target.closest('[data-x]')) closeSheet(); });
    $('form', el).onsubmit = async e => { e.preventDefault(); const cat = $('textarea', el).value.trim(), er = m => { $('.err', el).innerHTML = '<div class="ferr">' + esc(m) + '</div>'; }; if (!pilih) return er('Pilih statusnya.'); if (st && st !== 'OK' && cat.length < 3) return er('Tulis alasannya (minimal 3 huruf).'); const b = $('button.btn-primary', el); b.disabled = true; try { await api('sub.lph.save', { sub, tanggal: L.tgl, shift: L.shift, idJob: n > 1 ? js.map(x => x.id) : j.id, status: st, catatan: cat }, { timeout: 45000 }); closeSheet(); toast(n > 1 ? 'Status ' + n + ' ' + kata(sub) + ' tersimpan.' : 'Status tersimpan.', 'ok'); muatLph(sub, true); } catch (x) { b.disabled = false; er(x.message); } };
  }
  function formReal(sub) {
    const L = LSt[sub], a = L.data.angka || {}, no = nShift(L.shift), v = k => a[k + no] === '' || a[k + no] == null ? '' : des(a[k + no]);
    const el = openSheet('<h2 class="h-sm">Realisasi ' + esc(L.shift) + '</h2><form class="stack" style="margin-top:12px"><div class="grid2"><label class="field"><span>Tonase RTP (ton)</span><input class="in num" name="ton" inputmode="decimal" value="' + v('ton') + '" placeholder="10.250"></label><label class="field"><span>Unit run</span><input class="in num" name="unit" inputmode="numeric" value="' + v('unit') + '" placeholder="150"></label></div><div class="err"></div><button class="btn btn-primary">Simpan</button></form>', { label: 'Realisasi produksi' });
    const f = $('form', el); f.onsubmit = async e => { e.preventDefault(); const ton = angka(f.ton.value), unit = angka(f.unit.value), er = m => { $('.err', el).innerHTML = '<div class="ferr">' + esc(m) + '</div>'; }; if ((ton !== '' && isNaN(ton)) || (unit !== '' && isNaN(unit))) return er('Isi dengan angka, mis. 10.250.'); const b = $('button', f); b.disabled = true; try { await api('sub.lph.save', { sub, tanggal: L.tgl, shift: L.shift, real: { ton, unit } }); closeSheet(); toast('Realisasi tersimpan.', 'ok'); muatLph(sub, true); } catch (x) { b.disabled = false; er(x.message); } };
  }

  // ================================================================ teks WhatsApp & dokumen
  const hariT = t => HARI[new Date(t + 'T00:00:00Z').getUTCDay()] + ', ' + fTgl(t);
  function kepalaTeks(sub, a) {
    if (!adaAngka(a, sub)) return []; const v = k => a[k] === '' || a[k] == null ? '-' : des(a[k]), o = ['*PLAN PRODUKSI*', 'Plan: ' + v('bulan') + ' ton/bulan | ' + v('hari') + ' ton/hari', 'Achievement: ' + v('mtd') + ' ton MTD | ' + v('achv') + ' ton/hari']; const s = sisaPakai(a); if (s[0] || s[1]) o.push('Remaining: ' + (s[0] || '-') + ' | ' + (s[1] || '-'));
    if (sub === 'RTP') { o.push('Unit run: agreed ' + v('agreed') + ', plan ' + v('plan'), 'MP hauling: ' + v('mp') + ', on site ' + v('onsite')); bacaPatrol(a.patrol).forEach(x => o.push(x.judul + ': ' + ([x.s1 && 'S1 ' + x.s1, x.s2 && 'S2 ' + x.s2].filter(Boolean).join(', ') || '-'))); } return o.concat('');
  }
  const jobTeks = j => namaKerja(j) + [j.tongkang && j.tongkang + (j.jetty ? ' di ' + j.jetty : ''), j.lokasi, j.unit, j.ton !== '' && j.ton != null ? 'target ' + des(j.ton) + ' ton' : '', j.catatan].filter(Boolean).map(x => ' | ' + x).join('');
  function teksPlan(sub, D) {
    const o = ['*PKH ' + SUB[sub].n.toUpperCase() + '*', hariT(D.tanggal) + ' | Shift 1 & 2', ''].concat(kepalaTeks(sub, D.angka || {}));
    keAreas(D.jobs).forEach(a => { o.push('*' + a.area + (a.seg.length ? ' (' + kmT(a.seg) + ')' : '') + '*'); if (awasT(a)) o.push(awasT(a).replace(' · ', ' | ')); a.jobs.forEach((j, i) => o.push((i + 1) + '. ' + jobTeks(j))); o.push(''); }); if (D.angka && D.angka.catatan) o.push('Catatan: ' + D.angka.catatan); return o.join('\n').trim();
  }
  const hasilSatu = (D, x) => hasilTeks(x).concat(x.cat || []).join(', ');
  function teksLph(sub, D) {
    const no = nShift(D.shift), a = D.angka || {}, tn = tonase(D), o = ['*LPH ' + SUB[sub].n.toUpperCase() + '*', hariT(D.tanggal) + ' | ' + D.shift, ''], L = [];
    if (sub === 'RTP' && (a['ton' + no] || a['unit' + no])) o.push('Realisasi: ' + (a['ton' + no] ? des(a['ton' + no]) + ' ton' : '-') + ', unit run ' + (a['unit' + no] ? des(a['unit' + no]) : '-'), ''); Object.keys(tn).forEach(k => L.push(KERJA[k].l + ' ' + des(tn[k]) + ' ton')); if (L.length) o.push('Realisasi: ' + L.join(', '), '');
    let ai = null; D.jobs.forEach(j => { if (j.ai !== ai) { if (ai !== null) o.push(''); ai = j.ai; o.push('*' + j.area + (j.seg.length ? ' (' + kmT(j.seg) + ')' : '') + '*'); } const h = j.hasil.map(x => hasilSatu(D, x)).filter(Boolean).join('; ') || (j.manual && j.manual.cat) || ''; o.push(j.no + '. ' + namaKerja(j) + ' | ' + stL(j.status, j.kode) + (h ? ' | ' + h : '')); });
    if (sub === 'RTP') patrolLph(D).forEach(a => { if (!a.jobs.length) return; const w = no === 2 ? a.s2 : a.s1; o.push('', '*' + a.area + '*' + (w ? ' ' + w : '')); a.jobs.forEach(j => { const h = j.hasil.map(x => hasilSatu(D, x)).filter(Boolean).join('; '); o.push(j.no + '. ' + j.kerja + ' | ' + stL(j.st, j.kode) + (h ? ' | ' + h : '')); }); });
    const LR = luarLph(D); if (LR.length) o.push('', '*Di luar rencana*'); LR.forEach((x, i) => { const h = hasilSatu(D, x); o.push((i + 1) + '. ' + x.area + ': ' + namaKerja(x) + ' | ' + stL(x.st, x.kode) + (h ? ' | ' + h : '')); });
    const k = D.laps.filter(l => l.ket); if (k.length) o.push('', 'Keterangan:'); k.forEach(l => o.push('- ' + l.area + ': ' + l.ket)); if (D.kirim && D.kirim.cat) o.push('', 'Catatan: ' + D.kirim.cat); if (D.kirim && D.kirim.final) o.push('', 'Dilaporkan oleh: ' + nm(D, D.kirim.oleh)); return o.join('\n').trim();
  }
  const loadSubDok = () => loadDok().then(() => loadSkrip('subdok', () => window.SubDok));
  // ---------------------------------------------------------------- V1.6.6: PKH RTP dan Port (js/pkh.js)
  const BARIS_T = T => [T.pembuat, T.penerima].filter(Boolean).map(x => x.n);
  const kmForm = seg => seg && seg.length ? 'KM ' + fNum(seg[0][0] / 1000, seg[0][0] % 1000 ? 1 : 0) + ' - ' + fNum(seg[0][1] / 1000, seg[0][1] % 1000 ? 1 : 0) : '';
  function isiPkh(sub, D, T) {
    const rtp = sub === 'RTP', a = D.angka || {}, P = bacaPatrol((D.patrol || []).length ? judulPatrol(a.patrol) : a.patrol), K = Dok.alat.kop({ jenis: 'PKH', sub, set: (App.boot && App.boot.settings) || {} }), v = k => des(a[k]), zona = t => (/zona\s*(\d+)/i.exec(t) || [])[1], unik = L => Array.from(new Set(L.filter(Boolean)));
    const pic = (A, j) => j.pic && j.pic.length ? [].concat.apply([], j.pic.map(p => [[p.n], [p.k || 'Kompetensi : -', 1]])) : j.tm ? [[j.tm]] : [[A.s1, 'S1'], [A.s2, 'S2']].filter(x => x[0]).map(x => [x[0] + ' (' + x[1] + ')']); // kosong = pengawas area, kompetensinya sudah di kolom sebelah
    const areas = (jobs, ket) => keAreas(jobs).map(A => ({ nama: A.area.replace(/^mid\s*(up|low)$/i, (x, y) => 'MID ' + y.toUpperCase()), ket: ket(A).filter(Boolean).map(t => '(' + t + ')'), awas: [['S1', A.s1, A.k1], ['S2', A.s2, A.k2]],
      jobs: A.jobs.map((j, i) => ({ no: i + 1, kerja: jobTeks(j).replace(/ \| /g, ', '), pic: rtp ? [] : pic(A, j), risiko: (j.risiko || []).join('\n'), dok: j.atur && j.atur.map(r => [AturUI.label(r), AturUI.singkat(r)]) })) }));
    const B = (S6() && S6().bawaan) || [], csa = A => { const b = B.find(x => rapat(x.area) === rapat(A.area)), m = b && /CSA\s*\d+/i.exec(b.label || ''); return m ? m[0].toUpperCase() : ''; };
    const lembar = [{ nama: '', areas: areas(D.jobs, A => [kmForm(A.seg), rtp && csa(A)]) }], pt = D.patrol || [];
    if (pt.length) lembar.push({ nama: 'PATROL', areas: areas(pt, A => { const p = P.find(x => zona(x.judul) === zona(A.area)), m = p && /\(([^)]*\d[^)]*)\)/.exec(p.judul); return [m ? m[1] : kmForm(A.seg)]; }) });
    // petugas yang tidak punya baris sendiri di dokumen ditulis di catatan
    const TD = (T && T.ttd) || D.ttd, pilihan = !!TD && !!(TD.pembuat || TD.penerima), sama = n => !!n && BARIS_T(TD).some(x => LuTeks.samaIsi(x, n)); // V1.6.7: Unit Head di kartu patrol yang tidak tercetak di DIBUAT OLEH atau KEPADA ditulis di catatan
    const lain = P.filter(p => (/unit\s*head/i.test(p.judul) ? pilihan && [p.s1, p.s2].some(n => n && !sama(n)) : true) && !pt.some(j => zona(j.area) && zona(j.area) === zona(p.judul))).map(p => p.judul + ': ' + [p.s1 && p.s1 + ' (Shift 1)', p.s2 && p.s2 + ' (Shift 2)'].filter(Boolean).join(', ').toUpperCase());
    K.catatan = [K.catatan].concat(lain, rtp ? [] : a.catatan || []).filter(Boolean).join('. ');
    const uh = P.find(p => /unit\s*head/i.test(p.judul)), tugas = uh ? [[uh.s1], [uh.s2]] : [unik(D.jobs.map(j => j.s1)), unik(D.jobs.map(j => j.s2))], kpd = [].concat.apply([], tugas.map((L, i) => L.filter(Boolean).map(n => n.toUpperCase() + ' (SHIFT ' + (i + 1) + ')')));
    return { K, tanggal: D.tanggal, shift: '1 & 2', shiftLapor: '1 / 2', orang: TtdUI.orang(TD, T && T.gambar, D.jobs.length ? nm(D, D.jobs[0].oleh) : '', kpd.length > 6 ? 'PENGAWAS AREA, LIHAT KOLOM PENGAWAS' : kpd.join(', ')), kanan: rtp ? a.catatan || '' : '', pic: !rtp, lembar,
      plan: { nama: rtp ? 'COAL RTP' : 'BARGING', a, sisa: sisaPakai(a), kotak: rtp ? [['Plan Unit Run', 'Agreed : ' + v('agreed'), 'Plan Daily : ' + v('plan')], ['MP', 'MP Hauling : ' + v('mp'), 'On Site : ' + v('onsite')]] : [] } };
  }
  function unduh(sub, jenis) {
    const D = jenis === 'LPH' ? LSt[sub].data : PS[sub].data, L = jenis === 'LPH', fot = L ? D.jobs.reduce((t, j) => t.concat(j.hasil.reduce((s, x) => s.concat(x.foto.map(f => ({ id: f.id, ket: j.area + ' no. ' + j.no }))), [])), []).concat(D.luar.reduce((s, x) => s.concat(x.foto.map(f => ({ id: f.id, ket: x.area + (sub === 'RTP' && patroli(x.area) ? '' : ', di luar rencana') }))), []), D.laps.reduce((s, l) => s.concat(l.foto.map(f => ({ id: f.id, ket: l.area + ', foto umum' }))), [])) : [];
    const el = openSheet('<h2 class="h-sm">Unduh ' + (L ? 'LPH' : 'PKH') + ' ' + SUB[sub].n + '</h2><p class="cap" style="margin:2px 0 12px">' + fTgl(D.tanggal) + ' · ' + (L ? esc(D.shift) : 'Shift 1 & 2') + '</p><div class="stack">' + (L && !D.kirim.final ? '<p class="cap" style="margin:0">LPH belum dikirim. Dokumennya bertanda DRAF.</p>' : !L && (D.patrol || []).length ? '<p class="cap" style="margin:0">Lembar 1 untuk area hauling, lembar 2 untuk patrol. Kegiatan patrol diambil dari Data Master.</p>' : '') + (fot.length ? '<label class="sw"><input type="checkbox" id="udF" checked><i></i><span>Sertakan ' + fot.length + ' foto</span></label>' : '') + '<div class="grid2"><button class="btn btn-sec btn-lg" data-u="excel">' + ic('table') + ' Excel</button><button class="btn btn-primary btn-lg" data-u="pdf">' + ic('file') + ' PDF</button></div><div class="cap" id="udS" role="status"></div></div>', { label: 'Unduh dokumen' });
    el.onclick = async e => {
      const b = e.target.closest('[data-u]'); if (!b) return; $$('[data-u]', el).forEach(x => { x.disabled = true; }); const st = t => { const s = $('#udS'); if (s) s.textContent = t; };
      try {
        st('Menyiapkan dokumen…');
        if (!L) { const nama = 'PKH-' + sub + '_' + D.tanggal; await loadPkh(); const T = await TtdUI.dok({ sub, tgl: D.tanggal, sidik: D.ttd && D.ttd.sidik }); st('Membuat file…'); await Pkh[b.dataset.u](isiPkh(sub, D, T), nama); closeSheet(); const L0 = TtdUI.pesanLuring(T, D.ttd); toast(nama + (b.dataset.u === 'pdf' ? '.pdf' : '.xlsx') + ' diunduh.' + L0, L0 ? 'warn' : 'ok', 5000); return; }
        await loadSubDok(); const T = await TtdUI.dok({ sub, tgl: D.tanggal, shift: D.shift, lph: true, sidik: D.ttd && D.ttd.sidik }), TA = T && !T.luring ? T.ttd : D.ttd; const K = D.kirim || {}, no = nShift(D.shift), foto = []; let gagal = 0;
        if ($('#udF') && $('#udF').checked) for (let i = 0; i < fot.length; i++) { st('Memuat foto ' + (i + 1) + ' dari ' + fot.length + '…'); try { foto.push({ data: await kecilkan(await fotoCached(fot[i].id)), ket: fot[i].ket }); } catch (x) { gagal++; } }
        const areas = []; D.jobs.forEach(j => { let a = areas.find(x => x.ai === j.ai); if (!a) areas.push(a = { ai: j.ai, area: j.area, km: kmT(j.seg), s1: j.s1, s2: j.s2, k1: j.k1, k2: j.k2, jobs: [] }); a.jobs.push({ no: j.no, atur: AturUI.baris(j.atur), dok: (j.atur || []).map(r => [AturUI.label(r), AturUI.singkat(r)]), kerja: namaKerja(j), st: j.status, status: stL(j.status, j.kode), hasil: j.hasil.length ? j.hasil.map(x => hasilSatu(D, x)).filter(Boolean) : j.manual && j.manual.cat ? [j.manual.cat] : [] }); });
        if (sub === 'RTP') patrolLph(D).forEach(a => { if (a.jobs.length) areas.push({ area: a.area.toUpperCase(), luar: true, km: '', s1: no === 2 ? '' : a.s1, s2: no === 2 ? a.s2 : '', jobs: a.jobs.map(j => ({ no: j.no, atur: AturUI.baris(j.atur), dok: (j.atur || []).map(r => [AturUI.label(r), AturUI.singkat(r)]), kerja: j.kerja, st: j.st, status: stL(j.st, j.kode), hasil: j.hasil.map(x => hasilSatu(D, x)).filter(Boolean) })) }); });
        const LR = luarLph(D); if (LR.length) areas.push({ area: 'DI LUAR RENCANA', luar: true, km: '', s1: '', s2: '', jobs: LR.map((x, i) => ({ no: i + 1, atur: AturUI.baris(x.atur), dok: (x.atur || []).map(r => [AturUI.label(r), AturUI.singkat(r)]), kerja: x.area + ': ' + namaKerja(x), st: x.st, status: stL(x.st, x.kode), hasil: [hasilSatu(D, x)].filter(Boolean) })) });
        const tn = tonase(D), a = D.angka || {}, dibuat = D.jobs.length ? nm(D, D.jobs[0].oleh) : '';
        const dok = { sub, jenis, judul: SUB[sub].n, tanggal: D.tanggal, shift: String(no), set: (App.boot && App.boot.settings) || {}, angka: a, sisa: sisaPakai(a), patrol: sub === 'RTP' ? bacaPatrol(a.patrol) : [], areas, foto, orang: (dibuatA, kepadaA) => TtdUI.orang(TA, T && T.gambar, dibuatA || dibuat, kepadaA), s1: Array.from(new Set(areas.filter(x => !x.luar).map(x => x.s1).filter(Boolean))), s2: Array.from(new Set(areas.filter(x => !x.luar).map(x => x.s2).filter(Boolean))),
          real: sub === 'RTP' ? [['Tonase RTP', a['ton' + no] === '' || a['ton' + no] == null ? '-' : des(a['ton' + no]) + ' ton'], ['Unit run', a['unit' + no] === '' || a['unit' + no] == null ? '-' : des(a['unit' + no])]] : Object.keys(KERJA).filter(k => KERJA[k].u).map(k => [KERJA[k].l, tn[k] ? des(tn[k]) + ' ton' : '-']),
          catatan: D.laps.filter(l => l.ket).map(l => l.area + ': ' + l.ket).concat(K.cat || []).join('\n'), dilaporkan: K.final ? nm(D, K.oleh) : '', waktu: K.final ? fWaktu(K.pada) : '', rev: !K.final ? 'DRAF, BELUM DIKIRIM' : K.beku ? 'REVISI : ' + K.rev : '' };
        st('Membuat file…'); const nama = 'LPH-' + sub + '_' + D.tanggal + '_Shift' + no + (K.final ? '_Rev' + (K.rev || 0) : '_DRAF'); await SubDok[b.dataset.u](dok, nama); closeSheet(); toast(nama + (b.dataset.u === 'pdf' ? '.pdf' : '.xlsx') + ' diunduh.' + (gagal ? ' ' + gagal + ' foto gagal dimuat.' : '') + TtdUI.pesanLuring(T, D.ttd), gagal || TtdUI.pesanLuring(T, D.ttd) ? 'warn' : 'ok', 5000);
      } catch (x) { if (x.code === 'BERUBAH') { closeSheet(); if (L) muatLph(sub); else muatPlan(sub); } st(''); $$('[data-u]', el).forEach(y => { y.disabled = false; }); toast(x.message || 'Dokumen gagal dibuat.', 'err', 6000); console.error(x); }
    };
  }

  return {
    SUB, kini, bilah, bolehSub, dariLineup, idSub, input, plan, lph, mine, detail, perbaiki, mineUpsert: mineUp,
    boot: z => { if (z && z.mine) { LS.set(mineK(), z.mine); segar = Date.now(); } },
    segarkan: () => { if (App.route === 'lph' && kini('lph') !== 'RM') muatLph(kini('lph'), true); },
    _uji: { isiLineup, areaRtp, patrolLph, angka, angkaMinus, sisaPakai, bacaPatrol, tulisPatrol, barisPatrol, labelAngka, durasi, hasilTeks, FS, PS, LSt }
  };
})();
