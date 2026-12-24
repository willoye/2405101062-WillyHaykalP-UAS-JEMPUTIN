/* ==========================================================
   JEMPUTIN - script.js (versi UAS: PHP + MySQL)
   Satu file JavaScript untuk semua halaman.
   Setiap halaman memiliki <body data-page="..."> dan fungsi
   inisialisasinya ada di objek PAGES di bagian bawah.

   Data akun, pesanan, tarif, dan chat disimpan di MySQL dan
   diakses lewat api/*.php. localStorage hanya dipakai untuk
   menyimpan draf pesanan. Pembayaran, telepon, balasan chat,
   dan tugas otomatis pengemudi masih SIMULASI.
   ========================================================== */
(() => {
  'use strict';

  /* ==================== KONSTANTA ==================== */
  const KEY = { draft: 'jmp_draft' };
  const ST = {
    CARI: 'Mencari pengemudi', JEMPUT: 'Pengemudi menuju lokasi', JALAN: 'Dalam perjalanan',
    SELESAI: 'Selesai', BATAL: 'Dibatalkan'
  };
  const ACTIVE = [ST.CARI, ST.JEMPUT, ST.JALAN];

  // Contoh lokasi (koordinat contoh untuk demo peta)
  const PLACES = [
    { id: 'kost', nama: 'Kost Mawar', alamat: 'Jl. Melati No. 12', lat: -7.7830, lng: 110.3670 },
    { id: 'kampus', nama: 'Kampus Universitas', alamat: 'Jl. Pendidikan No. 1', lat: -7.7713, lng: 110.3775 },
    { id: 'stasiun', nama: 'Stasiun Kota', alamat: 'Jl. Stasiun No. 5', lat: -7.7893, lng: 110.3636 },
    { id: 'mall', nama: 'Mall Central', alamat: 'Jl. Raya Utama No. 20', lat: -7.7829, lng: 110.4009 },
    { id: 'rs', nama: 'Rumah Sakit Umum', alamat: 'Jl. Kesehatan No. 8', lat: -7.7600, lng: 110.3700 },
    { id: 'terminal', nama: 'Terminal Bus', alamat: 'Jl. Terminal No. 3', lat: -7.8100, lng: 110.3900 },
    { id: 'pasar', nama: 'Pasar Raya', alamat: 'Jl. Pasar No. 15', lat: -7.7990, lng: 110.3600 },
    { id: 'perpus', nama: 'Perpustakaan Kota', alamat: 'Jl. Literasi No. 7', lat: -7.7750, lng: 110.3850 },
    { id: 'taman', nama: 'Taman Kota', alamat: 'Jl. Taman No. 2', lat: -7.7900, lng: 110.3800 }
  ];

  const PAYMENTS = ['Tunai', 'E-Wallet (simulasi)', 'Transfer Bank (simulasi)'];

  /* ==================== UTILITAS ==================== */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rupiah = n => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const pad = n => String(n).padStart(2, '0');
  const fmtDate = iso => {
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  const isToday = iso => new Date(iso).toDateString() === new Date().toDateString();
  const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const go = url => location.href = url;
  const goReplace = url => location.replace(url);

  /* ==================== MODAL & TOAST ==================== */
  function openModal(html, opts = {}) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal' + (opts.left ? ' left' : '') + '">' + html + '</div>';
    document.body.appendChild(bg);
    bg.addEventListener('click', e => { if (e.target === bg && !opts.sticky) closeModal(bg); });
    return bg;
  }
  function closeModal(bg) { if (bg && bg.parentNode) bg.parentNode.removeChild(bg); }

  // dialog({icon, tone, title, text, buttons:[{label, cls, onClick}]})
  function dialog(o) {
    const btns = (o.buttons || []).map((b, i) => '<button type="button" class="btn ' + (b.cls || '') + '" data-i="' + i + '">' + esc(b.label) + '</button>').join('');
    const bg = openModal(
      (o.icon ? '<div class="m-ic ' + (o.tone || '') + '">' + o.icon + '</div>' : '') +
      '<h3>' + esc(o.title) + '</h3><p>' + (o.text || '') + '</p>' +
      '<div class="btns">' + btns + '</div>', { sticky: o.sticky });
    $$('button[data-i]', bg).forEach(btn => btn.addEventListener('click', () => {
      const b = o.buttons[+btn.dataset.i];
      const keep = b.onClick ? b.onClick(bg) === false : false;
      if (!keep) closeModal(bg);
    }));
    return bg;
  }
  function loadingDialog(text) {
    return openModal('<div class="spin"></div><h3>' + esc(text) + '</h3><p>Mohon tunggu sebentar...</p>', { sticky: true });
  }
  function confirmDialog(title, text, yes, onYes, noLabel) {
    return dialog({
      icon: '?', title, text,
      buttons: [{ label: noLabel || 'Tidak', cls: 'o' }, { label: yes || 'Ya', onClick: () => { onYes(); } }]
    });
  }
  function toast(msg, tone) {
    const old = $('.toast'); if (old) old.remove();
    const t = document.createElement('div');
    t.className = 'toast ' + (tone || '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  }
  function modalForm(title, fieldsHtml, submitLabel, onSubmit) {
    const bg = openModal('<h3>' + esc(title) + '</h3><form id="mf" novalidate>' + fieldsHtml +
      '<div class="alert err" id="mfErr" hidden></div><div class="btns"><button type="button" class="btn o" id="mfCancel">Batal</button>' +
      '<button type="submit" class="btn">' + esc(submitLabel) + '</button></div></form>', { left: true, sticky: true });
    $('#mfCancel', bg).addEventListener('click', () => closeModal(bg));
    $('#mf', bg).addEventListener('submit', async e => {
      e.preventDefault();
      const data = {};
      new FormData(e.target).forEach((v, k) => { data[k] = String(v).trim(); });
      const err = await onSubmit(data);
      if (err) { const a = $('#mfErr', bg); a.textContent = err; a.hidden = false; } else closeModal(bg);
    });
    return bg;
  }

  /* ==================== DATA LAYER (API PHP + MySQL) ====================
     sync() mengambil data terbaru dari server ke dalam cache, lalu fungsi
     getter membaca cache tersebut. Semua perubahan data lewat api().       */
  const cache = { me: null, users: [], orders: [], tarif: {}, available: { motor: 0, mobil: 0 }, demo: false };
  let seq = 0, applied = 0;

  async function request(path, options) {
    let res, json;
    try {
      res = await fetch('api/' + path, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, options));
      json = await res.json();
    } catch (e) {
      throw new Error('Server tidak dapat dihubungi. Jalankan lewat Apache (XAMPP), bukan Live Server.');
    }
    if (!json.ok) {
      const err = new Error(json.error || 'Permintaan gagal.');
      err.status = res.status; err.field = json.field;
      throw err;
    }
    return json;
  }
  const api = (path, data) => request(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'jemputin' }, body: JSON.stringify(data || {})
  });
  async function sync() {
    const n = ++seq;
    const data = await request('state.php');
    if (n > applied) { applied = n; Object.assign(cache, data); } // abaikan jawaban yang sudah usang
  }
  // kirim perubahan lalu ambil data terbaru; menampilkan pesan jika gagal
  async function act(path, data) {
    try { const r = await api(path, data); await sync(); return r; }
    catch (e) {
      if (e.status === 401) { goReplace('login.html'); return null; }
      toast(e.message, 'err');
      try { await sync(); } catch (x) { /* abaikan */ }
      return null;
    }
  }
  // pembaruan berkala tanpa permintaan yang menumpuk
  function poll(fn, ms) {
    let timer, stopped = false;
    const run = async () => {
      try { await sync(); if (stopped) return; if (!me()) { goReplace('login.html'); return; } await fn(); }
      catch (e) { toast(e.message, 'err'); }
      if (!stopped) timer = setTimeout(run, ms);
    };
    timer = setTimeout(run, ms);
    return () => { stopped = true; clearTimeout(timer); };
  }

  const getUsers = () => cache.users;
  const getOrders = () => cache.orders;
  const getTarif = () => cache.tarif;
  const getOrder = id => getOrders().find(o => o.id === id) || null;
  const userById = id => getUsers().find(u => u.id === id) || null;

  function distanceKm(a, b) {
    const R = 6371, rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    const km = 2 * R * Math.asin(Math.sqrt(h)) * 1.3; // faktor 1.3 = perkiraan jalan berkelok
    return Math.max(1, Math.round(km * 10) / 10);
  }
  function calcFare(service, km) {
    const t = getTarif()[service];
    return Math.round((t.dasar + t.perKm * km) / 500) * 500;
  }
  const activeOrderOf = uid => getOrders().filter(o => o.userId === uid && ACTIVE.includes(o.status)).pop() || null;
  const driverRating = d => Number(d.rating || 5).toFixed(1);
  const placeByText = txt => {
    const t = String(txt || '').trim().toLowerCase();
    if (!t) return null;
    return PLACES.find(p => p.nama.toLowerCase() === t) || PLACES.find(p => (p.nama + ' ' + p.alamat).toLowerCase().includes(t)) || null;
  };
  function getDraft() {
    const d = load(KEY.draft, null) || {};
    return Object.assign({ pickup: PLACES[0], dest: null, service: 'motor', jadwal: 'Sekarang', payment: PAYMENTS[0] }, d);
  }
  const setDraft = d => save(KEY.draft, d);
  const badgeCls = s => ({ [ST.SELESAI]: '', [ST.BATAL]: 'rd', [ST.JALAN]: 'y', [ST.JEMPUT]: 'y', [ST.CARI]: 'bl' }[s] || 'gr');

  /* ==================== SESI & HAK AKSES ==================== */
  // Sesi login disimpan server ($_SESSION PHP) dan dikenali lewat cookie.
  const me = () => (cache.me ? userById(cache.me) : null);
  const homeOf = role => role === 'admin' ? 'admin.html' : role === 'pengemudi' ? 'driver.html' : 'index.html';
  async function logout() { try { await api('auth.php?action=logout'); } catch (e) { /* abaikan */ } goReplace('login.html'); }
  // guard: hanya peran dalam daftar yang boleh membuka halaman (server tetap memeriksa ulang)
  function guard(roles) {
    const u = me();
    if (!u) { goReplace('login.html'); return null; }
    if (!roles.includes(u.role)) { goReplace(homeOf(u.role)); return null; }
    return u;
  }

  /* ==================== NAVIGASI BAWAH ==================== */
  const ICON = {
    home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.4l4 2.4-.8 1.3L11 13V7z"/></svg>',
    user: '<svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-8 2.2-8 5v3h16v-3c0-2.8-3.6-5-8-5z"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M4 5h16v3H4zm0 5.5h16v3H4zm0 5.5h16v3H4z"/></svg>',
    // ikon garis (stroke) untuk motor, mobil, chat, telepon
    motor: '<svg class="co" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M6 36q0-8 8-8h8l3 8z" fill="#2563eb"/><rect x="20" y="33" width="15" height="3.4" rx="1.7" fill="#1d4ed8"/><path d="M31 36l3.2-15h4.3l-3.4 15z" fill="#2563eb"/><rect x="31" y="17.500" width="10" height="3.600" rx="1.800" fill="#1e293b"/><circle cx="41" cy="24" r="2.200" fill="#fde047"/><path d="M22 18l8 3" stroke="#60a5fa" stroke-width="4" stroke-linecap="round"/><path d="M13 27q-1-7 3-11 4-3 8-1l-1 12z" fill="#60a5fa"/><path d="M15 27l8 4 6 3" stroke="#1e3a8a" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="19" cy="9" r="5.500" fill="#1e3a8a"/><path d="M20 7.500h5.500a1 1 0 0 1 0 4H21z" fill="#bfdbfe"/><circle cx="11" cy="39" r="5" fill="#1e293b"/><circle cx="11" cy="39" r="2" fill="#cbd5e1"/><circle cx="38" cy="39" r="5" fill="#1e293b"/><circle cx="38" cy="39" r="2" fill="#cbd5e1"/></svg>',
    mobil: '<svg class="co" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M4 33v-6q0-3.500 3.500-4.500l6-1.500 5-6.500q1.200-1.500 3-1.500h11q2 0 3.200 1.600l4.300 6.400 2.500.8q3.500 1 3.500 4.700v6.500q0 2-2 2H6q-2 0-2-2z" fill="#2563eb"/><path d="M17 21.500l4-6h6.500v6z" fill="#bfdbfe"/><path d="M30 21.500v-6h2.500l4.200 6z" fill="#bfdbfe"/><rect x="42" y="25.500" width="3.500" height="3.500" rx="1.700" fill="#fde047"/><circle cx="14" cy="35" r="5.500" fill="#1e293b"/><circle cx="14" cy="35" r="2.200" fill="#cbd5e1"/><circle cx="36" cy="35" r="5.500" fill="#1e293b"/><circle cx="36" cy="35" r="2.200" fill="#cbd5e1"/></svg>',
    chat: '<svg class="ln" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
    phone: '<svg class="ln" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>'
  };
  const svcIcon = svc => svc === 'mobil' ? ICON.mobil : ICON.motor;
  // pin lokasi berwarna untuk marker Leaflet
  const pinSvg = c => '<svg viewBox="0 0 24 30" width="34" height="42" xmlns="http://www.w3.org/2000/svg"><path d="M12 1.5a8.5 8.5 0 0 0-8.5 8.5c0 6.2 8.5 18 8.5 18s8.5-11.800 8.5-18A8.5 8.5 0 0 0 12 1.500z" fill="' + c + '" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="3.2" fill="#fff"/></svg>';
  const pinIcon = c => L.divIcon({ html: pinSvg(c), className: 'jmp-pin', iconSize: [34, 42], iconAnchor: [17, 40] });
  function renderNav(active) {
    const u = me(); const el = $('#nav'); if (!u || !el) return;
    const items = u.role === 'pengemudi'
      ? [['driver', 'driver.html', 'Pesanan', ICON.list], ['profil', 'profil.html', 'Profil', ICON.user]]
      : [['index', 'index.html', 'Beranda', ICON.home], ['lokasi', 'lokasi.html', 'Pesan', ICON.pin], ['riwayat', 'riwayat.html', 'Riwayat', ICON.clock], ['profil', 'profil.html', 'Profil', ICON.user]];
    el.innerHTML = items.map(i => '<a href="' + i[1] + '" class="' + (i[0] === active ? 'on' : '') + '">' + i[3] + i[2] + '</a>').join('');
  }

  /* ==================== PETA (Leaflet + fallback) ==================== */
  function fallbackMap(el, a, b) {
    const lats = PLACES.map(p => p.lat), lngs = PLACES.map(p => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const X = p => 40 + (p.lng - minLng) / (maxLng - minLng || 1) * 310;
    const Y = p => 40 + (maxLat - p.lat) / (maxLat - minLat || 1) * 220;
    let route = '', marks = '';
    if (a && b) {
      const x1 = X(a), y1 = Y(a), x2 = X(b), y2 = Y(b), cx = (x1 + x2) / 2 + 30, cy = (y1 + y2) / 2 - 30;
      route = '<path d="M' + x1 + ' ' + y1 + ' Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2 + '" stroke="#1d4ed8" stroke-width="5" fill="none" stroke-linecap="round"/>';
    }
    if (a) marks += '<circle cx="' + X(a) + '" cy="' + Y(a) + '" r="9" fill="#1d4ed8" stroke="#fff" stroke-width="3"/>';
    if (b) marks += '<g transform="translate(' + (X(b) - 17) + ' ' + (Y(b) - 40) + ')">' + pinSvg('#ef4444').replace('<svg ', '<svg x="0" y="0" ') + '</g>';
    el.classList.remove('leaflet-container');
    el.innerHTML = '<svg viewBox="0 0 390 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"><rect width="390" height="300" fill="#e6efe6"/>' +
      '<rect x="20" y="20" width="110" height="70" rx="8" fill="#d3e4cf"/><rect x="250" y="190" width="120" height="80" rx="8" fill="#cfe0f2"/>' +
      '<g stroke="#fff" stroke-width="12" fill="none"><path d="M-10 120 L400 150"/><path d="M130 -10 L170 310"/><path d="M-10 240 L400 215"/><path d="M290 -10 L260 310"/></g>' +
      route + marks +
      '<text x="195" y="292" font-size="10" fill="#64748b" text-anchor="middle">Peta tidak dapat dimuat - tampilan cadangan</text></svg>';
  }
  function drawMap(el, a, b) {
    if (!el) return;
    el._tok = (el._tok || 0) + 1; const tok = el._tok;
    if (el._jmap) { try { el._jmap.remove(); } catch (e) { /* abaikan */ } el._jmap = null; }
    el.innerHTML = '';
    if (!window.L || (!a && !b)) { fallbackMap(el, a, b); return; }
    try {
      const map = L.map(el, { zoomControl: false, attributionControl: true });
      el._jmap = map;
      let loaded = false;
      const layer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
      layer.on('tileload', () => { loaded = true; });
      const pts = [];
      if (a) { L.marker([a.lat, a.lng], { icon: pinIcon('#1d4ed8'), interactive: false }).addTo(map); pts.push([a.lat, a.lng]); }
      if (b) { L.marker([b.lat, b.lng], { icon: pinIcon('#ef4444'), interactive: false }).addTo(map); pts.push([b.lat, b.lng]); }
      if (pts.length === 2) { L.polyline(pts, { color: '#1d4ed8', weight: 5 }).addTo(map); map.fitBounds(pts, { padding: [30, 30] }); }
      else map.setView(pts[0], 15);
      setTimeout(() => { try { map.invalidateSize(); } catch (e) { /* abaikan */ } }, 200);
      // jika tile peta tidak termuat (offline), pakai tampilan cadangan
      setTimeout(() => {
        if (tok === el._tok && !loaded) { try { map.remove(); } catch (e) { /* abaikan */ } el._jmap = null; fallbackMap(el, a, b); }
      }, 4500);
    } catch (e) { fallbackMap(el, a, b); }
  }

  /* ==================== HALAMAN ==================== */
  const PAGES = {};

  /* ---------- LOGIN ---------- */
  PAGES.login = () => {
    const u = me(); if (u) { goReplace(homeOf(u.role)); return; }
    const form = $('#loginForm'), alertBox = $('#alertBox');
    const showAlert = (msg, cls) => { alertBox.textContent = msg; alertBox.className = 'alert ' + cls; alertBox.hidden = false; };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const email = $('#email').value.trim().toLowerCase(), pw = $('#password').value;
      $$('.f', form).forEach(f => f.classList.remove('err'));
      alertBox.hidden = true;
      if (!email || !pw) {
        if (!email) $('#email').closest('.f').classList.add('err');
        if (!pw) $('#password').closest('.f').classList.add('err');
        showAlert('Email dan kata sandi wajib diisi.', 'err'); return;
      }
      try {
        const r = await api('auth.php?action=login', { email, password: pw });
        showAlert('Login berhasil. Mengalihkan...', 'ok');
        setTimeout(() => goReplace(homeOf(r.user.role)), 900);
      } catch (err) {
        $('#password').closest('.f').classList.add('err');
        showAlert(err.message, 'err');
      }
    });
    $$('.fill', document).forEach(b => b.addEventListener('click', () => {
      $('#email').value = b.dataset.email; $('#password').value = b.dataset.pw;
    }));
  };

  /* ---------- REGISTER ---------- */
  PAGES.register = () => {
    if (me()) { goReplace(homeOf(me().role)); return; }
    const form = $('#regForm'), roleSel = $('#role'), alertBox = $('#alertBox');
    const toggle = () => { $('#driverFields').hidden = roleSel.value !== 'pengemudi'; };
    roleSel.addEventListener('change', toggle); toggle();
    const bad = (id, msg) => { const f = $('#' + id).closest('.f'); f.classList.add('err'); $('.msg', f).textContent = msg; return false; };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      $$('.f', form).forEach(f => f.classList.remove('err'));
      alertBox.hidden = true;
      const v = id => $('#' + id).value.trim();
      const role = roleSel.value, email = v('email').toLowerCase();
      let ok = true;
      if (v('nama').length < 3) ok = bad('nama', 'Nama minimal 3 karakter.') && ok;
      if (!validEmail(email)) ok = bad('email', 'Format email tidak valid.') && ok;
      if (!/^\d{9,15}$/.test(v('hp'))) ok = bad('hp', 'Nomor HP 9-15 digit angka.') && ok;
      if ($('#password').value.length < 6) ok = bad('password', 'Kata sandi minimal 6 karakter.') && ok;
      if (role === 'pengemudi') {
        if (!v('kendaraan')) ok = bad('kendaraan', 'Isi tipe kendaraan.') && ok;
        if (!v('plat')) ok = bad('plat', 'Isi plat nomor.') && ok;
      }
      if (!ok) { alertBox.textContent = 'Periksa kembali data yang ditandai merah.'; alertBox.className = 'alert err'; alertBox.hidden = false; return; }
      try {
        await api('auth.php?action=register', { nama: v('nama'), email, hp: v('hp'), password: $('#password').value, role, jenis: $('#jenis').value, kendaraan: v('kendaraan'), plat: v('plat') });
      } catch (err) {
        if (err.field && $('#' + err.field)) bad(err.field, err.message);
        alertBox.textContent = err.message; alertBox.className = 'alert err'; alertBox.hidden = false; return;
      }
      dialog({
        icon: '✓', tone: 'ok', title: 'Registrasi Berhasil',
        text: role === 'pengemudi' ? 'Akun pengemudi Anda menunggu persetujuan admin sebelum bisa dipakai login.' : 'Akun Anda sudah dibuat. Silakan masuk.',
        sticky: true, buttons: [{ label: 'Ke Halaman Login', onClick: () => { go('login.html'); return false; } }]
      });
    });
  };

  /* ---------- BERANDA ---------- */
  PAGES.index = () => {
    const u = guard(['pelanggan']); if (!u) return;
    renderNav('index');
    $('#hello').textContent = u.nama.split(' ')[0];
    const d = getDraft();
    $('#pickupText').textContent = d.pickup.nama + ', ' + d.pickup.alamat;
    $('#destText').textContent = d.dest ? d.dest.nama : 'Mau ke mana hari ini?';
    $$('.svc-opt').forEach(b => {
      $('.big', b).innerHTML = svcIcon(b.dataset.svc);
      b.classList.toggle('on', b.dataset.svc === d.service);
      b.addEventListener('click', () => {
        d.service = b.dataset.svc; setDraft(d);
        $$('.svc-opt').forEach(x => x.classList.toggle('on', x === b));
      });
    });
    $('#promo').addEventListener('click', () => toast('Kode JEMPUT30 berlaku di perjalanan pertama (simulasi)', 'ok'));
    const act = activeOrderOf(u.id);
    if (act) {
      $('#activeBanner').innerHTML = '<a class="card" href="' + (act.status === ST.CARI ? 'mencari-driver.html' : 'perjalanan.html') + '" style="display:block;border-left:5px solid var(--b)"><b>Pesanan aktif ' + esc(act.id) + '</b><div class="sub">' + esc(act.status) + ' · ketuk untuk melihat</div></a>';
    }
    const recent = getOrders().filter(o => o.userId === u.id).slice(-2).reverse();
    $('#recent').innerHTML = recent.length ? recent.map(o =>
      '<div class="li"><div class="ic">' + svcIcon(o.service) + '</div><div class="grow"><b>' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) +
      '</b><span class="sub">' + fmtDate(o.createdAt) + ' · ' + (o.service === 'motor' ? 'Motor' : 'Mobil') + '</span></div><b>' + rupiah(o.fare) + '</b></div>').join('')
      : '<div class="empty">Belum ada perjalanan. Yuk pesan sekarang!</div>';
  };

  /* ---------- LOKASI ---------- */
  // Alamat dari titik peta: Nominatim (OpenStreetMap). Jika gagal/offline, dipakai nama cadangan + koordinat.
  async function reverseGeocode(lat, lng) {
    const fb = { nama: 'Titik di peta', alamat: lat.toFixed(5) + ', ' + lng.toFixed(5) };
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=id&lat=' + lat + '&lon=' + lng, { signal: ctl.signal });
      clearTimeout(t);
      if (!r.ok) return fb;
      const j = await r.json(), a = j.address || {};
      const nama = String(j.name || a.road || a.neighbourhood || a.suburb || a.village || fb.nama).slice(0, 60);
      const alamat = [a.road && a.road !== nama ? a.road : '', a.suburb || a.village || a.neighbourhood, a.city || a.city_district || a.town || a.county].filter(Boolean).join(', ')
        || String(j.display_name || '').split(',').slice(0, 3).join(',').trim() || fb.alamat;
      return { nama, alamat };
    } catch (e) { return fb; }
  }

  PAGES.lokasi = () => {
    const u = guard(['pelanggan']); if (!u) return;
    renderNav('lokasi');
    const d = getDraft(), pi = $('#pickupInput'), di = $('#destInput'), errBox = $('#err'), mapEl = $('#map');
    const inputs = { pickup: pi, dest: di };
    const sel = { pickup: d.pickup || null, dest: d.dest || null };
    pi.value = sel.pickup ? sel.pickup.nama : ''; di.value = sel.dest ? sel.dest.nama : '';
    let active = sel.pickup ? 'dest' : 'pickup', pending = 0, geoTok = 0;

    // lokasi terpilih = objek hasil klik peta/daftar jika teksnya masih sama, jika tidak cari dari daftar alamat
    const resolveOne = k => {
      const v = inputs[k].value.trim(); if (!v) return null;
      if (sel[k] && sel[k].nama === v) return sel[k];
      return placeByText(v);
    };
    const resolve = () => [resolveOne('pickup'), resolveOne('dest')];

    /* ----- peta interaktif ----- */
    let lmap = null; const mk = { pickup: null, dest: null }; let line = null;
    const hint = $('#mapHint');
    const setHint = () => {
      hint.innerHTML = lmap ? 'Ketuk peta untuk memilih titik <b>' + (active === 'pickup' ? 'jemput' : 'tujuan') + '</b>. Pin bisa digeser.'
        : 'Peta tidak dapat dimuat. Pilih alamat dari daftar di bawah.';
    };
    function syncMap(fit) {
      const [a, b] = resolve();
      if (!lmap) { fallbackMap(mapEl, a, b); return; }
      [['pickup', a, '#1d4ed8'], ['dest', b, '#ef4444']].forEach(([k, p, c]) => {
        if (!p) { if (mk[k]) { lmap.removeLayer(mk[k]); mk[k] = null; } return; }
        if (!mk[k]) {
          mk[k] = L.marker([p.lat, p.lng], { icon: pinIcon(c), draggable: true, zIndexOffset: k === 'dest' ? 500 : 400 }).addTo(lmap);
          mk[k].on('dragend', () => { const ll = mk[k].getLatLng(); setActive(k); pickPoint(ll.lat, ll.lng); });
        } else mk[k].setLatLng([p.lat, p.lng]);
      });
      if (line) { lmap.removeLayer(line); line = null; }
      if (a && b) {
        line = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: '#1d4ed8', weight: 4, dashArray: '8 8' }).addTo(lmap);
        if (fit) lmap.fitBounds([[a.lat, a.lng], [b.lat, b.lng]], { padding: [50, 50] });
      } else if (fit && (a || b)) { const p = a || b; lmap.setView([p.lat, p.lng], Math.max(lmap.getZoom(), 15)); }
    }
    function initMap() {
      if (!window.L) { fallbackMap(mapEl, sel.pickup, sel.dest); setHint(); return; }
      try {
        const st = sel.pickup || PLACES[0];
        lmap = L.map(mapEl, { zoomControl: true, attributionControl: true }).setView([st.lat, st.lng], 14);
        mapEl._jmap = lmap;
        let loaded = false;
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' })
          .addTo(lmap).on('tileload', () => { loaded = true; });
        // titik-titik alamat contoh juga bisa diketuk
        PLACES.forEach(p => L.circleMarker([p.lat, p.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#64748b', fillOpacity: .95, bubblingMouseEvents: false })
          .bindTooltip(p.nama).addTo(lmap).on('click', () => choose(p)));
        lmap.on('click', e => pickPoint(e.latlng.lat, e.latlng.lng));
        setTimeout(() => { try { lmap.invalidateSize(); } catch (e) { /* abaikan */ } }, 200);
        setTimeout(() => {
          if (!loaded && lmap) { try { lmap.remove(); } catch (e) { /* abaikan */ } lmap = null; mapEl._jmap = null; syncMap(); setHint(); }
        }, 4500);
        syncMap(true);
      } catch (e) { lmap = null; syncMap(); }
      setHint();
    }

    /* ----- estimasi tarif sesuai jarak ----- */
    function updateFare() {
      const [a, b] = resolve(), box = $('#fareInfo');
      if (!a || !b || (a.lat === b.lat && a.lng === b.lng)) { box.innerHTML = '<div class="empty">Pilih lokasi jemput dan tujuan untuk melihat jarak dan estimasi tarif.</div>'; return; }
      const km = distanceKm(a, b), tarif = getTarif();
      box.innerHTML = '<div class="row between"><b>Estimasi jarak</b><b style="color:var(--b)">' + km + ' km</b></div>' +
        Object.keys(tarif).map(k => '<div class="li"><div class="ic">' + svcIcon(k) + '</div><div class="grow"><b>' + esc(tarif[k].nama) + '</b><span class="sub">' + tarif[k].eta + ' menit · ' + esc(tarif[k].kapasitas) + '</span></div><b>' + rupiah(calcFare(k, km)) + '</b></div>').join('');
    }

    /* ----- memilih titik ----- */
    function setActive(k) {
      active = k;
      pi.closest('.row').classList.toggle('act', k === 'pickup');
      di.closest('.row').classList.toggle('act', k === 'dest');
      setHint();
    }
    function render(q) {
      const t = String(q || '').toLowerCase();
      const list = PLACES.filter(p => !t || (p.nama + ' ' + p.alamat).toLowerCase().includes(t));
      $('#placeList').innerHTML = list.length ? list.map(p =>
        '<div class="li click" data-id="' + p.id + '"><div class="ic">' + ICON.pin + '</div><div class="grow"><b>' + esc(p.nama) + '</b><span class="sub">' + esc(p.alamat) + '</span></div></div>').join('')
        : '<div class="empty">Alamat tidak ditemukan. Coba ketuk langsung di peta.</div>';
    }
    function choose(p, k) {
      k = k || active;
      sel[k] = p; inputs[k].value = p.nama; errBox.hidden = true;
      if (k === 'pickup' && !sel.dest) setActive('dest');
      render(''); syncMap(true); updateFare();
    }
    async function pickPoint(lat, lng) {
      const k = active, tok = ++geoTok;
      const tmp = { id: 'pt-' + lat.toFixed(5) + '_' + lng.toFixed(5), nama: 'Mencari alamat...', alamat: lat.toFixed(5) + ', ' + lng.toFixed(5), lat, lng };
      pending++; sel[k] = tmp; inputs[k].value = tmp.nama; errBox.hidden = true; syncMap(); updateFare();
      const r = await reverseGeocode(lat, lng);
      pending--;
      if (tok !== geoTok || sel[k] !== tmp) return;
      choose(Object.assign({}, tmp, r), k);
    }

    let timer;
    const typed = () => { clearTimeout(timer); timer = setTimeout(() => { syncMap(true); updateFare(); }, 400); };
    pi.addEventListener('focus', () => { setActive('pickup'); render(pi.value); });
    di.addEventListener('focus', () => { setActive('dest'); render(di.value); });
    pi.addEventListener('input', () => { render(pi.value); typed(); });
    di.addEventListener('input', () => { render(di.value); typed(); });
    $('#placeList').addEventListener('click', e => {
      const row = e.target.closest('.li[data-id]'); if (!row) return;
      const p = PLACES.find(x => x.id === row.dataset.id);
      choose(p);
      if (active === 'dest' && inputs.pickup.value && !sel.dest) di.focus();
    });
    $('#nextBtn').addEventListener('click', () => {
      const [a, b] = resolve();
      const fail = m => { errBox.textContent = m; errBox.hidden = false; };
      if (pending > 0) return fail('Alamat dari peta masih dimuat, tunggu sebentar.');
      if (!a) return fail('Pilih lokasi jemput dari peta atau daftar alamat.');
      if (!b) return fail('Pilih tujuan dari peta atau daftar alamat.');
      if (a.id === b.id || (a.lat === b.lat && a.lng === b.lng)) return fail('Lokasi jemput dan tujuan tidak boleh sama.');
      d.pickup = a; d.dest = b; setDraft(d); go('layanan.html');
    });
    setActive(active); render(''); initMap(); updateFare();
  };

  /* ---------- LAYANAN & PEMESANAN ---------- */
  PAGES.layanan = () => {
    const u = guard(['pelanggan']); if (!u) return;
    renderNav('lokasi');
    const d = getDraft();
    if (!d.pickup || !d.dest) { goReplace('lokasi.html'); return; }
    const km = distanceKm(d.pickup, d.dest), tarif = getTarif();
    drawMap($('#map'), d.pickup, d.dest);
    $('#routeInfo').innerHTML = '<div class="row"><span class="dot"></span><b class="grow">' + esc(d.pickup.nama) + '</b></div><div class="gap"></div><div class="row"><span class="dot r"></span><b class="grow">' + esc(d.dest.nama) + '</b><span class="sub">' + km + ' km</span></div>';

    const renderOpts = () => {
      $('#svcList').innerHTML = Object.keys(tarif).map(k => {
        const t = tarif[k];
        return '<label class="opt ' + (d.service === k ? 'on' : '') + '"><input type="radio" name="svc" value="' + k + '"' + (d.service === k ? ' checked' : '') + '><div class="ic">' + svcIcon(k) +
          '</div><div class="grow"><b>' + esc(t.nama) + '</b><span class="sub">' + t.eta + ' menit · ' + esc(t.kapasitas) + '</span></div><b>' + rupiah(calcFare(k, km)) + '</b></label>';
      }).join('');
      $('#payList').innerHTML = PAYMENTS.map(p =>
        '<label class="opt ' + (d.payment === p ? 'on' : '') + '"><input type="radio" name="pay" value="' + esc(p) + '"' + (d.payment === p ? ' checked' : '') + '><div class="grow"><b>' + esc(p) + '</b></div></label>').join('');
      $('#orderBtn').textContent = 'Pesan ' + tarif[d.service].nama + ' · ' + rupiah(calcFare(d.service, km));
    };
    $('#svcList').addEventListener('change', e => { d.service = e.target.value; setDraft(d); renderOpts(); });
    $('#payList').addEventListener('change', e => { d.payment = e.target.value; setDraft(d); renderOpts(); });
    const jadwalSel = $('#jadwalSel'), jadwalTime = $('#jadwalTime');
    const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    jadwalTime.min = now.toISOString().slice(0, 16);
    jadwalSel.addEventListener('change', () => { $('#jadwalWrap').hidden = jadwalSel.value !== 'nanti'; });
    renderOpts();

    $('#orderBtn').addEventListener('click', () => {
      let jadwal = 'Sekarang';
      if (jadwalSel.value === 'nanti') {
        if (!jadwalTime.value || new Date(jadwalTime.value) <= new Date()) { toast('Pilih jadwal di waktu yang akan datang.', 'err'); return; }
        jadwal = new Date(jadwalTime.value).toISOString();
      }
      if (activeOrderOf(u.id)) { toast('Masih ada pesanan aktif. Selesaikan atau batalkan dulu.', 'err'); return; }
      const fare = calcFare(d.service, km);
      confirmDialog('Anda yakin ingin memesan ini?',
        esc(d.pickup.nama) + ' → ' + esc(d.dest.nama) + '<br>' + esc(tarif[d.service].nama) + ' · ' + km + ' km<br><b style="color:#0f172a">Estimasi ' + rupiah(fare) + ' (' + esc(d.payment) + ')</b>',
        'Ya, Pesan', () => submitOrder(jadwal), 'Tidak');
    });

    function submitOrder(jadwal) {
      const wait = loadingDialog('Memproses pesanan...');
      setTimeout(async () => {
        let order = null, reason = null;
        if ($('#simFail').checked) reason = 'Koneksi terputus saat memproses pesanan (simulasi kegagalan).';
        else {
          // jarak dan tarif dihitung ulang oleh server
          try { order = await api('orders.php?action=create', { pickup: d.pickup, dest: d.dest, service: d.service, payment: d.payment, schedule: jadwal }); }
          catch (e) { reason = e.message; }
        }
        closeModal(wait);
        if (reason) {
          dialog({ icon: '!', tone: 'err', title: 'Pesanan Gagal', text: esc(reason) + ' Silakan coba lagi.', buttons: [{ label: 'Tutup', cls: 'o' }, { label: 'Coba Lagi', onClick: () => { setTimeout(() => $('#orderBtn').click(), 50); } }] });
          return;
        }
        setDraft(Object.assign({}, d, { dest: null }));
        dialog({
          icon: '✓', tone: 'ok', title: 'Pesanan Berhasil!', sticky: true,
          text: 'Pesanan <b>' + esc(order.id) + '</b> telah dibuat. Kami sedang mencarikan pengemudi terdekat untuk Anda.',
          buttons: [{ label: 'Lihat Pesanan', onClick: () => { go('mencari-driver.html'); return false; } }]
        });
      }, 1200);
    }
  };

  /* ---------- MENCARI PENGEMUDI ---------- */
  PAGES['mencari-driver'] = () => {
    const u = guard(['pelanggan']); if (!u) return;
    const o0 = activeOrderOf(u.id);
    if (!o0) { goReplace('index.html'); return; }
    if (o0.status !== ST.CARI) { goReplace('perjalanan.html'); return; }
    const id = o0.id, t = getTarif()[o0.service];
    $('#info').innerHTML = '<div class="row between"><span class="sub">' + esc(t.nama) + ' · ' + esc(o0.id) + '</span><b>' + rupiah(o0.fare) + '</b></div>' +
      '<div class="li" style="border:0;padding-bottom:0"><span class="dot"></span><div class="grow">' + esc(o0.pickup.nama) + '</div></div>' +
      '<div class="li" style="border:0;padding-bottom:0"><span class="dot r"></span><div class="grow">' + esc(o0.dest.nama) + '</div></div>';
    const t0 = Date.now();
    let stop = () => {}, done = false;
    const finish = () => { done = true; stop(); };
    const tick = async () => {
      if (done) return;
      let cur = getOrder(id);
      const sec = Math.floor((Date.now() - t0) / 1000);
      $('#timer').textContent = 'Menunggu ' + sec + ' detik';
      // SIMULASI: jika belum ada yang menerima dalam 8 detik, server menugaskan pengemudi tersedia
      if (cur && cur.status === ST.CARI && sec >= 8 && cache.demo) { await act('orders.php?action=auto_assign', { id }); cur = getOrder(id); }
      if (done) return;
      if (!cur || cur.status === ST.BATAL) { finish(); goReplace('index.html'); return; }
      if (cur.status !== ST.CARI) { finish(); goReplace('perjalanan.html'); return; }
      if (sec >= 25) {
        finish();
        if (!await act('orders.php?action=cancel', { id, from: ST.CARI })) { location.reload(); return; }
        dialog({ icon: '!', tone: 'err', title: 'Pengemudi Tidak Ditemukan', text: 'Belum ada pengemudi yang menerima pesanan. Pesanan dibatalkan otomatis.', sticky: true, buttons: [{ label: 'Kembali ke Beranda', onClick: () => { goReplace('index.html'); return false; } }] });
      }
    };
    stop = poll(tick, 1500); tick();
    $('#cancelBtn').addEventListener('click', () => confirmDialog('Batalkan pesanan?', 'Pesanan ' + esc(id) + ' akan dibatalkan.', 'Ya, Batalkan', async () => {
      if (await act('orders.php?action=cancel', { id })) { finish(); toast('Pesanan dibatalkan.'); setTimeout(() => goReplace('index.html'), 700); }
    }, 'Tidak'));
  };

  /* ---------- PERJALANAN ---------- */
  PAGES.perjalanan = () => {
    const u = guard(['pelanggan']); if (!u) return;
    const o0 = activeOrderOf(u.id);
    if (!o0) { goReplace('index.html'); return; }
    if (o0.status === ST.CARI) { goReplace('mencari-driver.html'); return; }
    const id = o0.id;
    drawMap($('#map'), o0.pickup, o0.dest);
    const steps = ['Pesanan diterima', 'Pengemudi menuju lokasi jemput', 'Dalam perjalanan ke tujuan', 'Tiba di tujuan'];
    const idx = s => s === ST.JEMPUT ? 1 : s === ST.JALAN ? 2 : s === ST.SELESAI ? 3 : 0;
    const render = () => {
      const o = getOrder(id);
      if (!o) { goReplace('index.html'); return; }
      if (o.status === ST.SELESAI) { stop(); goReplace('selesai.html?id=' + encodeURIComponent(id)); return; }
      if (o.status === ST.BATAL) { stop(); goReplace('index.html'); return; }
      const drv = userById(o.driverId); if (!drv) return;
      $('#driverCard').innerHTML = '<div class="row"><div class="ic round">' + esc(drv.nama.split(' ').map(x => x[0]).join('').slice(0, 2)) + '</div><div class="grow"><b>' + esc(drv.nama) +
        '</b><div class="sub">' + esc(drv.kendaraan) + ' · ' + esc(drv.plat) + ' · ★ ' + driverRating(drv) + '</div></div>' +
        '<button type="button" class="ic btn-ic" id="chatBtn" title="Chat" aria-label="Chat">' + ICON.chat + '</button><button type="button" class="ic btn-ic" id="callBtn" title="Telepon" aria-label="Telepon">' + ICON.phone + '</button></div>';
      const cur = idx(o.status);
      $('#steps').innerHTML = steps.map((s, i) => '<div class="step ' + (i < cur || i === 0 ? 'done' : i === cur ? 'now' : 'todo') + '"><span class="dot ' + (i === cur && i > 0 ? 'g' : i > cur ? 'off' : '') + '"></span>' + esc(s) + '</div>').join('');
      $('#statusBadge').className = 'badge ' + badgeCls(o.status); $('#statusBadge').textContent = o.status;
      $('#cancelBtn').hidden = o.status !== ST.JEMPUT;
      $('#chatBtn').onclick = () => openChat(o, drv);
      $('#callBtn').onclick = () => openCall(drv);
    };
    let stop = () => {};
    stop = poll(render, 1500); render();
    $('#nextBtn').hidden = !cache.demo;
    $('#nextBtn').addEventListener('click', async () => {
      const o = getOrder(id); if (!o) return;
      if (await act('orders.php?action=advance', { id, from: o.status })) render();
    });
    $('#cancelBtn').addEventListener('click', () => confirmDialog('Batalkan perjalanan?', 'Pengemudi sedang menuju lokasi Anda. Yakin ingin membatalkan?', 'Ya, Batalkan', async () => {
      if (await act('orders.php?action=cancel', { id })) { toast('Pesanan dibatalkan.'); setTimeout(() => goReplace('index.html'), 700); }
    }, 'Tidak'));

    async function openChat(o, drv) {
      const bg = openModal('<h3>Chat dengan ' + esc(drv.nama) + '</h3><div class="chat" id="chatBox"></div><form id="chatForm" class="row"><input class="field" id="chatText" placeholder="Tulis pesan..." maxlength="500" autocomplete="off"><button class="btn sm" type="submit">Kirim</button></form><p>Balasan pengemudi hanya simulasi.</p>', { left: true });
      const show = list => {
        if (!document.body.contains(bg)) return;
        $('#chatBox', bg).innerHTML = list.map(m => '<div class="bubble ' + (m.from === 'me' ? 'me' : 'them') + '">' + esc(m.text) + '</div>').join('') || '<div class="empty">Belum ada pesan.</div>';
        $('#chatBox', bg).scrollTop = 9999;
      };
      $('#chatForm', bg).addEventListener('submit', async e => {
        e.preventDefault();
        const v = $('#chatText', bg).value.trim(); if (!v) return;
        $('#chatText', bg).value = '';
        try {
          const list = (await api('chat.php?action=send', { id: o.id, text: v })).messages;
          const last = list[list.length - 1];
          if (last && last.from === 'them') { show(list.slice(0, -1)); setTimeout(() => show(list), 1200); } else show(list);
        } catch (err) { toast(err.message, 'err'); }
      });
      try { show((await api('chat.php?action=list', { id: o.id })).messages); } catch (err) { toast(err.message, 'err'); }
    }
    function openCall(drv) {
      let sec = 0;
      const bg = openModal('<div class="m-ic">' + ICON.phone + '</div><h3>Memanggil ' + esc(drv.nama) + '...</h3><p id="callTime">00:00 (simulasi, tidak ada panggilan nyata)</p><button type="button" class="btn danger in" id="endCall">Akhiri Panggilan</button>', { sticky: true });
      const iv2 = setInterval(() => { sec++; const el = $('#callTime', bg); if (el) el.textContent = pad(Math.floor(sec / 60)) + ':' + pad(sec % 60) + ' (simulasi, tidak ada panggilan nyata)'; }, 1000);
      $('#endCall', bg).addEventListener('click', () => { clearInterval(iv2); closeModal(bg); });
    }
  };

  /* ---------- SELESAI & RATING ---------- */
  PAGES.selesai = () => {
    const u = guard(['pelanggan']); if (!u) return;
    const id = new URLSearchParams(location.search).get('id');
    const o = id ? getOrder(id) : getOrders().filter(x => x.userId === u.id && x.status === ST.SELESAI).pop();
    if (!o || o.userId !== u.id || o.status !== ST.SELESAI) { goReplace('index.html'); return; }
    const drv = userById(o.driverId);
    const tarifDasar = o.tarifDasar, jarak = o.fare - tarifDasar;
    $('#summary').innerHTML = '<b>Ringkasan Biaya</b>' +
      '<div class="li"><span class="grow">Tarif dasar</span><span>' + rupiah(tarifDasar) + '</span></div>' +
      '<div class="li"><span class="grow">Jarak ' + o.km + ' km</span><span>' + rupiah(jarak) + '</span></div>' +
      '<div class="li"><b class="grow">Total (' + esc(o.payment) + ')</b><b style="color:var(--b);font-size:16px">' + rupiah(o.fare) + '</b></div>';
    $('#rateTitle').textContent = 'Beri rating untuk ' + (drv ? drv.nama : 'pengemudi');
    let val = o.rating || 0;
    const paint = () => $$('#stars button').forEach((b, i) => b.classList.toggle('on', i < val));
    $('#stars').innerHTML = [1, 2, 3, 4, 5].map(n => '<button type="button" data-n="' + n + '" aria-label="' + n + ' bintang">★</button>').join('');
    $('#stars').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !o.rating) { val = +b.dataset.n; paint(); } });
    paint();
    if (o.rating) { $('#review').value = o.review || ''; $('#review').disabled = true; $('#sendRating').hidden = true; $('#skipBtn').textContent = 'Lihat Riwayat'; }
    $('#sendRating').addEventListener('click', async () => {
      if (!val) { toast('Pilih jumlah bintang dulu.', 'err'); return; }
      if (!await act('orders.php?action=rate', { id: o.id, rating: val, review: $('#review').value.trim() })) return;
      toast('Terima kasih atas rating Anda!', 'ok'); setTimeout(() => go('riwayat.html'), 900);
    });
  };

  /* ---------- RIWAYAT ---------- */
  PAGES.riwayat = () => {
    const u = guard(['pelanggan']); if (!u) return;
    renderNav('riwayat');
    let fs = 'Semua', fv = 'Semua';
    const render = () => {
      let list = getOrders().filter(o => o.userId === u.id).reverse();
      if (fs !== 'Semua') list = list.filter(o => fs === 'Aktif' ? ACTIVE.includes(o.status) : o.status === fs);
      if (fv !== 'Semua') list = list.filter(o => o.service === fv.toLowerCase());
      $('#list').innerHTML = list.length ? list.map(o =>
        '<div class="li click" data-id="' + esc(o.id) + '"><div class="ic">' + svcIcon(o.service) + '</div><div class="grow"><b>' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) +
        '</b><span class="sub">' + fmtDate(o.createdAt) + '</span></div><div class="r"><b>' + rupiah(o.fare) + '</b><span class="badge ' + badgeCls(o.status) + '">' + esc(o.status) + '</span></div></div>').join('')
        : '<div class="empty">Tidak ada pesanan yang cocok dengan filter.</div>';
    };
    const chipGroup = (sel, setter) => $$(sel + ' .chip').forEach(c => c.addEventListener('click', () => {
      setter(c.dataset.v); $$(sel + ' .chip').forEach(x => x.classList.toggle('on', x === c)); render();
    }));
    chipGroup('#fStatus', v => fs = v); chipGroup('#fSvc', v => fv = v);
    $('#list').addEventListener('click', e => {
      const row = e.target.closest('.li[data-id]'); if (!row) return;
      const o = getOrder(row.dataset.id), drv = userById(o.driverId);
      openModal('<h3>Detail ' + esc(o.id) + '</h3><div class="li"><span class="grow sub">Status</span><span class="badge ' + badgeCls(o.status) + '">' + esc(o.status) + '</span></div>' +
        '<div class="li"><span class="grow sub">Rute</span><b style="text-align:right">' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) + '</b></div>' +
        '<div class="li"><span class="grow sub">Layanan</span><b>' + esc(getTarif()[o.service].nama) + ' · ' + o.km + ' km</b></div>' +
        '<div class="li"><span class="grow sub">Pengemudi</span><b>' + (drv ? esc(drv.nama) + ' (' + esc(drv.plat) + ')' : '-') + '</b></div>' +
        '<div class="li"><span class="grow sub">Pembayaran</span><b>' + esc(o.payment) + '</b></div>' +
        '<div class="li"><span class="grow sub">Total</span><b style="color:var(--b)">' + rupiah(o.fare) + '</b></div>' +
        '<div class="li"><span class="grow sub">Rating</span><b>' + (o.rating ? '★ '.repeat(o.rating) : '-') + '</b></div>' +
        '<button type="button" class="btn in" id="closeDetail">Tutup</button>', { left: true });
      $('#closeDetail').addEventListener('click', () => closeModal($('.modal-bg')));
    });
    render();
  };

  /* ---------- PROFIL (pelanggan & pengemudi) ---------- */
  PAGES.profil = () => {
    const u = guard(['pelanggan', 'pengemudi']); if (!u) return;
    renderNav('profil');
    $('#avatar').textContent = u.nama.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
    $('#pName').textContent = u.nama; $('#pMail').textContent = u.email + ' · ' + (u.role === 'pengemudi' ? 'Pengemudi' : 'Pelanggan');
    const mine = getOrders().filter(o => (u.role === 'pengemudi' ? o.driverId : o.userId) === u.id && o.status === ST.SELESAI);
    $('#stTrips').textContent = mine.length;
    $('#stRating').textContent = u.role === 'pengemudi' ? driverRating(u) : (mine.filter(o => o.rating).length ? (mine.filter(o => o.rating).reduce((a, o) => a + o.rating, 0) / mine.filter(o => o.rating).length).toFixed(1) : '-');
    $('#stRatingLbl').textContent = u.role === 'pengemudi' ? 'Rating Anda' : 'Rata-rata rating Anda';
    $('#nama').value = u.nama; $('#hp').value = u.hp;
    const bad = (id, msg) => { const f = $('#' + id).closest('.f'); f.classList.add('err'); $('.msg', f).textContent = msg; };
    $('#profForm').addEventListener('submit', async e => {
      e.preventDefault(); $$('#profForm .f').forEach(f => f.classList.remove('err'));
      const nama = $('#nama').value.trim(), hp = $('#hp').value.trim(); let ok = true;
      if (nama.length < 3) { bad('nama', 'Nama minimal 3 karakter.'); ok = false; }
      if (!/^\d{9,15}$/.test(hp)) { bad('hp', 'Nomor HP 9-15 digit angka.'); ok = false; }
      if (!ok) return;
      if (!await act('profile.php?action=update', { nama, hp })) return;
      toast('Profil diperbarui.', 'ok'); setTimeout(() => location.reload(), 700);
    });
    $('#pwForm').addEventListener('submit', async e => {
      e.preventDefault(); $$('#pwForm .f').forEach(f => f.classList.remove('err'));
      const old = $('#pwOld').value, nw = $('#pwNew').value, cf = $('#pwConf').value; let ok = true;
      if (!old) { bad('pwOld', 'Isi kata sandi lama.'); ok = false; }
      if (nw.length < 6) { bad('pwNew', 'Minimal 6 karakter.'); ok = false; }
      if (nw !== cf) { bad('pwConf', 'Konfirmasi tidak sama.'); ok = false; }
      if (!ok) return;
      const form = e.target;
      try { await api('profile.php?action=password', { old, new: nw }); form.reset(); toast('Kata sandi diganti.', 'ok'); }
      catch (err) { if (err.field === 'old') bad('pwOld', err.message); else toast(err.message, 'err'); }
    });
    $('#logoutBtn').addEventListener('click', () => confirmDialog('Keluar dari akun?', 'Anda perlu login lagi untuk memesan.', 'Ya, Keluar', logout, 'Batal'));
  };

  /* ---------- DASHBOARD PENGEMUDI ---------- */
  PAGES.driver = () => {
    const u0 = guard(['pengemudi']); if (!u0) return;
    renderNav('driver');
    const rejKey = 'jmp_rejected';
    const rejected = () => { try { return JSON.parse(sessionStorage.getItem(rejKey) || '[]'); } catch (e) { return []; } };
    const addRejected = id => { try { sessionStorage.setItem(rejKey, JSON.stringify(rejected().concat(id))); } catch (e) { /* abaikan */ } };
    let sig = '';
    const render = (force) => {
      const u = me(); if (!u) return;
      const all = getOrders();
      const act = all.find(o => o.driverId === u.id && [ST.JEMPUT, ST.JALAN].includes(o.status));
      const incoming = all.filter(o => o.status === ST.CARI && o.service === u.jenis && !rejected().includes(o.id));
      const done = all.filter(o => o.driverId === u.id && o.status === ST.SELESAI);
      const s = JSON.stringify([u.online, act, incoming.map(o => o.id), done.length, driverRating(u)]);
      if (!force && s === sig) return; sig = s;
      $('#dName').textContent = u.nama; $('#onlineToggle').checked = !!u.online;
      $('#onlineLbl').textContent = u.online ? 'Online' : 'Offline';
      const today = done.filter(o => isToday(o.createdAt));
      $('#stToday').textContent = today.length; $('#stIncome').textContent = rupiah(today.reduce((a, o) => a + o.fare, 0)); $('#stRate').textContent = driverRating(u);
      if (act) {
        const c = userById(act.userId);
        $('#incomingTitle').textContent = 'Pesanan Berjalan';
        $('#incoming').innerHTML = '<div class="card"><div class="row between"><b>' + esc(c ? c.nama : 'Pelanggan') + '</b><span class="badge ' + badgeCls(act.status) + '">' + esc(act.status) + '</span></div>' +
          '<div class="sub" style="margin:6px 0">' + esc(act.id) + ' · ' + act.km + ' km · ' + esc(act.payment) + '</div>' +
          '<div class="li" style="border:0;padding:4px 0"><span class="dot"></span><div class="grow">' + esc(act.pickup.nama) + '</div></div>' +
          '<div class="li" style="border:0;padding:4px 0"><span class="dot r"></span><div class="grow">' + esc(act.dest.nama) + '</div></div>' +
          '<div class="row between mt"><b style="color:var(--b);font-size:16px">' + rupiah(act.fare) + '</b></div>' +
          '<button type="button" class="btn in" data-act="next" data-id="' + esc(act.id) + '">' + (act.status === ST.JEMPUT ? 'Mulai Perjalanan' : 'Selesaikan Perjalanan') + '</button></div>';
      } else if (!u.online) {
        $('#incomingTitle').textContent = 'Pesanan Masuk';
        $('#incoming').innerHTML = '<div class="card empty">Anda sedang offline. Aktifkan tombol Online untuk menerima pesanan.</div>';
      } else {
        $('#incomingTitle').textContent = 'Pesanan Masuk (' + incoming.length + ')';
        $('#incoming').innerHTML = incoming.length ? incoming.map(o => {
          const c = userById(o.userId);
          return '<div class="card"><div class="row between"><b>' + esc(c ? c.nama : 'Pelanggan') + '</b><b style="color:var(--b)">' + rupiah(o.fare) + '</b></div>' +
            '<div class="sub" style="margin:6px 0 10px">' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) + ' · ' + o.km + ' km</div>' +
            '<div class="btns"><button type="button" class="btn" style="padding:10px" data-act="accept" data-id="' + esc(o.id) + '">Terima</button>' +
            '<button type="button" class="btn o" style="padding:10px" data-act="reject" data-id="' + esc(o.id) + '">Tolak</button></div></div>';
        }).join('') : '<div class="card empty">Belum ada pesanan masuk untuk ' + (u.jenis === 'motor' ? 'motor' : 'mobil') + '.<br>Halaman ini otomatis diperbarui.</div>';
      }
      $('#history').innerHTML = done.length ? done.slice(-5).reverse().map(o =>
        '<div class="li"><div class="grow"><b>' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) + '</b><span class="sub">' + fmtDate(o.createdAt) + (o.rating ? ' · ★ ' + o.rating : '') + '</span></div><b>' + rupiah(o.fare) + '</b></div>').join('')
        : '<div class="empty">Belum ada perjalanan selesai.</div>';
    };
    $('#onlineToggle').addEventListener('change', async e => {
      const on = e.target.checked;
      if (await act('profile.php?action=online', { online: on })) toast(on ? 'Anda online' : 'Anda offline');
      render(true);
    });
    $('#incoming').addEventListener('click', async e => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      const id = b.dataset.id, o = getOrder(id); if (!o) return;
      if (b.dataset.act === 'reject') { addRejected(id); render(true); return; }
      b.disabled = true;
      if (b.dataset.act === 'accept') {
        if (await act('orders.php?action=accept', { id })) toast('Pesanan diterima. Jemput pelanggan!', 'ok');
      }
      if (b.dataset.act === 'next') {
        const from = o.status;
        if (await act('orders.php?action=advance', { id, from })) toast(from === ST.JEMPUT ? 'Perjalanan dimulai.' : 'Perjalanan selesai. Pendapatan bertambah!', 'ok');
      }
      render(true);
    });
    poll(() => render(false), 2000); render(true);
  };

  /* ---------- ADMIN ---------- */
  PAGES.admin = () => {
    const admin = guard(['admin']); if (!admin) return;
    const tabs = ['dashboard', 'pengguna', 'pesanan', 'tarif'];
    let tab = tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
    const uName = id => { const x = userById(id); return x ? x.nama : '-'; };
    const statusBadge = s => '<span class="badge ' + ({ aktif: '', menunggu: 'y', nonaktif: 'rd' }[s] || 'gr') + '">' + esc(s) + '</span>';

    async function show() {
      try { await sync(); } catch (e) { toast(e.message, 'err'); }
      if (!me()) { goReplace('login.html'); return; }
      tabs.forEach(t => { $('#tab-' + t).hidden = t !== tab; $('#nav-' + t).classList.toggle('on', t === tab); });
      ({ dashboard: rDash, pengguna: rUsers, pesanan: rOrders, tarif: rTarif })[tab]();
    }
    tabs.forEach(t => $('#nav-' + t).addEventListener('click', e => { e.preventDefault(); tab = t; location.hash = t; show(); }));
    $('#logoutBtn').addEventListener('click', () => confirmDialog('Keluar dari panel admin?', 'Anda akan kembali ke halaman login.', 'Ya, Keluar', logout, 'Batal'));

    /* --- Dashboard --- */
    function rDash() {
      const us = getUsers(), os = getOrders();
      const income = os.filter(o => o.status === ST.SELESAI).reduce((a, o) => a + o.fare, 0);
      $('#statBox').innerHTML = [['Pelanggan', us.filter(x => x.role === 'pelanggan').length], ['Pengemudi', us.filter(x => x.role === 'pengemudi').length],
        ['Pesanan Hari Ini', os.filter(o => isToday(o.createdAt)).length], ['Total Pendapatan', rupiah(income)]]
        .map(s => '<div class="card"><span class="sub">' + s[0] + '</span><b>' + s[1] + '</b></div>').join('');
      const waiting = us.filter(x => x.status === 'menunggu').length;
      $('#waitInfo').innerHTML = waiting ? '<div class="alert info" style="margin:0 0 16px">' + waiting + ' pengemudi menunggu persetujuan. Buka menu Pengguna.</div>' : '';
      $('#recentOrders').innerHTML = os.slice(-5).reverse().map(o =>
        '<tr><td>' + esc(o.id) + '</td><td>' + esc(uName(o.userId)) + '</td><td>' + esc(uName(o.driverId)) + '</td><td>' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) +
        '</td><td>' + rupiah(o.fare) + '</td><td><span class="badge ' + badgeCls(o.status) + '">' + esc(o.status) + '</span></td></tr>').join('') || '<tr><td colspan="6" class="empty">Belum ada pesanan.</td></tr>';
    }

    /* --- Pengguna --- */
    function userForm(u) {
      const v = k => esc(u ? (u[k] == null ? '' : u[k]) : '');
      const sel = (k, opts) => opts.map(o => '<option value="' + o + '"' + ((u ? u[k] : opts[0]) === o ? ' selected' : '') + '>' + o + '</option>').join('');
      return '<div class="f"><label>NAMA</label><input name="nama" value="' + v('nama') + '"></div><div class="f"><label>EMAIL</label><input name="email" type="email" value="' + v('email') + '"></div>' +
        '<div class="f"><label>NOMOR HP</label><input name="hp" value="' + v('hp') + '"></div><div class="f"><label>KATA SANDI' + (u ? ' (kosongkan jika tidak diubah)' : '') + '</label><input name="password" type="text"></div>' +
        '<div class="f"><label>PERAN</label><select name="role">' + sel('role', ['pelanggan', 'pengemudi', 'admin']) + '</select></div><div class="f"><label>STATUS</label><select name="status">' + sel('status', ['aktif', 'menunggu', 'nonaktif']) + '</select></div>' +
        '<div class="f"><label>KENDARAAN (khusus pengemudi)</label><input name="kendaraan" value="' + v('kendaraan') + '"></div><div class="f"><label>PLAT NOMOR (khusus pengemudi)</label><input name="plat" value="' + v('plat') + '"></div>' +
        '<div class="f"><label>JENIS (khusus pengemudi)</label><select name="jenis">' + sel('jenis', ['motor', 'mobil']) + '</select></div>';
    }
    async function saveUserForm(existing, d) {
      if (d.nama.length < 3) return 'Nama minimal 3 karakter.';
      if (!validEmail(d.email)) return 'Format email tidak valid.';
      if (!/^\d{9,15}$/.test(d.hp)) return 'Nomor HP 9-15 digit angka.';
      if (!existing && d.password.length < 6) return 'Kata sandi minimal 6 karakter.';
      if (d.password && d.password.length < 6) return 'Kata sandi minimal 6 karakter.';
      if (d.role === 'pengemudi' && (!d.kendaraan || !d.plat)) return 'Kendaraan dan plat wajib diisi untuk pengemudi.';
      try {
        await api('admin.php?action=user_save', Object.assign({}, d, { id: existing ? existing.id : 0 }));
        await sync();
      } catch (e) { return e.message; }
      rUsers(); return null;
    }
    function rUsers() {
      const q = $('#uSearch').value.trim().toLowerCase(), r = $('#uRole').value;
      const list = getUsers().filter(x => (!r || x.role === r) && (!q || (x.nama + ' ' + x.email).toLowerCase().includes(q)));
      $('#userRows').innerHTML = list.map(x =>
        '<tr><td>' + x.id + '</td><td><b>' + esc(x.nama) + '</b><div class="sub">' + esc(x.email) + '</div></td><td>' + esc(x.hp) + '</td><td>' + esc(x.role) +
        (x.role === 'pengemudi' ? '<div class="sub">' + esc(x.kendaraan) + ' · ' + esc(x.plat) + '</div>' : '') + '</td><td>' + statusBadge(x.status) + '</td><td>' +
        (x.status === 'menunggu' ? '<button class="btn sm" data-a="approve" data-id="' + x.id + '">Setujui</button>' : '') +
        '<button class="btn sm o" data-a="edit" data-id="' + x.id + '">Ubah</button>' +
        (x.id !== admin.id ? '<button class="btn sm o" data-a="toggle" data-id="' + x.id + '">' + (x.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan') + '</button><button class="btn sm danger" data-a="del" data-id="' + x.id + '">Hapus</button>' : '') +
        '</td></tr>').join('') || '<tr><td colspan="6" class="empty">Tidak ada pengguna.</td></tr>';
    }
    $('#uSearch').addEventListener('input', rUsers); $('#uRole').addEventListener('change', rUsers);
    $('#addUser').addEventListener('click', () => modalForm('Tambah Pengguna', userForm(null), 'Simpan', d => saveUserForm(null, d)));
    $('#userRows').addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const x = userById(+b.dataset.id); if (!x) return;
      const setStatus = async (status, msg) => { if (await act('admin.php?action=user_status', { id: x.id, status })) toast(msg, 'ok'); rUsers(); };
      if (b.dataset.a === 'approve') setStatus('aktif', 'Pengemudi disetujui.');
      if (b.dataset.a === 'toggle') setStatus(x.status === 'aktif' ? 'nonaktif' : 'aktif', 'Status diperbarui.');
      if (b.dataset.a === 'edit') modalForm('Ubah Pengguna', userForm(x), 'Simpan', d => saveUserForm(x, d));
      if (b.dataset.a === 'del') confirmDialog('Hapus pengguna?', 'Akun ' + esc(x.nama) + ' akan dihapus permanen.', 'Ya, Hapus', async () => { if (await act('admin.php?action=user_delete', { id: x.id })) toast('Pengguna dihapus.'); rUsers(); }, 'Batal');
    });

    /* --- Pesanan --- */
    function rOrders() {
      const f = $('#oStatus').value;
      const list = getOrders().filter(o => !f || o.status === f).reverse();
      $('#orderRows').innerHTML = list.map(o =>
        '<tr><td>' + esc(o.id) + '</td><td>' + esc(uName(o.userId)) + '</td><td>' + esc(uName(o.driverId)) + '</td><td>' + esc(o.pickup.nama) + ' → ' + esc(o.dest.nama) + '</td><td>' + esc(o.service) +
        '</td><td>' + rupiah(o.fare) + '</td><td><span class="badge ' + badgeCls(o.status) + '">' + esc(o.status) + '</span></td><td>' +
        (ACTIVE.includes(o.status) ? '<button class="btn sm o" data-a="cancel" data-id="' + esc(o.id) + '">Batalkan</button>' : '') +
        '<button class="btn sm danger" data-a="del" data-id="' + esc(o.id) + '">Hapus</button></td></tr>').join('') || '<tr><td colspan="8" class="empty">Tidak ada pesanan.</td></tr>';
    }
    $('#oStatus').addEventListener('change', rOrders);
    $('#orderRows').addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const id = b.dataset.id;
      if (b.dataset.a === 'cancel') confirmDialog('Batalkan pesanan?', esc(id) + ' akan dibatalkan.', 'Ya', async () => { await act('orders.php?action=cancel', { id }); rOrders(); }, 'Tidak');
      if (b.dataset.a === 'del') confirmDialog('Hapus pesanan?', esc(id) + ' akan dihapus permanen.', 'Ya, Hapus', async () => { if (await act('orders.php?action=delete', { id })) toast('Pesanan dihapus.'); rOrders(); }, 'Batal');
    });

    /* --- Tarif --- */
    function rTarif() {
      const t = getTarif();
      $('#tarifForm').innerHTML = Object.keys(t).map(k => '<div class="card"><b>' + esc(t[k].nama) + '</b>' +
        '<label>TARIF DASAR (Rp)</label><input type="number" min="0" step="500" name="' + k + '_dasar" value="' + t[k].dasar + '">' +
        '<label>TARIF PER KM (Rp)</label><input type="number" min="0" step="500" name="' + k + '_perKm" value="' + t[k].perKm + '"></div>').join('');
    }
    $('#saveTarif').addEventListener('click', async () => {
      const t = JSON.parse(JSON.stringify(getTarif())); let ok = true;
      Object.keys(t).forEach(k => {
        const a = +$('[name="' + k + '_dasar"]').value, b = +$('[name="' + k + '_perKm"]').value;
        if (!(a >= 0) || !(b >= 0) || isNaN(a) || isNaN(b)) ok = false; else { t[k].dasar = a; t[k].perKm = b; }
      });
      if (!ok) { toast('Tarif harus berupa angka 0 atau lebih.', 'err'); return; }
      if (await act('admin.php?action=tarif_save', { tarif: t })) toast('Tarif disimpan.', 'ok');
    });
    show();
  };

  /* ==================== START ==================== */
  document.addEventListener('DOMContentLoaded', async () => {
    const page = document.body.getAttribute('data-page');
    try { await sync(); }
    catch (e) { dialog({ icon: '!', tone: 'err', title: 'Koneksi Gagal', text: esc(e.message), sticky: true, buttons: [{ label: 'Coba Lagi', onClick: () => { location.reload(); return false; } }] }); return; }
    if (PAGES[page]) PAGES[page]();
  });
})();
