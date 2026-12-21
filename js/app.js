import { SCREENS } from './constants.js';
import { store } from './state.js';
import { escapeHtml, showTestRunnerModal } from './ui/components.js';
import { renderScreenHome } from './ui/screenHome.js';
import { renderScreenPatient } from './ui/screenPatient.js';
import { renderScreenMedForm } from './ui/screenMedForm.js';
import { renderScreenSchedule } from './ui/screenSchedule.js';
import { renderScreenReview } from './ui/screenReview.js';
import { renderScreenEnvelope } from './ui/screenEnvelope.js';
import { renderScreenPrint } from './ui/screenPrint.js';

const STEP_MAP = {
  [SCREENS.PATIENT]: 'Step 1 of 7',
  [SCREENS.MED_FORM]: 'Step 2 of 7',
  [SCREENS.SCHEDULE]: 'Step 3 of 7',
  [SCREENS.REVIEW]: 'Step 4 of 7',
  [SCREENS.ENVELOPE]: 'Step 5–6 of 7',
  [SCREENS.PRINT]: 'Step 7 of 7'
};

function renderHeader(state) {
  const header = document.getElementById('app-header');
  if (!header) return;

  if (state.currentScreen === SCREENS.HOME || !state.record) {
    header.classList.add('hidden');
    header.innerHTML = '';
    return;
  }

  header.classList.remove('hidden');
  const isApproved = store.isRecordApprovalValid();
  const wasEverApproved = Boolean(state.record.finalApproval?.recordHash);
  const statusPill = isApproved
    ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">Approved</span>`
    : wasEverApproved
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800">Stale — Re-review</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700">Draft</span>`;

  header.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-teal-800">${STEP_MAP[state.currentScreen] || ''}</span>
          ${statusPill}
        </div>
        <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(state.record.fullName || 'New Patient')}</div>
      </div>
      <button type="button" id="hdr-home-btn" class="touch-target px-3 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shrink-0">
        Home
      </button>
    </div>
  `;

  header.querySelector('#hdr-home-btn').addEventListener('click', () => {
    store.navigate(SCREENS.HOME);
  });
}

function renderApp(state) {
  renderHeader(state);
  const main = document.getElementById('app-main');
  if (!main) return;

  switch (state.currentScreen) {
    case SCREENS.HOME:
      renderScreenHome(main, state);
      break;
    case SCREENS.PATIENT:
      renderScreenPatient(main, state);
      break;
    case SCREENS.MED_FORM:
      renderScreenMedForm(main, state);
      break;
    case SCREENS.SCHEDULE:
      renderScreenSchedule(main, state);
      break;
    case SCREENS.REVIEW:
      renderScreenReview(main, state);
      break;
    case SCREENS.ENVELOPE:
      renderScreenEnvelope(main, state);
      break;
    case SCREENS.PRINT:
      renderScreenPrint(main, state);
      break;
    default:
      renderScreenHome(main, state);
  }
}

store.subscribe(renderApp);
renderApp(store.getState());

// Support ?test=1 query parameter to launch automated tests immediately
const params = new URLSearchParams(window.location.search);
if (params.get('test') === '1') {
  showTestRunnerModal();
}
