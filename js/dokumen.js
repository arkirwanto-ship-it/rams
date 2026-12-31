/* HARPA (dulu RAMS) V1.5, diperbarui V1.6.8 — dokumen LPH (Laporan Pekerjaan Harian) Road Maintenance dalam Excel dan PDF, dan alat bersama untuk js/pkh.js dan js/subdok.js.
   Kolom mengikuti form PKH Road Maintenance 28 Des 2026 (PIC, PROFIL RESIKO, (INK/JSA/SOP) TERKAIT). Susunan mengikuti form "Perintah Kerja Harian": instruksi kerja di kiri, laporan pelaksanaan di kanan, satu lembar per area pengawas.
   Dimuat hanya saat tombol unduh ditekan. Pustaka: ExcelJS 4.4.0 & jsPDF 4.2.1 (js/lib, lisensi MIT). */
window.Dok = (() => {
  const BLN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  const tglDok = t => +t.slice(8, 10) + ' ' + BLN[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4);
  const WARNA = { OK: '1F6B2E', SBG: '8A4500', TDK: 'A61B1B', CEK: '8A4500', BELUM: '4A5866' };
  const KOLOM = ['NO', 'PEKERJAAN', 'LOKASI', 'UNIT', 'PIC', 'PROFIL RESIKO', '(INK/JSA/SOP) TERKAIT', 'STATUS', 'AKTUAL PELAKSANAAN', 'CATATAN / ISSUE']; // judul persis seperti di form
  const CAT_RTP = 'CHECKLIST OPERASIONAL HAULING DAN TES FATIGUE WAJIB DIBUAT & DITANDATANGANI SERTA WAJIB DIPENDINGKAN KE SPV/GL SHIFT BERIKUTNYA';
  const shiftNo = s => String(s).replace(/\D/g, '') || s;
  /** Isi kepala dan catatan dokumen dari Pengaturan. d: { jenis: PKH | LPH, sub: RM (bawaan) | RTP | PORT, set } */
  function kop(d) {
    const S = d.set || {}, v = (k, x) => S[k] || x, l = d.jenis === 'LPH', ub = d.sub === 'RTP' ? { lokasi: v('DOK_LOKASI_RTP', 'Hauling Road'), form: l ? v('DOK_FORM_LPH_RTP', '') : S.DOK_FORM_RTP === undefined ? 'PROD06F-009' : S.DOK_FORM_RTP, rev: l ? '' : S.DOK_REVISI_RTP === undefined ? '1' : S.DOK_REVISI_RTP, catatan: v('DOK_CATATAN_RTP', CAT_RTP) }
      : d.sub === 'PORT' ? { lokasi: v('DOK_LOKASI_PORT', 'Port'), form: v(l ? 'DOK_FORM_LPH_PORT' : 'DOK_FORM_PORT', ''), catatan: v('DOK_CATATAN_PORT', '') } : {};
    return Object.assign({ judul: l ? 'LAPORAN PEKERJAAN HARIAN' : 'PERINTAH KERJA HARIAN', pt: v('DOK_PERUSAHAAN', 'PT. SAPTAINDRA SEJATI'), site: v('DOK_JOBSITE', 'MARUWAI COAL OPERATION'), lokasi: v('DOK_LOKASI', 'Hauling Road MACO'),
      dari: v('DOK_DARI', 'SECTION HEAD PRODUKSI'), kepada: v('DOK_KEPADA', 'SUPERVISOR & GROUP LEADER PRODUKSI'), tembusan: v('DOK_TEMBUSAN', 'ENGINEERING SECTION'), form: l ? v('DOK_FORM_LPH', '') : v('DOK_FORM', ''),
      catatan: v('DOK_CATATAN', 'RAMBU MAINTENANCE WAJIB TERPASANG DAN WAJIB TERDAPAT TRAFFICMAN DI LOKASI PEKERJAAN.') }, ub);
  }
  const muat = (src, ada) => ada() ? Promise.resolve() : new Promise((r, j) => { const s = document.createElement('script'); s.src = src; s.onload = r; s.onerror = () => j(new Error('Pustaka dokumen gagal dimuat. Periksa sinyal.')); document.head.appendChild(s); });
  async function gambar(src) { const b = await (await fetch(src)).blob(); return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); }
  function simpan(blob, nama) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  // ================================================================ kaki dokumen (V1.6.7), dipakai semua PKH dan LPH
  // orang = [{ l: 'DIBUAT OLEH' | 'KEPADA', n: nama, t: { d, w, h } tanda tangan yang sudah disetujui | null, pada }]. Titik dua, nama, PARAF, dan kurungnya sejajar di kedua baris.
  const KAKI = 14; // mm, dua baris
  /** o: { x0, xm, x1, y, uk (huruf), aman, orang, lapor, waktu, shift, rev } */
  function kakiPdf(doc, o) {
    const h = KAKI / 2, aman = o.aman, uk = o.uk || 7, fon = (u, w) => { doc.setFont('times', 'bold'); doc.setFontSize(u); doc.setTextColor(w || '#000000'); }, dasar = i => o.y + h * i + h / 2 + uk * .125;
    const muatT = (t, x, y, lb) => { let u = uk; fon(u); while (doc.getTextWidth(t) > lb && u > 5) { u -= .2; fon(u); } const L = doc.getTextWidth(t) > lb ? doc.splitTextToSize(t, lb).slice(0, 2) : [t]; doc.text(L, x, L.length > 1 ? y - u * .19 : y); fon(uk); };
    /** PARAF : (          ) → titik tengah kurungnya */
    const paraf = (x, y, lb) => { doc.text('PARAF', x, y); doc.text(':', x + 10.5, y); doc.text('(', x + 13, y); doc.text(')', x + 13 + lb, y); return x + 13.6 + lb / 2; };
    doc.rect(o.x0, o.y, o.xm - o.x0, KAKI); doc.rect(o.xm, o.y, o.x1 - o.xm, KAKI); fon(uk);
    const xP = o.x0 + Math.min(104, (o.xm - o.x0) - 58), lbP = 38; doc.line(o.x0, o.y + h, o.xm, o.y + h);
    o.orang.forEach((p, i) => {
      const y = dasar(i); doc.text(p.l, o.x0 + 1.5, y); doc.text(':', o.x0 + 21.5, y); muatT(aman(p.n), o.x0 + 24, y, xP - o.x0 - 27); const xt = paraf(xP, y, lbP);
      if (p.t && p.t.w && p.t.h) { const s = Math.min((lbP - 4) / p.t.w, h * 1.12 / p.t.h), w = p.t.w * s, t = p.t.h * s; doc.addImage(p.t.d, 'PNG', xt - w / 2, o.y + h * i + (h - t) / 2, w, t, p.t.d.length + p.t.d.slice(-24)); }
    });
    const xT = o.xm + 26, xK = o.x1 - 50; doc.text('DILAPORKAN OLEH', o.xm + 1.5, dasar(0)); doc.text(':', xT, dasar(0)); if (o.lapor) muatT(aman(o.lapor).toUpperCase() + (o.waktu ? '  (' + aman(o.waktu) + ')' : ''), xT + 2.5, dasar(0), xK - xT - 4);
    doc.text('SHIFT', o.xm + 1.5, dasar(1)); doc.text(':', xT, dasar(1)); doc.text(aman(o.shift), xT + 2.5, dasar(1)); if (o.rev) { fon(uk, /^DRAF/.test(o.rev) ? '#A61B1B' : ''); doc.text(aman(o.rev), xT + 14, dasar(1)); fon(uk); } paraf(xK, o.y + KAKI / 2 + uk * .125, 34);
  }
  /** Keterangan kecil di bawah halaman: siapa menyetujui dan kapan, sesuai catatan server. */
  const wktu = ms => { const t = new Date(ms + 7 * 3600e3).toISOString(); return t.slice(8, 10) + '-' + t.slice(5, 7) + '-' + t.slice(0, 4) + ' ' + t.slice(11, 16); };
  const setuju = L => { const s = L.filter(p => p.t && p.pada).map(p => p.n + ' ' + wktu(p.pada)).filter((x, i, a) => a.indexOf(x) === i); return s.length ? ' - disetujui di HARPA oleh ' + s.join(', ') : ''; };
  /** o: { r (baris pertama), kol: [kolom akhir label, nama, paraf], s (huruf), t (tinggi baris, poin), orang, garis } */
  function kakiXlsx(wb, ws, o) {
    const T = { style: 'thin', color: { argb: 'FF' + (o.garis || '222222') } }, K = [[1, o.kol[0]], [o.kol[0] + 1, o.kol[1]], [o.kol[1] + 1, o.kol[2]]], s = o.s || 11, px = c => ws.getColumn(c).width * 7 + 5;
    // lebar teks Times tebal (em) sampai kurung buka dan jarak antarkurung, supaya tanda tangannya jatuh di tengah kurung
    const buka = 5.05, spasi = 38, isiK = spasi * .25;
    o.orang.forEach((p, i) => {
      const r = o.r + i; ws.getRow(r).height = o.t;
      [p.l, ':  ' + p.n, 'PARAF  :  (' + ' '.repeat(spasi) + ')'].forEach((v, k) => {
        const [a, b] = K[k]; if (a !== b) ws.mergeCells(r, a, r, b); for (let c = a; c <= b; c++) ws.getCell(r, c).style = { border: Object.assign({ top: T, bottom: T }, k === 0 && c === a ? { left: T } : {}, k === 2 && c === b ? { right: T } : {}) };
        const c = ws.getCell(r, a); c.value = v; c.font = { name: 'Times New Roman', size: s, bold: true }; c.alignment = { horizontal: 'left', vertical: 'middle', wrapText: false, shrinkToFit: k === 1 };
      });
      if (!p.t || !p.t.w || !p.t.h) return;
      const pp = 96 / 72, H = o.t * pp, lb = isiK * s * pp, z = Math.min((lb - 8) / p.t.w, H * .94 / p.t.h), w = p.t.w * z, t = p.t.h * z; let x = 3 + (buka * s * pp) + (lb - w) / 2, c = K[2][0]; while (c < K[2][1] && x > px(c)) { x -= px(c); c++; }
      ws.addImage(wb.addImage({ base64: p.t.d, extension: 'png' }), { tl: { nativeCol: c - 1, nativeColOff: Math.round(x * 9525), nativeRow: r - 1, nativeRowOff: Math.round((H - t) / 2 * 9525) }, ext: { width: w, height: t }, editAs: 'oneCell' });
    });
  }

  /** Laporan di luar rencana menjadi lembar tersendiri di bagian akhir (hanya bila semua area diunduh). */
  function lembar(d) {
    const L = d.areas.map(a => a);
    if (d.luar && d.luar.length) L.push({ area: 'DI LUAR RENCANA', pengawas: '-', kode: '', orang: [{ l: 'DIBUAT OLEH', n: '' }, { l: 'KEPADA', n: '' }], dilaporkan: '', waktu: '', catatan: '', luar: true, jobs: d.luar.map((x, i) => ({ no: i + 1, kerja: x.kerja + ' (tidak ada di rencana)', lokasi: '-', unit: '-', pic: [], risiko: '', atur: x.atur || [], ket: '', st: 'OK', status: 'Terlaksana', aktual: x.aktual || [x.lokasi + ' | ' + x.unit, 'Pelapor: ' + x.oleh], catatan: x.catatan, foto: [] })) });
    return L;
  }

  // ================================================================ PDF (A4 mendatar)
  async function pdf(d, nama) {
    await muat('js/lib/jspdf.umd.min.js?v=4.2.1', () => window.jspdf);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]);
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true }), K = kop(d);
    const X0 = 7, X1 = 290, Y0 = 8, BW = 203, w = X1 - X0;
    // lebar kolom: kiri instruksi kerja, kanan laporan pelaksanaan
    const C = [7, 33, 25, 21, 29, 19, 32, 17, 34, 29, 37].map((b, i) => [KOLOM[i] || 'FOTO', b]); // jumlah 283
    let x = X0; C.forEach(c => { c[2] = x; x += c[1]; }); const XM = C[7][2];
    const aman = s => String(s == null ? '' : s).normalize('NFC').replace(/³/g, '3').replace(/²/g, '2').replace(/[–—]/g, '-').replace(/→/g, '->').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[^\x09\x0a\x20-\x7e\xa0-\xff]/g, '');
    const fon = (f, st, uk, warna) => { doc.setFont(f, st); doc.setFontSize(uk); doc.setTextColor('#' + (warna || '000000')); };
    const kotak = (a, b, c, e, isi) => { if (isi) { doc.setFillColor(isi); doc.rect(a, b, c, e, 'FD'); } else doc.rect(a, b, c, e); };
    const pecah = (s, lb) => aman(s) ? doc.splitTextToSize(aman(s), lb) : [];
    doc.setDrawColor('#444444'); doc.setLineWidth(.2);
    let hal = 0; const LS = lembar(d);

    function kepala(a) {
      hal++; let y = Y0;
      if (K.form) { fon('times', 'italic', 6); doc.text('FORM NO. ' + aman(K.form), X1, y - 1.5, { align: 'right' }); }
      doc.setLineWidth(.35); kotak(X0, y, w, 15); doc.setLineWidth(.2);
      doc.addImage(L1, 'PNG', X0 + 2, y + 4.4, 19, 6.2, 'logo1'); fon('times', 'bold', 8.5); doc.text(aman(K.pt), X0 + 24, y + 6.5); fon('times', 'bold', 7); doc.text('JOBSITE : ' + aman(K.site), X0 + 24, y + 11);
      doc.line(X0 + 82, y, X0 + 82, y + 15); fon('times', 'bold', 15); doc.text(K.judul, X0 + 134, y + 9.4, { align: 'center' });
      const a1 = X0 + 186; doc.line(a1, y, a1, y + 15); doc.line(a1, y + 7.5, a1 + 62, y + 7.5); doc.line(a1 + 44, y, a1 + 44, y + 15); doc.line(a1 + 62, y, a1 + 62, y + 15);
      fon('times', 'bold', 7); doc.text('LOKASI', a1 + 1.5, y + 4.6); doc.text('TANGGAL', a1 + 1.5, y + 12); doc.text(': ' + aman(K.lokasi), a1 + 15, y + 4.6); doc.text(': ' + tglDok(d.tanggal), a1 + 15, y + 12);
      doc.text('SHIFT : ' + aman(shiftNo(d.shift)), a1 + 45.5, y + 4.6); doc.text('HAL : ' + hal, a1 + 45.5, y + 12);
      doc.addImage(L2, 'PNG', a1 + 65.5, y + 2.8, 29, 8, 'logo2'); y += 15;
      fon('times', 'bolditalic', 7); kotak(X0, y, w, 5.5); doc.text('DARI : ' + aman(K.dari), X0 + 1.5, y + 3.7); doc.text('KEPADA : ' + aman(K.kepada), X0 + 84, y + 3.7); doc.text('TEMBUSAN : ' + aman(K.tembusan), X0 + 188, y + 3.7); y += 5.5;
      fon('times', 'bold', 9); kotak(X0, y, XM - X0, 6); kotak(XM, y, X1 - XM, 6); doc.text('INSTRUKSI KERJA', (X0 + XM) / 2, y + 4.2, { align: 'center' }); doc.text('LAPORAN PELAKSANAAN', (XM + X1) / 2, y + 4.2, { align: 'center' }); y += 6;
      C.forEach(c => { let u = 6.8; fon('helvetica', 'bold', u); while (doc.getTextWidth(c[0]) > c[1] - 1 && u > 5) { u -= .2; fon('helvetica', 'bold', u); } kotak(c[2], y, c[1], 5.5, '#BFBFBF'); doc.text(c[0], c[2] + c[1] / 2, y + 3.7, { align: 'center' }); }); y += 5.5;
      // V1.6.1: kompetensi di bawah nama pengawas, mulai dari kolom UNIT seperti form Excel
      fon('helvetica', 'bold', 7.8); const nmA = pecah(a.area, C[3][2] - X0 - 3).slice(0, 2), pg = a.luar ? [] : [].concat(pecah('Pengawas S' + shiftNo(d.shift) + ' : ' + a.pengawas + (a.kode ? ' (' + a.kode + ')' : ''), X1 - C[3][2] - 3), a.komp === undefined ? [] : pecah('Kompetensi : ' + (a.komp || '-'), X1 - C[3][2] - 3)), hb = 2.2 + Math.max(nmA.length, pg.length, 1) * 3.4;
      kotak(X0, y, w, hb, '#E7E7E7'); nmA.forEach((s, i) => doc.text(s, X0 + 1.5, y + 3.8 + i * 3.4)); pg.forEach((s, i) => doc.text(s, C[3][2] + 1.2, y + 3.8 + i * 3.4));
      return y + hb;
    }
    let UK = 7.2, LH = 3.15; const FW = 16.9, FH = 12.7;
    const isiFoto = j => j.foto.slice(0, 6);
    function baris(j) {
      fon('helvetica', 'normal', UK);
      const t = [[String(j.no)], pecah(j.kerja + (j.ket ? '\n' + j.ket : ''), C[1][1] - 2.4), pecah(j.lokasi, C[2][1] - 2.4), pecah(j.unit, C[3][1] - 2.4), pecah((j.pic || []).join('\n'), C[4][1] - 2.4), pecah(j.risiko, C[5][1] - 2.4), [].concat.apply([], (j.atur || []).map(z => pecah(z, C[6][1] - 2.4))), pecah(j.status, C[7][1] - 2.4),
        [].concat.apply([], j.aktual.map(z => pecah(z, C[8][1] - 2.4))), [].concat.apply([], j.catatan.map(z => pecah((j.catatan.length > 1 ? '- ' : '') + z, C[9][1] - 2.4)))];
      const nf = isiFoto(j).length, hf = nf ? Math.ceil(nf / 2) * (FH + (isiFoto(j).some(f => f.ket) ? 4 : 1)) + 1.4 : 0;
      return { t, h: Math.max(true ? 9 : 10, Math.max.apply(null, t.map(z => z.length)) * LH + 3, hf) };
    }
    function gambarBaris(j, b, y) {
      const wr = AturUI.warnaRisiko(j.risiko); C.forEach((c, i) => kotak(c[2], y, c[1], b.h, i === 5 && wr ? '#' + wr : '')); // V1.6.8: kolom Profil Resiko berwarna
      b.t.forEach((t, i) => { const st = i === 7; if (i === 5 && wr) { fon('helvetica', 'bold', UK); doc.text(j.risiko, C[5][2] + C[5][1] / 2, y + b.h / 2 + UK * .125, { align: 'center' }); return; } fon('helvetica', st || i === 0 ? 'bold' : 'normal', UK, st ? WARNA[j.st] : ''); t.forEach((s, k) => { const yy = y + UK / 2 + k * LH; if (i === 0) doc.text(s, C[0][2] + 4, yy, { align: 'center' }); else doc.text(s, C[i][2] + 1.2, yy); }); });
      const adaKet = isiFoto(j).some(f => f.ket), lk = FH + (adaKet ? 4 : 1);
      isiFoto(j).forEach((f, i) => { const fx = C[10][2] + 1.1 + (i % 2) * (FW + 1), fy = y + 1.2 + Math.floor(i / 2) * lk, s = Math.min(FW / f.data.w, FH / f.data.h), fw = f.data.w * s, fh = f.data.h * s; doc.addImage(f.data.url, 'JPEG', fx + (FW - fw) / 2, fy + (FH - fh) / 2, fw, fh, f.alias); if (f.ket) { fon('helvetica', 'normal', 6); doc.text(aman(f.ket), fx + FW / 2, fy + FH + 2.4, { align: 'center' }); } });
    }
    function kaki(a, y) {
      kotak(X0, y, XM - X0, 11); kotak(XM, y, X1 - XM, 11); fon('times', 'bold', 6.8); doc.text('CATATAN :', X0 + 1.5, y + 4); doc.text(pecah(K.catatan, XM - X0 - 26), X0 + 20, y + 4); doc.text('CATATAN :', XM + 1.5, y + 4);
      fon('helvetica', 'normal', 7); doc.text(pecah(a.catatan, X1 - XM - 24).slice(0, 2), XM + 20, y + 4); y += 11;
      kakiPdf(doc, { x0: X0, xm: XM, x1: X1, y, aman, orang: a.orang, lapor: a.dilaporkan, waktu: a.waktu, shift: a.luar ? '' : shiftNo(d.shift), rev: a.rev });
    }
    LS.forEach((a, ai) => {
      if (ai) doc.addPage(); let y = kepala(a);
      // V1.6.3: satu area diusahakan muat satu lembar seperti form Excel; huruf mengecil paling jauh ke 5,8 pt (form asli tercetak ± 5,6 pt). Lebih dari itu: huruf normal, lanjut ke lembar berikutnya
      const pas = u => { UK = u; LH = u * .4375; return y + 11 + KAKI + a.jobs.reduce((n, j) => n + baris(j).h, 0) <= BW; };
      let u = 7.2; while (u > 5.8 && !pas(u)) u = Math.round((u - .2) * 10) / 10; if (!pas(u)) pas(7.2);
      a.jobs.forEach((j, ji) => {
        j.foto.forEach((f, i) => { f.alias = 'f' + ai + '_' + ji + '_' + i; });
        const b = baris(j); if (y + b.h > BW) { doc.addPage(); y = kepala(a); } gambarBaris(j, b, y); y += b.h;
      });
      const yk = BW - 11 - KAKI; if (y > yk) { doc.addPage(); y = kepala(a); }
      kotak(X0, y, XM - X0, yk - y); kotak(XM, y, X1 - XM, yk - y); kaki(a, yk);
      // lampiran foto ukuran besar
      const fs = [].concat.apply([], a.jobs.map(j => j.foto.map(f => ({ f, k: 'No. ' + j.no + ' ' + j.kerja + (f.ket ? ' (' + f.ket + ')' : '') }))));
      for (let i = 0; i < fs.length; i += 6) {
        doc.addPage(); hal++; fon('times', 'bold', 11); doc.text('LAMPIRAN FOTO - ' + aman(a.area), X0, Y0 + 4); fon('times', 'bold', 7.5); doc.text(tglDok(d.tanggal) + '   SHIFT ' + aman(shiftNo(d.shift)) + '   HAL : ' + hal, X1, Y0 + 4, { align: 'right' });
        fs.slice(i, i + 6).forEach((o, k) => { const cx = X0 + (k % 3) * 95.5, cy = Y0 + 9 + Math.floor(k / 3) * 93, W = 92, H = 83, s = Math.min(W / o.f.data.w, H / o.f.data.h), fw = o.f.data.w * s, fh = o.f.data.h * s; doc.setDrawColor('#BBBBBB'); kotak(cx, cy, W, H); doc.setDrawColor('#444444'); doc.addImage(o.f.data.url, 'JPEG', cx + (W - fw) / 2, cy + (H - fh) / 2, fw, fh, o.f.alias); fon('helvetica', 'normal', 7.5); doc.text(pecah(o.k, W).slice(0, 2), cx, cy + H + 3.6); });
      }
    });
    fon('helvetica', 'normal', 5.8, '666666'); const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); fon('helvetica', 'normal', 5.8, '666666'); doc.text('Dibuat dari HARPA ' + (window.APP_VER || '') + ' - halaman ' + i + ' dari ' + n + aman(setuju([].concat.apply([], LS.map(a => a.orang)))), X0, BW + 2.8); }
    simpan(doc.output('blob'), nama + '.pdf');
  }

  // ================================================================ EXCEL
  async function excel(d, nama) {
    await muat('js/lib/exceljs.min.js?v=4.4.0', () => window.ExcelJS);
    const [L1, L2] = await Promise.all([gambar('img/dok-alamtri.png'), gambar('img/dok-sms.png')]), K = kop(d);
    const wb = new ExcelJS.Workbook(); wb.creator = 'HARPA'; const g1 = wb.addImage({ base64: L1, extension: 'png' }), g2 = wb.addImage({ base64: L2, extension: 'png' });
    const tipis = { style: 'thin', color: { argb: 'FF444444' } }, B = { top: tipis, left: tipis, bottom: tipis, right: tipis }, isi = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
    const kolF = 3, LB = [5, 28, 23, 17, 20, 13, 28, 15, 31, 28, 16, 16, 16], dipakai = {}; // lebar seperti form 28 Des 2026; PIC dilebarkan (15 → 20) agar kompetensi muat, foto: 3 kolom K–M
    lembar(d).forEach((a, ai) => {
      let nm = (ai + 1) + '. ' + a.area.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' '); nm = nm.slice(0, 31).trim(); if (dipakai[nm]) nm = nm.slice(0, 28) + ' ' + ai; dipakai[nm] = 1;
      const ws = wb.addWorksheet(nm, { views: [{ showGridLines: false, state: 'frozen', ySplit: 6 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: .25, right: .25, top: .3, bottom: .35, header: .1, footer: .15 }, printTitlesRow: '1:6' }, headerFooter: { oddFooter: '&L&7Dibuat dari HARPA ' + (window.APP_VER || '') + '&R&7Halaman &P dari &N' } });
      ws.columns = LB.map(x => ({ width: x }));
      const sel = (r1, c1, r2, c2, v, o) => { o = o || {}; if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) ws.getCell(r, c).border = B; const s = ws.getCell(r1, c1); s.value = v; s.font = Object.assign({ name: o.f || 'Arial', size: o.s || 9, bold: !!o.b, italic: !!o.i }, o.w ? { color: { argb: 'FF' + o.w } } : {}); s.alignment = { horizontal: o.h || 'left', vertical: o.v || 'middle', wrapText: true, indent: o.n || 0 }; if (o.bg) s.fill = isi(o.bg); return s; };
      const TN = 'Times New Roman';
      ws.getRow(1).height = 25; ws.getRow(2).height = 25; [3, 4, 5, 6].forEach(r => { ws.getRow(r).height = 18; });
      sel(1, 1, 2, 3, { richText: [{ text: K.pt + '\n', font: { name: TN, size: 12, bold: true } }, { text: 'JOBSITE : ' + K.site, font: { name: TN, size: 9, bold: true } }] }, { n: 16 }); ws.addImage(g1, { tl: { col: .15, row: .55 }, ext: { width: 104, height: 34 }, editAs: 'oneCell' });
      sel(1, 4, 2, 9, K.judul, { f: TN, s: 18, b: 1, h: 'center' });
      sel(1, 10, 1, 10, 'LOKASI : ' + K.lokasi, { f: TN, b: 1 }); sel(2, 10, 2, 10, 'TANGGAL : ' + tglDok(d.tanggal), { f: TN, b: 1 }); sel(1, 11, 1, 11, 'SHIFT : ' + shiftNo(d.shift), { f: TN, b: 1 }); sel(2, 11, 2, 11, 'LEMBAR : ' + (ai + 1), { f: TN, b: 1 });
      sel(1, 12, 2, 13, K.form ? 'FORM NO. ' + K.form : '', { f: TN, s: 7, i: 1, h: 'right', v: 'bottom' }); ws.addImage(g2, { tl: { col: 11.2, row: .3 }, ext: { width: 160, height: 44 }, editAs: 'oneCell' });
      sel(3, 1, 3, 3, 'DARI : ' + K.dari, { f: TN, b: 1, i: 1 }); sel(3, 4, 3, 9, 'KEPADA : ' + K.kepada, { f: TN, b: 1, i: 1 }); sel(3, 10, 3, 13, 'TEMBUSAN : ' + K.tembusan, { f: TN, b: 1, i: 1 });
      sel(4, 1, 4, 7, 'INSTRUKSI KERJA', { f: TN, s: 11, b: 1, h: 'center' }); sel(4, 8, 4, 13, 'LAPORAN PELAKSANAAN', { f: TN, s: 11, b: 1, h: 'center' });
      KOLOM.forEach((t, i) => sel(5, i + 1, 5, i + 1, t, { b: 1, h: 'center', bg: 'BFBFBF' })); sel(5, 11, 5, 13, 'FOTO', { b: 1, h: 'center', bg: 'BFBFBF' });
      sel(6, 1, 6, 3, a.area, { b: 1, s: 10, bg: 'E7E7E7' }); sel(6, 4, 6, 13, a.luar ? '' : 'Pengawas S' + shiftNo(d.shift) + ' : ' + a.pengawas + (a.kode ? ' (' + a.kode + ')' : '') + (a.komp === undefined ? '' : '\nKompetensi : ' + (a.komp || '-')), { b: 1, s: 10, bg: 'E7E7E7' }); if (!a.luar && a.komp !== undefined) ws.getRow(6).height = 16 + 14 * Math.ceil((a.komp.length + 14) / 150);
      let r = 7; const bar = (t, lb) => String(t || '').split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length * 1.08 / lb)), 0);
      a.jobs.forEach(j => {
        const ak = j.aktual.join('\n'), ct = j.catatan.map(z => (j.catatan.length > 1 ? '- ' : '') + z).join('\n'), kerja = j.kerja + (j.ket ? '\n' + j.ket : ''), at = (j.atur || []).join('\n'), pic = (j.pic || []).join('\n'), foto = j.foto.slice(0, 6), nb = Math.ceil(foto.length / kolF);
        const h = Math.max(30, Math.max(bar(kerja, LB[1]), bar(j.lokasi, LB[2]), bar(j.unit, LB[3]), bar(pic, LB[4]), bar(j.risiko, LB[5]), bar(at, LB[6]), bar(ak, LB[8]), bar(ct, LB[9])) * 12.5 + 6, nb * 78 + (nb ? 14 : 0));
        ws.getRow(r).height = Math.min(h, 400);
        const T = { v: 'top' }; sel(r, 1, r, 1, j.no, { b: 1, h: 'center', v: 'top' }); [kerja, j.lokasi, j.unit, pic, j.risiko || '', at].forEach((t, i) => { const w = i === 4 && AturUI.warnaRisiko(t); sel(r, i + 2, r, i + 2, t, w ? { b: 1, h: 'center', bg: w, w: '000000' } : T); }); sel(r, 8, r, 8, j.status, { b: 1, v: 'top', w: WARNA[j.st] || '000000' }); sel(r, 9, r, 9, ak, T); sel(r, 10, r, 10, ct, T); [0, 1, 2].forEach(k => sel(r, 11 + k, r, 11 + k, foto.filter((f, i) => i % 3 === k && f.ket).map(f => f.ket).join(' / ') + (k === 2 && j.foto.length > 6 ? ' +' + (j.foto.length - 6) + ' foto di aplikasi' : ''), { v: 'bottom', s: 7, h: 'center' }));
        foto.forEach((f, i) => { const W = 108, H = 98, s = Math.min(W / f.data.w, H / f.data.h), id = wb.addImage({ base64: f.data.url, extension: 'jpeg' }); ws.addImage(id, { tl: { col: 10 + (i % kolF) + .05, row: r - 1 + (Math.floor(i / kolF) * 78 + 3) / ws.getRow(r).height }, ext: { width: f.data.w * s, height: f.data.h * s }, editAs: 'oneCell' }); });
        r++;
      });
      ws.getRow(r).height = 30; sel(r, 1, r, 7, 'CATATAN : ' + K.catatan, { f: TN, b: 1, v: 'top' }); sel(r, 8, r, 13, 'CATATAN : ' + a.catatan, { f: TN, b: 1, v: 'top' }); r++;
      kakiXlsx(wb, ws, { r, kol: [2, 4, 7], s: 9, t: 30, orang: a.orang, garis: '444444' });
      sel(r, 8, r, 10, 'DILAPORKAN OLEH : ' + a.dilaporkan.toUpperCase() + (a.waktu ? '  (' + a.waktu + ')' : ''), { f: TN, b: 1 }); sel(r + 1, 8, r + 1, 10, 'SHIFT : ' + (!a.luar ? shiftNo(d.shift) : '') + (a.rev ? '          ' + a.rev : ''), { f: TN, b: 1, w: /^DRAF/.test(a.rev || '') ? 'A61B1B' : '' }); sel(r, 11, r + 1, 13, 'PARAF : (                         )', { f: TN, b: 1, h: 'center' });
      ws.pageSetup.printArea = 'A1:M' + (r + 1);
    });
    simpan(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nama + '.xlsx');
  }
  return { pdf, excel, alat: { muat, gambar, simpan, kop, tglDok, WARNA, KAKI, kakiPdf, kakiXlsx, setuju } }; // alat: dipakai js/pkh.js dan js/subdok.js
})();
