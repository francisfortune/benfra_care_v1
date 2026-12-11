/* ============================================================
   SEEK CARE — DASHBOARD HOME
   Account, greeting, KPIs (3 metrics), records table + cards.
   Backend seams: API.getAccount, API.getStats, API.getTodayRecords
   ============================================================ */

const API = (() => {
  const json = (data) => Promise.resolve({ data });

  return {
    async getAccount() {
      // REAL: return fetch('/api/account').then(r => r.json());
      return json({
        pharmacy: { name: 'Riverside Pharmacy', initials: 'RP' },
        staff:    { firstName: 'Chioma', fullName: 'Chioma Kalu', role: 'Pharmacist' },
      });
    },

    async getStats() {
      // REAL: return fetch('/api/stats').then(r => r.json());
      // `records_created` and `dispensed_today` must be scoped to the
      // currently signed-in pharmacist (staff.id), enforced server-side.
      return json({
        // Records created BY THIS PHARMACIST (any time period = today's activity feed, but counting all-time for you)
        records_created: { value: 42, delta_pct: 8.2, scope: 'staff' },
        // Active patients — patient whose medication course has not ended
        active_patients: { value: 18, delta_pct: 3.1, scope: 'pharmacy' },
        // Dispensed today — records this pharmacist marked as dispensed today
        dispensed_today: { value: 7, delta_pct: 12.0, scope: 'staff_today' },
      });
    },

    async getTodayRecords() {
      // REAL: return fetch('/api/records?scope=today&staff=self').then(r => r.json());
      return json([
        { id: 'r_101', patient: 'Jane A.',   ref: 'RX-2026-0042', meds: 2, status: 'verified', time: '09:14', color: 'var(--med-1)' },
        { id: 'r_102', patient: 'Marcus O.', ref: 'RX-2026-0041', meds: 1, status: 'printed',  time: '08:52', color: 'var(--med-3)' },
        { id: 'r_103', patient: 'Amara B.',  ref: 'RX-2026-0040', meds: 3, status: 'draft',    time: '08:37', color: 'var(--med-2)' },
        { id: 'r_104', patient: 'Tunde F.',  ref: 'RX-2026-0039', meds: 1, status: 'verified', time: '08:10', color: 'var(--med-5)' },
      ]);
    },
  };
})();

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const STAT_MAP = {
  records:  'records_created',
  patients: 'active_patients',
  today:    'dispensed_today',
};

const STATUS_LABEL = { draft: 'Draft', verified: 'Verified', printed: 'Printed' };

function esc(str = '') {
  return String(str).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function countUp(el, target, duration = 1000) {
  const start = performance.now();
  const to = Number(target) || 0;
  const ease = t => 1 - Math.pow(1 - t, 3);
  function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    el.textContent = Math.round(to * ease(t)).toLocaleString();
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function formatToday() {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short',
  });
}

function initialsOf(name = '') {
  return name.trim().split(/\s+/).map(p => p.charAt(0).toUpperCase()).join('').slice(0, 2) || 'SC';
}

/* ---------- Account ---------- */
async function loadAccount() {
  try {
    const { data } = await API.getAccount();
    const name = data?.pharmacy?.name || 'Pharmacy';
    const initials = data?.pharmacy?.initials || initialsOf(name);

    $$('[data-pharmacy-name]').forEach(el => { el.textContent = name; });
    $$('[data-pharmacy-initials]').forEach(el => { el.textContent = initials; });

    const first = data?.staff?.firstName || '';
    const title = $('[data-welcome-title]');
    if (title) title.textContent = first ? `Hello, ${first}` : 'Overview';

    const dateEl = $('[data-today-date]');
    if (dateEl) dateEl.textContent = formatToday();
  } catch (err) {
    console.error('Failed to load account', err);
  }
}

/* ---------- KPIs ---------- */
async function loadStats() {
  try {
    const { data } = await API.getStats();

    Object.entries(STAT_MAP).forEach(([key, apiKey]) => {
      const stat = data[apiKey];
      if (!stat) return;

      const valueEl = $(`[data-stat="${key}"]`);
      const deltaEl = $(`[data-stat-delta="${key}"]`);

      if (valueEl) {
        valueEl.innerHTML = '';
        countUp(valueEl, stat.value, 1000);
      }

      if (deltaEl) {
        if (typeof stat.delta_pct === 'number' && stat.delta_pct !== 0) {
          const up = stat.delta_pct >= 0;
          deltaEl.textContent = `${up ? '▲' : '▼'} ${Math.abs(stat.delta_pct).toFixed(1)}%`;
          deltaEl.classList.add(up ? 'kpi__delta--up' : 'kpi__delta--down');
        } else {
          deltaEl.textContent = stat.value > 0 ? 'today' : 'none';
        }
      }
    });
  } catch (err) {
    console.error('Failed to load stats', err);
    Object.keys(STAT_MAP).forEach(key => {
      const v = $(`[data-stat="${key}"]`);
      const d = $(`[data-stat-delta="${key}"]`);
      if (v) v.textContent = '—';
      if (d) d.textContent = 'unavailable';
    });
  }
}

/* ---------- Records ---------- */
function renderRecords(records) {
  const tableBody = $('#records-body');
  const cardsBody = $('#records-cards');

  if (!records.length) {
    const empty = `
      <div class="records-empty">
        <div class="records-empty__icon" aria-hidden="true">▤</div>
        <div class="records-empty__title">No records yet today</div>
        <div class="records-empty__lede">Start a dispensing record and it will show up here.</div>
        <a href="new.html" class="btn btn--primary">
          <span class="btn__icon">＋</span> New dispensing record
        </a>
      </div>
    `;
    if (tableBody) tableBody.innerHTML = `<div style="padding: var(--sp-8)">${empty}</div>`;
    if (cardsBody) cardsBody.innerHTML = empty;
    return;
  }

  if (tableBody) {
    tableBody.innerHTML = records.map(r => `
      <a class="records__row" href="record.html?id=${encodeURIComponent(r.id)}">
        <span class="r-patient">
          <span class="r-chip" style="background:${esc(r.color || 'var(--color-accent)')}"></span>
          <span><span class="r-name">${esc(r.patient)}</span></span>
        </span>
        <span class="r-ref">${esc(r.ref)}</span>
        <span class="r-meds">${r.meds} ${r.meds === 1 ? 'med' : 'meds'}</span>
        <span class="r-status r-status--${esc(r.status)}">${esc(STATUS_LABEL[r.status] || r.status)}</span>
        <span class="r-time">${esc(r.time)}</span>
      </a>
    `).join('');
  }

  if (cardsBody) {
    cardsBody.innerHTML = records.map(r => `
      <a class="record-card" href="record.html?id=${encodeURIComponent(r.id)}">
        <span class="r-chip" style="background:${esc(r.color || 'var(--color-accent)')}"></span>
        <span class="record-card__main">
          <span class="record-card__name">${esc(r.patient)}</span>
          <span class="record-card__meta">${esc(r.ref)} · ${esc(r.time)} · ${r.meds} ${r.meds === 1 ? 'med' : 'meds'}</span>
        </span>
        <span class="r-status r-status--${esc(r.status)}">${esc(STATUS_LABEL[r.status] || r.status)}</span>
      </a>
    `).join('');
  }
}

async function loadRecords() {
  try {
    const { data } = await API.getTodayRecords();
    renderRecords(data || []);
  } catch (err) {
    console.error('Failed to load records', err);
    renderRecords([]);
  }
}

function boot() {
  loadAccount();
  loadStats();
  loadRecords();
}

document.addEventListener('DOMContentLoaded', boot);