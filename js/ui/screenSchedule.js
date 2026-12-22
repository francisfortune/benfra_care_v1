import { DOSAGE_FORMS, SCHEDULE_MODES, SCREENS } from '../constants.js';
import { evaluateQuantityComparison } from '../quantity.js';
import { applyManualTimeEdit, formatDeviationMinutes, formatTime12h } from '../scheduler.js';
import { store } from '../state.js';
import { escapeHtml, showToast } from './components.js';
import { clearMedFormDraft } from './screenMedForm.js';

export function renderScreenSchedule(container, state) {
  const draft = state.draftMed;
  if (!draft) {
    store.navigate(SCREENS.MED_FORM);
    return;
  }

  if (draft.scheduleMode === SCHEDULE_MODES.WHEN_NECESSARY) {
    container.innerHTML = `
      <div class="flex-1 flex flex-col justify-between">
        <div class="p-4 md:p-6 space-y-4 max-w-2xl mx-auto w-full">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 3 of 7</span>
            <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">When Necessary Confirmation</h2>
          </div>

          <div class="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div class="text-base font-extrabold text-slate-900">
              ${escapeHtml(draft.name)} ${escapeHtml(draft.strengthValue)} ${escapeHtml(draft.strengthUnit)}
              ${draft.brandName ? `<span class="text-sm font-semibold text-slate-500">(${escapeHtml(draft.brandName)})</span>` : ''}
            </div>
            <div class="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-800">
              "${escapeHtml(draft.whenNecessaryPhrase)}"
            </div>
            <div class="text-xs text-slate-600">
              Fixed timetable and course quantity comparison are disabled for When necessary medications.
            </div>
          </div>
        </div>

        <div class="sticky-action-bar px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <button type="button" id="btn-sched-back" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700">
            Back
          </button>
          <button type="button" id="btn-sched-approve" class="touch-target flex-1 md:flex-none md:min-w-[240px] py-2.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold">
            Approve &amp; Save Medication
          </button>
        </div>
      </div>
    `;

    container.querySelector('#btn-sched-back').addEventListener('click', () => {
      store.navigate(SCREENS.MED_FORM);
    });
    container.querySelector('#btn-sched-approve').addEventListener('click', () => {
      draft.approvedSchedule = {
        status: 'approved',
        sourceType: 'when_necessary',
        events: [],
        approvedAt: new Date().toISOString()
      };
      store.upsertMedication(draft);
      clearMedFormDraft();
      store.setState({ draftMed: null, editingMedId: null, currentScreen: SCREENS.REVIEW });
      showToast('Medication saved', 'success');
    });
    return;
  }

  const ref = draft.calculatedSchedule;
  const proposals = draft.scheduleProposals || [];
  const hasBlocked = ref.blockedHourCount > 0;

  let activeTab = hasBlocked ? 'proposal_1' : 'reference';
  let workingEvents = (hasBlocked && proposals[0] ? proposals[0].events : ref.events).map((e) => ({ ...e }));
  let activeSourceType = activeTab;

  const render = () => {
    const tempMed = {
      ...draft,
      approvedSchedule: { status: 'approved', sourceType: activeSourceType, events: workingEvents }
    };
    const qty = evaluateQuantityComparison(tempMed);

    const qtyBadgeMap = {
      match: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      below: 'bg-rose-100 text-rose-900 border-rose-300',
      above: 'bg-amber-100 text-amber-900 border-amber-300',
      not_entered: 'bg-slate-100 text-slate-700 border-slate-300',
      not_applicable: 'bg-slate-100 text-slate-600 border-slate-200'
    };

    const daysMap = new Map();
    for (const evt of workingEvents) {
      if (!daysMap.has(evt.dayNumber)) daysMap.set(evt.dayNumber, []);
      daysMap.get(evt.dayNumber).push(evt);
    }

    container.innerHTML = `
      <div class="flex-1 flex flex-col justify-between">
        <div class="p-4 md:p-6 space-y-4">
          <div class="flex flex-col md:flex-row md:items-end md:justify-between gap-2">
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Step 3 of 7</span>
              <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">Schedule &amp; Quantity Review</h2>
              <p class="text-xs text-slate-600">
                ${escapeHtml(draft.name)} ${escapeHtml(draft.strengthValue)} ${escapeHtml(draft.strengthUnit)} • Every ${escapeHtml(draft.frequencyRule.intervalHours)}h for ${escapeHtml(draft.frequencyRule.durationDays)}d
              </p>
            </div>
            <!-- Summary KPI Strip -->
            <div class="grid grid-cols-3 gap-2 text-center">
              <div class="bg-white border border-slate-200 rounded-xl px-3 py-1.5">
                <div class="text-[10px] font-bold uppercase text-slate-500">Doses</div>
                <div class="text-sm font-extrabold text-slate-900">${workingEvents.length}</div>
              </div>
              <div class="bg-white border border-slate-200 rounded-xl px-3 py-1.5">
                <div class="text-[10px] font-bold uppercase text-slate-500">Start</div>
                <div class="text-sm font-extrabold text-teal-800">${formatTime12h(workingEvents[0]?.time24 || draft.frequencyRule.startTime)}</div>
              </div>
              <div class="bg-white border border-slate-200 rounded-xl px-3 py-1.5">
                <div class="text-[10px] font-bold uppercase text-slate-500">Overnight</div>
                <div class="text-sm font-extrabold ${ref.blockedHourCount > 0 ? 'text-amber-700' : 'text-emerald-700'}">${ref.blockedHourCount}</div>
              </div>
            </div>
          </div>

          ${hasBlocked ? `
            <div class="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs text-amber-950 space-y-1">
              <div class="font-extrabold">Blocked-Hour Notice (12:00 AM–5:59 AM)</div>
              <p>The exact reference schedule has <strong>${ref.blockedHourCount} dose(s)</strong> between 12:00 AM and 5:59 AM. Review a suggested proposal below or approve the exact reference schedule.</p>
            </div>
          ` : `
            <div class="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 font-semibold">
              All ${ref.totalDoses} exact doses fall between 6:00 AM and 11:59 PM. No blocked-hour conflicts.
            </div>
          `}

          <!-- Schedule Source Tabs -->
          <div class="flex gap-2 overflow-x-auto pb-1">
            <button type="button" data-tab="reference" class="touch-target px-4 py-2 rounded-xl border text-xs font-extrabold whitespace-nowrap ${activeTab === 'reference' ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700'}">
              Exact Reference (${ref.totalDoses})
            </button>
            ${proposals.map((p) => `
              <button type="button" data-tab="${p.proposalId}" class="touch-target px-4 py-2 rounded-xl border text-xs font-extrabold whitespace-nowrap ${activeTab === p.proposalId ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700'}">
                ${p.proposalId === 'proposal_1' ? 'Proposal A (Anchor 6:00 AM)' : 'Proposal B (Cascade Forward)'}
              </button>
            `).join('')}
          </div>

          ${activeTab !== 'reference' && hasBlocked ? `
            <div class="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900 font-semibold">
              Proposed Adjustment (Contains Deviations — Pharmacist Review Required)
            </div>
          ` : ''}

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <!-- Day-by-Day Event Grid -->
            <div class="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto thin-scroll pr-1">
              ${Array.from(daysMap.entries()).map(([dayNum, evts]) => `
                <div class="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div class="bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-800 flex justify-between">
                    <span>Day ${dayNum}</span>
                    <span class="text-slate-500 font-mono">${evts[0].dateISO}</span>
                  </div>
                  <div class="divide-y divide-slate-100">
                    ${evts.map((evt) => `
                      <div class="p-3 flex items-center justify-between gap-2 ${evt.isBlockedHour ? 'bg-amber-50/60' : ''}">
                        <div class="space-y-0.5 min-w-0">
                          <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-xs font-extrabold text-slate-900">Dose #${evt.doseIndex}</span>
                            <span class="text-xs font-bold text-teal-800">${formatTime12h(evt.time24)}</span>
                            <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${evt.period}</span>
                            ${evt.isBlockedHour ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-200 text-amber-950">Overnight</span>` : ''}
                            ${evt.deviationMinutes !== 0 ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">Dev: ${formatDeviationMinutes(evt.deviationMinutes)}</span>` : ''}
                          </div>
                          <div class="text-[11px] text-slate-500">
                            ${evt.elapsedMinutesFromPrev !== null ? `Elapsed: ${(evt.elapsedMinutesFromPrev / 60).toFixed(2).replace(/\.00$/, '')}h` : 'First dose'}
                            ${evt.conflictReason ? ` • <span class="text-amber-800 font-semibold">${escapeHtml(evt.conflictReason)}</span>` : ''}
                          </div>
                        </div>
                        <input
                          type="time"
                          data-edit-dose="${evt.doseIndex}"
                          value="${evt.time24}"
                          class="touch-target px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono font-bold bg-white shrink-0"
                          aria-label="Edit time for Dose ${evt.doseIndex}"
                        />
                      </div>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>

            <!-- Retained Quantity Comparison Card -->
            <div class="space-y-3">
              ${draft.dosageForm !== DOSAGE_FORMS.LIQUID ? `
                <div class="border rounded-xl p-4 space-y-2 ${qtyBadgeMap[qty.status]}">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold uppercase">Quantity Comparison</span>
                    <span class="text-xs font-extrabold uppercase px-2 py-0.5 rounded bg-white/70">${qty.status.replace('_', ' ')}</span>
                  </div>
                  <div class="text-xs font-semibold leading-relaxed">${escapeHtml(qty.arithmeticBasis)}</div>
                  ${qty.status === 'below' ? `<div class="text-xs font-extrabold">Short by ${Math.abs(qty.difference)} ${escapeHtml(draft.doseUnit)}(s)</div>` : ''}
                  ${qty.status === 'above' ? `<div class="text-xs font-extrabold">Exceeds requirement by ${qty.difference} ${escapeHtml(draft.doseUnit)}(s)</div>` : ''}
                  ${qty.status === 'not_entered' ? `<div class="text-xs">No envelope quantity entered (optional).</div>` : ''}
                </div>
              ` : `
                <div class="bg-slate-100 border border-slate-200 rounded-xl p-4 text-xs text-slate-600">
                  Quantity comparison is automatically disabled for Liquid formulations.
                </div>
              `}
            </div>
          </div>
        </div>

        <div class="sticky-action-bar px-4 md:px-6 py-3 flex items-center justify-between gap-3">
          <button type="button" id="btn-sched-back" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700">
            Back
          </button>
          <button type="button" id="btn-sched-approve" class="touch-target flex-1 md:flex-none md:min-w-[240px] py-2.5 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold">
            Approve Selected Schedule
          </button>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-tab');
        activeSourceType = activeTab;
        if (activeTab === 'reference') {
          workingEvents = ref.events.map((e) => ({ ...e }));
        } else {
          const prop = proposals.find((p) => p.proposalId === activeTab);
          workingEvents = (prop ? prop.events : ref.events).map((e) => ({ ...e }));
        }
        render();
      });
    });

    container.querySelectorAll('[data-edit-dose]').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const doseIdx = Number(inp.getAttribute('data-edit-dose'));
        const newTime = e.target.value;
        if (!newTime) return;
        workingEvents = applyManualTimeEdit(workingEvents, doseIdx, newTime, draft.frequencyRule);
        activeSourceType = 'custom_edited';
        render();
      });
    });

    container.querySelector('#btn-sched-back').addEventListener('click', () => {
      store.navigate(SCREENS.MED_FORM);
    });

    container.querySelector('#btn-sched-approve').addEventListener('click', () => {
      draft.approvedSchedule = {
        status: 'approved',
        sourceType: activeSourceType,
        events: workingEvents,
        approvedAt: new Date().toISOString()
      };
      store.upsertMedication(draft);
      clearMedFormDraft();
      store.setState({ draftMed: null, editingMedId: null, currentScreen: SCREENS.REVIEW });
      showToast('Schedule approved & medication saved', 'success');
    });
  };

  render();
}
