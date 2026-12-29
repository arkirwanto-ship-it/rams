/* HARPA V1.6.4 — pembaca teks "LINE UP" dari WhatsApp (tanpa DOM, bisa diuji di Node).
   baca(teks)            → { tanggal, rows, lewat }
   Satu baris = satu nama di satu pos: { b: bagian, j: jenis, t: judul pos, g: rincian, s: shift, o: nama, lv: no. LV, km: 'a-b' }
     b  RTP | MPS | RM | STOCK        j  UH | AREA | PATROL | CTRL | AWAS | TUGAS
     s  1 | 2 | 0 (shift tidak ditulis di teksnya)      o  '' = pos ada di teks tetapi namanya kosong
   Angka di dalam kurung, (S-101), adalah nomor LV yang dibawa hari itu, bukan kode orang: satu LV dipakai orang berbeda di Shift 1 dan 2. */
(function (root) {
  const BAGIAN = { RTP: 'Hauling', MPS: 'MPS', RM: 'Road Maintenance', STOCK: 'Stockpile' };
  const BLN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
  const EMO = /^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{1F1E6}-\u{1F1FF}\u20e3\ufe0f\u200d]|\s)+/u;
  const BUL = /^(?:[-–—•·▪◦*]+|\d{1,2}[.)])(?=\s|$|[^\d\s])\s*/;
  const LV = /\(\s*(?:LV\b[\s.:-]*)?(?:S(?:IS)?)?[\s.:-]*(\d{1,4})\s*\)/i;
  const KM = /km\.?\s*(\d{1,2})(?:\s*\+\s*(\d{3}))?\s*(?:-|–|—|s\/?d\.?|sampai|to)\s*(?:km\.?\s*)?(\d{1,2})(?:\s*\+\s*(\d{3}))?/i;
  const KOSONG = /^(?:[-–—.\s]*|kosong|belum ada|nihil|n\/?a|tbd|vacant)$/i;
  const KENAL = /^(?:uh\b|unit\s*head|korlap|patrol|control\s*room|kontrol\s*room|ctms\b|pengawas\b|p5m\b|setting\b|random\b|speak\s*up|sweeping|sidak\b|lower\b|upper\b|mid(?:dle)?\b|midup\b|midlow\b|rm\s*sist)/i;

  function tanggal(s) {
    let m = /(\d{1,2})[\s/.-]+([a-z]{3,})[\s/.,-]+(\d{4}|\d{2})\b/i.exec(s), d, b, y;
    if (m && BLN[m[2].slice(0, 3).toLowerCase()]) { d = +m[1]; b = BLN[m[2].slice(0, 3).toLowerCase()]; y = +m[3]; }
    else { m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(s); if (!m) return ''; d = +m[1]; b = +m[2]; y = +m[3]; }
    if (y < 100) y += 2000; const t = new Date(Date.UTC(y, b - 1, d));
    return t.getUTCMonth() === b - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : '';
  }
  const rapi = s => s.replace(/\s+/g, ' ').trim();
  const kmBaca = s => { const m = KM.exec(s); if (!m) return ''; const a = +m[1] * 1000 + +(m[2] || 0), b = +m[3] * 1000 + +(m[4] || 0); return Math.min(a, b) / 1000 + '-' + Math.max(a, b) / 1000; };
  const bagianDari = s => /stock\s*pile/i.test(s) ? 'STOCK' : /\bmps\b/i.test(s) ? 'MPS' : /\brm\b|road\s*maint/i.test(s) ? 'RM' : /hauling|\brtp\b|korlap/i.test(s) ? 'RTP' : '';
  const jenisDari = (s, km) => /^(?:uh\b|unit\s*head|korlap)/i.test(s) ? 'UH' : /^patrol/i.test(s) ? 'PATROL' : /^(?:control|kontrol)\s*room|^ctms\b/i.test(s) ? 'CTRL' : /^pengawas\b/i.test(s) ? 'AWAS' : km || /^(?:lower|upper|mid(?:dle)?|midup|midlow)\b|^rm\s*sist/i.test(s) ? 'AREA' : 'TUGAS';

  /** "Bagas P (S-101) - Depan" → [{ o, lv, g }]. Beberapa nama dipisah koma, /, &, atau "dan". */
  function orang(s) {
    const out = [];
    s.replace(/\(([^)]*)\)/g, (m, x) => '(' + x.replace(/[,/;&+]/g, ' ') + ')').split(/\s*(?:[,;/&+]|\bdan\b)\s*/i).forEach(p => {
      let lv = '', g = ''; let x = p.replace(LV, (m, n) => { lv = n; return ' '; }).replace(/\(\s*([^)]{2,40}?)\s*\)/, (m, n) => { g = n; return ' '; });
      x = rapi(x.replace(BUL, '')); const m = /^(.*?[^\s:–—-])\s*(?:\s[-–—]|[:–—])\s*(\S.*)$/.exec(x); if (m) { x = m[1]; g = g || m[2]; }
      x = rapi(x.replace(/^[^\p{L}]+|[\s:,;–—-]+$/gu, '')); if (KOSONG.test(x)) x = '';
      if (x || lv) out.push({ o: x, lv, g: rapi(g) });
    });
    return out;
  }
  const wajar = p => (p.o.match(/\p{L}/gu) || []).length >= 2 && p.o.length <= 40 && p.o.split(' ').length <= 5;

  function baca(teks) {
    const out = { tanggal: '', rows: [], lewat: [] }; let b = 'RTP', G = null, s = 0, sub = '', slot = null, habis = false;
    const catat = (o, lv, g) => { out.rows.push({ b: G.b, j: G.j, t: G.t, g: g || sub, s, o, lv: lv || (o ? G.lv : ''), km: G.km }); G.n++; };
    /** Shift atau zona yang dibuka tanpa satu nama pun tetap dicatat sebagai pos kosong. */
    const tutupSlot = () => { if (slot && slot.n === G.n) { s = slot.s; sub = slot.g; catat('', '', ''); } slot = null; };
    const tutup = () => { if (!G) return; tutupSlot(); if (!G.n) { if (G.j === 'TUGAS') out.lewat.push(G.t); else { s = 0; sub = ''; catat('', '', ''); } } G = null; };
    const nama = x => { const L = orang(x), ya = L.filter(wajar); if (!ya.length) { if (L.length && !KOSONG.test(x)) out.lewat.push(rapi(x)); return; } ya.forEach(p => catat(p.o, p.lv, p.g)); };

    String(teks || '').normalize('NFC').replace(/[\u200b\u200c\u200e\u200f\u2060\ufeff\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\u00a0\u2007\u202f]/g, ' ').split(/\r?\n/).forEach(mentah => {
      if (habis) return; let l = mentah.trim().replace(/^\[[^\]]{4,40}\]\s*[^:]{1,40}:\s*/, ''); if (!l) return; // awalan "[05:10, 29/12/2026] Nama:" bila disalin bersama beberapa pesan
      let emo = false; for (let i = 0; i < 2; i++) { if (EMO.test(l)) { emo = true; l = l.replace(EMO, ''); } l = l.replace(/^([*_~]{1,2})(?=\S)(.*?\S)\1(\s*:?)$/, '$2$3'); } // "🚛 *HAULING*" maupun "*🚛 HAULING*"
      if (EMO.test(l)) { emo = true; l = l.replace(EMO, ''); }
      const bl = BUL.test(l); if (bl) l = l.replace(BUL, ''); const emo2 = bl && EMO.test(l) && l.trim(); if (emo2) l = l.replace(EMO, '');
      l = rapi(l.replace(/(^|\s)[*_~]+(?=\S)|(\S)[*_~]+(?=\s|$|:)/g, '$1$2')); let m;
      if (/^line\s*-?\s*up\b/i.test(l)) { if (G || out.rows.length) { habis = true; out.lewat.push(l + ' dan seterusnya (hanya satu line up yang dibaca)'); } else out.tanggal = tanggal(l) || out.tanggal; return; }
      if (!out.tanggal && !bl && !G && tanggal(l)) { out.tanggal = tanggal(l); return; }
      if (!l) { return; } // "- " kosong: shift atau posnya dicatat kosong oleh tutupSlot / tutup
      if (!bl && (m = /^(?:produksi\s+)?(hauling(?:\s+rtp)?|rtp|mps|road\s*maintenance|rm|stock\s*pile)\s*:?$/i.exec(l))) { tutup(); b = bagianDari(m[1]) || b; return; }
      if (G && (m = /^(?:shift\s*(1|2|i{1,2})(?:\s*(?:&|dan|\/|,)\s*(?:shift\s*)?(2|ii))?\b|s\s*([12])\s*(?=:))\s*[:.–—-]*\s*(.*)$/i.exec(l))) {
        tutupSlot(); const n = x => /^(1|i)$/i.test(x) ? 1 : 2; s = m[2] ? 0 : n(m[1] || m[3]); sub = ''; slot = { s, g: '', n: G.n };
        if (m[2]) { slot = null; [1, 2].forEach(k => { s = k; nama(m[4]); }); return; }
        if (m[4]) nama(m[4]); return;
      }
      const km = kmBaca(l), pos = !bl || emo2 ? emo || emo2 || KENAL.test(l) || (km && !LV.test(l)) : km && /\(/.test(l);
      if (pos) {
        tutup(); const lv = (LV.exec(l) || [])[1] || '', i = l.replace(/\([^)]*\)/g, x => ' '.repeat(x.length)).indexOf(':'), kepala = i < 0 ? l : l.slice(0, i), isi = i < 0 ? '' : l.slice(i + 1).trim();
        const t = rapi(kepala.replace(/\(\s*(?:km\b[^)]*|(?:LV\b)?[\s.:-]*S?(?:IS)?[\s.:-]*\d{1,4})\s*\)/gi, ' ')), j = jenisDari(t, km), bg = j === 'UH' ? bagianDari(t) || b : b; if (j === 'UH') b = bg;
        G = { b: bg, j, t: t.slice(0, 60), km, lv: isi && LV.test(isi) ? '' : lv, n: 0 }; s = 0; sub = ''; slot = null; if (isi) nama(isi); return;
      }
      if (!G) { out.lewat.push(l); return; }
      if ((m = /^((?:zona|gel(?:ombang)?|regu|tim|grup)\.?\s*(?:\d+|[ivx]+|[a-d]))\b\s*[:–—-]*\s*(.*)$/i.exec(l))) {
        const n = G.n; sub = rapi(m[1]).replace(/^\w/, x => x.toUpperCase()); if (m[2]) nama(m[2]); if (G.n === n) catat('', '', ''); sub = ''; return;
      }
      nama(l);
    });
    tutup();
    // satu pos memuat baris dengan dan tanpa shift: yang tanpa shift dianggap Shift 1, kecuali kosong
    kelompok(out.rows).forEach(g => { if (g.rows.some(r => r.s) && g.rows.some(r => !r.s)) g.rows.filter(r => !r.s).forEach(r => { if (r.o) r.s = 1; else out.rows.splice(out.rows.indexOf(r), 1); }); });
    return out;
  }

  // ================================================================ nama orang
  const kata = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(x => x && ['pak', 'bapak', 'bu', 'ibu', 'sdr', 'bpk'].indexOf(x) < 0);
  /** "Bagas P" sama dengan "Bagas Prakoso": semua kata yang lebih pendek ada di yang lebih panjang (huruf tunggal = inisial). Sama dengan namaCocok_ di server. */
  function samaOrang(a, b) {
    const x = kata(a), y = kata(b); if (!x.length || !y.length) return false;
    const muat = (p, q) => q.every(w => p.some(v => v === w || (w.length === 1 && v[0] === w))) && q.some(w => w.length > 1);
    return x.join(' ') === y.join(' ') || muat(x, y) || muat(y, x);
  }
  /** V1.6.5: nama akun (lengkap) ↔ nama di line up, dengan kelonggaran ejaan: huruf kembar ("Syafiudin" = "Syafiuddin") dan inisial yang disambung ("Rbagas" = "M. R. Bagas"). Hanya untuk mengenali pemakai aplikasi; pencocokan kompetensi tetap memakai samaOrang. */
  function samaAkun(akun, n) { const r = s => kata(s).map(x => x.replace(/(.)\1+/g, '$1')), x = r(akun), y = r(n), a = x.join(''), b = y.join(''); return samaOrang(akun, n) || samaOrang(x.join(' '), y.join(' ')) || (b.length >= 5 && a.slice(-b.length) === b); }
  const samaIsi = (a, b) => { const p = s => String(s || '').split(/\s*(?:[/;,+&]|\bdan\b)\s*/i).map(x => x.replace(/\(.*?\)/g, '')).filter(x => x.trim()), x = p(a), y = p(b); return x.length === y.length && x.every((n, i) => samaOrang(n, y[i])); };

  // ================================================================ pasangan line up ↔ area rencana
  const nm = s => String(s || '').toLowerCase().replace(/middle/g, 'mid').replace(/[^a-z]/g, '');
  const rentang = k => { const p = String(k || '').split('-').map(Number); return p.length === 2 && p[0] < p[1] ? p : null; };
  /** Judul pos di line up yang paling cocok untuk satu area rencana: nama yang sama, lalu rentang Km yang paling banyak beririsan (minimal separuh area itu). */
  function posArea(rows, b, area, seg) {
    const P = []; rows.forEach(r => { if (r.b === b && r.j === 'AREA' && !P.some(x => x.t === r.t && x.km === r.km)) P.push({ t: r.t, km: r.km }); });
    const n = nm(String(area).replace(/km.*$/i, '')), sama = n && P.find(p => nm(p.t) === n); if (sama) return sama;
    const a = seg && seg.length ? [seg[0][0] / 1000, seg[0][1] / 1000] : rentang(kmBaca(area)); if (!a) return null;
    let hasil = null, maks = 0; P.forEach(p => { const k = rentang(p.km), i = k ? Math.min(a[1], k[1]) - Math.max(a[0], k[0]) : 0; if (i > maks) { maks = i; hasil = p; } });
    return hasil && maks >= (a[1] - a[0]) / 2 ? hasil : null;
  }
  /** Nama (digabung " / ") dan LV pertama di satu pos untuk satu shift. Baris tanpa shift berlaku untuk shift mana pun. */
  function isiPos(rows, f, s) { const L = rows.filter(r => f(r) && r.o && (!r.s || r.s === s)); return { o: L.map(r => r.o).filter((x, i, a) => a.indexOf(x) === i).join(' / '), lv: (L.find(r => r.lv) || { lv: '' }).lv }; }
  const isiArea = (rows, b, area, seg, s) => { const p = posArea(rows, b, area, seg); return p ? isiPos(rows, r => r.b === b && r.j === 'AREA' && r.t === p.t && r.km === p.km, s) : { o: '', lv: '' }; };

  // ================================================================ pemeriksaan
  const posNama = r => (r.j === 'AWAS' ? r.t + ' ' + BAGIAN[r.b] : r.j === 'AREA' && r.b === 'RM' && !/\brm\b/i.test(r.t) ? 'RM ' + r.t : r.j === 'PATROL' && r.g ? 'Patrol ' + r.g : r.t) + (r.s ? ' Shift ' + r.s : '');
  const gabung = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' dan ' + L[L.length - 1];
  /** Hal yang perlu dilihat sebelum line up dipakai → [{ t: 'warn' | 'info', m }]. */
  function cek(rows, opt) {
    const o = opt || {}, out = [], w = m => out.push({ t: 'warn', m }), i = m => out.push({ t: 'info', m }), unik = L => L.filter((x, n) => L.indexOf(x) === n), P = rows.filter(r => r.j !== 'TUGAS'), jaga = P.filter(r => r.o && r.j !== 'UH');
    const kosong = P.filter(r => !r.o), L = P.filter(r => r.b === 'RTP' && r.j === 'AREA'); // area hauling yang shift-nya tidak ditulis sama sekali
    unik(L.map(r => r.t)).forEach(t => { const A = L.filter(r => r.t === t); if (!A.some(r => !r.s)) [1, 2].forEach(s => { if (!A.some(r => r.s === s)) kosong.push(Object.assign({}, A[0], { s, o: '' })); }); });
    const inti = r => (r.b === 'RTP' || r.b === 'RM') && (r.j === 'AREA' || r.j === 'PATROL'), K = unik(kosong.filter(inti).map(posNama)), K2 = unik(kosong.filter(r => !inti(r)).map(posNama)).concat(unik(rows.filter(r => r.j === 'TUGAS' && !r.o).map(posNama)));
    if (K.length) w('Belum ada pengawas: ' + gabung(K) + '.'); if (K2.length) i('Kosong di teksnya: ' + gabung(K2) + '.');
    const ganda = {}, tabrak = (a, b) => !a.s || !b.s || a.s === b.s, posKe = r => r.b + r.j + r.t;
    jaga.forEach((a, x) => jaga.slice(x + 1).forEach(b => {
      if (samaOrang(a.o, b.o)) { if (posKe(a) === posKe(b) && a.s === b.s && a.g === b.g) return; const m = tabrak(a, b) ? a.o + ' ada di dua pos pada waktu yang sama: ' + posNama(a) + ' dan ' + posNama(b) + '.' : a.o + ' bertugas di Shift 1 dan Shift 2: ' + posNama(a) + ', ' + posNama(b) + '.'; if (!ganda[m]) { ganda[m] = 1; w(m); } }
      else if (a.lv && a.lv === b.lv && tabrak(a, b) && !(posKe(a) === posKe(b) && a.g === b.g)) w('LV ' + a.lv + ' dipakai ' + a.o + ' (' + posNama(a) + ') dan ' + b.o + ' (' + posNama(b) + ') pada waktu yang sama.');
    }));
    const tugas = rows.filter(r => r.j === 'TUGAS' && r.o && r.s), silang = [], luar = [];
    tugas.forEach(r => { const J = jaga.concat(P.filter(x => x.j === 'UH' && x.o)).filter(x => samaOrang(x.o, r.o)); if (!J.length) luar.push(r.o); else if (!J.some(x => !x.s || x.s === r.s)) silang.push(J[0].o); });
    if (silang.length) i(unik(silang).length + ' orang mendapat tugas di luar shift jaganya: ' + gabung(unik(silang)) + '. Wajar bila dikerjakan saat pergantian shift.');
    if (luar.length) i('Mendapat tugas tetapi tidak ada di daftar jaga: ' + gabung(unik(luar)) + '.');
    const semua = unik(rows.filter(r => r.o).map(r => r.o)), beda = []; semua.forEach((a, x) => semua.slice(x + 1).forEach(b => { if (samaOrang(a, b)) beda.push('"' + a + '" dan "' + b + '"'); }));
    if (beda.length) i('Ditulis berbeda, dianggap orang yang sama: ' + beda.join('; ') + '.');
    if (o.pgw && o.pgw.length) { const D = unik(P.filter(r => r.o && inti(r)).map(r => r.o)).filter(n => !o.pgw.some(p => samaOrang(p[0], n))); if (D.length) i('Kompetensi belum terdaftar: ' + gabung(D) + '. Tercetak "-" di PKH.'); }
    return out;
  }
  /** Pos dan tugas satu orang pada satu shift (s = 0: semua shift). */
  const milik = (rows, nama, s) => rows.filter(r => r.o && (!s || !r.s || r.s === s) && samaOrang(r.o, nama));

  // ================================================================ line up → teks WhatsApp
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const KEPALA = { RTP: '🚛 HAULING', MPS: '📊 MPS', RM: '🛣️ ROAD MAINTENANCE', STOCK: '⛰️ STOCKPILE' };
  const TANDA = [[/^p5m/i, '📣'], [/papan/i, '📝'], [/random/i, '📱'], [/speak/i, '🔍'], [/sweeping|parkir/i, '🚦'], [/sepatu/i, '🥾'], [/mess/i, '🏡']];
  const tanda = r => r.j === 'UH' ? '🪖' : r.j === 'PATROL' ? '🚔' : r.j === 'CTRL' ? '🖥️' : r.j === 'TUGAS' ? (TANDA.find(x => x[0].test(r.t)) || [0, '📌'])[1] : '📍';
  const DEPAN = /^(?:zona|gel|gelombang|regu|tim|grup)\b/i; // rincian yang ditulis di depan nama ("Gel 1 : - Nama"); selain itu di belakang ("Nama - Depan")
  const kmTulis = k => { const p = rentang(k); if (!p) return ''; const f = x => String(Math.floor(x)).padStart(2, '0') + (x % 1 ? '+' + String(Math.round(x % 1 * 1000)).padStart(3, '0') : ''); return ' (KM ' + f(p[0]) + ' - ' + f(p[1]) + ')'; };
  /** Dikelompokkan per pos, urutan pertama kali muncul → [{ b, j, t, km, rows }]. */
  function kelompok(rows) { const o = []; rows.forEach(r => { let g = o.find(x => x.b === r.b && x.j === r.j && x.t === r.t && x.km === r.km); if (!g) o.push(g = { b: r.b, j: r.j, t: r.t, km: r.km, rows: [] }); g.rows.push(r); }); return o; }
  /** Susunan pesannya sama dengan yang biasa dikirim; baca(tulis(rows)) menghasilkan rows yang sama. */
  function tulis(rows, tgl) {
    const o = ['🏁 LINE UP RTP - ' + +tgl.slice(8, 10) + ' ' + BULAN[+tgl.slice(5, 7) - 1] + ' ' + tgl.slice(0, 4)], K = kelompok(rows), sp = '       ', lv = r => r.lv ? ' (S-' + r.lv + ')' : '';
    Object.keys(KEPALA).forEach(b => {
      const L = K.filter(g => g.b === b); if (!L.length) return; o.push('', KEPALA[b]);
      L.forEach(g => {
        const nama = g.rows.filter(r => r.o), satu = g.j === 'AWAS' && nama.length && nama[0].lv && nama.every(r => r.lv === nama[0].lv) ? nama[0].lv : '', T = r => r.o + (satu ? '' : lv(r)) + (r.g && !DEPAN.test(r.g) ? ' - ' + r.g : '');
        o.push(tanda(g) + ' ' + g.t + kmTulis(g.km) + (satu ? ' (S-' + satu + ')' : ''));
        g.rows.map(r => r.s).filter((x, i, a) => a.indexOf(x) === i).sort().forEach(s => {
          const R = g.rows.filter(r => r.s === s), polos = R.every(r => !r.g), awal = s ? sp + 'Shift ' + s + ' : ' : sp;
          if (R.length === 1 && polos) o.push(awal + '- ' + T(R[0])); else if (g.j === 'AWAS' && polos) o.push(awal + '- ' + R.map(T).join(', '));
          else { if (s) o.push(awal.trimEnd()); R.forEach(r => o.push('* ' + (DEPAN.test(r.g) ? r.g + ' : - ' : '') + T(r))); }
        });
      });
    });
    return o.map(x => x.trimEnd()).join('\n');
  }

  root.LuTeks = { BAGIAN, DEPAN, kelompok, tulis, baca, tanggal, orang, samaOrang, samaAkun, samaIsi, posArea, isiPos, isiArea, posNama, cek, milik, kmBaca };
})(typeof window !== 'undefined' ? window : globalThis);
