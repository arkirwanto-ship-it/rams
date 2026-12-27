/* HARPA V1.6 — dokumen PKH & LPH untuk Produksi Hauling RTP dan Port Management (Excel dan PDF).
   Susunan mengikuti form PKH RTP: plan produksi dan kegiatan per area di kiri, laporan pelaksanaan di kanan, satu dokumen untuk semua area.
   Dimuat hanya saat tombol unduh ditekan; memakai alat bersama dari js/dokumen.js. */
window.SubDok = (() => {
  const { muat, gambar, simpan, kop, tglDok, WARNA } = Dok.alat;
  const CAT_RTP = 'CHECKLIST OPERASIONAL HAULING DAN TES FATIGUE WAJIB DIBUAT & DITANDATANGANI SERTA WAJIB DIPENDINGKAN KE SPV/GL SHIFT BERIKUTNYA';
  const V = v => v === '' || v == null ? '-' : fNum(v, v % 1 ? 2 : 0);
  const kepada = d => { const t = [d.s1.length ? d.s1.join(', ') + ' (Shift 1)' : '', d.s2.length ? d.s2.join(', ') + ' (Shift 2)' : ''].filter(Boolean).join(' & '); return !t ? '' : t.length > 74 ? 'PENGAWAS AREA, LIHAT KOLOM PENGAWAS' : t.toUpperCase(); };
  function siap(d) {
    const K = kop({ jenis: d.jenis, set: d.set }), S = d.set || {}, a = d.angka || {}, rtp = d.sub === 'RTP', lph = d.jenis === 'LPH';
    K.lokasi = rtp ? S.DOK_LOKASI_RTP || 'Hauling Road' : S.DOK_LOKASI_PORT || 'Port'; K.form = lph ? S['DOK_FORM_LPH_' + d.sub] || '' : S['DOK_FORM_' + d.sub] || '';
    K.catatan = [rtp ? S.DOK_CATATAN_RTP || CAT_RTP : S.DOK_CATATAN_PORT || '', a.catatan].filter(Boolean).join('. ');
    const plan = [[rtp ? 'COAL RTP' : 'BARGING', V(a.bulan), V(a.hari)], ['ACHIEVEMENT MTD', V(a.mtd), V(a.achv)], ['REMAINING', d.sisa[0] || '-', d.sisa[1] || '-']];
    const kanan = rtp ? [['PLAN UNIT RUN', 'Agreed : ' + V(a.agreed), 'Plan daily : ' + V(a.plan)], ['MP', 'MP hauling : ' + V(a.mp), 'On site : ' + V(a.onsite)]] : [];
    return { K, plan, kanan, rtp, lph };
  }

  // ================================================================ PDF (A4 mendatar)
  async function pdf(d, nama) {
    await muat('js/lib/jspdf.umd.min.js?v=4.2.1', () => window.jspdf);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), { K, plan, kanan, rtp, lph } = siap(d);
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const X0 = 7, X1 = 290, Y0 = 8, BW = 203, w = X1 - X0, XK = X0 + 8, XR = lph ? 104 : rtp ? 150 : 140, XP = XR + (lph ? 32 : rtp ? 30 : 34), XT = XP + (rtp ? 26 : lph ? 30 : 34), XM = rtp ? XT + 18 : XT, XH = XM + 22; // NO | kegiatan | peraturan terkait (V1.6.1) | pengawas | patrol | status | hasil. PKH: kolom kegiatan lebih lebar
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
    const LP = 2.9, awas = a => { fon('times', 'normal', 7); const o = []; [['S1', a.s1, a.k1], ['S2', a.s2, a.k2]].forEach(s => { if (!s[1]) return; pecah(s[0] + ' : ' + s[1], XT - XP - 2).forEach(t => o.push(t)); if (s[2] !== undefined) pecah('Kompetensi : ' + (s[2] || '-'), XT - XP - 2).forEach(t => o.push(t)); }); return o; }, butuh = a => { const n = awas(a).length; return n ? n * LP + 1.4 : 0; };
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
        const c = [XK, XK + 24, XK + 58, XK + 78, rtp ? XK + 97 : XM, rtp ? XK + 125 : XM], y0 = y, hb = [4.1, 3.8, 3.8, 3.8]; doc.setLineWidth(.15); [1, 2, 3, 4, 5].forEach(i => { if (c[i] < XM) doc.line(c[i], y0, c[i], y0 + HP); });
        fon('helvetica', 'bold', 6.6); tulis(['PLAN', 'PRODUKSI'], (c[0] + c[1]) / 2, y0 + 7, { align: 'center' }); tulis('SATUAN TON', c[1] + 1.2, y0 + 2.9); tulis('MONTHLY', c[3] - 1.2, y0 + 2.9, { align: 'right' }); tulis('DAILY', c[4] - 1.2, y0 + 2.9, { align: 'right' });
        let yy = y0 + hb[0]; plan.forEach((r, i) => { doc.line(c[1], yy, c[4], yy); fon('helvetica', i === 2 ? 'normal' : 'bold', 6.8); tulis(r[0], c[1] + 1.2, yy + 2.8); tulis(aman(r[1]), c[3] - 1.2, yy + 2.8, { align: 'right' }); tulis(aman(r[2]), c[4] - 1.2, yy + 2.8, { align: 'right' }); yy += hb[i + 1]; });
        kanan.forEach((r, i) => { const m = (c[4 + i] + (i ? XM : c[5])) / 2; fon('helvetica', 'bold', 6.6); tulis(r[0], m, y0 + 2.9, { align: 'center' }); fon('helvetica', 'normal', 6.8); tulis(aman(r[1]), m, y0 + 8, { align: 'center' }); tulis(aman(r[2]), m, y0 + 11.6, { align: 'center' }); }); doc.setLineWidth(.2);
        d.real.forEach((r, i) => { fon('helvetica', 'normal', 7.2); tulis('Realisasi ' + aman(r[0]), XM + 1.6, y0 + 4 + i * 4.1); fon('helvetica', 'bold', 7.6); tulis(': ' + aman(r[1]), XM + 38, y0 + 4 + i * 4.1); });
        y += HP;
      }
      fon('helvetica', 'bold', 6.8); [['', X0, XK], ['KEGIATAN', XK, XR], ['PERATURAN TERKAIT', XR, XP], ['PENGAWAS', XP, XT]].concat(rtp ? [['PATROL', XT, XM]] : [], lph ? [['STATUS', XM, XH], ['HASIL DAN CATATAN', XH, X1]] : [['', XM, X1]]).forEach(c => { kotak(c[1], y, c[2] - c[1], HT, '#BFBFBF'); tulis(c[0], (c[1] + c[2]) / 2, y + 3.5, { align: 'center' }); });
      return y + HT;
    }
    const XPk = rtp ? XT : XM;
    let y = kepala(false), awal = y, no2 = true; const tutup = yy => { doc.line(X0, awal, X0, yy); doc.line(XK, awal, XK, yy); doc.line(XR, awal, XR, yy); doc.line(XP, awal, XP, yy); doc.line(XM, awal, XM, yy); doc.line(X1, awal, X1, yy); if (rtp) doc.line(XT, awal, XT, yy); doc.line(X0, yy, X1, yy); if (lph) doc.line(XH, awal, XH, yy); };
    const patrol = yy => { if (rtp && d.angka && d.angka.patrol) { fon('times', 'bold', 7.5); const t = pecah(String(d.angka.patrol).split(/\s*;\s*/).join('\n'), XM - XT - 2); doc.text(t, (XT + XM) / 2, Math.min((awal + yy) / 2, yy - t.length * 3.4) - t.length * 1.4, { align: 'center' }); } };
    const ganti = () => { tutup(y); patrol(y); doc.addPage(); y = awal = kepala(true); };
    const batas = BW - KAKI;
    d.areas.forEach(a => {
      const band = l => { doc.setFillColor('#E7E7E7'); doc.rect(XK, y, XPk - XK, HB, 'F'); if (lph) { doc.setFillColor('#E7E7E7'); doc.rect(XM, y, X1 - XM, HB, 'F'); } fon('helvetica', 'bold', 7.2); tulis(aman(a.area) + (l ? ' (lanjutan)' : ''), XK + 1.4, y + HB * .72); tulis(aman(a.km), (XK + XPk) / 2, y + HB * .72, { align: 'center' }); if (no2) { tulis('2', X0 + 4, y + HB * .72, { align: 'center' }); no2 = false; } y += HB; };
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
    if (batas > y) y = batas; tutup(y); patrol(y);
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

  // ================================================================ EXCEL
  async function excel(d, nama) {
    await muat('js/lib/exceljs.min.js?v=4.4.0', () => window.ExcelJS);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), { K, kanan, rtp, lph } = siap(d), a = d.angka || {};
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
    [[rtp ? 'COAL RTP' : 'BARGING', a.bulan, a.hari], ['ACHIEVEMENT MTD', a.mtd, a.achv]].forEach((r, i) => { sel(6 + i, 4, 6 + i, 4, r[0], { b: 1 }); sel(6 + i, 5, 6 + i, 5, isiN(r[1]), { b: 1, h: 'right', nf }); sel(6 + i, 6, 6 + i, 6, isiN(r[2]), { b: 1, h: 'right', nf }); });
    sel(8, 4, 8, 4, 'REMAINING'); [['E', a.mtd, a.bulan, 5], ['F', a.achv, a.hari, 6]].forEach(k => sel(8, k[3], 8, k[3], ada(k[1]) && ada(k[2]) ? { formula: k[0] + '7-' + k[0] + '6', result: k[1] - k[2] } : '', { h: 'right', nf }));
    [0, 1].forEach(i => { const k = kanan[i], c = 7 + i, c2 = c + i; sel(5, c, 5, c2, k ? k[0] : '', { b: 1, h: 'center' }); sel(6, c, 8, c2, k ? k[1] + '\n' + k[2] : '', { h: 'center' }); });
    sel(5, 10, 8, 12, d.real.map(r => 'Realisasi ' + r[0] + ' : ' + r[1]).join('\n'), { b: 1, v: 'top' });
    // 2. kegiatan
    let r = 9; ws.getRow(r).height = 17; sel(r, 1, r, 1, '', { bg: 'BFBFBF' }); sel(r, 2, r, 6, 'KEGIATAN', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 7, r, 7, 'PERATURAN TERKAIT', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 8, r, 8, 'PENGAWAS', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 9, r, 9, rtp ? 'PATROL' : '', { b: 1, h: 'center', bg: 'BFBFBF' });
    if (lph) { sel(r, 10, r, 10, 'STATUS', { b: 1, h: 'center', bg: 'BFBFBF' }); sel(r, 11, r, 12, 'HASIL DAN CATATAN', { b: 1, h: 'center', bg: 'BFBFBF' }); } else sel(r, 10, r, 12, '', { bg: 'BFBFBF' }); r++;
    const rA = r, bar = (t, lb) => String(t || '').split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length * 1.1 / lb)), 0);
    d.areas.forEach(x => {
      ws.getRow(r).height = 16; sel(r, 2, r, 4, x.area, { b: 1, bg: 'E7E7E7' }); sel(r, 5, r, 8, x.km, { b: 1, bg: 'E7E7E7' }); if (lph) sel(r, 10, r, 12, '', { bg: 'E7E7E7' }); r++; const r0 = r;
      x.jobs.forEach(j => { const h = j.hasil.map(t => (j.hasil.length > 1 ? '- ' : '') + t).join('\n'); const at = (j.atur || []).join('\n'); ws.getRow(r).height = Math.min(Math.max(bar(j.kerja, 80), bar(at, 30), bar(h, 59), 1) * 12.5 + 4, 380); sel(r, 7, r, 7, at, { v: 'top' }); sel(r, 2, r, 2, j.no, { h: 'center', v: 'top' }); sel(r, 3, r, 6, j.kerja, { v: 'top' }); if (lph) { sel(r, 10, r, 10, j.status, { b: 1, v: 'top', w: WARNA[j.st] || '000000' }); sel(r, 11, r, 12, h, { v: 'top' }); } r++; });
      const pg = [[x.s1, x.k1, 'S1 : '], [x.s2, x.k2, 'S2 : ']].filter(s => s[0]).map(s => s[2] + s[0] + (s[1] === undefined ? '' : '\nKompetensi : ' + (s[1] || '-'))).join('\n');
      let tg = 0; for (let q = r0; q < r; q++) tg += ws.getRow(q).height; const kr = bar(pg, 27) * 12.5 + 4 - tg; if (kr > 0) ws.getRow(r - 1).height += kr; // area dengan satu pekerjaan: baris ditinggikan agar kompetensi tidak terpotong
      sel(r0, 8, r - 1, 8, pg, { f: TN, v: 'top' });
    });
    if (r > rA) { sel(rA, 1, r - 1, 1, 2, { b: 1, h: 'center', v: 'top' }); sel(rA, 9, r - 1, 9, rtp ? String(a.patrol || '').split(/\s*;\s*/).join('\n') : '', { f: TN, b: 1, s: 11, h: 'center' }); if (!lph) sel(rA, 10, r - 1, 12, ''); }
    ws.getRow(r).height = Math.max(30, bar(K.catatan, 150) * 13 + 4, bar(d.catatan, 78) * 13 + 4); sel(r, 1, r, 9, 'CATATAN : ' + K.catatan, { f: TN, b: 1, v: 'top' }); sel(r, 10, r, 12, 'CATATAN : ' + d.catatan, { f: TN, b: 1, v: 'top' }); r++;
    ws.getRow(r).height = 20; ws.getRow(r + 1).height = 20; sel(r, 1, r, 6, 'DIBUAT OLEH : ' + String(d.dibuat).toUpperCase(), { f: TN, b: 1 }); sel(r + 1, 1, r + 1, 6, 'KEPADA : ' + kepada(d), { f: TN, b: 1 }); sel(r, 7, r + 1, 9, 'PARAF : (                         )', { f: TN, b: 1, h: 'center' });
    sel(r, 10, r, 11, 'DILAPORKAN OLEH : ' + String(d.dilaporkan).toUpperCase() + (d.waktu ? '  (' + d.waktu + ')' : ''), { f: TN, b: 1 }); sel(r + 1, 10, r + 1, 11, 'SHIFT : ' + (lph ? d.shift : '') + (d.rev ? '          ' + d.rev : ''), { f: TN, b: 1, w: /^DRAF/.test(d.rev) ? 'A61B1B' : '' }); sel(r, 12, r + 1, 12, 'PARAF : (               )', { f: TN, b: 1, h: 'center' });
    ws.pageSetup.printArea = 'A1:L' + (r + 1);
    if (d.foto.length) {
      const wf = wb.addWorksheet('FOTO', { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } }); wf.columns = [44, 44, 44].map(x => ({ width: x })); wf.getCell(1, 1).value = 'LAMPIRAN FOTO ' + d.judul.toUpperCase() + ', ' + tglDok(d.tanggal) + ' SHIFT ' + d.shift; wf.getCell(1, 1).font = { name: TN, size: 12, bold: true };
      d.foto.forEach((f, i) => { const br = 2 + Math.floor(i / 3) * 2, W = 300, H = 225, s = Math.min(W / f.data.w, H / f.data.h); wf.getRow(br).height = 176; wf.getRow(br + 1).height = 18; wf.addImage(wb.addImage({ base64: f.data.url, extension: 'jpeg' }), { tl: { col: (i % 3) + .02, row: br - 1 + .02 }, ext: { width: f.data.w * s, height: f.data.h * s }, editAs: 'oneCell' }); const c = wf.getCell(br + 1, (i % 3) + 1); c.value = f.ket; c.font = { name: 'Arial', size: 9 }; });
    }
    simpan(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nama + '.xlsx');
  }
  return { pdf, excel };
})();
