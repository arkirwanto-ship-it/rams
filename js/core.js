/* RAMS — core.js: utilitas, ikon, API client, cache (localStorage + IndexedDB), toast, sheet. */
'use strict';

// Indeks kolom baris dataset (sama dengan backend Laporan.gs)
const DS = { id: 0, tgl: 1, shift: 2, gl: 3, kat: 4, min: 5, max: 6, unit: 7, menit: 8, foto: 9, st: 10, ts: 11, u: 12, ket: 13, kj: 14, lok: 15 }; // lok: lokasi lain (V1.1)
const KM_MAX = 78;
// Breakdown unit (Historical BD) — sama dengan backend Config.gs
const BD_JENIS = 'Unit Breakdown';
const BD_STATUS = { RFU: 'Sudah normal (RFU)', BD: 'Masih BD' };
// Indeks kolom baris Historical BD (sama dengan backend Bd.gs)
const BD = { idk: 0, lap: 1, tgl: 2, shift: 3, gl: 4, unit: 5, komp: 6, mulai: 7, selesai: 8, menit: 9, uraian: 10, tindakan: 11, st: 12, min: 13, max: 14, ts: 15, a: 16, b: 17, lok: 18, tsel: 19, tmul: 20, ready: 21, jamLap: 22, lapBd: 23 }; // a/b: mulai/selesai (ms, b=0 → masih berjalan)

// ---------------------------------------------------------------- utilitas
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function fTgl(s) { if (!s) return '-'; const p = String(s).split('-'); return p.length < 3 ? s : (p[2] + ' ' + BULAN[+p[1] - 1] + ' ' + p[0]); }
function fWaktu(ms) {
  if (!ms) return '-';
  const d = new Date(ms + 7 * 3600e3); // tampilkan WIB
  return String(d.getUTCDate()).padStart(2, '0') + ' ' + BULAN[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' +
    String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
}
function sta(m) { m = Number(m) || 0; return Math.floor(m / 1000) + '+' + String(m % 1000).padStart(3, '0'); }
function staR(a, b) { return a === b ? sta(a) : sta(a) + ' – ' + sta(b); }
function kmList(a, b) { const k0 = Math.floor(a / 1000), k1 = a === b ? k0 : Math.floor((b - 1) / 1000); const o = []; for (let k = k0; k <= Math.min(k1, KM_MAX); k++) o.push(k); return o; }
function fMenit(m) { m = Number(m) || 0; if (!m) return '0 mnt'; const h = Math.floor(m / 60), r = m % 60; return h ? (h + ' j' + (r ? ' ' + r + ' mnt' : '')) : (m + ' mnt'); }
function fNum(n, d) { return Number(n || 0).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d || 0 }); }
function uuid() { return (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })); }
function todayWIB(offset) { const d = new Date(Date.now() + (window.CLOCK_OFF || 0) + 7 * 3600e3 + (offset || 0) * 86400e3); return d.toISOString().slice(0, 10); }
function debounce(fn, ms) { let t; return function () { clearTimeout(t); const a = arguments; t = setTimeout(() => fn.apply(null, a), ms); }; }
function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }
function kjParse(s) { const o = {}; String(s || '').split('|').filter(Boolean).forEach(p => { const i = p.lastIndexOf(':'); const k = i > 0 ? p.slice(0, i) : p; o[k] = (o[k] || 0) + (i > 0 ? Number(p.slice(i + 1)) || 0 : 0); }); return o; }
function kjNames(s) { return Object.keys(kjParse(s)).join(', '); }

// ---------------------------------------------------------------- ikon (Lucide, stroke 2)
const ICONS = {
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="8" y="2" rx="1"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  dash: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  table: '<path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="m2 2 20 20"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3h12v6"/><rect width="12" height="8" x="6" y="14" rx="1"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  chevd: '<path d="m6 9 6 6 6-6"/>', chevr: '<path d="m9 18 6-6-6-6"/>', chevl: '<path d="m15 18-6-6 6-6"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  wifioff: '<path d="M12 20h.01"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 12.86a10 10 0 0 1 5.17-2.69"/><path d="m2 2 20 20"/>',
  upload: '<path d="M12 13v8"/><path d="M4 14.9A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.24"/><path d="m8 17 4-4 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  key: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  smartphone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>',
  bell: '<path d="M10.27 21a2 2 0 0 0 3.46 0"/><path d="M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33"/>',
  grade: '<path d="M2 20h20"/><path d="M5 20V9l7-5 7 5v11"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
  waves: '<path d="M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M2 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  plusc: '<circle cx="12" cy="12" r="10"/><path d="M12 8v8"/><path d="M8 12h8"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  map: '<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3Z"/><path d="M9 3v15M15 6v15"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7l10-5Z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  server: '<rect x="2" y="3" width="20" height="8" rx="2"/><rect x="2" y="13" width="20" height="8" rx="2"/><path d="M6 7h.01M6 17h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  gravel: '<path d="M2 20h20"/><path d="M4 20 9.5 9l3 5 2-3L20 20"/><circle cx="7" cy="16.5" r=".6"/><circle cx="12" cy="17" r=".6"/><circle cx="16" cy="16.5" r=".6"/>',
  flag: '<path d="M4 22V4"/><path d="M4 4h12l-2 4 2 4H4"/>',
  drop: '<path d="M12 2.7s6 6.6 6 11.3a6 6 0 0 1-12 0c0-4.7 6-11.3 6-11.3Z"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'
};
function ic(name, cls) { return '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; }
// Ikon ubin (V1.0): warna navy|blue|orange|red|green|purple, varian solid|soft, ukuran sm(32)|md(40)|lg(48)|xl(56)
function tile(name, color, variant, size) { return '<span class="tile t-' + (color || 'navy') + ' ' + (variant || 'solid') + ' sz-' + (size || 'md') + '" aria-hidden="true">' + ic(name) + '</span>'; }
// Ikon & warna per kategori aktivitas (sama urutannya dengan warna grafik)
const CAT_STYLE = { 'Grading & Compacting': ['grade', 'blue'], 'Resheeting Gravel': ['trend', 'orange'], 'Drainase & Bundwall': ['waves', 'purple'], 'General': ['plusc', 'green'], 'Laporan BD': ['wrench', 'red'] };
function catTile(kat, variant, size) { const c = CAT_STYLE[kat] || ['clipboard', 'navy']; return tile(c[0], c[1], variant || 'soft', size || 'md'); }
// Grafik garis kecil (sparkline) — satu seri, tanpa sumbu
function spark(vals, color) {
  if (!vals || vals.length < 2) return '<svg class="spark" viewBox="0 0 200 40" aria-hidden="true"></svg>';
  const max = Math.max.apply(null, vals), min = Math.min.apply(null, vals), r = max - min || 1;
  const pts = vals.map((v, i) => (i * 200 / (vals.length - 1)).toFixed(1) + ',' + (36 - (v - min) / r * 32).toFixed(1)).join(' ');
  return '<svg class="spark" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
}
// Catatan waktu respons server (untuk kartu Status sinkron)
const Perf = {
  list() { return LS.get('perf', []); },
  push(ms) { const l = this.list(); l.push(Math.round(ms)); LS.set('perf', l.slice(-20)); if (window.onPerf) window.onPerf(); }
};

// ---------------------------------------------------------------- penyimpanan lokal
const LS = {
  get(k, d) { try { const v = localStorage.getItem('rams:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rams:' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('rams:' + k); } catch (e) { /* abaikan */ } }
};
// IndexedDB key-value (dataset besar, antrean kirim, foto)
const IDB = (() => {
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('rams', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => { const t = d.transaction('kv', mode); const st = t.objectStore('kv'); const req = fn(st); t.oncomplete = () => res(req ? req.result : undefined); t.onerror = () => rej(t.error); });
  }
  return {
    get: k => tx('readonly', s => s.get(k)).catch(() => undefined),
    set: (k, v) => tx('readwrite', s => { s.put(v, k); return null; }).catch(() => false),
    del: k => tx('readwrite', s => { s.delete(k); }).catch(() => false),
    clear: () => tx('readwrite', s => { s.clear(); }).catch(() => false)
  };
})();

// ---------------------------------------------------------------- sesi
const Session = {
  // V1.2: saat offline, sesi yang sudah lewat masa berlakunya tetap dipakai (input masuk antrean);
  // begitu online, server menolak token lama → layar masuk, lalu antrean dikirim atas nama pengguna yang sama.
  get() { const s = LS.get('sess'); if (!s) return null; if (s.exp > Date.now()) return s; return navigator.onLine === false ? Object.assign({}, s, { stale: true }) : null; },
  raw() { return LS.get('sess'); },
  set(s) { LS.set('sess', { token: s.token, exp: s.exp, user: s.user, mustChange: !!s.mustChange }); },
  clear() { LS.del('sess'); }
};

// ---------------------------------------------------------------- API client
// POST text/plain (tanpa preflight CORS). Baca identik digabung (in-flight dedupe).
const _inflight = {};
let onSessionExpired = () => { };
async function api(action, data, opt) {
  opt = opt || {};
  const isRead = /^(boot|km\.|lap\.mine|lap\.detail|foto\.get|ds\.|rekap\.|admin\.(users\.list|audit|secret\.status))/.test(action);
  const key = isRead ? action + '|' + JSON.stringify(data || {}) : null;
  if (key && _inflight[key]) return _inflight[key];
  const p = (async () => {
    if (!window.GAS_URL || /XXXX/.test(window.GAS_URL)) throw Object.assign(new Error('GAS_URL belum diisi di js/config.js'), { code: 'CONFIG' });
    const s = Session.get();
    const t0 = performance.now();
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), opt.timeout || 30000);
    let res;
    try {
      res = await fetch(window.GAS_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, data: data || {}, token: s && s.token }), signal: ctrl.signal, redirect: 'follow'
      });
    } catch (e) {
      throw Object.assign(new Error(navigator.onLine ? 'Tidak dapat menghubungi server. Coba lagi.' : 'Tidak ada sinyal internet.'), { code: 'NET' });
    } finally { clearTimeout(to); }
    let j;
    try { j = await res.json(); } catch (e) { throw Object.assign(new Error('Respons server tidak valid (' + res.status + ').'), { code: 'NET' }); }
    if (!j.ok) {
      const err = Object.assign(new Error(j.msg || 'Gagal.'), { code: j.code, fields: j.fields });
      if (j.code === 'SESI') onSessionExpired(err);
      throw err;
    }
    if (j.data && j.data.serverNow) window.CLOCK_OFF = j.data.serverNow - Date.now();
    if (action !== 'foto.upload' && action !== 'foto.get') Perf.push(performance.now() - t0);
    return j.data;
  })();
  if (key) { _inflight[key] = p; p.then(() => delete _inflight[key], () => delete _inflight[key]); }
  return p;
}

// ---------------------------------------------------------------- toast
function toast(msg, type, ms) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  const t = document.createElement('div');
  const cls = { ok: 'p-ok', err: 'p-err', warn: 'p-warn', info: 'p-info' }[type || 'ok'];
  const icn = { ok: 'check', err: 'alert', warn: 'clock', info: 'upload' }[type || 'ok'];
  t.className = 'toast ' + cls;
  t.innerHTML = ic(icn) + '<span>' + esc(msg) + '</span>';
  box.appendChild(t);
  setTimeout(() => t.remove(), ms || (type === 'err' ? 5000 : 3000));
}

// ---------------------------------------------------------------- sheet / modal
function openSheet(html, opt) {
  opt = opt || {};
  closeSheet();
  const ov = document.createElement('div');
  ov.className = 'overlay'; ov.id = 'sheet';
  ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"' + (opt.label ? ' aria-label="' + esc(opt.label) + '"' : '') + '><div class="grab"></div>' + html + '</div>';
  ov.addEventListener('click', e => { if (e.target === ov && !opt.sticky) closeSheet(); });
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  const f = ov.querySelector('[autofocus]') || ov.querySelector('.sheet');
  if (f) { f.setAttribute('tabindex', f.getAttribute('tabindex') || '-1'); f.focus({ preventScroll: true }); }
  window._sheetEsc = e => { if (e.key === 'Escape' && !opt.sticky) closeSheet(); };
  document.addEventListener('keydown', window._sheetEsc);
  return ov.firstChild;
}
function closeSheet() {
  const s = $('#sheet'); if (s) s.remove();
  document.body.style.overflow = '';
  if (window._sheetEsc) document.removeEventListener('keydown', window._sheetEsc);
}
function confirmSheet(title, body, okLabel, danger) {
  return new Promise(res => {
    const el = openSheet('<h2 class="h-sm">' + esc(title) + '</h2><p class="b-md muted">' + body + '</p><div class="grid2" style="margin-top:16px"><button class="btn btn-sec" data-a="no">Kembali</button><button class="btn ' + (danger ? 'btn-danger-solid' : 'btn-primary') + '" data-a="yes">' + esc(okLabel || 'Ya') + '</button></div>');
    el.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; closeSheet(); res(a.dataset.a === 'yes'); });
  });
}

// ---------------------------------------------------------------- foto: kompres di perangkat
async function compressImage(file, maxSide, maxKB) {
  maxSide = maxSide || 1280; maxKB = maxKB || 600;
  const bmp = await (window.createImageBitmap ? createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null) : null) || await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  const sc = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let q = 0.78, url = c.toDataURL('image/jpeg', q);
  while (url.length * 0.75 > maxKB * 1024 && q > 0.35) { q -= 0.1; url = c.toDataURL('image/jpeg', q); }
  return url;
}
// Cache foto hasil unduhan (Cache Storage) → buka kedua kalinya instan & bisa offline
async function fotoCached(idFoto) {
  const k = 'https://rams.local/foto/' + idFoto;
  try {
    const c = await caches.open('rams-foto');
    const hit = await c.match(k);
    if (hit) return await hit.text();
    const d = await api('foto.get', { idFoto });
    await c.put(k, new Response(d.data));
    return d.data;
  } catch (e) {
    if (e.code) throw e;
    return (await api('foto.get', { idFoto })).data;
  }
}


// ---------------------------------------------------------------- peran (V1.0 build 2)
// GL Group Leader · UH Unit Head · SH Section Head (dulu Peninjau) · ADM Admin
const LAP_BD = 'Laporan BD'; // laporan breakdown tanpa aktivitas maintenance (sama dengan backend Config.gs)
const CAN = {
  input: rc => rc === 'GL' || rc === 'UH',
  ds: rc => rc === 'UH' || rc === 'SH' || rc === 'ADM'
};
function isLapBd(r) { return r && r[DS.kat] === LAP_BD; }

// ---------------------------------------------------------------- zona jalan & denah rute
// Zona sesuai keputusan pemilik proyek (10 Des 2026). STA dalam meter.
const ZONES = [
  { a: 0, b: 700, k: 'SHR' }, { a: 700, b: 27000, k: 'UHR' }, { a: 27000, b: 36000, k: 'SHR' },
  { a: 36000, b: 48000, k: 'UHR' }, { a: 48000, b: 78000, k: 'LNR' }
];
const ZONE_STYLE = { UHR: { bg: '#1B365D', fg: '#FFFFFF' }, SHR: { bg: '#4F84CC', fg: '#FFFFFF' }, LNR: { bg: '#A9C4EA', fg: '#13263F' } };
// Titik acuan dari peta Tuhup–CHPP Hauling Road (posisi STA perkiraan, dibaca dari label patok peta)
const LANDMARKS = [
  { m: 0, l: 'Tuhup Port' }, { m: 36000, l: 'AKT' }, { m: 46000, l: 'Haju Junction' }, { m: 53500, l: 'Beriwit Bridge' },
  { m: 61500, l: 'River A Bridge' }, { m: 65500, l: 'Babao Bridge' }, { m: 75000, l: 'Lampunut Bridge' }, { m: 78000, l: 'CHPP' }
];
function zoneOf(m) { m = +m; for (const z of ZONES) if (m >= z.a && m < z.b) return z.k; return m >= 78000 ? 'LNR' : ''; }
function zonesIn(a, b) { b = b == null ? a : b; const lo = Math.min(a, b), hi = Math.max(a, b); return Array.from(new Set(ZONES.filter(z => z.a <= hi && z.b > lo).map(z => z.k))); }
function zonePill(a, b) { return zonesIn(+a, b == null ? +a : +b).map(z => { const c = ZONE_STYLE[z]; return '<span class="zpill" style="background:' + c.bg + ';color:' + c.fg + '">' + z + '</span>'; }).join(' '); }
/** Denah rute skematis Km 0–78. opt: { mark: [staMin, staMax], counts: [79], onKm: true } */
function routeMap(opt) {
  opt = opt || {};
  const W = opt.compact ? 520 : 1000, H = opt.compact ? 62 : 118, X = m => 12 + (W - 24) * m / 78000, y0 = opt.compact ? 22 : 46, th = opt.compact ? 22 : 18, fs = opt.compact ? 12 : 10;
  let s = '<svg class="routemap" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Denah rute Km 0 sampai 78 dengan zona SHR, UHR, LNR">';
  ZONES.forEach(z => {
    const c = ZONE_STYLE[z.k], x1 = X(z.a), x2 = X(z.b), w = x2 - x1;
    s += '<rect x="' + x1.toFixed(1) + '" y="' + y0 + '" width="' + Math.max(1, w - 2).toFixed(1) + '" height="' + th + '" rx="3" fill="' + c.bg + '"><title>' + z.k + ' · STA ' + sta(z.a) + ' – ' + sta(z.b) + '</title></rect>';
    if (w > 30) s += '<text x="' + (x1 + w / 2).toFixed(1) + '" y="' + (y0 + th / 2 + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="' + c.fg + '">' + z.k + '</text>';
  });
  // batas zona
  // label batas zona (0+700 terlalu dekat Km 0, cukup di denah penuh)
  (opt.compact ? [27000, 36000, 48000] : [700, 27000, 36000, 48000]).forEach(m => { s += '<text x="' + X(m).toFixed(1) + '" y="' + (y0 - 6) + '" text-anchor="' + (m === 700 ? 'start' : 'middle') + '" font-size="' + fs + '" fill="#4A5866" class="num">' + (m === 700 ? '0+700' : opt.compact ? m / 1000 : 'Km ' + m / 1000) + '</text>'; });
  if (!opt.compact) s += '<text x="' + X(0) + '" y="' + (y0 - 18) + '" font-size="10" fill="#4A5866">Km 0</text>';
  else s += '<text x="' + X(0) + '" y="' + (y0 - 6) + '" font-size="' + fs + '" fill="#4A5866">Km 0</text>';
  s += '<text x="' + X(78000) + '" y="' + (y0 - 6) + '" text-anchor="end" font-size="' + fs + '" fill="#4A5866">' + (opt.compact ? '78' : 'Km 78') + '</text>';
  if (!opt.compact) {
    LANDMARKS.forEach((p, i) => {
      const x = X(p.m), up = i % 2 === 0, ty = y0 + th + (up ? 22 : 40);
      s += '<line x1="' + x.toFixed(1) + '" y1="' + (y0 + th) + '" x2="' + x.toFixed(1) + '" y2="' + (ty - 10) + '" stroke="#8A97A6" stroke-width="1"/>' +
        '<circle cx="' + x.toFixed(1) + '" cy="' + (y0 + th + 1) + '" r="3" fill="#13263F"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + ty + '" text-anchor="' + (i === 0 ? 'start' : i === LANDMARKS.length - 1 ? 'end' : 'middle') + '" font-size="10.5" fill="#13263F">' + p.l + '</text>';
    });
  }
  if (opt.mark) {
    const a = X(Math.min(opt.mark[0], opt.mark[1])), b = X(Math.max(opt.mark[0], opt.mark[1]));
    s += '<rect x="' + (a - 2).toFixed(1) + '" y="' + (y0 - 4) + '" width="' + Math.max(5, b - a + 4).toFixed(1) + '" height="' + (th + 8) + '" rx="3" fill="rgba(194,106,0,.18)" stroke="#C26A00" stroke-width="' + (opt.compact ? 2.5 : 3) + '"/>';
  }
  if (opt.onKm) for (let k = 0; k <= 78; k++) s += '<rect class="rm-hit" data-km="' + k + '" x="' + X(k * 1000).toFixed(1) + '" y="' + (y0 - 4) + '" width="' + (X(1000) - X(0)).toFixed(1) + '" height="' + (th + 8) + '" fill="transparent"><title>Km ' + k + ' · ' + zoneOf(k * 1000 + 1) + '</title></rect>';
  return s + '</svg>';
}

// ---------------------------------------------------------------- isian interaktif (V1.0 build 2)
// Ditingkatkan otomatis untuk setiap .in di aplikasi:
//  - tanggal & jam: tampilan "11 Nov 2026" / "09:15" (bukan format bawaan browser yang bisa berbeda locale), ikon, klik membuka pemilih
//  - select di bilah filter: ditandai saat berisi pilihan (filter aktif)
//  - tombol periode [data-preset]: status aktif mengikuti isian tanggal
const FieldUX = {
  fmt(el) {
    const v = el.value;
    if (el.type === 'date') return v ? fTgl(v) : (el.placeholder || 'Pilih tanggal');
    if (el.type === 'time') return v ? v.slice(0, 5) : '--:--';
    return v;
  },
  wrap(el) {
    if (el.dataset.fx || !el.classList.contains('in')) return;
    el.dataset.fx = '1';
    if (el.type === 'date' || el.type === 'time') {
      const w = document.createElement('span'); w.className = 'in-wrap ' + (el.type === 'search' ? 'is-search' : 'is-picker');
      el.parentNode.insertBefore(w, el); w.appendChild(el);
      w.insertAdjacentHTML('afterbegin', ic(el.type === 'date' ? 'calendar' : el.type === 'time' ? 'clock' : 'search', 'in-ic'));
      if (el.type !== 'search') {
        const d = document.createElement('span'); d.className = 'in-disp num'; d.setAttribute('aria-hidden', 'true'); w.appendChild(d);
        el.classList.add('ov');
        const upd = () => { d.textContent = FieldUX.fmt(el); w.classList.toggle('empty', !el.value); w.classList.toggle('dis', el.disabled); };
        const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        Object.defineProperty(el, 'value', { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); upd(); } });
        el.addEventListener('input', upd); el.addEventListener('change', upd);
        w.addEventListener('click', () => { if (!el.disabled && el.showPicker) { try { el.showPicker(); } catch (e) { /* abaikan */ } } });
        upd();
      }
    }
    if (el.tagName === 'SELECT') { const upd = () => el.classList.toggle('is-set', !!el.value && !!el.closest('.filters')); el.addEventListener('change', upd); upd(); }
  },
  presets(box) { periodSync(box); },
  scan(root) { (root || document).querySelectorAll('.in:not([data-fx])').forEach(FieldUX.wrap); (root || document).querySelectorAll('.period').forEach(periodSync); }
};
// ---------------------------------------------------------------- V1.2 b2: periode Week / Bulan / Kustom
/**
 * Week acuan (sama dengan Dashboard Gravel Excel = WEEKNUM(tanggal;2)): Senin–Minggu, Week 1 = minggu yang memuat 1 Jan
 * (bisa sebagian, mis. 1–4 Jan 2026), week terakhir dipotong 31 Des (mis. Week 53 = 28–31 Des 2026).
 */
const Wk = {
  d(t) { return new Date(t + 'T00:00:00Z'); },
  s(d) { return d.toISOString().slice(0, 10); },
  off(y) { return (new Date(Date.UTC(y, 0, 1)).getUTCDay() + 6) % 7; }, // hari 1 Jan dari Senin (0..6)
  of(t) { const d = this.d(t), y = d.getUTCFullYear(), doy = Math.round((d - Date.UTC(y, 0, 1)) / 864e5); return { y, w: Math.floor((doy + this.off(y)) / 7) + 1 }; },
  range(y, w) {
    const mon = Date.UTC(y, 0, 1) - this.off(y) * 864e5 + (w - 1) * 7 * 864e5;
    return [this.s(new Date(Math.max(mon, Date.UTC(y, 0, 1)))), this.s(new Date(Math.min(mon + 6 * 864e5, Date.UTC(y, 11, 31))))];
  },
  key(y, w) { return y + '-W' + String(w).padStart(2, '0'); },
  parse(k) { const m = /^(\d{4})-W(\d{2})$/.exec(k || ''); return m ? { y: +m[1], w: +m[2] } : null; },
  label(y, w, tahun) { const r = this.range(y, w), a = this.d(r[0]), b = this.d(r[1]); return 'W' + w + (tahun ? ' ' + y : '') + ' · ' + a.getUTCDate() + (a.getUTCMonth() !== b.getUTCMonth() ? ' ' + BULAN[a.getUTCMonth()] : '') + '–' + b.getUTCDate() + ' ' + BULAN[b.getUTCMonth()]; },
  /** Daftar week terbaru dulu, sampai n week ke belakang. */
  list(n) { const out = []; let c = this.of(todayWIB()); for (let i = 0; i < n; i++) { out.push(c); const p = this.of(this.s(new Date(this.d(this.range(c.y, c.w)[0]) - 864e5))); if (p.y < 2025) break; c = p; } return out; }
};
function blnRange(ym) { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); const b = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); return [ym + '-01', b > todayWIB() ? todayWIB() : b]; }
/**
 * Pemilih periode: tombol cepat (7/30/90 hari), Week (dari–s/d), Bulan, Kustom (tanggal dari/sampai).
 * Isian tanggal dari/sampai tetap menjadi sumber nilai (nama/ID mengikuti pemanggil); Week/Bulan hanya mengisinya.
 * opt.terbaru = tambah pilihan "Terbaru" (tanpa batas tanggal; dari & sampai kosong).
 */
function periodField(dari, sampai, opt) {
  opt = opt || {};
  const nm = (k, id) => id ? ' id="' + id + '"' : ' name="' + k + '"';
  const wk = Wk.list(70), thn = Wk.of(todayWIB()).y;
  const wOpt = wk.map(x => '<option value="' + Wk.key(x.y, x.w) + '">' + Wk.label(x.y, x.w, x.y !== thn) + '</option>').join('');
  const bl = []; for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(+todayWIB().slice(0, 4), +todayWIB().slice(5, 7) - 1 - i, 1)); bl.push(d.toISOString().slice(0, 7)); }
  return '<div class="period"><div class="period-h"><span class="l-md">Periode</span><span class="cap period-sum num"></span></div>' +
    '<div class="seg seg-wrap" role="group" aria-label="Pilih periode">' + (opt.terbaru ? '<button type="button" data-pmode="terbaru">Terbaru</button>' : '') +
    [7, 30, 90].map(n => '<button type="button" data-preset="' + n + '">' + n + ' hari</button>').join('') +
    '<button type="button" data-pmode="week">Week</button><button type="button" data-pmode="bulan">Bulan</button><button type="button" data-pmode="custom" data-preset-custom>Kustom</button></div>' +
    '<div class="p-week grid2 tight" hidden><label class="field sm"><span>Dari week</span><select class="in p-w1">' + wOpt + '</select></label>' +
    '<label class="field sm"><span>S/d week</span><select class="in p-w2"><option value="">Sama (1 week)</option>' + wOpt + '</select></label></div>' +
    '<div class="p-bulan" hidden><label class="field sm"><span>Bulan</span><select class="in p-m">' + bl.map(m => '<option value="' + m + '">' + BULAN[+m.slice(5) - 1] + ' ' + m.slice(0, 4) + '</option>').join('') + '</select></label></div>' +
    '<div class="grid2 tight p-custom"' + (opt.terbaru && !dari ? ' hidden' : '') + '><label class="field sm"><span>Dari</span><input class="in" type="date"' + nm('dari', opt.idDari) + ' value="' + esc(dari) + '" max="' + todayWIB() + '"></label>' +
    '<label class="field sm"><span>Sampai</span><input class="in" type="date"' + nm('sampai', opt.idSampai) + ' value="' + esc(sampai) + '" max="' + todayWIB() + '"></label></div></div>';
}
/** Mode periode dari nilai tanggal (dipakai saat render ulang & setelah perubahan). */
function periodMode(a, b, box) {
  if (!a && !b) return 'terbaru';
  if (b === todayWIB()) for (const n of [7, 30, 90]) if (a === todayWIB(1 - n)) return 'p' + n;
  const p = box && box.dataset.pm; if (p === 'custom') return 'custom';
  const wa = a && Wk.of(a), wb = b && Wk.of(b);
  if (wa && wb && Wk.range(wa.y, wa.w)[0] === a && (Wk.range(wb.y, wb.w)[1] === b || (b === todayWIB() && Wk.range(wb.y, wb.w)[1] > b))) return p === 'bulan' && blnMatch(a, b) ? 'bulan' : 'week';
  if (blnMatch(a, b)) return 'bulan';
  return 'custom';
}
function blnMatch(a, b) { return a && b && a.slice(8) === '01' && a.slice(0, 7) === b.slice(0, 7) && blnRange(a.slice(0, 7))[1] === b; }
function periodSync(box) {
  const ds = box.querySelectorAll('.p-custom input[type=date]'); if (ds.length < 2) return;
  const a = ds[0].value, b = ds[1].value, mode = periodMode(a, b, box);
  box.querySelectorAll('[data-preset]').forEach(p => p.setAttribute('aria-pressed', mode === 'p' + p.dataset.preset));
  box.querySelectorAll('[data-pmode]').forEach(p => p.setAttribute('aria-pressed', mode === p.dataset.pmode));
  const pw = box.querySelector('.p-week'), pb = box.querySelector('.p-bulan'), pc = box.querySelector('.p-custom');
  if (pw) pw.hidden = mode !== 'week'; if (pb) pb.hidden = mode !== 'bulan'; if (pc) pc.hidden = mode !== 'custom';
  if (mode === 'week') { const wa = Wk.of(a), wb = Wk.of(b); box.querySelector('.p-w1').value = Wk.key(wa.y, wa.w); box.querySelector('.p-w2').value = wa.y === wb.y && wa.w === wb.w ? '' : Wk.key(wb.y, wb.w); }
  if (mode === 'bulan') box.querySelector('.p-m').value = a.slice(0, 7);
  const sum = box.querySelector('.period-sum');
  if (sum) {
    if (mode === 'terbaru') sum.textContent = 'aktivitas terbaru';
    else if (a && b) {
      const n = Math.round((new Date(b) - new Date(a)) / 864e5) + 1, wa = Wk.of(a), wb = Wk.of(b);
      sum.textContent = (mode === 'week' ? 'W' + wa.w + (wa.w !== wb.w || wa.y !== wb.y ? '–W' + wb.w : '') + ' · ' : mode === 'bulan' ? BULAN[+a.slice(5, 7) - 1] + ' ' + a.slice(0, 4) + ' · ' : n + ' hari · ') + fTgl(a) + ' – ' + fTgl(b);
    } else sum.textContent = '';
  }
}
/** Isi tanggal dari/sampai lalu kirim event change (sampai dulu agar data dimuat sekali). */
function periodSet(box, a, b) {
  const ds = box.querySelectorAll('.p-custom input[type=date]');
  [[1, b], [0, a]].forEach(x => { const el = ds[x[0]]; if (el.value !== x[1]) { el.value = x[1]; el.dispatchEvent(new Event('change', { bubbles: true })); } });
  periodSync(box);
}
document.addEventListener('click', e => {
  const p = e.target.closest('[data-preset],[data-pmode]'); if (!p) return;
  const box = p.closest('.period'); if (!box) return;
  const ds = box.querySelectorAll('.p-custom input[type=date]'); if (ds.length < 2) return;
  if (p.dataset.preset) { box.dataset.pm = ''; periodSet(box, todayWIB(1 - +p.dataset.preset), todayWIB()); return; }
  const m = p.dataset.pmode;
  if (m !== 'custom' && periodMode(ds[0].value, ds[1].value, box) === m) return; // sudah di mode ini: pertahankan pilihan
  box.dataset.pm = m;
  if (m === 'terbaru') { periodSet(box, '', ''); return; }
  if (m === 'week') { const c = Wk.of(todayWIB()), r = Wk.range(c.y, c.w); periodSet(box, r[0], r[1] > todayWIB() ? todayWIB() : r[1]); return; }
  if (m === 'bulan') { const r = blnRange(todayWIB().slice(0, 7)); periodSet(box, r[0], r[1]); return; }
  if (m === 'custom') { if (!ds[0].value) periodSet(box, todayWIB(-29), todayWIB()); periodSync(box); try { ds[0].showPicker(); } catch (x) { ds[0].focus(); } }
});
// pilihan week/bulan: ditangani di fase capture lalu dihentikan agar handler halaman hanya melihat perubahan tanggal
document.addEventListener('change', e => {
  const t = e.target; if (!t.classList || !(t.classList.contains('p-w1') || t.classList.contains('p-w2') || t.classList.contains('p-m'))) return;
  e.stopPropagation();
  const box = t.closest('.period');
  if (t.classList.contains('p-m')) { box.dataset.pm = 'bulan'; const r = blnRange(t.value); periodSet(box, r[0], r[1]); return; }
  box.dataset.pm = 'week';
  let a = Wk.parse(box.querySelector('.p-w1').value), b = Wk.parse(box.querySelector('.p-w2').value) || a;
  if (Wk.key(b.y, b.w) < Wk.key(a.y, a.w)) { const x = a; a = b; b = x; }
  const ra = Wk.range(a.y, a.w), rb = Wk.range(b.y, b.w);
  periodSet(box, ra[0], rb[1] > todayWIB() ? todayWIB() : rb[1]);
}, true);
document.addEventListener('change', e => { const box = e.target.closest && e.target.closest('.period'); if (box) setTimeout(() => periodSync(box), 0); });
if (window.MutationObserver) new MutationObserver(debounce(() => FieldUX.scan(), 0)).observe(document.documentElement, { childList: true, subtree: true });


// ---------------------------------------------------------------- V1.1: BD berjalan, lokasi lain, isian jam
/** BD masih berjalan: jam selesai kosong (ditutup lewat "Unit ready"). */
function bdLive(r) { return !r[BD.selesai] && r[BD.st] === 'BD' && r[BD.a] > 0 && !r[BD.b]; }
/** Durasi BD dalam menit; untuk BD berjalan dihitung sampai sekarang. */
function bdMenit(r) { return bdLive(r) ? Math.max(0, Math.round((Date.now() + (window.CLOCK_OFF || 0) - r[BD.a]) / 60000)) : r[BD.menit]; }
function fJamTgl(ms) { const d = new Date(ms + 7 * 3600e3); return d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()] + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); }
/** Teks lokasi laporan: lokasi lain (bila diisi) atau STA. */
function lokasiLap(r) { return r[DS.lok] ? r[DS.lok] : 'STA ' + staR(r[DS.min], r[DS.max]); }
function lokasiBd(r) { return r[BD.lok] ? r[BD.lok] : 'STA ' + staR(r[BD.min], r[BD.max]); }
const LOKASI_SARAN = ['Workshop', 'Camp Haju', 'Port Tuhup', 'CHPP', 'Pit', 'Area parkir unit'];
/** Isian jam ketik manual: "0730" → "07:30", keypad angka di HP. */
function jamIn(attrs, val) { return '<input class="in num jam" type="text" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="JJ:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" ' + attrs + ' value="' + esc(val || '') + '">'; }
function fmtJam(v, final) {
  let d = String(v || '').replace(/\D/g, '').slice(0, 4);
  if (d.length === 1 && +d > 2) d = '0' + d;               // "7" → "07"
  if (d.length >= 2 && +d.slice(0, 2) > 23) d = '0' + d.slice(0, 3); // "730" diketik → 07:30
  if (final) { if (d.length === 1) d = '0' + d + '00'; else if (d.length === 2) d += '00'; else if (d.length === 3) d = '0' + d; }
  const out = d.length > 2 ? d.slice(0, 2) + ':' + d.slice(2) : d;
  return final && !/^([01]\d|2[0-3]):[0-5]\d$/.test(out) ? (d ? out : '') : out;
}
document.addEventListener('input', e => { const t = e.target; if (!t.classList || !t.classList.contains('jam')) return; const v = fmtJam(t.value); if (v !== t.value) t.value = v; }, true);
document.addEventListener('blur', e => { const t = e.target; if (!t.classList || !t.classList.contains('jam')) return; const v = fmtJam(t.value, true); if (v !== t.value) { t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); } }, true);
function jamValid(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(v || ''); }


// ---------------------------------------------------------------- V1.2
// Jam shift (keputusan 12 Des 2026) — dipakai untuk mengisi otomatis kendala BD di laporan harian
const SHIFT_JAM = { 'Shift 1': ['06:00', '18:00'], 'Shift 2': ['18:00', '06:00'] };
// V1.2 b2: laporan shift yang melewati tengah malam bertanggal SHIFT MULAI → jam sebelum akhir shift = hari berikutnya
function tglPlus(t, n) { const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function tglJamShift(tgl, shift, jam) { const j = SHIFT_JAM[shift]; return j && j[1] < j[0] && jamValid(jam) && jam < j[1] ? tglPlus(tgl, 1) : tgl; }
function shiftMalamNow() { const h = new Date(Date.now() + 7 * 3600e3).getUTCHours(); return h < 6; }
// Status penggunaan air (sama dengan file Excel sumber): OVER PAGU > 100%, WASPADA ≥ ambang, NORMAL; 0 m³ = tanpa pemakaian
function airStatus(vol, pagu, ambang) {
  const p = pagu > 0 ? vol / pagu : 0, a = (ambang || 80) / 100;
  if (!(vol > 0)) return { k: 'NOL', l: 'Tanpa pemakaian', cls: 'p-lock', p: 0 };
  if (p > 1) return { k: 'OVER', l: 'Over pagu', cls: 'p-err', p: p };
  if (p >= a) return { k: 'WASPADA', l: 'Waspada', cls: 'p-warn', p: p };
  return { k: 'NORMAL', l: 'Normal', cls: 'p-ok', p: p };
}
const AIR = { id: 0, tgl: 1, wf: 2, hm1: 3, hm2: 4, vol: 5, pagu: 6, user: 7, ts: 8, u: 9, cat: 10 };
function wfPendek(wf) { return String(wf).replace(/^Waterfill\s*/i, ''); }
function fM3(v, d) { return fNum(v, d == null ? (Math.abs(v) >= 100 ? 0 : 1) : d) + ' m³'; }
