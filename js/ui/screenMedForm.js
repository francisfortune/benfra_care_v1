import {
  AUXILIARY_QUICK_CHIPS,
  DOSAGE_FORMS,
  DOSE_UNITS_BY_FORM,
  INTERVAL_PRESETS,
  SCHEDULE_MODES,
  SCREENS,
  START_TIME_QUICK_CHIPS,
  STRENGTH_UNITS
} from '../constants.js';
import {
  createMedicationRecord,
  getLocalTodayISO,
  validateMedicationInputs
} from '../models.js';
import { MedicationLookupProvider } from '../providers.js';
import { computeReferenceSchedule, computeSuggestedProposals, formatTime12h, classifyPeriod, parseLocalDateTime } from '../scheduler.js';
import { store } from '../state.js';
import { escapeHtml, showConfirmModal, showToast } from './components.js';
import { openFoodSheet } from './sheetFood.js';
import { openScheduleSheet } from './sheetSchedule.js';

let activeDraft = null;
let activeDraftMedId = null;

function getOrInitDraft(state) {
  const editingId = state.editingMedId;
  if (state.draftMed && activeDraftMedId === (editingId || '__new__')) {
    return state.draftMed;
  }
  if (editingId && state.record) {
    const existing = state.record.medications.find((m) => m.id === editingId);
    if (existing) {
      activeDraftMedId = editingId;
      activeDraft = JSON.parse(JSON.stringify(existing));
      return activeDraft;
    }
  }
  activeDraftMedId = '__new__';
  activeDraft = createMedicationRecord();
  return activeDraft;
}

export function clearMedFormDraft() {
  activeDraft = null;
  activeDraftMedId = null;
}

export function renderScreenMedForm(container, state) {
  const draft = getOrInitDraft(state);
  const isEditing = Boolean(state.editingMedId);
  let formErrors = {};
  let lookupTimer = null;

  const render = () => {
    const savedCustomLabels = store.getState().savedCustomAuxLabels || [];
    const isFixed = draft.scheduleMode === SCHEDULE_MODES.FIXED_INTERVAL;
    const isLiquid = draft.dosageForm === DOSAGE_FORMS.LIQUID;
    const rule = draft.frequencyRule || {
      preset: '8',
      intervalHours: 8,
      startDate: getLocalTodayISO(),
      startTime: '08:00',
      durationDays: 5
    };
    draft.frequencyRule = rule;

    const foodStatus = draft.foodInstruction?.status || 'none';
    const foodBadge =
      foodStatus === 'approved'
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Approved</span>`
        : foodStatus === 'omitted'
          ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">Omitted</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Not added</span>`;

    container.innerHTML = `
      <div class="flex-1 flex flex-col justify-between">
        <div class="p-4 md:p-6 space-y-4">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 2 of 7</span>
            <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">${isEditing ? 'Edit Medication' : 'Add Medication'}</h2>
          </div>

          <!-- Step A: Dosage Form First -->
          <section class="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">1. Select Dosage Form First</div>
            <div class="grid grid-cols-3 gap-2.5">
              ${[
                { id: DOSAGE_FORMS.TABLET, label: 'Tablet', sub: 'tablet(s)' },
                { id: DOSAGE_FORMS.CAPSULE, label: 'Capsule', sub: 'capsule(s)' },
                { id: DOSAGE_FORMS.LIQUID, label: 'Liquid', sub: 'mL' }
              ].map((f) => {
                const selected = draft.dosageForm === f.id;
                return `
                  <button type="button" data-dosage-form="${f.id}" class="touch-target p-3 rounded-xl border-2 text-center transition ${selected ? 'border-teal-700 bg-teal-50 text-teal-950' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}">
                    <div class="text-sm font-extrabold">${f.label}</div>
                    <div class="text-[10px] font-semibold text-slate-500">${f.sub}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </section>

          <!-- Responsive 2-column body on Tablet & Desktop -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <!-- Step B: Medication Details -->
            <section class="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">2. Medication Details</div>

              <!-- Name + Autocomplete -->
              <div class="relative">
                <label for="med-name-input" class="block text-xs font-bold text-slate-800 mb-1">
                  Medication Name <span class="text-rose-600">*</span>
                </label>
                <input
                  id="med-name-input"
                  type="text"
                  value="${escapeHtml(draft.name)}"
                  placeholder="Search previously entered or online..."
                  class="touch-target w-full px-3.5 py-2 rounded-xl border ${formErrors.name ? 'border-rose-500' : 'border-slate-300'} text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-600"
                  autocomplete="off"
                />
                ${formErrors.name ? `<p class="text-xs font-semibold text-rose-600 mt-1">${escapeHtml(formErrors.name)}</p>` : ''}
                <div id="med-lookup-dropdown" class="hidden absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-300 rounded-xl shadow-xl max-h-60 overflow-y-auto"></div>
              </div>

              <!-- Brand Name (Optional) -->
              <div>
                <label for="med-brand-input" class="block text-xs font-bold text-slate-800 mb-1">
                  Brand Name <span class="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="med-brand-input"
                  type="text"
                  value="${escapeHtml(draft.brandName || '')}"
                  placeholder="e.g., Amoxil, Augmentin..."
                  class="touch-target w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <!-- Strength -->
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label for="med-strength-val" class="block text-xs font-bold text-slate-800 mb-1">
                    Strength <span class="text-rose-600">*</span>
                  </label>
                  <input
                    id="med-strength-val"
                    type="number"
                    step="any"
                    min="0"
                    value="${escapeHtml(draft.strengthValue)}"
                    placeholder="${isLiquid ? '120' : '500'}"
                    class="touch-target w-full px-3 py-2 rounded-xl border ${formErrors.strengthValue ? 'border-rose-500' : 'border-slate-300'} text-sm font-semibold"
                  />
                  ${formErrors.strengthValue ? `<p class="text-[11px] font-semibold text-rose-600 mt-1">${escapeHtml(formErrors.strengthValue)}</p>` : ''}
                </div>
                <div>
                  <label for="med-strength-unit" class="block text-xs font-bold text-slate-800 mb-1">Unit</label>
                  <select id="med-strength-unit" class="touch-target w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white">
                    ${STRENGTH_UNITS.map((u) => `<option value="${u}" ${draft.strengthUnit === u ? 'selected' : ''}>${u}</option>`).join('')}
                  </select>
                </div>
              </div>

              <!-- Dose per administration -->
              <div>
                <label for="med-dose-val" class="block text-xs font-bold text-slate-800 mb-1">
                  Dose Per Administration <span class="text-rose-600">*</span>
                </label>
                <div class="flex items-center gap-2">
                  <input
                    id="med-dose-val"
                    type="number"
                    step="any"
                    min="0"
                    value="${escapeHtml(draft.doseValue)}"
                    class="touch-target flex-1 px-3 py-2 rounded-xl border ${formErrors.doseValue ? 'border-rose-500' : 'border-slate-300'} text-sm font-semibold"
                  />
                  <span class="touch-target inline-flex items-center px-3.5 rounded-xl bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-700">
                    ${escapeHtml(draft.doseUnit)}${draft.doseUnit === 'mL' ? '' : '(s)'}
                  </span>
                </div>
                ${formErrors.doseValue ? `<p class="text-[11px] font-semibold text-rose-600 mt-1">${escapeHtml(formErrors.doseValue)}</p>` : ''}
              </div>
            </section>

            <!-- Step C: Schedule Mode -->
            <section class="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">3. Schedule Mode</div>

              <div class="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                <button type="button" data-sched-mode="${SCHEDULE_MODES.FIXED_INTERVAL}" class="touch-target py-2 rounded-lg text-xs font-extrabold transition ${isFixed ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}">
                  Fixed Interval
                </button>
                <button type="button" data-sched-mode="${SCHEDULE_MODES.WHEN_NECESSARY}" class="touch-target py-2 rounded-lg text-xs font-extrabold transition ${!isFixed ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}">
                  When necessary
                </button>
              </div>

              ${isFixed ? `
                <div class="space-y-3">
                  <div>
                    <div class="text-xs font-bold text-slate-800 mb-1.5">Interval (Hours)</div>
                    <div class="grid grid-cols-3 gap-2">
                      ${INTERVAL_PRESETS.map((p) => {
                        const active = rule.preset === p;
                        return `
                          <button type="button" data-interval-preset="${p}" class="touch-target py-2 rounded-xl border text-xs font-extrabold ${active ? 'border-teal-700 bg-teal-50 text-teal-900' : 'border-slate-200 bg-white text-slate-700'}">
                            ${p === 'custom' ? 'Custom' : `${p}h`}
                          </button>
                        `;
                      }).join('')}
                    </div>
                  </div>

                  ${rule.preset === 'custom' ? `
                    <div>
                      <label for="med-custom-interval" class="block text-xs font-bold text-slate-800 mb-1">
                        Custom Interval Hours (decimals allowed, never rounded)
                      </label>
                      <input
                        id="med-custom-interval"
                        type="number"
                        step="any"
                        min="0.1"
                        value="${escapeHtml(rule.intervalHours)}"
                        placeholder="e.g., 7.5"
                        class="touch-target w-full px-3 py-2 rounded-xl border ${formErrors.intervalHours ? 'border-rose-500' : 'border-slate-300'} text-sm font-semibold"
                      />
                    </div>
                  ` : ''}
                  ${formErrors.intervalHours ? `<p class="text-[11px] font-semibold text-rose-600">${escapeHtml(formErrors.intervalHours)}</p>` : ''}

                  <div class="grid grid-cols-2 gap-2.5">
                    <div>
                      <label for="med-start-date" class="block text-xs font-bold text-slate-800 mb-1">Start Date</label>
                      <input id="med-start-date" type="date" value="${escapeHtml(rule.startDate)}" class="touch-target w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold" />
                    </div>
                    <div>
                      <label for="med-start-time" class="block text-xs font-bold text-slate-800 mb-1">Start Time (${formatTime12h(rule.startTime)})</label>
                      <input id="med-start-time" type="time" value="${escapeHtml(rule.startTime)}" class="touch-target w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold" />
                    </div>
                  </div>

                  <div>
                    <div class="text-[11px] font-semibold text-slate-500 mb-1">Quick Start-Time Chips</div>
                    <div class="flex flex-wrap gap-1.5">
                      ${START_TIME_QUICK_CHIPS.map((t) => `
                        <button type="button" data-quick-time="${t}" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold ${rule.startTime === t ? 'border-teal-700 bg-teal-50 text-teal-900' : 'border-slate-200 bg-slate-50 text-slate-700'}">
                          ${formatTime12h(t)}
                        </button>
                      `).join('')}
                    </div>
                  </div>

                  <div class="grid ${!isLiquid ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5">
                    <div>
                      <label for="med-duration-days" class="block text-xs font-bold text-slate-800 mb-1">Duration (Days)</label>
                      <input id="med-duration-days" type="number" min="1" max="30" step="1" value="${escapeHtml(rule.durationDays)}" class="touch-target w-full px-3 py-2 rounded-xl border ${formErrors.durationDays ? 'border-rose-500' : 'border-slate-300'} text-sm font-semibold" />
                      ${formErrors.durationDays ? `<p class="text-[11px] font-semibold text-rose-600 mt-1">${escapeHtml(formErrors.durationDays)}</p>` : ''}
                    </div>
                    ${!isLiquid ? `
                      <div>
                        <label for="med-envelope-qty" class="block text-xs font-bold text-slate-800 mb-1">Envelope Qty (Opt.)</label>
                        <input id="med-envelope-qty" type="number" min="1" step="1" value="${draft.envelopeQuantity ?? ''}" placeholder="e.g., 15" class="touch-target w-full px-3 py-2 rounded-xl border ${formErrors.envelopeQuantity ? 'border-rose-500' : 'border-slate-300'} text-sm font-semibold" />
                        ${formErrors.envelopeQuantity ? `<p class="text-[11px] font-semibold text-rose-600 mt-1">${escapeHtml(formErrors.envelopeQuantity)}</p>` : ''}
                      </div>
                    ` : ''}
                  </div>

                  <div class="pt-1">
                    <button type="button" id="btn-review-schedule-options" class="touch-target w-full py-2.5 px-4 rounded-xl border-2 border-teal-700 text-teal-800 font-bold text-xs hover:bg-teal-50">
                      Review schedule options
                    </button>
                    ${draft.schedule ? `
                      <div id="schedule-summary">
                        ${escapeHtml(draft.schedule.label)} · ${draft.schedule.totals.scheduled} doses · Start ${escapeHtml(draft.schedule.input.startTime)}${draft.schedule.warning ? ` · ${escapeHtml(draft.schedule.warning)}` : ''}
                      </div>
                    ` : '<div id="schedule-summary" class="hidden"></div>'}
                  </div>
                </div>
              ` : `
                <div class="space-y-2">
                  <label for="med-wn-phrase" class="block text-xs font-bold text-slate-800">
                    Approved Usage Instruction <span class="text-rose-600">*</span>
                  </label>
                  <textarea
                    id="med-wn-phrase"
                    rows="3"
                    placeholder="e.g., Take 1 tablet when necessary for discomfort. Do not exceed 4 tablets in 24 hours."
                    class="w-full px-3 py-2 rounded-xl border ${formErrors.whenNecessaryPhrase ? 'border-rose-500' : 'border-slate-300'} text-xs font-medium"
                  >${escapeHtml(draft.whenNecessaryPhrase)}</textarea>
                  <p class="text-[11px] text-slate-500">Note: The "PRN" abbreviation will never appear on the patient envelope.</p>
                  ${formErrors.whenNecessaryPhrase ? `<p class="text-[11px] font-semibold text-rose-600">${escapeHtml(formErrors.whenNecessaryPhrase)}</p>` : ''}
                </div>
              `}
            </section>
          </div>

          <!-- Food Guidance & Reusable Auxiliary Labels -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <section class="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div class="flex items-center justify-between">
                <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">4. Food Guidance</div>
                ${foodBadge}
              </div>
              ${foodStatus === 'approved' ? `
                <p class="text-xs font-semibold text-slate-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                  "${escapeHtml(draft.foodInstruction.approvedWording)}"
                </p>
              ` : ''}
              <button type="button" id="btn-ask-food" class="touch-target w-full py-2.5 px-4 rounded-xl border-2 border-teal-700 text-teal-800 font-bold text-xs hover:bg-teal-50 flex items-center justify-center gap-2">
                <span>Ask AI (Food Info) — Source-First Review</span>
              </button>
            </section>

            <section class="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div class="text-xs font-extrabold uppercase tracking-wide text-slate-700">5. Auxiliary Labels (Reusable)</div>
              <div class="flex flex-wrap gap-1.5">
                ${AUXILIARY_QUICK_CHIPS.map((chip) => {
                  const active = (draft.auxiliaryLabels || []).includes(chip);
                  return `
                    <button type="button" data-aux-chip="${escapeHtml(chip)}" class="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition ${active ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'}">
                      ${active ? '✓ ' : '+ '}${escapeHtml(chip)}
                    </button>
                  `;
                }).join('')}
                ${savedCustomLabels.map((chip) => {
                  const active = (draft.auxiliaryLabels || []).includes(chip);
                  return `
                    <span class="inline-flex items-center rounded-lg border overflow-hidden ${active ? 'border-teal-700 bg-teal-700 text-white' : 'border-teal-300 bg-teal-50 text-teal-900'}">
                      <button type="button" data-aux-chip="${escapeHtml(chip)}" class="px-2.5 py-1.5 text-[11px] font-bold">
                        ${active ? '✓ ' : '+ '}${escapeHtml(chip)}
                      </button>
                      <button type="button" data-delete-saved-aux="${escapeHtml(chip)}" class="px-1.5 py-1.5 text-[11px] font-extrabold opacity-75 hover:opacity-100" title="Remove saved label">×</button>
                    </span>
                  `;
                }).join('')}
              </div>

              <div class="flex gap-2 pt-1">
                <input id="aux-custom-input" type="text" placeholder="Create & save custom label..." class="touch-target flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium" />
                <button type="button" id="btn-add-aux" class="touch-target px-3.5 rounded-xl bg-slate-800 text-white text-xs font-bold whitespace-nowrap">Add &amp; Save</button>
              </div>

              ${(draft.auxiliaryLabels || []).length > 0 ? `
                <div class="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
                  ${draft.auxiliaryLabels.map((lbl, idx) => `
                    <span class="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-800">
                      ${escapeHtml(lbl)}
                      <button type="button" data-remove-aux="${idx}" class="text-rose-600 font-extrabold px-1">×</button>
                    </span>
                  `).join('')}
                </div>
              ` : ''}
            </section>
          </div>
        </div>

        <!-- Sticky Bottom Bar -->
        <div class="sticky-action-bar px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <button type="button" id="btn-med-back" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50">
            Back
          </button>
          <button type="button" id="btn-med-next" class="touch-target flex-1 md:flex-none md:min-w-[240px] py-2.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold">
            ${isFixed ? 'Review Schedule' : 'Continue to Confirmation'}
          </button>
        </div>
      </div>
    `;

    bindEvents();
  };

  const bindEvents = () => {
    container.querySelectorAll('[data-dosage-form]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextForm = btn.getAttribute('data-dosage-form');
        if (nextForm === draft.dosageForm) return;

        const hasEnteredValues = Boolean(draft.name || draft.strengthValue || draft.envelopeQuantity);
        if (hasEnteredValues) {
          const ok = await showConfirmModal({
            title: 'Change Dosage Form?',
            message: `Switching to ${nextForm} will update the dose unit to "${DOSE_UNITS_BY_FORM[nextForm]}" and clear incompatible fields.`,
            confirmText: 'Switch Form',
            cancelText: 'Keep Current'
          });
          if (!ok) return;
        }

        draft.dosageForm = nextForm;
        draft.doseUnit = DOSE_UNITS_BY_FORM[nextForm];
        if (nextForm === DOSAGE_FORMS.LIQUID) {
          draft.envelopeQuantity = null;
          draft.strengthUnit = 'mL';
        } else if (draft.strengthUnit === 'mL' || draft.strengthUnit === 'mg/5mL' || draft.strengthUnit === 'mg/mL') {
          draft.strengthUnit = 'mg';
        }
        render();
      });
    });

    const nameInput = container.querySelector('#med-name-input');
    const dropdown = container.querySelector('#med-lookup-dropdown');

    const runLookup = async (query) => {
      const { localHistory, qaFlags } = store.getState();
      const res = await MedicationLookupProvider.search(query, localHistory, {
        simulateOffline: qaFlags.simulateLookupOffline
      });

      if (!container.contains(dropdown)) return;
      const trimmed = query.trim();
      const hasAny = res.localMatches.length > 0 || res.externalMatches.length > 0;

      dropdown.innerHTML = `
        ${res.status === 'unavailable' ? `
          <div class="px-3 py-2 bg-amber-50 border-b border-amber-200 text-[11px] font-bold text-amber-900">
            Reference Lookup Offline — Manual entry active
          </div>
        ` : ''}
        ${res.localMatches.length > 0 ? `
          <div class="px-3 py-1 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600">Previously Entered</div>
          ${res.localMatches.map((m) => `
            <button type="button" data-pick-name="${escapeHtml(m.name)}" data-pick-source="local_history" class="w-full text-left px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-teal-50 border-b border-slate-100 flex justify-between items-center">
              <span>${escapeHtml(m.name)}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">Saved</span>
            </button>
          `).join('')}
        ` : ''}
        ${res.externalMatches.length > 0 ? `
          <div class="px-3 py-1 bg-slate-100 text-[10px] font-extrabold uppercase text-slate-600">Reference &amp; Online Suggestions</div>
          ${res.externalMatches.map((m) => `
            <button type="button" data-pick-name="${escapeHtml(m.name)}" data-pick-source="${escapeHtml(m.source)}" data-pick-strength="${m.defaultStrength || ''}" data-pick-unit="${m.defaultUnit || ''}" class="w-full text-left px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-teal-50 border-b border-slate-100 flex justify-between items-center">
              <span>${escapeHtml(m.name)} ${m.defaultStrength ? `<span class="text-slate-500 font-medium">${m.defaultStrength} ${m.defaultUnit}</span>` : ''}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded ${m.source === 'online_reference' ? 'bg-sky-100 text-sky-800' : 'bg-teal-100 text-teal-800'}">
                ${m.source === 'online_reference' ? 'Online' : 'Catalogue'}
              </span>
            </button>
          `).join('')}
        ` : ''}
        ${!hasAny && trimmed ? `
          <div class="px-3 py-2.5 text-xs text-slate-500">No match found — continue with manual entry</div>
        ` : ''}
        ${trimmed ? `
          <button type="button" data-pick-name="${escapeHtml(trimmed)}" data-pick-source="manual" class="w-full text-left px-3 py-2.5 text-xs font-bold text-teal-800 bg-teal-50/50 hover:bg-teal-50">
            Use typed name "${escapeHtml(trimmed)}" manually
          </button>
        ` : ''}
      `;
      dropdown.classList.remove('hidden');

      dropdown.querySelectorAll('[data-pick-name]').forEach((item) => {
        item.addEventListener('click', () => {
          draft.name = item.getAttribute('data-pick-name');
          draft.nameSource = item.getAttribute('data-pick-source') || 'manual';
          const defStr = item.getAttribute('data-pick-strength');
          const defUnit = item.getAttribute('data-pick-unit');
          if (defStr && !draft.strengthValue) draft.strengthValue = Number(defStr);
          if (defUnit && !draft.strengthValue) draft.strengthUnit = defUnit;
          nameInput.value = draft.name;
          dropdown.classList.add('hidden');
          render();
        });
      });
    };

    nameInput.addEventListener('input', (e) => {
      draft.name = e.target.value;
      draft.nameSource = 'manual';
      clearTimeout(lookupTimer);
      lookupTimer = setTimeout(() => runLookup(draft.name), 150);
    });

    nameInput.addEventListener('focus', () => {
      runLookup(draft.name);
    });

    container.querySelector('#med-brand-input').addEventListener('input', (e) => {
      draft.brandName = e.target.value;
    });
    container.querySelector('#med-strength-val').addEventListener('input', (e) => {
      draft.strengthValue = e.target.value;
    });
    container.querySelector('#med-strength-unit').addEventListener('change', (e) => {
      draft.strengthUnit = e.target.value;
    });
    container.querySelector('#med-dose-val').addEventListener('input', (e) => {
      draft.doseValue = e.target.value;
    });

    container.querySelectorAll('[data-sched-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.scheduleMode = btn.getAttribute('data-sched-mode');
        render();
      });
    });

    const clearSavedSchedule = () => {
      draft.schedule = null;
      const sumEl = container.querySelector('#schedule-summary');
      if (sumEl) {
        sumEl.classList.add('hidden');
        sumEl.textContent = '';
      }
    };

    container.querySelectorAll('[data-interval-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-interval-preset');
        draft.frequencyRule.preset = p;
        if (p !== 'custom') {
          draft.frequencyRule.intervalHours = Number(p);
        }
        clearSavedSchedule();
        render();
      });
    });

    container.querySelector('#med-custom-interval')?.addEventListener('input', (e) => {
      draft.frequencyRule.intervalHours = e.target.value;
      clearSavedSchedule();
    });
    container.querySelector('#med-start-date')?.addEventListener('change', (e) => {
      draft.frequencyRule.startDate = e.target.value;
      clearSavedSchedule();
    });
    container.querySelector('#med-start-time')?.addEventListener('change', (e) => {
      draft.frequencyRule.startTime = e.target.value;
      clearSavedSchedule();
      render();
    });
    container.querySelectorAll('[data-quick-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.frequencyRule.startTime = btn.getAttribute('data-quick-time');
        clearSavedSchedule();
        render();
      });
    });
    container.querySelector('#med-duration-days')?.addEventListener('input', (e) => {
      draft.frequencyRule.durationDays = Number(e.target.value);
      clearSavedSchedule();
    });
    container.querySelector('#btn-review-schedule-options')?.addEventListener('click', () => {
      const interval = Number(draft.frequencyRule?.intervalHours);
      const startTime = String(draft.frequencyRule?.startTime || '');
      if (!Number.isFinite(interval) || interval < 0.25 || !/^\d{2}:\d{2}$/.test(startTime)) {
        showToast('Enter a valid interval (≥ 0.25 h) and start time first', 'error');
        return;
      }
      const rawDays = Number(draft.frequencyRule?.durationDays);
      const durationDays = Number.isInteger(rawDays) && rawDays >= 1 ? Math.min(30, rawDays) : 1;
      draft.frequencyRule.durationDays = durationDays;

      const existing = draft.schedule;
      const input = {
        intervalHours: interval,
        startTime,
        durationDays,
        sleep: existing?.sleep ? { ...existing.sleep } : { enabled: true, from: '00:00', to: '06:00' },
        mode: existing?.mode || 'exact',
        freshStart: existing?.freshStart || null
      };

      openScheduleSheet({
        med: draft,
        input,
        onStartTimeChange: (nextStart) => {
          draft.frequencyRule.startTime = nextStart;
          clearSavedSchedule();
          const timeInp = container.querySelector('#med-start-time');
          if (timeInp) timeInp.value = nextStart;
        },
        onSave: (savedSchedule, plan) => {
          draft.schedule = savedSchedule;
          const startDate = draft.frequencyRule.startDate || getLocalTodayISO();
          const startDt = parseLocalDateTime(startDate, savedSchedule.input.startTime);
          const events = [];
          for (const dayObj of plan.days) {
            const dDate = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + (dayObj.day - 1));
            const dateISO = `${dDate.getFullYear()}-${String(dDate.getMonth() + 1).padStart(2, '0')}-${String(dDate.getDate()).padStart(2, '0')}`;
            for (const dose of dayObj.doses) {
              if (dose.ignored) continue;
              const [hh, mm] = dose.time.split(':').map(Number);
              const ts = parseLocalDateTime(dateISO, dose.time).getTime();
              events.push({
                eventId: `evt_${dose.index}`,
                doseIndex: dose.index,
                dayNumber: dayObj.day,
                dateISO,
                time24: dose.time,
                timestampMs: ts,
                period: classifyPeriod(hh),
                isBlockedHour: dose.inSleep,
                originalTimestampMs: ts,
                deviationMinutes: 0,
                elapsedMinutesFromPrev: dose.gapMinutes,
                hasIntervalConflict: dose.inSleep,
                conflictReason: dose.inSleep ? 'Inside sleep window' : null
              });
            }
          }
          draft.approvedSchedule = {
            status: 'approved',
            sourceType: savedSchedule.mode,
            events,
            approvedAt: new Date().toISOString()
          };
          render();
        }
      });
    });
    container.querySelector('#med-envelope-qty')?.addEventListener('input', (e) => {
      draft.envelopeQuantity = e.target.value === '' ? null : Number(e.target.value);
    });
    container.querySelector('#med-wn-phrase')?.addEventListener('input', (e) => {
      draft.whenNecessaryPhrase = e.target.value;
    });

    container.querySelector('#btn-ask-food').addEventListener('click', () => {
      if (!String(draft.name || '').trim() || !Number(draft.strengthValue)) {
        showToast('Enter medication name and strength first', 'warning');
        return;
      }
      openFoodSheet(draft, (nextFood) => {
        draft.foodInstruction = nextFood;
        render();
      });
    });

    container.querySelectorAll('[data-aux-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chip = btn.getAttribute('data-aux-chip');
        const list = draft.auxiliaryLabels || [];
        if (list.includes(chip)) {
          draft.auxiliaryLabels = list.filter((x) => x !== chip);
        } else {
          draft.auxiliaryLabels = [...list, chip];
        }
        render();
      });
    });

    container.querySelectorAll('[data-delete-saved-aux]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const label = btn.getAttribute('data-delete-saved-aux');
        store.deleteCustomAuxLabel(label);
        render();
      });
    });

    container.querySelector('#btn-add-aux').addEventListener('click', () => {
      const inp = container.querySelector('#aux-custom-input');
      const val = inp.value.trim();
      if (!val) return;
      store.saveCustomAuxLabel(val);
      if (!draft.auxiliaryLabels.includes(val)) {
        draft.auxiliaryLabels = [...draft.auxiliaryLabels, val];
      }
      showToast('Custom label saved for reuse', 'success');
      render();
    });

    container.querySelectorAll('[data-remove-aux]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-remove-aux'));
        draft.auxiliaryLabels = draft.auxiliaryLabels.filter((_, i) => i !== idx);
        render();
      });
    });

    container.querySelector('#btn-med-back').addEventListener('click', () => {
      clearMedFormDraft();
      const meds = store.getState().record?.medications || [];
      store.navigate(meds.length > 0 ? SCREENS.REVIEW : SCREENS.PATIENT);
    });

    container.querySelector('#btn-med-next').addEventListener('click', () => {
      const validation = validateMedicationInputs(draft);
      if (!validation.valid) {
        formErrors = validation.errors;
        showToast('Please fix highlighted fields', 'error');
        render();
        return;
      }

      draft.name = draft.name.trim();
      draft.brandName = String(draft.brandName || '').trim();
      draft.strengthValue = Number(draft.strengthValue);
      draft.doseValue = Number(draft.doseValue);

      if (draft.schedule && draft.approvedSchedule?.status === 'approved') {
        store.upsertMedication(draft);
        clearMedFormDraft();
        store.setState({ draftMed: null, editingMedId: null, currentScreen: SCREENS.REVIEW });
        showToast('Medication & schedule saved', 'success');
        return;
      }

      if (draft.scheduleMode === SCHEDULE_MODES.FIXED_INTERVAL) {
        draft.frequencyRule.intervalHours = Number(draft.frequencyRule.intervalHours);
        draft.frequencyRule.durationDays = Number(draft.frequencyRule.durationDays);
        const ref = computeReferenceSchedule(draft.frequencyRule);
        const proposals = computeSuggestedProposals(ref, draft.frequencyRule);
        draft.calculatedSchedule = ref;
        draft.scheduleProposals = proposals;
        draft.approvedSchedule = {
          status: 'pending',
          sourceType: null,
          events: [],
          approvedAt: null
        };
      }

      store.setState({ draftMed: draft, currentScreen: SCREENS.SCHEDULE });
    });
  };

  render();
}
