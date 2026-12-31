/* HARPA V1.6.3, diperbarui V1.6.8 — menu Kompetensi & Peraturan (Unit Head, Section Head, Admin) dan teksnya untuk layar & dokumen.
   AturUI.page()        = halaman dengan empat tab: Kompetensi pengawas & PIC (diubah Admin), Peraturan Terkait dan Profil Risiko (diubah ketiganya), Tanda Tangan (js/ttd.js)
   AturUI.label(r)      = [jenis, nomor, judul] → "JSA-012 Grading jalan hauling"; AturUI.baris(atur) = daftar untuk kolom dokumen
   AturUI.WARNA_RISIKO  = tingkat risiko (paling berat dulu) → warna kolom Profil Resiko di dokumen; AturUI.warnaRisiko(teks) = warnanya, atau '' untuk teks lain (LPH sebelum V1.6.8)
   AturUI.komp(k, x)    = baris kompetensi di bawah nama pengawas pada layar rencana & LPH */
window.AturUI = (() => {
  const SUBN = [['RTP', 'RTP'], ['RM', 'Road Maintenance'], ['PORT', 'Port'], ['', 'Semua sub section']];
  const namaSub = k => (SUBN.find(x => x[0] === (k || '')) || SUBN[3])[1];
  const S = { tab: '', sub: '*', q: '', data: null, err: '', semua: false, risk: {} }; // risk: isian Profil Risiko yang belum disimpan
  const admin = () => App.rc === 'ADM';

  // ---------------------------------------------------------------- teks & pencocokan (aturan sama dengan Aturan.gs)
  const norm = s => { const t = String(s == null ? '' : s).toLowerCase().replace(/&/g, ' dan ').replace(/[^a-z0-9]+/g, ' ').trim(); return t ? ' ' + t + ' ' : ''; };
  const cocok = (a, sub, kat, teks) => { if (a.sub && a.sub !== sub) return false; const k = norm(kat), t = norm(teks); return [a.nama].concat(a.kunci).some(x => { const n = norm(x); return !!n && ((!!k && n === k) || t.indexOf(n) >= 0); }); };
  const depan = r => { const L = r[0] === 'Lainnya' ? '' : r[0]; return !r[1] ? L : L && !new RegExp('(^|[^A-Za-z])' + L + '(?![A-Za-z])', 'i').test(r[1]) ? L + ' ' + r[1] : r[1]; }; // jenis yang sudah ada di nomornya (MACO/PRH/24/004/INK) tidak ditulis dua kali
  const label = r => { const d = depan(r); return !r[2] ? d : r[1] ? d + ' ' + r[2] : d ? d + ': ' + r[2] : r[2]; };
  const singkat = r => r[1] ? depan(r) : label(r);
  /** Isi kolom Peraturan Terkait. undefined = data sebelum V1.6.1 (kosong), daftar kosong = "-". */
  const baris = atur => !atur ? [] : atur.length ? atur.map(label) : ['-'];
  const komp = (k, x) => k === undefined ? '' : '<span class="at-komp' + (x ? ' kurang' : '') + '">Kompetensi: <b>' + esc(k || '-') + '</b>' + (x && App.rc !== 'GL' ? '<small>' + esc(x) + '</small>' : '') + '</span>';
  const kartu = atur => atur && atur.length ? '<p class="at-job" title="' + esc(atur.map(label).join('\n')) + '">' + ic('book', 's16') + '<span>' + atur.map(r => esc(singkat(r))).join(' · ') + '</span></p>' : '';

  const WARNA_RISIKO = { Critical: 'FF0000', High: 'FFC000', Medium: '00B0F0', Low: '00B050' }, warnaRisiko = t => Object.prototype.hasOwnProperty.call(WARNA_RISIKO, t) ? WARNA_RISIKO[t] : ''; // warna dari pemilik, 31 Des 2026
  const risiko = r => r && r.length ? '<p class="at-job">' + ic('shield', 's16') + '<span>Risiko: ' + r.map(t => warnaRisiko(t) ? '<b class="rk-p" data-r="' + t + '">' + t + '</b>' : esc(t)).join(' · ').replace(/\n/g, ', ') + '</span></p>' : '';
  const siapK = k => !!(App.boot && App.boot.siap && App.boot.siap[k] !== undefined), adaRisk = () => siapK('rm'); // server V1.6.3
  const SUBR = () => siapK('pkh') ? ['RTP', 'RM', 'PORT'] : ['RM']; // V1.6.6: profil risiko untuk ketiga sub section

  // ---------------------------------------------------------------- tempelan dari Excel
  /** Teks tempelan → sel. Sel berisi beberapa baris (dikutip Excel) tetap satu sel. */
  function tsv(t) {
    const d = t.indexOf('\t') >= 0 ? '\t' : t.indexOf('|') >= 0 ? '|' : ';', out = [[]]; let i = 0, sel = '', kutip = false; t = String(t).replace(/\r\n?/g, '\n');
    const tutup = () => { out[out.length - 1].push(sel.replace(/\u00a0/g, ' ').trim()); sel = ''; };
    for (; i < t.length; i++) {
      const c = t[i];
      if (kutip) { if (c === '"') { if (t[i + 1] === '"') { sel += '"'; i++; } else kutip = false; } else sel += c; }
      else if (c === '"' && !sel.trim()) { sel = ''; kutip = true; } else if (c === d) tutup(); else if (c === '\n') { tutup(); out.push([]); } else sel += c;
    }
    tutup(); return out.filter(r => r.some(Boolean));
  }
  const tanpaNo = r => r.length >= 3 && /^\d{1,3}\.?$/.test(r[0]) && /[A-Za-z]{2}/.test(r[1]) ? r.slice(1) : r;
  const KOMPET = /^(pop|pom|pou)\b|pengawas operasional|juru|pembekalan|sosialisasi/i;
  function bacaPgw(t) {
    let K = null; const out = [];
    tsv(t).forEach(r => {
      const nm = r.findIndex(c => /^nama\b/i.test(c)), kp = r.findIndex(c => /^kompetensi\b/i.test(c) && !/tambah|lain/i.test(c)); if (nm >= 0 && kp >= 0) { K = { nama: nm, kode: r.findIndex(c => /^(kode|nrp|nik|id)\b/i.test(c)), komp: kp, tambah: r.findIndex(c => /tambah|lain/i.test(c)) }; return; }
      const g = k => K[k] >= 0 ? r[K[k]] || '' : '', x = tanpaNo(r); let o = K ? { nama: g('nama'), kode: g('kode'), komp: g('komp'), tambah: g('tambah') } : KOMPET.test(x[1] || '') ? { nama: x[0], kode: '', komp: x[1], tambah: x[2] || '' } : { nama: x[0], kode: x[1] || '', komp: x[2] || '', tambah: x[3] || '' };
      const m = /^(.*?)\s*\(\s*([^)]+?)\s*\)$/.exec(o.nama); if (m) o = Object.assign(o, { nama: m[1], kode: o.kode || m[2] });
      o.tambah = o.tambah.replace(/\s*\n\s*/g, ', '); o.komp = o.komp.replace(/\s*\n\s*/g, ' '); if (o.nama || o.komp) out.push(o);
    });
    return out;
  }
  const JN = 'JSA|INK|SOP|STD|SP|HIRA';
  const NOMOR = new RegExp('^(?!(?:' + JN + ')\\b)((?:[A-Z0-9]+[\\s\\/.-]+){1,6}(?:' + JN + ')(?:[\\s\\/.-]+(?:R\\d+|\\d{1,4})(?![A-Z0-9]))*)\\s+(\\S.*)$');
  /** "JSA-012 Grading jalan" → ['JSA-012', 'Grading jalan']; tanpa nomor → ['', teks]. */
  function pisah(s) {
    s = s.replace(/^\s*(?:[-•*]|\d{1,2}[.)])\s+/, '').trim();
    const n = NOMOR.exec(s); if (n && /\d/.test(n[1])) return [n[1].trim(), n[2].replace(/^[-–:]\s*/, '').trim()]; // V1.6.2: nomor dokumen perusahaan, mis. "MACO PRH 24 002 STD R0 PENGAWASAN AREA HAULING"
    const m = new RegExp('^((?:' + JN + ')[\\s.:\\/-]*\\S*\\d\\S*?|\\S*\\d\\S*?)(?:\\s*[:–]\\s*|\\s+-\\s+|\\s+)(\\S.*)$', 'i').exec(s); if (m) return [m[1].trim(), m[2].trim()];
    return /\d/.test(s) && new RegExp('^(?:(?:' + JN + ')[\\s.:\\/-]*)?\\S+$', 'i').test(s) ? [s, ''] : ['', s.replace(new RegExp('^(?:' + JN + ')(?:\\s*[:–-]\\s*|\\s+)', 'i'), '')];
  }
  const tebak = s => { const m = new RegExp('^(' + JN + ')(?![A-Za-z])', 'i').exec(s || '') || (NOMOR.test(s || '') ? new RegExp('[^A-Z](' + JN + ')(?![A-Z])').exec(NOMOR.exec(s)[1]) : new RegExp('^(?=.*\\d)[A-Z0-9\\s\\/.-]*[^A-Z](' + JN + ')(?![A-Z])').exec(s || '')); return m ? m[1].toUpperCase() : ''; };
  function bacaAkt(t) {
    let K = null, akt = ''; const out = [];
    tsv(t).forEach(r => {
      const a = r.findIndex(c => /^(nama )?(aktivitas|aktifitas|kegiatan|pekerjaan)\b/i.test(c)), lebar = {}; r.forEach((c, i) => { const m = new RegExp('^(' + JN + '|Lainnya)$', 'i').exec(c); if (m) lebar[/^l/i.test(c) ? 'Lainnya' : c.toUpperCase()] = i; });
      if (a >= 0 && r.length > 1 && (Object.keys(lebar).length || r.some(c => /^(jenis|nomor|no\.?|judul|peraturan)\b/i.test(c)))) {
        K = { a, lebar: Object.keys(lebar).length ? lebar : null, jenis: r.findIndex(c => /^jenis/i.test(c)), nomor: r.findIndex((c, i) => i !== a && i > 0 && /^(nomor|no\.? ?(dok|per)|kode)/i.test(c)), judul: r.findIndex((c, i) => i !== a && /^(judul|nama|peraturan|dokumen|keterangan)/i.test(c)) }; akt = ''; return;
      }
      if (K && K.lebar) { // satu kolom per jenis
        akt = (r[K.a] || '').replace(/\s*\n\s*/g, ' ') || akt; Object.keys(K.lebar).forEach(j => (r[K.lebar[j]] || '').split(/\n|;/).map(x => x.trim()).filter(x => x && !/^[-–]+$/.test(x)).forEach(x => { const p = pisah(x); out.push({ akt, jenis: j, nomor: p[0], judul: p[1] }); })); return;
      }
      const g = i => i >= 0 ? r[i] || '' : ''; let o;
      if (K) o = { a: g(K.a), j: g(K.jenis), n: g(K.nomor), t: g(K.judul) };
      else { const kosongA = !r[0], x = kosongA ? r : tanpaNo(r), jn = c => new RegExp('^(' + JN + '|Lainnya)$', 'i').test(c || ''); o = jn(x[1]) ? { a: x[0], j: x[1], n: x[3] === undefined ? '' : x[2], t: x[3] === undefined ? x[2] || '' : x[3] } : { a: x[0], j: '', n: x[2] === undefined ? '' : x[1], t: x[2] === undefined ? x[1] || '' : x[2] }; }
      akt = o.a.replace(/\s*\n\s*/g, ' ') || akt;
      const satu = (n, t) => { const j = /^l/i.test(o.j) ? 'Lainnya' : (o.j || tebak(n) || tebak(t)).toUpperCase(); if (!n && t) [n, t] = pisah(t); out.push({ akt, jenis: j, nomor: n, judul: t }); };
      if (o.n || !o.t) satu(o.n, o.t.replace(/\s*\n\s*/g, ' ')); else o.t.split(/\n|;/).map(x => x.trim()).filter(Boolean).forEach(x => satu('', x)); // satu sel boleh berisi beberapa peraturan
    });
    return out;
  }

  // ---------------------------------------------------------------- halaman
  const terima = d => { S.data = d; S.err = ''; if (App.boot && App.rc !== 'SH') { App.boot.pgw = d.pgw.map(p => [p.nama, p.kode]); LS.set('boot:' + Session.get().user.username, App.boot); } if (App.route === 'aturan' && !$('#sheet')) gambar(); };
  async function page(p) { if (p && p.tab === 'ttd') { S.tab = 'ttd'; history.replaceState(null, '', '#/aturan'); } if (!S.tab) S.tab = 'pgw'; TtdUI.muatUlang(); gambar(); await muat(); }
  async function muat() { try { terima(await api('atur.get', {})); } catch (e) { if (!S.data) S.err = e.message; else if (e.code !== 'NET') toast(e.message, 'err'); S.kode = e.code; if (App.route === 'aturan' && !$('#sheet')) gambar(); } }
  const tanpa = D => D.teks.filter(t => !D.akt.some(a => a.aturan.length && cocok(a, t[0], t[1], t[2])));
  const cari = s => !S.q || norm(s).indexOf(norm(S.q).trim()) >= 0;
  function isiPgw(D) {
    const L = D.pgw.filter(p => cari([p.nama, p.kode, p.komp].concat(p.tambah, p.sebutan).join(' ')));
    const daftar = '<section class="card"><div class="card-h"><h2 class="t-md">Pengawas dan PIC terdaftar <span class="num at-n">' + D.pgw.length + '</span></h2>' + (admin() ? '' : '<span class="cap">Diubah oleh Admin</span>') + '</div>' + (D.pgw.length > 8 ? cariKotak('Cari nama atau kode') : '') +
      (L.length ? '<ul class="at-list">' + L.map(p => '<li><div class="at-main"><h3>' + esc(p.nama) + (p.kode ? ' <span class="num at-kode">' + esc(p.kode) + '</span>' : '') + '</h3><p>' + esc(p.komp) + '</p>' + (p.tambah.length ? '<p class="cap">' + p.tambah.map(esc).join(', ') + '</p>' : '') + (p.sebutan.length ? '<p class="cap">Sebutan lain: ' + p.sebutan.map(esc).join(', ') + '</p>' : '') + '</div>' + (admin() ? '<button class="btn btn-sm btn-sec" data-pg="' + p.id + '" aria-label="Ubah ' + esc(p.nama) + '">Ubah</button>' : '') + '</li>').join('') + '</ul>'
        : '<p class="b-md muted" style="margin:8px 0 0">' + (D.pgw.length ? 'Tidak ada yang cocok dengan pencarian.' : admin() ? 'Belum ada. Tambah satu per satu, atau tempel tabel dari Excel.' : 'Admin belum mengisi daftar pengawas.') + '</p>') + '</section>';
    const kurang = D.belum.length ? '<section class="card"><div class="card-h"><h2 class="t-md">Perlu dibereskan <span class="num at-n">' + D.belum.length + '</span></h2></div><p class="cap" style="margin:0">Nama pengawas dan PIC di rencana ' + D.hari + ' hari terakhir. Kompetensinya tercetak "-" di PKH dan LPH.</p><ul class="at-list">' + D.belum.map((b, i) => '<li><div class="at-main"><h3>' + esc(b.nama) + (b.kode ? ' <span class="num at-kode">' + esc(b.kode) + '</span>' : '') + '</h3><p class="cap">' + esc(b.x) + ', dipakai ' + b.n + ' kali</p></div>' + (admin() && b.x === 'Belum terdaftar' ? '<button class="btn btn-sm btn-sec" data-tambah="' + i + '" aria-label="Daftarkan ' + esc(b.nama) + '">Daftarkan</button>' : '') + '</li>').join('') + '</ul></section>' : '';
    return '<div class="at-grid">' + daftar + kurang + '</div>';
  }
  const pilihSub = () => '<div class="seg at-sub" role="group" aria-label="Sub section">' + [['*', 'Semua'], ['RTP', 'RTP'], ['RM', 'Road'], ['PORT', 'Port']].map(x => '<button type="button" data-sub="' + x[0] + '" aria-pressed="' + (S.sub === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  const cariKotak = p => '<label class="field at-cari"><span class="sr">' + p + '</span><input class="in" type="search" id="atQ" value="' + esc(S.q) + '" placeholder="' + p + '"></label>';
  function isiAkt(D) {
    const pas = k => S.sub === '*' || k === S.sub || (k === '' && S.sub !== '*'), L = D.akt.filter(a => pas(a.sub) && cari([a.nama].concat(a.kunci, a.aturan.map(label)).join(' '))), T = tanpa(D).filter(t => S.sub === '*' || t[0] === S.sub), tampil = S.semua ? T : T.slice(0, 8);
    const daftar = '<section class="card"><div class="card-h"><h2 class="t-md">Aktivitas dan peraturannya <span class="num at-n">' + L.length + '</span></h2></div>' + (D.akt.length > 8 ? cariKotak('Cari aktivitas atau nomor peraturan') : '') +
      (L.length ? '<ul class="at-list">' + L.map(a => '<li><div class="at-main"><h3>' + esc(a.nama) + '</h3><p class="cap">' + esc(namaSub(a.sub)) + (a.kunci.length ? ', kata kunci: ' + a.kunci.map(esc).join(', ') : '') + '</p>' + (a.aturan.length ? '<ul class="at-atur">' + a.aturan.map(r => '<li><b>' + esc(depan(r) || 'Lainnya') + '</b> ' + esc(r[2]) + '</li>').join('') + '</ul>' : '<p class="at-kosong">Belum ada peraturan</p>') + '</div><button class="btn btn-sm btn-sec" data-ak="' + a.id + '" aria-label="Ubah ' + esc(a.nama) + '">Ubah</button></li>').join('') + '</ul>'
        : '<p class="b-md muted" style="margin:8px 0 0">' + (D.akt.length ? 'Tidak ada aktivitas di pilihan ini.' : 'Belum ada. Mulai dari daftar pekerjaan yang belum punya peraturan, atau tempel tabel dari Excel.') + '</p>') + '</section>';
    const kurang = T.length ? '<section class="card"><div class="card-h"><h2 class="t-md">Pekerjaan tanpa peraturan <span class="num at-n">' + T.length + '</span></h2></div><p class="cap" style="margin:0">Dari rencana ' + D.hari + ' hari terakhir dan kegiatan bawaan RTP. Kolomnya tercetak "-".</p><ul class="at-list">' + tampil.map(t => '<li><div class="at-main"><h3>' + esc(t[2]) + '</h3><p class="cap">' + esc(namaSub(t[0])) + (t[1] && norm(t[1]) !== norm(t[2]) ? ', ' + esc(t[1]) : '') + (t[3] ? ', ' + t[3] + ' kali' : '') + '</p></div><button class="btn btn-sm btn-sec" data-isi="' + D.teks.indexOf(t) + '" aria-label="Isi peraturan ' + esc(t[2]) + '">Isi</button></li>').join('') + '</ul>' + (T.length > 8 ? '<button class="btn btn-ghost btn-block" data-semua>' + (S.semua ? 'Tampilkan sedikit' : 'Tampilkan ' + (T.length - 8) + ' lainnya') + '</button>' : '') + '</section>' : '';
    return pilihSub() + '<div class="at-grid">' + daftar + kurang + '</div>';
  }
  // ---------------------------------------------------------------- Profil Risiko (V1.6.3; sejak V1.6.8 dipilih dari empat tingkat)
  /** Satu baris per aktivitas, ditambah pekerjaan yang belum punya aktivitas. subs = sub section yang disertakan; n = berapa kali dipakai di rencana. */
  function barisRisk(D, subs) {
    const T = D.teks.filter(t => subs.indexOf(t[0]) >= 0), A = D.akt.filter(a => !a.sub || subs.indexOf(a.sub) >= 0), pakai = a => T.filter(t => cocok(a, t[0], t[1], t[2]));
    const L = A.map(a => { const t = pakai(a); return { k: a.id, id: a.id, sub: a.sub, nama: a.nama, isi: warnaRisiko(a.risiko) ? a.risiko : '', n: t.reduce((x, y) => x + y[3], 0), di: t.map(x => x[2]).filter((x, i, s) => norm(x) !== norm(a.nama) && s.indexOf(x) === i) }; });
    const lepas = {}; T.filter(t => !A.some(a => cocok(a, t[0], t[1], t[2]))).forEach(t => { const k = 'baru:' + (t[0] === 'RM' ? '' : t[0] + ':') + norm(t[2]); if (lepas[k]) lepas[k].n += t[3]; else L.push(lepas[k] = { k, id: '', sub: t[0], nama: t[2].slice(0, 150), isi: '', n: t[3], di: [] }); });
    return L.sort((a, b) => b.n - a.n || (a.nama.toLowerCase() < b.nama.toLowerCase() ? -1 : 1));
  }
  const ubahRisk = L => L.filter(r => S.risk[r.k] !== undefined && S.risk[r.k] !== r.isi), nilaiRisk = r => S.risk[r.k] === undefined ? r.isi : S.risk[r.k];
  const pilihRisk = r => { const v = nilaiRisk(r); return '<select class="in rk-s" data-rk="' + esc(r.k) + '" data-r="' + v + '" aria-labelledby="rk' + esc(r.k.replace(/[^A-Za-z0-9]/g, '')) + '"><option value="">Belum dipilih</option>' + Object.keys(WARNA_RISIKO).map(t => '<option' + (t === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>'; };
  function isiRisk(D) {
    if (!App.boot.siap.risk) return '<section class="card"><div class="empty">' + ic('server') + '<h3>Pilihan tingkat risiko belum siap</h3><p class="b-md">' + (siapK('risk') ? (admin() ? 'Tekan Siapkan sekarang di atas halaman ini.' : 'Minta Admin menekan Siapkan sekarang di aplikasi.') : 'Berkas server belum diganti ke V1.6.8.') + '</p></div></section>';
    const banyak = SUBR().length > 1, semua = barisRisk(D, !banyak || S.sub === '*' ? SUBR() : [S.sub]), L = semua.filter(r => cari([r.nama, nilaiRisk(r) || 'Belum dipilih'].concat(r.di).join(' '))), kosong = semua.filter(r => !nilaiRisk(r)).length, n = ubahRisk(barisRisk(D, SUBR())).length; // yang belum disimpan dihitung dari semua sub section
    return (banyak ? pilihSub() : '') + '<section class="card"><div class="card-h"><h2 class="t-md">Profil risiko per aktivitas <span class="num at-n">' + semua.length + '</span></h2><span class="cap">' + (semua.length ? kosong ? kosong + ' belum dipilih' : 'Semua sudah dipilih' : '') + '</span></div><p class="cap" style="margin:0">Tercetak berwarna di kolom Profil Resiko' + (banyak ? ' pada PKH ketiga sub section dan LPH Road Maintenance' : ' pada PKH dan LPH Road Maintenance') + '. Yang belum dipilih tercetak kosong.</p>' + (semua.length > 8 ? cariKotak('Cari aktivitas atau tingkat risiko') : '') +
      (L.length ? '<ul class="at-list at-risk">' + L.map(r => '<li><div class="at-main"><h3 id="rk' + esc(r.k.replace(/[^A-Za-z0-9]/g, '')) + '">' + esc(r.nama) + '</h3><p class="cap">' + (banyak ? esc(namaSub(r.sub)) + '. ' : '') + (r.di.length ? 'Dipakai di: ' + r.di.slice(0, 3).map(esc).join('; ') + (r.di.length > 3 ? '; dan ' + (r.di.length - 3) + ' lainnya' : '') : r.n ? 'Di rencana ' + r.n + ' kali' : 'Belum pernah direncanakan') + '</p></div>' + pilihRisk(r) + '</li>').join('') + '</ul>' : '<p class="b-md muted" style="margin:8px 0 0">' + (semua.length ? 'Tidak ada yang cocok dengan pencarian.' : 'Belum ada aktivitas di pilihan ini.') + '</p>') + '</section>' +
      '<div class="dp-save at-simpan"' + (n ? '' : ' hidden') + '><button class="btn btn-ghost" data-rbatal>Batalkan</button><button class="btn btn-primary btn-lg" data-rsimpan>' + tombolRisk(n) + '</button></div>';
  }
  const tombolRisk = n => 'Simpan ' + n + ' tingkat risiko';
  async function simpanRisk(b) {
    const L = ubahRisk(barisRisk(S.data, SUBR())); if (!L.length) return; b.disabled = true; b.textContent = 'Menyimpan…';
    try { const d = await api('atur.risiko.save', { items: L.map(r => ({ id: r.id, sub: r.sub, nama: r.nama, risiko: S.risk[r.k], dulu: r.isi })) }, { timeout: 45000 }); S.risk = {}; terima(d); toast(L.length + ' tingkat risiko tersimpan.', 'ok'); }
    catch (x) { b.disabled = false; b.textContent = tombolRisk(L.length); toast(x.message, 'err', 7000); } // isian tetap ada di layar
  }

  function gambar(fokus) {
    if ((S.tab === 'risk' && !adaRisk()) || (S.tab === 'ttd' && !TtdUI.siap())) S.tab = 'pgw';
    const D = S.data, pg = S.tab === 'pgw', rk = S.tab === 'risk', tt = S.tab === 'ttd', bisa = pg ? admin() : !rk && !tt;
    const isi = tt ? TtdUI.tab(() => gambar()) : D ? (pg ? isiPgw(D) : rk ? isiRisk(D) : isiAkt(D)) : S.err ? '<section class="card"><div class="empty">' + ic(S.kode === 'SETUP' ? 'server' : 'wifioff') + '<h3>Belum bisa dibuka</h3><p class="b-md">' + esc(S.err) + '</p><button class="btn btn-sec" data-ulang>Coba lagi</button></div></section>' : '<section class="card"><div class="sk" style="height:22px;width:50%"></div><div class="sk" style="height:140px;margin-top:12px"></div></section>';
    const p = shell('aturan', '<div class="at-top"><div class="seg" role="group" aria-label="Bagian">' + [['pgw', 'Kompetensi'], ['akt', 'Peraturan Terkait']].concat(adaRisk() ? [['risk', 'Profil Risiko']] : [], TtdUI.siap() ? [['ttd', 'Tanda Tangan']] : []).map(x => '<button type="button" data-tab="' + x[0] + '" aria-pressed="' + (S.tab === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' + (D && bisa ? '<div class="dp-aksi"><button class="btn btn-primary" data-baru>' + ic('plus') + (pg ? ' Tambah pengawas' : ' Tambah aktivitas') + '</button><button class="btn btn-sec" data-tempel>' + ic('clipboard') + ' Tempel dari Excel</button>' + (pg ? '<button class="btn btn-sec" data-massal>' + ic('award') + ' Isi sekaligus</button>' : '') + '</div>' : '') + '</div>' + isi);
    setDeskSub(tt ? 'Tercetak di kolom paraf PKH dan LPH' : rk && SUBR().length < 2 ? 'Tercetak di PKH dan LPH Road Maintenance' : 'Tercetak di PKH dan LPH ketiga sub section');
    if (rk) p.oninput = e => { const t = e.target.closest('[data-rk]'); if (!t) return; S.risk[t.dataset.rk] = t.value; t.dataset.r = t.value; const n = ubahRisk(barisRisk(D, SUBR())).length, s = $('.at-simpan', p); s.hidden = !n; $('[data-rsimpan]', s).textContent = tombolRisk(n); }; else p.oninput = null;
    const q = $('#atQ', p); if (q) { if (fokus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } q.oninput = () => { S.q = q.value; clearTimeout(S.tq); S.tq = setTimeout(() => gambar(true), 200); }; }
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (tt && !d.tab) { TtdUI.klik(d); return; }
      if (d.tab) { S.tab = d.tab; S.q = ''; gambar(); } else if (d.sub !== undefined) { S.sub = d.sub; S.semua = false; gambar(); } else if ('semua' in d) { S.semua = !S.semua; gambar(); } else if ('ulang' in d) { S.err = ''; gambar(); muat(); }
      else if ('baru' in d) { if (pg) formPgw(null); else formAkt(null, { sub: S.sub === '*' ? 'RM' : S.sub }); } else if ('tempel' in d) tempel(pg); else if ('massal' in d) massal();
      else if ('rsimpan' in d) simpanRisk(b); else if ('rbatal' in d) { S.risk = {}; gambar(); }
      else if (d.pg) formPgw(D.pgw.find(x => x.id === d.pg)); else if (d.tambah) formPgw(null, D.belum[+d.tambah]); else if (d.ak) formAkt(D.akt.find(x => x.id === d.ak)); else if (d.isi) { const t = D.teks[+d.isi]; formAkt(null, { sub: t[0], nama: t[2].slice(0, 150) }); }
    };
  }

  // ---------------------------------------------------------------- form
  const salah = (el, m) => { $('.err', el).innerHTML = '<div class="ferr">' + esc(m) + '</div>'; };
  const koma = s => s.split(',').map(x => x.trim()).filter(Boolean);
  async function kirim(el, b, aksi, isi, pesan) { b.disabled = true; try { const d = await api(aksi, isi, { timeout: 45000 }); closeSheet(); toast(pesan, 'ok'); terima(d); } catch (x) { b.disabled = false; salah(el, x.message); } }
  function formPgw(p, awal) {
    const D = S.data, v = p || Object.assign({ nama: '', kode: '', komp: '', tambah: [], sebutan: [] }, awal || {}), KK = Object.keys(D.komp).map(k => D.komp[k]), lain = !!v.komp && KK.indexOf(v.komp) < 0, SOS = D.komp.SOS || '', punya = !!SOS && v.tambah.indexOf(SOS) >= 0;
    const el = openSheet('<h2 class="h-sm">' + (p ? 'Ubah pengawas atau PIC' : 'Tambah pengawas atau PIC') + '</h2><form class="stack" style="margin-top:12px"><div class="grid2"><label class="field"><span>Nama <b class="req">*</b></span><input class="in" name="nama" maxlength="60" value="' + esc(v.nama) + '"></label><label class="field"><span>Kode pembeda</span><input class="in" name="kode" maxlength="20" value="' + esc(v.kode) + '" placeholder="Biasanya kosong"></label></div><p class="cap" style="margin:-4px 0 0">Pengawas dikenali dari namanya. Kode hanya untuk dua orang yang namanya sama persis, dan bukan nomor LV.</p>' +
      '<label class="field"><span>Kompetensi <b class="req">*</b></span><select class="in" name="komp"><option value="">Pilih kompetensi</option>' + KK.map(k => '<option' + (k === v.komp ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '<option value="*"' + (lain ? ' selected' : '') + '>Lainnya</option></select></label><label class="field" data-lain' + (lain ? '' : ' hidden') + '><span>Tulis kompetensinya</span><input class="in" name="kompL" maxlength="80" value="' + esc(lain ? v.komp : '') + '"></label>' +
      (SOS ? '<label class="sw at-sos"' + (v.komp === SOS ? ' hidden' : '') + '><input type="checkbox" name="sos"' + (punya ? ' checked' : '') + '><i></i><span>Juga ' + esc(SOS) + '</span></label>' : '') + '<label class="field"><span>Kompetensi tambahan' + (SOS ? ' lain' : '') + '</span><input class="in" name="tambah" maxlength="200" value="' + esc(v.tambah.filter(x => x !== SOS).join(', ')) + '" placeholder="Pisahkan dengan koma"></label><label class="field"><span>Sebutan lain di rencana</span><input class="in" name="sebutan" maxlength="120" value="' + esc(v.sebutan.join(', ')) + '" placeholder="Bila namanya sering ditulis berbeda"></label><div class="err"></div><div class="row">' +
      (p ? '<button type="button" class="btn btn-danger" data-h>' + ic('trash', 's16') + ' Hapus</button>' : '') + '<button class="btn btn-primary" style="flex:1">Simpan</button></div></form>', { label: 'Pengawas' }), f = $('form', el);
    f.komp.onchange = () => { $('[data-lain]', el).hidden = f.komp.value !== '*'; if (f.komp.value === '*') f.kompL.focus(); if (SOS) $('.at-sos', el).hidden = f.komp.value === SOS; };
    f.onsubmit = e => { e.preventDefault(); const komp = f.komp.value === '*' ? f.kompL.value.trim() : f.komp.value; if (!f.nama.value.trim()) return salah(el, 'Nama pengawas wajib diisi.'); if (!komp) return salah(el, 'Pilih kompetensinya.'); const tb = (SOS && f.sos.checked && komp !== SOS ? [SOS] : []).concat(koma(f.tambah.value)); kirim(el, $('.btn-primary', f), 'atur.pgw.save', { id: p ? p.id : '', u: p ? p.u : 0, nama: f.nama.value.trim(), kode: f.kode.value.trim(), komp, tambah: tb, sebutan: koma(f.sebutan.value) }, 'Kompetensi ' + f.nama.value.trim() + ' tersimpan.'); };
    const h = $('[data-h]', el); if (h) h.onclick = async () => { if (await confirmSheet('Hapus ' + p.nama + '?', 'Kompetensinya tidak lagi tercetak di dokumen baru. LPH yang sudah dikirim tidak berubah.', 'Hapus', true)) { try { terima(await api('atur.pgw.hapus', { id: p.id })); toast(p.nama + ' dihapus.', 'ok'); } catch (x) { toast(x.message, 'err'); } } };
  }
  /** V1.6.3: satu kompetensi untuk banyak orang. Yang belum terdaftar didaftarkan; yang sudah terdaftar mendapatkannya sebagai kompetensi tambahan. */
  function massal() {
    const D = S.data, KK = Object.keys(D.komp).map(k => D.komp[k]), B = D.belum.filter(b => b.x === 'Belum terdaftar'), L = B.map(b => ({ b, nama: b.nama, kode: b.kode })).concat(D.pgw.map(p => ({ p, nama: p.nama, kode: p.kode })));
    if (!L.length) { toast('Belum ada nama di rencana maupun di daftar.', 'info'); return; }
    const el = openSheet('<h2 class="h-sm">Isi kompetensi sekaligus</h2><form class="stack" style="margin-top:12px"><label class="field"><span>Kompetensi</span><select class="in" name="komp">' + KK.slice().reverse().map(k => '<option>' + esc(k) + '</option>').join('') + '</select></label><p class="cap" style="margin:0">Nama baru didaftarkan dengan kompetensi ini. Nama yang sudah terdaftar mendapatkannya sebagai kompetensi tambahan, kompetensi utamanya tetap.</p>' +
      '<div class="row between"><b class="l-md" data-n></b><button type="button" class="btn btn-sm btn-ghost" data-semua>Pilih semua</button></div><div class="at-pilih"></div><div class="err"></div><button class="btn btn-primary btn-block">Simpan</button></form>', { label: 'Isi kompetensi sekaligus' }), f = $('form', el);
    const punya = (x, k) => !!x.p && (x.p.komp === k || x.p.tambah.indexOf(k) >= 0), hitung = () => { const n = $$('[name=o]:checked', el).length; $('[data-n]', el).textContent = n + ' nama dipilih'; $('.btn-primary', f).disabled = !n; };
    const isi = () => { $('.at-pilih', el).innerHTML = L.map((x, i) => { const s = punya(x, f.komp.value); return '<label><input type="checkbox" name="o" value="' + i + '"' + (s ? ' disabled' : '') + '><span><b>' + esc(x.nama) + (x.kode ? ' (' + esc(x.kode) + ')' : '') + '</b><small>' + (x.p ? s ? 'Sudah punya' : esc([x.p.komp].concat(x.p.tambah).join(', ')) : 'Belum terdaftar') + '</small></span></label>'; }).join(''); hitung(); };
    f.komp.onchange = isi; isi(); el.addEventListener('change', e => { if (e.target.name === 'o') hitung(); });
    $('[data-semua]', el).onclick = () => { const c = $$('[name=o]:not(:disabled)', el), y = c.some(x => !x.checked); c.forEach(x => { x.checked = y; }); hitung(); };
    f.onsubmit = async e => {
      e.preventDefault(); const k = f.komp.value, b = $('.btn-primary', f), rows = $$('[name=o]:checked', el).map(c => { const x = L[+c.value]; return x.p ? { nama: x.nama, kode: x.kode, komp: x.p.komp, tambah: x.p.tambah.concat(k) } : { nama: x.nama, kode: x.kode, komp: k, tambah: [] }; }); if (!rows.length) return; b.disabled = true;
      try { const r = await api('atur.pgw.impor', { rows, dry: false }, { timeout: 60000 }), g = r.rows.filter(x => x.status === 'gagal'); closeSheet(); toast((rows.length - g.length) + ' nama tersimpan.' + (g.length ? ' ' + g.length + ' dilewati: ' + g.map(x => x.nama + ' (' + x.pesan + ')').join(', ') : ''), g.length ? 'warn' : 'ok', g.length ? 8000 : 4000); terima(r.data); } catch (x) { b.disabled = false; salah(el, x.message); }
    };
  }
  function formAkt(a, awal) {
    const D = S.data, v = a || Object.assign({ sub: 'RM', nama: '', kunci: [], aturan: [] }, awal || {}), jenis = D.jenis, brs = r => '<div class="at-brs"><select class="in" aria-label="Jenis">' + jenis.map(j => '<option' + (j === r[0] ? ' selected' : '') + '>' + j + '</option>').join('') + '</select><input class="in" data-n maxlength="60" aria-label="Nomor" placeholder="Nomor" value="' + esc(r[1]) + '"><input class="in" data-t maxlength="160" aria-label="Judul" placeholder="Judul" value="' + esc(r[2]) + '"><button type="button" class="icon-btn" data-x aria-label="Hapus baris">' + ic('x') + '</button></div>';
    const el = openSheet('<h2 class="h-sm">' + (a ? 'Ubah aktivitas' : 'Tambah aktivitas') + '</h2><form class="stack" style="margin-top:12px"><label class="field"><span>Sub section</span><select class="in" name="sub">' + SUBN.map(s => '<option value="' + s[0] + '"' + (s[0] === (v.sub || '') ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></label><label class="field"><span>Nama aktivitas <b class="req">*</b></span><input class="in" name="nama" maxlength="150" list="dlAkt" value="' + esc(v.nama) + '" placeholder="Grading & Compacting"></label><datalist id="dlAkt"></datalist>' +
      '<label class="field"><span>Kata kunci lain</span><input class="in" name="kunci" maxlength="500" value="' + esc(v.kunci.join(', ')) + '" placeholder="regular maintenance, perataan jalan"></label><p class="at-uji" role="status"></p><fieldset class="at-set"><legend>Peraturan</legend><div data-brs>' + (v.aturan.length ? v.aturan : ['JSA', 'INK', v.sub === 'RTP' && jenis.indexOf('STD') >= 0 ? 'STD' : jenis.indexOf('SOP') >= 0 ? 'SOP' : 'SP'].map(j => [j, '', ''])).map(brs).join('') + '</div><button type="button" class="btn btn-dash btn-block" data-plus>' + ic('plus') + ' Tambah baris</button></fieldset><div class="err"></div><div class="row">' +
      (a ? '<button type="button" class="btn btn-danger" data-h>' + ic('trash', 's16') + ' Hapus</button>' : '') + '<button class="btn btn-primary" style="flex:1">Simpan</button></div></form>', { label: 'Aktivitas dan peraturan' }), f = $('form', el);
    const uji = () => { const o = { sub: f.sub.value, nama: f.nama.value, kunci: koma(f.kunci.value) }, h = D.teks.filter(t => cocok(o, t[0], t[1], t[2])), p = $('.at-uji', el); p.classList.toggle('kurang', !!f.nama.value.trim() && !h.length); p.textContent = !f.nama.value.trim() ? '' : h.length ? 'Muncul di ' + h.length + ' uraian pekerjaan: ' + h.slice(0, 4).map(t => t[2]).join('; ') + (h.length > 4 ? '; dan lainnya' : '') + '.' : 'Belum cocok dengan pekerjaan mana pun. Tulis kata kunci yang ada di uraian pekerjaannya.'; };
    const saran = () => { const k = {}; D.teks.forEach(t => { if (!f.sub.value || t[0] === f.sub.value) [t[1], t[2]].forEach(x => { if (x) k[norm(x)] = x; }); }); $('#dlAkt', el).innerHTML = Object.keys(k).map(x => '<option value="' + esc(k[x].slice(0, 150)) + '">').join(''); };
    f.addEventListener('input', uji); f.sub.addEventListener('change', () => { saran(); uji(); }); saran(); uji();
    el.addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (x) x.closest('.at-brs').remove(); if (e.target.closest('[data-plus]')) { $('[data-brs]', el).insertAdjacentHTML('beforeend', brs([jenis[0], '', ''])); $$('.at-brs [data-n]', el).pop().focus(); } });
    f.onsubmit = e => { e.preventDefault(); if (!f.nama.value.trim()) return salah(el, 'Nama aktivitas wajib diisi.'); const at = $$('.at-brs', el).map(b => [$('select', b).value, $('[data-n]', b).value.trim(), $('[data-t]', b).value.trim()]).filter(r => r[1] || r[2]); kirim(el, $('.btn-primary', f), 'atur.akt.save', { id: a ? a.id : '', u: a ? a.u : 0, sub: f.sub.value, nama: f.nama.value.trim(), kunci: koma(f.kunci.value), aturan: at }, 'Peraturan ' + f.nama.value.trim() + ' tersimpan.'); };
    const h = $('[data-h]', el); if (h) h.onclick = async () => { if (await confirmSheet('Hapus aktivitas ini?', '"' + esc(a.nama) + '" beserta ' + a.aturan.length + ' peraturannya tidak lagi tercetak di dokumen baru. LPH yang sudah dikirim tidak berubah.', 'Hapus', true)) { try { terima(await api('atur.akt.hapus', { id: a.id })); toast('Aktivitas dihapus.', 'ok'); } catch (x) { toast(x.message, 'err'); } } };
  }
  function tempel(pg) {
    const el = openSheet('<h2 class="h-sm">Tempel ' + (pg ? 'daftar pengawas' : 'daftar peraturan') + '</h2><p class="cap" style="margin:4px 0 12px">' + (pg ? 'Kolom: <b>Nama, Kode, Kompetensi, Kompetensi tambahan</b>. POP, POM, dan POU ditulis lengkap otomatis.' : 'Kolom: <b>Aktivitas, Jenis, Nomor, Judul</b>, atau <b>Aktivitas, JSA, INK, SOP, STD, SP, HIRA</b>. Sertakan baris judulnya. Sel aktivitas yang kosong mengikuti baris di atasnya.') + '</p><div class="stack">' + (pg ? '' : '<label class="field"><span>Sub section</span><select class="in" id="tpS">' + SUBN.map(s => '<option value="' + s[0] + '"' + (s[0] === (S.sub === '*' ? 'RM' : S.sub) ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></label>') +
      '<label class="field"><span class="sr">Tabel</span><textarea class="in at-ta" rows="8" spellcheck="false" autocapitalize="off" placeholder="Tempel di sini"></textarea></label><div class="err"></div><div data-hasil></div><button class="btn btn-primary btn-block" data-baca>Baca tabel</button></div>', { label: 'Tempel tabel' }), ta = $('textarea', el); ta.focus();
    const jalan = async (dry, b) => {
      const rows = pg ? bacaPgw(ta.value) : bacaAkt(ta.value); $('.err', el).innerHTML = ''; if (!rows.length) return salah(el, 'Tidak ada baris yang terbaca.'); b.disabled = true;
      try {
        const r = await api(pg ? 'atur.pgw.impor' : 'atur.akt.impor', Object.assign({ rows, dry }, pg ? {} : { sub: $('#tpS', el).value }), { timeout: 60000 }), n = s => r.rows.filter(x => x.status === s).length;
        if (!dry) { closeSheet(); toast(n('baru') + ' ditambah, ' + n('ubah') + ' diperbarui' + (n('gagal') ? ', ' + n('gagal') + ' dilewati' : '') + '.', n('gagal') ? 'warn' : 'ok', 5000); terima(r.data); return; }
        const pil = x => x.status === 'baru' ? '<span class="pill p-info">Baru</span>' : x.status === 'ubah' ? '<span class="pill p-warn">Diperbarui</span>' : x.status === 'sama' ? '<span class="pill p-lock">Sudah ada</span>' : '<span class="pill p-err">' + esc(x.pesan) + '</span>', siap = n('baru') + n('ubah');
        $('[data-hasil]', el).innerHTML = '<div class="tbl-wrap at-pra"><table class="tbl"><thead><tr>' + (pg ? ['Nama', 'Kode', 'Kompetensi', 'Tambahan', ''] : ['Aktivitas', 'Jenis', 'Nomor', 'Judul', '']).map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + r.rows.map(x => '<tr>' + (pg ? [x.nama, x.kode, x.komp, x.tambah] : [x.akt, x.jenis, x.nomor, x.judul]).map(c => '<td class="wrap-sm">' + esc(c || '') + '</td>').join('') + '<td>' + pil(x) + '</td></tr>').join('') + '</tbody></table></div><p class="cap" style="margin:8px 0">' + n('baru') + ' baru' + (r.aktBaru ? ' di ' + r.aktBaru + ' aktivitas baru' : '') + ', ' + n('ubah') + ' diperbarui, ' + n('sama') + ' sudah ada, ' + n('gagal') + ' tidak bisa dipakai.</p>' + (siap ? '<button class="btn btn-primary btn-block" data-simpan>Simpan ' + siap + ' baris</button>' : '');
        $('[data-baca]', el).className = 'btn btn-sec btn-block'; $('[data-baca]', el).textContent = 'Baca ulang';
      } catch (x) { salah(el, x.message); } b.disabled = false;
    };
    el.addEventListener('click', e => { const b = e.target.closest('[data-baca],[data-simpan]'); if (b) jalan('baca' in b.dataset, b); });
    ta.addEventListener('input', () => { $('[data-hasil]', el).innerHTML = ''; });
  }

  return { page, label, singkat, baris, komp, kartu, risiko, WARNA_RISIKO, warnaRisiko, _uji: { barisRisk, norm, cocok, tsv, bacaPgw, bacaAkt, pisah, S } };
})();
