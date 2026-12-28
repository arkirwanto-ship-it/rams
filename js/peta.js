/* HARPA (dulu RAMS) V1.5.2 — peta.js: peta rute Tuhup–CHPP di dalam bingkai (geser, zoom) + ikon unit dari rencana kerja hari ini.
   Peta.pasang(el, kunci, opt)  membuat atau memperbarui peta di dalam el. kunci: 'km' (Historical Maintenance) | 'sta' (Input);
     posisi & zoom terakhir diingat per kunci. opt: { mark: [sta1, sta2], markTeks, heat: [79 angka], area, tgl, onKm(km) }
   Peta.ulang()                 menggambar ulang semua peta yang sedang tampil (rencana atau data berubah).
   Garis jalan diperbesar bersama peta, tetapi tebal garis, huruf, dan ikon tetap seukuran layar; makin dekat, makin banyak patok & nama. */
window.Peta = (function () {
  'use strict';
  const S_MAKS = .3;            // paling dekat: 0,3 px per meter (100 m = 30 px)
  const GABUNG_M = 2000;        // rentang rencana yang berjarak < 2 km dianggap satu lokasi kerja
  const LIHAT = {}, hidup = new Set();
  const n1 = x => (Math.round(x * 10) / 10);
  const jepit = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------------------------------------------------------------- rencana hari ini → titik unit
  const GAMBAR = { 'Grader': 'grader', 'Excavator': 'excavator', 'Backhoe Loader': 'backhoe' };
  /** Hari kerja yang sedang berjalan: sebelum pukul 06.00 masih shift malam hari sebelumnya (sama dengan form Input). */
  const hariKerja = () => shiftMalamNow() ? todayWIB(-1) : todayWIB();
  function tipeNo(u) {
    const k = unitKey(u), t = tipeUnit(u) || tipeUnit(k) || '', cari = /backhoe|\bBHL\b/i.test(t) ? 'Backhoe Loader' : /e[xk]\w*avator/i.test(t) ? 'Excavator' : /grader/i.test(t) ? 'Grader' : t;
    if (cari) return cari; // tipe dari Master; bila unitnya tidak ada di Master, dibaca dari awalan nomornya
    return /^(EX|PC)[\s.-]*\d/.test(k) ? 'Excavator' : /^(BL|BHL|JCB)[\s.-]*\d/.test(k) ? 'Backhoe Loader' : /^GD[\s.-]*\d/.test(k) ? 'Grader' : '';
  }
  /** Lokasi satu pekerjaan → [{ a, b, kira }]. Rentang yang berdekatan digabung; area tanpa STA memakai posisi perkiraan. */
  function lokasiJob(j) {
    const seg = (j.seg || []).map(s => [Math.min(s[0], s[1]), Math.max(s[0], s[1])]).sort((p, q) => p[0] - q[0]), out = [];
    seg.forEach(s => { const l = out[out.length - 1]; if (l && s[0] - l.b < GABUNG_M) l.b = Math.max(l.b, s[1]); else out.push({ a: s[0], b: s[1] }); });
    if (!out.length) String(j.lokasi || '').split(/,|&/).forEach(x => { const st = staArea(x.trim()); if (st != null) out.push({ a: st, b: st, kira: true }); });
    return out;
  }
  /**
   * V1.5.4 — ikon mengikuti UNIT di rencana, apa pun kategorinya: GD → grader, EX/PC → excavator, BL/BHL → backhoe loader (beberapa tipe = beberapa ikon).
   * Kategori hanya dipakai bila rencananya tidak menyebut satu pun tipe itu: Grading & Compacting / Resheeting Gravel → grader, kategori lain → tanpa ikon.
   */
  function rencana() {
    const tgl = hariKerja(), b = App.boot && App.boot.dop, rows = ((b && b.rows) || []).filter(r => r.tgl === tgl && r.jenis === 'KERJA'); // tanpa papan waterfill & pekerjaan rutin
    const o = { tgl, n: rows.length, titik: [], tampil: 0, tanpaSta: 0, tanpaUnit: 0, ada: !!b };
    rows.forEach(j => {
      const jalan = /grading|resheeting/i.test(j.kategori + ' ' + mLabel('KATEGORI', j.kategori));
      const jenis = Object.keys(GAMBAR).map(t => [t, j.unit.filter(u => tipeNo(u) === t)]).filter(x => x[1].length); if (!jenis.length && jalan) jenis.push(['Grader', []]);
      if (!jenis.length) { o.tanpaUnit++; return; }
      const L = lokasiJob(j); if (!L.length) { o.tanpaSta++; return; }
      o.tampil++;
      jenis.forEach(x => L.forEach((l, i) => o.titik.push({ id: j.id + x[0][0] + i, j, tipe: x[0], unit: x[1].length ? x[1] : j.unit, a: l.a, b: l.b, kira: l.kira })));
    });
    o.titik.sort((p, q) => p.a - q.a);
    return o;
  }
  /** Ambil rencana hari ini terbaru dari server (paling sering semenit sekali), agar peta mengikuti perubahan Unit Head. */
  let segarT = 0;
  async function segarkan() {
    if (!App.boot || !App.boot.dop || navigator.onLine === false || Date.now() - segarT < 60000) return;
    segarT = Date.now();
    try {
      const tgl = hariKerja(), r = await api('dop.get', { tanggal: tgl, shift: '' }), b = App.boot && App.boot.dop; if (!b) return;
      if (JSON.stringify(b.rows.filter(x => x.tgl === tgl)) === JSON.stringify(r.rows)) return;
      b.rows = b.rows.filter(x => x.tgl !== tgl).concat(r.rows); const s = Session.get(); if (s) LS.set('boot:' + s.user.username, App.boot);
      ulang();
    } catch (e) { /* offline atau server sibuk: rencana yang tersimpan tetap dipakai */ }
  }
  setInterval(() => { bersih(); if (hidup.size && document.visibilityState === 'visible') segarkan(); }, 120000);
  function bersih() { hidup.forEach(p => { if (!p.el.isConnected) { p.lepas(); hidup.delete(p); } }); }

  // halaman yang sedang digulir dengan roda mouse tidak boleh "tersangkut" di peta
  let gulirT = 0; document.addEventListener('scroll', () => { gulirT = Date.now(); }, { capture: true, passive: true });
  const halus = () => !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /** Lebar tulisan di peta (px), diukur dengan huruf yang benar-benar dipakai. */
  const _lebar = {}, _cx = document.createElement('canvas').getContext('2d');
  function lebarTeks(t, cls) {
    const f = cls === 'pt-sel' ? '800 12px' : cls === 'rm-zl' ? '700 11px' : cls === 'pt-m' ? '600 10px' : '600 11px', k = f + t; if (_lebar[k]) return _lebar[k];
    const siap = !document.fonts || document.fonts.status === 'loaded'; _cx.font = f + ' Inter, sans-serif'; const w = _cx.measureText(t).width + (cls === 'rm-zl' ? t.length * .5 : 0); if (siap) _lebar[k] = w; return w;
  }

  // ---------------------------------------------------------------- satu peta
  function buat(el, kunci) {
    el.innerHTML = '<svg class="routemap rm-aktual pt-svg" role="img" aria-label="Peta rute Tuhup–CHPP Km 0 sampai 78, utara ke kanan"><g class="pt-geo"></g><g class="pt-lab"></g></svg><div class="pt-mk"></div>' +
      '<div class="pt-skala" aria-hidden="true"><i></i><span></span></div><div class="pt-info" hidden></div>' +
      '<div class="pt-btn"><button type="button" data-z="in" aria-label="Perbesar peta">' + ic('plus') + '</button><button type="button" data-z="out" aria-label="Perkecil peta">' + ic('minus') + '</button><button type="button" data-z="all" aria-label="Tampilkan seluruh rute"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg></button></div>' +
      '<div class="pt-pop" hidden></div>';
    el.tabIndex = 0; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Peta rute. Geser untuk memindah, tombol tambah dan kurang untuk memperbesar, angka nol untuk seluruh rute.');
    const ket = document.createElement('div'); ket.className = 'pt-ket'; el.insertAdjacentElement('afterend', ket);
    const svg = $('.pt-svg', el), geo = $('.pt-geo', el), lab = $('.pt-lab', el), mk = $('.pt-mk', el), info = $('.pt-info', el), pop = $('.pt-pop', el), skala = $('.pt-skala', el);
    const B = window.RUTE.bbox, bw = B[2] - B[0], bh = B[3] - B[1];
    let W = 0, H = 0, s0 = .01, V = LIHAT[kunci] || { z: 1, u: (B[0] + B[2]) / 2, v: (B[1] + B[3]) / 2 }, J = null, opt = {}, R = null, zLab = 0, cari = [], anim = 0, buka = '', pola = 0, rapat = 0, jendela = null, tunda = 0;
    LIHAT[kunci] = V;
    const s = () => s0 * V.z, zMaks = () => Math.max(1, S_MAKS / s0), tx = () => W / 2 - (V.u - B[0]) * s(), ty = () => H / 2 - (V.v - B[1]) * s();
    const batas = () => { V.z = jepit(V.z, 1, zMaks()); V.u = jepit(V.u, B[0], B[2]); V.v = jepit(V.v, B[1], B[3]); };

    /** Garis jalan dalam satuan meter; tebal garis tidak ikut membesar (vector-effect di CSS). */
    function gambarGeo() {
      J = ruteJalur(opt); const M0 = J.M0, pt = p => n1(p[0] - B[0]) + ',' + n1(p[1] - B[1]), pl = (L, k, t) => '<polyline points="' + L.map(pt).join(' ') + '" ' + k + (t ? '><title>' + t + '</title></polyline>' : '/>');
      const ruas = (a, z) => [J.at(a)].concat(M0.filter(p => p[2] > a && p[2] < z), [J.at(z)]), Q = J.R; let h = '';
      (Q.cabang || []).forEach(c => { h += pl(c, 'class="rm-cabang"'); });
      if (Q.bypass) h += J.byp ? pl([Q.bypass.a].concat(Q.main.filter(p => p[2] > Q.bypass.a[2] && p[2] < Q.bypass.b[2]), [Q.bypass.b]), 'class="rm-lama"', 'Jalur lama Km 27–36 (tidak dipakai sejak bypass)') : pl([Q.bypass.a, Q.bypass.b], 'class="rm-cabang rm-byp"', 'Bypass (belum dipakai pada versi segmen ini)');
      h += pl(ruas(0, J.sMax), 'class="rm-dasar"');
      if (opt.mark) h += pl(ruas(Math.min(opt.mark[0], opt.mark[1]), Math.max(opt.mark[0], opt.mark[1]) + 1), 'class="rm-mark"');
      J.zs.filter(z => z.k !== 'NA').forEach(z => { h += pl(ruas(z.a, Math.min(z.b, 78000)), 'class="rm-zona" stroke="' + (ZONE_STYLE[z.k] || ZONE_STYLE.SHR).bg + '"', z.k + ' · STA ' + sta(z.a) + ' – ' + sta(z.b)); });
      if (opt.heat) { const mx = Math.max.apply(null, opt.heat.concat([1])); opt.heat.forEach((n, km) => { if (n && !J.skipKm(km)) h += pl(ruas(km * 1000, Math.min(78000, km * 1000 + 1000)), 'class="rm-heat" stroke-opacity="' + (.35 + .65 * n / mx).toFixed(2) + '"'); }); }
      R.titik.forEach(t => { if (t.b > t.a) { const L = ruas(t.a, Math.min(78000, t.b)); h += pl(L, 'class="pt-rcn0"') + pl(L, 'class="pt-rcn" data-t="' + esc(t.id) + '"'); } });
      geo.innerHTML = h;
      cari = []; for (let i = 0; i < M0.length; i++) cari.push([M0[i][0], M0[i][1], M0[i][2]]);
    }

    /** Ikon unit: digabung bila sejenis & berdekatan di layar, lalu ditempatkan di sekitar jalan tanpa saling menutupi. */
    function gambarUnit(k, kotak, cepat) {
      const kecil = W < 520, w = kecil ? 50 : 58, h = kecil ? 45 : 51; let garis = '';
      const jalan = []; for (let st = 0; st <= J.sMax; st += Math.max(100, 11 / k)) { if (J.byp && staLewat(st)) continue; const p = J.at(st); jalan.push([(p[0] - B[0]) * k, (p[1] - B[1]) * k]); }
      const ada = {}, lapang = V.z < 1.4, y0 = bh * k / 2 - H / 2 + 4, y1 = bh * k / 2 + H / 2 - 4, x0 = bw * k / 2 - W / 2 + 4, x1 = bw * k / 2 + W / 2 - 4, bt = $('.pt-btn', el), tb = [x1 - bt.offsetWidth - 10, y0 + bt.offsetHeight + 10]; // tb: sudut tombol zoom
      /** Satu susunan lengkap: ikon sejenis berjarak < r px digabung, lalu ditempatkan. */
      const coba = r => {
      const G = []; R.titik.forEach(t => {
        const p = J.at((t.a + t.b) / 2), x = (p[0] - B[0]) * k, y = (p[1] - B[1]) * k;
        const g = G.find(q => q.tipe === t.tipe && Math.hypot(q.x - x, q.y - y) < r); if (g) g.isi.push(t); else G.push({ tipe: t.tipe, x, y, isi: [t] });
      });
      G.forEach(g => { g.dekat = jalan.filter(q => Math.abs(q[0] - g.x) < w * 3 && Math.abs(q[1] - g.y) < h * 4.5); });
      const jangkar = G.map(g => [g.x - 5, g.y - 5, g.x + 5, g.y + 5]), kena = (a, b, m) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
      /** Tempatkan ikon satu per satu menurut urutan L, tiap ikon di posisi dengan biaya terkecil. */
      const susun = L => {
        const taruh = []; let total = 0;
        L.forEach(g => {
          let best = null;
          for (const lv of [1, -1, 2, -2, 3, -3]) for (const dx of [0, .3, -.3, .6, -.6, 1.1, -1.1, 1.7, -1.7]) {
            const cx = g.x + dx * w, cy = g.y - Math.sign(lv) * (h / 2 + 15 + (Math.abs(lv) - 1) * (h + 5)), q = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; let c = Math.hypot(cx - g.x, cy - g.y) + Math.abs(dx) * 8;
            taruh.forEach(t => { if (kena(q, t.q, 3)) c += 4000; });
            kotak.forEach(r => { if (kena(q, r, 1)) c += 900; }); // label & titik yang sedang dipilih tidak boleh tertutup
            jangkar.forEach(r => { if (kena(q, r, 1)) c += 120; });
            g.dekat.forEach(r => { if (kena(q, [r[0], r[1], r[0], r[1]], 5)) c += 14; });
            if (lapang) c += (q[2] > tb[0] && q[1] < tb[1] ? 1500 : 0) + (q[1] < y0 ? 900 + (y0 - q[1]) * 20 : 0) + (q[3] > y1 ? 900 + (q[3] - y1) * 20 : 0) + (q[0] < x0 ? (x0 - q[0]) * 60 : 0) + (q[2] > x1 ? (q[2] - x1) * 60 : 0);
            if (!best || c < best.c) best = { c, q, cx, cy, g };
          }
          taruh.push(best); total += best.c;
        });
        return { total, taruh };
      };
      const tengah = bw * k / 2, tepi = g => Math.abs(g.x - tengah), urutan = [G, G.slice().reverse(), G.slice().sort((a, b) => tepi(b) - tepi(a)), G.slice().sort((a, b) => tepi(a) - tepi(b))];
        // selama jari/roda masih bergerak cukup satu urutan (yang terakhir terbaik); semua urutan dicoba lagi setelah berhenti
        if (cepat) return { pilih: susun(urutan[pola]).taruh, jangkar };
        const h1 = urutan.map(susun), m = h1.reduce((m, x, i) => x.total < h1[m].total - .5 ? i : m, 0); return { pilih: h1[m].taruh, jangkar, m };
      };
      // ruang tidak cukup (ada ikon yang saling menutupi atau keluar bingkai) → gabungkan ikon sejenis lebih jauh
      const RAPAT = kecil ? [26, 42, 64, 95, 140] : [30, 48, 72, 105, 150]; let hasil = null;
      if (cepat) hasil = coba(RAPAT[rapat]); else for (rapat = 0; ; rapat++) { hasil = coba(RAPAT[rapat]); pola = hasil.m; if (rapat === RAPAT.length - 1 || !hasil.pilih.some(b => b.c >= 900)) break; }
      const pilih = hasil.pilih; kotak.push.apply(kotak, hasil.jangkar);
      pilih.forEach(best => {
        const g = best.g; kotak.push(best.q);
        const ax = jepit(g.x, best.q[0] + 8, best.q[2] - 8), ay = best.cy < g.y ? best.q[3] : best.q[1];
        garis += '<line class="pt-lead" x1="' + n1(g.x) + '" y1="' + n1(g.y) + '" x2="' + n1(ax) + '" y2="' + n1(ay) + '"/><circle class="pt-dot" cx="' + n1(g.x) + '" cy="' + n1(g.y) + '" r="4"/>';
        const id = g.isi.map(t => t.id).join('|'), us = Array.from(new Set([].concat.apply([], g.isi.map(t => t.unit)))), sh = R.shift > 1 && new Set(g.isi.map(t => t.j.shift)).size === 1 ? g.isi[0].j.shift.replace(/shift\s*/i, 'S') : '', seTipe = us.filter(u => tipeNo(u) === g.tipe).length;
        const tx = g.isi.length > 1 ? g.isi.length + ' lokasi' : (us[0] || 'Unit?') + (seTipe > 1 ? ' +' + (seTipe - 1) : '');
        let e = mk.querySelector('[data-g="' + CSS.escape(id) + '"]');
        if (!e) { e = document.createElement('button'); e.type = 'button'; e.className = 'pt-u'; e.dataset.g = id; e.innerHTML = '<img src="./img/unit-' + GAMBAR[g.tipe] + '.webp" alt="" width="336" height="238" draggable="false"><b></b><i></i>'; mk.appendChild(e); }
        $('b', e).textContent = tx; $('i', e).textContent = sh; e.setAttribute('aria-label', g.tipe + ' ' + us.join(', ') + ', ' + g.isi.map(t => rentang(t)).join(', ') + '. Lihat rencana kerja.');
        e.style.cssText = 'width:' + w + 'px;height:' + h + 'px;transform:translate(' + n1(best.q[0]) + 'px,' + n1(best.q[1]) + 'px)'; e.classList.toggle('on', buka === id); ada[id] = 1;
      });
      $$('.pt-u', mk).forEach(e => { if (!ada[e.dataset.g]) e.remove(); });
      if (buka && !ada[buka]) tutupPop();
      return garis;
    }
    const rentang = t => (t.kira ? 'sekitar ' : '') + (t.b - t.a > 1 && !(t.a % 1000 === 0 && t.b - t.a === 999) ? 'STA ' + staR(t.a, t.b) : t.b - t.a === 999 ? 'Km ' + t.a / 1000 : 'STA ' + sta(t.a));

    /** Patok, nama, dan ikon: dihitung ulang hanya saat zoom berubah (atau digeser keluar dari bagian yang sudah dihitung); selain itu cukup dipindah. */
    function gambarLabel(cepat) {
      const k = s(), kotak = [], X = u => (u - B[0]) * k, Y = v => (v - B[1]) * k, ppk = 1000 * k; let h = '', t = ''; zLab = V.z;
      const tebal = jepit(4.5 + Math.log2(ppk / 5) * .75, 4.5, 11); svg.style.setProperty('--rw', tebal.toFixed(1) + 'px');
      const lapang = V.z < 1.4, tepi = [bw * k / 2 - W / 2 + 3, bw * k / 2 + W / 2 - 3];
      const teks = (x, y, s1, cls, jauh, wajib) => {
        const w = lebarTeks(s1, cls) + 4, d = jauh || 9;
        for (const c of [[0, -d, 'm'], [0, d + 10, 'm'], [d, 4, 's'], [-d, 4, 'e'], [d, -d, 's'], [-d, d + 6, 'e']]) {
          const cx = x + c[0], cy = y + c[1], a = c[2] === 'm' ? cx - w / 2 : c[2] === 's' ? cx : cx - w, q = [a, cy - 11, a + w, cy + 4];
          if (lapang && (q[0] < tepi[0] || q[2] > tepi[1])) continue; if (!wajib && kotak.some(r => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1])) continue;
          kotak.push(q); t += '<text x="' + n1(cx) + '" y="' + n1(cy) + '" class="rm-t ' + cls + '"' + (c[2] === 'm' ? '' : ' style="text-anchor:' + (c[2] === 's' ? 'start' : 'end') + '"') + '>' + esc(s1) + '</text>'; return true;
        }
        return false;
      };
      if (opt.mark) { const p = J.at((opt.mark[0] + opt.mark[1]) / 2), x = X(p[0]), y = Y(p[1]); h += '<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="6.5" class="rm-pin"/>'; kotak.push([x - 7, y - 7, x + 7, y + 7]); if (opt.markTeks) teks(x, y, opt.markTeks, 'pt-sel', 12); }
      if (opt.area) { const st = staArea(opt.area); if (st != null) { const p = J.at(st), x = X(p[0]), y = Y(p[1]); h += '<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="9" class="rm-area"><title>' + esc(opt.area) + ' (posisi perkiraan)</title></circle>'; teks(x, y, opt.area, 'pt-sel', 13); } }
      const unit = gambarUnit(k, kotak, cepat);
      // batas zona
      J.zs.slice(1).forEach(z => { const p = J.at(z.a); h += '<circle cx="' + n1(X(p[0])) + '" cy="' + n1(Y(p[1])) + '" r="3" class="rm-batas"><title>Batas zona STA ' + sta(z.a) + '</title></circle>'; });
      // patok Km: 20 → 10 → 5 → 2 → 1 km, lalu 500 m dan 100 m saat sangat dekat
      const step = [20, 10, 5, 2, 1].filter(x => x * ppk * .8 > 40).pop() || 20, km = [0, 78]; for (let i = step; i < 78; i += step) if (!J.skipKm(i) && 78 - i >= step * .6) km.push(i);
      jendela = [-tx() - W, -ty() - H, -tx() + 2 * W, -ty() + 2 * H]; const terlihat = p => p[0] > jendela[0] && p[0] < jendela[2] && p[1] > jendela[1] && p[1] < jendela[3];
      const titik = (st, r) => { const p = J.at(st); return [n1(X(p[0])), n1(Y(p[1])), r]; };
      km.forEach(i => { const p = titik(i * 1000, 2.6); if (terlihat(p)) h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.6" class="rm-patok"/>'; });
      const fas = [], jbt = []; J.R.acuan.forEach(a => { const d = RUTE_ACUAN[a.n]; if (d) (d[1] === 'f' ? fas : jbt).push([X(a.u), Y(a.v), d[0], a]); });
      fas.forEach(f => { h += '<circle cx="' + n1(f[0]) + '" cy="' + n1(f[1]) + '" r="4" class="rm-fas"><title>' + esc(f[3].n) + ' · STA ' + sta(f[3].sta) + '</title></circle>'; });
      jbt.forEach(f => { h += '<rect x="' + n1(f[0] - 3.5) + '" y="' + n1(f[1] - 3.5) + '" width="7" height="7" rx="1.5" class="rm-jbt"><title>' + esc(f[3].n) + ' · STA ' + sta(f[3].sta) + '</title></rect>'; });
      const beda = i => opt.markTeks !== 'Km ' + i; km.slice(0, 2).filter(beda).forEach(i => { const p = titik(i * 1000); teks(p[0], p[1], 'Km ' + i, 'rm-km', 9); });
      const zona = byp => J.zs.forEach(z => { if (z.k === 'NA' || (z.k === 'BYPASS') !== byp) return; const e = Math.min(z.b, 78000), L = (e - z.a) * k; if (L < 46) return; const n = Math.max(1, Math.round(L / 460)); for (let i = 0; i < n; i++) { const p = titik(z.a + (e - z.a) * (i + .5) / n); if (terlihat(p)) teks(p[0], p[1], z.k, 'rm-zl', 11); } });
      zona(true); if (ppk > 9) fas.forEach(f => teks(f[0], f[1], f[2], 'rm-lbl', 9)); zona(false);
      km.slice(2).filter(beda).forEach(i => { const p = titik(i * 1000); if (terlihat(p)) teks(p[0], p[1], ppk > 9 ? 'Km ' + i : String(i), 'rm-km', 9); });
      if (ppk <= 9) fas.forEach(f => teks(f[0], f[1], f[2], 'rm-lbl', 9));
      if (ppk > 9) jbt.forEach(f => teks(f[0], f[1], f[2], 'rm-lbl j', 9));
      if (ppk > 95) { const d = ppk > 230 ? 100 : 500; for (let m = d; m < 78000; m += d) { if (m % 1000 === 0 || J.byp && staLewat(m)) continue; const p = titik(m); if (!terlihat(p)) continue; h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.6" class="rm-patok"/>'; if (m % 500 === 0 || ppk > 280 && m % 200 === 0) teks(p[0], p[1], sta(m), 'pt-m', 8); } }
      lab.innerHTML = h + unit + t;
      const L = [20000, 10000, 5000, 2000, 1000, 500, 200, 100].find(x => x * k <= Math.min(110, W * .28)) || 100; $('i', skala).style.width = n1(L * k) + 'px'; $('span', skala).textContent = L >= 1000 ? L / 1000 + ' km' : L + ' m';
    }

    function geserSaja() {
      const a = tx(), b = ty(), k = s(); geo.setAttribute('transform', 'matrix(' + k + ' 0 0 ' + k + ' ' + a.toFixed(2) + ' ' + b.toFixed(2) + ')');
      lab.setAttribute('transform', 'translate(' + a.toFixed(2) + ' ' + b.toFixed(2) + ')'); mk.style.transform = 'translate(' + a.toFixed(2) + 'px,' + b.toFixed(2) + 'px)';
    }
    /** penuh: true = hitung ulang semua, false = cepat (jari/roda/animasi masih bergerak, dirapikan sesudahnya). */
    function gambar(penuh) {
      if (!W) return; batas(); const j = jendela, x = -tx(), y = -ty();
      if (penuh === true || Math.abs(V.z - zLab) > 1e-6 || !j || x < j[0] || y < j[1] || x + W > j[2] || y + H > j[3]) { gambarLabel(penuh === false); clearTimeout(tunda); if (penuh === false) tunda = setTimeout(() => { if (el.isConnected) gambar(true); }, 140); } geserSaja();
      el.classList.toggle('dekat', V.z > 1.01); $('[data-z=in]', el).disabled = V.z >= zMaks() - .001; $('[data-z=out]', el).disabled = V.z <= 1.001;
    }
    let raf = 0; const nanti = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; gambar(false); }); };
    function ukur() {
      const w = el.clientWidth, h = el.clientHeight; if (!w || !h || (w === W && h === H)) return;
      W = w; H = h; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); const pad = W < 520 ? 26 : 40; s0 = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh); gambar(true);
    }
    /** Pindah halus ke zoom z dengan pusat (u, v). */
    function ke(z, u, v) {
      cancelAnimationFrame(anim); z = jepit(z, 1, zMaks()); const a = { z: V.z, u: V.u, v: V.v }, t0 = performance.now(), T = halus() ? 220 : 0;
      const f = t => { const q = T ? Math.min(1, (t - t0) / T) : 1, e = 1 - Math.pow(1 - q, 3); V.z = a.z * Math.pow(z / a.z, e); const r = z === a.z ? e : (1 / a.z - 1 / V.z) / (1 / a.z - 1 / z); V.u = a.u + (u - a.u) * r; V.v = a.v + (v - a.v) * r; if (q >= 1) { V.z = z; V.u = u; V.v = v; } gambar(q >= 1 ? true : false); if (q < 1) anim = requestAnimationFrame(f); };
      if (T) anim = requestAnimationFrame(f); else f(t0);
    }
    /** Zoom sebesar f dengan titik layar (x, y) tetap di tempatnya. */
    function zoomDi(f, x, y, langsung) {
      const z = jepit(V.z * f, 1, zMaks()), u = V.u + (x - W / 2) / s(), v = V.v + (y - H / 2) / s(), k = s0 * z, nu = u - (x - W / 2) / k, nv = v - (y - H / 2) / k;
      if (langsung) { cancelAnimationFrame(anim); V.z = z; V.u = nu; V.v = nv; nanti(); } else ke(z, nu, nv);
    }
    const semua = () => ke(1, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2);
    const layar = p => [(p[0] - B[0]) * s() + tx(), (p[1] - B[1]) * s() + ty()];
    function tombol(m) {
      if (m === 'all') { semua(); return; }
      const f = m === 'in' ? 2 : .5; let x = W / 2, y = H / 2;
      if (m === 'in' && opt.mark) { const p = J.at((opt.mark[0] + opt.mark[1]) / 2), q = layar(p); if (q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H) { ke(V.z * f, p[0], p[1]); return; } } // Km terpilih didekatkan ke tengah
      zoomDi(f, x, y);
    }
    /** Km terdekat dari titik layar; null bila lebih dari 28 px dari jalan. */
    function kmDi(x, y) {
      let b = null; const k = s(), a = tx(), c = ty();
      for (let i = 1; i < cari.length; i++) { const p = cari[i - 1], q = cari[i], x1 = (p[0] - B[0]) * k + a, y1 = (p[1] - B[1]) * k + c, dx = (q[0] - p[0]) * k, dy = (q[1] - p[1]) * k, l = dx * dx + dy * dy, t = l ? jepit(((x - x1) * dx + (y - y1) * dy) / l, 0, 1) : 0, d = Math.hypot(x1 + dx * t - x, y1 + dy * t - y); if (!b || d < b.d) b = { d, st: p[2] + (q[2] - p[2]) * t }; }
      if (!b || b.d > 28) return null; const st = jepit(b.st, 0, 77999); return J.skipKm(Math.floor(st / 1000)) ? { km: b.st < 34000 ? 31 : 36, st } : { km: Math.floor(st / 1000), st };
    }

    // ------------------------------------------------ kotak rincian rencana
    function tutupPop() { buka = ''; pop.hidden = true; $$('.pt-u.on', mk).forEach(e => e.classList.remove('on')); $$('.pt-rcn.on', geo).forEach(e => e.classList.remove('on')); }
    function bukaPop(id) {
      const T = id.split('|').map(x => R.titik.find(t => t.id === x)).filter(Boolean); if (!T.length) return; tutupPop(); buka = id;
      const e = mk.querySelector('[data-g="' + CSS.escape(id) + '"]'); if (e) e.classList.add('on'); T.forEach(t => { const g = geo.querySelector('[data-t="' + CSS.escape(t.id) + '"]'); if (g) g.classList.add('on'); });
      pop.innerHTML = '<button type="button" class="pt-x" aria-label="Tutup rincian">' + ic('x', 's16') + '</button>' + T.map(t => '<div><b>' + esc(t.j.unit.join(', ') || t.tipe) + '</b><span>' + esc(t.j.kerja) + (mLabel('KATEGORI', t.j.kategori) !== t.j.kerja ? ' · ' + esc(mLabel('KATEGORI', t.j.kategori)) : '') + '</span><span class="num">' + esc(rentang(t)) + ' · ' + esc(t.j.shift) + '</span><span>' + esc(t.j.area) + ' · Pengawas ' + esc(t.j.pengawas) + '</span></div>').join('');
      pop.hidden = false; pop.scrollTop = 0;
    }

    // ------------------------------------------------ sentuh, mouse, roda, keyboard
    const P = new Map(); let mulai = null, geserKah = false, baruGeser = 0;
    const pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left - el.clientLeft, e.clientY - r.top - el.clientTop]; };
    const kontrol = e => e.target.closest('.pt-btn, .pt-pop');
    el.addEventListener('pointerdown', e => {
      if (kontrol(e) || (e.pointerType === 'mouse' && e.button)) return; cancelAnimationFrame(anim);
      P.set(e.pointerId, pos(e)); if (P.size === 1) { mulai = pos(e); geserKah = false; } else geserKah = true;
    });
    el.addEventListener('pointermove', e => {
      const q = pos(e), l = P.get(e.pointerId);
      if (!l) { if (e.pointerType === 'mouse') petunjuk(kontrol(e) || e.target.closest('.pt-u') ? null : q); return; }
      if (P.size === 1) {
        if (!geserKah) { if (Math.hypot(q[0] - mulai[0], q[1] - mulai[1]) < 6) return; geserKah = true; el.classList.add('seret'); info.hidden = true; try { el.setPointerCapture(e.pointerId); } catch (x) { } }
        V.u -= (q[0] - l[0]) / s(); V.v -= (q[1] - l[1]) / s(); P.set(e.pointerId, q); nanti(); return;
      }
      const A = Array.from(P.values()).slice(0, 2), d0 = Math.hypot(A[0][0] - A[1][0], A[0][1] - A[1][1]), m0 = [(A[0][0] + A[1][0]) / 2, (A[0][1] + A[1][1]) / 2]; P.set(e.pointerId, q);
      const C = Array.from(P.values()).slice(0, 2), d1 = Math.hypot(C[0][0] - C[1][0], C[0][1] - C[1][1]), m1 = [(C[0][0] + C[1][0]) / 2, (C[0][1] + C[1][1]) / 2];
      V.u -= (m1[0] - m0[0]) / s(); V.v -= (m1[1] - m0[1]) / s(); if (d0 > 8 && d1 > 8) zoomDi(d1 / d0, m1[0], m1[1], true); else nanti();
    });
    const lepasJari = e => {
      if (!P.has(e.pointerId)) return; const q = P.get(e.pointerId); P.delete(e.pointerId); if (P.size) return; el.classList.remove('seret');
      if (geserKah) { baruGeser = Date.now(); return; } if (e.type !== 'pointerup' || e.target.closest('.pt-u')) return;
      if (buka) { tutupPop(); return; } const k = opt.onKm && kmDi(q[0], q[1]); if (k) opt.onKm(k.km);
    };
    el.addEventListener('pointerup', lepasJari); el.addEventListener('pointercancel', lepasJari); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') info.hidden = true; });
    // dua jari selalu milik peta; satu jari tegak lurus tetap menggulir halaman selama peta belum diperbesar (touch-action di CSS)
    const duaJari = e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', duaJari, { passive: false }); el.addEventListener('touchmove', duaJari, { passive: false }); el.addEventListener('gesturestart', e => e.preventDefault());
    el.addEventListener('wheel', e => {
      if (e.target.closest('.pt-pop')) return; const keluar = e.deltaY > 0;
      if (!e.ctrlKey && (Date.now() - gulirT < 160 || (keluar && V.z <= 1.001))) return; // halaman sedang digulir, atau peta sudah penuh
      e.preventDefault(); const q = pos(e), d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY; zoomDi(Math.exp(-jepit(d, -240, 240) * (e.ctrlKey ? .01 : .0022)), q[0], q[1], true);
    }, { passive: false });
    el.addEventListener('dblclick', e => { if (kontrol(e) || e.target.closest('.pt-u')) return; const q = pos(e); zoomDi(2, q[0], q[1]); });
    el.addEventListener('click', e => {
      const z = e.target.closest('[data-z]'), u = e.target.closest('.pt-u'); if (z) { tombol(z.dataset.z); return; } if (e.target.closest('.pt-x')) { tutupPop(); return; }
      if (u) { if (Date.now() - baruGeser < 250) return; if (buka === u.dataset.g) tutupPop(); else bukaPop(u.dataset.g); }
    });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape' && buka) { tutupPop(); return; } if (e.target !== el) return; const g = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key];
      if (g) { e.preventDefault(); ke(V.z, jepit(V.u + g[0] / s(), B[0], B[2]), jepit(V.v + g[1] / s(), B[1], B[3])); } else if (e.key === '+' || e.key === '=') tombol('in'); else if (e.key === '-') tombol('out'); else if (e.key === '0') tombol('all');
    });
    function petunjuk(q) {
      const k = q && kmDi(q[0], q[1]); el.classList.toggle('jalan', !!(k && opt.onKm)); if (!k) { info.hidden = true; return; }
      info.textContent = (V.z > 5 ? 'STA ' + sta(Math.round(k.st / 10) * 10) : 'Km ' + k.km) + ' · ' + zoneNama(zoneOf(k.km * 1000 + 1, opt.tgl)); info.hidden = false; info.style.transform = 'translate(' + n1(jepit(q[0] - info.offsetWidth / 2, 4, W - info.offsetWidth - 4)) + 'px,' + n1(q[1] > 40 ? q[1] - 36 : q[1] + 20) + 'px)';
    }

    function keterangan() {
      const ada = Object.keys(GAMBAR).filter(t => R.titik.some(x => x.tipe === t)), luput = [R.tanpaSta ? R.tanpaSta + ' tanpa STA' : '', R.tanpaUnit ? R.tanpaUnit + ' tanpa grader, excavator, atau backhoe loader' : ''].filter(Boolean);
      ket.innerHTML = R.tampil ? ada.map(t => '<span class="pt-lg"><img src="./img/unit-' + GAMBAR[t] + '.webp" alt="" width="336" height="238">' + (t === 'Backhoe Loader' ? 'Backhoe loader' : t) + '</span>').join('') + '<span>Rencana kerja <b>' + fTgl(R.tgl) + '</b>: ' + (luput.length ? R.tampil + ' dari ' + R.n + ' pekerjaan tampil di peta (' + luput.join(', ') + ')' : R.n + ' pekerjaan') + '. Ketuk ikon untuk rinciannya.</span>'
        : '<span>' + (R.n ? 'Rencana kerja <b>' + fTgl(R.tgl) + '</b> tidak punya pekerjaan yang bisa ditampilkan di peta (' + luput.join(', ') + ').' : 'Belum ada rencana kerja untuk hari ini (' + fTgl(R.tgl) + '), jadi peta tidak menampilkan unit.') + '</span>';
    }
    const o = {
      el,
      set(baru) {
        const lama = opt.mark && opt.mark.join('-'); opt = Object.assign({ onKm: opt.onKm }, baru); o.ulang();
        // titik yang baru dipilih tetapi berada di luar bingkai (peta sedang diperbesar) digeser ke tengah
        if (opt.mark && W && opt.mark.join('-') !== lama) { const p = J.at((opt.mark[0] + opt.mark[1]) / 2), q = layar(p); if (q[0] < 24 || q[0] > W - 24 || q[1] < 24 || q[1] > H - 24) ke(V.z, p[0], p[1]); }
      },
      ulang() { R = rencana(); R.shift = new Set(R.titik.map(t => t.j.shift)).size; gambarGeo(); ukur(); gambar(true); keterangan(); if (buka) { const b = buka; tutupPop(); if (mk.querySelector('[data-g="' + CSS.escape(b) + '"]')) bukaPop(b); } },
      kmDi, posisi: st => layar(J.at(st)), lihat: () => ({ z: V.z, u: V.u, v: V.v, zMaks: zMaks(), W, H }), lepas() { ro.disconnect(); }
    };
    const ro = new ResizeObserver(() => { if (J) ukur(); }); ro.observe(el);
    return o;
  }

  function pasang(el, kunci, opt) {
    if (!el) return null; if (!window.RUTE || !window.RUTE.main) { el.innerHTML = routeMap(Object.assign({ compact: kunci === 'sta' }, opt)); return null; } // cadangan: denah statis
    if (!el._peta) { bersih(); el._peta = buat(el, kunci); hidup.add(el._peta); segarkan(); }
    el._peta.set(opt || {}); return el._peta;
  }
  function ulang() { bersih(); hidup.forEach(p => p.ulang()); }
  return { pasang, ulang, rencana, hariKerja, _segar: () => { segarT = 0; return segarkan(); } };
})();
