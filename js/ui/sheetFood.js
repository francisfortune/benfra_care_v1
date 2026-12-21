import { FoodEvidenceProvider } from '../providers.js';
import { store } from '../state.js';
import { escapeHtml } from './components.js';

/**
 * Opens the slide-up Bottom Sheet for Source-First Food Guidance.
 * Never fabricates options when source is unavailable or inconclusive.
 * @param {object} medDraft
 * @param {(nextFoodInstruction: object) => void} onSave
 */
export async function openFoodSheet(medDraft, onSave) {
  const root = document.getElementById('sheet-root');
  if (!root) return;

  const medName = String(medDraft.name || '').trim();
  const strengthStr = medDraft.strengthValue ? `${medDraft.strengthValue} ${medDraft.strengthUnit || ''}`.trim() : '';
  const simulateOffline = store.getState().qaFlags.simulateFoodOffline;

  const renderLoading = () => {
    root.innerHTML = `
      <div id="food-backdrop" class="fixed inset-0 z-50 bg-slate-900/50 flex items-end justify-center">
        <div class="sheet-animate-in bg-white w-full max-w-[440px] rounded-t-2xl max-h-[88vh] overflow-y-auto p-5 shadow-2xl">
          <div class="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4"></div>
          <h3 class="text-base font-extrabold text-slate-900">Food Guidance Retrieval</h3>
          <p class="text-xs text-slate-500 mt-1">Checking reference source for ${escapeHtml(medName)}...</p>
          <div class="py-8 text-center text-xs font-semibold text-teal-700 animate-pulse">
            Fetching source evidence...
          </div>
        </div>
      </div>
    `;
  };

  renderLoading();

  const existing = medDraft.foodInstruction || {};
  const result = await FoodEvidenceProvider.fetchFoodGuidance(medName, strengthStr, {
    simulateOffline
  });

  // Check if backdrop was already closed during fetch
  if (!root.querySelector('#food-backdrop')) return;

  const hasSource = result.status === 'ok';
  const paraphrases = hasSource ? result.paraphrases : [];
  let selectedIdx = existing.selectedOptionIndex ?? (hasSource ? 0 : null);
  let customText = existing.approvedWording || (hasSource ? paraphrases[0] : '');

  root.innerHTML = `
    <div id="food-backdrop" class="fixed inset-0 z-50 bg-slate-900/50 flex items-end justify-center">
      <div id="food-sheet-panel" class="sheet-animate-in bg-white w-full max-w-[440px] rounded-t-2xl max-h-[88vh] overflow-y-auto shadow-2xl flex flex-col">
        <div class="p-5 space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-[11px] font-bold uppercase tracking-wider text-teal-700">Source-First Food Guidance</div>
              <h3 class="text-base font-extrabold text-slate-900">${escapeHtml(medName)} ${escapeHtml(strengthStr)}</h3>
            </div>
            <button type="button" id="food-close-btn" class="touch-target px-3 py-1 rounded-lg text-sm font-bold text-slate-500 hover:bg-slate-100">✕</button>
          </div>

          ${hasSource ? `
            <!-- Section 1: Visually Distinct Evidence Box -->
            <div class="bg-amber-50 border border-amber-300 rounded-xl p-3.5 space-y-1.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="inline-block bg-amber-200 text-amber-950 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase">
                  UNVERIFIED — PHARMACIST REVIEW REQUIRED
                </span>
                <span class="text-[10px] font-mono text-amber-900">${escapeHtml(result.referenceId)}</span>
              </div>
              <div class="text-[11px] font-bold text-slate-800">${escapeHtml(result.sourceName)}</div>
              <p class="text-xs text-slate-800 italic bg-white/80 p-2 rounded border border-amber-200">
                "${escapeHtml(result.excerpt)}"
              </p>
            </div>

            <!-- Section 2: 5 Equivalent Paraphrases -->
            <div class="space-y-2">
              <div class="text-xs font-bold text-slate-800">Select Patient-Friendly Wording (5 Equivalent Options)</div>
              <div class="space-y-2" id="food-paraphrase-list">
                ${paraphrases.map((p, idx) => `
                  <label class="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition touch-target ${selectedIdx === idx ? 'border-teal-700 bg-teal-50' : 'border-slate-200 bg-white hover:bg-slate-50'}">
                    <input type="radio" name="food-paraphrase" value="${idx}" class="mt-0.5 w-4 h-4 accent-teal-700 shrink-0" ${selectedIdx === idx ? 'checked' : ''} />
                    <span class="text-xs font-medium text-slate-800 leading-snug">${escapeHtml(p)}</span>
                  </label>
                `).join('')}
              </div>
            </div>
          ` : `
            <!-- No-Source / Unavailable State -->
            <div class="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-1.5">
              <div class="text-xs font-extrabold text-rose-900">
                ${result.status === 'unavailable' ? 'Food Guidance Provider Unavailable' : 'No Verified Source Found'}
              </div>
              <p class="text-xs text-rose-800 leading-relaxed">
                ${escapeHtml(result.message)}
              </p>
              <p class="text-[11px] text-rose-700 font-semibold">
                AI paraphrase generation is blocked when no verified source exists. Enter a custom pharmacist-verified instruction below or omit.
              </p>
            </div>
          `}

          <!-- Section 3: Edit / Custom Wording -->
          <div class="space-y-1.5">
            <label for="food-custom-textarea" class="block text-xs font-bold text-slate-800">
              ${hasSource ? 'Edit Selected or Write Custom Wording' : 'Write Custom Verified Instruction'}
            </label>
            <textarea
              id="food-custom-textarea"
              rows="3"
              placeholder="e.g., Take after a meal with a full glass of water."
              class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-600"
            >${escapeHtml(customText)}</textarea>
            <p id="food-sheet-err" class="hidden text-xs font-semibold text-rose-600"></p>
          </div>

          <div class="flex gap-2.5 pt-2">
            <button type="button" id="food-omit-btn" class="touch-target px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50">
              Remove / Omit
            </button>
            <button type="button" id="food-approve-btn" class="touch-target flex-1 py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold">
              Approve Food Wording
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    root.innerHTML = '';
  };

  root.querySelector('#food-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'food-backdrop') close();
  });
  root.querySelector('#food-close-btn').addEventListener('click', close);

  const textarea = root.querySelector('#food-custom-textarea');
  const errEl = root.querySelector('#food-sheet-err');

  root.querySelectorAll('input[name="food-paraphrase"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
      selectedIdx = Number(e.target.value);
      textarea.value = paraphrases[selectedIdx] || '';
      errEl.classList.add('hidden');
      root.querySelectorAll('#food-paraphrase-list label').forEach((lbl, idx) => {
        if (idx === selectedIdx) {
          lbl.classList.add('border-teal-700', 'bg-teal-50');
          lbl.classList.remove('border-slate-200', 'bg-white');
        } else {
          lbl.classList.remove('border-teal-700', 'bg-teal-50');
          lbl.classList.add('border-slate-200', 'bg-white');
        }
      });
    });
  });

  root.querySelector('#food-omit-btn').addEventListener('click', () => {
    onSave({
      status: 'omitted',
      evidence: hasSource
        ? {
            sourceName: result.sourceName,
            referenceId: result.referenceId,
            retrievedAt: result.retrievedAt,
            excerpt: result.excerpt
          }
        : { sourceName: null, referenceId: null, retrievedAt: null, excerpt: null },
      paraphraseOptions: paraphrases,
      selectedOptionIndex: null,
      approvedWording: '',
      approvedAt: null
    });
    close();
  });

  root.querySelector('#food-approve-btn').addEventListener('click', () => {
    const wording = textarea.value.trim();
    if (!wording) {
      errEl.textContent = 'Enter verified food wording or choose Remove / Omit.';
      errEl.classList.remove('hidden');
      return;
    }
    onSave({
      status: 'approved',
      evidence: hasSource
        ? {
            sourceName: result.sourceName,
            referenceId: result.referenceId,
            retrievedAt: result.retrievedAt,
            excerpt: result.excerpt
          }
        : {
            sourceName: 'Pharmacist Custom Entry',
            referenceId: 'CUSTOM',
            retrievedAt: new Date().toISOString(),
            excerpt: null
          },
      paraphraseOptions: paraphrases,
      selectedOptionIndex: selectedIdx,
      approvedWording: wording,
      approvedAt: new Date().toISOString()
    });
    close();
  });
}
