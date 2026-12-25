import { SeekSchedule, formatGap, isMinuteInSleep, toHHMM, toMin } from '../seekSchedule.js';
import { escapeHtml } from './components.js';

const PLAN_META = {
  exact: {
    title: 'Exact reference',
    tag: null,
    rule: 'Doses at start time + k × interval for the whole course. Nothing is moved; doses inside the sleep window are flagged.'
  },
  fresh: {
    title: 'Fresh start next day',
    tag: null,
    rule: 'Day 1 keeps the start time and every dose outside the sleep window. From Day 2 onward, each day restarts at the fresh start time and repeats until midnight.'
  },
  A: {
    title: 'A. Shift the night dose',
    tag: 'Pharmacist, with counselling',
    rule: 'Rolling 6-hourly pattern. Any dose inside the sleep window moves to the wake time; if it lands on another dose, the two merge.'
  },
  B: {
    title: 'B. Drop the night dose',
    tag: 'Prescriber',
    rule: 'Rolling 6-hourly pattern with the dose inside the sleep window removed, leaving three doses per day.'
  },
  C: {
    title: 'C. Four doses in waking hours',
    tag: 'Pharmacist, with counselling',
    rule: 'Four doses from the start time (or wake time if inside sleep or too late) to one hour before sleep, spaced 30 min to 5 h apart.'
  },
  D: {
    title: 'D. Every 8 hours',
    tag: 'Prescriber',
    rule: 'Doses every 8 h from the start time. Any dose inside the sleep window is flagged, not moved.'
  }
};

let sheetState = null;

function polarXY(cx, cy, r, minuteOfDay) {
  const angle = ((minuteOfDay / 1440) * 360 - 90) * (Math.PI / 180);
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle)
  };
}

function describeSleepArc(cx, cy, r, fromMin, toMinVal) {
  if (fromMin === toMinVal) return '';
  const start = polarXY(cx, cy, r, fromMin);
  const end = polarXY(cx, cy, r, toMinVal);
  const span = (toMinVal - fromMin + 1440) % 1440;
  const largeArc = span > 720 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function renderMiniClockSvg(doses, sleep) {
  const cx = 22, cy = 22, r = 16;
  const fromMin = toMin(sleep.from) ?? 0;
  const toMinVal = toMin(sleep.to) ?? 360;
  const sleepPath = sleep.enabled ? describeSleepArc(cx, cy, r, fromMin, toMinVal) : '';

  return `
    <svg width="44" height="44" viewBox="0 0 44 44" class="shrink-0" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="4" />
      ${sleepPath ? `<path d="${sleepPath}" fill="none" stroke="#1e3a8a" stroke-width="4" stroke-linecap="round" />` : ''}
      ${doses.filter((d) => !d.ignored).map((d) => {
        const pt = polarXY(cx, cy, r, d.minute);
        const fill = d.inSleep ? '#dc2626' : '#0f766e';
        return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="2.8" fill="${fill}" />`;
      }).join('')}
    </svg>
  `;
}

function renderDayClockSvg(dayObj, sleep) {
  const cx = 90, cy = 90, r = 68;
  const fromMin = toMin(sleep.from) ?? 0;
  const toMinVal = toMin(sleep.to) ?? 360;
  const sleepPath = sleep.enabled ? describeSleepArc(cx, cy, r, fromMin, toMinVal) : '';

  const ticks = [0, 360, 720, 1080].map((m, idx) => {
    const labels = ['00', '06', '12', '18'];
    const pt = polarXY(cx, cy, r + 14, m);
    return `<text x="${pt.x.toFixed(1)}" y="${(pt.y + 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b">${labels[idx]}</text>`;
  }).join('');

  const doseMarkers = dayObj.doses.map((d) => {
    const pt = polarXY(cx, cy, r, d.minute);
    if (d.ignored) {
      return `
        <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="8" fill="#ffffff" stroke="${d.inSleep ? '#dc2626' : '#64748b'}" stroke-width="1.8" stroke-dasharray="2.5 2" />
      `;
    }
    const fill = d.inSleep ? '#dc2626' : '#0f766e';
    return `
      <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="9.5" fill="${fill}" stroke="#ffffff" stroke-width="1.5" />
      <text x="${pt.x.toFixed(1)}" y="${(pt.y + 3.2).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#ffffff">${d.index}</text>
    `;
  }).join('');

  return `
    <svg width="180" height="180" viewBox="0 0 180 180" class="mx-auto block" role="img" aria-label="24-hour clock for Day ${dayObj.day}">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="12" />
      ${sleepPath ? `<path d="${sleepPath}" fill="none" stroke="#1e3a8a" stroke-width="12" opacity="0.85" />` : ''}
      ${ticks}
      ${doseMarkers}
    </svg>
  `;
}

function renderSleepBarLanes(sleep, starts, startTime, freshStart, mode) {
  const fromMin = toMin(sleep.from) ?? 0;
  const toMinVal = toMin(sleep.to) ?? 360;
  const pct = (m) => ((m / 1440) * 100).toFixed(3);

  const sleepSegments = [];
  if (sleep.enabled && fromMin !== toMinVal) {
    if (fromMin < toMinVal) {
      sleepSegments.push({ left: pct(fromMin), width: pct(toMinVal - fromMin) });
    } else {
      sleepSegments.push({ left: pct(fromMin), width: pct(1440 - fromMin) });
      sleepSegments.push({ left: 0, width: pct(toMinVal) });
    }
  }

  const suggestClass = starts.perfect ? 'sch-lane-suggest-ok' : 'sch-lane-suggest-warn';
  const suggestSegments = [];
  for (const r of starts.ranges) {
    if (r.from <= r.to) {
      suggestSegments.push({ left: pct(r.from), width: pct(r.to - r.from + 1) });
    } else {
      suggestSegments.push({ left: pct(r.from), width: pct(1440 - r.from) });
      suggestSegments.push({ left: 0, width: pct(r.to + 1) });
    }
  }

  const startMin = toMin(startTime) ?? 480;
  const freshMin = freshStart ? toMin(freshStart) : null;

  const ariaRanges = starts.ranges.map((r) => r.label).join(', ');
  const ariaLabel = `24-hour timeline. Sleep window ${sleep.from} to ${sleep.to}. Suggested starts: ${ariaRanges || 'none'}.`;

  return `
    <div class="space-y-1">
      <div class="sch-bar-wrap" role="img" aria-label="${escapeHtml(ariaLabel)}">
        ${sleepSegments.map((s) => `<div class="sch-lane-sleep" style="left:${s.left}%;width:${s.width}%"></div>`).join('')}
        ${suggestSegments.map((s) => `<div class="${suggestClass}" style="left:${s.left}%;width:${s.width}%"></div>`).join('')}
        <div class="sch-marker-start" style="left:${pct(startMin)}%" title="Start ${escapeHtml(startTime)}"></div>
        ${mode === 'fresh' && freshMin !== null ? `<div class="sch-marker-fresh" style="left:${pct(freshMin)}%" title="Fresh ${escapeHtml(freshStart)}"></div>` : ''}
      </div>
      <div class="flex justify-between text-[10px] font-mono font-bold text-slate-500 px-0.5">
        <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
      </div>
      <div class="flex flex-wrap gap-3 text-[10px] font-bold text-slate-600 pt-0.5">
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-blue-900 inline-block"></span>Sleep</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm ${starts.perfect ? 'bg-green-600' : 'bg-amber-600'} inline-block"></span>Suggested</span>
        <span class="inline-flex items-center gap-1"><span class="w-0.5 h-3 bg-blue-600 inline-block"></span>Start ${escapeHtml(startTime)}</span>
        ${mode === 'fresh' && freshStart ? `<span class="inline-flex items-center gap-1"><span class="w-0.5 h-3 bg-violet-600 inline-block"></span>Fresh ${escapeHtml(freshStart)}</span>` : ''}
      </div>
    </div>
  `;
}

function renderSheet() {
  const root = document.getElementById('sheet-root');
  if (!root || !sheetState) return;

  const { med, input, selectedDay, onSave, onStartTimeChange } = sheetState;
  const plan = SeekSchedule.build(input);
  sheetState.lastPlan = plan;

  const activeDayObj = plan.days.find((d) => d.day === selectedDay) || plan.days[0];
  sheetState.selectedDay = activeDayObj.day;

  const startMin = toMin(input.startTime) ?? 480;
  const startHits = plan.totals.exactInSleep;
  const startWorks = !input.sleep.enabled || startHits === 0;

  const maxChips = 8;
  const visibleRanges = plan.starts.ranges.slice(0, maxChips);
  const extraRanges = Math.max(0, plan.starts.ranges.length - maxChips);

  const inRange = (r, m) => (r.from <= r.to ? m >= r.from && m <= r.to : m >= r.from || m <= r.to);

  const freshInSleep = plan.mode === 'fresh' && plan.freshStart && isMinuteInSleep(toMin(plan.freshStart), input.sleep);

  root.innerHTML = `
    <div id="schedule-overlay" class="sch-backdrop" role="dialog" aria-modal="true" aria-label="Schedule options">
      <div class="sch-dialog">
        <!-- Fixed Header -->
        <div class="bg-white border-b border-slate-200 px-4 py-3 flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="text-base font-extrabold text-slate-900 truncate">${escapeHtml(med.name || 'Medication')}</h2>
            <p class="text-xs text-slate-600 font-medium">
              ${escapeHtml(med.dosageForm)} · ${escapeHtml(med.strengthValue)} ${escapeHtml(med.strengthUnit)} · Every ${escapeHtml(input.intervalHours)} h · ${escapeHtml(input.durationDays)} day${input.durationDays === 1 ? '' : 's'}
            </p>
          </div>
          <button type="button" id="sch-close-x" class="touch-target px-3 py-1 rounded-lg text-sm font-bold text-slate-500 hover:bg-slate-100" aria-label="Close">✕</button>
        </div>

        <!-- Scrollable Body -->
        <div class="sch-body">
          <!-- 1. Three Stat Tiles -->
          <div class="sch-stat-grid">
            <div class="sch-stat">
              <div class="text-[10px] font-bold uppercase text-slate-500">Total doses</div>
              <div class="text-base font-extrabold text-slate-900">${plan.totals.scheduled}</div>
            </div>
            <div class="sch-stat">
              <div class="text-[10px] font-bold uppercase text-slate-500">Start time</div>
              <div class="text-base font-extrabold text-teal-800">${escapeHtml(input.startTime)}</div>
            </div>
            <div class="sch-stat">
              <div class="text-[10px] font-bold uppercase text-slate-500">In sleep window</div>
              <div class="text-base font-extrabold ${plan.totals.scheduledInSleep > 0 ? 'text-rose-700' : 'text-emerald-700'}">${plan.totals.scheduledInSleep}</div>
            </div>
          </div>

          <!-- 2. Demo Notice -->
          <div class="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 text-[11px] font-bold text-amber-900">
            Not a clinical schedule · Fictional data only · Working proposals for pharmacist review.
          </div>

          <!-- 3. Sleep Window Card -->
          <section class="sch-card space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="text-xs font-extrabold uppercase tracking-wide text-slate-800">Sleep window</div>
              <div class="flex items-center gap-3">
                <button type="button" id="sch-reset-sleep-btn" class="text-[11px] font-bold text-teal-800 underline">Reset 00:00–05:59</button>
                <label class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                  <input type="checkbox" id="sch-sleep-enabled" class="w-4 h-4 accent-teal-700" ${input.sleep.enabled ? 'checked' : ''} />
                  <span>Apply</span>
                </label>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="sch-sleep-from" class="block text-[11px] font-bold text-slate-600 mb-1">Asleep from</label>
                <input id="sch-sleep-from" type="time" step="60" value="${escapeHtml(input.sleep.from)}" class="touch-target w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-bold" ${!input.sleep.enabled ? 'disabled' : ''} />
              </div>
              <div>
                <label for="sch-sleep-to" class="block text-[11px] font-bold text-slate-600 mb-1">Wakes at (first allowed)</label>
                <input id="sch-sleep-to" type="time" step="60" value="${escapeHtml(input.sleep.to)}" class="touch-target w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-bold" ${!input.sleep.enabled ? 'disabled' : ''} />
              </div>
            </div>
          </section>

          <!-- 4. Start-Time Suggestions Card -->
          <section class="sch-card space-y-2.5">
            <div class="text-xs font-extrabold uppercase tracking-wide text-slate-800">Start-time suggestions</div>
            ${!input.sleep.enabled ? `
              <p class="text-xs font-semibold text-emerald-800">Sleep window is off — every start time works.</p>
            ` : `
              <p class="text-xs text-slate-600">
                ${plan.starts.perfect
                  ? 'Start times that keep every dose outside the sleep window.'
                  : `No start time keeps every dose outside the sleep window. These starts leave the fewest inside (${plan.starts.minHits} of ${plan.totals.exact} doses).`}
              </p>
              ${renderSleepBarLanes(input.sleep, plan.starts, input.startTime, plan.freshStart, plan.mode)}
              <div class="flex flex-wrap gap-1.5 pt-1">
                ${visibleRanges.map((r) => {
                  const pressed = inRange(r, startMin);
                  return `
                    <button type="button" class="sch-chip-btn" data-suggest-start="${toHHMM(r.from)}" aria-pressed="${pressed ? 'true' : 'false'}">
                      ${escapeHtml(r.label)}
                    </button>
                  `;
                }).join('')}
                ${extraRanges > 0 ? `<span class="text-[11px] font-semibold text-slate-500 self-center px-1">and ${extraRanges} more ranges</span>` : ''}
              </div>
              <p class="text-xs font-bold ${startWorks ? 'text-emerald-700' : 'text-rose-700'}">
                ${startWorks
                  ? `The selected start ${escapeHtml(input.startTime)} works.`
                  : `The selected start ${escapeHtml(input.startTime)} puts ${startHits} dose${startHits === 1 ? '' : 's'} of ${plan.totals.exact} inside the sleep window.`}
              </p>
            `}
          </section>

          <!-- 5. Plan Chooser -->
          <section class="sch-card space-y-3">
            <div class="text-xs font-extrabold uppercase tracking-wide text-slate-800">Plan chooser</div>
            <div class="sch-plan-grid">
              ${(plan.isSixHour ? ['exact', 'A', 'B', 'C', 'D'] : ['exact', 'fresh']).map((optKey) => {
                const meta = PLAN_META[optKey];
                const disabled = !plan.options.includes(optKey);
                const active = plan.mode === optKey;
                const previewPlan = disabled ? null : SeekSchedule.build({ ...input, mode: optKey });
                const previewDay = previewPlan ? (previewPlan.days[1] || previewPlan.days[0]) : { doses: [] };
                return `
                  <button type="button" class="sch-plan-card ${active ? 'sch-active' : ''}" data-plan-mode="${optKey}" ${disabled ? 'disabled' : ''}>
                    ${renderMiniClockSvg(previewDay.doses, input.sleep)}
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-extrabold text-slate-900">${escapeHtml(meta.title)}</div>
                      ${meta.tag ? `<span class="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${escapeHtml(meta.tag)}</span>` : ''}
                      ${disabled ? `<div class="text-[10px] font-semibold text-slate-500 mt-0.5">Disabled for ≥ 24 h intervals</div>` : ''}
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
            <p class="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <strong>${escapeHtml(PLAN_META[plan.mode].title)}:</strong> ${escapeHtml(PLAN_META[plan.mode].rule)}
            </p>
          </section>

          <!-- 6. Fresh Start Time Field (only in fresh mode) -->
          ${plan.mode === 'fresh' ? `
            <section class="sch-card space-y-2">
              <div class="flex items-center justify-between gap-2">
                <label for="sch-fresh-input" class="text-xs font-extrabold uppercase tracking-wide text-slate-800">Fresh start time (Day 2 onward)</label>
                <button type="button" id="sch-use-suggested-btn" class="text-[11px] font-bold text-teal-800 underline">Use suggested time (${escapeHtml(plan.suggestedFresh)})</button>
              </div>
              <input id="sch-fresh-input" type="time" step="60" value="${escapeHtml(plan.freshStart || plan.suggestedFresh)}" class="touch-target w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono font-bold" />
              ${freshInSleep ? `
                <p class="text-xs font-bold text-rose-700">Warning: Fresh start ${escapeHtml(plan.freshStart)} is inside the sleep window.</p>
              ` : ''}
            </section>
          ` : ''}

          <!-- 7. Day Dropdown, 24h Clock & Dose Table -->
          <section class="sch-card space-y-3">
            <div class="flex items-center justify-between gap-2">
              <label for="sch-day-select" class="text-xs font-extrabold uppercase tracking-wide text-slate-800">Day view</label>
              <select id="sch-day-select" class="touch-target px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white">
                ${plan.days.map((d) => `
                  <option value="${d.day}" ${d.day === activeDayObj.day ? 'selected' : ''}>
                    Day ${d.day} · ${d.kept} dose${d.kept === 1 ? '' : 's'}
                  </option>
                `).join('')}
              </select>
            </div>

            ${renderDayClockSvg(activeDayObj, input.sleep)}

            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                    <th class="py-1.5 pr-2">#</th>
                    <th class="py-1.5 pr-2">Time</th>
                    <th class="py-1.5 pr-2">Gap</th>
                    <th class="py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${activeDayObj.doses.map((d) => {
                    const statusText = d.ignored
                      ? (d.reason === 'notScheduled' ? 'Not scheduled' : 'Ignored (sleep)')
                      : (d.inSleep ? 'In sleep window' : 'Scheduled');
                    return `
                      <tr class="${d.ignored ? 'sch-dose-ignored' : ''}">
                        <td class="py-2 pr-2 font-bold">${d.ignored ? '—' : d.index}</td>
                        <td class="py-2 pr-2 font-mono font-bold ${d.inSleep ? 'sch-dose-sleep' : 'text-slate-900'}">${escapeHtml(d.time)}</td>
                        <td class="py-2 pr-2 text-slate-600">${escapeHtml(formatGap(d.gapMinutes))}</td>
                        <td class="py-2 font-semibold ${d.inSleep ? 'text-rose-700' : 'text-slate-700'}">${escapeHtml(statusText)}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </section>

          <!-- 8. Course Overview & Rules (Collapsed by default) -->
          <details class="sch-card">
            <summary class="text-xs font-extrabold uppercase tracking-wide text-slate-800 cursor-pointer">Course overview (${plan.days.length} days)</summary>
            <div class="mt-3 space-y-2 text-xs">
              ${plan.days.map((d) => `
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-bold text-slate-700 w-12">Day ${d.day}:</span>
                  ${d.doses.map((dose) => `
                    <span class="px-2 py-0.5 rounded font-mono text-[11px] font-bold border ${dose.ignored ? 'border-dashed border-slate-300 text-slate-400 line-through' : (dose.inSleep ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-teal-200 bg-teal-50 text-teal-900')}">
                      ${escapeHtml(dose.time)}
                    </span>
                  `).join('')}
                </div>
              `).join('')}
            </div>
          </details>

          <details class="sch-card">
            <summary class="text-xs font-extrabold uppercase tracking-wide text-slate-800 cursor-pointer">Plan rule details</summary>
            <p class="mt-2 text-xs text-slate-600 leading-relaxed">
              ${escapeHtml(PLAN_META[plan.mode].rule)}
            </p>
          </details>
        </div>

        <!-- Fixed Footer -->
        <div class="sch-footer">
          <button type="button" id="sch-return-btn" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
            Return to medication entry
          </button>
          <button type="button" id="sch-use-btn" class="touch-target flex-1 py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold">
            Use this schedule
          </button>
        </div>
      </div>
    </div>
  `;

  // Bind events
  root.querySelector('#sch-close-x').addEventListener('click', closeSchedule);
  root.querySelector('#sch-return-btn').addEventListener('click', closeSchedule);
  root.querySelector('#sch-use-btn').addEventListener('click', () => window.useSchedule());

  root.querySelector('#sch-sleep-enabled').addEventListener('change', (e) => {
    sheetState.input.sleep.enabled = e.target.checked;
    renderSheet();
  });
  root.querySelector('#sch-sleep-from').addEventListener('change', (e) => {
    if (e.target.value) {
      sheetState.input.sleep.from = e.target.value;
      renderSheet();
    }
  });
  root.querySelector('#sch-sleep-to').addEventListener('change', (e) => {
    if (e.target.value) {
      sheetState.input.sleep.to = e.target.value;
      renderSheet();
    }
  });
  root.querySelector('#sch-reset-sleep-btn').addEventListener('click', () => window.schResetSleep());

  root.querySelectorAll('[data-suggest-start]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextStart = btn.getAttribute('data-suggest-start');
      sheetState.input.startTime = nextStart;
      if (onStartTimeChange) onStartTimeChange(nextStart);
      renderSheet();
    });
  });

  root.querySelectorAll('[data-plan-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      sheetState.input.mode = btn.getAttribute('data-plan-mode');
      renderSheet();
    });
  });

  root.querySelector('#sch-fresh-input')?.addEventListener('change', (e) => {
    if (e.target.value) {
      sheetState.input.freshStart = e.target.value;
      renderSheet();
    }
  });
  root.querySelector('#sch-use-suggested-btn')?.addEventListener('click', () => window.schUseSuggested());

  root.querySelector('#sch-day-select').addEventListener('change', (e) => {
    sheetState.selectedDay = Number(e.target.value);
    renderSheet();
  });
}

function onKeyDown(e) {
  if (e.key === 'Escape' && sheetState) {
    closeSchedule();
  }
}

export function closeSchedule() {
  const root = document.getElementById('sheet-root');
  if (root) root.innerHTML = '';
  document.removeEventListener('keydown', onKeyDown);
  sheetState = null;
}

export function openScheduleSheet({ med, input, onSave, onStartTimeChange }) {
  sheetState = {
    med,
    input: JSON.parse(JSON.stringify(input)),
    selectedDay: 1,
    lastPlan: null,
    onSave,
    onStartTimeChange
  };
  document.addEventListener('keydown', onKeyDown);
  renderSheet();
}

// Expose required window hooks per TRD Section 5.1
window.SeekSchedule = SeekSchedule;
window.openSchedule = openScheduleSheet;
window.schResetSleep = () => {
  if (!sheetState) return;
  sheetState.input.sleep = { enabled: true, from: '00:00', to: '06:00' };
  renderSheet();
};
window.schUseSuggested = () => {
  if (!sheetState || !sheetState.lastPlan) return;
  sheetState.input.freshStart = sheetState.lastPlan.suggestedFresh;
  renderSheet();
};
window.useSchedule = () => {
  if (!sheetState || !sheetState.lastPlan) return;
  const plan = sheetState.lastPlan;
  const meta = PLAN_META[plan.mode];
  const warning = plan.totals.scheduledInSleep > 0
    ? `${plan.totals.scheduledInSleep} dose(s) fall inside the sleep window.`
    : null;
  const savedSchedule = {
    label: meta.title,
    mode: plan.mode,
    freshStart: plan.freshStart,
    sleep: { ...sheetState.input.sleep },
    input: { ...sheetState.input },
    totals: { ...plan.totals },
    warning
  };
  const cb = sheetState.onSave;
  closeSchedule();
  if (cb) cb(savedSchedule, plan);
};
