import { APP_NAME, APP_TAGLINE, SCREENS } from '../constants.js';
import { store } from '../state.js';
import { escapeHtml, showToast, showTestRunnerModal } from './components.js';

export function renderScreenHome(container, state) {
  const hasDraft = Boolean(state.record);
  const { simulateLookupOffline, simulateFoodOffline } = state.qaFlags;

  container.innerHTML = `
    <div class="p-4 md:p-8 flex-1 flex flex-col justify-between gap-6">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <!-- Left Column: Brand Hero & Primary CTAs -->
        <div class="space-y-4">
          <div class="bg-gradient-to-br from-teal-800 to-slate-900 text-white rounded-2xl p-6 shadow-lg">
            <div class="inline-flex items-center gap-2 bg-white/10 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase mb-3">
              <span>${escapeHtml(state.institutionName)}</span>
            </div>
            <h1 class="text-2xl md:text-3xl font-extrabold tracking-tight">${escapeHtml(APP_NAME)}</h1>
            <p class="text-teal-100 text-sm font-medium mt-1">${escapeHtml(APP_TAGLINE)}</p>
            <p class="text-slate-300 text-xs mt-3 leading-relaxed">
              Responsive dispensing communication system for phone, tablet, and desktop. Converts regimens into deterministic schedules, verified food guidance, and print-ready envelopes.
            </p>
          </div>

          ${hasDraft ? `
            <div class="bg-teal-50 border border-teal-200 rounded-xl p-4 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-[11px] font-bold uppercase tracking-wide text-teal-800">Active Session Draft</div>
                <div class="text-sm font-bold text-slate-900 truncate">${escapeHtml(state.record.fullName || 'Unnamed Patient')}</div>
                <div class="text-xs text-slate-600">${state.record.medications.length} medication(s)</div>
              </div>
              <button type="button" id="btn-resume-draft" class="touch-target px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 shrink-0">
                Resume
              </button>
            </div>
          ` : ''}

          <div class="space-y-3">
            <button type="button" id="btn-new-record" class="touch-target w-full py-3.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-base shadow-sm flex items-center justify-center gap-2 transition">
              <span>+ New Patient Record</span>
            </button>

            <button type="button" id="btn-load-sample" class="touch-target w-full py-3 px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition">
              <span>Load Sample Fictional Prescription</span>
            </button>
          </div>
        </div>

        <!-- Right Column: Institution Setup & Guardrails -->
        <div class="space-y-4">
          <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">Pharmacy / Institution Setup</div>
            <p class="text-[11px] text-slate-500">
              Pre-registered institution name printed on every dispensing envelope (locked and non-hideable).
            </p>
            <div class="flex gap-2">
              <input
                id="institution-name-input"
                type="text"
                value="${escapeHtml(state.institutionName)}"
                placeholder="e.g., Seek Care Pharmacy"
                class="touch-target flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              />
              <button type="button" id="btn-save-institution" class="touch-target px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
                Save
              </button>
            </div>
          </div>

          <div class="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
            <div class="font-bold text-slate-800">Pharmacist-in-the-Loop Guardrails</div>
            <p>• Deterministic interval math with 12-hour AM/PM display.</p>
            <p>• Not a CDSS: never diagnoses, prescribes, or checks drug interactions.</p>
            <p>• Saved medication names &amp; custom labels persist across sessions.</p>
          </div>

          <details class="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <summary class="touch-target px-4 py-3 text-xs font-bold text-slate-700 cursor-pointer select-none flex items-center justify-between bg-slate-50 hover:bg-slate-100">
              <span>Developer / QA Controls</span>
              <span class="text-slate-400">▼</span>
            </summary>
            <div class="p-4 space-y-3 border-t border-slate-200 text-xs">
              <label class="flex items-center justify-between gap-3 cursor-pointer touch-target">
                <span class="font-semibold text-slate-800">Simulate Medication Lookup Offline</span>
                <input type="checkbox" id="qa-toggle-lookup" class="w-5 h-5 accent-teal-700" ${simulateLookupOffline ? 'checked' : ''} />
              </label>
              <label class="flex items-center justify-between gap-3 cursor-pointer touch-target">
                <span class="font-semibold text-slate-800">Simulate Food Provider Offline</span>
                <input type="checkbox" id="qa-toggle-food" class="w-5 h-5 accent-teal-700" ${simulateFoodOffline ? 'checked' : ''} />
              </label>
              <div class="pt-2 border-t border-slate-100 flex gap-2">
                <button type="button" id="btn-run-tests" class="touch-target flex-1 py-2 px-3 rounded-lg bg-slate-900 text-white font-bold hover:bg-slate-800">
                  Run Automated Tests
                </button>
                <button type="button" id="btn-reset-demo" class="touch-target py-2 px-3 rounded-lg border border-rose-300 text-rose-700 font-bold hover:bg-rose-50">
                  Reset Demo
                </button>
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#btn-save-institution').addEventListener('click', () => {
    const val = container.querySelector('#institution-name-input').value;
    store.setInstitutionName(val);
    showToast('Pharmacy / Institution name saved', 'success');
  });

  container.querySelector('#btn-new-record').addEventListener('click', () => {
    store.startNewRecord('');
  });

  container.querySelector('#btn-load-sample').addEventListener('click', () => {
    store.loadSampleRecord();
    showToast('Loaded 3-medication fictional prescription', 'success');
  });

  container.querySelector('#btn-resume-draft')?.addEventListener('click', () => {
    const rec = store.getState().record;
    if (rec && rec.medications.length > 0) {
      store.navigate(SCREENS.REVIEW);
    } else if (rec && rec.fullName) {
      store.navigate(SCREENS.MED_FORM);
    } else {
      store.navigate(SCREENS.PATIENT);
    }
  });

  container.querySelector('#qa-toggle-lookup').addEventListener('change', (e) => {
    store.setQaFlag('simulateLookupOffline', e.target.checked);
  });

  container.querySelector('#qa-toggle-food').addEventListener('change', (e) => {
    store.setQaFlag('simulateFoodOffline', e.target.checked);
  });

  container.querySelector('#btn-run-tests').addEventListener('click', () => {
    showTestRunnerModal();
  });

  container.querySelector('#btn-reset-demo').addEventListener('click', () => {
    store.resetDemo();
    showToast('Demo session reset', 'info');
  });
}
