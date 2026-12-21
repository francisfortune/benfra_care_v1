import { SCREENS } from '../constants.js';
import { createEnvelopePresentation } from '../models.js';
import { store } from '../state.js';
import { escapeHtml, renderEnvelopeCardHtml } from './components.js';

export function renderScreenPrint(container, state) {
  const record = state.record;
  if (!record || !store.isRecordApprovalValid()) {
    container.innerHTML = `
      <div class="p-6 space-y-4">
        <div class="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-2">
          <h2 class="text-base font-extrabold text-rose-900">Approval Required Before Printing</h2>
          <p class="text-xs text-rose-800">
            This dispensing record is either unapproved or has been modified since its last approval (STALE). Please complete pharmacist verification first.
          </p>
        </div>
        <button type="button" id="btn-go-envelope" class="touch-target w-full py-3 rounded-xl bg-teal-700 text-white text-sm font-bold">
          Return to Envelope Editor
        </button>
      </div>
    `;
    container.querySelector('#btn-go-envelope').addEventListener('click', () => {
      store.navigate(SCREENS.ENVELOPE);
    });
    return;
  }

  const meds = record.medications;
  const isMono = Boolean(state.printPreviewMonochrome);

  // Check for potential print layout overflow (dense labels or long instructions)
  const overflowWarnings = [];
  for (const m of meds) {
    const labelCount = (m.auxiliaryLabels || []).length;
    const foodLen = (m.foodInstruction?.approvedWording || '').length;
    const wnLen = (m.whenNecessaryPhrase || '').length;
    if (labelCount > 4 || foodLen > 180 || wnLen > 180) {
      overflowWarnings.push(m.name);
    }
  }

  container.innerHTML = `
    <div class="flex-1 flex flex-col">
      <!-- Print Controls (Hidden in @media print) -->
      <div class="no-print p-4 bg-white border-b border-slate-200 space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 7 of 7</span>
            <h2 class="text-lg font-extrabold text-slate-900">Print Preview (${meds.length} Envelope${meds.length === 1 ? '' : 's'})</h2>
          </div>
          <button type="button" id="btn-print-back" class="touch-target px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
            Edit
          </button>
        </div>

        <!-- Colour vs B&W Toggle -->
        <div class="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button type="button" id="btn-mode-colour" class="touch-target py-2 rounded-lg text-xs font-extrabold ${!isMono ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}">
            Colour Preview
          </button>
          <button type="button" id="btn-mode-bw" class="touch-target py-2 rounded-lg text-xs font-extrabold ${isMono ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}">
            Black &amp; White (B&amp;W)
          </button>
        </div>

        ${overflowWarnings.length > 0 ? `
          <div class="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-950 font-semibold">
            Layout Overflow Warning: Dense text/labels detected on <strong>${escapeHtml(overflowWarnings.join(', '))}</strong>. Verify envelope fit before printing.
          </div>
        ` : ''}

        <button type="button" id="btn-trigger-print" class="touch-target w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold shadow-sm">
          Print / Save as PDF
        </button>
      </div>

      <!-- Printable Envelopes Container -->
      <div id="print-envelopes-container" class="p-4 space-y-5 ${isMono ? 'monochrome-preview' : ''}">
        ${meds.map((med) => {
          const pres = record.presentations[med.id] || createEnvelopePresentation(med.id);
          const assignment = record.codingAssignments[med.id];
          return renderEnvelopeCardHtml(med, pres, assignment, record.codingMode, {
            patientName: record.fullName,
            isPrint: true
          });
        }).join('')}
      </div>
    </div>
  `;

  container.querySelector('#btn-print-back').addEventListener('click', () => {
    store.navigate(SCREENS.ENVELOPE);
  });

  container.querySelector('#btn-mode-colour').addEventListener('click', () => {
    store.setState({ printPreviewMonochrome: false });
  });

  container.querySelector('#btn-mode-bw').addEventListener('click', () => {
    store.setState({ printPreviewMonochrome: true });
  });

  container.querySelector('#btn-trigger-print').addEventListener('click', () => {
    window.print();
  });
}
