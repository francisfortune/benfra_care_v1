import { DOSAGE_FORMS, ENVELOPE_WATERMARK, SCHEDULE_MODES, SCREENS } from '../constants.js';
import { createEnvelopePresentation } from '../models.js';
import { store } from '../state.js';
import { escapeHtml, renderEnvelopeCardHtml, showToast } from './components.js';

export function renderScreenEnvelope(container, state) {
  const record = state.record;
  if (!record || record.medications.length === 0) {
    store.navigate(SCREENS.REVIEW);
    return;
  }

  const meds = record.medications;
  const activeMedId = meds.some((m) => m.id === state.activeEnvelopeMedId)
    ? state.activeEnvelopeMedId
    : meds[0].id;
  const activeMed = meds.find((m) => m.id === activeMedId);
  const pres = record.presentations[activeMed.id] || createEnvelopePresentation(activeMed.id);
  const assignment = record.codingAssignments[activeMed.id];

  const allSchedulesApproved = meds.every((m) => m.approvedSchedule?.status === 'approved');
  const noUnverifiedFood = meds.every((m) => m.foodInstruction?.status !== 'unverified');
  const canApprove = allSchedulesApproved && noUnverifiedFood;

  let initials = record.finalApproval?.pharmacistInitials || 'RPh';
  let confirmed = store.isRecordApprovalValid();

  const optionalToggles = [
    { key: 'showPatientName', label: 'Patient Name' },
    { key: 'showDosageForm', label: 'Dosage Form' },
    ...(activeMed.brandName ? [{ key: 'showBrandName', label: 'Brand Name' }] : []),
    { key: 'showFoodInstruction', label: 'Food Instruction' },
    { key: 'showAuxiliaryLabels', label: 'Auxiliary Labels' },
    ...(activeMed.dosageForm !== DOSAGE_FORMS.LIQUID && activeMed.scheduleMode !== SCHEDULE_MODES.WHEN_NECESSARY
      ? [{ key: 'showQuantityDetails', label: 'Quantity Details' }]
      : []),
    { key: 'showSunMoonIcons', label: 'Sun / Moon Icons' }
  ];

  const render = () => {
    const currentState = store.getState();
    const currentRecord = currentState.record;
    const currentPres = currentRecord.presentations[activeMed.id] || pres;

    container.innerHTML = `
      <div class="flex-1 flex flex-col justify-between">
        <div class="p-4 md:p-6 space-y-4">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 5 &amp; 6 of 7</span>
            <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">Envelope Editor &amp; Sign-Off</h2>
          </div>

          ${meds.length > 1 ? `
            <div class="flex gap-1.5 overflow-x-auto pb-1">
              ${meds.map((m) => {
                const a = currentRecord.codingAssignments[m.id];
                const isActive = m.id === activeMed.id;
                return `
                  <button type="button" data-switch-med="${escapeHtml(m.id)}" class="touch-target px-3 py-2 rounded-xl border text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 ${isActive ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700'}">
                    <span>[${escapeHtml(a?.alphabet || '?')}]</span>
                    <span>${escapeHtml(m.name)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}

          <!-- Responsive 2-Column Layout on Tablet & Desktop -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <!-- Left: Live WYSIWYG Envelope Preview -->
            <div>
              <div class="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">Live Envelope Preview</div>
              ${renderEnvelopeCardHtml(activeMed, currentPres, assignment, currentRecord.codingMode, {
                patientName: currentRecord.fullName,
                institutionName: currentState.institutionName
              })}
            </div>

            <!-- Right: Presentation Controls + Final Gate -->
            <div class="space-y-4">
              <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">Mandatory Elements (Locked)</div>
                <div class="flex flex-wrap gap-1.5 text-[11px] font-bold text-slate-600">
                  <span class="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">🔒 ${escapeHtml(currentState.institutionName)}</span>
                  <span class="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">🔒 Name &amp; Strength</span>
                  <span class="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">🔒 Schedule</span>
                  <span class="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">🔒 Colour / Code</span>
                  <span class="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">🔒 ${ENVELOPE_WATERMARK}</span>
                </div>

                <div class="pt-2 border-t border-slate-100">
                  <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700 mb-2">Optional Elements (Hide / Restore)</div>
                  <div class="flex flex-wrap gap-2">
                    ${optionalToggles.map((t) => {
                      const visible = currentPres[t.key] !== false;
                      return `
                        <button type="button" data-toggle-pres="${t.key}" class="touch-target px-3 py-1.5 rounded-xl border text-xs font-bold transition ${visible ? 'border-teal-700 bg-teal-50 text-teal-900' : 'border-slate-300 bg-slate-100 text-slate-500 line-through'}">
                          ${visible ? '× Hide ' : '+ Restore '}${escapeHtml(t.label)}
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              </div>

              <div class="bg-white border-2 ${canApprove ? 'border-teal-700' : 'border-rose-300'} rounded-xl p-4 space-y-3">
                <div class="text-xs font-extrabold uppercase tracking-wide text-slate-900">Final Pharmacist Verification Gate</div>

                <ul class="space-y-1 text-xs">
                  <li class="${allSchedulesApproved ? 'text-emerald-800 font-semibold' : 'text-rose-700 font-bold'}">
                    ${allSchedulesApproved ? '✓' : '✕'} All medications have approved schedules
                  </li>
                  <li class="${noUnverifiedFood ? 'text-emerald-800 font-semibold' : 'text-rose-700 font-bold'}">
                    ${noUnverifiedFood ? '✓' : '✕'} No unverified food instructions remain
                  </li>
                </ul>

                <div class="grid grid-cols-3 gap-2 items-center pt-1">
                  <label for="rph-initials" class="text-xs font-bold text-slate-700">Initials:</label>
                  <input id="rph-initials" type="text" maxlength="6" value="${escapeHtml(initials)}" class="touch-target col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold uppercase" />
                </div>

                <label class="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input id="rph-confirm-check" type="checkbox" class="mt-0.5 w-5 h-5 accent-teal-700 shrink-0" ${confirmed ? 'checked' : ''} ${!canApprove ? 'disabled' : ''} />
                  <span class="text-xs font-semibold text-slate-800 leading-snug">
                    I have verified all medication details, schedules, food guidance, and labels for this printout.
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <div class="sticky-action-bar px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <button type="button" id="btn-env-back" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700">
            Back
          </button>
          <button type="button" id="btn-env-print" class="touch-target flex-1 md:flex-none md:min-w-[260px] py-2.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold disabled:opacity-40" ${!(canApprove && confirmed) ? 'disabled' : ''}>
            Approve &amp; Open Print Preview
          </button>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-switch-med]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setState({ activeEnvelopeMedId: btn.getAttribute('data-switch-med') });
      });
    });

    container.querySelectorAll('[data-toggle-pres]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-toggle-pres');
        const nextVal = !(currentPres[key] !== false);
        store.updatePresentation(activeMed.id, { [key]: nextVal });
      });
    });

    container.querySelector('#rph-initials').addEventListener('input', (e) => {
      initials = e.target.value;
    });

    container.querySelector('#rph-confirm-check').addEventListener('change', (e) => {
      confirmed = e.target.checked;
      const printBtn = container.querySelector('#btn-env-print');
      if (printBtn) printBtn.disabled = !(canApprove && confirmed);
    });

    container.querySelector('#btn-env-back').addEventListener('click', () => {
      store.navigate(SCREENS.REVIEW);
    });

    container.querySelector('#btn-env-print').addEventListener('click', () => {
      if (!canApprove || !confirmed) return;
      store.approveFinalRecord(initials || 'RPh');
      store.navigate(SCREENS.PRINT);
      showToast('Record approved for printing', 'success');
    });
  };

  render();
}
