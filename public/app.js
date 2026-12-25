/* ============================================================
   LINTASAN — mesin antarmuka
   Tanpa dependensi. Gerak memakai Web Animations API agar tidak
   perlu memuat pustaka animasi untuk aplikasi lokal.
   ============================================================ */

'use strict';

/* ---------- Keadaan ---------- */
const state = {
  events: [],
  view: 'agenda',
  status: 'all',
  category: 'all',
  q: '',
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  archiveOpen: false,
};

const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

/* Kategori menyatakan DOMAIN saja. Sebelumnya field ini dipakai untuk tiga
   sumbu sekaligus (domain + status + tahun), sehingga "Proyeksi 2027"
   menampilkan 5 padahal ada 20 catatan berstatus proyeksi. */
const CATEGORIES = {
  hackathon:         { label: 'Hackathon & tech',      key: 'c-hack' },
  business_tech:     { label: 'Bisnis & hibah modal',  key: 'c-biz'  },
  business_syariah:  { label: 'Syariah & halal',       key: 'c-syar' },
  conference_summit: { label: 'Konferensi & investor', key: 'c-conf' },
  talent_program:    { label: 'Talenta & inkubasi',    key: 'c-proj' },
};

const STATUS_FILTERS = [
  { id: 'all',       label: 'Semua' },
  { id: 'open',      label: 'Dibuka' },
  { id: 'soon',      label: 'Mendesak', hot: true },
  { id: 'projected', label: 'Proyeksi' },
  { id: 'archive',   label: 'Lewat' },
];

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Bantu ---------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Tanggal "YYYY-MM-DD" diurai sebagai tengah malam LOKAL.
 *  new Date("2026-11-21") diurai sebagai UTC dan meleset sehari di WIB. */
function parseLocal(str) {
  if (!str || typeof str !== 'string') return null;
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3]);
}

function todayLocal() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

function daysLeft(str) {
  const d = parseLocal(str);
  if (!d) return null;
  return Math.round((d - todayLocal()) / 86400000);
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Tanggal yang dipakai untuk mengurutkan: tenggat dulu, lalu tanggal mulai. */
const anchorDate = (ev) => ev.deadline || ev.startDate || '9999-12-31';

function fmtDate(str) {
  const d = parseLocal(str);
  if (!d) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtRupiah(n) {
  if (!n || n <= 0) return { fig: '0', unit: 'rupiah' };
  if (n >= 1e12) return { fig: (n / 1e12).toFixed(1).replace('.', ','), unit: 'triliun rupiah' };
  if (n >= 1e9)  return { fig: (n / 1e9).toFixed(1).replace('.', ','),  unit: 'miliar rupiah' };
  if (n >= 1e6)  return { fig: Math.round(n / 1e6).toString(),          unit: 'juta rupiah' };
  return { fig: n.toLocaleString('id-ID'), unit: 'rupiah' };
}

function statusOf(ev) {
  const dl = ev.deadline ? daysLeft(ev.deadline) : null;
  if (ev.status === 'CLOSED' || (dl !== null && dl < 0 && ev.status !== 'PROJECTED')) return 'CLOSED';
  if (dl !== null && dl >= 0 && dl <= 14 && ev.status !== 'PROJECTED') return 'URGENT';
  return ev.status || 'OPEN';
}

const STATUS_LABEL = { URGENT: 'Mendesak', OPEN: 'Dibuka', PROJECTED: 'Proyeksi', CLOSED: 'Ditutup' };
const STATUS_CLASS = { URGENT: 'badge-urgent', OPEN: 'badge-open', PROJECTED: 'badge-projected', CLOSED: 'badge-closed' };

function badge(ev) {
  const s = statusOf(ev);
  return `<span class="badge ${STATUS_CLASS[s]}">${STATUS_LABEL[s]}</span>`;
}

function tally(ev) {
  const s = statusOf(ev);
  if (s === 'CLOSED') return `<span class="tally">selesai</span>`;
  const dl = ev.deadline ? daysLeft(ev.deadline) : null;
  if (dl === null) return `<span class="tally">tanggal menyusul</span>`;
  if (dl < 0) return `<span class="tally">lewat ${Math.abs(dl)} hari</span>`;
  if (dl === 0) return `<span class="tally is-hot">tutup hari ini</span>`;
  const hot = dl <= 14 ? ' is-hot' : '';
  const approx = isProjected(ev) ? '~ ' : '';
  return `<span class="tally${hot}">${approx}${dl} hari lagi</span>`;
}

const byId = (id) => state.events.find((e) => e.id === id);
const catMeta = (ev) => CATEGORIES[ev.category] || { label: ev.categoryLabel || 'Lainnya', key: 'c-proj' };

/* ---------- Gerak ---------- */
/** Singkapan berjenjang: 26ms per item, dibatasi agar daftar panjang tidak terasa lambat. */
function reveal(nodes) {
  if (reduceMotion.matches || !nodes.length) return;
  nodes.forEach((n, i) => {
    n.animate(
      [{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }],
      { duration: 340, delay: Math.min(i, 14) * 26, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }
    );
  });
}

function bump(el) {
  if (reduceMotion.matches || !el) return;
  el.animate(
    [{ transform: 'translateY(-5px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' }
  );
}

/** Hitung naik untuk angka ledger — hanya saat pemuatan pertama. */
function countUp(el, to, decimals = 0) {
  if (reduceMotion.matches) { el.textContent = decimals ? to.toFixed(decimals).replace('.', ',') : to; return; }
  const dur = 620, t0 = performance.now();
  (function step(t) {
    const p = Math.min(1, (t - t0) / dur);
    const v = to * (1 - Math.pow(1 - p, 3));
    el.textContent = decimals ? v.toFixed(decimals).replace('.', ',') : Math.round(v);
    if (p < 1) requestAnimationFrame(step);
  })(t0);
}

/* ---------- Pengambilan data ---------- */
async function loadEvents() {
  try {
    const res = await fetch('/api/events');
    if (!res.ok) throw new Error(res.status);
    state.events = await res.json();
  } catch (err) {
    console.error(err);
    toast('Gagal memuat data ajang', 'err');
    state.events = [];
  }
  renderLede();
  renderFilters();
  renderView();
}

/* ---------- Penyaringan ----------
   Dipecah per sumbu supaya penghitung chip dan daftar hasil memakai
   aturan yang persis sama. Kalau keduanya ditulis terpisah, cepat atau
   lambat pasti menyimpang. */
function statusMatches(ev, id) {
  const s = statusOf(ev);
  if (id === 'open') return s === 'OPEN' || s === 'URGENT';
  if (id === 'soon') return s === 'URGENT';
  if (id === 'projected') return s === 'PROJECTED';
  if (id === 'archive') return s === 'CLOSED';
  return true;
}

/** Tanggal proyeksi diberi tanda "~" supaya tidak terbaca sebagai
 *  tanggal resmi yang sudah diumumkan penyelenggara. */
const isProjected = (ev) => statusOf(ev) === 'PROJECTED';
const fmtDateOf = (ev, str) => (isProjected(ev) ? '~ ' : '') + fmtDate(str);

const categoryMatches = (ev, key) => key === 'all' || ev.category === key;

function textMatches(ev) {
  if (!state.q) return true;
  return [ev.title, ev.organizer, ev.theme, ev.location, ev.prize, (ev.tags || []).join(' ')]
    .join(' ').toLowerCase().includes(state.q);
}

const matches = (ev) =>
  categoryMatches(ev, state.category) && statusMatches(ev, state.status) && textMatches(ev);

const filtered = () => state.events.filter(matches).sort((a, b) => anchorDate(a).localeCompare(anchorDate(b)));

/** Urutan tampil kartu: yang masih hidup lebih dulu (terdekat di atas),
 *  arsip menyusul dari yang paling baru. Mengurut polos membuat ajang mati
 *  menempati slot paling menonjol. */
function displayOrder(list) {
  const live = list.filter((e) => statusOf(e) !== 'CLOSED');
  const done = list.filter((e) => statusOf(e) === 'CLOSED').reverse();
  return [...live, ...done];
}

/* ---------- LEDE ---------- */
let cdTimer = null;

function renderLede() {
  const body = $('#lede-body');

  const upcoming = state.events
    .filter((e) => statusOf(e) !== 'CLOSED' && e.deadline && daysLeft(e.deadline) >= 0)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const next = upcoming[0];

  if (!next) {
    body.innerHTML = `<p class="lede-empty">Tidak ada tenggat aktif dalam catatan. Tambahkan ajang baru untuk mulai melacak.</p>`;
  } else {
    body.innerHTML = `
      <h2 class="lede-title">
        <a href="#" data-open="${esc(next.id)}">${esc(next.title)}</a>
      </h2>
      <p class="lede-org">${esc(next.organizer || '')}</p>
      <div class="countdown" id="countdown"></div>
      <div class="lede-foot">
        ${badge(next)}
        <span class="lede-date">Tutup ${esc(fmtDateOf(next, next.deadline))}</span>
        ${next.website ? `<a class="btn btn-ghost btn-sm" href="${esc(next.website)}" target="_blank" rel="noopener">
            <svg class="ico" aria-hidden="true"><use href="#i-external"/></svg>Situs resmi</a>` : ''}
      </div>`;
    startCountdown(next.deadline);
  }

  // Ledger — seluruhnya dihitung dari data, tidak ada angka yang ditulis tangan.
  // Uang dari ajang berstatus proyeksi TIDAK dicampur ke angka terkonfirmasi:
  // sebelumnya 78% dari "nilai hadiah terlacak" berasal dari edisi yang belum
  // diumumkan siapa pun.
  const live = state.events.filter((e) => ['OPEN', 'URGENT'].includes(statusOf(e)));
  const soon = state.events.filter((e) => statusOf(e) === 'URGENT').length;
  const proj = state.events.filter((e) => statusOf(e) === 'PROJECTED');

  const money = fmtRupiah(live.reduce((sum, e) => sum + (Number(e.prizeValue) || 0), 0));
  const decimals = money.fig.includes(',') ? 1 : 0;

  countUp($('#fig-open'), live.length);
  countUp($('#fig-soon'), soon);
  countUp($('#fig-prize'), parseFloat(money.fig.replace(',', '.')), decimals);
  $('#fig-prize-unit').textContent = money.unit;
  countUp($('#fig-proj'), proj.length);
  $('#fig-soon').closest('.ledger-row').classList.toggle('is-hot', soon > 0);
}

function startCountdown(deadline) {
  clearInterval(cdTimer);
  const host = $('#countdown');
  if (!host) return;

  const target = parseLocal(deadline);
  target.setHours(23, 59, 59, 999); // tenggat berakhir di akhir hari

  const units = [['d', 'hari'], ['h', 'jam'], ['m', 'menit'], ['s', 'detik']];
  host.innerHTML = units
    .map(([k, l], i) => `${i ? '<span class="cd-sep">:</span>' : ''}
      <span class="cd-unit"><span class="cd-num" data-cd="${k}">--</span><span class="cd-lbl">${l}</span></span>`)
    .join('');

  const cells = {};
  units.forEach(([k]) => { cells[k] = host.querySelector(`[data-cd="${k}"]`); });

  const tick = () => {
    let diff = Math.max(0, target - Date.now());
    const d = Math.floor(diff / 86400000); diff -= d * 86400000;
    const h = Math.floor(diff / 3600000);  diff -= h * 3600000;
    const m = Math.floor(diff / 60000);    diff -= m * 60000;
    const s = Math.floor(diff / 1000);

    host.classList.toggle('is-hot', d <= 7);
    const vals = { d: String(d).padStart(2, '0'), h: String(h).padStart(2, '0'), m: String(m).padStart(2, '0'), s: String(s).padStart(2, '0') };
    for (const k in vals) {
      if (cells[k].textContent !== vals[k]) {
        cells[k].textContent = vals[k];
        if (k === 's' || k === 'm') bump(cells[k]); // hanya kolom cepat yang beranimasi
      }
    }
  };
  tick();
  cdTimer = setInterval(tick, 1000);
}

/* ---------- Saringan ---------- */
/* Penghitung chip bersifat KONTEKSTUAL: angka status dihitung di dalam
   kategori yang sedang aktif, dan sebaliknya. Menghitung keduanya secara
   terpisah membuat chip menjanjikan hasil yang tidak ada -- "Arsip 3"
   lalu "Mendesak 2" berujung nol tanpa penjelasan apa pun. */
function renderFilters() {
  const forStatus = state.events.filter((e) => categoryMatches(e, state.category) && textMatches(e));
  const forCategory = state.events.filter((e) => statusMatches(e, state.status) && textMatches(e));

  const cls = (n, on) => (n === 0 && !on ? 'chip is-void' : 'chip');

  $('#status-filters').innerHTML = STATUS_FILTERS.map((f) => {
    const n = forStatus.filter((e) => statusMatches(e, f.id)).length;
    const on = state.status === f.id;
    return `<button type="button" class="${cls(n, on)}${f.hot ? ' chip-hot' : ''}" data-status="${f.id}" aria-pressed="${on}">
      ${esc(f.label)}<span class="chip-n">${n}</span></button>`;
  }).join('');

  const present = Object.keys(CATEGORIES).filter((k) => state.events.some((e) => e.category === k));
  const allOn = state.category === 'all';
  $('#category-filters').innerHTML = [
    `<button type="button" class="${cls(forCategory.length, allOn)}" data-category="all" aria-pressed="${allOn}">
      Semua kategori<span class="chip-n">${forCategory.length}</span></button>`,
    ...present.map((k) => {
      const n = forCategory.filter((e) => e.category === k).length;
      const on = state.category === k;
      return `<button type="button" class="${cls(n, on)}" data-category="${k}" aria-pressed="${on}">
        <span class="chip-dot" style="color:var(--${CATEGORIES[k].key})"></span>${esc(CATEGORIES[k].label)}<span class="chip-n">${n}</span>
      </button>`;
    }),
  ].join('');
}

function syncResultLine(n) {
  const total = state.events.length;
  const active = state.q || state.status !== 'all' || state.category !== 'all';
  $('#result-count').textContent = active
    ? `${n} dari ${total} catatan cocok`
    : `${total} catatan terpetakan`;
  $('#btn-reset').hidden = !active;
}

/* ---------- Pengalihan tampilan ---------- */
const VIEW_HASH = { agenda: '#agenda', calendar: '#kalender', cards: '#kartu' };
const HASH_VIEW = { '#agenda': 'agenda', '#kalender': 'calendar', '#kartu': 'cards' };

function setView(view, { animate = true, push = true } = {}) {
  if (view === state.view || !VIEW_HASH[view]) return;
  const from = $(`#view-${state.view}`);
  state.view = view;
  if (push && location.hash !== VIEW_HASH[view]) history.replaceState(null, '', VIEW_HASH[view]);

  $$('.seg').forEach((b) => {
    const on = b.dataset.view === view;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', String(on));
  });
  moveSegInk();

  const swap = () => {
    $$('.view').forEach((v) => { v.hidden = v.id !== `view-${view}`; });
    renderView();
  };

  if (animate && !reduceMotion.matches && from) {
    // keluar lebih cepat daripada masuk
    const a = from.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }],
      { duration: 110, easing: 'cubic-bezier(.4,0,1,1)' });
    a.finished.then(swap).catch(swap);
  } else {
    swap();
  }
}

function moveSegInk() {
  const ink = $('#seg-ink');
  const active = $('.seg.is-on');
  if (!ink || !active) return;
  ink.style.width = `${active.offsetWidth}px`;
  ink.style.transform = `translateX(${active.offsetLeft - 3}px)`;
}

function renderView() {
  const list = filtered();
  syncResultLine(list.length);
  if (state.view === 'agenda') renderAgenda(list);
  else if (state.view === 'calendar') renderCalendar(list);
  else renderCards(list);
}

/* ---------- AGENDA ---------- */
/** Kelompokkan baris per bulan dengan penanda lengket. */
function monthGroups(list, dim) {
  let html = '', key = '';
  list.forEach((ev) => {
    const d = parseLocal(anchorDate(ev));
    const k = d ? `${d.getFullYear()}-${d.getMonth()}` : 'x';
    if (k !== key) {
      key = k;
      const n = list.filter((e) => {
        const x = parseLocal(anchorDate(e));
        return (x ? `${x.getFullYear()}-${x.getMonth()}` : 'x') === k;
      }).length;
      html += `<h2 class="month-rule">${d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : 'Tanpa tanggal'}<span class="mr-n">${n}</span></h2>`;
    }
    html += agendaRow(ev, dim);
  });
  return html;
}

function renderAgenda(list) {
  const host = $('#agenda-body');
  if (!list.length) { host.innerHTML = emptyState(); return; }

  const today = ymd(todayLocal());
  const future = list.filter((e) => anchorDate(e) >= today);
  const past = list.filter((e) => anchorDate(e) < today).reverse(); // terbaru dulu

  let html = '';

  if (future.length) {
    html += `<div class="today-rule">Hari ini · ${esc(fmtDate(today))}</div>`;
    html += monthGroups(future, false);
  }

  if (past.length) {
    // Kalau pengguna memang meminta arsip — atau tidak ada apa pun di depan —
    // tampilkan langsung. Menyembunyikannya di disclosure tertutup membuat
    // layar terlihat kosong padahal penghitung bilang ada yang cocok.
    const asked = state.status === 'archive';
    if (asked || !future.length) {
      if (future.length) html += `<div class="past-rule">Sudah lewat</div>`;
      html += monthGroups(past, !asked);
    } else {
      html += `<details class="archive"${state.archiveOpen ? ' open' : ''}>
        <summary>Arsip &amp; tenggat terlewat (${past.length})</summary>
        <div>${monthGroups(past, true)}</div>
      </details>`;
    }
  }

  host.innerHTML = html;
  reveal($$('.row', host).slice(0, 22));
}

function agendaRow(ev, isPast = false) {
  const d = parseLocal(anchorDate(ev));
  const s = statusOf(ev);
  const hot = s === 'URGENT';
  const cat = catMeta(ev);

  return `
  <article class="row${hot ? ' is-hot' : ''}${isPast ? ' is-past' : ''}">
    <div class="row-date">
      <span class="d">${d ? String(d.getDate()).padStart(2, '0') : '--'}</span>
      <span class="m">${d ? MONTHS_SHORT[d.getMonth()] : ''}</span>
      <span class="y">${d ? d.getFullYear() : ''}</span>
    </div>
    <div class="row-main">
      <h3 class="row-title"><button type="button" data-open="${esc(ev.id)}">${esc(ev.title)}</button></h3>
      <p class="row-org">${esc(ev.organizer || '')} <span style="color:var(--line-3)">·</span> ${esc(cat.label)}</p>
      <div class="row-meta">
        ${ev.prize ? `<span><svg class="ico" aria-hidden="true"><use href="#i-money"/></svg><span class="prize">${esc(ev.prize)}</span></span>` : ''}
        ${ev.location ? `<span><svg class="ico" aria-hidden="true"><use href="#i-pin"/></svg>${esc(ev.location)}</span>` : ''}
        ${ev.target ? `<span><svg class="ico" aria-hidden="true"><use href="#i-users"/></svg>${esc(ev.target)}</span>` : ''}
      </div>
    </div>
    <div class="row-end">
      ${badge(ev)}
      ${tally(ev)}
      <div class="row-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-open="${esc(ev.id)}">Rincian</button>
        ${ev.website ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.website)}" target="_blank" rel="noopener" aria-label="Buka situs ${esc(ev.title)}">
          <svg class="ico" aria-hidden="true"><use href="#i-external"/></svg></a>` : ''}
      </div>
    </div>
  </article>`;
}

/* Keadaan kosong menyebut saringan mana yang sedang menihilkan hasil dan
   menawarkan melepasnya satu per satu, bukan sekadar "coba longgarkan". */
function emptyState() {
  const active = [];
  if (state.status !== 'all') {
    active.push({ axis: 'status', label: `status "${STATUS_FILTERS.find((f) => f.id === state.status).label}"` });
  }
  if (state.category !== 'all') {
    active.push({ axis: 'category', label: `kategori "${CATEGORIES[state.category].label}"` });
  }
  if (state.q) active.push({ axis: 'q', label: `kata kunci "${state.q}"` });

  const desc = active.length
    ? `Tidak ada catatan yang sekaligus memenuhi ${active.map((a) => esc(a.label)).join(' dan ')}.`
    : 'Belum ada ajang tercatat dalam lintasan.';

  const drops = active.length > 1
    ? active.map((a) => `<button type="button" class="btn btn-ghost btn-sm" data-clear="${a.axis}">Lepas ${esc(a.label)}</button>`).join('')
    : '';

  return `<div class="empty">
    <svg class="ico" aria-hidden="true"><use href="#i-inbox"/></svg>
    <h3>Tidak ada yang cocok</h3>
    <p>${desc}</p>
    <div class="empty-acts">
      ${drops}
      <button type="button" class="btn btn-${active.length > 1 ? 'ghost' : 'solid'} btn-sm" data-reset>Atur ulang semua</button>
    </div>
  </div>`;
}

/* ---------- KALENDER ----------
   Data menyimpan startDate/endDate yang bisa membentang 3 bulan. Menggambar
   itu sebagai batang kontinu membanjiri kisi DAN menyesatkan: endDate adalah
   hari final, bukan "acara berjalan 100 hari". Jadi yang ditandai hanya
   tanggal yang benar-benar perlu ditindaklanjuti.                          */
const MAX_MARKS = 3;
const MARKS = {
  TGT:     { label: 'TGT', title: 'tenggat pendaftaran', cls: 'm-deadline' },
  MULAI:   { label: 'MUL', title: 'mulai pelaksanaan',   cls: 'm-start' },
  SELESAI: { label: 'SEL', title: 'hari terakhir',       cls: 'm-end' },
};

function marksFor(list, dateStr) {
  const out = [];
  list.forEach((ev) => {
    if (ev.deadline === dateStr) out.push({ ev, kind: 'TGT' });
    if (ev.startDate === dateStr && ev.startDate !== ev.deadline) out.push({ ev, kind: 'MULAI' });
    if (ev.endDate === dateStr && ev.endDate !== ev.startDate) out.push({ ev, kind: 'SELESAI' });
  });
  const order = { TGT: 0, SELESAI: 1, MULAI: 2 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

function renderCalendar(list) {
  const { calYear: y, calMonth: m } = state;
  $('#cal-title').innerHTML = `${MONTHS[m]} <span class="y">${y}</span>`;

  let lead = new Date(y, m, 1).getDay() - 1; // Senin kolom pertama
  if (lead < 0) lead = 6;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cellCount = Math.ceil((lead + daysInMonth) / 7) * 7; // selalu baris penuh
  const today = ymd(todayLocal());

  let html = '';
  for (let i = 0; i < cellCount; i++) {
    const d = new Date(y, m, 1 - lead + i);
    const str = ymd(d);
    const inMonth = d.getMonth() === m && d.getFullYear() === y;
    const weekend = i % 7 >= 5;
    const marks = inMonth ? marksFor(list, str) : [];
    const shown = marks.slice(0, MAX_MARKS);
    const rest = marks.length - shown.length;

    html += `<div class="cal-cell${inMonth ? '' : ' is-out'}${weekend ? ' is-weekend' : ''}${str === today ? ' is-today' : ''}"${inMonth ? ` data-date="${str}"` : ''}>
      <div class="cal-head">
        <span class="cal-num">${String(d.getDate()).padStart(2, '0')}</span>
        ${inMonth ? `<button type="button" class="cal-add" data-add="${str}" aria-label="Catat ajang pada ${esc(fmtDate(str))}"><svg class="ico" aria-hidden="true"><use href="#i-plus"/></svg></button>` : ''}
      </div>
      ${shown.length ? `<div class="cal-stack">${shown.map((mk) => {
        const meta = MARKS[mk.kind];
        return `<button type="button" class="cal-mark ${meta.cls} ${catMeta(mk.ev).key}" data-open="${esc(mk.ev.id)}"
          title="${esc(mk.ev.title)} — ${meta.title}"><span class="when">${meta.label}</span><span class="mt">${esc(mk.ev.title)}</span></button>`;
      }).join('')}${rest > 0 ? `<button type="button" class="cal-more" data-day="${str}">+${rest} lagi</button>` : ''}</div>` : ''}
    </div>`;
  }

  const grid = $('#cal-grid');
  grid.innerHTML = html;
  if (!reduceMotion.matches) {
    grid.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
}

function shiftMonth(delta) {
  const d = new Date(state.calYear, state.calMonth + delta, 1);
  state.calYear = d.getFullYear();
  state.calMonth = d.getMonth();
  renderCalendar(filtered());
}

/* ---------- KARTU ---------- */
function renderCards(list) {
  const host = $('#cards-body');
  if (!list.length) { host.innerHTML = emptyState(); return; }

  host.innerHTML = displayOrder(list).map((ev) => {
    const st = statusOf(ev);
    const tags = (ev.tags || []).slice(0, 4).map((t) => esc(t)).join(' · ');
    return `
    <article class="card${st === 'URGENT' ? ' is-hot' : ''}${st === 'CLOSED' ? ' is-done' : ''}">
      <div class="card-top">${badge(ev)}${tally(ev)}</div>
      <div>
        <h3 class="card-title"><button type="button" data-open="${esc(ev.id)}">${esc(ev.title)}</button></h3>
        <p class="card-org">${esc(ev.organizer || '')}</p>
      </div>
      <div class="card-prize">
        <span class="micro">Hadiah / hibah</span>
        <p class="prize-val mono">${esc(ev.prize || 'Tidak disebutkan')}</p>
      </div>
      <dl class="card-figs">
        <div><dt>Tenggat</dt><dd>${esc(fmtDateOf(ev, ev.deadline))}</dd></div>
        <div><dt>Lokasi</dt><dd>${esc(ev.location || 'Daring')}</dd></div>
      </dl>
      ${tags ? `<p class="card-tags">${tags}</p>` : ''}
      <div class="card-foot">
        <button type="button" class="btn btn-ghost btn-sm" data-open="${esc(ev.id)}">Rincian</button>
        ${ev.website ? `<a class="btn btn-ghost btn-sm" href="${esc(ev.website)}" target="_blank" rel="noopener">
          <svg class="ico" aria-hidden="true"><use href="#i-external"/></svg>Situs</a>` : ''}
      </div>
    </article>`;
  }).join('');

  reveal($$('.card', host).slice(0, 24));
}

/* ---------- SHEET ---------- */
let lastFocus = null;

function openSheet(el) {
  lastFocus = document.activeElement;
  el.hidden = false;
  document.body.style.overflow = 'hidden';
  // Formulir: fokus ke kolom pertama. Sheet baca-saja: fokus ke wadah dialog
  // agar pembaca layar mengumumkan judulnya dari awal.
  const field = el.querySelector('input:not([type=hidden]), select, textarea');
  (field || el.querySelector('.sheet')).focus({ preventScroll: true });
}

function closeSheet(el) {
  if (!el || el.hidden) return;
  el.classList.add('is-closing');
  const done = () => {
    el.classList.remove('is-closing');
    el.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  };
  reduceMotion.matches ? done() : setTimeout(done, 150);
}

const openSheetEl = () => $$('.overlay').find((o) => !o.hidden);

function trapFocus(e) {
  const sheet = openSheetEl();
  if (!sheet || e.key !== 'Tab') return;
  const f = $$('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', sheet)
    .filter((n) => n.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function openDetail(id) {
  const ev = byId(id);
  if (!ev) return;
  const dl = ev.deadline ? daysLeft(ev.deadline) : null;
  const cat = catMeta(ev);

  let cd = '';
  if (dl !== null && dl >= 0 && statusOf(ev) !== 'CLOSED') {
    cd = `<div class="detail-cd${dl > 14 ? ' is-cool' : ''}">
      <span class="n">${dl === 0 ? 'Hari ini' : dl}</span>
      <span class="t">${dl === 0 ? 'adalah hari terakhir pendaftaran' : `hari lagi sebelum pendaftaran ditutup`}</span></div>`;
  } else if (dl !== null && dl < 0) {
    cd = `<div class="detail-cd is-cool"><span class="n">${Math.abs(dl)}</span><span class="t">hari sejak tenggat terlewat</span></div>`;
  }

  $('#detail-body').innerHTML = `
    <div class="detail-head">${badge(ev)}<span class="micro">${esc(cat.label)}</span></div>
    <h2 class="sheet-title" id="detail-title">${esc(ev.title)}</h2>
    <p class="detail-org">${esc(ev.organizer || '')}</p>
    ${cd}
    <dl class="dl">
      <div><dt>Hadiah</dt><dd class="prize">${esc(ev.prize || 'Tidak disebutkan')}</dd></div>
      <div><dt>Tenggat daftar</dt><dd>${esc(fmtDateOf(ev, ev.deadline))}</dd></div>
      ${ev.startDate ? `<div><dt>Pelaksanaan</dt><dd>${esc(fmtDate(ev.startDate))}${ev.endDate ? ` – ${esc(fmtDate(ev.endDate))}` : ''}</dd></div>` : ''}
      <div><dt>Lokasi</dt><dd>${esc(ev.location || 'Daring / nasional')}</dd></div>
      <div><dt>Peserta</dt><dd>${esc(ev.target || 'Umum')}</dd></div>
      <div><dt>Tema</dt><dd>${esc(ev.theme || '—')}</dd></div>
      ${ev.social ? `<div><dt>Sosial media</dt><dd>${esc(ev.social)}</dd></div>` : ''}
      ${(ev.tags || []).length ? `<div><dt>Label</dt><dd>${(ev.tags).map(esc).join(' · ')}</dd></div>` : ''}
      ${ev.verified ? `<div><dt>Diverifikasi</dt><dd>${esc(fmtDate(ev.verified))} dari situs resmi</dd></div>` : ''}
    </dl>
    ${isProjected(ev) ? `<p class="caveat">
      <svg class="ico" aria-hidden="true"><use href="#i-alert"/></svg>
      <span><strong>Tanggal belum resmi.</strong> ${ev.basis ? esc(ev.basis) : 'Tidak ada catatan dasar proyeksi pada entri ini — perlu dikonfirmasi ke penyelenggara.'}</span></p>` : ''}
    <div class="detail-foot">
      ${ev.website ? `<a class="btn btn-solid" href="${esc(ev.website)}" target="_blank" rel="noopener">
        <svg class="ico" aria-hidden="true"><use href="#i-external"/></svg>Buka portal resmi</a>` : ''}
      <button type="button" class="btn btn-ghost" data-copy="${esc(ev.website || location.href)}">
        <svg class="ico" aria-hidden="true"><use href="#i-link"/></svg>Salin tautan</button>
    </div>`;
  openSheet($('#sheet-detail'));
}

/** Daftar seluruh ajang pada satu tanggal — dipakai oleh "+N lainnya" dan ketukan di ponsel. */
function openDay(dateStr) {
  const hits = marksFor(filtered(), dateStr);

  $('#detail-body').innerHTML = `
    <p class="micro">Agenda tanggal</p>
    <h2 class="sheet-title" id="detail-title">${esc(fmtDate(dateStr))}</h2>
    ${hits.length ? hits.map(({ ev, kind }) => `
      <article class="row" style="grid-template-columns:minmax(0,1fr) auto;padding-left:0">
        <div class="row-main">
          <h3 class="row-title"><button type="button" data-open="${esc(ev.id)}">${esc(ev.title)}</button></h3>
          <p class="row-org">${esc(ev.organizer || '')}</p>
          <div class="row-meta"><span class="prize">${esc(ev.prize || '')}</span></div>
        </div>
        <div class="row-end">${badge(ev)}<span class="tally${kind === 'TGT' ? ' is-hot' : ''}">${MARKS[kind].title}</span></div>
      </article>`).join('')
      : `<p class="empty" style="padding:var(--s5) 0"><svg class="ico" aria-hidden="true"><use href="#i-inbox"/></svg>Belum ada ajang tercatat pada tanggal ini.</p>`}
    <div class="detail-foot" style="margin-top:var(--s4)">
      <button type="button" class="btn btn-ghost" data-add="${esc(dateStr)}">
        <svg class="ico" aria-hidden="true"><use href="#i-plus"/></svg>Catat ajang pada tanggal ini</button>
    </div>`;
  openSheet($('#sheet-detail'));
}

function openAdd(prefill = '') {
  closeSheet($('#sheet-detail'));
  const el = $('#sheet-add');
  if (prefill) $('#f-deadline').value = prefill;
  else if (!$('#f-deadline').value) $('#f-deadline').value = ymd(todayLocal());
  setTimeout(() => openSheet(el), $('#sheet-detail').hidden ? 0 : 160);
}

/* ---------- TOAST ---------- */
function toast(msg, kind = 'ok') {
  const el = document.createElement('div');
  el.className = `toast${kind === 'err' ? ' is-err' : ''}`;
  el.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${kind === 'err' ? 'alert' : 'check'}"/></svg><span>${esc(msg)}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

/* ---------- FORMULIR ---------- */
function fieldError(id, msg) {
  const inp = $(`#${id}`);
  const err = $(`[data-err-for="${id}"]`);
  inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
  err.hidden = !msg;
  err.textContent = msg || '';
  return !msg;
}

async function submitEvent(e) {
  e.preventDefault();
  const title = $('#f-title').value.trim();
  const org = $('#f-org').value.trim();
  const deadline = $('#f-deadline').value;

  const ok = [
    fieldError('f-title', title ? '' : 'Nama ajang wajib diisi.'),
    fieldError('f-org', org ? '' : 'Penyelenggara wajib diisi.'),
    fieldError('f-deadline', deadline ? '' : 'Tenggat pendaftaran wajib diisi.'),
  ].every(Boolean);

  if (!ok) { $('#form-add [aria-invalid="true"]')?.focus(); return; }

  const cat = $('#f-cat').value;
  const payload = {
    title, organizer: org, category: cat,
    categoryLabel: CATEGORIES[cat]?.label || 'Catatan sendiri',
    deadline,
    prize: $('#f-prize').value.trim() || 'Tidak disebutkan',
    prizeValue: guessPrizeValue($('#f-prize').value),
    theme: $('#f-theme').value.trim(),
    website: $('#f-web').value.trim(),
    status: 'OPEN',
    tags: ['Catatan sendiri'],
  };

  const btn = $('#btn-save');
  btn.disabled = true;
  btn.textContent = 'Menyimpan…';

  try {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    $('#form-add').reset();
    closeSheet($('#sheet-add'));
    await loadEvents();
    toast(`"${title}" masuk ke lintasan`);
  } catch (err) {
    console.error(err);
    toast('Gagal menyimpan ajang', 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan ke lintasan';
  }
}

/** Menebak nominal dari teks hadiah agar ledger tetap akurat. */
function guessPrizeValue(text) {
  if (!text) return 0;
  const s = text.toLowerCase().replace(/\./g, '').replace(/,/g, '.');
  const m = s.match(/(\d+(?:\.\d+)?)\s*(miliar|milyar|m\b|juta|jt\b|ribu|k\b)?/);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const unit = m[2] || '';
  if (/miliar|milyar/.test(unit)) return n * 1e9;
  if (/juta|jt/.test(unit)) return n * 1e6;
  if (/ribu|k/.test(unit)) return n * 1e3;
  return n;
}

/* ---------- JAM & KESEHATAN LAYANAN ---------- */
function startClock() {
  const el = $('#clock');
  const tick = () => {
    const n = new Date();
    el.dateTime = n.toISOString();
    el.textContent = n.toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short' })
      + ' · ' + n.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  };
  tick();
  setInterval(tick, 30000);
}

async function checkHealth() {
  const dot = $('#health-dot'), txt = $('#health-text');
  try {
    const res = await fetch('/api/health');
    const j = await res.json();
    dot.className = 'dot is-up';
    const mins = Math.floor(j.uptime / 60);
    txt.textContent = `layanan aktif di porta ${j.port} · ${mins < 60 ? `${mins} menit` : `${Math.floor(mins / 60)} jam`}`;
  } catch {
    dot.className = 'dot is-down';
    txt.textContent = 'layanan tidak merespons';
  }
}

/* ---------- PENGIKAT PERISTIWA ---------- */
function bind() {
  // Pencarian dengan jeda ketik
  let t;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.q = e.target.value.trim().toLowerCase();
      renderFilters();
      renderView();
    }, 140);
  });

  $$('.seg').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  $('#cal-prev').addEventListener('click', () => shiftMonth(-1));
  $('#cal-next').addEventListener('click', () => shiftMonth(1));
  $('#cal-today').addEventListener('click', () => {
    const n = todayLocal();
    state.calYear = n.getFullYear(); state.calMonth = n.getMonth();
    renderCalendar(filtered());
  });

  $('#btn-add').addEventListener('click', () => openAdd());
  $('#btn-export').addEventListener('click', () => {
    location.href = '/api/export-ics';
    toast('Berkas .ics sedang diunduh');
  });
  $('#btn-reset').addEventListener('click', resetFilters);
  $('#form-add').addEventListener('submit', submitEvent);

  // Satu pendengar untuk seluruh dokumen — tidak ada onclick di markup,
  // tidak ada JSON yang ditanam ke atribut HTML.
  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-open]');
    if (openBtn) { e.preventDefault(); openDetail(openBtn.dataset.open); return; }

    const addBtn = e.target.closest('[data-add]');
    if (addBtn) { e.preventDefault(); openAdd(addBtn.dataset.add); return; }

    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) { openDay(dayBtn.dataset.day); return; }

    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      navigator.clipboard.writeText(copyBtn.dataset.copy)
        .then(() => toast('Tautan disalin'))
        .catch(() => toast('Peramban menolak akses papan klip', 'err'));
      return;
    }

    const chipS = e.target.closest('[data-status]');
    if (chipS) { state.status = chipS.dataset.status; renderFilters(); renderView(); return; }

    const chipC = e.target.closest('[data-category]');
    if (chipC) { state.category = chipC.dataset.category; renderFilters(); renderView(); return; }

    if (e.target.closest('[data-reset]')) { resetFilters(); return; }

    const clear = e.target.closest('[data-clear]');
    if (clear) {
      const axis = clear.dataset.clear;
      if (axis === 'status') state.status = 'all';
      else if (axis === 'category') state.category = 'all';
      else if (axis === 'q') { state.q = ''; $('#search').value = ''; }
      renderFilters();
      renderView();
      return;
    }

    // Ketukan pada sel kalender di layar kecil membuka agenda tanggal
    const cell = e.target.closest('.cal-cell[data-date]');
    if (cell && innerWidth <= 760 && !e.target.closest('button')) { openDay(cell.dataset.date); return; }

    if (e.target.closest('[data-close]')) { closeSheet(e.target.closest('.overlay')); return; }
    if (e.target.classList.contains('overlay')) { closeSheet(e.target); }
  });

  $('#agenda-body').addEventListener('toggle', (e) => {
    if (e.target.classList.contains('archive')) state.archiveOpen = e.target.open;
  }, true);

  // Pintasan papan tik
  document.addEventListener('keydown', (e) => {
    trapFocus(e);

    if (e.key === 'Escape') {
      const sheet = openSheetEl();
      if (sheet) { closeSheet(sheet); return; }
      if (document.activeElement === $('#search')) { $('#search').blur(); }
      return;
    }

    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === '/' && !typing) { e.preventDefault(); $('#search').focus(); return; }
    if (typing || openSheetEl()) return;

    if (e.key === '1') setView('agenda');
    else if (e.key === '2') setView('calendar');
    else if (e.key === '3') setView('cards');
    else if (e.key.toLowerCase() === 'n') { e.preventDefault(); openAdd(); }
  });

  addEventListener('resize', moveSegInk);
  addEventListener('hashchange', () => {
    const v = HASH_VIEW[location.hash];
    if (v) setView(v, { push: false });
  });
  reduceMotion.addEventListener?.('change', () => renderView());
}

function resetFilters() {
  state.q = ''; state.status = 'all'; state.category = 'all';
  $('#search').value = '';
  renderFilters();
  renderView();
}

/* ---------- MULAI ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  bind();
  startClock();
  checkHealth();
  setInterval(checkHealth, 60000);
  await loadEvents();

  // Kalender dibuka pada bulan dengan tenggat terdekat, bukan bulan kosong.
  const next = state.events
    .filter((e) => e.deadline && daysLeft(e.deadline) >= 0)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  if (next) {
    const d = parseLocal(next.deadline);
    state.calYear = d.getFullYear();
    state.calMonth = d.getMonth();
  }

  const fromHash = HASH_VIEW[location.hash];
  if (fromHash) setView(fromHash, { animate: false, push: false });

  requestAnimationFrame(moveSegInk);
  document.fonts?.ready.then(moveSegInk);
});
