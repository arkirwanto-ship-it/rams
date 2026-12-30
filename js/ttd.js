/* HARPA V1.6.7 — Dibuat oleh, Kepada, dan tanda tangan di PKH dan LPH.
   TtdUI.kartu(k) / pasang(el, k, ganti) = kartu di halaman Daily Operation Plan: memilih kedua nama, melihat statusnya, dan tombol Setujui
   TtdUI.awal(info)          = nama untuk rencana baru: yang sudah tersimpan, atau yang dipakai terakhir
   TtdUI.dok(k)              = tanda tangan yang sah untuk satu dokumen, diambil dari server saat tombol unduh ditekan
   TtdUI.orang(T, G, a, b)   = isi baris DIBUAT OLEH dan KEPADA untuk js/pkh.js, js/dokumen.js, js/subdok.js
   TtdUI.tab()               = tab Tanda Tangan di menu Kompetensi & Peraturan; TtdUI.form(o) = gambar atau unggah tanda tangan
   Tanda tangan hanya tercetak setelah pemilik namanya menyetujui PKH itu dari akunnya sendiri. Gambarnya tidak disimpan di perangkat. */
window.TtdUI = (() => {
  const siap = () => !!(App.boot && App.boot.siap && App.boot.siap.ttd && App.boot.ttd), saya = () => Session.get().user.username;
  const orangP = () => (siap() && App.boot.ttd.orang) || [], PR = { SH: 'Section Head', UH: 'Unit Head' }, SUBN = { RTP: 'RTP', RM: 'Road Maintenance', PORT: 'Port' };
  const jabatan = p => PR[p.r] + (p.r === 'UH' && p.sub.length ? ' ' + p.sub.map(s => SUBN[s] || s).join(', ') : '');
  const BARIS = [['pembuat', 'Dibuat oleh'], ['penerima', 'Kepada']];
  const simpanBoot = () => LS.set('boot:' + saya(), App.boot);

  // ================================================================ kartu di halaman rencana
  const awal = info => ({ pembuat: (info && (info.pembuat ? info.pembuat.u : (info.saran || {}).pembuat)) || '', penerima: (info && (info.penerima ? info.penerima.u : (info.saran || {}).penerima)) || '' });
  const adaSetuju = i => !!i && BARIS.some(b => i[b[0]] && i[b[0]].ok);
  /** k: { sub, tgl, shift, info (dari server), draf ({ pembuat, penerima } bila rencana sedang diubah), edit, kunci, offline } */
  function kartu(k) {
    if (!siap() || (!k.info && !k.draf)) return ''; const i = k.info || {}, bisa = k.edit && !k.kunci && !k.offline, pakai = k.draf || { pembuat: i.pembuat ? i.pembuat.u : '', penerima: i.penerima ? i.penerima.u : '' }, P = orangP();
    if (!bisa && !i.pembuat && !i.penerima) return '';
    const opsi = v => '<option value="">Pilih nama</option>' + P.concat(v && !P.some(p => p.u === v) ? [{ u: v, n: nameOf(v), r: '', sub: [] }] : []).map(p => '<option value="' + esc(p.u) + '"' + (p.u === v ? ' selected' : '') + '>' + esc(p.n) + (p.r ? ' · ' + jabatan(p) : '') + '</option>').join('');
    const st = (x, u) => k.draf ? '' : !u || !x ? '<span class="cap">Kolomnya tercetak kosong</span>' : x.ok ? '<span class="pill p-ok">' + ic('check', 's16') + ' Disetujui ' + fJamTgl(x.pada) + '</span>' : x.ubah ? '<span class="pill p-warn">Rencana berubah, perlu disetujui lagi</span>' : '<span class="pill p-lock">Menunggu persetujuan</span>' + (x.punya ? '' : '<span class="cap">Belum punya tanda tangan</span>');
    const S = BARIS.map(b => i[b[0]]).filter(x => x && x.u === saya()), perlu = !k.draf && !k.offline && S.some(x => !x.ok), sudah = !k.draf && !k.offline && S.length && !perlu;
    return '<section class="card tt-kartu"><div class="card-h"><h2 class="t-md">Tanda tangan PKH</h2></div><div class="tt-dua">' + BARIS.map(b => '<div class="tt-org">' + (bisa ? '<label class="field"><span>' + b[1] + '</span><select class="in" data-tt="' + b[0] + '">' + opsi(pakai[b[0]]) + '</select></label>' : '<p class="cap" style="margin:0">' + b[1] + '</p><b>' + esc(i[b[0]] ? i[b[0]].n : '-') + '</b>') + '<div class="tt-st">' + st(i[b[0]], pakai[b[0]]) + '</div></div>').join('') + '</div>' +
      (k.draf && adaSetuju(i) ? '<p class="cap tt-ket">Rencana ini sudah disetujui. Bila perubahannya disimpan, persetujuannya perlu diminta lagi.</p>' : perlu ? '<div class="tt-aksi"><p>PKH ini memuat nama Anda. Setelah disetujui, tanda tangan Anda tercetak di PKH dan LPH-nya.</p><button class="btn btn-primary" data-setuju>' + ic('check') + ' Setujui PKH ini</button></div>' : sudah ? '<div class="tt-aksi"><p>Anda sudah menyetujui PKH ini.</p><button class="btn btn-ghost btn-sm" data-batal>Batalkan persetujuan</button></div>' : bisa && !k.draf ? '<p class="cap tt-ket">Tanda tangan tercetak setelah orangnya menekan Setujui di akunnya. Mengubah rencana atau nama membatalkan persetujuan.</p>' : '') + '</section>';
  }
  /** ganti(info baru | null, { pembuat, penerima }): null = hanya pilihan di draf yang berubah. */
  function pasang(page, k, ganti) {
    const el = $('.tt-kartu', page); if (!el) return; const kunci = { sub: k.sub, tanggal: k.tgl, shift: k.shift || '' };
    $$('[data-tt]', el).forEach(s => s.addEventListener('change', async e => {
      e.stopPropagation(); const v = {}; $$('[data-tt]', el).forEach(x => { v[x.dataset.tt] = x.value; }); if (k.draf) { ganti(null, v); return; }
      $$('select', el).forEach(x => { x.disabled = true; });
      try { ganti(await api('ttd.pilih', Object.assign({}, kunci, v), { timeout: 45000 }), v); toast('Nama di PKH tersimpan.', 'ok'); } catch (x) { ganti(k.info, null); toast(x.message, 'err', 6000); }
    }));
    const setuju = async (b, batal) => {
      if (!batal && !App.boot.ttd.punya) { form({ u: saya(), n: nameOf(saya()), sesudah: () => setuju(null, false) }); return; }
      if (b) { b.disabled = true; b.textContent = batal ? 'Membatalkan…' : 'Menyetujui…'; }
      try { const r = await api('ttd.setuju', Object.assign({ sidik: k.info.sidik, batal }, kunci), { timeout: 45000 }); App.boot.ttd.antre = r.antre; simpanBoot(); Alerts.render(); ganti(r.ttd, null); toast(batal ? 'Persetujuan dibatalkan.' : 'PKH disetujui. Tanda tangan Anda ikut tercetak.', 'ok', 5000); }
      catch (x) { if (x.code === 'TTD_KOSONG') { App.boot.ttd.punya = false; simpanBoot(); ganti(k.info, null); form({ u: saya(), n: nameOf(saya()), sesudah: () => setuju(null, false) }); return; } ganti(x.code === 'KONFLIK' ? 'MUAT' : k.info, null); toast(x.message, 'err', 7000); }
    };
    const a = $('[data-setuju]', el), z = $('[data-batal]', el); if (a) a.onclick = e => { e.stopPropagation(); setuju(a, false); }; if (z) z.onclick = e => { e.stopPropagation(); setuju(z, true); };
  }
  const antre = () => (siap() && App.boot.ttd.antre) || [];

  // ================================================================ dokumen
  /** k: { sub, tgl, shift, lph, sidik (isi rencana yang sedang tampil) } → { ttd, area, gambar }, null bila server belum punya, { luring } bila tanpa sinyal. */
  async function dok(k) {
    if (!siap()) return null;
    let r; try { r = await api('ttd.dok', { sub: k.sub, tanggal: k.tgl, shift: k.shift || '', lph: !!k.lph }, { timeout: 45000 }); } catch (e) { if (e.code === 'NET') return { luring: true, ttd: null, area: {}, gambar: {} }; throw e; }
    if (k.sidik && r.ttd && r.ttd.sidik && r.ttd.sidik !== k.sidik) { const e = new Error('Rencana ini baru saja diubah orang lain. Isinya dimuat ulang; periksa, lalu unduh lagi.'); e.code = 'BERUBAH'; throw e; } // tanda tangan untuk isi baru tidak boleh menempel di isi lama
    return r;
  }
  /** Dua baris kaki dokumen: { l: label, n: nama, t: { d, w, h } | null, pada }. Rencana yang dibuat sebelum V1.6.7 tidak punya pilihan nama: memakai a dan b seperti dulu. */
  function orang(T, G, a, b) {
    const ada = !!T && !!(T.pembuat || T.penerima), x = p => { const o = T[p]; return o ? { n: o.n, t: (o.id && G && G[o.id]) || null, pada: o.id ? o.pada : 0 } : { n: '', t: null, pada: 0 }; };
    return [['DIBUAT OLEH', 'pembuat', a], ['KEPADA', 'penerima', b]].map(r => Object.assign({ l: r[0] }, ada ? x(r[1]) : { n: r[2] || '', t: null, pada: 0 })).map(o => Object.assign(o, { n: String(o.n || '').toUpperCase() }));
  }
  /** Tanpa sinyal gambarnya tidak bisa diambil; hanya disebut bila memang ada yang sudah disetujui. */
  const pesanLuring = (r, T) => r && r.luring && T && BARIS.some(b => T[b[0]] && T[b[0]].id) ? ' Tanda tangan tidak ikut karena tidak ada sinyal.' : '';

  // ================================================================ gambar tanda tangan
  const LB = 900, TG = 340, MAKS = 44000;
  const kanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  /** Foto di kertas putih → tinta saja, tanpa latar. Latarnya ditaksir per bagian gambar supaya bayangan tangan atau lampu tidak ikut terbaca sebagai tinta. */
  function tinta(im) {
    const s = Math.min(1, 1000 / Math.max(im.width, im.height)), c = kanvas(im.width * s, im.height * s), x = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H);
    const D = x.getImageData(0, 0, W, H), p = D.data, n = W * H, L = new Float32Array(n), S = new Float64Array((W + 1) * (H + 1)); for (let i = 0; i < n; i++) L[i] = .3 * p[i * 4] + .59 * p[i * 4 + 1] + .11 * p[i * 4 + 2];
    for (let j = 0; j < H; j++) { let b = 0; for (let i = 0; i < W; i++) { b += L[j * W + i]; S[(j + 1) * (W + 1) + i + 1] = S[j * (W + 1) + i + 1] + b; } }
    const R = Math.max(12, Math.round(Math.max(W, H) / 14)), A = new Float32Array(n); let gelap = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const a = Math.max(0, i - R), b = Math.min(W, i + R + 1), q = Math.max(0, j - R), r = Math.min(H, j + R + 1), m = (S[r * (W + 1) + b] - S[q * (W + 1) + b] - S[r * (W + 1) + a] + S[q * (W + 1) + a]) / ((b - a) * (r - q)), k = j * W + i;
      const v = (m * .87 - L[k]) / (m * .3 + 1); A[k] = v <= 0 ? 0 : v > 1 ? 1 : v; if (A[k] > .35) gelap++;
    }
    if (gelap > n * .3) throw new Error('Fotonya terlalu gelap atau latarnya bukan kertas polos. Foto lagi di tempat yang terang.');
    // bintik kertas dan debu dibuang: gumpalan yang jauh lebih kecil dari goresan terbesar
    const G = new Int32Array(n), luas = [0], tumpuk = new Int32Array(n); let id = 0;
    for (let k0 = 0; k0 < n; k0++) { if (A[k0] <= .2 || G[k0]) continue; id++; let t = 0, c1 = 0; tumpuk[t++] = k0; G[k0] = id; while (t) { const k = tumpuk[--t], i = k % W; c1++; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, kk = k + dj * W + di; if (ii < 0 || ii >= W || kk < 0 || kk >= n || G[kk] || A[kk] <= .2) continue; G[kk] = id; tumpuk[t++] = kk; } } luas.push(c1); }
    const besar = Math.max.apply(null, luas), min = Math.max(14, besar * .012); if (besar < 60) throw new Error('Tanda tangannya tidak terbaca. Foto lebih dekat, tinta hitam atau biru di kertas putih.');
    let w = [0, 0, 0], q = 0; for (let k = 0; k < n; k++) if (G[k] && luas[G[k]] >= min && A[k] > .6) { w[0] += p[k * 4]; w[1] += p[k * 4 + 1]; w[2] += p[k * 4 + 2]; q++; }
    w = q ? w.map(v => Math.round(v / q * .75)) : [16, 24, 48]; for (let k = 0; k < n; k++) { const y = G[k] && luas[G[k]] >= min ? A[k] : 0; p[k * 4] = w[0]; p[k * 4 + 1] = w[1]; p[k * 4 + 2] = w[2]; p[k * 4 + 3] = Math.round(Math.min(1, y * 1.6) * 15) * 17; }
    x.putImageData(D, 0, 0); return potong(c);
  }
  /** Buang tepi kosong. null = tidak ada isinya. */
  function potong(c) {
    const W = c.width, H = c.height, p = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data; let a = W, b = -1, q = H, r = -1; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (p[(j * W + i) * 4 + 3] > 40) { if (i < a) a = i; if (i > b) b = i; if (j < q) q = j; if (j > r) r = j; }
    if (b < 0) return null; const m = 4, x = Math.max(0, a - m), y = Math.max(0, q - m), w = Math.min(W, b + m + 1) - x, h = Math.min(H, r + m + 1) - y, o = kanvas(w, h); o.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h); return o;
  }
  /** Kanvas → { img, w, h } yang muat di satu sel sheet. */
  function kemas(c) { let s = Math.min(1, 520 / c.width, 240 / c.height), o, u; for (let i = 0; i < 12; i++) { o = kanvas(c.width * s, c.height * s); const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); u = o.toDataURL('image/png'); if (u.length < MAKS) return { img: u, w: o.width, h: o.height }; s *= .82; } throw new Error('Gambarnya terlalu besar. Coba foto yang lebih sederhana.'); }
  const muatFoto = f => new Promise((r, j) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); r(i); }; i.onerror = () => { URL.revokeObjectURL(u); j(new Error('Berkas ini tidak bisa dibuka sebagai gambar. Pakai JPG atau PNG.')); }; i.src = u; });

  /** o: { u: username, n: nama, sesudah: dipanggil setelah tersimpan } */
  function form(o) {
    const sendiri = o.u === saya();
    const el = openSheet('<div class="row between"><h2 class="h-sm">Tanda tangan ' + (sendiri ? 'Anda' : esc(o.n)) + '</h2><button class="icon-btn" data-x aria-label="Tutup">' + ic('x') + '</button></div><p class="cap" style="margin:4px 0 12px">Gambar dengan jari, atau unggah foto tanda tangan di kertas putih polos.' + (sendiri ? '' : ' Pemiliknya tetap harus menyetujui setiap PKH dari akunnya sendiri.') + '</p>' +
      '<div class="tt-pad"><canvas width="' + LB + '" height="' + TG + '" aria-label="Bidang tanda tangan"></canvas><span data-kosong>Tanda tangan di sini</span></div><div class="tt-alat"><label class="btn btn-sec btn-sm">' + ic('camera', 's16') + ' Unggah foto<input type="file" accept="image/*" hidden></label><button class="btn btn-sec btn-sm" data-putar hidden>' + ic('repeat', 's16') + ' Putar</button><button class="btn btn-ghost btn-sm" data-bersih>Bersihkan</button></div><div class="err"></div><button class="btn btn-primary btn-block" data-simpan disabled>Simpan tanda tangan</button>', { label: 'Tanda tangan', sticky: true });
    const c = $('canvas', el), x = c.getContext('2d'), sm = $('[data-simpan]', el), er = m => { $('.err', el).innerHTML = m ? '<div class="ferr">' + esc(m) + '</div>' : ''; }; let G = [], kini = null, foto = null;
    const tanda = () => { const isi = !!foto || G.length > 0; $('[data-kosong]', el).hidden = isi; sm.disabled = !isi; $('[data-putar]', el).hidden = !foto; };
    const goresan = (t, L) => { t.strokeStyle = t.fillStyle = '#10264A'; t.lineWidth = 7; t.lineCap = t.lineJoin = 'round'; L.forEach(g => { t.beginPath(); if (g.length < 2) { t.arc(g[0][0], g[0][1], 4, 0, 7); t.fill(); return; } t.moveTo(g[0][0], g[0][1]); for (let i = 1; i < g.length - 1; i++) t.quadraticCurveTo(g[i][0], g[i][1], (g[i][0] + g[i + 1][0]) / 2, (g[i][1] + g[i + 1][1]) / 2); t.lineTo(g[g.length - 1][0], g[g.length - 1][1]); t.stroke(); }); };
    const lukis = () => { x.clearRect(0, 0, LB, TG); if (foto) { const s = Math.min((LB - 40) / foto.width, (TG - 30) / foto.height), w = foto.width * s, h = foto.height * s; x.drawImage(foto, (LB - w) / 2, (TG - h) / 2, w, h); } else goresan(x, G); tanda(); };
    const titik = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * LB / b.width, (e.clientY - b.top) * TG / b.height]; };
    c.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); er(''); foto = null; try { c.setPointerCapture(e.pointerId); } catch (z) { /* pointer sudah lepas */ } kini = [titik(e)]; G.push(kini); lukis(); });
    c.addEventListener('pointermove', e => { if (!kini) return; (e.getCoalescedEvents ? e.getCoalescedEvents() : []).concat(e).forEach(z => { const t = titik(z), a = kini[kini.length - 1]; if (Math.hypot(t[0] - a[0], t[1] - a[1]) > 2.5) kini.push(t); }); lukis(); });
    ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, () => { kini = null; }));
    $('input[type=file]', el).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; er(''); try { const t = tinta(await muatFoto(f)); if (!t) throw new Error('Tanda tangannya tidak terbaca. Foto lebih dekat, tinta hitam atau biru di kertas putih.'); foto = t; G = []; lukis(); } catch (z) { er(z.message); } };
    $('[data-putar]', el).onclick = () => { const r = kanvas(foto.height, foto.width), t = r.getContext('2d'); t.translate(r.width, 0); t.rotate(Math.PI / 2); t.drawImage(foto, 0, 0); foto = r; lukis(); };
    $('[data-bersih]', el).onclick = () => { G = []; foto = null; er(''); lukis(); }; $('[data-x]', el).onclick = () => closeSheet();
    sm.onclick = async () => {
      sm.disabled = true; sm.textContent = 'Menyimpan…';
      try {
        let s = foto; if (!s) { const k = kanvas(LB, TG); goresan(k.getContext('2d'), G); s = potong(k); if (!s || s.width < 60) throw new Error('Tanda tangannya terlalu kecil. Gambar lebih besar.'); }
        const d = await api('ttd.simpan', Object.assign({ username: o.u }, kemas(s)), { timeout: 45000 }); TB.data = d; if (sendiri && App.boot.ttd) { App.boot.ttd.punya = true; simpanBoot(); } closeSheet(); toast('Tanda tangan ' + (sendiri ? 'Anda' : o.n) + ' tersimpan.', 'ok'); if (TB.gambar) TB.gambar(); if (o.sesudah) o.sesudah();
      } catch (z) { sm.disabled = false; sm.textContent = 'Simpan tanda tangan'; er(z.message); }
    };
    tanda();
  }

  // ================================================================ tab Tanda Tangan (menu Kompetensi & Peraturan)
  const TB = { data: null, err: '', gambar: null, jalan: false };
  function tab(gambar) {
    TB.gambar = () => { if (App.route === 'aturan' && !$('#sheet')) gambar(); }; if (!TB.data && !TB.err && !TB.jalan) { TB.jalan = true; api('ttd.list', {}).then(d => { TB.data = d; }, e => { TB.err = e.message; }).then(() => { TB.jalan = false; TB.gambar(); }); }
    if (TB.err) return '<section class="card"><div class="empty">' + ic('wifioff') + '<h3>Belum bisa dibuka</h3><p class="b-md">' + esc(TB.err) + '</p><button class="btn btn-sec" data-tulang>Coba lagi</button></div></section>';
    if (!TB.data) return '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:140px;margin-top:12px"></div></section>';
    const L = TB.data.orang, n = L.filter(p => p.ada).length;
    return '<section class="card"><div class="card-h"><h2 class="t-md">Section Head dan Unit Head <span class="num at-n">' + n + ' dari ' + L.length + '</span></h2></div><p class="cap" style="margin:0">Tercetak di kolom paraf PKH dan LPH setelah pemiliknya menyetujui PKH itu. Gambarnya hanya terlihat oleh pemiliknya dan Admin.</p>' +
      (L.length ? '<ul class="at-list tt-daftar">' + L.map(p => '<li><div class="tt-gbr' + (p.ada ? '' : ' kosong') + '">' + (p.img ? '<img src="' + esc(p.img.d) + '" alt="Tanda tangan ' + esc(p.n) + '">' : p.ada ? ic('lock') : '<span>Belum ada</span>') + '</div><div class="at-main"><h3>' + esc(p.n) + (p.u === saya() ? ' <span class="cap">(Anda)</span>' : '') + '</h3><p>' + esc(jabatan(p)) + '</p><p class="cap">' + (p.ada ? 'Disimpan ' + fTglJam(p.pada) + (p.oleh && p.oleh !== p.n ? ' oleh ' + esc(p.oleh) : '') : 'Kolom paraf tercetak kosong') + '</p></div>' + (p.boleh ? '<div class="tt-tbl"><button class="btn btn-sm ' + (p.ada ? 'btn-sec' : 'btn-primary') + '" data-tisi="' + esc(p.u) + '" aria-label="' + (p.ada ? 'Ganti' : 'Isi') + ' tanda tangan ' + esc(p.n) + '">' + (p.ada ? 'Ganti' : 'Isi') + '</button>' + (p.ada ? '<button class="icon-btn" data-thapus="' + esc(p.u) + '" aria-label="Hapus tanda tangan ' + esc(p.n) + '">' + ic('trash') + '</button>' : '') + '</div>' : '') + '</li>').join('') + '</ul>' : '<p class="b-md muted" style="margin:8px 0 0">Belum ada akun Section Head atau Unit Head yang aktif.</p>') + '</section>';
  }
  const fTglJam = ms => { const t = new Date(ms + 7 * 3600e3).toISOString(); return fTgl(t.slice(0, 10)) + ' ' + t.slice(11, 16); };
  /** Klik di dalam tab → true bila ditangani. */
  function klik(d) {
    if ('tulang' in d) { TB.err = ''; TB.gambar(); return true; }
    const p = TB.data && TB.data.orang.find(x => x.u === (d.tisi || d.thapus)); if (!p) return false;
    if (d.tisi) form({ u: p.u, n: p.n });
    else confirmSheet('Hapus tanda tangan ' + p.n + '?', 'PKH yang sudah disetujui tetap memuatnya. PKH berikutnya baru bisa disetujui setelah tanda tangannya diisi lagi.', 'Hapus', true).then(async y => { if (!y) return; try { TB.data = await api('ttd.hapus', { username: p.u }); if (p.u === saya() && App.boot.ttd) { App.boot.ttd.punya = false; simpanBoot(); } toast('Tanda tangan dihapus.', 'ok'); TB.gambar(); } catch (e) { toast(e.message, 'err'); } });
    return true;
  }
  return { siap, kartu, pasang, awal, antre, dok, orang, pesanLuring, form, tab, klik, muatUlang: () => { TB.data = null; TB.err = ''; }, _uji: { tinta, potong, kemas, TB } };
})();
