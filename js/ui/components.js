import {
  CODING_MODES,
  DOSAGE_FORMS,
  ENVELOPE_WATERMARK,
  SCHEDULE_MODES
} from '../constants.js';
import { groupEventsForEnvelope } from '../scheduler.js';
import { runAllTests } from '../tests.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderSunMoonSvg(period, className = 'w-3.5 h-3.5 inline-block') {
  if (period === 'morning' || period === 'afternoon') {
    return `<svg class="${className} text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  }
  return `<svg class="${className} text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
}

export function renderCodingBadge(assignment, codingMode = CODING_MODES.BOTH, size = 'md') {
  if (!assignment) return '';
  const showColour = codingMode === CODING_MODES.COLOUR || codingMode === CODING_MODES.BOTH;
  const showAlpha = codingMode === CODING_MODES.ALPHABET || codingMode === CODING_MODES.BOTH;
  const dim = size === 'lg' ? 'w-11 h-11 text-lg' : 'w-8 h-8 text-sm';

  const bgStyle = showColour && !assignment.isColourOverflow
    ? `background-color: ${assignment.colourHex}; color: #ffffff; border: 2px solid #0f172a;`
    : `background-color: #ffffff; color: #0f172a; border: 2px solid #0f172a;`;

  const innerText = showAlpha ? escapeHtml(assignment.alphabet) : (showColour ? '' : '•');
  const labelTitle = `${assignment.colourName} / Code ${assignment.alphabet}`;

  return `
    <span class="inline-flex items-center justify-center rounded-lg font-extrabold shrink-0 select-none ${dim}" style="${bgStyle}" title="${escapeHtml(labelTitle)}">
      ${innerText}
    </span>
  `;
}

/**
 * Shared WYSIWYG Envelope Renderer used by both Envelope Editor and Print Preview.
 * Mandatory (non-hideable): Institution Name, Medication Name & Strength, Schedule,
 * Colour/Alphabet Coding Badge, and Seek Care Dispensing Envelope Watermark.
 */
export function renderEnvelopeCardHtml(med, presentation, assignment, codingMode, options = {}) {
  const {
    patientName = '',
    institutionName = 'Seek Care Pharmacy',
    isPrint = false
  } = options;

  const pres = {
    showPatientName: true,
    showDosageForm: true,
    showBrandName: true,
    showFoodInstruction: true,
    showAuxiliaryLabels: true,
    showQuantityDetails: true,
    showSunMoonIcons: true,
    ...(presentation || {})
  };

  const isWhenNecessary = med.scheduleMode === SCHEDULE_MODES.WHEN_NECESSARY;
  const isLiquid = med.dosageForm === DOSAGE_FORMS.LIQUID;
  const formLabel = med.dosageForm ? med.dosageForm.charAt(0).toUpperCase() + med.dosageForm.slice(1) : '';
  const dosePlural = Number(med.doseValue) === 1 ? med.doseUnit : `${med.doseUnit}s`;

  let instructionSummary = '';
  if (isWhenNecessary) {
    instructionSummary = escapeHtml(med.whenNecessaryPhrase || `Take ${med.doseValue} ${dosePlural} when necessary.`);
  } else {
    const interval = med.frequencyRule?.intervalHours;
    const days = med.frequencyRule?.durationDays;
    instructionSummary = `Take ${escapeHtml(med.doseValue)} ${escapeHtml(dosePlural)} every ${escapeHtml(interval)} hour${Number(interval) === 1 ? '' : 's'} for ${escapeHtml(days)} day${Number(days) === 1 ? '' : 's'}.`;
  }

  let scheduleSectionHtml = '';
  if (!isWhenNecessary) {
    const events = med.approvedSchedule?.events || [];
    const durationDays = med.frequencyRule?.durationDays || 1;
    const grouped = groupEventsForEnvelope(events, durationDays);
    const hasOvernight = events.some((e) => e.period === 'overnight');

    if (grouped.mode === 'day_grid') {
      const icon = (p) => (pres.showSunMoonIcons ? renderSunMoonSvg(p, 'w-3 h-3 inline-block mr-0.5') : '');
      scheduleSectionHtml = `
        <div class="mt-2.5 border border-slate-800 rounded-lg overflow-hidden">
          <table class="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr class="bg-slate-100 border-b border-slate-800 text-slate-900 font-bold">
                <th class="py-1.5 px-2 border-r border-slate-300 w-12">Day</th>
                <th class="py-1.5 px-1.5 border-r border-slate-300">${icon('morning')}Morning</th>
                <th class="py-1.5 px-1.5 border-r border-slate-300">${icon('afternoon')}Afternoon</th>
                <th class="py-1.5 px-1.5 ${hasOvernight ? 'border-r border-slate-300' : ''}">${icon('night')}Night</th>
                ${hasOvernight ? `<th class="py-1.5 px-1.5 bg-amber-50">Overnight</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${grouped.days.map((d) => `
                <tr class="border-b border-slate-200 last:border-b-0">
                  <td class="py-1.5 px-2 font-bold border-r border-slate-300 bg-slate-50">D${d.dayNumber}</td>
                  <td class="py-1.5 px-1.5 border-r border-slate-300 font-mono font-semibold">${d.morning.length ? d.morning.join(', ') : '—'}</td>
                  <td class="py-1.5 px-1.5 border-r border-slate-300 font-mono font-semibold">${d.afternoon.length ? d.afternoon.join(', ') : '—'}</td>
                  <td class="py-1.5 px-1.5 ${hasOvernight ? 'border-r border-slate-300' : ''} font-mono font-semibold">${d.night.length ? d.night.join(', ') : '—'}</td>
                  ${hasOvernight ? `<td class="py-1.5 px-1.5 font-mono font-semibold bg-amber-50/70">${d.overnight.length ? d.overnight.join(', ') : '—'}</td>` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      scheduleSectionHtml = `
        <div class="mt-2.5 border border-slate-800 rounded-lg p-2.5 bg-slate-50">
          <div class="text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1">
            Daily Schedule Summary (${durationDays}-Day Course)
          </div>
          <ul class="space-y-1 text-xs font-medium text-slate-900">
            ${grouped.summaryLines.map((line) => `<li>• ${escapeHtml(line)}</li>`).join('')}
          </ul>
          ${hasOvernight ? `<p class="mt-1.5 text-[10px] font-semibold text-amber-900">Includes Overnight (12:00 AM–5:59 AM) approved doses.</p>` : ''}
        </div>
      `;
    }
  } else {
    scheduleSectionHtml = `
      <div class="mt-2.5 border border-slate-800 rounded-lg p-2.5 bg-slate-50">
        <div class="text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-0.5">When Necessary Guidance</div>
        <p class="text-xs font-semibold text-slate-900">${escapeHtml(med.whenNecessaryPhrase)}</p>
      </div>
    `;
  }

  const foodHtml = pres.showFoodInstruction && med.foodInstruction?.status === 'approved' && med.foodInstruction?.approvedWording
    ? `
      <div class="mt-2 border-l-4 border-teal-700 bg-teal-50/60 px-2.5 py-1.5 rounded-r">
        <div class="text-[10px] font-bold uppercase tracking-wide text-teal-900">Food &amp; Administration</div>
        <div class="text-xs font-semibold text-slate-900">${escapeHtml(med.foodInstruction.approvedWording)}</div>
      </div>
    `
    : '';

  const labelsHtml = pres.showAuxiliaryLabels && (med.auxiliaryLabels || []).length > 0
    ? `
      <div class="mt-2 flex flex-wrap gap-1.5">
        ${med.auxiliaryLabels.map((lbl) => `
          <span class="inline-block border border-slate-700 bg-white text-slate-900 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-tight">
            ${escapeHtml(lbl)}
          </span>
        `).join('')}
      </div>
    `
    : '';

  const qtyHtml = pres.showQuantityDetails && !isLiquid && !isWhenNecessary && med.envelopeQuantity
    ? `
      <div class="mt-2 text-[11px] text-slate-700 font-semibold flex items-center justify-between border-t border-dashed border-slate-300 pt-1.5">
        <span>Dispensed Quantity: <strong>${escapeHtml(med.envelopeQuantity)} ${Number(med.envelopeQuantity) === 1 ? escapeHtml(med.doseUnit) : escapeHtml(med.doseUnit) + 's'}</strong></span>
        ${med.quantityComparison?.status === 'match' ? '<span class="text-emerald-800">Matches course</span>' : ''}
      </div>
    `
    : '';

  return `
    <article class="envelope-print-card bg-white border-2 border-slate-900 rounded-xl p-4 shadow-sm ${isPrint ? 'print-card-spacing' : ''}" data-med-id="${escapeHtml(med.id)}">
      <!-- Mandatory Institution Header -->
      <div class="text-[11px] font-extrabold uppercase tracking-wider text-teal-900 border-b border-slate-200 pb-1.5 mb-2 flex items-center justify-between">
        <span>${escapeHtml(institutionName || 'Seek Care Pharmacy')}</span>
      </div>

      <!-- Top Row: Patient (optional) + Med Name/Strength (mandatory) + Coding Badge (mandatory) -->
      <div class="flex items-start justify-between gap-3 border-b border-slate-300 pb-2.5">
        <div class="min-w-0 flex-1">
          ${pres.showPatientName && patientName ? `<div class="text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate">Patient: ${escapeHtml(patientName)}</div>` : ''}
          <h3 class="text-lg font-extrabold text-slate-950 leading-tight break-words">
            ${escapeHtml(med.name)} <span class="font-bold text-slate-800">${escapeHtml(med.strengthValue)} ${escapeHtml(med.strengthUnit)}</span>
          </h3>
          ${pres.showBrandName && med.brandName ? `<div class="text-xs font-semibold text-slate-700 mt-0.5">Brand: ${escapeHtml(med.brandName)}</div>` : ''}
          ${pres.showDosageForm ? `<div class="text-xs font-semibold text-slate-600 mt-0.5">Form: ${escapeHtml(formLabel)}</div>` : ''}
        </div>
        ${renderCodingBadge(assignment, codingMode, 'lg')}
      </div>

      <!-- Mandatory Prescribed Instruction Summary -->
      <div class="mt-2.5">
        <p class="text-sm font-bold text-slate-950 leading-snug">${instructionSummary}</p>
      </div>

      <!-- Mandatory Schedule Table / Summary / When Necessary -->
      ${scheduleSectionHtml}

      <!-- Optional Food Guidance -->
      ${foodHtml}

      <!-- Optional Auxiliary Labels -->
      ${labelsHtml}

      <!-- Optional Quantity Details -->
      ${qtyHtml}

      <!-- Mandatory Watermark Footer -->
      <footer class="mt-3 pt-2 border-t border-slate-300 flex items-center justify-center text-[10px] font-bold tracking-wider uppercase text-slate-500">
        <span>${ENVELOPE_WATERMARK}</span>
      </footer>
    </article>
  `;
}

export function showToast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const colors = {
    info: 'bg-slate-900 text-white',
    success: 'bg-emerald-800 text-white',
    warning: 'bg-amber-800 text-white',
    error: 'bg-rose-800 text-white'
  };
  const el = document.createElement('div');
  el.className = `${colors[type] || colors.info} text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg mb-2 text-center transition-opacity duration-300`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

export function showConfirmModal({
  title = 'Confirm Action',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false
}) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    if (!root) return resolve(false);

    root.innerHTML = `
      <div class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl max-w-[380px] w-full p-5 shadow-2xl border border-slate-200">
          <h3 class="text-base font-bold text-slate-900">${escapeHtml(title)}</h3>
          <p class="mt-2 text-sm text-slate-600 leading-relaxed">${escapeHtml(message)}</p>
          <div class="mt-5 flex gap-2.5 justify-end">
            <button type="button" id="modal-cancel-btn" class="touch-target px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              ${escapeHtml(cancelText)}
            </button>
            <button type="button" id="modal-confirm-btn" class="touch-target px-4 py-2 rounded-xl text-sm font-semibold text-white ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-700 hover:bg-teal-800'}">
              ${escapeHtml(confirmText)}
            </button>
          </div>
        </div>
      </div>
    `;

    const cleanup = (val) => {
      root.innerHTML = '';
      resolve(val);
    };

    root.querySelector('#modal-cancel-btn').addEventListener('click', () => cleanup(false));
    root.querySelector('#modal-confirm-btn').addEventListener('click', () => cleanup(true));
  });
}

export async function showTestRunnerModal() {
  const root = document.getElementById('test-modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200">
        <div class="p-4 border-b border-slate-200 flex items-center justify-between">
          <h3 class="text-base font-bold text-slate-900">Automated Unit Test Suite</h3>
          <button type="button" id="close-test-modal" class="touch-target px-3 py-1 rounded-lg text-sm font-bold text-slate-500 hover:bg-slate-100">✕</button>
        </div>
        <div id="test-results-body" class="p-4 overflow-y-auto text-xs space-y-2">
          <div class="text-slate-600 font-medium">Running deterministic engine tests...</div>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#close-test-modal').addEventListener('click', () => {
    root.innerHTML = '';
  });

  const summary = await runAllTests();
  const body = root.querySelector('#test-results-body');
  if (!body) return;

  body.innerHTML = `
    <div class="p-3 rounded-xl border ${summary.failed === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'} font-bold flex justify-between items-center">
      <span>${summary.passed} / ${summary.total} Tests Passed</span>
      <span>${summary.failed === 0 ? 'ALL PASS' : `${summary.failed} FAILED`}</span>
    </div>
    <div class="space-y-1.5 mt-2">
      ${summary.results.map((r) => `
        <div class="p-2.5 rounded-lg border ${r.passed ? 'bg-white border-slate-200' : 'bg-rose-50 border-rose-300'}">
          <div class="flex items-start gap-2">
            <span class="font-extrabold ${r.passed ? 'text-emerald-700' : 'text-rose-700'}">${r.passed ? 'PASS' : 'FAIL'}</span>
            <span class="text-slate-800 font-medium leading-snug">${escapeHtml(r.name)}</span>
          </div>
          ${r.error ? `<div class="mt-1 text-rose-700 font-mono text-[11px]">${escapeHtml(r.error)}</div>` : ''}
        </div>
      `).join('')}
    </div>
  `;
}
