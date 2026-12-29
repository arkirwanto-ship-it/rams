/* HARPA V1.6.6 — dokumen PKH (Perintah Kerja Harian) untuk Hauling RTP, Road Maintenance, dan Port, dalam PDF dan Excel.
   Satu susunan untuk ketiganya, mengikuti Draft PKH Hauling 29 Des 2026: Area | Activity | Pengawas | Kompetensi Pengawas | (PIC) | Profil Resiko | JSA/INK/STD
   di kiri, LAPORAN PELAKSANAAN kosong di kanan. PIC, profil risiko, dan dokumen dicetak sebaris dengan pekerjaannya.
   Setiap lembar diusahakan satu halaman A4: lebar kolom menyesuaikan isinya, lalu hurufnya mengecil paling jauh ke 4,6 pt (draft aslinya tercetak 4,1 pt). Lebih dari itu huruf normal dan berlanjut ke halaman berikutnya.
   LPH tetap di js/dokumen.js (Road Maintenance) dan js/subdok.js (RTP, Port). Dimuat hanya saat tombol unduh ditekan.

   Isi dokumen (f): { K: kop, tanggal, shift, shiftLapor, dibuat, kepada: [nama], kanan: catatan sisi laporan, plan: null | { nama, a, sisa, kotak: [[judul, baris1, baris2]] },
     pic: ada kolom PIC, lembar: [{ nama: akhiran nama sheet, areas }] }
   area: { nama, ket: [baris di kolom Area], awas: [[label, nama, kompetensi | undefined]], jobs: [{ no, kerja, pic: [[teks, kecil?]], risiko, dok: undefined | [[lengkap, singkat]] }] } */
window.Pkh = (() => {
  const { muat, gambar, simpan } = Dok.alat;
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const tglForm = t => t.slice(8, 10) + '-' + BLN[+t.slice(5, 7) - 1] + '-' + t.slice(0, 4), tglSheet = t => t.slice(8, 10) + t.slice(5, 7) + t.slice(0, 4);
  const ada = v => v !== '' && v != null, V = v => ada(v) ? fNum(v, v % 1 ? 2 : 0) : '', rata = L => [].concat.apply([], L);
  /** Judul dokumen dicetak pada kemunculan pertama di satu lembar; berikutnya nomornya saja supaya barisnya pendek. */
  function dokumen(areas) { const sudah = {}; return areas.map(a => Object.assign({}, a, { jobs: a.jobs.map(j => { if (!j.dok) return Object.assign({}, j, { at: [] }); const p = [], s = []; j.dok.forEach(k => { if (sudah[k[0]]) s.push(k[1].replace(/ /g, '\u00a0')); else { sudah[k[0]] = 1; p.push(k[0]); } }); return Object.assign({}, j, { at: p.concat(s.length ? s.join(', ') : [], j.dok.length ? [] : '-') }); }) })); }
  const kiriOrang = f => f.kepada.filter(Boolean);

  // ================================================================ PDF (A4 mendatar)
  async function pdf(f, nama) {
    await muat('js/lib/jspdf.umd.min.js?v=4.2.1', () => window.jspdf);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), K = f.K, T = 'times';
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const X0 = 7, X1 = 290, Y0 = 7, BW = 204, XK = 13, HK = 22, HP = f.plan ? 14.4 : 0, HT = 4.6;
    const aman = s => String(s == null ? '' : s).normalize('NFC').replace(/[–—]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/→/g, '->').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x09\x0a\x20-\x7e\xa0-\xff]/g, '');
    const fon = (st, uk, w) => { doc.setFont(T, st); doc.setFontSize(uk); doc.setTextColor('#' + (w || '000000')); }, tulis = (s, x, y, o) => doc.text(s, x, y, o), lbr = {};
    /** Pecah teks menurut lebar. jsPDF mengukur dengan kerning tetapi mencetak tanpa kerning, jadi teks berhuruf besar bisa melewati garis kolom; di sini diukur tanpa kerning. */
    const pecah = (s, lb) => { if (!aman(s)) return []; const F = doc.internal.getFont(), w = lbr[F.id] = lbr[F.id] || Object.assign({}, F.metadata.Unicode.widths, { 160: F.metadata.Unicode.widths[32] }); return doc.splitTextToSize(aman(s), lb, { widths: w, kerning: {} }); };
    /** Nomor unit dan pasangan jam tidak terpotong di ujung baris. */
    const rekat = s => String(s || '').replace(/\b(?:LV SIS -|[A-Z]{2,3}) (?=\d)/g, x => x.replace(/ /g, '\u00a0')).replace(/(\d\d:\d\d-\d\d:\d\d) \/ (?=\d\d:)/g, '$1\u00a0/\u00a0');
    const kotak = (x1, y, x2, h, isi) => { if (isi) { doc.setFillColor(isi); doc.rect(x1, y, x2 - x1, h, 'FD'); } else doc.rect(x1, y, x2 - x1, h); };
    doc.setDrawColor('#222222'); doc.setLineWidth(.2);
    // kolom kiri: [judul, lebar paling kecil] (mm); sisa lebarnya dibagi menurut isi (bagi)
    const KOL = f.pic ? [['Area', 15], ['Activity', 46], ['Pengawas', 18], ['Kompetensi Pengawas', 20], ['PIC', 20], ['Profil Resiko', 18], ['JSA/INK/STD Pendukung Pekerjaan', 28]] : [['Area', 15], ['Activity', 56], ['Pengawas', 18], ['Kompetensi Pengawas', 20], ['Profil Resiko', 20], ['JSA/INK/STD Pendukung Pekerjaan', 28]];
    const iPic = f.pic ? 4 : -1, iR = KOL.length - 2, iD = KOL.length - 1; let C, XM, uk, padat = false, hal = 0, tambah = 0; // padat: baris profil risiko disambung dan jarak antarpekerjaan dirapatkan
    const pasang = L => { let x = XK; C = KOL.map((k, i) => { const o = { t: k[0], x, w: L[i] }; x += o.w; return o; }); XM = x; };
    const U = () => ({ k: uk, d: uk * .92, p: uk * .95, q: uk * .86, lk: uk * .395, ld: uk * .92 * .4, lp: uk * .39, hb: uk * .52, jb: uk * (padat ? .1 : .16) }); // k activity, d risiko & dokumen, p nama orang, q kompetensi
    /** Baris teks satu sel pekerjaan pada kolom i selebar w, dan tingginya. */
    const sel = (j, i, w) => {
      const u = U(), n = (L, l) => ({ L, t: L.length * l }); if (i === 1) { fon('normal', u.k); const L = pecah(rekat(j.kerja), w - 6.6); return n(L, u.lk); }
      if (i === iPic) return n(rata((j.pic || []).map(t => { fon('normal', t[1] ? u.q : u.p); return pecah(t[0], w - 2).map(s => [s, t[1]]); })), u.lp); fon('normal', u.d); return n(i === iR ? pecah(padat ? String(j.risiko || '').replace(/[;,.]?\s*\n\s*/g, '; ') : j.risiko, w - 2) : rata(j.at.map(t => pecah(t, w - 2))), u.ld);
    };
    const isiKol = [1, iR, iD].concat(iPic < 0 ? [] : iPic), ukur = j => { const o = { t: U().lk }; isiKol.forEach(i => { o[i] = sel(j, i, C[i].w); o.t = Math.max(o.t, o[i].t); }); o.t += U().jb; return o; }; // tinggi satu pekerjaan = kolom yang paling tinggi
    /** Pengawas dan kompetensinya per shift, sejajar: [{ n: baris nama, q: baris kompetensi, t: tinggi }]. */
    const awas = (a, w2, w3) => { const u = U(); return a.awas.map(w => { fon('normal', u.p); const n = pecah((w[0] ? w[0] + '\u00a0:\u00a0' : '') + String(w[1] || '').toUpperCase(), (w2 || C[2].w) - 2); fon('normal', u.q); const q = w[1] && w[2] !== undefined ? pecah(w[2] || '-', (w3 || C[3].w) - 2) : []; return { n, q, t: Math.max(n.length, q.length) * u.lp + u.jb * 1.5 }; }); };
    const ketA = a => { fon('normal', U().q); return rata(a.ket.map(t => pecah(t, C[0].w - 1.6))); }, perlu = a => Math.max(awas(a).reduce((n, w) => n + w.t, 0), ketA(a).length * U().lp + U().jb) + .6 + tambah / 2;

    let kiri, kanan, HC, KAKI; const hitungKaki = () => { fon('bold', 6.8); kiri = pecah(K.catatan, XM - X0 - 24).slice(0, 4); fon('normal', 6.4); kanan = pecah(f.kanan, X1 - XM - 21).slice(0, 7); HC = Math.max(kiri.length * 2.8, kanan.length * 2.7, 4) + 2.2; KAKI = HC + 11; };
    /** Jumlah halaman satu lembar pada ukuran huruf uk (urutannya sama dengan penggambaran di bawah) dan sisa tinggi di halaman terakhir. */
    const lembar = A => {
      let n = 1, y = Y0 + HK + HP + HT; const u = U(), baru = () => { n++; y = Y0 + HK + HT; };
      A.forEach(a => { const J = a.jobs.map(j => ukur(j).t), p = perlu(a); if (y + u.hb + Math.max(J[0] || 0, p) > BW) baru(); y += u.hb; const y1 = y, n1 = n; J.forEach(t => { if (y + t > BW) { baru(); y += u.hb; } y += t; }); if (n1 === n) y = Math.max(y, y1 + p); });
      return y > BW - KAKI ? { n: n + 1, sisa: 0 } : { n, sisa: BW - KAKI - y };
    };
    /** Pembagian lebar kolom yang membuat lembar ini paling pendek, untuk total lebar dan ukuran huruf tertentu. Dimulai dari beberapa pembagian awal karena satu awalan bisa berhenti di hasil yang belum terbaik. */
    function bagi(A, total, huruf, besar) {
      const memo = {}, J = rata(A.map(a => a.jobs)), kol = KOL.map((k, i) => i).slice(1), awal = KOL.map(k => k[1]); uk = besar;
      // kolom tidak pernah lebih sempit dari kata terpanjangnya, supaya nama dan nomor dokumen tidak terpotong di tengah
      const kata = (uk1, L) => { fon('normal', uk1); return L.reduce((n, t) => aman(t).split(/[ \n]+/).reduce((m, w) => Math.max(m, doc.getTextWidth(w) * 1.03), n), 0); }, u0 = U(), min = [0, kata(u0.k, J.map(j => rekat(j.kerja))) + 6.7, kata(u0.p, rata(A.map(a => a.awas.map(w => (w[0] ? w[0] + '\u00a0:\u00a0' : '') + String(w[1] || '').toUpperCase())))) + 2.1, kata(u0.q, rata(A.map(a => a.awas.map(w => w[2])))) + 2.1];
      min[iR] = kata(u0.d, J.map(j => j.risiko)) + 2.1; min[iD] = kata(u0.d, rata(J.map(j => j.at))) + 2.1; if (iPic > 0) min[iPic] = kata(u0.p, rata(J.map(j => (j.pic || []).map(x => x[0])))) + 2.1;
      let dasar = awal.map((x, i) => Math.max(x, Math.min(min[i], 46))); if (dasar.reduce((x, y) => x + y, 0) > total) dasar = awal; uk = huruf; const sisa = total - dasar.reduce((x, y) => x + y, 0); let L, juara = null;
      const T = i => { const k = i + '|' + L[i]; return memo[k] = memo[k] || J.map(j => sel(j, i, L[i]).t); }, W = () => { const k = 'w' + L[2] + '|' + L[3]; return memo[k] = memo[k] || A.map(a => awas(a, L[2], L[3]).reduce((n, w) => n + w.t, 0)); };
      const tinggi = () => { const K = isiKol.map(T), w = W(); let n = 0; return A.reduce((s, a, ai) => { let t = 0; a.jobs.forEach(() => { let m = U().lk; K.forEach(k => { if (k[n] > m) m = k[n]; }); t += m + U().jb; n++; }); return s + Math.max(t, w[ai]); }, 0); };
      [[.6, .1, .3], [.35, .15, .5], [.4, .4, .2], [.9, 0, .1]].forEach(b => {
        L = dasar.slice(); [1, iR, iD].forEach((k, i) => { L[k] += Math.round(sisa * b[i]); }); let kini = tinggi();
        for (let putar = 0; putar < 30; putar++) { let c = null; kol.forEach(p => kol.forEach(q => { if (p !== q) [2, 4, 8].forEach(d => { if (L[p] - d < dasar[p] - .01) return; L[p] -= d; L[q] += d; const t = tinggi(); L[p] += d; L[q] -= d; if (t < kini - .05 && (!c || t < c[0] - .05)) c = [t, p, q, d]; }); })); if (!c) break; kini = c[0]; L[c[1]] -= c[3]; L[c[2]] += c[3]; }
        if (!juara || kini < juara[0] - .05) juara = [kini, L];
      });
      return juara[1];
    }
    /** Huruf terbesar yang masih satu halaman. Bila perlu kolom kiri dilebarkan ke sisi laporan, lalu isinya dipadatkan. */
    function pas(A) {
      tambah = 0;
      for (const [lb, rapat, dari, sampai] of [[198, false, 7.8, 7], [198, false, 6.9, 6], [216, false, 6.8, 5.6], [216, true, 6, 4.6]]) {
        padat = rapat; pasang(bagi(A, lb, (dari + sampai) / 2, dari)); hitungKaki();
        for (uk = dari; uk >= sampai - .01; uk = Math.round((uk - .1) * 10) / 10) { const h = lembar(A); if (h.n === 1) { tambah = Math.min(2.4, h.sisa / A.reduce((n, a) => n + a.jobs.length, 0) * .92); return; } }
      }
      padat = false; pasang(bagi(A, 198, 6.6, 6.6)); hitungKaki(); uk = 6.6;
    }

    function kepala(lanjut) {
      hal++; let y = Y0; if (K.form) { fon('italic', 6); tulis('FORM NO. ' + aman(K.form), X1, y - 1.3, { align: 'right' }); }
      doc.setLineWidth(.35); kotak(X0, y, X1, 12.4); doc.setLineWidth(.2); doc.addImage(L1, 'PNG', X0 + 1.6, y + 3.1, 19, 6.2, 'logo1'); fon('bold', 8); tulis(aman(K.pt), X0 + 22.4, y + 5.2); fon('bold', 6.6); tulis('JOBSITE : ' + aman(K.site), X0 + 22.4, y + 9.4);
      const c1 = X0 + 76, c2 = X0 + 180, c3 = c2 + 44, c4 = c3 + 20; [c1, c2, c3, c4].forEach(c => doc.line(c, y, c, y + 12.4)); doc.line(c2, y + 6.2, c4, y + 6.2); fon('bold', 15); tulis(K.judul, (c1 + c2) / 2, y + 8, { align: 'center' });
      fon('bold', 7); [['LOKASI', K.lokasi], ['TANGGAL', tglForm(f.tanggal)]].forEach((r, i) => { tulis(r[0], c2 + 1.4, y + 4 + i * 6.2); tulis(': ' + aman(r[1]), c2 + 15, y + 4 + i * 6.2); }); tulis('SHIFT : ' + aman(f.shift), c3 + 1.4, y + 4); tulis('HAL : ' + hal, c3 + 1.4, y + 10.2); doc.addImage(L2, 'PNG', c4 + 5, y + 2, 30, 8.3, 'logo2'); y += 12.4;
      fon('bolditalic', 7); kotak(X0, y, X1, 4.6); tulis('DARI : ' + aman(K.dari), X0 + 1.4, y + 3.2); tulis('KEPADA : ' + aman(K.kepada), X0 + 76, y + 3.2); tulis('TEMBUSAN : ' + aman(K.tembusan), X0 + 196, y + 3.2); y += 4.6;
      kotak(X0, y, XK, 5); kotak(XK, y, XM, 5); kotak(XM, y, X1, 5); fon('bold', 8); tulis('NO', (X0 + XK) / 2, y + 3.5, { align: 'center' }); fon('bold', 9); tulis('INSTRUKSI KERJA', (XK + XM) / 2, y + 3.6, { align: 'center' }); tulis('LAPORAN PELAKSANAAN', (XM + X1) / 2, y + 3.6, { align: 'center' }); y += 5;
      if (f.plan && !lanjut) y = plan(y);
      C.forEach(c => { let s = 7.2; fon('bold', s); while (doc.getTextWidth(c.t) > c.w - 1 && s > 5) { s -= .2; doc.setFontSize(s); } kotak(c.x, y, c.x + c.w, HT, '#BFBFBF'); tulis(c.t, c.x + c.w / 2, y + 3.2, { align: 'center' }); });
      if (!lanjut) { fon('bold', 7); tulis(f.plan ? '2' : '1', (X0 + XK) / 2, y + 3.2, { align: 'center' }); } [X0, X1].forEach(x => doc.line(x, y, x, y + HT)); return y + HT;
    }
    function plan(y) {
      const P = f.plan, a = P.a, kt = P.kotak, h = HP - 1.2, hr = h / 4, w0 = kt.length ? 167 : 104, s = (XM - XK) / 167, c = [0, 23, 55, 75, 93, 104].concat(kt.length ? [136, 167] : []).map(x => XK + x * s), akhir = XK + w0 * s;
      fon('bold', 7); tulis('1', (X0 + XK) / 2, y + 7.6, { align: 'center' }); doc.setLineWidth(.15); c.slice(1).forEach(x => { if (x < XM - .1) doc.line(x, y, x, y + h); }); [1, 2, 3].forEach(i => doc.line(c[1], y + i * hr, i === 1 ? akhir : c[5], y + i * hr));
      const tg = (t, i, r) => tulis(aman(t), (c[i] + c[i + 1]) / 2, y + r * hr + 2.4, { align: 'center' }), kn = (t, i, r) => tulis(aman(t), c[i + 1] - 1.2, y + r * hr + 2.4, { align: 'right' });
      tulis(['PLAN PRODUKSI', 'DAILY'], (c[0] + c[1]) / 2, y + h / 2 - .3, { align: 'center' }); ['Monthly', 'Daily', 'Satuan'].concat(kt.map(k => k[0])).forEach((t, i) => tg(t, i + 2, 0));
      [[P.nama, V(a.bulan), V(a.hari)], ['Achievement MTD', V(a.mtd), V(a.achv)], ['Remaining', P.sisa[0], P.sisa[1]]].forEach((r, i) => { tulis(r[0], c[1] + 1.2, y + (i + 1) * hr + 2.4); kn(r[1], 2, i + 1); kn(r[2], 3, i + 1); tg('Ton', 4, i + 1); });
      kt.forEach((k, i) => k.slice(1).forEach((t, n) => tulis(aman(t), (c[5 + i] + c[6 + i]) / 2, y + hr + 4 + n * 3.5, { align: 'center' }))); doc.setLineWidth(.2); [X0, XK, XM, X1].forEach(x => doc.line(x, y, x, y + HP)); doc.line(XK, y + h, XM, y + h); return y + HP;
    }
    /** Nama yang dituju dengan tempat parafnya masing-masing. */
    function paraf(L, x, y, lb) {
      let s = 7; const kr = n => '(' + ' '.repeat(n) + ')', tl = (u, n) => { fon('bold', u); return L.reduce((t, o) => t + doc.getTextWidth(aman(o) + ' ' + kr(n)) + 3, 0); }; let n = 24; while (n > 12 && tl(s, n) > lb) n -= 2; while (s > 5 && tl(s, n) > lb) s = Math.round((s - .2) * 10) / 10;
      fon('bold', s); L.forEach(o => { const t = aman(o) + ' ' + kr(n); tulis(t, x, y); x += doc.getTextWidth(t) + 3; });
    }
    f.lembar.forEach((B, bi) => {
      const A = dokumen(B.areas); pas(A); const u = U(); if (bi) doc.addPage(); let y = kepala(false), awal = y, mulai = y; // mulai: awal garis tegak kolom di bawah pita area
      const ruas = () => { if (mulai < y) C.slice(1).forEach(c => doc.line(c.x, mulai, c.x, y)); }, tutup = yy => { const y0 = y; y = yy; ruas(); y = y0; [X0, XK, XM, X1].forEach(x => doc.line(x, awal, x, yy)); doc.line(X0, yy, X1, yy); }, ganti = () => { tutup(y); doc.addPage(); y = awal = mulai = kepala(true); };
      A.forEach(a => {
        const pita = l => { ruas(); doc.setFillColor('#E8E8E8'); doc.rect(XK, y, XM - XK, u.hb, 'F'); doc.line(XK, y, XM, y); fon('bold', Math.min(u.k + .3, 7.6)); tulis(aman(a.nama) + (l ? ' (lanjutan)' : ''), XK + 1, y + u.hb * .72); y += u.hb; mulai = y; doc.line(XK, y, XM, y); };
        const J = a.jobs.map(ukur), p = perlu(a); if (y + u.hb + Math.max(J[0] ? J[0].t : 0, p) > BW) ganti(); pita(false); const y1 = y, h1 = hal, yb = y1 + u.jb / 2 + tambah / 2 + u.lk * .78; // garis dasar baris pertama: area, pengawas, dan pekerjaan pertama sejajar
        const kt = ketA(a); fon('normal', u.q); kt.forEach((s, i) => tulis(s, C[0].x + 1, yb + i * u.lp));
        let yw = yb; awas(a).forEach(w => { fon('normal', u.p); w.n.forEach((s, i) => tulis(s, C[2].x + 1, yw + i * u.lp)); fon('normal', u.q); w.q.forEach((s, i) => tulis(s, C[3].x + 1, yw + i * u.lp)); yw += w.t; });
        a.jobs.forEach((j, n) => {
          const b = J[n], t = b.t + tambah; if (y + t > BW) { ganti(); pita(true); } else if (n) { doc.setDrawColor('#C4C4C4'); doc.setLineWidth(.1); doc.line(C[1].x, y, C[2].x, y); doc.line(C[4].x, y, XM, y); doc.setDrawColor('#222222'); doc.setLineWidth(.2); } // garis tipis: PIC, risiko, dan dokumen terbaca sebaris dengan pekerjaannya
          const ya = y + u.jb / 2 + tambah / 2; fon('normal', u.k); tulis(j.no + '.', C[1].x + 4.4, ya + u.lk * .78, { align: 'right' }); b[1].L.forEach((s, i) => tulis(s, C[1].x + 5.6, ya + u.lk * .78 + i * u.lk));
          if (f.pic) b[iPic].L.forEach((s, i) => { fon('normal', s[1] ? u.q : u.p); tulis(s[0], C[iPic].x + 1, ya + u.lk * .78 + i * u.lp); }); fon('normal', u.d); b[iR].L.forEach((s, i) => tulis(s, C[iR].x + 1, ya + u.lk * .78 + i * u.ld)); b[iD].L.forEach((s, i) => tulis(s, C[iD].x + 1, ya + u.lk * .78 + i * u.ld)); y += t;
        });
        if (h1 === hal) y = Math.max(y, y1 + p);
      });
      if (y > BW - KAKI) ganti(); y = BW - KAKI; tutup(y); // kaki dokumen selalu di halaman terakhir lembarnya
      kotak(X0, y, XM, HC); kotak(XM, y, X1, HC); fon('bold', 6.8); tulis('CATATAN :', X0 + 1.4, y + 3.4); if (kiri.length) doc.text(kiri, X0 + 20, y + 3.4); tulis('CATATAN :', XM + 1.4, y + 3.4); fon('normal', 6.4); if (kanan.length) doc.text(kanan, XM + 18, y + 3.4); y += HC;
      kotak(X0, y, XM, 11); kotak(XM, y, X1, 11); fon('bold', 7); tulis('DIBUAT OLEH', X0 + 1.4, y + 4.4); tulis(':', X0 + 22, y + 4.4); paraf([String(f.dibuat || '').toUpperCase()], X0 + 24, y + 4.4, 120); fon('bold', 7); tulis('KEPADA', X0 + 1.4, y + 8.8); tulis(':', X0 + 22, y + 8.8); paraf(kiriOrang(f), X0 + 24, y + 8.8, XM - X0 - 25);
      fon('bold', 7); tulis('DILAPORKAN OLEH  :', XM + 1.4, y + 4.4); tulis('SHIFT  : ' + aman(f.shiftLapor), XM + 1.4, y + 8.8); tulis('PARAF : (                    )', X1 - 2, y + 8.8, { align: 'right' });
    });
    const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(5.8); doc.setTextColor('#666666'); tulis('Dibuat dari HARPA ' + (window.APP_VER || '') + ' - halaman ' + i + ' dari ' + n, X0, BW + 2.8); if (K.rev) { fon('italic', 6); tulis('REVISI : ' + aman(K.rev), X1, BW + 2.8, { align: 'right' }); } }
    simpan(doc.output('blob'), nama + '.pdf');
  }

  // ================================================================ EXCEL
  async function excel(f, nama) {
    await muat('js/lib/exceljs.min.js?v=4.4.0', () => window.ExcelJS);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), K = f.K, TN = 'Times New Roman', wb = new ExcelJS.Workbook(); wb.creator = 'HARPA';
    const g1 = wb.addImage({ base64: L1, extension: 'png' }), g2 = wb.addImage({ base64: L2, extension: 'png' }), T1 = { style: 'thin', color: { argb: 'FF222222' } }, TP = { style: 'hair', color: { argb: 'FF888888' } };
    // A NO | B area | C no | D activity | E pengawas | F kompetensi | (G PIC) | profil risiko | JSA/INK/STD (dua kolom) | tiga kolom laporan
    const LB0 = [6, 17, 5, f.pic ? 58 : 76, 21, 26].concat(f.pic ? 28 : [], [28, 24, 24], [31, 17, 30]), cR = f.pic ? 8 : 7, cD = cR + 1, cL = cD + 1, cM = cL + 1, cZ = cM + 2;
    // Excel tidak menghitung tinggi baris sendiri: jumlah barisnya ditaksir dari lebar huruf Times (em) dan lebar kolom (1 satuan = 7 px)
    const em = c => /[a-z]/.test(c) ? (/[ijlt]/.test(c) ? .29 : /[mw]/.test(c) ? .76 : .46) : /[A-Z]/.test(c) ? (c === 'I' ? .35 : .69) : /[0-9_+&-]/.test(c) ? .5 : /[ .,:;/()|'\u00a0]/.test(c) ? .28 : .6, muatP = lb => (lb * 7 + 5) * .75 - 5;
    const barisX = (t, lb, uk) => String(t || '').split('\n').reduce((n, s) => { let x = 0, k = 1; s.split(' ').forEach(w => { const p = Array.from(w).reduce((q, c) => q + em(c), 0) * uk * 1.03; if (x && x + p > muatP(lb)) { k++; x = 0; } x += p + .25 * uk; }); return n + k; }, 0), tebal = (t, lb, uk) => t ? barisX(t, lb, uk) * uk * 1.2 : 0;
    f.lembar.forEach(B => {
      const A = dokumen(B.areas), ws = wb.addWorksheet(tglSheet(f.tanggal) + '_PKH' + (B.nama ? ' ' + B.nama : ''), { views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: .25, right: .25, top: .25, bottom: .35, header: .1, footer: .15 } }, headerFooter: { oddFooter: '&L&7Dibuat dari HARPA ' + (window.APP_VER || '') + '&R&7' + (K.rev ? 'REVISI : ' + String(K.rev).replace(/&/g, '&&') : 'Halaman &P dari &N') } });
      const tinggi = (r, h) => { ws.getRow(r).height = Math.min(h, 400); };
      const teksA = w => (w[0] ? w[0] + ' : ' : '') + String(w[1] || '').toUpperCase(), kmp = w => w[1] && w[2] !== undefined ? w[2] || '-' : '';
      /** Pengawas dan kompetensinya sejajar: Shift 1 di paruh atas area, Shift 2 di paruh bawah → [[baris awal, akhir (di dalam area), nama, kompetensi]]. */
      const blokA = a => { const W = a.awas, n = a.jobs.length; return W.length > 1 && n >= W.length ? W.map((w, i) => [Math.round(i * n / W.length), Math.round((i + 1) * n / W.length) - 1, teksA(w), kmp(w)]) : [[0, n - 1, W.map(teksA).join('\n'), W.map(w => (W.length > 1 && kmp(w) ? w[0] + ' : ' : '') + kmp(w)).filter(Boolean).join('\n')]]; };
      /** Tinggi baris pekerjaan setiap area bila hurufnya F kali ukuran dasar (activity 12, nama 11, lainnya 10, kompetensi PIC 9) pada lebar kolom L. */
      const susun = (F, L) => A.map(a => { const T = a.jobs.map(j => Math.max(tebal(j.kerja, L[3], 12 * F), tebal(j.at.join('\n'), L[cD - 1] + L[cL - 1], 10 * F), tebal(j.risiko, L[cR - 1], 10 * F), f.pic ? (j.pic || []).reduce((n, x) => n + tebal(x[0], L[6], (x[1] ? 9 : 11) * F), 0) : 0, 14 * F) + 4 * F); blokA(a).forEach(b => { let t = 0; for (let q = b[0]; q <= b[1]; q++) t += T[q]; const k = Math.max(tebal(b[2], L[4], 11 * F), tebal(b[3], L[5], 10 * F)) + 4 * F - t; if (k > 0) T[b[1]] += k; }); return T; });
      // Dicetak satu halaman: dicari ukuran huruf (F) dan pelebaran kolom (M) yang hasil cetaknya paling besar. Sisa tinggi halaman dibagi ke semua pekerjaan
      const PW = 806, PH = 545, tetap = 172 + (f.plan ? 75 : 0) + 19 * A.length, jml = H => H.reduce((n, T) => n + T.reduce((x, y) => x + y, 0), 0), luas = L => L.reduce((x, y) => x + (y * 7 + 5) * .75, 0); let F = 1, H, LB = LB0, Z = 1, skala = 0; // Z: pembesaran kepala dan kaki dokumen
      [1, 1.15, 1.3, 1.45, 1.6].forEach(M => { const L = LB0.map((x, i) => i === 3 || i === cR - 1 || i >= cD - 1 ? Math.round(x * M) : x); for (let q = 1; q <= 1.61; q += .1) { const h = susun(q, L), z = Math.min(q, M * 1.05), k = q * Math.min(PW / luas(L), PH / (tetap * z + jml(h))); if (k > skala + .002) { skala = k; F = q; H = h; LB = L; Z = z; } } });
      const lega = Math.max(0, Math.min(16, (luas(LB) * PH / PW - tetap * Z - jml(H)) / rata(H).length)); H = H.map(T => T.map(t => t + lega)); ws.columns = LB.map(x => ({ width: x }));
      /** o.g = garis: '' semua sisi, atau huruf sisi yang dipakai (l r t b); o.p = garis bawah tipis antarpekerjaan. */
      const sel = (r1, c1, r2, c2, v, o) => { o = o || {}; const p = o.g === undefined ? 'lrtb' : o.g; if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const b = {}; if (/t/.test(p) && r === r1) b.top = T1; if (/b/.test(p) && r === r2) b.bottom = T1; if (o.p && r === r2) b.bottom = TP; if (/l/.test(p) && c === c1) b.left = T1; if (/r/.test(p) && c === c2) b.right = T1; ws.getCell(r, c).style = { border: b }; } const s = ws.getCell(r1, c1); s.value = v === undefined ? '' : v; s.font = { name: TN, size: o.x ? o.s : Math.round((o.s || 11) * Z * 2) / 2, bold: !!o.b, italic: !!o.i }; s.alignment = { horizontal: o.h || 'left', vertical: o.v || 'middle', wrapText: true, indent: o.n || 0 }; if (o.bg) for (let c = c1; c <= c2; c++) ws.getCell(r1, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + o.bg } }; if (o.nf) s.numFmt = o.nf; return s; };
      const TB = { b: 1, h: 'center' }, KY = (t, p) => ({ richText: rata(t.map((x, i) => [{ text: (i ? '\n' : '') + x, font: { name: TN, size: p[i] * Z, bold: true } }])) });
      tinggi(1, 11 * Z); sel(1, 1, 1, cZ, K.form ? 'FORM NO. ' + K.form : '', { s: 8, i: 1, h: 'right', g: '' }); tinggi(2, 25 * Z); tinggi(3, 25 * Z); tinggi(4, 18 * Z); tinggi(5, 20 * Z);
      sel(2, 1, 3, 4, KY([K.pt, 'JOBSITE : ' + K.site], [12, 9]), { n: Math.round(14 * Z) }); ws.addImage(g1, { tl: { col: .15, row: 1.55 }, ext: { width: 100 * Z, height: 33 * Z }, editAs: 'oneCell' }); sel(2, 5, 3, cL, K.judul, { s: 22, b: 1, h: 'center' });
      sel(2, cM, 2, cM, 'LOKASI : ' + K.lokasi, { b: 1 }); sel(3, cM, 3, cM, 'TANGGAL : ' + tglForm(f.tanggal), { b: 1 }); sel(2, cM + 1, 2, cM + 1, 'SHIFT : ' + f.shift, { b: 1 }); sel(3, cM + 1, 3, cM + 1, 'HAL : ' + (f.lembar.indexOf(B) + 1), { b: 1 }); sel(2, cZ, 3, cZ, ''); ws.addImage(g2, { tl: { col: cZ - 1 + .15, row: 1.35 }, ext: { width: 170 * Z, height: 47 * Z }, editAs: 'oneCell' });
      sel(4, 1, 4, 4, 'DARI : ' + K.dari, { b: 1, i: 1 }); sel(4, 5, 4, cL, 'KEPADA : ' + K.kepada, { b: 1, i: 1 }); sel(4, cM, 4, cZ, 'TEMBUSAN : ' + K.tembusan, { b: 1, i: 1 });
      sel(5, 1, 5, 1, 'NO', { b: 1, h: 'center', s: 12 }); sel(5, 2, 5, cL, 'INSTRUKSI KERJA', { b: 1, h: 'center', s: 13 }); sel(5, cM, 5, cZ, 'LAPORAN PELAKSANAAN', { b: 1, h: 'center', s: 13 });
      let r = 6;
      if (f.plan) { // angka asli; Remaining = rumus kecuali diketik manual
        const P = f.plan, a = P.a, nf = '#,##0;(#,##0);0', isiN = v => ada(v) ? +v : '', kt = P.kotak, c0 = 8 + kt.length; [6, 7, 8, 9].forEach(q => tinggi(q, 17 * Z)); tinggi(10, 7);
        sel(6, 1, 9, 1, 1, TB); sel(6, 2, 9, 3, 'PLAN PRODUKSI DAILY', TB); ['', 'Monthly', 'Daily', 'Satuan'].concat(kt.map(k => k[0])).forEach((t, i) => sel(6, 4 + i, 6, 4 + i, t, TB));
        [[P.nama, a.bulan, a.hari], ['Achievement MTD', a.mtd, a.achv]].forEach((x, i) => { sel(7 + i, 4, 7 + i, 4, x[0], { b: 1 }); [1, 2].forEach(n => sel(7 + i, 4 + n, 7 + i, 4 + n, isiN(x[n]), { b: 1, h: 'right', nf })); sel(7 + i, 7, 7 + i, 7, 'Ton', TB); });
        sel(9, 4, 9, 4, 'Remaining', { b: 1 }); [['E', a.mtd, a.bulan, 5, a.sisaB], ['F', a.achv, a.hari, 6, a.sisaH]].forEach(k => sel(9, k[3], 9, k[3], ada(k[4]) ? +k[4] : ada(k[1]) && ada(k[2]) ? { formula: k[0] + '8-' + k[0] + '7', result: k[1] - k[2] } : '', { b: 1, h: 'right', nf })); sel(9, 7, 9, 7, 'Ton', TB);
        kt.forEach((k, i) => sel(7, 8 + i, 9, 8 + i, k[1] + '\n' + k[2], TB)); if (c0 <= cL) sel(6, c0, 9, cL, ''); sel(10, 1, 10, 1, '', { g: 'lr' }); sel(10, 2, 10, cL, '', { g: 'lr' }); r = 11;
      }
      const rT = r; tinggi(r, 19 * Z); const hd = (c1, c2, t) => { const w = LB.slice(c1 - 1, c2).reduce((x, y) => x + y, 0); sel(r, c1, r, c2, t, Object.assign({ bg: 'BFBFBF', x: 1, s: Math.floor(Math.min(11 * Z, muatP(w) / (Array.from(t).reduce((q, c) => q + em(c), 0) * 1.12)) * 2) / 2 }, TB)); }; // judul kolom selalu satu baris
      hd(2, 2, 'Area'); hd(3, 4, 'Activity'); hd(5, 5, 'Pengawas'); hd(6, 6, 'Kompetensi Pengawas'); if (f.pic) hd(7, 7, 'PIC'); hd(cR, cR, 'Profil Resiko'); hd(cD, cL, 'JSA/INK/STD Pendukung Pekerjaan'); r++;
      A.forEach((a, ai) => {
        tinggi(r, 15 * F + 2); sel(r, 2, r, cL, a.nama, { b: 1, bg: 'E8E8E8', x: 1, s: Math.round(11 * F) }); r++; const r0 = r, n = a.jobs.length, u = x => Math.round(x * F * 2) / 2;
        a.jobs.forEach((j, i) => {
          const p = i < n - 1; tinggi(r, H[ai][i]); sel(r, 3, r, 3, j.no + '.', { g: 'l', h: 'right', v: 'top', p, x: 1, s: u(12) }); sel(r, 4, r, 4, j.kerja, { g: 'r', v: 'top', p, x: 1, s: u(12) });
          if (f.pic) sel(r, 7, r, 7, (j.pic || []).length ? { richText: j.pic.map((x, k) => ({ text: (k ? '\n' : '') + x[0], font: { name: TN, size: u(x[1] ? 9 : 11) } })) } : '', { g: 'lr', v: 'top', p }); sel(r, cR, r, cR, j.risiko || '', { g: 'lr', v: 'top', x: 1, s: u(10), p }); sel(r, cD, r, cL, j.at.join('\n'), { g: 'lr', v: 'top', x: 1, s: u(10), p }); r++;
        });
        blokA(a).forEach(b => { sel(r0 + b[0], 5, r0 + b[1], 5, b[2], { v: 'top', x: 1, s: u(11) }); sel(r0 + b[0], 6, r0 + b[1], 6, b[3], { v: 'top', x: 1, s: u(10) }); }); sel(r0, 2, r - 1, 2, a.ket.join('\n'), { v: 'top', x: 1, s: u(10) });
      });
      sel(rT, 1, r - 1, 1, f.plan ? 2 : 1, { b: 1, h: 'center', v: 'top' }); sel(6, cM, r - 1, cZ, '');
      const lbK = LB.slice(0, cL).reduce((x, y) => x + y, 0), lbM = LB.slice(cL).reduce((x, y) => x + y, 0), kr = '(                              )', tk = 'KEPADA : ' + kiriOrang(f).map(x => x + '  ' + kr).join('     '), ck = 'CATATAN : ' + K.catatan, cr = 'CATATAN : ' + (f.kanan || '');
      tinggi(r, Math.max(28 * Z, tebal(ck, lbK * .9, 11 * Z) + 6, tebal(cr, lbM * .9, 11 * Z) + 6)); sel(r, 1, r, cL, ck, { b: 1, v: 'top' }); sel(r, cM, r, cZ, cr, { b: 1, v: 'top' }); r++;
      tinggi(r, 24 * Z); tinggi(r + 1, Math.max(24 * Z, tebal(tk, lbK * .9, 11 * Z) + 8)); sel(r, 1, r, cL, 'DIBUAT OLEH : ' + String(f.dibuat || '').toUpperCase() + '     PARAF :  ' + kr, { b: 1 }); sel(r + 1, 1, r + 1, cL, tk, { b: 1 });
      sel(r, cM, r, cM + 1, 'DILAPORKAN OLEH : ', { b: 1 }); sel(r + 1, cM, r + 1, cM + 1, 'SHIFT : ' + f.shiftLapor, { b: 1 }); sel(r, cZ, r + 1, cZ, 'PARAF :', { b: 1, v: 'top' }); ws.pageSetup.printArea = 'A1:' + ws.getColumn(cZ).letter + (r + 1);
    });
    simpan(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nama + '.xlsx');
  }
  return { pdf, excel };
})();
