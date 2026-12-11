/* ============================================================
   SEEK CARE — HOME PAGE
   Stats loader + minor interactions. Backend swaps API.getStats().
   ============================================================ */

const API = (() => {
  const json = (data) => Promise.resolve({ data });

  return {
    async getStats() {
      // REAL:
      // return fetch('/api/stats').then(r => r.json());
      return json({
        records_created: { value: 1284, delta_pct: 12.4 },
        active_patients: { value: 342,  delta_pct: 4.1  },
        dispensed_today: { value: 27,   delta_pct: -2.0 },
      });
    },
  };
})();

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const STAT_MAP = {
  records:  'records_created',
  patients: 'active_patients',
  today:    'dispensed_today',
};

async function loadStats() {
  try {
    const { data } = await API.getStats();
    Object.entries(STAT_MAP).forEach(([key, apiKey]) => {
      const stat = data[apiKey];
      if (!stat) return;

      const valueEl = $(`[data-stat="${key}"]`);
      const deltaEl = $(`[data-stat-delta="${key}"]`);

      if (valueEl) {
        valueEl.textContent = Number(stat.value).toLocaleString();
      }

      if (deltaEl && typeof stat.delta_pct === 'number') {
        const up = stat.delta_pct >= 0;
        deltaEl.textContent = `${up ? '▲' : '▼'} ${Math.abs(stat.delta_pct).toFixed(1)}%`;
        deltaEl.classList.add(up ? 'stat__delta--up' : 'stat__delta--down');
      }
    });
  } catch (err) {
    console.error('Failed to load stats', err);
    Object.keys(STAT_MAP).forEach((key) => {
      const valueEl = $(`[data-stat="${key}"]`);
      const deltaEl = $(`[data-stat-delta="${key}"]`);
      if (valueEl) valueEl.textContent = '—';
      if (deltaEl) deltaEl.textContent = 'unavailable';
    });
  }
}

function boot() {
  // Pharmacist initial — will come from auth/session later
  $$('[data-pharmacist-initial]').forEach((el) => {
    el.textContent = 'CK';
  });

  loadStats();
}

document.addEventListener('DOMContentLoaded', boot);