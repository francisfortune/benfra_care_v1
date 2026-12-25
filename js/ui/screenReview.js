import { CODING_MODES, SCHEDULE_MODES, SCREENS } from '../constants.js';
import { store } from '../state.js';
import { escapeHtml, renderCodingBadge, showConfirmModal, showToast } from './components.js';
import { clearMedFormDraft } from './screenMedForm.js';

export function renderScreenReview(container, state) {
  const record = state.record;
  if (!record) {
    store.navigate(SCREENS.HOME);
    return;
  }

  const meds = record.medications || [];
  const warnings = state.codingCapacityWarnings || {};

  container.innerHTML = `
    <div class="flex-1 flex flex-col justify-between">
      <div class="p-4 md:p-6 space-y-4">
        <div class="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 4 of 7</span>
            <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">Consolidated Medication Review</h2>
            <p class="text-xs text-slate-600">Review all medications and choose how patient envelopes are coded.</p>
          </div>

          <!-- Coding Mode Selector -->
          <div class="bg-white border border-slate-200 rounded-xl p-2 space-y-1 md:min-w-[320px]">
            <div class="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 px-1">Envelope Coding Mode</div>
            <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              ${[
                { id: CODING_MODES.COLOUR, label: 'Colour' },
                { id: CODING_MODES.ALPHABET, label: 'Alphabet' },
                { id: CODING_MODES.BOTH, label: 'Both' }
              ].map((m) => `
                <button type="button" data-coding-mode="${m.id}" class="touch-target py-1.5 rounded-md text-xs font-extrabold transition ${record.codingMode === m.id ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}">
                  ${m.label}
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        ${warnings.colourCapacityReached || warnings.alphabetCapacityReached ? `
          <div class="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-950 font-semibold">
            Coding Capacity Reached: ${warnings.colourCapacityReached ? 'More than 10 medications (neutral overflow badge used). ' : ''}${warnings.alphabetCapacityReached ? 'More than 26 medications (AA/AB overflow used).' : ''}
          </div>
        ` : ''}

        <!-- Responsive Medication Cards Grid -->
        ${meds.length === 0 ? `
          <div class="bg-white border border-dashed border-slate-300 rounded-xl p-6 text-center text-xs text-slate-500">
            No medications added yet. Tap "+ Add Another Medication" below.
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${meds.map((med) => {
              const assignment = record.codingAssignments[med.id];
              const isWhenNec = med.scheduleMode === SCHEDULE_MODES.WHEN_NECESSARY;
              const schedSummary = isWhenNec
                ? 'When necessary'
                : `Every ${med.frequencyRule?.intervalHours}h × ${med.frequencyRule?.durationDays}d (${med.approvedSchedule?.events?.length || 0} doses)`;
              const foodStatus = med.foodInstruction?.status || 'none';
              const qtyStatus = med.quantityComparison?.status;

              return `
                <div class="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 shadow-sm flex flex-col justify-between">
                  <div class="space-y-2.5">
                    <div class="flex items-start justify-between gap-3">
                      <div class="flex items-start gap-3 min-w-0">
                        ${renderCodingBadge(assignment, record.codingMode, 'md')}
                        <div class="min-w-0">
                          <h3 class="text-sm font-extrabold text-slate-900 truncate">
                            ${escapeHtml(med.name)} ${escapeHtml(med.strengthValue)} ${escapeHtml(med.strengthUnit)}
                          </h3>
                          ${med.brandName ? `<div class="text-[11px] font-semibold text-slate-500 truncate">Brand: ${escapeHtml(med.brandName)}</div>` : ''}
                          <div class="text-xs text-slate-600 font-medium">${escapeHtml(med.dosageForm)} • ${escapeHtml(schedSummary)}</div>
                        </div>
                      </div>
                    </div>

                    <div class="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span class="px-2 py-0.5 rounded-full ${med.approvedSchedule?.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                        ${med.schedule?.label ? escapeHtml(med.schedule.label) : `Schedule: ${escapeHtml(med.approvedSchedule?.status || 'pending')}`}
                      </span>
                      <span class="px-2 py-0.5 rounded-full ${foodStatus === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}">
                        Food: ${escapeHtml(foodStatus)}
                      </span>
                      ${qtyStatus && qtyStatus !== 'not_applicable' && qtyStatus !== 'not_entered' ? `
                        <span class="px-2 py-0.5 rounded-full ${qtyStatus === 'match' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                          Qty: ${escapeHtml(qtyStatus)}
                        </span>
                      ` : ''}
                    </div>
                  </div>

                  <div class="flex gap-2 pt-2 border-t border-slate-100">
                    <button type="button" data-edit-med="${escapeHtml(med.id)}" class="touch-target flex-1 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50">
                      Edit
                    </button>
                    <button type="button" data-remove-med="${escapeHtml(med.id)}" class="touch-target px-3.5 py-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50">
                      Remove
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}

        <button type="button" id="btn-add-another-med" class="touch-target w-full py-3 rounded-xl border-2 border-dashed border-teal-700 text-teal-800 font-extrabold text-xs hover:bg-teal-50">
          + Add Another Medication
        </button>
      </div>

      <div class="sticky-action-bar px-4 md:px-6 py-3 flex items-center justify-between gap-3">
        <button type="button" id="btn-review-back" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700">
          Patient
        </button>
        <button type="button" id="btn-review-next" class="touch-target flex-1 md:flex-none md:min-w-[260px] py-2.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold disabled:opacity-40" ${meds.length === 0 ? 'disabled' : ''}>
          Continue to Envelope Editor
        </button>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-coding-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setCodingMode(btn.getAttribute('data-coding-mode'));
    });
  });

  container.querySelectorAll('[data-edit-med]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const medId = btn.getAttribute('data-edit-med');
      if (store.isRecordApprovalValid()) {
        const ok = await showConfirmModal({
          title: 'Edit Approved Medication?',
          message: 'Editing this medication will invalidate the final pharmacist approval until you re-review and re-approve.',
          confirmText: 'Edit Medication',
          cancelText: 'Cancel'
        });
        if (!ok) return;
      }
      clearMedFormDraft();
      store.setState({ editingMedId: medId, draftMed: null, currentScreen: SCREENS.MED_FORM });
    });
  });

  container.querySelectorAll('[data-remove-med]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const medId = btn.getAttribute('data-remove-med');
      const ok = await showConfirmModal({
        title: 'Remove Medication?',
        message: 'Remove this medication from the dispensing record? Existing coding badges for other medications will remain unchanged.',
        confirmText: 'Remove',
        cancelText: 'Cancel',
        danger: true
      });
      if (!ok) return;
      store.removeMedication(medId);
      showToast('Medication removed', 'info');
    });
  });

  container.querySelector('#btn-add-another-med').addEventListener('click', () => {
    clearMedFormDraft();
    store.setState({ editingMedId: null, draftMed: null, currentScreen: SCREENS.MED_FORM });
  });

  container.querySelector('#btn-review-back').addEventListener('click', () => {
    store.navigate(SCREENS.PATIENT);
  });

  container.querySelector('#btn-review-next').addEventListener('click', () => {
    if (meds.length === 0) return;
    store.setState({
      activeEnvelopeMedId: state.activeEnvelopeMedId || meds[0].id,
      currentScreen: SCREENS.ENVELOPE
    });
  });
}
