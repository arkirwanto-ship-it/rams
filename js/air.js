/* HARPA (dulu RAMS) V1.2 — Modul Penggunaan Air
 * - Input HM meter waterfill harian (tab ke-3 di menu Input; GL & Unit Head), bisa offline lewat antrean sendiri
 * - Historical Air (semua peran): KPI, tren volume vs pagu, per waterfill, heatmap % pagu, mingguan, daftar data
 * - Ringkasan untuk Dashboard
 * Baris data dari server: [id, tgl, wf, hmAwal, hmAkhir, volume, pagu, user, tsInput, tsUbah, catatan]
 */
(function () {
  'use strict';
  const A = AIR;
  // V1.3: volume air = biru air (#0891D1, kontras 3,4:1 pada putih); batas pagu = garis navy putus-putus agar tetap beda dari batang
  const NAVY = '#1B365D', WATER = '#0891D1', RED = '#C62828', GRAY = '#8A94A6';
  // Tangga warna % pagu (satu hue, terang → gelap); >100% memakai warna status kritis
  const HM_BINS = [[0, '#EEF1F5', '0'], [25, '#D6E2F0', '< 25%'], [50, '#9DB8D8', '25–50%'], [80, '#4F7CB0', '50–80%'], [100, '#1B365D', '80–100%'], [Infinity, RED, '> 100%']];
  const me = () => (Session.get() || { user: {} }).user.username;
  const rnd = n => Math.round(n * 100) / 100;
  const addDay = (t, n) => { const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const days = (a, b) => { const out = []; for (let t = a; t <= b && out.length < 400; t = addDay(t, 1)) out.push(t); return out; };
  const pct = p => (p * 100 >= 10 ? fNum(p * 100, 0) : fNum(p * 100, 1)) + '%';
  const ambang = () => setNum('AMBANG_AIR', 80);

  // ------------------------------------------------------------ data
  const Air = {
    cache: {},
    wf() { return M('WATERFILL').map(m => ({ k: m.k, pagu: Number(m.g) || 0 })); },
    wfAll() { return M('WATERFILL', true).map(m => ({ k: m.k, pagu: Number(m.g) || 0 })); },
    lsKey() { return 'airRecent:' + me(); },
    recent() { const c = LS.get(this.lsKey()); return (c && c.rows) || []; },
    list(dari, sampai, force) {
      const k = dari + '|' + sampai, c = this.cache[k];
      if (c && !force && Date.now() - c.t < 60000) return Promise.resolve(c);
      if (c && c.p) return c.p;
      const p = api('air.list', { dari, sampai }).then(d => {
        d.t = Date.now(); this.cache[k] = d;
        if (sampai >= todayWIB(-1)) { // simpan data terbaru untuk HM awal otomatis & tampilan offline
          const lo = todayWIB(-45), keep = d.rows.filter(r => r[A.tgl] >= lo);
          if (dari <= lo || keep.length >= this.recent().length) LS.set(this.lsKey(), { rows: keep, t: Date.now() });
        }
        if (d.terakhir && App.boot) { App.boot.air = Object.assign({}, App.boot.air, { terakhir: d.terakhir }); }
        return d;
      }).finally(() => { if (this.cache[k]) delete this.cache[k].p; });
      if (c) c.p = p;
      return p;
    },
    offlineData(dari, sampai) { const rows = this.recent().filter(r => r[A.tgl] >= dari && r[A.tgl] <= sampai); return { dari, sampai, rows, offline: true, t: 0 }; },
    merge(rows) {
      if (!rows || !rows.length) return;
      const ids = {}; rows.forEach(r => { ids[r[A.id]] = 1; });
      const l = this.recent().filter(r => !ids[r[A.id]]).concat(rows).sort((a, b) => a[A.tgl] < b[A.tgl] ? -1 : a[A.tgl] > b[A.tgl] ? 1 : 0);
      LS.set(this.lsKey(), { rows: l, t: Date.now() });
      this.cache = {};
    },
    /** HM akhir terakhir sebelum tanggal t (data server + antrean yang belum terkirim). */
    hmSebelum(wf, t, pend) {
      let best = null;
      this.recent().forEach(r => { if (r[A.wf] === wf && r[A.tgl] < t && (!best || r[A.tgl] > best.tgl)) best = { tgl: r[A.tgl], hm: r[A.hm2] }; });
      (pend || []).forEach(it => { if (it.payload.tanggal < t) it.payload.items.forEach(x => { if (x.wf === wf && (!best || it.payload.tanggal > best.tgl)) best = { tgl: it.payload.tanggal, hm: +x.hmAkhir, pend: true }; }); });
      const tk = App.boot && App.boot.air && App.boot.air.terakhir && App.boot.air.terakhir[wf];
      if (tk && tk.tgl < t && (!best || tk.tgl > best.tgl)) best = { tgl: tk.tgl, hm: tk.hm };
      return best;
    }
  };

  // ------------------------------------------------------------ antrean kirim (offline)
  const AirBox = {
    busy: false, timer: null,
    async list() { return (await IDB.get('outboxAir')) || []; },
    async save(l) { await IDB.set('outboxAir', l); if (window.Alerts) Alerts.render(); },
    async add(it) { const l = await this.list(); l.push(it); await this.save(l); this.kick(); },
    kick() { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 60); },
    async run() {
      const s = Session.get();
      if (this.busy || !s || s.stale || s.mustChange) return;
      this.busy = true; let again = false;
      try {
        const l = await this.list();
        for (const it of l) {
          if (it.status === 'error' || (it.user && it.user !== s.user.username)) continue;
          try {
            const r = await api('air.save', it.payload, { timeout: 45000 });
            Air.merge(r.rows);
            await this.save((await this.list()).filter(x => x.k !== it.k));
            toast(r.duplikat ? 'Penggunaan air ' + fTgl(it.payload.tanggal) + ' sudah tersimpan sebelumnya.' : 'Penggunaan air ' + fTgl(it.payload.tanggal) + ' tersimpan (' + it.payload.items.length + ' waterfill).', 'ok');
            if (App.route === 'air') AirUI.hist();
            if (App.route === 'input' && LS.get('inTab') === 'AIR' && !(document.activeElement && document.activeElement.matches('#fAir input'))) AirUI.input();
          } catch (e) {
            if (['NET', 'SIBUK', 'ERR', 'CONFIG'].indexOf(e.code) >= 0) { again = true; break; }
            if (e.code === 'SESI') break;
            const all = await this.list(), x = all.find(y => y.k === it.k);
            if (x) { x.status = 'error'; x.err = e.message; x.fields = e.fields || null; await this.save(all); }
            toast('Penggunaan air gagal dikirim: ' + e.message, 'err', 7000);
          }
        }
      } finally {
        this.busy = false;
        if (again) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(), 20000); }
      }
    }
  };
  window.addEventListener('online', () => AirBox.kick());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') AirBox.kick(); });

  // ------------------------------------------------------------ tooltip ringan untuk grafik
  let tipEl = null;
  document.addEventListener('pointerover', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { if (tipEl) tipEl.hidden = true; return; }
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'air-tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    tipEl.innerHTML = t.getAttribute('data-tip'); tipEl.hidden = false;
    const r = t.getBoundingClientRect(), w = tipEl.offsetWidth;
    tipEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tipEl.style.top = Math.max(8, r.top - tipEl.offsetHeight - 8 + scrollY) + 'px';
  });

  // ------------------------------------------------------------ INPUT
  const draftKey = () => 'airDraft:' + me();
  function draft() { const d = LS.get(draftKey()); return d && d.tanggal ? d : { tanggal: todayWIB(), v: {} }; }
  function canInput() { return CAN.input(App.rc); }

  async function input() {
    if (!canInput()) { LS.set('inTab', 'LAP'); go(navList()[0][0]); return; }
    const D = draft(), wfs = Air.wf(), pend = await AirBox.list();
    const amb = ambang(), mundur = setNum('MUNDUR_HARI', 2);
    const sudah = {}; // wf → baris/antrean yang sudah ada untuk tanggal ini
    Air.recent().forEach(r => { if (r[A.tgl] === D.tanggal) sudah[r[A.wf]] = { vol: r[A.vol], pagu: r[A.pagu], hm1: r[A.hm1], hm2: r[A.hm2], id: r[A.id] }; });
    pend.forEach(it => { if (it.payload.tanggal === D.tanggal) it.payload.items.forEach(x => { sudah[x.wf] = { vol: rnd(x.hmAkhir - x.hmAwal), pagu: (wfs.find(w => w.k === x.wf) || {}).pagu, hm1: x.hmAwal, hm2: x.hmAkhir, pend: it.status === 'error' ? 'gagal' : 'antre' }; }); });
    wfs.forEach(w => {
      const v = D.v[w.k] || (D.v[w.k] = {});
      const prev = Air.hmSebelum(w.k, D.tanggal, pend);
      v.prev = prev;
      if (!v.aEdit) v.a = prev ? String(prev.hm) : (v.a || '');
    });
    LS.set(draftKey(), D);
    const errs = (input.errs = input.errs || {});
    const card = (w, i) => {
      const v = D.v[w.k], s = sudah[w.k];
      if (s) {
        const st = airStatus(s.vol, s.pagu, amb);
        return '<article class="wf-card done" data-wf="' + esc(w.k) + '"><div class="wf-h"><b>' + esc(w.k) + '</b><span class="pill ' + (s.pend ? 'p-warn' : 'p-ok') + '">' + (s.pend === 'gagal' ? 'Gagal kirim' : s.pend ? ic('upload', 's16') + ' Menunggu kirim' : ic('check', 's16') + ' Sudah diinput') + '</span></div>' +
          '<div class="wf-done"><span class="num"><b>' + fM3(s.vol, 2) + '</b> · ' + pct(s.pagu ? s.vol / s.pagu : 0) + ' pagu</span><span class="pill ' + st.cls + '">' + st.l + '</span></div>' +
          '<p class="cap" style="margin:0">HM ' + fNum(s.hm1, 2) + ' → ' + fNum(s.hm2, 2) + (s.pend ? '' : ' · ubah lewat <a href="#/air">Historical Air</a>') + '</p></article>';
      }
      const a = parseFloat(String(v.a || '').replace(',', '.')), b = parseFloat(String(v.b || '').replace(',', '.'));
      const ok = isFinite(a) && isFinite(b) && b >= a, vol = ok ? rnd(b - a) : null, st = ok ? airStatus(vol, w.pagu, amb) : null;
      return '<article class="wf-card' + (ok ? ' filled' : '') + '" data-wf="' + esc(w.k) + '" data-i="' + i + '"><div class="wf-h"><b>' + esc(w.k) + '</b><span class="cap num">Pagu ' + fNum(w.pagu) + ' m³</span></div>' +
        '<div class="grid2 tight"><label class="field sm"><span>HM awal ' + (v.prev && !v.aEdit ? '<small class="muted" style="font-weight:500">· otomatis</small>' : '') + '</span><input class="in num" data-f="a" inputmode="decimal" autocomplete="off" value="' + esc(v.a || '') + '" placeholder="0"></label>' +
        '<label class="field sm"><span>HM akhir <b class="req">*</b></span><input class="in num" data-f="b" inputmode="decimal" autocomplete="off" value="' + esc(v.b || '') + '" placeholder="' + (isFinite(a) ? esc(String(a)) : '0') + '"></label></div>' +
        '<p class="cap wf-prev" style="margin:0">' + (v.prev ? 'HM akhir ' + fTgl(v.prev.tgl) + ': <b class="num">' + fNum(v.prev.hm, 2) + '</b>' + (v.prev.pend ? ' (antrean)' : '') + (v.aEdit && Math.abs(+v.prev.hm - a) > 0.009 ? ' · <span style="color:var(--on-warn-c,#7A4A00)">HM awal tidak menyambung</span>' : '') : 'Belum ada HM sebelumnya — isi HM awal manual.') + '</p>' +
        '<div class="wf-live">' + (ok ? '<span class="num"><b>' + fM3(vol, 2) + '</b> · ' + pct(w.pagu ? vol / w.pagu : 0) + '</span><span class="pill ' + st.cls + '">' + st.l + '</span>' : '<span class="cap">' + (isFinite(a) && isFinite(b) && b < a ? '<b style="color:#C62828">HM akhir lebih kecil dari HM awal</b>' : 'Volume = HM akhir − HM awal') + '</span>') + '</div>' +
        '<div class="wf-bar" aria-hidden="true"><i style="width:' + (ok && w.pagu ? Math.min(100, vol / w.pagu * 100) : 0) + '%;background:' + (st && st.k === 'OVER' ? RED : st && st.k === 'WASPADA' ? '#C26A00' : WATER) + '"></i></div>' +
        '<input class="in" data-f="cat" maxlength="200" value="' + esc(v.cat || '') + '" placeholder="Catatan (opsional), mis. meter diganti">' +
        '<div data-err="items.' + i + '">' + (errs['items.' + i] ? '<div class="ferr">' + esc(errs['items.' + i]) + '</div>' : '') + '</div></article>';
    };
    const page = shell('input',
      '<section class="card" style="padding:12px">' + inputTabs('AIR', false) + '</section>' +
      '<form id="fAir" class="input-layout" novalidate><div class="stack">' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Tanggal pemakaian</h2><span class="cap">1 tanggal = 1 baris per waterfill</span></div>' +
      '<div class="grid2"><label class="field"><span>Tanggal <b class="req">*</b></span><input class="in" type="date" name="tanggal" value="' + esc(D.tanggal) + '" max="' + todayWIB() + '" min="' + todayWIB(-mundur) + '"></label>' +
      '<div class="cap" style="align-self:end;padding-bottom:6px">Isi <b>HM akhir</b> meter tiap waterfill. HM awal terisi otomatis dari HM akhir hari sebelumnya dan masih bisa diubah.</div></div>' +
      '<div data-err="tanggal">' + (errs.tanggal ? '<div class="ferr">' + esc(errs.tanggal) + '</div>' : '') + '</div></section>' +
      (wfs.length ? '<div class="wf-grid">' + wfs.map(card).join('') + '</div>' : '<div class="card"><div class="empty">' + ic('drop') + '<h3>Belum ada waterfill</h3><p class="b-md">Admin perlu menambahkan waterfill & pagu di Pengaturan → Master.</p></div></div>') +
      '</div><aside class="sum-panel"><section class="card sum-card" aria-label="Ringkasan input air"><div class="card-h"><h2 class="t-md">Ringkasan</h2><span class="pill p-info" id="aReady"></span></div><dl class="sum" id="aSum"></dl></section>' +
      '<div id="aErrTop"></div><button type="submit" class="btn btn-primary btn-lg btn-save" id="aSave">' + ic('drop') + ' Kirim penggunaan air</button>' +
      '<button type="button" class="btn btn-ghost btn-block" id="aReset">' + ic('trash', 's16') + ' Kosongkan isian</button></aside></form>');
    setDeskSub('HM meter waterfill per hari · tersimpan di perangkat bila offline, terkirim otomatis saat online');
    const f = $('#fAir');
    const filled = () => wfs.filter(w => !sudah[w.k] && String(D.v[w.k].b || '').trim() !== '');
    const sum = () => {
      const l = filled(); let vol = 0, pagu = 0, bad = 0;
      l.forEach(w => { const v = D.v[w.k], a = parseFloat(String(v.a).replace(',', '.')), b = parseFloat(String(v.b).replace(',', '.')); if (isFinite(a) && isFinite(b) && b >= a) { vol += b - a; pagu += w.pagu; } else bad++; });
      const done = Object.keys(sudah).length;
      $('#aSum').innerHTML = '<dt>Tanggal</dt><dd>' + fTgl(D.tanggal) + '</dd><dt>Diisi sekarang</dt><dd>' + l.length + ' waterfill' + (bad ? ' · <b style="color:#C62828">' + bad + ' belum valid</b>' : '') + '</dd>' +
        (done ? '<dt>Sudah ada</dt><dd>' + done + ' dari ' + wfs.length + ' waterfill</dd>' : '') +
        '<dt>Volume</dt><dd class="num"><b>' + fM3(rnd(vol), 2) + '</b></dd><dt>Serapan pagu</dt><dd class="num">' + (pagu ? pct(vol / pagu) + ' dari ' + fNum(pagu) + ' m³' : '—') + '</dd>';
      $('#aReady').textContent = l.length && !bad ? 'Siap kirim' : l.length ? 'Periksa isian' : 'Belum diisi';
      $('#aSave').disabled = !l.length;
    };
    sum();
    // tanpa debounce: setiap ketikan langsung disimpan ke draf (debounce bersama bisa membuang isian kartu lain)
    f.addEventListener('input', e => {
      const c = e.target.closest('[data-wf]'), fld = e.target.dataset.f; if (!c || !fld) return;
      const v = D.v[c.dataset.wf]; v[fld] = e.target.value;
      if (fld === 'a') v.aEdit = true;
      delete errs['items.' + c.dataset.i];
      LS.set(draftKey(), D);
      if (fld !== 'cat') { // perbarui kartu tanpa memindah fokus
        const tmp = document.createElement('div'); tmp.innerHTML = card(Air.wf().find(w => w.k === c.dataset.wf), +c.dataset.i);
        const nw = tmp.firstChild; c.querySelector('.wf-live').innerHTML = nw.querySelector('.wf-live').innerHTML; c.querySelector('.wf-bar').innerHTML = nw.querySelector('.wf-bar').innerHTML; c.querySelector('.wf-prev').innerHTML = nw.querySelector('.wf-prev').innerHTML;
        c.classList.toggle('filled', nw.classList.contains('filled'));
      }
      sum();
    });
    if (!input.t || Date.now() - input.t > 60000) {
      input.t = Date.now();
      Air.list(todayWIB(-45), todayWIB()).then(() => {
        if (App.route === 'input' && LS.get('inTab') === 'AIR' && $('#fAir') && !(document.activeElement && document.activeElement.matches('#fAir input'))) input();
      }, () => { });
    }
    f.addEventListener('change', e => { if (e.target.name === 'tanggal') { const nd = { tanggal: e.target.value || todayWIB(), v: {} }; LS.set(draftKey(), nd); input.errs = {}; input(); } });
    $('#aReset').onclick = () => { LS.set(draftKey(), { tanggal: D.tanggal, v: {} }); input.errs = {}; input(); };
    $$('[data-jenis]', page).forEach(b => b.onclick = () => { if (b.dataset.jenis !== 'AIR') keLaporan(b.dataset.jenis); });
    f.onsubmit = async e => {
      e.preventDefault();
      const l = filled(), items = [], er = {};
      if (!D.tanggal || D.tanggal > todayWIB()) er.tanggal = 'Tanggal tidak boleh kosong atau di masa depan.';
      l.forEach(w => {
        const v = D.v[w.k], i = wfs.indexOf(w), sa = String(v.a || '').trim().replace(',', '.'), sb = String(v.b || '').trim().replace(',', '.');
        if (!/^\d+(\.\d{1,2})?$/.test(sa)) er['items.' + i] = 'HM awal wajib angka (maks. 2 desimal).';
        else if (!/^\d+(\.\d{1,2})?$/.test(sb)) er['items.' + i] = 'HM akhir wajib angka (maks. 2 desimal).';
        else if (+sb < +sa) er['items.' + i] = 'HM akhir lebih kecil dari HM awal. Periksa angka meter.';
        else if (+sb - +sa > 5000) er['items.' + i] = 'Volume lebih dari 5.000 m³ dalam sehari. Periksa angka meter.';
        items.push({ wf: w.k, hmAwal: +sa, hmAkhir: +sb, catatan: String(v.cat || '').trim() });
      });
      if (!items.length) er.tanggal = er.tanggal || 'Isi HM akhir minimal satu waterfill.';
      input.errs = er;
      if (Object.keys(er).length) { input(); const x = $('.ferr'); if (x) x.scrollIntoView({ block: 'center', behavior: 'smooth' }); toast('Periksa kembali isian yang ditandai.', 'err'); return; }
      const over = items.filter(x => { const w = wfs.find(y => y.k === x.wf); return w && w.pagu && x.hmAkhir - x.hmAwal > w.pagu; });
      if (over.length && !(await confirmSheet('Melebihi pagu harian', esc(over.map(x => x.wf + ': ' + fM3(rnd(x.hmAkhir - x.hmAwal), 2)).join(', ')) + '. Pastikan angka meter sudah benar. Tetap kirim?', 'Kirim'))) return;
      await AirBox.add({ k: uuid(), user: me(), t: Date.now(), payload: { idKlien: uuid(), tanggal: D.tanggal, items } });
      LS.set(draftKey(), { tanggal: D.tanggal, v: {} }); input.errs = {};
      toast(navigator.onLine ? 'Mengirim penggunaan air…' : 'Offline — tersimpan di perangkat, terkirim otomatis saat online.', navigator.onLine ? 'info' : 'warn', 4000);
      input();
    };
  }

  // ------------------------------------------------------------ HISTORICAL AIR
  const V = { dari: '', sampai: '', wf: '', mode: 'harian', lim: 30 };
  function canEdit(r) { if (App.rc === 'ADM') return true; return r[A.user] === me() && Date.now() - r[A.ts] < setNum('EDIT_JAM', 24) * 3600e3; }

  function hitung(rows, dari, sampai, wfs) {
    const hari = days(dari, sampai), per = {}, perDay = {};
    wfs.forEach(w => { per[w.k] = { wf: w.k, vol: 0, pagu: 0, n: 0, over: 0, nol: 0, waspada: 0, max: 0, maxT: '' }; });
    rows.forEach(r => {
      const p = per[r[A.wf]] || (per[r[A.wf]] = { wf: r[A.wf], vol: 0, pagu: 0, n: 0, over: 0, nol: 0, waspada: 0, max: 0, maxT: '' });
      const st = airStatus(r[A.vol], r[A.pagu], ambang());
      p.vol += r[A.vol]; p.pagu += r[A.pagu]; p.n++;
      if (st.k === 'OVER') p.over++; else if (st.k === 'NOL') p.nol++; else if (st.k === 'WASPADA') p.waspada++;
      if (r[A.vol] > p.max) { p.max = r[A.vol]; p.maxT = r[A.tgl]; }
      const d = perDay[r[A.tgl]] || (perDay[r[A.tgl]] = { vol: 0, pagu: 0, n: 0 }); d.vol += r[A.vol]; d.pagu += r[A.pagu]; d.n++;
    });
    const tot = rows.reduce((s, r) => s + r[A.vol], 0), pagu = rows.reduce((s, r) => s + r[A.pagu], 0);
    const hariData = hari.filter(t => perDay[t]);
    let puncak = { v: 0, t: '' }; hariData.forEach(t => { if (perDay[t].vol > puncak.v) puncak = { v: perDay[t].vol, t }; });
    const list = Object.values(per).filter(p => p.n || wfs.some(w => w.k === p.wf)).sort((a, b) => b.vol - a.vol);
    // mingguan (Senin–Minggu)
    const wk = {}; hariData.forEach(t => { const d = new Date(t + 'T00:00:00Z'), mon = addDay(t, -((d.getUTCDay() + 6) % 7)); wk[mon] = (wk[mon] || 0) + perDay[t].vol; });
    return { hari, hariData, perDay, per: list, tot, pagu, puncak, weeks: Object.keys(wk).sort().map(k => ({ t: k, v: wk[k] })),
      over: list.reduce((s, p) => s + p.over, 0), nol: list.reduce((s, p) => s + p.nol, 0), waspada: list.reduce((s, p) => s + p.waspada, 0), n: rows.length };
  }

  function chartTrend(H, mode) {
    const W = 760, Hh = 220, L = 46, B = 26, T = 10, n = H.hari.length; if (!n) return '';
    let cum = 0, cumP = 0;
    const pts = H.hari.map(t => { const d = H.perDay[t]; if (mode === 'kumulatif') { if (d) { cum += d.vol; cumP += d.pagu; } return { t, v: cum, p: cumP, has: !!d }; } return { t, v: d ? d.vol : 0, p: d ? d.pagu : 0, has: !!d }; });
    const max = Math.max.apply(null, pts.map(p => Math.max(p.v, p.p)).concat([1])) * 1.08;
    const X = i => L + (W - L - 6) * (i + .5) / n, Y = v => T + (Hh - T - B) * (1 - v / max), bw = Math.max(2, Math.min(18, (W - L) / n - 2));
    const ticks = 4, grid = Array.from({ length: ticks + 1 }, (_, i) => max / 1.08 * i / ticks);
    let s = '<svg class="air-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Tren volume air ' + mode + ' dibanding pagu">';
    grid.forEach(g => { s += '<line x1="' + L + '" x2="' + (W - 4) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" class="gl"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4) + '" class="ax" text-anchor="end">' + fNum(g) + '</text>'; });
    const step = Math.max(1, Math.ceil(n / 10));
    pts.forEach((p, i) => {
      const over = mode === 'harian' && p.has && p.v > p.p;
      if (mode === 'harian' && p.has) s += '<rect x="' + (X(i) - bw / 2) + '" y="' + Y(p.v) + '" width="' + bw + '" height="' + Math.max(0, Y(0) - Y(p.v)) + '" rx="' + Math.min(4, bw / 2) + '" fill="' + (over ? RED : WATER) + '"/>';
      if (i % step === 0) s += '<text x="' + X(i) + '" y="' + (Hh - 8) + '" class="ax" text-anchor="middle">' + (+p.t.slice(8)) + (p.t.slice(8) === '01' || i === 0 ? ' ' + BULAN[+p.t.slice(5, 7) - 1] : '') + '</text>';
    });
    const line = (key, cls) => { const xs = pts.map((p, i) => p.has || mode === 'kumulatif' ? X(i) + ',' + Y(p[key]) : null); let d = '', on = false; xs.forEach(x => { if (!x) { on = false; return; } d += (on ? 'L' : 'M') + x; on = true; }); return '<path d="' + d + '" class="' + cls + '"/>'; };
    if (mode === 'kumulatif') s += line('v', 'ln-vol');
    s += line('p', 'ln-pagu');
    pts.forEach((p, i) => { s += '<rect class="hit" x="' + (X(i) - (W - L) / n / 2) + '" y="' + T + '" width="' + (W - L) / n + '" height="' + (Hh - T - B) + '" data-tip="<b>' + fTgl(p.t) + '</b><br>' + (p.has || mode === 'kumulatif' ? 'Volume ' + (mode === 'kumulatif' ? 'kumulatif ' : '') + fM3(rnd(p.v), 1) + '<br>Pagu ' + fM3(rnd(p.p), 0) + (p.p ? ' · ' + pct(p.v / p.p) : '') : 'Belum ada data') + '"/>'; });
    return s + '</svg>';
  }
  function chartWeeks(weeks) {
    if (!weeks.length) return '<p class="cap">Belum ada data.</p>';
    const max = Math.max.apply(null, weeks.map(w => w.v).concat([1]));
    return '<div class="hbars">' + weeks.map(w => '<div class="hb" data-tip="<b>Minggu ' + fTgl(w.t) + '</b><br>' + fM3(rnd(w.v), 1) + '"><span class="hb-l">' + fTgl(w.t).replace(/ \d{4}$/, '') + '</span><span class="hb-t"><i style="width:' + Math.max(2, w.v / max * 100) + '%;background:' + WATER + '"></i></span><b class="num">' + fNum(w.v) + '</b></div>').join('') + '</div>';
  }
  function heatmap(rows, H, wfs) {
    const map = {}; rows.forEach(r => { map[r[A.wf] + '|' + r[A.tgl]] = r; });
    const bin = p => HM_BINS.find(b => p <= b[0] / 100 + 1e-9) || HM_BINS[HM_BINS.length - 1];
    const cell = (w, t) => {
      const r = map[w + '|' + t]; if (!r) return '<td class="hm-na" data-tip="' + esc(w) + '<br>' + fTgl(t) + ': belum ada data"></td>';
      const p = r[A.pagu] ? r[A.vol] / r[A.pagu] : 0, b = r[A.vol] <= 0 ? HM_BINS[0] : bin(p);
      return '<td style="background:' + b[1] + '"' + (p > .5 || p > 1 ? ' class="dk"' : '') + ' data-tip="<b>' + esc(w) + '</b><br>' + fTgl(t) + '<br>' + fM3(r[A.vol], 1) + ' · ' + pct(p) + ' pagu">' + (p > 1 ? '!' : '') + '</td>';
    };
    return '<div class="hm-scroll"><table class="hm"><thead><tr><th></th>' + H.hari.map(t => '<th>' + (+t.slice(8)) + '</th>').join('') + '</tr></thead><tbody>' +
      wfs.map(w => '<tr><th>' + esc(wfPendek(w.k)) + '</th>' + H.hari.map(t => cell(w.k, t)).join('') + '</tr>').join('') + '</tbody></table></div>' +
      '<div class="hm-leg">' + HM_BINS.map(b => '<span><i style="background:' + b[1] + '"></i>' + (b === HM_BINS[0] ? '0 m³' : b[2]) + '</span>').join('') + '<span><i class="na"></i>Tanpa data</span></div>';
  }
  function sorotan(H) {
    const out = [], p = H.per.filter(x => x.n);
    if (!p.length) return out;
    out.push(['drop', 'blue', '<b>' + esc(p[0].wf) + '</b> pemakai terbesar: ' + fM3(p[0].vol) + ' (' + pct(H.tot ? p[0].vol / H.tot : 0) + ' dari total).']);
    const hi = p.slice().sort((a, b) => (b.vol / (b.pagu || 1)) - (a.vol / (a.pagu || 1)))[0];
    out.push([hi.vol > hi.pagu ? 'alert' : 'trend', hi.vol > hi.pagu ? 'red' : 'orange', 'Serapan pagu tertinggi: <b>' + esc(hi.wf) + '</b> ' + pct(hi.pagu ? hi.vol / hi.pagu : 0) + '.']);
    if (H.over) out.push(['alert', 'red', '<b>' + H.over + '</b> kejadian over pagu harian · cek ' + esc(p.filter(x => x.over).sort((a, b) => b.over - a.over).slice(0, 2).map(x => x.wf + ' (' + x.over + '×)').join(', ')) + '.']);
    const nol = p.filter(x => x.nol >= Math.max(3, x.n * .5));
    if (nol.length) out.push(['clock', 'navy', esc(nol.map(x => x.wf).join(', ')) + ' tercatat <b>0 m³</b> pada sebagian besar hari (' + nol.map(x => x.nol + '/' + x.n).join(', ') + '). Pastikan memang tidak dipakai atau meter berfungsi.']);
    if (H.puncak.t) out.push(['trend', 'purple', 'Puncak harian ' + fM3(H.puncak.v) + ' pada ' + fTgl(H.puncak.t) + '.']);
    return out;
  }

  async function hist() {
    if (!V.dari) { V.sampai = todayWIB(); V.dari = V.sampai.slice(0, 8) + '01'; }
    const wfsAll = Air.wfAll();
    const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    shell('air',
      '<section class="card fbar" aria-label="Filter Historical Air"><div class="filters" id="airF">' + periodField(V.dari, V.sampai) +

      '<label class="field"><span>Waterfill</span><select class="in" name="wf">' + opt('', 'Semua waterfill', !V.wf) + wfsAll.map(w => opt(w.k, w.k, V.wf === w.k)).join('') + '</select></label>' +
      '<div class="field fb-keep"><span>&nbsp;</span>' + (App.rc === 'ADM' ? '<button type="button" class="btn btn-sec" id="airP" title="Samakan pagu data satu tanggal dengan pagu Master">' + ic('flag', 's16') + ' Koreksi pagu</button> ' : '') +
      '<button type="button" class="btn btn-sec" id="airX">' + ic('download', 's16') + ' Unduh Excel</button></div>' +
      '</div></section><div id="airBody" class="stack"><div class="card"><div class="sk" style="height:180px"></div></div></div>');
    setDeskSub('Pemakaian air waterfill harian dibanding pagu · data sejak ' + fTgl('2026-08-01'));
    const f = $('#airF');
    f.addEventListener('change', e => {
      const n = e.target.name; if (!n) return;
      V[n] = e.target.value; V.lim = 30;
      if (n === 'wf') draw(); else { clearTimeout(V.lt); V.lt = setTimeout(load, 0); } // dari & sampai berubah bersamaan → muat sekali
    });
    $('#airX').onclick = ekspor;
    if ($('#airP')) $('#airP').onclick = () => koreksiPagu(V.sampai);
    load();
  }
  /** V1.4 (Admin): pagu tiap baris disalin saat input; sheet ini menyamakan pagu satu tanggal dengan Master (atau angka yang diketik). */
  async function koreksiPagu(tgl0) {
    const el = openSheet('<h2 class="h-sm">' + ic('flag', 's16') + ' Koreksi pagu air per tanggal</h2>' +
      '<p class="b-md muted" style="margin:4px 0 12px">Pagu disalin ke setiap data saat diinput, jadi perubahan Master tidak mengubah data lama. Pilih tanggal, periksa, lalu terapkan.</p>' +
      '<label class="field"><span>Tanggal</span><input class="in" type="date" id="apT" value="' + esc(tgl0 || todayWIB()) + '" max="' + todayWIB() + '"></label><div id="apB" style="margin-top:12px"></div>', { label: 'Koreksi pagu air' });
    const t = el.querySelector('#apT'), box = el.querySelector('#apB');
    const muat = async () => {
      box.innerHTML = '<div class="sk" style="height:120px"></div>';
      try {
        const r = await api('air.pagu', { tanggal: t.value, dry: true });
        // V1.4.1: waterfill yang tidak diinput pada tanggal itu bisa diisi susulan (salin data sebelumnya / bacaan meter)
        const sus = r.belumInput.length ? '<div class="ap-sus"><p class="b-md" style="margin:14px 0 6px"><b>Data yang terlewat</b> · isi susulan dari data hari sebelumnya (estimasi) atau dari bacaan meter.</p>' +
          r.belumInput.map(w => '<div class="row between wrap" style="gap:8px;margin:6px 0"><span>' + esc(w) + '</span><button type="button" class="btn btn-sm btn-sec" data-sus="' + esc(w) + '">' + ic('plus', 's16') + ' Isi susulan</button></div>').join('') + '<div id="apS"></div></div>' : '';
        if (!r.items.length) { box.innerHTML = '<div class="banner info">' + ic('alert') + '<span>Belum ada data air pada ' + fTgl(t.value) + '.</span></div>' + sus; return; }
        box.innerHTML = '<div class="tbl-wrap"><table class="tbl air-tbl"><thead><tr><th>Waterfill</th><th class="r">Volume</th><th class="r">Pagu tersimpan</th><th class="r">Pagu baru (m³)</th></tr></thead><tbody>' +
          r.items.map(x => '<tr><td><b>' + esc(x.wf) + '</b></td><td class="r num">' + fNum(x.volume, 1) + '</td><td class="r num">' + fNum(x.lama) + '</td><td class="r"><input class="in num ap-in" inputmode="decimal" data-wf="' + esc(x.wf) + '" value="' + x.baru + '" style="width:100px;text-align:right"></td></tr>').join('') +
          '<tr class="tot"><td><b>Total</b></td><td></td><td class="r num"><b>' + fNum(r.totalLama) + '</b></td><td class="r num"><b id="apTot">' + fNum(r.totalBaru) + '</b></td></tr></tbody></table></div>' +
          '<p class="cap" style="margin:8px 0">Pagu Master saat ini: <b>' + fNum(r.totalMaster) + ' m³</b> untuk ' + Air.wf().length + ' waterfill aktif.' +
          (r.belumInput.length ? ' <b>Belum ada data: ' + esc(r.belumInput.join(', ')) + '</b> — pagunya tidak ikut terhitung sampai HM-nya diinput.' : '') + '</p>' +
          '<div id="apE"></div><button class="btn btn-primary btn-block" id="apGo">Terapkan pagu baru</button>' + sus;
        const sum = () => { let v = 0; box.querySelectorAll('.ap-in').forEach(i => { v += parseFloat(String(i.value).replace(',', '.')) || 0; }); box.querySelector('#apTot').textContent = fNum(Math.round(v * 100) / 100); };
        box.querySelectorAll('.ap-in').forEach(i => i.addEventListener('input', sum));
        box.querySelector('#apGo').onclick = async () => {
          const pagu = {}; box.querySelectorAll('.ap-in').forEach(i => { pagu[i.dataset.wf] = parseFloat(String(i.value).replace(',', '.')); });
          const b = box.querySelector('#apGo'); b.disabled = true;
          try {
            const x = await api('air.pagu', { tanggal: t.value, pagu });
            closeSheet(); toast('Pagu ' + fTgl(t.value) + ': ' + fNum(x.totalLama) + ' → ' + fNum(x.totalBaru) + ' m³ (' + x.diubah + ' data).');
            Object.keys(Air.cache).forEach(k => delete Air.cache[k]); load(true);
          } catch (ex) { b.disabled = false; box.querySelector('#apE').innerHTML = '<div class="ferr">' + esc(ex.fields ? Object.values(ex.fields).join(' ') : ex.message) + '</div>'; }
        };
      } catch (ex) { box.innerHTML = '<div class="ferr">' + esc(ex.message) + '</div>'; }
    };
    box.addEventListener('click', async e => {
      const bs = e.target.closest('[data-sus]'), bg = e.target.closest('[data-sgo]'), out = box.querySelector('#apS');
      if (bs && out) {
        const wf = bs.dataset.sus; out.innerHTML = '<div class="sk" style="height:90px;margin-top:8px"></div>';
        try {
          const x = await api('air.salin', { tanggal: t.value, wf, dry: true });
          out.innerHTML = '<div class="card ap-sus-card" style="padding:12px;margin-top:8px"><b>' + esc(wf) + ' · ' + fTgl(t.value) + '</b>' +
            '<p class="cap" style="margin:6px 0">Data sebelumnya (' + fTgl(x.sumber.tgl) + '): HM ' + fNum(x.sumber.hmAwal, 2) + ' → ' + fNum(x.sumber.hmAkhir, 2) + ' = <b>' + fNum(x.sumber.volume, 1) + ' m³</b>, pagu ' + fNum(x.sumber.pagu) + ' m³.</p>' +
            x.peringatan.map(p => '<div class="banner warn" style="margin:6px 0">' + ic('alert') + '<span>' + esc(p) + '</span></div>').join('') +
            '<div class="row wrap" style="gap:8px;margin-top:8px"><button type="button" class="btn btn-primary btn-sm" data-sgo="salin" data-wf="' + esc(wf) + '">Salin hari sebelumnya · ' + fNum(x.baru.volume, 1) + ' m³</button>' +
            (x.meter ? '<button type="button" class="btn btn-sec btn-sm" data-sgo="meter" data-wf="' + esc(wf) + '">Pakai bacaan meter · ' + fNum(x.meter.volume, 1) + ' m³</button>' : '') + '</div>' +
            '<p class="cap" style="margin:8px 0 0">Data susulan diberi catatan dan tercatat di Audit Log (AIR_SUSULAN); bisa diubah atau dibatalkan lewat Historical Air.</p></div>';
        } catch (ex) { out.innerHTML = '<div class="ferr">' + esc(ex.message) + '</div>'; }
      }
      if (bg) {
        bg.disabled = true;
        try {
          const x = await api('air.salin', { tanggal: t.value, wf: bg.dataset.wf, mode: bg.dataset.sgo });
          toast(x.wf + ' ' + fTgl(x.tanggal) + ' diisi: ' + fNum(x.baru.volume, 1) + ' m³, pagu ' + fNum(x.baru.pagu) + ' m³.');
          Object.keys(Air.cache).forEach(k => delete Air.cache[k]); load(true); muat();
        } catch (ex) { bg.disabled = false; const o = box.querySelector('#apS'); if (o) o.insertAdjacentHTML('beforeend', '<div class="ferr">' + esc(ex.message) + '</div>'); }
      }
    });
    t.addEventListener('change', muat); muat();
  }
  async function load(force) {
    const k = V.dari + '|' + V.sampai, c = Air.cache[k];
    if (c && c.rows && !force) draw(c);
    try { const d = await Air.list(V.dari, V.sampai, force); if (App.route === 'air') draw(d); }
    catch (e) {
      if (App.route !== 'air') return;
      if (e.code === 'NET') draw(Air.offlineData(V.dari, V.sampai));
      else $('#airBody').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(e.message) + '</span></div>';
    }
  }
  function draw(d) {
    const body = $('#airBody'); if (!body) return;
    d = d || Air.cache[V.dari + '|' + V.sampai]; if (!d) return;
    V.last = d;
    const wfs = Air.wfAll().filter(w => !V.wf || w.k === V.wf);
    const rows = d.rows.filter(r => !V.wf || r[A.wf] === V.wf);
    const H = hitung(rows, d.dari || V.dari, d.sampai || V.sampai, wfs);
    const kpi = (icn, col, lab, val, sub) => '<div class="kpi-air"><span class="lab">' + tile(icn, col, 'soft', 'sm') + lab + '</span><b class="num">' + val + '</b><span class="cap">' + sub + '</span></div>';
    const avg = H.hariData.length ? H.tot / H.hariData.length : 0;
    const note = (d.offline ? '<div class="banner warn">' + ic('wifioff') + '<span>Offline — menampilkan data air yang tersimpan di perangkat (maks. 45 hari terakhir).</span></div>' : '') +
      (d.awal && V.dari < d.awal ? '<div class="banner info">' + ic('clock') + '<span>Data air tersedia mulai ' + fTgl(d.awal) + '.</span></div>' : '');
    if (!rows.length) { body.innerHTML = note + '<div class="card"><div class="empty">' + ic('drop') + '<h3>Belum ada data air</h3><p class="b-md">Tidak ada catatan penggunaan air pada ' + fTgl(V.dari) + ' – ' + fTgl(V.sampai) + (V.wf ? ' untuk ' + esc(V.wf) : '') + '.</p></div></div>'; return; }
    const sr = H.pagu ? H.tot / H.pagu : 0;
    const recs = rows.slice().sort((a, b) => a[A.tgl] < b[A.tgl] ? 1 : a[A.tgl] > b[A.tgl] ? -1 : a[A.wf] < b[A.wf] ? -1 : 1);
    body.innerHTML = note +
      '<section class="kpi-air-row">' +
      kpi('drop', 'blue', 'Total volume', fM3(H.tot), H.hariData.length + ' hari data · ' + H.n + ' catatan') +
      kpi('flag', 'navy', 'Total pagu', fM3(H.pagu), 'akumulasi pagu harian') +
      kpi('dash', sr > 1 ? 'red' : sr >= ambang() / 100 ? 'orange' : 'green', 'Serapan pagu', pct(sr), sr > 1 ? '<b class="up-bad">Melebihi pagu</b>' : 'volume ÷ pagu') +
      kpi('trend', 'purple', 'Rata-rata harian', fM3(avg), 'semua waterfill terpilih') +
      kpi('chart', 'orange', 'Puncak harian', fM3(H.puncak.v), H.puncak.t ? fTgl(H.puncak.t) : '—') +
      kpi('alert', H.over ? 'red' : 'green', 'Over pagu', fNum(H.over) + '×', (H.waspada ? H.waspada + '× waspada · ' : '') + H.nol + '× tanpa pemakaian') +
      '</section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Tren volume vs pagu</h2><div class="seg sm" role="group" aria-label="Mode tren">' + ['harian', 'kumulatif'].map(m => '<button type="button" data-mode="' + m + '" aria-pressed="' + (V.mode === m) + '">' + (m === 'harian' ? 'Harian' : 'Kumulatif') + '</button>').join('') + '</div></div>' +
      '<div class="air-leg">' + (V.mode === 'harian' ? '<span><i style="background:' + WATER + '"></i>Volume harian</span><span><i style="background:' + RED + '"></i>Melebihi pagu</span>' : '<span><i class="ln" style="background:' + WATER + '"></i>Volume kumulatif</span>') + '<span><i class="ln dash"></i>Batas pagu' + (V.mode === 'kumulatif' ? ' kumulatif' : '') + '</span></div>' +
      '<div class="air-chart">' + chartTrend(H, V.mode) + '</div></section>' +
      '<section class="charts2 eq"><article class="card"><div class="card-h"><h2 class="t-md">Per waterfill</h2><span class="cap">Urut volume</span></div>' +
      '<div class="tbl-wrap"><table class="tbl air-tbl"><thead><tr><th>Waterfill</th><th class="r">Volume</th><th class="r">Pagu</th><th>Serapan</th><th class="r">Rata²/hari</th><th class="r">Over</th></tr></thead><tbody>' +
      H.per.map(p => { const s = p.pagu ? p.vol / p.pagu : 0, st = airStatus(p.vol, p.pagu, ambang()); return '<tr><td><b>' + esc(p.wf) + '</b>' + (p.nol ? '<br><span class="cap">' + p.nol + '× 0 m³</span>' : '') + '</td><td class="r num">' + fNum(p.vol, 1) + '</td><td class="r num">' + fNum(p.pagu) + '</td><td><div class="sr-bar"><i style="width:' + Math.min(100, s * 100) + '%;background:' + (st.k === 'OVER' ? RED : st.k === 'WASPADA' ? '#C26A00' : WATER) + '"></i></div><span class="num cap">' + pct(s) + '</span></td><td class="r num">' + fNum(p.n ? p.vol / p.n : 0, 1) + '</td><td class="r num">' + (p.over ? '<span class="pill p-err">' + p.over + '</span>' : '0') + '</td></tr>'; }).join('') +
      '<tr class="tot"><td><b>Total</b></td><td class="r num"><b>' + fNum(H.tot, 1) + '</b></td><td class="r num"><b>' + fNum(H.pagu) + '</b></td><td><span class="num cap"><b>' + pct(sr) + '</b></span></td><td class="r num">' + fNum(avg, 1) + '</td><td class="r num">' + H.over + '</td></tr>' +
      '</tbody></table></div></article>' +
      '<article class="card"><div class="card-h"><h2 class="t-md">Sorotan</h2><span class="cap">Otomatis dari data</span></div><div class="ilist">' +
      sorotan(H).map(x => '<div class="it" style="cursor:default">' + tile(x[0], x[1], 'soft', 'md') + '<span class="tx b-md">' + x[2] + '</span></div>').join('') + '</div>' +
      '<h3 class="l-md" style="margin:16px 0 8px">Volume mingguan (m³)</h3>' + chartWeeks(H.weeks) + '</article></section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Heat Map % pagu harian</h2><span class="cap">Baris = waterfill · kolom = tanggal</span></div>' + heatmap(rows, H, wfs) + '</section>' +
      '<section class="card"><div class="card-h"><h2 class="t-md">Data penggunaan air</h2><span class="cap">' + recs.length + ' catatan</span></div><div class="stack sm" id="airRecs">' +
      recs.slice(0, V.lim).map(r => { const st = airStatus(r[A.vol], r[A.pagu], ambang()); return '<div class="air-rec"><div class="ar-m"><b>' + fTgl(r[A.tgl]) + ' · ' + esc(r[A.wf]) + '</b><span class="cap num">HM ' + fNum(r[A.hm1], 2) + ' → ' + fNum(r[A.hm2], 2) + ' · ' + (String(r[A.user]).indexOf('impor') === 0 ? 'impor Excel' : esc(nameOf(r[A.user]))) + (r[A.u] && r[A.u] > (r[A.ts] || 0) + 60000 ? ' · diubah' : '') + '</span>' + (r[A.cat] ? '<span class="cap ar-cat">' + esc(r[A.cat]) + '</span>' : '') + '</div>' +
        '<div class="ar-v"><b class="num">' + fM3(r[A.vol], 2) + '</b><span class="pill ' + st.cls + '">' + (st.k === 'NOL' ? '0 m³' : pct(st.p)) + '</span></div>' +
        (canEdit(r) && !String(r[A.user]).startsWith('impor') || App.rc === 'ADM' ? '<div class="ar-a"><button type="button" class="btn btn-sm btn-sec" data-ed="' + esc(r[A.id]) + '">' + ic('pencil', 's16') + ' Ubah</button><button type="button" class="btn btn-sm btn-ghost" data-cx="' + esc(r[A.id]) + '">Batalkan</button></div>' : '') + '</div>'; }).join('') + '</div>' +
      (recs.length > V.lim ? '<button class="btn btn-sm btn-ghost btn-block" id="airMore" style="margin-top:8px">Tampilkan ' + Math.min(30, recs.length - V.lim) + ' lagi</button>' : '') + '</section>';
    body.onclick = e => {
      const m = e.target.closest('[data-mode]'); if (m) { V.mode = m.dataset.mode; draw(); return; }
      if (e.target.closest('#airMore')) { V.lim += 30; draw(); return; }
      const ed = e.target.closest('[data-ed]'), cx = e.target.closest('[data-cx]');
      if (ed) ubah(d.rows.find(r => r[A.id] === ed.dataset.ed));
      if (cx) batal(d.rows.find(r => r[A.id] === cx.dataset.cx));
    };
  }
  function ubah(r) {
    if (!r) return;
    const el = openSheet('<h2 class="h-sm">Ubah data air</h2><p class="b-md muted" style="margin:4px 0 12px">' + esc(r[A.wf]) + ' · ' + fTgl(r[A.tgl]) + ' · pagu ' + fNum(r[A.pagu]) + ' m³</p><form id="aeF" class="stack sm" novalidate>' +
      '<div class="grid2 tight"><label class="field"><span>HM awal</span><input class="in num" name="hmAwal" inputmode="decimal" value="' + esc(r[A.hm1]) + '"></label><label class="field"><span>HM akhir</span><input class="in num" name="hmAkhir" inputmode="decimal" value="' + esc(r[A.hm2]) + '"></label></div>' +
      '<p class="cap" id="aeVol"></p><label class="field"><span>Catatan</span><input class="in" name="catatan" maxlength="200" value="' + esc(r[A.cat] || '') + '"></label><div id="aeErr"></div>' +
      '<button class="btn btn-primary btn-block">Simpan perubahan</button></form>', { label: 'Ubah data air' });
    const f = el.querySelector('#aeF');
    const vol = () => { const a = parseFloat(f.hmAwal.value.replace(',', '.')), b = parseFloat(f.hmAkhir.value.replace(',', '.')); el.querySelector('#aeVol').innerHTML = isFinite(a) && isFinite(b) ? (b >= a ? 'Volume baru: <b class="num">' + fM3(rnd(b - a), 2) + '</b> · ' + pct(r[A.pagu] ? (b - a) / r[A.pagu] : 0) + ' pagu' : '<b style="color:#C62828">HM akhir lebih kecil dari HM awal</b>') : ''; };
    vol(); f.oninput = vol;
    f.onsubmit = async e => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true;
      try { await api('air.update', { id: r[A.id], hmAwal: f.hmAwal.value.replace(',', '.'), hmAkhir: f.hmAkhir.value.replace(',', '.'), catatan: f.catatan.value.trim() }); closeSheet(); toast('Data air diperbarui.', 'ok'); Air.cache = {}; LS.del(Air.lsKey()); load(true); }
      catch (x) { b.disabled = false; el.querySelector('#aeErr').innerHTML = '<div class="banner err">' + ic('alert') + '<span>' + esc(x.fields ? Object.values(x.fields).join(' ') : x.message) + '</span></div>'; }
    };
  }
  function batal(r) {
    if (!r) return;
    const el = openSheet('<h2 class="h-sm">Batalkan data air?</h2><p class="b-md muted" style="margin:4px 0 12px">' + esc(r[A.wf]) + ' · ' + fTgl(r[A.tgl]) + ' · ' + fM3(r[A.vol], 2) + '. Data tidak dihapus, hanya ditandai dibatalkan dan bisa diinput ulang.</p>' +
      '<label class="field"><span>Alasan <b class="req">*</b></span><input class="in" id="cxA" maxlength="120" placeholder="mis. salah tanggal / salah baca meter"></label><div id="cxE"></div>' +
      '<div class="grid2" style="margin-top:12px"><button class="btn btn-sec" data-a="no">Kembali</button><button class="btn btn-danger" data-a="ok">Batalkan data</button></div>', { label: 'Batalkan data air' });
    el.onclick = async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'no') { closeSheet(); return; }
      const al = el.querySelector('#cxA').value.trim(); if (al.length < 3) { el.querySelector('#cxE').innerHTML = '<div class="ferr">Tuliskan alasan pembatalan.</div>'; return; }
      a.disabled = true;
      try { await api('air.update', { id: r[A.id], batal: true, alasan: al }); closeSheet(); toast('Data air dibatalkan.', 'ok'); Air.cache = {}; LS.del(Air.lsKey()); load(true); }
      catch (x) { a.disabled = false; el.querySelector('#cxE').innerHTML = '<div class="ferr">' + esc(x.message) + '</div>'; }
    };
  }
  async function ekspor() {
    const d = V.last; if (!d || !d.rows.length) { toast('Tidak ada data untuk diekspor.', 'warn'); return; }
    const rows = d.rows.filter(r => !V.wf || r[A.wf] === V.wf);
    const data = rows.map(r => { const st = airStatus(r[A.vol], r[A.pagu], ambang()); return { 'Tanggal': r[A.tgl], 'Waterfill': r[A.wf], 'HM Awal': r[A.hm1], 'HM Akhir': r[A.hm2], 'Volume (m³)': r[A.vol], 'Pagu (m³)': r[A.pagu], '% Pagu': r[A.pagu] ? Math.round(r[A.vol] / r[A.pagu] * 1000) / 10 : 0, 'Status': st.k === 'NOL' ? 'TIDAK ADA PEMAKAIAN' : st.k === 'OVER' ? 'OVER PAGU' : st.k, 'Catatan': r[A.cat] || '', 'Diinput oleh': nameOf(r[A.user]), 'ID': r[A.id] }; });
    const H = hitung(rows, d.dari, d.sampai, Air.wfAll().filter(w => !V.wf || w.k === V.wf));
    const per = H.per.map(p => ({ 'Waterfill': p.wf, 'Volume (m³)': rnd(p.vol), 'Pagu (m³)': p.pagu, 'Serapan (%)': p.pagu ? Math.round(p.vol / p.pagu * 1000) / 10 : 0, 'Hari data': p.n, 'Over pagu (hari)': p.over, 'Tanpa pemakaian (hari)': p.nol, 'Puncak (m³)': p.max, 'Tgl puncak': p.maxT }));
    const name = 'Penggunaan_Air_' + d.dari + '_sd_' + d.sampai;
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Data Harian');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(per), 'Per Waterfill');
      XLSX.writeFile(wb, name + '.xlsx');
    } catch (e) {
      const keys = Object.keys(data[0]);
      const csv = '﻿' + [keys.join(';')].concat(data.map(o => keys.map(k => '"' + String(o[k]).replace(/"/g, '""') + '"').join(';'))).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = name + '.csv'; a.click();
    }
  }

  // ------------------------------------------------------------ ringkasan Dashboard
  async function dashSection(el, dari, sampai) {
    if (!el) return;
    let d;
    try { d = await Air.list(dari, sampai); } catch (e) { d = e.code === 'NET' ? Air.offlineData(dari, sampai) : null; if (!d) { el.innerHTML = '<p class="cap">Data air belum bisa dimuat: ' + esc(e.message) + '</p>'; return; } }
    if (!el.isConnected) return;
    const wfs = Air.wfAll(), H = hitung(d.rows, d.dari || dari, d.sampai || sampai, wfs), sr = H.pagu ? H.tot / H.pagu : 0;
    if (!d.rows.length) { el.innerHTML = '<p class="cap" style="margin:0">Belum ada data penggunaan air pada ' + fTgl(dari) + ' – ' + fTgl(sampai) + '.</p>'; return; }
    const max = Math.max.apply(null, H.per.map(p => Math.max(p.vol, p.pagu)).concat([1]));
    el.innerHTML = '<div class="kpi-air-row mini">' +
      '<div class="kpi-air"><span class="lab">Total volume</span><b class="num">' + fM3(H.tot) + '</b><span class="cap">' + H.hariData.length + ' hari data</span></div>' +
      '<div class="kpi-air"><span class="lab">Serapan pagu</span><b class="num"' + (sr > 1 ? ' style="color:' + RED + '"' : '') + '>' + pct(sr) + '</b><span class="cap">dari ' + fM3(H.pagu) + '</span></div>' +
      '<div class="kpi-air"><span class="lab">Rata-rata harian</span><b class="num">' + fM3(H.hariData.length ? H.tot / H.hariData.length : 0) + '</b><span class="cap">puncak ' + fM3(H.puncak.v) + '</span></div>' +
      '<div class="kpi-air"><span class="lab">Over pagu</span><b class="num"' + (H.over ? ' style="color:' + RED + '"' : '') + '>' + H.over + '×</b><span class="cap">' + H.nol + '× tanpa pemakaian</span></div></div>' +
      '<div class="air-leg"><span><i style="background:' + WATER + '"></i>Volume</span><span><i style="background:' + RED + '"></i>Melebihi pagu</span><span><i class="ln dash"></i>Batas pagu</span></div>' +
      '<div class="air-chart sm">' + chartTrend(H, 'harian') + '</div>' +
      '<div class="hbars wf">' + H.per.map(p => { const s = p.pagu ? p.vol / p.pagu : 0; return '<div class="hb" data-tip="<b>' + esc(p.wf) + '</b><br>' + fM3(rnd(p.vol), 1) + ' dari pagu ' + fM3(p.pagu) + ' (' + pct(s) + ')"><span class="hb-l">' + esc(wfPendek(p.wf)) + '</span><span class="hb-t"><i style="width:' + Math.max(1, p.vol / max * 100) + '%;background:' + (s > 1 ? RED : WATER) + '"></i><u style="left:' + Math.min(100, p.pagu / max * 100) + '%"></u></span><b class="num">' + pct(s) + '</b></div>'; }).join('') + '</div>' +
      '<p class="cap" style="margin:8px 0 0"><span style="display:inline-block;width:3px;height:12px;background:' + NAVY + ';vertical-align:-2px;margin-right:6px"></span>Garis navy = batas pagu periode. Persentase = serapan pagu.</p>';
  }

  async function queue() {
    const l = await AirBox.list();
    if (!l.length) { toast('Antrean air kosong — semua sudah terkirim.', 'ok'); return; }
    const el = openSheet('<h2 class="h-sm" style="margin-bottom:12px">Antrean penggunaan air</h2><div class="stack sm">' + l.map(it =>
      '<div class="sub"><div class="row between"><b>' + fTgl(it.payload.tanggal) + ' · ' + it.payload.items.length + ' waterfill</b>' + (it.status === 'error' ? '<span class="pill p-err">Gagal</span>' : '<span class="pill p-warn">Menunggu kirim</span>') + '</div>' +
      '<div class="b-md muted">' + esc(it.payload.items.map(x => wfPendek(x.wf) + ' ' + fNum(rnd(x.hmAkhir - x.hmAwal), 2) + ' m³').join(' · ')) + (it.user && it.user !== me() ? ' · milik ' + esc(it.user) + ' (dikirim saat ' + esc(it.user) + ' masuk)' : '') + '</div>' +
      (it.err ? '<div class="ferr">' + esc(it.err) + '</div>' : '') +
      (it.status === 'error' ? '<div class="row end"><button class="btn btn-sm btn-danger" data-drop="' + it.k + '">Hapus</button></div>' : '') + '</div>').join('') + '</div>' +
      '<button class="btn btn-primary btn-block" style="margin-top:16px" data-retry>' + ic('upload') + ' Kirim sekarang</button>', { label: 'Antrean air' });
    el.onclick = async e => {
      const drop = e.target.closest('[data-drop]');
      if (e.target.closest('[data-retry]')) { closeSheet(); AirBox.kick(); }
      if (drop && await confirmSheet('Hapus dari antrean?', 'Data air ini tidak akan dikirim.', 'Hapus', true)) { await AirBox.save((await AirBox.list()).filter(x => x.k !== drop.dataset.drop)); queue(); }
    };
  }

  window.Air = Air; window.AirBox = AirBox;
  window.AirUI = { input, hist, dashSection, queue, reset() { V.dari = ''; V.wf = ''; } };
  if (document.readyState !== 'loading') AirBox.kick(); else document.addEventListener('DOMContentLoaded', () => AirBox.kick());
})();
