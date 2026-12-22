import { SCREENS } from '../constants.js';
import { store } from '../state.js';
import { escapeHtml } from './components.js';

export function renderScreenPatient(container, state) {
  const currentName = state.record?.fullName || '';

  container.innerHTML = `
    <div class="flex-1 flex flex-col justify-between">
      <div class="p-4 md:p-6 space-y-5 max-w-xl mx-auto w-full">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 1 of 7</span>
          <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">Patient Setup</h2>
          <p class="text-xs text-slate-600 mt-1">
            Enter a fictional patient name for envelope labeling. Never enter real patient identifiers.
          </p>
        </div>

        <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <label for="patient-name-input" class="block text-sm font-bold text-slate-800">
            Patient Full Name <span class="text-rose-600">*</span>
          </label>
          <input
            id="patient-name-input"
            type="text"
            value="${escapeHtml(currentName)}"
            placeholder="e.g., Amina Okafor (Fictional)"
            class="touch-target w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            autocomplete="off"
          />
          <p id="patient-name-error" class="hidden text-xs font-semibold text-rose-600"></p>
        </div>
      </div>

      <div class="sticky-action-bar px-4 md:px-6 py-3 flex items-center justify-between gap-3">
        <button type="button" id="btn-patient-back" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">
          Back
        </button>
        <button type="button" id="btn-patient-next" class="touch-target flex-1 md:flex-none md:min-w-[240px] py-2.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold">
          Continue to Medication
        </button>
      </div>
    </div>
  `;

  const input = container.querySelector('#patient-name-input');
  const errEl = container.querySelector('#patient-name-error');

  container.querySelector('#btn-patient-back').addEventListener('click', () => {
    store.navigate(SCREENS.HOME);
  });

  const submit = () => {
    const val = input.value.trim();
    if (!val) {
      errEl.textContent = 'Patient full name is required before adding medications.';
      errEl.classList.remove('hidden');
      input.focus();
      return;
    }
    store.updatePatientName(val);
    store.setState({ editingMedId: null, currentScreen: SCREENS.MED_FORM });
  };

  container.querySelector('#btn-patient-next').addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else {
      errEl.classList.add('hidden');
    }
  });
}
