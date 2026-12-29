/* HARPA V1.6.4 — menu Line Up: susunan pengawas satu hari (hauling, patrol, control room, tugas per shift, Road Maintenance, MPS, Stockpile).
   LineUpUI.page()          = halaman menu: tempel teks WA → periksa → simpan → isi pengawas di PKH
   LineUpUI.hari(tgl, d)    = line up satu tanggal { rm, rows }: yang baru disimpan, dari server (d), atau dari boot
   LineUpUI.saya(tgl, s)    = pos dan tugas pemakai aplikasi; areaSaya() = area untuk form Input RTP
   Teksnya dibaca js/luteks.js. Pengisian ke PKH memakai SubUI.dariLineup dan DopUI.dariLineup (aturan simpan yang sama dengan mengisi manual). */
window.LineUpUI = (() => {
  const T = LuTeks, { bilah, pasangBilah, kosong, salin, Kas } = DopUI.alat;
  const S = { tgl: '', data: null, draf: null, err: '', kode: '', tm: 0, hasil: null, baru: {}, isiPkh: true };
  const boleh = () => (App.rc === 'UH' || App.rc === 'ADM') && (App.rc === 'ADM' || SubUI.bolehSub('RTP') || SubUI.bolehSub('RM'));
  const siap = () => !!(App.boot && App.boot.siap && App.boot.siap.lu);
  const drafK = () => 'ludraf:' + Session.get().user.username, simpanDraf = () => { if (S.draf) LS.set(drafK(), { tgl: S.tgl, draf: S.draf }); else LS.del(drafK()); };
  const nS = s => /2/.test(String(s)) ? 2 : 1, clone = o => JSON.parse(JSON.stringify(o));
  /** Baris Road Maintenance yang shift-nya tidak ditulis mengikuti pilihan "berlaku untuk" (rm: 1, 2, atau 0 = keduanya). */
  const efektif = lu => lu.rows.map(r => r.b === 'RM' && !r.s && lu.rm ? Object.assign({}, r, { s: lu.rm }) : r);

  // ================================================================ dipakai layar lain
  /** Yang dipakai adalah revisi tertinggi: line up bisa diperbarui orang lain dari HP lain setelah disimpan di sini. */
  const hari = (tgl, d) => { const x = [S.baru[tgl], d, App.boot && App.boot.lu && App.boot.lu[tgl]].filter(Boolean).sort((a, b) => b.rev - a.rev)[0]; return x && !x.hapus ? x : null; };
  /** Baris line up milik pemakai aplikasi. Nama yang juga cocok dengan akun lain tidak ditebak. */
  function saya(tgl, shift) {
    const lu = hari(tgl); if (!lu) return []; const u = Session.get().user, N = (App.boot && App.boot.names) || {}, lain = Object.keys(N).filter(k => k !== u.username).map(k => N[k]);
    const s = shift ? nS(shift) : 0; return efektif(lu).filter(r => r.o && (!s || !r.s || r.s === s) && T.samaAkun(u.nama, r.o) && !lain.some(n => T.samaAkun(n, r.o)));
  }
  function areaSaya(tgl, shift, daftar) {
    const L = saya(tgl, shift).filter(r => r.b === 'RTP'), lu = hari(tgl), p = L.find(r => r.j === 'PATROL'), a = L.find(r => r.j === 'AREA');
    if (p) { const n = (/\d+/.exec(p.g) || [])[0], x = n && daftar.find(d => new RegExp('zona\\s*' + n + '\\b', 'i').test(d.area)); if (x) return x.area; }
    if (a) { const x = daftar.find(d => { const q = T.posArea(lu.rows, 'RTP', d.area, d.seg); return q && q.t === a.t && q.km === a.km; }); if (x) return x.area; }
    return '';
  }
  const lvT = r => r.lv ? 'LV ' + r.lv : '';
  /** Satu kalimat untuk form Input: "Upper, LV 015. Tugas: P5M & Validasi (Gel 2), Setting Papan". */
  function kalimatSaya(tgl, shift) {
    const L = saya(tgl, shift), p = L.filter(r => r.j !== 'TUGAS'), t = L.filter(r => r.j === 'TUGAS'); if (!L.length) return '';
    return [p.map(r => T.posNama(Object.assign({}, r, { s: 0 })) + (r.lv ? ', ' + lvT(r) : '')).join('; '), t.length ? 'Tugas: ' + t.map(r => r.t + (r.g ? ' (' + r.g + ')' : '')).join(', ') : ''].filter(Boolean).join('. ') + '.';
  }

  // ================================================================ data
  async function muat() {
    const tgl = S.tgl, no = ++S.tm, k = 'lineup.get' + tgl;
    try { const d = await api('lineup.get', { tanggal: tgl }); if (no !== S.tm) return; Kas.set(k, d); S.data = d; S.err = ''; terima(tgl, d.lu); }
    catch (e) { if (no !== S.tm) return; const d = e.code === 'NET' && (Kas.get(k) || (hari(tgl) && { tanggal: tgl, lu: hari(tgl), hari: [] })); S.data = d ? Object.assign({}, d, { offline: true }) : null; S.err = d ? '' : e.message; S.kode = e.code; }
    if (App.route === 'lineup' && !$('#sheet')) gambar();
  }
  function terima(tgl, lu) {
    const dulu = S.baru[tgl] || (App.boot && App.boot.lu && App.boot.lu[tgl]); S.baru[tgl] = lu ? { rm: lu.rm, rows: lu.rows, rev: lu.rev } : dulu ? { rows: [], rev: dulu.rev + (dulu.hapus ? 0 : .5), hapus: true } : undefined; const b = App.boot; if (!b) return;
    if (tgl >= todayWIB(-1) && tgl <= todayWIB(1)) { b.lu = b.lu || {}; if (lu) b.lu[tgl] = S.baru[tgl]; else delete b.lu[tgl]; LS.set('boot:' + Session.get().user.username, b); }
  }
  function page() {
    if (!S.tgl) { const d = LS.get(drafK()); if (d && d.draf && boleh()) { S.tgl = d.tgl; S.draf = d.draf; } else S.tgl = boleh() ? todayWIB(1) : todayWIB(); }
    gambar(); if (siap()) muat();
  }
  function ganti(t) {
    const lanjut = () => { S.draf = null; simpanDraf(); S.tgl = t; S.data = null; S.err = ''; S.hasil = null; gambar(); muat(); };
    if (S.draf) { confirmSheet('Tinggalkan perubahan?', 'Line up ' + fTgl(S.tgl) + ' belum disimpan dan akan hilang.', 'Tinggalkan', true).then(y => { if (y) lanjut(); else gambar(); }); return; } lanjut();
  }
  const luKini = () => S.draf || (S.data && S.data.lu) || null;
  function drafkan() { if (!S.draf) { const l = S.data && S.data.lu; S.draf = { rm: l ? l.rm : 1, rows: l ? clone(l.rows) : [], teks: l ? l.teks || '' : '', asli: !!l, rev: l ? l.rev : 0, lewat: [] }; } return S.draf; }

  // ================================================================ tampilan
  const kmT = k => k ? 'Km ' + k.split('-').map(x => fNum(+x, x % 1 ? 1 : 0)).join(' – ') : '';
  /** Satu slot = satu kotak di tabel: semua nama di pos, rincian depan (Zona/Gel), dan shift yang sama. */
  const slotR = (g, s, gd) => g.rows.filter(r => r.s === s && (T.DEPAN.test(r.g) ? r.g : '') === gd);
  function sel(gi, g, s, gd, edit, akun, lebar) {
    const R = slotR(g, s, gd), isi = R.filter(r => r.o), wajib = g.j === 'AREA' || g.j === 'PATROL';
    const t = isi.length ? isi.map(r => '<span class="lu-o' + (akun.indexOf(r) >= 0 ? ' saya' : '') + '"><b>' + esc(r.o) + '</b>' + (r.lv || (r.g && !gd) ? '<small class="num">' + esc([r.g && !gd ? r.g : '', lvT(r)].filter(Boolean).join(' · ')) + '</small>' : '') + '</span>').join('') : '<span class="lu-x' + (wajib && (R.length || g.b === 'RTP') ? ' perlu' : '') + '">' + (R.length || wajib ? 'Kosong' : '–') + '</span>';
    return '<td' + (lebar ? ' colspan="2"' : '') + '>' + (edit ? '<button type="button" data-slot="' + gi + '|' + s + '|' + esc(gd) + '" aria-label="Ubah ' + esc(g.t + (gd ? ' ' + gd : '') + (s ? ' Shift ' + s : '')) + '">' + t + '</button>' : t) + '</td>';
  }
  function tabel(lu, K, saring, edit, akun, kepala) {
    let ada = ''; const baris = K.map((g, gi) => {
      if (!saring(g)) return ''; const tanpa = g.rows.some(r => !r.s), gd = g.rows.map(r => T.DEPAN.test(r.g) ? r.g : '').filter((x, i, a) => a.indexOf(x) === i).sort();
      return gd.map((d, i) => '<tr' + (i ? ' class="lu-sub"' : '') + '><th scope="row">' + (i ? '' : esc(g.j === 'AWAS' || g.j === 'UH' || g.j === 'CTRL' || g.j === 'PATROL' ? g.t.replace(/^(CONTROL ROOM|PATROL)$/, x => x[0] + x.slice(1).toLowerCase()) : g.t)) + (d ? '<small>' + esc(d) + '</small>' : g.km ? '<small class="num">' + kmT(g.km) + '</small>' : '') + '</th>' +
        (tanpa && !(g.b === 'RM' && lu.rm) ? sel(gi, g, 0, d, edit, akun, true) : tanpa ? (lu.rm === 1 ? sel(gi, g, 0, d, edit, akun) + '<td><span class="lu-x">–</span></td>' : '<td><span class="lu-x">–</span></td>' + sel(gi, g, 0, d, edit, akun)) : sel(gi, g, 1, d, edit, akun) + sel(gi, g, 2, d, edit, akun)) + '</tr>').join('');
    }).join('');
    ada = baris; return ada ? '<table class="lu"><thead><tr><th>' + kepala + '</th><th>Shift 1</th><th>Shift 2</th></tr></thead><tbody>' + ada + '</tbody></table>' : '';
  }
  function gambar() {
    const D = S.data, lu = luKini(), edit = boleh() && siap() && !(D && D.offline), akun = lu ? sayaRows(lu) : []; let isi;
    if (!siap()) isi = kosong('server', 'Line up belum bisa dipakai', App.rc === 'ADM' ? 'Ikuti petunjuk di atas untuk memperbarui server.' : 'Server belum diperbarui. Beri tahu Admin.');
    else if (!lu && !D) isi = S.err ? kosong('wifioff', 'Line up belum bisa dimuat', esc(S.err), '<button class="btn btn-sec" data-l="ulang">Coba lagi</button>') : '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:180px;margin-top:12px"></div></section>';
    else if (!lu) { const l = D.hari.find(h => h[0] < S.tgl); isi = kosong('users', 'Belum ada line up ' + fTgl(S.tgl), edit ? 'Salin pesan LINE UP dari WhatsApp apa adanya, lalu tekan <b>Tempel teks WA</b>. Tanggalnya dibaca dari teks.' : 'Unit Head atau Admin belum mengisi line up untuk tanggal ini.', edit && l ? '<button class="btn btn-sec" data-l="lalu" data-t="' + l[0] + '">' + ic('repeat') + ' Salin susunan ' + fTgl(l[0]) + '</button>' : ''); }
    else {
      const K = T.kelompok(lu.rows), rmTanpa = lu.rows.some(r => r.b === 'RM' && !r.s), kartu = (j, f, kp, atas) => { const t = tabel(lu, K, f, edit, akun, kp); return t ? '<section class="card lu-k"><div class="card-h"><h2 class="t-md">' + j + '</h2></div>' + (atas || '') + t + '</section>' : ''; };
      const catatan = edit ? T.cek(efektif(lu), { pgw: (App.boot && App.boot.pgw) || [] }).concat(S.draf && S.draf.lewat && S.draf.lewat.length ? [{ t: 'info', m: 'Baris yang tidak dipakai: ' + S.draf.lewat.join('; ') + '.' }] : []) : [];
      const es = r => r.s || (r.b === 'RM' ? lu.rm : 0), n1 = akun.filter(r => es(r) !== 2), n2 = akun.filter(r => es(r) === 2), saku = (j, L) => { const p = L.filter(r => r.j !== 'TUGAS'), t = L.filter(r => r.j === 'TUGAS'); return L.length ? '<div><dt>' + j + '</dt><dd>' + (p.length ? '<b>' + p.map(r => esc(T.posNama(Object.assign({}, r, { s: 0 }))) + (r.lv ? ', <span class="num">' + lvT(r) + '</span>' : '')).join('; ') + '</b>' : '') + (t.length ? '<ul>' + t.map(r => '<li>' + esc(r.t) + (r.g ? ' <small>' + esc(r.g) + '</small>' : '') + '</li>').join('') + '</ul>' : '') + '</dd></div>' : ''; };
      isi = (akun.length && !S.draf ? '<section class="card lu-saku"><h2 class="t-md">Tugas Anda</h2><dl>' + saku('Shift 1', n1) + saku('Shift 2', n2) + '</dl></section>' : '') +
        (catatan.length ? '<section class="card lu-cek"><h2 class="t-md">Perlu dicek</h2><ul>' + catatan.map(c => '<li class="' + c.t + '">' + ic(c.t === 'warn' ? 'alert' : 'eye', 's16') + '<span>' + esc(c.m) + '</span></li>').join('') + '</ul></section>' : '') + (S.hasil ? kartuHasil() : '') +
        '<div class="lu-grid"><div class="stack">' + kartu('Hauling', g => g.b === 'RTP' && g.j !== 'TUGAS', 'Pos') + kartu('Road Maintenance', g => g.b === 'RM', 'Area', rmTanpa && edit ? '<div class="lu-rm"><span class="cap">Shift tidak ditulis di teksnya. Berlaku untuk</span><div class="seg" role="group" aria-label="Shift Road Maintenance">' + [[1, 'Shift 1'], [2, 'Shift 2'], [0, 'Keduanya']].map(x => '<button type="button" data-rm="' + x[0] + '" aria-pressed="' + (lu.rm === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' : '') + kartu('MPS dan Stockpile', g => g.b === 'MPS' || g.b === 'STOCK', 'Pos') + '</div>' +
        '<div class="stack">' + kartu('Tugas per shift', g => g.j === 'TUGAS', 'Tugas') + (S.draf || !edit ? '' : S.hasil ? '' : '<section class="card"><h2 class="t-md">Pengawas di PKH</h2><p class="cap" style="margin:4px 0 12px">Isi nama pengawas di PKH ' + fTgl(S.tgl) + ' dari line up ini. Pos yang kosong tidak menghapus nama yang sudah ada.</p><button class="btn btn-sec" data-l="isi">' + ic('check') + ' Isi pengawas di PKH</button></section>') + '</div></div>';
    }
    const aksi = edit ? '<div class="dp-aksi"><button class="btn btn-primary" data-l="tempel">' + ic('clipboard') + ' Tempel teks WA</button>' + (lu ? '<button class="btn btn-sec" data-l="salin">' + ic('link') + ' Salin teks WA</button>' : '') + '</div>' : lu ? '<div class="dp-aksi"><button class="btn btn-sec" data-l="salin">' + ic('link') + ' Salin teks WA</button></div>' : '';
    const simpan = S.draf ? '<div class="lu-simpan"><label class="sw"><input type="checkbox" id="luPkh"' + (S.isiPkh ? ' checked' : '') + '><i></i><span>Isi juga nama pengawas di PKH yang sudah ada</span></label></div><div class="dp-save"><button class="btn btn-ghost" data-l="batal">Batalkan</button><button class="btn btn-primary btn-lg" data-l="simpan">Simpan line up ' + fTgl(S.tgl) + '</button></div>' : '';
    const lain = !S.draf && D && D.hari && D.hari.length ? '<section class="card"><h2 class="t-md">Line up tersimpan</h2><div class="dp-hari">' + D.hari.slice(0, 14).map(h => '<button type="button" data-buka="' + h[0] + '" aria-pressed="' + (h[0] === S.tgl) + '"><b class="num">' + fTgl(h[0]) + '</b><span>' + h[1] + ' nama terisi</span></button>').join('') + '</div></section>' : '';
    const kaki = !S.draf && lu && D && D.lu ? '<p class="cap lu-kaki">Disimpan ' + esc(nameOf(D.lu.oleh)) + ', ' + fWaktu(D.lu.pada) + (D.lu.rev > 1 ? ', revisi ' + D.lu.rev : '') + (edit ? ' <button class="btn btn-sm btn-ghost" data-l="hapus">' + ic('trash', 's16') + ' Hapus</button>' : '') + '</p>' : '';
    const p = shell('lineup', bilah(S, { cepat: [-1, 0, 1], tanpaShift: true }) + (D && D.offline ? '<div class="banner info">' + ic('wifioff') + '<span>Menampilkan data yang tersimpan di perangkat.</span></div>' : '') + (S.draf ? '<div class="banner warn dp-draf">' + ic('pencil') + '<span><b>Belum disimpan.</b> Ketuk nama atau kotak kosong untuk mengubahnya, lalu simpan.</span></div>' : '') + aksi + isi + kaki + simpan + lain);
    setDeskSub('Susunan pengawas dan tugas per shift'); pasangBilah(p, S, ganti); pasang(p);
  }
  /** Sama dengan saya(), untuk line up yang sedang dibuka (draf belum masuk hari()). */
  function sayaRows(lu) { const u = Session.get().user, N = (App.boot && App.boot.names) || {}, lain = Object.keys(N).filter(k => k !== u.username).map(k => N[k]); return lu.rows.filter(r => r.o && T.samaAkun(u.nama, r.o) && !lain.some(n => T.samaAkun(n, r.o))); }

  function pasang(p) {
    p.onchange = e => { if (e.target.id === 'luPkh') S.isiPkh = e.target.checked; };
    p.onclick = async e => {
      const b = e.target.closest('[data-l],[data-slot],[data-rm],[data-buka],[data-pkh]'); if (!b) return; const D = b.dataset;
      if (D.buka) return ganti(D.buka); if (D.slot != null) return formSlot(D.slot);
      if (D.rm != null) { drafkan().rm = +D.rm; simpanDraf(); gambar(); return; }
      if (D.pkh) { const [sub, sh] = D.pkh.split('|'); if (sub === 'RM') DopUI.buka(S.tgl, sh); go('dop', { sub, tgl: S.tgl }); return; }
      ({ ulang: () => { S.err = ''; gambar(); muat(); }, tempel: () => tempel(), salin: () => { const l = luKini(); salin(l.asli !== false && l.teks ? l.teks : T.tulis(l.rows, S.tgl)); }, simpan: () => kirim(b), isi: () => terapkan(b),
        lalu: async () => { b.disabled = true; try { const d = await api('lineup.get', { tanggal: D.t }); S.draf = { rm: d.lu.rm, rows: clone(d.lu.rows), teks: '', asli: false, rev: 0, lewat: [] }; simpanDraf(); gambar(); toast('Disalin dari ' + fTgl(D.t) + '. Ubah nama dan LV yang berbeda.', 'info', 5000); } catch (x) { b.disabled = false; toast(x.message, 'err'); } },
        batal: async () => { if (await confirmSheet('Batalkan perubahan?', 'Isi yang belum disimpan akan hilang.', 'Batalkan perubahan', true)) { S.draf = null; simpanDraf(); gambar(); } },
        hapus: async () => { if (!(await confirmSheet('Hapus line up ' + fTgl(S.tgl) + '?', 'Nama yang sudah terisi di PKH tidak ikut terhapus.', 'Hapus line up', true))) return; try { const d = await api('lineup.save', { tanggal: S.tgl, rev: S.data.lu.rev, hapus: true }); S.data = d; S.hasil = null; terima(S.tgl, null); Kas.set('lineup.get' + S.tgl, d); toast('Line up dihapus.'); gambar(); } catch (x) { toast(x.message, 'err'); } } })[D.l]();
    };
  }

  // ---------------------------------------------------------------- tempel teks
  function tempel() {
    const el = openSheet('<div class="row between"><h2 class="h-sm">Tempel teks line up</h2><button class="icon-btn" data-t="tutup" aria-label="Tutup">' + ic('x') + '</button></div><p class="cap" style="margin:4px 0 12px">Salin pesan LINE UP dari WhatsApp apa adanya. Emoji, tanda bintang, dan baris kosong tidak masalah. Angka di dalam kurung dibaca sebagai nomor LV.</p>' +
      '<label class="field"><span class="sr">Teks line up</span><textarea class="in dp-teks" id="luT" rows="12" spellcheck="false" autocapitalize="off" placeholder="LINE UP RTP - ' + fTgl(todayWIB(1)) + '…"></textarea></label><div id="luE"></div><div class="row wrap" style="margin-top:12px"><button class="btn btn-sec" data-t="klip">' + ic('clipboard') + ' Tempel</button><button class="btn btn-primary" data-t="baca" style="flex:1">Baca teks</button></div>', { label: 'Tempel teks line up' });
    const ta = $('#luT', el); ta.focus(); // sengaja kosong: teks baru yang ditempel tidak boleh menyambung ke teks lama
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'tutup') return closeSheet();
      if (b.dataset.t === 'klip') { try { ta.value = await navigator.clipboard.readText(); } catch (x) { ta.focus(); ta.select(); toast('Tekan lama di kotak teks, lalu pilih Tempel.', 'info', 4000); } return; }
      const h = T.baca(ta.value); if (!h.rows.some(r => r.o)) { $('#luE', el).innerHTML = '<div class="ferr">Tidak ada nama yang terbaca. Pastikan teksnya memuat judul pos (misalnya Lower) dan baris Shift 1 atau Shift 2.</div>'; return; }
      b.disabled = true; const tgl = h.tanggal || S.tgl, sama = tgl === S.tgl; if (!sama) { S.tgl = tgl; S.data = null; S.hasil = null; }
      const lama = sama && S.data && S.data.lu; S.draf = { rm: lama ? lama.rm : 1, rows: h.rows, teks: ta.value.slice(0, 8000), asli: true, rev: lama ? lama.rev : 0, lewat: h.lewat }; S.tm++; simpanDraf();
      if (!sama) { try { const d = await api('lineup.get', { tanggal: tgl }); S.data = d; if (d.lu) { S.draf.rev = d.lu.rev; S.draf.rm = d.lu.rm; simpanDraf(); } } catch (x) { /* offline: pratinjau tetap tampil, diperiksa lagi saat simpan */ } }
      S.hasil = null; closeSheet(); gambar(); window.scrollTo(0, 0);
      if (!h.tanggal) toast('Tanggal tidak ada di teks. Dipakai ' + fTgl(tgl) + ', ubah di atas bila salah.', 'warn', 6000);
      else if (S.draf.rev) toast('Line up ' + fTgl(tgl) + ' sudah ada. Bila disimpan, isinya diganti dengan teks ini.', 'warn', 6000);
      else if (tgl < todayWIB()) toast('Tanggal di teks ini sudah lewat: ' + fTgl(tgl) + '.', 'warn', 6000);
    });
  }

  // ---------------------------------------------------------------- ubah satu kotak
  function formSlot(k) {
    const [gi, s0, gd] = k.split('|'), s = +s0, lu = luKini(), g = T.kelompok(lu.rows)[+gi], R = slotR(g, s, gd), isi = R.filter(r => r.o), lvS = isi.map(r => r.lv).filter((x, i, a) => a.indexOf(x) === i), satuLv = lvS.length < 2, tugas = g.j === 'TUGAS';
    const el = openSheet('<h2 class="h-sm">' + esc(g.t + (gd ? ' ' + gd : '')) + '</h2><p class="cap" style="margin:2px 0 12px">' + (s ? 'Shift ' + s : 'Shift mengikuti pilihan di atas tabel') + (g.km ? ' · ' + kmT(g.km) : '') + '</p><form class="stack"><label class="field"><span>Nama</span><input class="in" name="o" maxlength="160" autocomplete="off" list="dlLu" value="' + esc(isi.map(r => r.o + (satuLv || !r.lv ? '' : ' (S-' + r.lv + ')') + (r.g && !gd ? ' - ' + r.g : '')).join(', ')) + '"><small class="cap">' + (tugas ? 'Beberapa orang dipisah koma. Posisi ditulis setelah tanda hubung, misalnya Budi - Depan.' : 'Beberapa orang dipisah koma. Kosongkan bila belum ada.') + '</small></label><datalist id="dlLu">' + Array.from(new Set(lu.rows.map(r => r.o).filter(Boolean).concat(((App.boot && App.boot.pgw) || []).map(p => p[0])))).map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
      (tugas ? '' : '<label class="field"><span>No. LV</span><input class="in num" name="lv" maxlength="4" inputmode="numeric" autocomplete="off" value="' + esc(satuLv ? lvS[0] || '' : '') + '" placeholder="' + (satuLv ? '101' : 'Berbeda per orang') + '"></label>') + '<div class="err"></div><button class="btn btn-primary btn-block">Pakai</button></form>', { label: 'Ubah pos' });
    const f = $('form', el); f.onsubmit = e => {
      e.preventDefault(); const L = T.orang(f.o.value).filter(p => p.o), lv = f.lv ? f.lv.value.trim() : ''; if (lv && !/^\d{1,4}$/.test(lv)) { $('.err', el).innerHTML = '<div class="ferr">Nomor LV hanya angka, mis. 101.</div>'; return; }
      const X = drafkan(), G = T.kelompok(X.rows)[+gi], lama = slotR(G, s, gd), dasar = { b: G.b, j: G.j, t: G.t, s, km: G.km }, baru = (L.length ? L : [{ o: '', lv: '', g: '' }]).map(p => Object.assign({}, dasar, { g: gd || p.g, o: p.o.slice(0, 40), lv: p.o ? p.lv || lv : '' }));
      const di = lama.length ? X.rows.indexOf(lama[0]) : X.rows.indexOf(G.rows.filter(r => r.s <= s).pop() || G.rows[0]) + (G.rows.some(r => r.s <= s) ? 1 : 0); X.rows = X.rows.filter(r => lama.indexOf(r) < 0); X.rows.splice(di, 0, ...baru); X.asli = false; // teks WA disusun ulang dari isi tabel
      simpanDraf(); closeSheet(); gambar();
    };
  }

  // ---------------------------------------------------------------- simpan & isi PKH
  async function kirim(btn, paksa) {
    const X = S.draf; if (!X) return; if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan…'; }
    try {
      const d = await api('lineup.save', { tanggal: S.tgl, teks: X.asli && X.teks ? X.teks : T.tulis(X.rows, S.tgl), rm: X.rm, rows: X.rows, rev: X.rev, paksa: !!paksa }, { timeout: 45000 });
      S.data = d; S.draf = null; simpanDraf(); terima(S.tgl, d.lu); Kas.set('lineup.get' + S.tgl, d); S.hasil = null; if (App.route !== 'lineup') return; gambar(); toast('Line up ' + fTgl(S.tgl) + ' tersimpan.', 'ok'); if (S.isiPkh) terapkan();
    } catch (e) {
      if (App.route === 'lineup') gambar();
      if (e.code === 'KONFLIK') { if (await confirmSheet('Line up sudah ada', esc(e.message) + ' Ganti dengan yang ini?', 'Ganti', true)) kirim(null, true); return; }
      toast(e.code === 'NET' ? 'Tidak ada sinyal. Line up tersimpan sebagai draf di perangkat, tekan Simpan lagi saat online.' : e.message, 'err', 6000);
    }
  }
  async function terapkan(btn) {
    const tgl = S.tgl, lu = S.data && S.data.lu; if (!lu) return; if (btn) { btn.disabled = true; btn.textContent = 'Memeriksa PKH…'; }
    const H = [], R = efektif(lu), sR = R.some(r => r.b === 'RM' && r.o) ? [1, 2].filter(s => R.some(r => r.b === 'RM' && r.o && (!r.s || r.s === s))) : [], jalan = async (n, kunci, f) => { let h; try { h = await f(); } catch (e) { h = { st: 'GAGAL', m: e.fields ? e.fields[Object.keys(e.fields)[0]] : e.message }; } if (h.st !== 'IZIN') H.push(Object.assign({ n, kunci }, h)); };
    S.hasil = { jalan: true, H }; gambar();
    if (R.some(r => r.b === 'RTP' && r.o)) await jalan('PKH Hauling RTP', 'RTP|', () => SubUI.dariLineup(tgl, { rows: R }));
    for (const s of sR) await jalan('PKH Road Maintenance Shift ' + s, 'RM|Shift ' + s, () => DopUI.dariLineup(tgl, 'Shift ' + s, { rows: R }));
    if (S.tgl !== tgl) return; S.hasil = { H }; if (App.route === 'lineup' && !$('#sheet')) gambar();
  }
  function kartuHasil() {
    const Z = S.hasil, ST = { ISI: ['p-ok', 'Terisi'], SAMA: ['p-ok', 'Sudah sesuai'], KOSONG: ['p-lock', 'Belum dibuat'], KUNCI: ['p-lock', 'Terkunci'], GAGAL: ['p-err', 'Gagal'] };
    return '<section class="card lu-hasil"><h2 class="t-md">Pengawas di PKH ' + fTgl(S.tgl) + '</h2>' + (Z.jalan ? '<div class="sk" style="height:56px;margin-top:12px"></div>' : '<ul class="at-list">' + Z.H.map(h => '<li><div class="at-main"><h3>' + h.n + ' <span class="pill ' + ST[h.st][0] + '">' + ST[h.st][1] + '</span></h3>' +
      (h.st === 'KOSONG' ? '<p class="cap">Saat PKH-nya dibuat, nama pengawas diambil dari line up ini.</p>' : h.st === 'KUNCI' ? '<p class="cap">LPH-nya sudah dikirim, jadi tidak diubah.</p>' : h.st === 'GAGAL' ? '<p class="ferr">' + esc(h.m) + '</p>' : '') +
      (h.beda && h.beda.length ? '<ul class="lu-beda">' + h.beda.map(x => '<li><span>' + esc(x.apa) + '</span> ' + (x.dari ? '<s>' + esc(x.dari) + '</s> ' : '') + '<b>' + esc(x.ke) + '</b></li>').join('') + '</ul>' : '') + (h.tak && h.tak.length ? '<p class="cap">Tidak ada pasangannya di PKH: ' + esc(h.tak.join(', ')) + '.</p>' : '') + '</div><button class="btn btn-sm btn-sec" data-pkh="' + h.kunci + '">' + (h.st === 'KOSONG' ? 'Buat PKH' : 'Buka') + '</button></li>').join('') + '</ul>') + '</section>';
  }
  /** Pita di layar rencana bila namanya berbeda dari line up. */
  const pita = (tgl, beda, attr) => '<div class="banner info dp-rutin lu-pita">' + ic('users') + '<span><b>Berbeda dari line up ' + fTgl(tgl) + '.</b> ' + esc(beda.slice(0, 3).map(b => b.apa + ': ' + b.ke).join('; ')) + (beda.length > 3 ? '; dan ' + (beda.length - 3) + ' lainnya' : '') + '.</span><button class="btn btn-sm btn-sec" ' + attr + '>Isi dari line up</button></div>';

  /** Line up tanggal lama yang ikut terbaca bersama rencananya (laporan susulan). */
  const ingat = (tgl, lu) => { if (lu && !(S.baru[tgl] && S.baru[tgl].rev >= lu.rev)) S.baru[tgl] = { rm: lu.rm, rows: lu.rows, rev: lu.rev }; };
  return { page, hari, saya, ingat, areaSaya, kalimatSaya, efektif, pita, siap, _S: S };
})();
