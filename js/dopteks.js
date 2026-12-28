/* HARPA (dulu RAMS) V1.5 — pembaca & penulis teks Daily Operation Plan (DOP).
   Menerima dua bentuk:
   1. Teks WA "DOP 24 DESEMBER 2026 … 📍Area: … Pengawas: … Job: 1. …" (apa adanya, termasuk emoji & garis)
   2. Format ketik singkat:   #KM 49-78 | Budi 145
                              GD34 CP09 | RM 68+000-69+000 | Dodi
   Tidak menyentuh layar/jaringan agar bisa diuji sendiri. */
(function (root) {
  'use strict';
  const BLN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, aug: 8, ags: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
  // Sebutan lapangan → awalan No. unit di Master (konfirmasi pemilik 24 Des 2026: PC 01 = EX 01, BHL 01 = BL 01)
  const AWALAN = { GD: 'GD', GRADER: 'GD', CP: 'CP', COMPACT: 'CP', COMPACTOR: 'CP', DT: 'DT', DUMPTRUCK: 'DT', WT: 'WT', WATERTRUCK: 'WT', EX: 'EX', EXC: 'EX', EXCA: 'EX', EXCAVATOR: 'EX', PC: 'EX', BL: 'BL', BHL: 'BL', BACKHOE: 'BL', BACKHOELOADER: 'BL', DZ: 'DZ', DOZER: 'DZ', BULLDOZER: 'DZ' };
  const RE_UNIT = /\b(dump\s?truck|water\s?truck|backhoe\s?loader|backhoe|bulldozer|dozer|excavator|exca|exc|ex|compactor|compact|grader|bhl|gd|cp|dt|wt|pc|bl|dz)\s*[-.]?\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?(?![\d+])/gi;
  const SINGKAT = [[/\bRM\b/g, 'Regular Maintenance'], [/\bGM\b/g, 'General Maintenance'], [/\bRG\b/g, 'Resheeting Gravel'], [/\bDR\b/g, 'Drainase'], [/\bBW\b/g, 'Bundwall']];
  const KM_MAX_M = 78000;
  const rapi = s => String(s || '').replace(/\s+/g, ' ').trim();
  const pad3 = n => String(n).padStart(3, '0');
  const sta = m => Math.floor(m / 1000) + '+' + pad3(m % 1000);
  const judul = s => rapi(s).toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

  function bersih(s) {
    return String(s || '').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFE0F\uFEFF]/g, '')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu, ' ').replace(/[*_~`]/g, ' ').replace(/[–—−]/g, '-').replace(/[→➜➡]/g, '->').replace(/\u00a0/g, ' ');
  }
  function tanggal(s) {
    let m = /(\d{1,2})[\s/.-]+([a-z]{3,})[\s/.,-]+(\d{4}|\d{2})\b/i.exec(s), d, b, y;
    if (m && BLN[m[2].slice(0, 3).toLowerCase()]) { d = +m[1]; b = BLN[m[2].slice(0, 3).toLowerCase()]; y = +m[3]; }
    else { m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(s); if (!m) return ''; d = +m[1]; b = +m[2]; y = +m[3]; }
    if (y < 100) y += 2000;
    const t = new Date(Date.UTC(y, b - 1, d));
    return t.getUTCMonth() === b - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : '';
  }

  /** No. unit dari teks → { no, ada, asal }. Angka dicocokkan ke Master (GD 034 = GD 34, WT 003 = WT 03). */
  function unitDari(awal, a, b, master) {
    const p = AWALAN[awal.toUpperCase().replace(/\s/g, '')];
    let n = +a;
    // kode model di depan: DT 20-147, WT020-053, EXCA 135-01, DZ 155-43
    if (b != null && ((/^(DT|WT)$/.test(p) && n === 20) || (/^(EX|DZ)$/.test(p) && n >= 80))) n = +b;
    const hit = (master || []).find(k => { const x = /^([A-Z]+)\s*0*(\d+)$/.exec(String(k).toUpperCase().trim()); return x && x[1] === p && +x[2] === n; });
    return { no: hit || p + ' ' + String(n).padStart(2, '0'), ada: !!hit };
  }
  function cariUnit(s, master) {
    const out = [], pos = []; let m; RE_UNIT.lastIndex = 0;
    while ((m = RE_UNIT.exec(s))) {
      const u = unitDari(m[1], m[2], m[3], master);
      if (m[3] != null && u.no.replace(/\D/g, '') * 1 === +m[2]) RE_UNIT.lastIndex = m.index + m[0].length - m[3].length; // "GD 34 - 35": angka kedua bukan kode unit
      if (!out.some(x => x.no === u.no)) out.push(Object.assign(u, { asal: rapi(m[0]) }));
      pos.push([m.index, m.index + m[0].length]);
    }
    return { units: out, pos };
  }
  function kategori(s) {
    if (/resheet|re-?gravel|hampar|penghamparan|gravel/i.test(s)) return 'Resheeting Gravel';
    if (/drain|parit|gorong|culvert|bund\s?wall|longsor/i.test(s)) return 'Drainase & Bundwall';
    if (/reg[u]?l[ae]r|grading|compact|perataan|\bRM\b/i.test(s)) return 'Grading & Compacting';
    return 'General';
  }

  /** Lokasi STA dalam teks → { seg: [[a,b]], teks, sisa }. bebas = boleh tanpa kata KM (format singkat). */
  function lokasi(s, bebas) {
    const K = '(?:\\b(?:km|sta)\\.?\\s*)', T = '(\\d{1,2})(?:\\s*\\+\\s*(\\d{1,3}))?';
    const re = new RegExp('(' + K + ')?' + T + '\\s*(?:-|s\\/?d\\.?|sampai|hingga|to)\\s*(' + K + ')?' + T + '(?![\\d])|(' + K + ')' + T + '((?:\\s*(?:,|&|dan)\\s*\\d{1,2}(?:\\s*\\+\\s*\\d{1,3})?(?!\\s*(?:unit|x|m3|rit|\\d)))*)' + (bebas ? '|\\b(\\d{1,2})\\s*\\+\\s*(\\d{1,3})\\b' : ''), 'gi');
    const seg = [], pos = [], label = []; let m;
    const met = (k, x) => +k * 1000 + (x == null || x === '' ? 0 : +String(x).padEnd(3, '0'));
    const titik = (k, x) => { if (x == null || x === '') { seg.push([+k * 1000, Math.min(+k * 1000 + 999, KM_MAX_M)]); label.push('Km ' + +k); } else { const a = met(k, x); seg.push([a, a]); label.push('KM ' + sta(a)); } };
    while ((m = re.exec(s))) {
      if (m[2] != null) {
        if (!(m[1] || m[4] || m[3] != null || m[6] != null || bebas)) { re.lastIndex = m.index + m[2].length; continue; } // angka biasa, mis. "2 - 3 unit"
        const a = met(m[2], m[3]), b = met(m[5], m[6]);
        seg.push([Math.min(a, b), Math.max(a, b)]); label.push('KM ' + sta(a) + ' - KM ' + sta(b));
      } else if (m[8] != null) {
        titik(m[8], m[9]);
        String(m[10] || '').split(/,|&|dan/i).map(rapi).filter(Boolean).forEach(x => { const y = x.split('+'); titik(rapi(y[0]), y[1] == null ? null : rapi(y[1])); });
      } else titik(m[11], m[12]);
      pos.push([m.index, m.index + m[0].length]);
    }
    const ok = seg.every(x => x[0] >= 0 && x[1] <= KM_MAX_M);
    // Lokasi di ujung kalimat dipindah ke kolom lokasi; bila terselip di tengah kalimat, uraian dibiarkan utuh
    let sisa = s;
    if (pos.length) {
      const antara = pos.slice(1).map((p, i) => s.slice(pos[i][1], p[0])).join('') + s.slice(pos[pos.length - 1][1]);
      if (!antara.replace(/\b(dan|di)\b|[\s,.&;()-]/gi, '')) sisa = s.slice(0, pos[0][0]);
    }
    return { seg, ok, teks: label.join(', '), sisa: rapi(sisa).replace(/[\s,;:(&-]+$/, '').replace(/^[\s,;:>)-]+/, '') };
  }

  function wtf(s, wfs) {
    const daftar = (wfs || []).map(k => ({ k, km: +(/\d+/.exec(k) || [NaN])[0] })), out = [], cat = [], tak = [];
    const x = s.slice(s.search(/wtf|water\s?fill/i)).replace(/(?:\bkm|\bsta)\s*/gi, ' ');
    (x.match(/\d{1,2}(?!\d|\s*\+)/g) || []).map(Number).forEach(n => {
      const d = daftar.slice().sort((a, b) => Math.abs(a.km - n) - Math.abs(b.km - n))[0];
      if (d && Math.abs(d.km - n) <= 1) { if (out.indexOf(d.k) < 0) out.push(d.k); if (d.km !== n) cat.push('WTF ' + n + ' dibaca ' + d.k); }
      else tak.push(n);
    });
    return { out, cat, tak };
  }

  // ---------------------------------------------------------------- pekerjaan rutin (V1.6.3)
  /* No. 5, 6, 7 di form PKH Road Maintenance 28 Des 2026: sama untuk setiap pengawas, yang berubah hanya area, nomor WT, nomor LV, dan nama pengawas.
     k = isi kolom Kategori di sheet DOP (sama dengan RUTIN_RM di Aturan.gs). alat = keterangan di kolom UNIT dokumen. */
  const RUTIN = [
    { k: 'Penyiraman', re: /^penyiraman(?=\s*$|\s*\d|\s+(?:segmen|jalan|hauling|km|sta)\b)(?:\s+(?:segmen|jalan|hauling))*/i, kerja: () => 'Penyiraman Segmen Jalan Hauling' },
    { k: 'Observasi Jalan', re: /^observasi\s+(?:segmen\s+)?jalan\b(?:\s+hauling)?(?:\s+dengan\s+mengoperasikan)?(?:\s+LV\s*[-.]?\s*(?:SIS)?\s*[-.]?\s*\d{1,4})?/i, kerja: lv => 'Observasi segmen jalan hauling dengan mengoperasikan ' + (lv ? lvTeks(lv) : 'LV') },
    { k: 'Observasi Trafficman', re: /^observasi\b.*traff?ic\s*-?\s*man/i, kerja: () => 'Observasi aktivitas dan kelengkapan peralatan trafficman', lok: ' pada titik road maintenance', alat: '(Kelengkapan trafficman : Payung, radio komunikasi, kursi trafficman)' }
  ];
  const rutinDef = j => j && j.jenis === 'RUTIN' ? RUTIN.find(r => r.k === j.kategori) || null : null;
  const lvTeks = lv => rapi(lv).replace(/\s*-\s*/g, ' '); // "LV SIS - 145" → "LV SIS 145" (di uraian)
  /** "145", "LV 145", "SIS-145" → "LV SIS - 145". Nomor yang sudah punya awalan lain dibiarkan. */
  function lvRapi(s) { const t = rapi(s).toUpperCase(); if (!t) return ''; const m = /^(?:LV)?[\s.-]*(?:SIS)?[\s.-]*(\d{1,4}[A-Z]?)$/.exec(t); return m ? 'LV SIS - ' + m[1] : /^LV\b/.test(t) ? t : 'LV ' + t; }
  /** Nomor WT bebas ("03, 04, WT 44") → No. unit di Master. */
  function wtBaca(s, master) { const out = []; (String(s || '').replace(/20\s*-\s*(?=\d)/g, '').match(/\d{1,3}/g) || []).forEach(n => { const u = unitDari('WT', n, null, master).no; if (out.indexOf(u) < 0) out.push(u); }); return out; }
  /** Nama area → lokasi pekerjaan rutin. Area yang hanya berupa rentang Km ditulis lengkap, selain itu memakai nama areanya. */
  function lokArea(nama) { const l = lokasi(nama, true); return l.ok && l.seg.length && !l.sisa && !/[a-z]{3,}/i.test(String(nama).replace(/\b(km|sta|dan|sampai|hingga)\b/gi, '')) ? l.teks : rapi(nama); }
  function rutinBaru(k, a, unit) {
    const r = RUTIN.find(x => x.k === k), lv = k === 'Penyiraman' ? '' : (unit || [])[0] || '';
    return { jenis: 'RUTIN', kategori: k, kerja: r.kerja(lv), unit: (unit || []).slice(), lokasi: (lokArea(a.area) + (r.lok || '')).slice(0, 120), seg: [], tm: '', catatan: '', teks: '', info: [] };
  }
  /** Lengkapi satu area dengan pekerjaan rutin yang belum ada, dan taruh semuanya di urutan terakhir. isi = { wt: [], lv: '' } */
  function rutinLengkapi(a, isi) {
    const R = RUTIN.map(r => a.jobs.find(j => j.jenis === 'RUTIN' && j.kategori === r.k) || rutinBaru(r.k, a, r.k === 'Penyiraman' ? isi.wt : isi.lv ? [isi.lv] : []));
    a.jobs = a.jobs.filter(j => j.jenis !== 'RUTIN').concat(R); return a;
  }
  /** Baris teks yang isinya pekerjaan rutin → job RUTIN, selain itu null. Unit boleh di depan ("WT 04, WT 03 : Penyiraman …"). */
  function bacaRutin(s0, opt) {
    const pic = /[\s.,;(]*\bPIC\s*[:=]\s*([^()|]+)\)?\s*$/i.exec(s0), s = pic ? s0.slice(0, pic.index) : s0, kolom = s.split('|').map(rapi);
    const p = /^(.*?)\s*(?::|\||-{1,3}>)\s*/.exec(s), depan = p && /\b(wt|lv|water\s?truck)\b/i.test(p[1]) ? p[1] : '', badan = (depan ? s.slice(p[0].length) : s).split('|')[0].trim(), r = RUTIN.find(x => x.re.test(badan)); if (!r) return null;
    const sisa = rapi(badan.replace(r.re, ' ').replace(/\bpada titik road maintenance\b/i, ' ')).replace(/^[\s,;:.-]+|[\s,;:.-]+$/g, ''), lv = /\bLV\s*[-.]?\s*(?:SIS)?\s*[-.]?\s*\d{1,4}/i.exec(depan) || /\bLV\s*[-.]?\s*(?:SIS)?\s*[-.]?\s*\d{1,4}/i.exec(badan);
    const j = rutinBaru(r.k, { area: '' }, r.k === 'Penyiraman' ? cariUnit(depan || badan, opt.units).units.map(x => x.no) : lv ? [lvRapi(lv[0])] : []);
    j.lokasi = sisa ? (lokArea(sisa) + (r.lok || '')).slice(0, 120) : ''; j.teks = rapi(s0).slice(0, 300);
    j.tm = pic ? judul(pic[1]) : kolom[depan ? 2 : 1] ? judul(kolom[depan ? 2 : 1]) : '';
    return j;
  }

  function bacaJob(asal, opt) {
    let s = rapi(asal.replace(/-{2,}\s*report\s*-*>*.*$/i, ''));
    const rt = opt.rutin === false ? null : bacaRutin(s, opt); if (rt) return rt;
    const j = { jenis: 'KERJA', kategori: '', kerja: '', unit: [], lokasi: '', seg: [], tm: '', catatan: '', teks: rapi(asal).slice(0, 300), info: [] };
    // PIC (V1.6.3 b2; teks lama "Trafficman:" tetap dibaca ke kolom yang sama)
    const tm = /[([,;|-]?\s*(?:traff?ic\s*-?\s*man\s*[:=-]?|\bpic\s*[:=-])\s*([^()[\]|]*)[)\]]?\s*$/i.exec(s);
    if (tm) { j.tm = judul(tm[1].replace(/[.\s]+$/, '')); s = s.slice(0, tm.index); }
    const kolom = s.split('|').map(rapi), pendek = kolom.length > 1;
    if (pendek) { if (kolom[2] && !j.tm) j.tm = judul(kolom[2]); if (kolom[3]) j.catatan = kolom[3]; }
    // Update papan waterfill
    if (/\bwtf\b|water\s?fill/i.test(s) && !cariUnit(pendek ? kolom[0] : s, opt.units).units.length) {
      const w = wtf(s, opt.wf);
      Object.assign(j, { jenis: 'WTF', kategori: 'Waterfill', kerja: /pompa/i.test(s) ? 'Pengecekan pompa waterfill' : 'Update papan waterfill', unit: w.out, tm: '' });
      j.info = w.cat.map(x => ({ t: 'info', m: x })).concat(w.tak.map(n => ({ t: 'warn', m: 'WTF ' + n + ' tidak ada di daftar waterfill' })));
      if (!w.out.length && !w.tak.length) j.info.push({ t: 'warn', m: 'Nomor waterfill belum terbaca' });
      return j;
    }
    // unit di depan, uraian sesudah ":" / "-->" / "|"
    let kepala, badan;
    if (pendek) { kepala = kolom[0]; badan = kolom[1]; }
    else { const p = /\s*(?:-{1,3}>|:|=)\s*/.exec(s); if (p && cariUnit(s.slice(0, p.index), opt.units).units.length) { kepala = s.slice(0, p.index); badan = s.slice(p.index + p[0].length); } else { kepala = s; badan = null; } }
    const u = cariUnit(kepala, opt.units);
    j.unit = u.units.map(x => x.no);
    u.units.forEach(x => {
      if (!x.ada) j.info.push({ t: 'warn', m: x.no + ' belum ada di Master unit' });
      else if (x.asal.toUpperCase().replace(/[\s-]/g, '').replace(/0+(?=\d)/g, '') !== x.no.replace(/\s/g, '').replace(/0+(?=\d)/g, '')) j.info.push({ t: 'info', m: x.asal + ' dibaca ' + x.no });
    });
    if (badan == null) { let t = kepala; u.pos.slice().reverse().forEach(p => { t = t.slice(0, p[0]) + ' ' + t.slice(p[1]); }); badan = t; }
    const kiri = pendek ? kepala.replace(RE_UNIT, ' ').replace(/[\s,&+-]+/g, ' ').trim() : '';
    if (pendek && kiri && !j.unit.length) badan = kiri + (badan ? ' ' + badan : ''); // "Survey | Km 20"
    badan = rapi(badan).replace(/^[\s,;:>&+-]+/, '');
    SINGKAT.forEach(x => { badan = badan.replace(x[0], x[1]); });
    badan = badan.replace(/\breguler\b/gi, 'Regular');
    const l = lokasi(badan, pendek);
    j.seg = l.ok ? l.seg : []; j.lokasi = l.ok ? l.teks : '';
    if (!l.ok) j.info.push({ t: 'warn', m: 'STA di luar 0–78+000, isi ulang lokasinya' });
    j.kerja = rapi(l.ok ? l.sisa : badan).replace(/\bkm\b/gi, 'Km') || 'Pekerjaan';
    j.kerja = j.kerja.charAt(0).toUpperCase() + j.kerja.slice(1);
    j.kategori = kategori(badan);
    return j;
  }

  function parse(teks, opt) {
    opt = opt || {};
    const out = { tanggal: '', shift: '', areas: [], masalah: [] };
    let A = null, bernomor = false;
    const areaBaru = (nama, pgw, kode) => { A = { area: nama, pengawas: pgw || '', kode: kode || '', jobs: [], _baris: [] }; out.areas.push(A); bernomor = false; };
    const orang = s => { const m = /^(.*?)[\s([]*(\d{1,5})?[)\]\s]*$/.exec(rapi(s).replace(/^(bapak|bpk|pak|ibu|bu|sdr|mas)\.?\s+/i, '')); return { n: judul(m[1].replace(/[.,;(\s]+$/, '')), k: m[2] || '' }; };
    const rapiArea = s => rapi(s).replace(/\bkm\b\.?/gi, 'KM').replace(/KM\s*(\d+)\s*-\s*(\d+)/g, 'KM $1 - KM $2').replace(/\s*-\s*/g, ' - ');
    bersih(teks).split(/\r?\n/).forEach(b0 => {
      const b = rapi(b0); let m;
      if (!b || /^[━─═\-=.\s]{3,}$/.test(b)) return;
      if ((m = /^#\s*(.+)$/.exec(b))) { const k = m[1].split('|').map(rapi), o = orang(k[1] || ''); areaBaru(rapiArea(k[0].replace(/^area\s*:?\s*/i, '')), o.n, o.k); return; }
      if ((m = /\barea\s*:\s*(.+)$/i.exec(b)) && !/^\d+[.)]/.test(b)) { areaBaru(rapiArea(m[1])); const s = /\bshift\s*:?\s*([12])\b/i.exec(b); if (s && !out.shift) out.shift = 'Shift ' + s[1]; return; }
      if ((m = /^pengawas\s*:?\s*(.*)$/i.exec(b))) { if (!A) areaBaru('Semua area'); const o = orang(m[1]); A.pengawas = o.n; A.kode = o.k; return; }
      if (/^job\s*:?$/i.test(b)) return;
      if (!A) {
        const t = tanggal(b); if (t && !out.tanggal) out.tanggal = t;
        const s = /\b(?:shift|s)\s*:?\s*([12])\b/i.exec(b); if (s && !out.shift) out.shift = 'Shift ' + s[1];
        if (t || s || /^(dop|settingan|setting|rencana|plan|pkh)\b/i.test(b) || !/^\d+[.)]\s/.test(b)) return;
        areaBaru('Semua area');
      }
      if ((m = /^(\d{1,2})\s*[.)]\s*(.+)$/.exec(b))) { bernomor = true; A._baris.push(m[2]); return; }
      if (bernomor && A._baris.length) { A._baris[A._baris.length - 1] += ' ' + b; return; } // sambungan baris job
      A._baris.push(b.replace(/^[-•]\s*/, ''));
    });
    out.areas.forEach(a => {
      a.jobs = []; a._baris.forEach(x => { let j = bacaJob(x, opt); if (j.jenis === 'RUTIN' && a.jobs.some(y => y.jenis === 'RUTIN' && y.kategori === j.kategori)) j = bacaJob(x, Object.assign({}, opt, { rutin: false })); a.jobs.push(j); }); // yang kedua dan seterusnya: pekerjaan biasa
      a.jobs.forEach(j => { if (j.jenis === 'RUTIN' && !j.lokasi) j.lokasi = rutinBaru(j.kategori, a, []).lokasi; }); delete a._baris;
    });
    out.areas = out.areas.filter(a => a.jobs.length || a.pengawas);
    if (!out.tanggal) out.masalah.push('Tanggal DOP tidak ditemukan di teks. Pilih tanggalnya di atas.');
    if (!out.areas.some(a => a.jobs.length)) out.masalah.push('Tidak ada pekerjaan yang terbaca. Pastikan ada baris "Area:" dan daftar job bernomor.');
    return out;
  }

  const HARIBLN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  const tglPanjang = t => +t.slice(8, 10) + ' ' + HARIBLN[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4);
  function barisJob(j) {
    if (j.jenis === 'WTF') return (/pompa/i.test(j.kerja) ? 'Pengecekan Pompa' : 'Update Papan') + ' WTF ' + j.unit.map(w => (/\d+/.exec(w) || [w])[0]).join(', ');
    if (j.jenis === 'RUTIN') return (j.unit.length && j.kategori !== 'Observasi Jalan' ? j.unit.join(', ') + ' : ' : '') + j.kerja + (j.lokasi ? ' ' + j.lokasi : '') + (j.tm ? '. PIC: ' + j.tm : '');
    const lok = j.lokasi && !adaDiTeks(j) ? ' ' + j.lokasi : '';
    return (j.unit.length ? j.unit.join(', ') + ' : ' : '') + j.kerja + lok + (j.tm ? '. PIC: ' + j.tm : '');
  }
  /** Lokasi sudah tertulis di dalam uraian (tidak perlu diulang). */
  function adaDiTeks(j) { return (j.seg || []).length > 0 && lokasi(j.kerja, false).seg.length > 0; }
  /** DOP → teks WA (format yang sama dengan yang biasa dikirim). hasil(job) opsional menambah baris laporan. */
  function tulis(d, hasil) {
    const g = '━'.repeat(20);
    return '🗓️ ' + (hasil ? 'LPH ' : 'DOP ') + tglPanjang(d.tanggal) + (d.shift && d.shift !== 'Shift 1' ? ' (' + d.shift + ')' : '') + '\n\n❇️ Settingan PJA\n' +
      d.areas.map(a => '📍Area: ' + a.area + '\nPengawas: ' + (a.pengawas ? 'Pak ' + a.pengawas : '-') + (a.kode ? ' (' + a.kode + ')' : '') + '\nJob:\n' +
        a.jobs.map((j, i) => (i + 1) + '. ' + barisJob(j) + (hasil ? '\n    ➤ ' + hasil(j) : '')).join('\n')).join('\n' + g + '\n');
  }
  const CONTOH = 'DOP 25/12/2026 S1\n#KM 49-78 | Budi 145\nWTF 53, 61, 70\nGD34 CP09 | RM 68+000-69+000 | Dodi\nGD35 CP11 CP04 | RM 62-64 | Rudi\nEX01 | Drainase 75+400-74+900 | Joko\n#PORT, KM 27-46 | Cahyo 129\nWTF 35, 42\nGD37 CP08 | RM bypass 29+500-31+500 | Seno\nBL01 | Support loading tyre';

  root.DopTeks = { RUTIN, rutinDef, rutinBaru, rutinLengkapi, lokArea, lvRapi, wtBaca, parse, tulis, bacaJob, barisJob, adaDiTeks, kategori, lokasi, tanggal, tglPanjang, CONTOH };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.DopTeks;
})(typeof window !== 'undefined' ? window : globalThis);
