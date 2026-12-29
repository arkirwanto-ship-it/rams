/* HARPA V1.6.2 — dokumen PKH & LPH untuk Produksi Hauling RTP (pdfRtp, excelRtp) dan Port Management (pdfPort, excelPort).
   RTP mengikuti form PKH RTP Desember 2026; Port memakai susunan V1.6. Kiri: plan produksi dan kegiatan per area. Kanan: laporan pelaksanaan.
   Dimuat hanya saat tombol unduh ditekan; memakai alat bersama dari js/dokumen.js. */
window.SubDok = (() => {
  const { muat, gambar, simpan, kop, tglDok, WARNA } = Dok.alat;
  const CAT_RTP = 'CHECKLIST OPERASIONAL HAULING DAN TES FATIGUE WAJIB DIBUAT & DITANDATANGANI SERTA WAJIB DIPENDINGKAN KE SPV/GL SHIFT BERIKUTNYA';
  const V = v => v === '' || v == null ? '-' : fNum(v, v % 1 ? 2 : 0);
  const kepada = d => { const t = [d.s1.length ? d.s1.join(', ') + ' (Shift 1)' : '', d.s2.length ? d.s2.join(', ') + ' (Shift 2)' : ''].filter(Boolean).join(' & '); return !t ? '' : t.length > 74 ? 'PENGAWAS AREA, LIHAT KOLOM PENGAWAS' : t.toUpperCase(); };
  function siapPort(d) {
    const K = kop({ jenis: d.jenis, set: d.set }), S = d.set || {}, a = d.angka || {}, lph = d.jenis === 'LPH';
    K.lokasi = S.DOK_LOKASI_PORT || 'Port'; K.form = lph ? S.DOK_FORM_LPH_PORT || '' : S.DOK_FORM_PORT || '';
    K.catatan = [S.DOK_CATATAN_PORT || '', a.catatan].filter(Boolean).join('. ');
    const plan = [['BARGING', V(a.bulan), V(a.hari)], ['ACHIEVEMENT MTD', V(a.mtd), V(a.achv)], ['REMAINING', d.sisa[0] || '-', d.sisa[1] || '-']];
    return { K, plan, lph };
  }

  // ================================================================ dipakai bersama
  const simpanXlsx = async (wb, nama) => simpan(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nama + '.xlsx');
  function lampirFoto(wb, d) {
    if (!d.foto.length) return; const TN = 'Times New Roman';
    const wf = wb.addWorksheet('FOTO', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }); wf.columns = [44, 44, 44].map(x => ({ width: x })); wf.getCell(1, 1).value = 'LAMPIRAN FOTO ' + d.judul.toUpperCase() + ', ' + tglDok(d.tanggal) + ' SHIFT ' + d.shift; wf.getCell(1, 1).font = { name: TN, size: 12, bold: true };
    d.foto.forEach((f, i) => { const br = 2 + Math.floor(i / 3) * 2, W = 300, H = 225, s = Math.min(W / f.data.w, H / f.data.h); wf.getRow(br).height = 176; wf.getRow(br + 1).height = 18; wf.addImage(wb.addImage({ base64: f.data.url, extension: 'jpeg' }), { tl: { col: (i % 3) + .02, row: br - 1 + .02 }, ext: { width: f.data.w * s, height: f.data.h * s }, editAs: 'oneCell' }); const c = wf.getCell(br + 1, (i % 3) + 1); c.value = f.ket; c.font = { name: 'Arial', size: 9 }; });
  }

  // ================================================================ PKH & LPH RTP (V1.6.2)
  // Mengikuti form PKH RTP Desember 2026: plan produksi (No 1), lalu Area, Activity, Dist/AREA, Pengawas, JSA/INK/STD (No 2) di kiri dan
  // LAPORAN PELAKSANAAN di kanan. PKH: bagian kanan kosong seperti formnya. LPH: bagian kanan berisi status dan hasil.
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const tglForm = t => t.slice(8, 10) + '-' + BLN[+t.slice(5, 7) - 1] + '-' + t.slice(0, 4), K0 = v => v === '' || v == null ? '' : V(v);
  /** Tebal seperti di formnya: observasi & WUC tebal, custodian tebal miring. */
  const gaya = t => /^custodian/i.test(t) ? 'bolditalic' : /^observasi dan inspeksi/i.test(t) || /\bWUC\b/i.test(t) ? 'bold' : 'normal';
  function siapRtp(d) {
    const S = d.set || {}, lph = d.jenis === 'LPH', K = kop({ jenis: d.jenis, set: S }), a = d.angka || {}, dicetak = {};
    K.lokasi = S.DOK_LOKASI_RTP || 'Hauling Road'; K.form = lph ? S.DOK_FORM_LPH_RTP || '' : S.DOK_FORM_RTP === undefined ? 'PROD06F-009' : S.DOK_FORM_RTP; K.rev = lph ? '' : S.DOK_REVISI_RTP === undefined ? '1' : S.DOK_REVISI_RTP;
    K.catatan = [S.DOK_CATATAN_RTP || CAT_RTP, lph ? a.catatan : ''].filter(Boolean).join('. '); K.kanan = lph ? d.catatan : a.catatan || '';
    const akhir = d.areas.reduce((n, x, i) => x.luar || x.area === 'DI LUAR RENCANA' ? n : i, -1); // kotak patrol di samping area terakhir, seperti di formnya
    // Dokumen yang sama muncul di keempat area: nomor + judul pada kemunculan pertama, sesudahnya nomornya saja
    const areas = d.areas.map((x, i) => Object.assign({}, x, { jobs: x.jobs.map(j => { const p = [], s = []; (j.dok || []).forEach(k => { if (dicetak[k[0]]) s.push(k[1].replace(/ /g, '\u00a0')); else { dicetak[k[0]] = 1; p.push(k[0]); } }); return Object.assign({}, j, { jsa: p.concat(i === akhir && d.patrol.length ? s : s.length ? s.join(', ') : [], j.dok && !j.dok.length ? '-' : []) }); }) }));
    const uh = (d.patrol || []).find(p => /unit\s*head/i.test(p.judul)), k = uh ? [uh.s1 && uh.s1 + ' (Shift 1)', uh.s2 && uh.s2 + ' (Shift 2)'].filter(Boolean).join(' & ').toUpperCase() : '';
    const box = (d.patrol || []).map(p => [p.judul.toUpperCase(), 'S1 : ' + (p.s1 || '').toUpperCase(), 'S2 : ' + (p.s2 || '').toUpperCase()]);
    return { lph, K, a, areas, box: akhir < 0 ? [] : box, akhir, kepada: k || kepada(d) };
  }
  /** Isi kolom Pengawas satu area: [teks, kompetensi?]. PKH tetap mencetak "S1 :" yang belum diisi, supaya bisa ditulis tangan. */
  const awasRtp = (a, lph) => [['S1', a.s1, a.k1], ['S2', a.s2, a.k2]].reduce((o, s) => o.concat(s[1] || (!lph && a.km !== undefined) ? [[s[0] + ' : ' + String(s[1] || '').toUpperCase(), 0]] : [], s[1] && s[2] !== undefined ? [['Kompetensi : ' + (s[2] || '-'), 1]] : []), []);

  async function pdfRtp(d, nama) {
    await muat('js/lib/jspdf.umd.min.js?v=4.2.1', () => window.jspdf);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), { lph, K, a, areas, box, akhir, kepada: kpd } = siapRtp(d);
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const X0 = 7, X1 = 290, Y0 = 7, BW = 204, XK = 13, XP = lph ? 74 : 95, XJ = XP + (lph ? 27 : 34), XM = lph ? 163 : 191, XH = XM + 20, LBX = lph ? 31 : 34; // NO | kegiatan | pengawas | JSA/INK/STD | laporan (LPH: status, hasil)
    const aman = s => String(s == null ? '' : s).normalize('NFC').replace(/[–—]/g, '-').replace(/³/g, '3').replace(/→/g, '->').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x09\x0a\x20-\x7e\xa0-\xff]/g, '');
    const fon = (f, st, uk, w) => { doc.setFont(f, st); doc.setFontSize(uk); doc.setTextColor('#' + (w || '000000')); }, tulis = (s, x, y, o) => doc.text(s, x, y, o), T = 'times', H = 'helvetica';
    const kotak = (x1, y, x2, h, isi) => { if (isi) { doc.setFillColor(isi); doc.rect(x1, y, x2 - x1, h, 'FD'); } else doc.rect(x1, y, x2 - x1, h); }, pecah = (s, lb) => aman(s) ? doc.splitTextToSize(aman(s), lb) : [], rata = L => [].concat.apply([], L);
    doc.setDrawColor('#222222'); doc.setLineWidth(.2);
    let uk = 7.6, hal = 0; const U = () => ({ k: uk, d: uk * .84, p: Math.min(uk, 7), b: Math.min(uk, 6), lk: uk * .405, ld: uk * .84 * .425, lp: Math.min(uk, 7) * .42, lb: Math.min(uk, 6) * .43, jb: uk * (lph ? .16 : .08), hb: uk * .52 }); // k = kegiatan, d = dokumen, p = pengawas; l* = tinggi baris
    const lebarD = i => XM - XJ - (box.length && i === akhir ? LBX + 1.8 : 2.2);
    const ukur = (j, i) => { const u = U(); fon(T, gaya(j.kerja), u.k); const k = pecah(j.kerja, XP - XK - 8.6); fon(H, 'normal', u.d); const at = rata(j.jsa.map(t => pecah(t, lebarD(i)))); let h = [], s = []; if (lph) { fon(H, 'normal', u.d); h = rata(j.hasil.map(t => pecah((j.hasil.length > 1 ? '- ' : '') + t, X1 - XH - 2.4))); fon(H, 'bold', u.d); s = pecah(j.status, XH - XM - 2.2); } return { k, at, h, s, t: Math.max(Math.max(k.length, 1) * u.lk, Math.max(at.length, h.length, s.length) * u.ld) + u.jb }; };
    const awas = x => { const u = U(), o = []; awasRtp(x, lph).forEach(t => { fon(T, 'normal', t[1] ? u.p * .88 : u.p); pecah(t[0], XJ - XP - 2).forEach(s => o.push([s, t[1]])); }); return o; };
    const kotakP = () => { const u = U(), o = []; box.forEach((b, n) => { b.forEach((t, m) => { fon(T, m ? 'normal' : 'bold', u.b); pecah(t, LBX - 2).forEach(s => o.push([s, m ? 0 : 1, n && !m && !o.some(x => x[3] === n) ? 1 : 0, n])); }); }); return o; }, tinggiP = o => o.reduce((n, x) => n + (x[2] ? 1 : 0), 0) * .8 + o.length * U().lb + 1.6;
    const butuh = (x, i) => { const n = awas(x).length; return Math.max(n ? n * U().lp + 1.2 : 0, box.length && i === akhir ? tinggiP(kotakP()) : 0); };
    const HK = 12.4 + 4.6 + 5, HP = 13.2, HS = 1.2, HT = 4.4; fon(T, 'bold', 6.8); const cKi = pecah(K.catatan, XM - X0 - 24).slice(0, 4); fon(H, 'normal', 6.2); const cKa = pecah(K.kanan, X1 - XM - 22).slice(0, 7), HC = Math.max(cKi.length * 2.8, cKa.length * 2.6, 4) + 2.2, KAKI = HC + 11;
    // PKH satu halaman seperti formnya. Huruf form aslinya di A4 kira-kira 4,2 pt; di sini paling kecil 4,9 pt, dan bila tetap tidak muat dipakai ukuran normal dengan halaman lanjutan.
    /** Jumlah halaman pada ukuran huruf uk; urutannya sama dengan penggambaran di bawah. */
    const lembar = () => { let n = 1, y = Y0 + HK + HP + HS + HT; const u = U(), baru = () => { n++; y = Y0 + HK + HT; }; areas.forEach((x, i) => { const J = x.jobs.map(j => ukur(j, i).t), perlu = butuh(x, i); if (y + u.hb + Math.max(J[0] || 0, perlu) > BW) baru(); y += u.hb; const y1 = y, n1 = n; J.forEach(t => { if (y + t > BW) { baru(); y += u.hb; } y += t; }); if (n1 === n) y = Math.max(y, y1 + perlu); }); return y > BW - KAKI ? n + 1 : n; };
    if (lph) { uk = 7; const n = lembar(); for (uk = 6.8; uk > 5.9; uk = Math.round((uk - .2) * 10) / 10) if (lembar() < n) break; if (lembar() >= n) uk = 7; } // LPH: huruf dikecilkan sedikit hanya bila itu menghemat satu halaman
    else { while (uk > 4.89 && lembar() > 1) uk = Math.round((uk - .1) * 10) / 10; if (lembar() > 1) uk = 7; }
    const u = U();

    function kepala(lanjut) {
      hal++; let y = Y0;
      if (K.form) { fon(T, 'italic', 6); tulis('FORM NO. ' + aman(K.form), X1, y - 1.3, { align: 'right' }); }
      doc.setLineWidth(.35); kotak(X0, y, X1, 12.4); doc.setLineWidth(.2);
      doc.addImage(L1, 'PNG', X0 + 1.6, y + 3.1, 19, 6.2, 'logo1'); fon(T, 'bold', 8); tulis(aman(K.pt), X0 + 22.4, y + 5.2); fon(T, 'bold', 6.6); tulis('JOBSITE : ' + aman(K.site), X0 + 22.4, y + 9.4);
      const c1 = X0 + 76, c2 = X0 + 180, c3 = c2 + 44, c4 = c3 + 20; [c1, c2, c3, c4].forEach(c => doc.line(c, y, c, y + 12.4)); doc.line(c2, y + 6.2, c4, y + 6.2);
      fon(T, 'bold', 15); tulis(K.judul, (c1 + c2) / 2, y + (lph ? 6.2 : 8), { align: 'center' }); if (lph) { fon(T, 'bold', 8); tulis(aman(d.judul).toUpperCase(), (c1 + c2) / 2, y + 10.4, { align: 'center' }); }
      fon(T, 'bold', 7); [['LOKASI', K.lokasi], ['TANGGAL', tglForm(d.tanggal)]].forEach((r, i) => { tulis(r[0], c2 + 1.4, y + 4 + i * 6.2); tulis(': ' + aman(r[1]), c2 + 15, y + 4 + i * 6.2); }); tulis('SHIFT : ' + d.shift, c3 + 1.4, y + 4); tulis('HAL : ' + hal, c3 + 1.4, y + 10.2);
      doc.addImage(L2, 'PNG', c4 + 5, y + 2, 30, 8.3, 'logo2'); y += 12.4;
      fon(T, 'bolditalic', 7); kotak(X0, y, X1, 4.6); tulis('DARI : ' + aman(K.dari), X0 + 1.4, y + 3.2); tulis('KEPADA : ' + aman(K.kepada), X0 + 76, y + 3.2); tulis('TEMBUSAN : ' + aman(K.tembusan), X0 + 196, y + 3.2); y += 4.6;
      kotak(X0, y, XK, 5); kotak(XK, y, XM, 5); kotak(XM, y, X1, 5); fon(T, 'bold', 8); tulis('NO', (X0 + XK) / 2, y + 3.5, { align: 'center' }); fon(T, 'bold', 9); tulis('INSTRUKSI KERJA', (XK + XM) / 2, y + 3.6, { align: 'center' }); tulis('LAPORAN PELAKSANAAN', (XM + X1) / 2, y + 3.6, { align: 'center' }); y += 5;
      if (!lanjut) {
        fon(T, 'bold', 7); tulis('1', (X0 + XK) / 2, y + 7.6, { align: 'center' });
        const s = (XM - XK) / 167, c = [0, 23, 55, 75, 93, 104, 136, 167].map(x => XK + x * s), hr = HP / 4; doc.setLineWidth(.15); c.slice(1, 7).forEach(x => doc.line(x, y, x, y + HP)); [1, 2, 3].forEach(i => doc.line(c[1], y + i * hr, i === 1 ? XM : c[5], y + i * hr));
        const tg = (t, i, r, o) => tulis(aman(t), (c[i] + c[i + 1]) / 2, y + r * hr + 2.4, { align: 'center' }), kn = (t, i, r) => tulis(aman(t), c[i + 1] - 1.2, y + r * hr + 2.4, { align: 'right' });
        fon(T, 'bold', lph ? 6.2 : 7); tulis(['PLAN PRODUKSI', 'DAILY'], (c[0] + c[1]) / 2, y + HP / 2 - .3, { align: 'center' }); fon(T, 'bold', 7); ['Monthly', 'Daily', 'Satuan', 'Plan Unit Run', 'MP'].forEach((t, i) => tg(t, i + 2, 0));
        [['COAL RTP', K0(a.bulan), K0(a.hari)], ['Achievement MTD', K0(a.mtd), K0(a.achv)], ['Remaining', d.sisa[0], d.sisa[1]]].forEach((r, i) => { tulis(r[0], c[1] + 1.2, y + (i + 1) * hr + 2.4); kn(r[1], 2, i + 1); kn(r[2], 3, i + 1); tg('Ton', 4, i + 1); });
        [['Agreed : ' + K0(a.agreed), 'Plan Daily : ' + K0(a.plan)], ['MP Hauling : ' + K0(a.mp), 'On Site : ' + K0(a.onsite)]].forEach((r, i) => r.forEach((t, k) => tulis(aman(t), (c[5 + i] + c[6 + i]) / 2, y + hr + 4 + k * 3.5, { align: 'center' })));
        doc.setLineWidth(.2); d.real.forEach((r, i) => { fon(H, 'normal', 7.2); tulis('Realisasi ' + aman(r[0]), XM + 1.6, y + 4 + i * 4.1); fon(H, 'bold', 7.6); tulis(': ' + aman(r[1]), XM + 36, y + 4 + i * 4.1); });
        [X0, XK, XM, X1].forEach(x => doc.line(x, y, x, y + HP + HS)); doc.line(XK, y + HP, XM, y + HP); y += HP + HS;
      }
      fon(T, 'bold', 7.6); [['Area', XK, XK + 12], ['Activity', XK + 12, XP - 18], ['Dist / AREA', XP - 18, XP], ['Pengawas', XP, XJ], ['JSA/INK/STD', XJ, XM]].concat(lph ? [['Status', XM, XH], ['Hasil dan Catatan', XH, X1]] : []).forEach(c => { kotak(c[1], y, c[2], HT, '#BFBFBF'); tulis(c[0], (c[1] + c[2]) / 2, y + 3.3, { align: 'center' }); });
      if (!lanjut) { fon(T, 'bold', 7); tulis('2', (X0 + XK) / 2, y + 3.3, { align: 'center' }); } [X0, X1].forEach(x => doc.line(x, y, x, y + HT));
      return y + HT;
    }
    let y = kepala(false), awal = y;
    const tutup = yy => { [X0, XK, XM, X1].concat(lph ? XH : []).forEach(x => doc.line(x, awal, x, yy)); doc.setLineDashPattern([1.6, .5, .3, .5, .3, .5], 0); doc.line(XJ, awal, XJ, yy); doc.setLineDashPattern([], 0); doc.line(X0, yy, X1, yy); };
    const ganti = () => { tutup(y); doc.addPage(); y = awal = kepala(true); };
    areas.forEach((x, i) => {
      const band = l => { doc.setFillColor('#E8E8E8'); doc.rect(XK, y, XJ - XK, u.hb, 'F'); if (lph) doc.rect(XM, y, X1 - XM, u.hb, 'F'); fon(T, 'bold', Math.min(u.k + .3, 7.4)); const yt = y + u.hb * .74; tulis(aman(x.area) + (l ? ' (lanjutan)' : ''), XK + 1.2, yt); if (x.km) tulis(aman(x.km), XP - 18, yt, { align: 'center' }); y += u.hb; };
      const J = x.jobs.map(j => ukur(j, i)), P = awas(x), perlu = butuh(x, i); if (y + u.hb + Math.max(J[0] ? J[0].t : 0, perlu) > BW) ganti(); band(false); const y1 = y, hal1 = hal;
      P.forEach((t, k) => { fon(T, 'normal', t[1] ? u.p * .88 : u.p); tulis(t[0], XP + 1.2, y1 + u.lp * .9 + k * u.lp); });
      if (box.length && i === akhir) { let yb = y1 + u.lb * .95 + .3; const o = kotakP(); o.forEach(t => { if (t[2]) yb += .8; fon(T, t[1] ? 'bold' : 'normal', u.b); tulis(t[0], XM - LBX + .6, yb); yb += u.lb; }); doc.setDrawColor('#777777'); doc.setLineWidth(.12); doc.rect(XM - LBX - .4, y1 + .4, LBX - .4, tinggiP(o) - .4); doc.setDrawColor('#222222'); doc.setLineWidth(.2); }
      x.jobs.forEach((j, n) => {
        const b = J[n]; if (y + b.t > BW) { ganti(); band(true); }
        if (lph && n) { doc.setDrawColor('#CCCCCC'); doc.setLineWidth(.12); doc.line(XK, y, XP, y); doc.line(XM, y, X1, y); doc.setDrawColor('#222222'); doc.setLineWidth(.2); }
        const yk = y + u.k * .35, yd = y + u.d * .37; fon(T, 'normal', u.k); tulis(j.no + '.', XK + 5.4, yk, { align: 'right' }); fon(T, gaya(j.kerja), u.k); b.k.forEach((s, k) => tulis(s, XK + 7, yk + k * u.lk)); fon(H, 'normal', u.d); b.at.forEach((s, k) => tulis(s, XJ + 1.2, yd + k * u.ld));
        if (lph) { fon(H, 'bold', u.d, WARNA[j.st]); b.s.forEach((s, k) => tulis(s, XM + 1.2, yd + k * u.ld)); fon(H, 'normal', u.d); b.h.forEach((s, k) => tulis(s, XH + 1.2, yd + k * u.ld)); }
        y += b.t;
      });
      if (hal1 === hal) y = Math.max(y, y1 + perlu);
    });
    if (y > BW - KAKI) ganti(); y = BW - KAKI; tutup(y); // kaki dokumen selalu di halaman terakhir
    // kaki dokumen
    kotak(X0, y, XM, HC); kotak(XM, y, X1, HC); fon(T, 'bold', 6.8); tulis('CATATAN :', X0 + 1.4, y + 3.4); if (cKi.length) doc.text(cKi, X0 + 20, y + 3.4); tulis('CATATAN :', XM + 1.4, y + 3.4); fon(H, 'normal', 6.2); if (cKa.length) doc.text(cKa, XM + 19, y + 3.4); y += HC;
    kotak(X0, y, XM, 11); kotak(XM, y, X1, 11); fon(T, 'bold', 7); const kr = '(                       )';
    tulis('DIBUAT OLEH', X0 + 1.4, y + 4.4); tulis(': ' + aman(d.dibuat).toUpperCase(), X0 + 22, y + 4.4); tulis('KEPADA', X0 + 1.4, y + 8.8); const kp = pecah(': ' + kpd, XM - X0 - 96).slice(0, 2); doc.text(kp, X0 + 22, y + (kp.length > 1 ? 7.4 : 8.8)); tulis('PARAF :', XM - 70, y + 4.4); tulis(kr, XM - 56, y + 4.4); tulis(kr, XM - 56, y + 8.8); tulis(kr, XM - 28, y + 8.8);
    tulis('DILAPORKAN OLEH', XM + 1.4, y + 4.4); tulis(': ' + aman(d.dilaporkan).toUpperCase() + (d.waktu ? '  (' + aman(d.waktu) + ')' : ''), XM + 27, y + 4.4); tulis('SHIFT', XM + 1.4, y + 8.8); tulis(': ' + (lph ? d.shift : '1 / 2'), XM + 27, y + 8.8); if (d.rev) { if (/^DRAF/.test(d.rev)) doc.setTextColor('#A61B1B'); tulis(aman(d.rev), XM + 38, y + 8.8); doc.setTextColor('#000000'); } tulis('PARAF : ' + kr, X1 - 42, y + 8.8);
    // lampiran foto (LPH)
    d.foto.forEach((f, i) => { f.alias = 'f' + i; });
    for (let i = 0; i < d.foto.length; i += 6) {
      doc.addPage(); hal++; fon(T, 'bold', 11); tulis('LAMPIRAN FOTO - ' + aman(d.judul).toUpperCase(), X0, Y0 + 4); fon(T, 'bold', 7.5); tulis(tglDok(d.tanggal) + '   SHIFT ' + d.shift + '   HAL : ' + hal, X1, Y0 + 4, { align: 'right' });
      d.foto.slice(i, i + 6).forEach((f, k) => { const cx = X0 + (k % 3) * 95.5, cy = Y0 + 9 + Math.floor(k / 3) * 93, W = 92, HF = 83, s = Math.min(W / f.data.w, HF / f.data.h), fw = f.data.w * s, fh = f.data.h * s; doc.setDrawColor('#BBBBBB'); doc.rect(cx, cy, W, HF); doc.addImage(f.data.url, 'JPEG', cx + (W - fw) / 2, cy + (HF - fh) / 2, fw, fh, f.alias); fon(H, 'normal', 7.5); doc.text(pecah(f.ket, W).slice(0, 2), cx, cy + HF + 3.6); });
    }
    const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); fon(H, 'normal', 5.8, '666666'); tulis('Dibuat dari HARPA ' + (window.APP_VER || '') + ' - halaman ' + i + ' dari ' + n, X0, BW + 2.8); if (K.rev) { fon(T, 'italic', 6); tulis('REVISI : ' + aman(K.rev), X1, BW + 2.8, { align: 'right' }); } }
    simpan(doc.output('blob'), nama + '.pdf');
  }

  async function excelRtp(d, nama) {
    await muat('js/lib/exceljs.min.js?v=4.4.0', () => window.ExcelJS);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), { lph, K, a, areas, box, akhir, kepada: kpd } = siapRtp(d);
    const wb = new ExcelJS.Workbook(); wb.creator = 'HARPA'; const g1 = wb.addImage({ base64: L1, extension: 'png' }), g2 = wb.addImage({ base64: L2, extension: 'png' }), TN = 'Times New Roman', CL = 'Calibri';
    const g = (s, w) => ({ style: s, color: { argb: 'FF' + (w || '222222') } }), T1 = g('thin');
    const ws = wb.addWorksheet(d.jenis + ' RTP', { views: [{ showGridLines: false, state: 'frozen', ySplit: 5 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: lph ? 0 : 1, horizontalCentered: true, margins: { left: .25, right: .25, top: .25, bottom: .35, header: .1, footer: .15 }, printTitlesRow: '1:5' }, headerFooter: { oddFooter: '&L&7Dibuat dari HARPA ' + (window.APP_VER || '') + '&R&7' + (K.rev ? 'REVISI : ' + String(K.rev).replace(/&/g, '&&') : 'Halaman &P dari &N') } });
    ws.columns = [6, 11, 5, 31, 18, 18, 36, 34, 34, 19, 40, 30, 40].map(x => ({ width: x })); // A NO | B area | C no | D-F activity & dist | G pengawas | H-I JSA/INK/STD (I = kotak patrol di area terakhir) | J-M laporan
    /** o.g = garis: '' semua sisi, atau huruf sisi yang dipakai (l r t b); o.d = garis kiri putus-titik seperti formnya. */
    const sel = (r1, c1, r2, c2, v, o) => { o = o || {}; const p = o.g === undefined ? 'lrtb' : o.g; if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const b = {}; if (/t/.test(p) && r === r1) b.top = T1; if (/b/.test(p) && r === r2) b.bottom = T1; if (/l/.test(p) && c === c1) b.left = o.d ? g('dashDotDot') : T1; if (/r/.test(p) && c === c2) b.right = T1; ws.getCell(r, c).style = { border: b }; } const s = ws.getCell(r1, c1); s.value = v === undefined ? '' : v; s.font = Object.assign({ name: o.f || TN, size: o.s || 11, bold: !!o.b, italic: !!o.i }, o.w ? { color: { argb: 'FF' + o.w } } : {}); s.alignment = { horizontal: o.h || 'left', vertical: o.v || 'middle', wrapText: true, indent: o.n || 0 }; if (o.bg) for (let c = c1; c <= c2; c++) ws.getCell(r1, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + o.bg } }; if (o.nf) s.numFmt = o.nf; return s; };
    const tinggi = (r, h) => { ws.getRow(r).height = h; }, C = { b: 1, h: 'center' }, bar = (t, lb) => String(t || '').split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length / lb)), 0);
    // kepala
    tinggi(1, 11); sel(1, 1, 1, 13, K.form ? 'FORM NO. ' + K.form : '', { s: 8, i: 1, h: 'right', g: '' }); tinggi(2, 25); tinggi(3, 25); tinggi(4, 18); tinggi(5, 20);
    sel(2, 1, 3, 4, { richText: [{ text: K.pt + '\n', font: { name: TN, size: 12, bold: true } }, { text: 'JOBSITE : ' + K.site, font: { name: TN, size: 9, bold: true } }] }, { n: 14 }); ws.addImage(g1, { tl: { col: .15, row: 1.55 }, ext: { width: 100, height: 33 }, editAs: 'oneCell' });
    sel(2, 5, 3, 9, lph ? { richText: [{ text: K.judul + '\n', font: { name: TN, size: 20, bold: true } }, { text: d.judul.toUpperCase(), font: { name: TN, size: 11, bold: true } }] } : K.judul, { s: 22, b: 1, h: 'center' });
    sel(2, 10, 2, 11, 'LOKASI : ' + K.lokasi, { b: 1 }); sel(3, 10, 3, 11, 'TANGGAL : ' + tglForm(d.tanggal), { b: 1 }); sel(2, 12, 2, 12, 'SHIFT : ' + d.shift, { b: 1 }); sel(3, 12, 3, 12, 'HAL : 1', { b: 1 }); sel(2, 13, 3, 13, ''); ws.addImage(g2, { tl: { col: 12.2, row: 1.35 }, ext: { width: 170, height: 47 }, editAs: 'oneCell' });
    sel(4, 1, 4, 5, 'DARI : ' + K.dari, { b: 1, i: 1 }); sel(4, 6, 4, 9, 'KEPADA : ' + K.kepada, { b: 1, i: 1 }); sel(4, 10, 4, 13, 'TEMBUSAN : ' + K.tembusan, { b: 1, i: 1 });
    sel(5, 1, 5, 1, 'NO', { b: 1, h: 'center', s: 12 }); sel(5, 2, 5, 9, 'INSTRUKSI KERJA', { b: 1, h: 'center', s: 13 }); sel(5, 10, 5, 13, 'LAPORAN PELAKSANAAN', { b: 1, h: 'center', s: 13 });
    // 1. plan produksi: angka asli, Remaining = rumus kecuali diketik manual
    const nf = '#,##0;(#,##0);0', ada = v => v !== '' && v != null, isiN = v => ada(v) ? +v : ''; [6, 7, 8, 9].forEach(r => tinggi(r, 17)); tinggi(10, 7);
    sel(6, 1, 9, 1, 1, C); sel(6, 2, 9, 3, 'PLAN PRODUKSI DAILY', C); ['', 'Monthly', 'Daily', 'Satuan', 'Plan Unit Run', 'MP'].forEach((t, i) => sel(6, 4 + i, 6, 4 + i, t, C));
    [['COAL RTP', a.bulan, a.hari], ['Achievement MTD', a.mtd, a.achv]].forEach((x, i) => { const r = 7 + i; sel(r, 4, r, 4, x[0], { b: 1 }); sel(r, 5, r, 5, isiN(x[1]), { b: 1, h: 'right', nf }); sel(r, 6, r, 6, isiN(x[2]), { b: 1, h: 'right', nf }); sel(r, 7, r, 7, 'Ton', C); });
    sel(9, 4, 9, 4, 'Remaining', { b: 1 }); [['E', a.mtd, a.bulan, 5, a.sisaB], ['F', a.achv, a.hari, 6, a.sisaH]].forEach(k => sel(9, k[3], 9, k[3], ada(k[4]) ? +k[4] : ada(k[1]) && ada(k[2]) ? { formula: k[0] + '8-' + k[0] + '7', result: k[1] - k[2] } : '', { b: 1, h: 'right', nf })); sel(9, 7, 9, 7, 'Ton', C);
    sel(7, 8, 9, 8, 'Agreed : ' + K0(a.agreed) + '\nPlan Daily : ' + K0(a.plan), C); sel(7, 9, 9, 9, 'MP Hauling : ' + K0(a.mp) + '\nOn Site : ' + K0(a.onsite), C);
    sel(10, 1, 10, 1, '', { g: 'lr' }); sel(10, 2, 10, 9, '', { g: 'lr' }); if (lph) sel(6, 10, 10, 13, d.real.map(r => 'Realisasi ' + r[0] + ' : ' + r[1]).join('\n'), { b: 1, v: 'top' });
    // 2. kegiatan per area
    let r = 11; tinggi(r, 19); const HD = Object.assign({ bg: 'BFBFBF', s: 12 }, C); sel(r, 2, r, 2, 'Area', HD); sel(r, 3, r, 5, 'Activity', HD); sel(r, 6, r, 6, 'Dist / AREA', HD); sel(r, 7, r, 7, 'Pengawas', HD); sel(r, 8, r, 9, 'JSA/INK/STD', HD); if (lph) { sel(r, 10, r, 10, 'Status', HD); sel(r, 11, r, 13, 'Hasil dan Catatan', HD); } r++;
    areas.forEach((x, i) => {
      const bx = box.length && i === akhir, BG = { bg: 'E8E8E8', b: 1 }; tinggi(r, 17); sel(r, 2, r, 4, x.area, Object.assign({ g: 'l' }, BG)); sel(r, 5, r, 6, x.km || '', Object.assign({ g: '', h: 'center' }, BG)); sel(r, 7, r, 7, '', Object.assign({ g: '' }, BG)); sel(r, 8, r, 9, '', { g: 'lr', d: 1 }); if (lph) { sel(r, 10, r, 10, '', Object.assign({ g: 'lr' }, BG)); sel(r, 11, r, 13, '', Object.assign({ g: 'lr' }, BG)); } r++; const r0 = r;
      x.jobs.forEach(j => {
        const h = j.hasil.map(t => (j.hasil.length > 1 ? '- ' : '') + t).join('\n'), at = j.jsa.join('\n'), G = gaya(j.kerja), F = { v: 'top', b: /bold/.test(G), i: /italic/.test(G) };
        tinggi(r, Math.min(Math.max(bar(j.kerja, F.b ? 66 : 70) * 14.5, bar(at, bx ? 34 : 68) * 13.5, lph ? bar(h, 108) * 13.5 : 0) + 4, 400));
        sel(r, 2, r, 2, '', { g: 'l' }); sel(r, 3, r, 3, j.no + '.', { g: '', v: 'top', h: 'right' }); sel(r, 4, r, 6, j.kerja, Object.assign({ g: '' }, F)); if (bx) sel(r, 8, r, 8, at, { f: CL, s: 10, v: 'top', g: 'l', d: 1 }); else sel(r, 8, r, 9, at, { f: CL, s: 10, v: 'top', g: 'lr', d: 1 });
        if (lph) { sel(r, 10, r, 10, j.status, { f: CL, b: 1, v: 'top', w: WARNA[j.st] || '000000', g: 'lrtb' }); sel(r, 11, r, 13, h, { f: CL, s: 10, v: 'top', g: 'lrtb' }); } r++;
      });
      const P = awasRtp(x, lph), pt = { richText: P.length ? P.map((t, k) => ({ text: t[0] + (k < P.length - 1 ? '\n' : ''), font: { name: TN, size: t[1] ? 9 : 11 } })) : [{ text: '' }] };
      let tg = 0; for (let q = r0; q < r; q++) tg += ws.getRow(q).height; const kr = Math.max(bar(P.map(t => t[0]).join('\n'), 34) * 14 + 4, bx ? box.reduce((n, b) => n + b.reduce((m, t) => m + bar(t, 31), 0), 0) * 14 + 10 : 0) - tg; if (kr > 0) ws.getRow(r - 1).height += kr; // area pendek ditinggikan supaya kompetensi dan patrol tidak terpotong
      sel(r0, 7, r - 1, 7, pt, { v: 'top', g: '' }); if (bx) sel(r0, 9, r - 1, 9, { richText: [].concat.apply([], box.map((b, k) => b.map((t, m) => ({ text: t + (k === box.length - 1 && m === 2 ? '' : '\n'), font: { name: TN, size: 11, bold: !m } })))) }, { v: 'top' });
    });
    sel(11, 1, r - 1, 1, 2, { b: 1, h: 'center', v: 'top' }); if (!lph) sel(6, 10, r - 1, 13, '');
    tinggi(r, Math.max(28, bar(K.catatan, 150) * 14.5 + 6, bar(K.kanan, 105) * 14.5 + 6)); sel(r, 1, r, 9, 'CATATAN : ' + K.catatan, { b: 1, v: 'top' }); sel(r, 10, r, 13, 'CATATAN : ' + K.kanan, { b: 1, v: 'top' }); r++;
    tinggi(r, 24); tinggi(r + 1, 24); const kr = '(                              )'; sel(r, 1, r, 6, 'DIBUAT OLEH : ' + String(d.dibuat).toUpperCase(), { b: 1 }); sel(r + 1, 1, r + 1, 6, 'KEPADA : ' + kpd, { b: 1 }); sel(r, 7, r, 9, 'PARAF :   ' + kr, { b: 1 }); sel(r + 1, 7, r + 1, 9, '                   ' + kr + '     ' + kr, { b: 1 });
    sel(r, 10, r, 12, 'DILAPORKAN OLEH : ' + String(d.dilaporkan).toUpperCase() + (d.waktu ? '  (' + d.waktu + ')' : ''), { b: 1 }); sel(r + 1, 10, r + 1, 12, 'SHIFT : ' + (lph ? d.shift : '1 / 2') + (d.rev ? '          ' + d.rev : ''), { b: 1, w: /^DRAF/.test(d.rev) ? 'A61B1B' : '' }); sel(r, 13, r + 1, 13, 'PARAF :', { b: 1, v: 'top' });
    ws.pageSetup.printArea = 'A1:M' + (r + 1); if (lph) { let t = 0; for (let q = 1; q <= r + 1; q++) t += ws.getRow(q).height || 15; if (t <= 1400) ws.pageSetup.fitToHeight = 1; } // LPH yang lebih sedikit dari satu halaman dirapatkan; satu halaman A4 memuat kira-kira 1.230 poin tinggi baris
    lampirFoto(wb, d); await simpanXlsx(wb, nama);
  }

  // ================================================================ PORT: PDF (A4 mendatar)
  async function pdfPort(d, nama) {
    await muat('js/lib/jspdf.umd.min.js?v=4.2.1', () => window.jspdf);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), { K, plan, lph } = siapPort(d);
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const X0 = 7, X1 = 290, Y0 = 8, BW = 203, w = X1 - X0, XK = X0 + 8, XR = lph ? 104 : 140, XP = XR + (lph ? 32 : 34), XM = XP + (lph ? 30 : 34), XH = XM + 22; // NO | kegiatan | peraturan terkait (V1.6.1) | pengawas | status | hasil. PKH: kolom kegiatan lebih lebar
    const aman = s => String(s == null ? '' : s).normalize('NFC').replace(/[–—]/g, '-').replace(/³/g, '3').replace(/→/g, '->').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x09\x0a\x20-\x7e\xa0-\xff]/g, '');
    const fon = (f, st, uk, warna) => { doc.setFont(f, st); doc.setFontSize(uk); doc.setTextColor('#' + (warna || '000000')); };
    const kotak = (a, b, c, e, isi) => { if (isi) { doc.setFillColor(isi); doc.rect(a, b, c, e, 'FD'); } else doc.rect(a, b, c, e); };
    const tulis = (s, x, y, o) => doc.text(s, x, y, o);
    const JB = lph ? .16 : .07; let uk = lph ? 7 : 7.4, LH = uk * .43, hal = 0; // JB = jarak antarbaris
    const pecah = (s, lb) => aman(s) ? doc.splitTextToSize(aman(s), lb) : [];
    doc.setDrawColor('#444444'); doc.setLineWidth(.2);
    const ukur = j => { fon('helvetica', 'normal', uk); const k = pecah(j.kerja, XR - XK - 9), at = [].concat.apply([], (j.atur || []).map(t => pecah(t, XP - XR - 2.4))), h = [].concat.apply([], j.hasil.map(t => pecah((j.hasil.length > 1 ? '- ' : '') + t, X1 - XH - 2.6))), s = pecah(j.status, XH - XM - 2.4); return { k, at, h, s, t: Math.max(k.length, at.length, h.length, s.length, 1) * LH + uk * JB }; };
    const HK = 26.5, HP = 15.5, HT = 5.2, HB = lph ? 4.6 : 4.1, KAKI = 23;
    // V1.6.1: nama pengawas per shift dengan kompetensinya di bawahnya
    const LP = 2.9, awas = a => { fon('times', 'normal', 7); const o = []; [['S1', a.s1, a.k1], ['S2', a.s2, a.k2]].forEach(s => { if (!s[1]) return; pecah(s[0] + ' : ' + s[1], XM - XP - 2).forEach(t => o.push(t)); if (s[2] !== undefined) pecah('Kompetensi : ' + (s[2] || '-'), XM - XP - 2).forEach(t => o.push(t)); }); return o; }, butuh = a => { const n = awas(a).length; return n ? n * LP + 1.4 : 0; };
    if (!lph) { let muat1 = false; for (; uk > 5.7; uk -= .1, LH = uk * .43) { const t = d.areas.reduce((n, a) => n + HB + Math.max(a.jobs.reduce((m, j) => m + ukur(j).t, 0), butuh(a)), 0); if (Y0 + HK + HP + HT + t + KAKI <= BW) { muat1 = true; break; } } if (!muat1) uk = 7; } // PKH diusahakan satu halaman seperti form aslinya; bila tidak muat, hurufnya tidak dikecilkan
    LH = uk * .43;

    function kepala(lanjut) {
      hal++; let y = Y0;
      if (K.form) { fon('times', 'italic', 6); tulis('FORM NO. ' + aman(K.form), X1, y - 1.5, { align: 'right' }); }
      doc.setLineWidth(.35); kotak(X0, y, w, 15); doc.setLineWidth(.2);
      doc.addImage(L1, 'PNG', X0 + 2, y + 4.4, 19, 6.2, 'logo1'); fon('times', 'bold', 8.5); tulis(aman(K.pt), X0 + 24, y + 6.5); fon('times', 'bold', 7); tulis('JOBSITE : ' + aman(K.site), X0 + 24, y + 11);
      doc.line(X0 + 82, y, X0 + 82, y + 15); fon('times', 'bold', 14); tulis(K.judul, X0 + 134, y + 7.4, { align: 'center' }); fon('times', 'bold', 8); tulis(aman(d.judul).toUpperCase(), X0 + 134, y + 12, { align: 'center' });
      const a1 = X0 + 186; doc.line(a1, y, a1, y + 15); doc.line(a1, y + 7.5, a1 + 62, y + 7.5); doc.line(a1 + 43, y, a1 + 43, y + 15); doc.line(a1 + 62, y, a1 + 62, y + 15);
      fon('times', 'bold', 7); tulis('LOKASI', a1 + 1.5, y + 4.6); tulis('TANGGAL', a1 + 1.5, y + 12); tulis(': ' + aman(K.lokasi), a1 + 15.6, y + 4.6); tulis(': ' + tglDok(d.tanggal), a1 + 15.6, y + 12); tulis('SHIFT : ' + d.shift, a1 + 44, y + 4.6); tulis('HAL : ' + hal, a1 + 44, y + 12);
      doc.addImage(L2, 'PNG', a1 + 65.5, y + 2.8, 29, 8, 'logo2'); y += 15;
      fon('times', 'bolditalic', 7); kotak(X0, y, w, 5.5); tulis('DARI : ' + aman(K.dari), X0 + 1.5, y + 3.7); tulis('KEPADA : ' + aman(K.kepada), X0 + 84, y + 3.7); tulis('TEMBUSAN : ' + aman(K.tembusan), X0 + 188, y + 3.7); y += 5.5;
      fon('times', 'bold', 9); kotak(X0, y, 8, 6); kotak(XK, y, XM - XK, 6); kotak(XM, y, X1 - XM, 6); fon('times', 'bold', 7.5); tulis('NO', X0 + 4, y + 4.1, { align: 'center' }); fon('times', 'bold', 9); tulis('INSTRUKSI KERJA', (XK + XM) / 2, y + 4.2, { align: 'center' }); tulis('LAPORAN PELAKSANAAN', (XM + X1) / 2, y + 4.2, { align: 'center' }); y += 6;
      if (!lanjut) {
        kotak(X0, y, 8, HP); kotak(XK, y, XM - XK, HP); kotak(XM, y, X1 - XM, HP); fon('helvetica', 'bold', 7); tulis('1', X0 + 4, y + 4, { align: 'center' });
        const c = [XK, XK + 24, XK + 58, XK + 78, XM], y0 = y, hb = [4.1, 3.8, 3.8, 3.8]; doc.setLineWidth(.15); [1, 2, 3].forEach(i => { doc.line(c[i], y0, c[i], y0 + HP); });
        fon('helvetica', 'bold', 6.6); tulis(['PLAN', 'PRODUKSI'], (c[0] + c[1]) / 2, y0 + 7, { align: 'center' }); tulis('SATUAN TON', c[1] + 1.2, y0 + 2.9); tulis('MONTHLY', c[3] - 1.2, y0 + 2.9, { align: 'right' }); tulis('DAILY', c[4] - 1.2, y0 + 2.9, { align: 'right' });
        let yy = y0 + hb[0]; plan.forEach((r, i) => { doc.line(c[1], yy, c[4], yy); fon('helvetica', i === 2 ? 'normal' : 'bold', 6.8); tulis(r[0], c[1] + 1.2, yy + 2.8); tulis(aman(r[1]), c[3] - 1.2, yy + 2.8, { align: 'right' }); tulis(aman(r[2]), c[4] - 1.2, yy + 2.8, { align: 'right' }); yy += hb[i + 1]; });
        doc.setLineWidth(.2);
        d.real.forEach((r, i) => { fon('helvetica', 'normal', 7.2); tulis('Realisasi ' + aman(r[0]), XM + 1.6, y0 + 4 + i * 4.1); fon('helvetica', 'bold', 7.6); tulis(': ' + aman(r[1]), XM + 38, y0 + 4 + i * 4.1); });
        y += HP;
      }
      fon('helvetica', 'bold', 6.8); [['', X0, XK], ['KEGIATAN', XK, XR], ['PERATURAN TERKAIT', XR, XP], ['PENGAWAS', XP, XM]].concat(lph ? [['STATUS', XM, XH], ['HASIL DAN CATATAN', XH, X1]] : [['', XM, X1]]).forEach(c => { kotak(c[1], y, c[2] - c[1], HT, '#BFBFBF'); tulis(c[0], (c[1] + c[2]) / 2, y + 3.5, { align: 'center' }); });
      return y + HT;
    }
    let y = kepala(false), awal = y, no2 = true; const tutup = yy => { doc.line(X0, awal, X0, yy); doc.line(XK, awal, XK, yy); doc.line(XR, awal, XR, yy); doc.line(XP, awal, XP, yy); doc.line(XM, awal, XM, yy); doc.line(X1, awal, X1, yy); doc.line(X0, yy, X1, yy); if (lph) doc.line(XH, awal, XH, yy); };
    const ganti = () => { tutup(y); doc.addPage(); y = awal = kepala(true); };
    const batas = BW - KAKI;
    d.areas.forEach(a => {
      const band = l => { doc.setFillColor('#E7E7E7'); doc.rect(XK, y, XM - XK, HB, 'F'); if (lph) { doc.setFillColor('#E7E7E7'); doc.rect(XM, y, X1 - XM, HB, 'F'); } fon('helvetica', 'bold', 7.2); tulis(aman(a.area) + (l ? ' (lanjutan)' : ''), XK + 1.4, y + HB * .72); tulis(aman(a.km), (XK + XM) / 2, y + HB * .72, { align: 'center' }); if (no2) { tulis('2', X0 + 4, y + HB * .72, { align: 'center' }); no2 = false; } y += HB; };
      const U = a.jobs.map(ukur), PL = awas(a), perlu = butuh(a); if (y + HB + Math.max(U[0] ? U[0].t : 0, perlu) > batas) ganti(); band(false); const y1 = y, hal1 = hal;
      fon('times', 'normal', 7); PL.forEach((t, k) => tulis(t, XP + 1.2, y1 + 2.6 + k * LP)); // dicetak di awal area, jadi tetap ada walau areanya berlanjut ke halaman berikut
      a.jobs.forEach((j, i) => {
        const b = U[i]; if (y + b.t > batas) { ganti(); band(true); }
        if (lph && i) { doc.setDrawColor('#C8C8C8'); doc.setLineWidth(.12); doc.line(XK, y, XP, y); doc.line(XM, y, X1, y); doc.setDrawColor('#444444'); doc.setLineWidth(.2); }
        fon('helvetica', 'normal', uk); const yy = y + uk * .36; tulis(j.no + '.', XK + 5.6, yy, { align: 'right' }); b.k.forEach((s, k) => tulis(s, XK + 7, yy + k * LH)); b.at.forEach((s, k) => tulis(s, XR + 1.2, yy + k * LH));
        if (lph) { fon('helvetica', 'bold', uk, WARNA[j.st]); b.s.forEach((s, k) => tulis(s, XM + 1.2, yy + k * LH)); fon('helvetica', 'normal', uk); b.h.forEach((s, k) => tulis(s, XH + 1.2, yy + k * LH)); }
        y += b.t;
      });
      if (hal1 === hal) y = Math.max(y, y1 + perlu);
    });
    if (batas > y) y = batas; tutup(y);
    // kaki dokumen
    kotak(X0, y, XM - X0, 10.5); kotak(XM, y, X1 - XM, 10.5); fon('times', 'bold', 6.8); tulis('CATATAN :', X0 + 1.5, y + 3.6); doc.text(pecah(K.catatan, XM - X0 - 24).slice(0, 3), X0 + 19, y + 3.6); tulis('CATATAN :', XM + 1.5, y + 3.6); fon('helvetica', 'normal', 6.6); doc.text(pecah(d.catatan, X1 - XM - 22).slice(0, 3), XM + 19, y + 3.6); y += 10.5;
    kotak(X0, y, XM - X0, 12.5); kotak(XM, y, X1 - XM, 12.5); fon('times', 'bold', 7); tulis('DIBUAT OLEH', X0 + 1.5, y + 4.4); tulis(': ' + aman(d.dibuat).toUpperCase(), X0 + 22, y + 4.4); tulis('KEPADA', X0 + 1.5, y + 9.6); doc.text(pecah(': ' + kepada(d), 82).slice(0, 2), X0 + 22, y + 9.2); tulis('PARAF : (                         )', XM - 48, y + 5.4);
    tulis('DILAPORKAN OLEH', XM + 1.5, y + 4.4); tulis(': ' + aman(d.dilaporkan).toUpperCase() + (d.waktu ? '  (' + aman(d.waktu) + ')' : ''), XM + 27, y + 4.4); tulis('SHIFT', XM + 1.5, y + 9.6); tulis(': ' + (lph ? d.shift : ''), XM + 27, y + 9.6); if (d.rev) { if (/^DRAF/.test(d.rev)) doc.setTextColor('#A61B1B'); tulis(aman(d.rev), XM + 40, y + 9.6); doc.setTextColor('#000000'); } tulis('PARAF : (                         )', X1 - 46, y + 9.6);
    // lampiran foto
    d.foto.forEach((f, i) => { f.alias = 'f' + i; });
    for (let i = 0; i < d.foto.length; i += 6) {
      doc.addPage(); hal++; fon('times', 'bold', 11); tulis('LAMPIRAN FOTO - ' + aman(d.judul).toUpperCase(), X0, Y0 + 4); fon('times', 'bold', 7.5); tulis(tglDok(d.tanggal) + '   SHIFT ' + d.shift + '   HAL : ' + hal, X1, Y0 + 4, { align: 'right' });
      d.foto.slice(i, i + 6).forEach((f, k) => { const cx = X0 + (k % 3) * 95.5, cy = Y0 + 9 + Math.floor(k / 3) * 93, W = 92, H = 83, s = Math.min(W / f.data.w, H / f.data.h), fw = f.data.w * s, fh = f.data.h * s; doc.setDrawColor('#BBBBBB'); kotak(cx, cy, W, H); doc.addImage(f.data.url, 'JPEG', cx + (W - fw) / 2, cy + (H - fh) / 2, fw, fh, f.alias); fon('helvetica', 'normal', 7.5); doc.text(pecah(f.ket, W).slice(0, 2), cx, cy + H + 3.6); });
    }
    const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); fon('helvetica', 'normal', 5.8, '666666'); tulis('Dibuat dari HARPA ' + (window.APP_VER || '') + ' - halaman ' + i + ' dari ' + n, X0, BW + 2.8); }
    simpan(doc.output('blob'), nama + '.pdf');
  }

  // ================================================================ PORT: EXCEL
  async function excelPort(d, nama) {
    await muat('js/lib/exceljs.min.js?v=4.4.0', () => window.ExcelJS);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), { K, lph } = siapPort(d), a = d.angka || {};
    const wb = new ExcelJS.Workbook(); wb.creator = 'HARPA'; const g1 = wb.addImage({ base64: L1, extension: 'png' }), g2 = wb.addImage({ base64: L2, extension: 'png' }), TN = 'Times New Roman';
    const tipis = { style: 'thin', color: { argb: 'FF444444' } }, B = { top: tipis, left: tipis, bottom: tipis, right: tipis };
    const ws = wb.addWorksheet(d.jenis + ' ' + d.sub, { views: [{ showGridLines: false, state: 'frozen', ySplit: 4 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: lph ? 0 : 1, horizontalCentered: true, margins: { left: .25, right: .25, top: .3, bottom: .35, header: .1, footer: .15 }, printTitlesRow: '1:4' }, headerFooter: { oddFooter: '&L&7Dibuat dari HARPA ' + (window.APP_VER || '') + '&R&7Halaman &P dari &N' } });
    const LB = [5, 5, 26, 24, 15, 15, 30, 27, 18, 18, 32, 27]; ws.columns = LB.map(x => ({ width: x })); // NO | no | kegiatan ×4 | peraturan terkait (V1.6.1) | pengawas | patrol | status | hasil ×2
    const sel = (r1, c1, r2, c2, v, o) => { o = o || {}; if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) ws.getCell(r, c).border = B; const s = ws.getCell(r1, c1); s.value = v === undefined ? '' : v; s.font = Object.assign({ name: o.f || 'Arial', size: o.s || 9, bold: !!o.b, italic: !!o.i }, o.w ? { color: { argb: 'FF' + o.w } } : {}); s.alignment = { horizontal: o.h || 'left', vertical: o.v || 'middle', wrapText: true, indent: o.n || 0 }; if (o.bg) s.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + o.bg } }; if (o.nf) s.numFmt = o.nf; return s; };
    ws.getRow(1).height = 25; ws.getRow(2).height = 25; [3, 4].forEach(r => { ws.getRow(r).height = 18; });
    sel(1, 1, 2, 4, { richText: [{ text: K.pt + '\n', font: { name: TN, size: 12, bold: true } }, { text: 'JOBSITE : ' + K.site, font: { name: TN, size: 9, bold: true } }] }, { n: 15 }); ws.addImage(g1, { tl: { col: .15, row: .55 }, ext: { width: 100, height: 33 }, editAs: 'oneCell' });
    sel(1, 5, 2, 9, { richText: [{ text: K.judul + '\n', font: { name: TN, size: 17, bold: true } }, { text: d.judul.toUpperCase(), font: { name: TN, size: 10, bold: true } }] }, { h: 'center' });
    sel(1, 10, 1, 10, 'LOKASI : ' + K.lokasi, { f: TN, b: 1, s: 8 }); sel(2, 10, 2, 10, 'SHIFT : ' + d.shift, { f: TN, b: 1 }); sel(1, 11, 1, 11, K.form ? 'FORM NO. ' + K.form : '', { f: TN, s: 7, i: 1 }); sel(2, 11, 2, 11, 'TANGGAL : ' + tglDok(d.tanggal), { f: TN, b: 1 }); sel(1, 12, 2, 12, ''); ws.addImage(g2, { tl: { col: 11.1, row: .35 }, ext: { width: 160, height: 44 }, editAs: 'oneCell' });
    sel(3, 1, 3, 4, 'DARI : ' + K.dari, { f: TN, b: 1, i: 1 }); sel(3, 5, 3, 9, 'KEPADA : ' + K.kepada, { f: TN, b: 1, i: 1 }); sel(3, 10, 3, 12, 'TEMBUSAN : ' + K.tembusan, { f: TN, b: 1, i: 1 });
    sel(4, 1, 4, 1, 'NO', { f: TN, b: 1, h: 'center' }); sel(4, 2, 4, 9, 'INSTRUKSI KERJA', { f: TN, s: 11, b: 1, h: 'center' }); sel(4, 10, 4, 12, 'LAPORAN PELAKSANAAN', { f: TN, s: 11, b: 1, h: 'center' });
    // 1. plan produksi (angka asli, Remaining = rumus)
    const nf = '#,##0;(#,##0);0', ada = v => v !== '' && v != null, isiN = v => ada(v) ? +v : ''; [5, 6, 7, 8].forEach(r => { ws.getRow(r).height = 16; });
    sel(5, 1, 8, 1, 1, { b: 1, h: 'center', v: 'top' }); sel(5, 2, 8, 3, 'PLAN PRODUKSI', { b: 1, h: 'center' }); sel(5, 4, 5, 4, 'SATUAN TON', { b: 1 }); sel(5, 5, 5, 5, 'MONTHLY', { b: 1, h: 'right' }); sel(5, 6, 5, 6, 'DAILY', { b: 1, h: 'right' });
    [['BARGING', a.bulan, a.hari], ['ACHIEVEMENT MTD', a.mtd, a.achv]].forEach((r, i) => { sel(6 + i, 4, 6 + i, 4, r[0], { b: 1 }); sel(6 + i, 5, 6 + i, 5, isiN(r[1]), { b: 1, h: 'right', nf }); sel(6 + i, 6, 6 + i, 6, isiN(r[2]), { b: 1, h: 'right', nf }); });
    sel(8, 4, 8, 4, 'REMAINING'); [['E', a.mtd, a.bulan, 5, a.sisaB], ['F', a.achv, a.hari, 6, a.sisaH]].forEach(k => sel(8, k[3], 8, k[3], ada(k[4]) ? +k[4] : ada(k[1]) && ada(k[2]) ? { formula: k[0] + '7-' + k[0] + '6', result: k[1] - k[2] } : '', { h: 'right', nf }));
    [7, 8].forEach((c, i) => { sel(5, c, 5, c + i, ''); sel(6, c, 8, c + i, ''); });
    sel(5, 10, 8, 12, d.real.map(r => 'Realisasi ' + r[0] + ' : ' + r[1]).join('\n'), { b: 1, v: 'top' });
    // 2. kegiatan
    let r = 9; ws.getRow(r).height = 17; sel(r, 1, r, 1, '', { bg: 'BFBFBF' }); sel(r, 2, r, 6, 'KEGIATAN', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 7, r, 7, 'PERATURAN TERKAIT', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 8, r, 8, 'PENGAWAS', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 9, r, 9, '', { b: 1, h: 'center', bg: 'BFBFBF' });
    if (lph) { sel(r, 10, r, 10, 'STATUS', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 11, r, 12, 'HASIL DAN CATATAN', { b: 1, h: 'center', bg: 'BFBFBF' }); } else sel(r, 10, r, 12, '', { bg: 'BFBFBF' }); r++;
    const rA = r, bar = (t, lb) => String(t || '').split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length * 1.1 / lb)), 0);
    d.areas.forEach(x => {
      ws.getRow(r).height = 16; sel(r, 2, r, 4, x.area, { b: 1, bg: 'E7E7E7' }); sel(r, 5, r, 8, x.km, { b: 1, bg: 'E7E7E7' }); if (lph) sel(r, 10, r, 12, '', { bg: 'E7E7E7' }); r++; const r0 = r;
      x.jobs.forEach(j => { const h = j.hasil.map(t => (j.hasil.length > 1 ? '- ' : '') + t).join('\n'); const at = (j.atur || []).join('\n'); ws.getRow(r).height = Math.min(Math.max(bar(j.kerja, 80), bar(at, 30), bar(h, 59), 1) * 12.5 + 4, 380); sel(r, 7, r, 7, at, { v: 'top' }); sel(r, 2, r, 2, j.no, { h: 'center', v: 'top' }); sel(r, 3, r, 6, j.kerja, { v: 'top' }); if (lph) { sel(r, 10, r, 10, j.status, { b: 1, v: 'top', w: WARNA[j.st] || '000000' }); sel(r, 11, r, 12, h, { v: 'top' }); } r++; });
      const pg = [[x.s1, x.k1, 'S1 : '], [x.s2, x.k2, 'S2 : ']].filter(s => s[0]).map(s => s[2] + s[0] + (s[1] === undefined ? '' : '\nKompetensi : ' + (s[1] || '-'))).join('\n');
      let tg = 0; for (let q = r0; q < r; q++) tg += ws.getRow(q).height; const kr = bar(pg, 27) * 12.5 + 4 - tg; if (kr > 0) ws.getRow(r - 1).height += kr; // area dengan satu pekerjaan: baris ditinggikan agar kompetensi tidak terpotong
      sel(r0, 8, r - 1, 8, pg, { f: TN, v: 'top' });
    });
    if (r > rA) { sel(rA, 1, r - 1, 1, 2, { b: 1, h: 'center', v: 'top' }); sel(rA, 9, r - 1, 9, ''); if (!lph) sel(rA, 10, r - 1, 12, ''); }
    ws.getRow(r).height = Math.max(30, bar(K.catatan, 150) * 13 + 4, bar(d.catatan, 78) * 13 + 4); sel(r, 1, r, 9, 'CATATAN : ' + K.catatan, { f: TN, b: 1, v: 'top' }); sel(r, 10, r, 12, 'CATATAN : ' + d.catatan, { f: TN, b: 1, v: 'top' }); r++;
    ws.getRow(r).height = 20; ws.getRow(r + 1).height = 20; sel(r, 1, r, 6, 'DIBUAT OLEH : ' + String(d.dibuat).toUpperCase(), { f: TN, b: 1 }); sel(r + 1, 1, r + 1, 6, 'KEPADA : ' + kepada(d), { f: TN, b: 1 }); sel(r, 7, r + 1, 9, 'PARAF : (                         )', { f: TN, b: 1, h: 'center' });
    sel(r, 10, r, 11, 'DILAPORKAN OLEH : ' + String(d.dilaporkan).toUpperCase() + (d.waktu ? '  (' + d.waktu + ')' : ''), { f: TN, b: 1 }); sel(r + 1, 10, r + 1, 11, 'SHIFT : ' + (lph ? d.shift : '') + (d.rev ? '          ' + d.rev : ''), { f: TN, b: 1, w: /^DRAF/.test(d.rev) ? 'A61B1B' : '' }); sel(r, 12, r + 1, 12, 'PARAF : (               )', { f: TN, b: 1, h: 'center' });
    ws.pageSetup.printArea = 'A1:L' + (r + 1);
    lampirFoto(wb, d); await simpanXlsx(wb, nama);
  }
  return { pdf: (d, n) => (d.sub === 'RTP' ? pdfRtp : pdfPort)(d, n), excel: (d, n) => (d.sub === 'RTP' ? excelRtp : excelPort)(d, n) };
})();
