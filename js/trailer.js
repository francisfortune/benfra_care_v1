const gsap = window.gsap || {
  to(el, vars) {
    if (!el) return;
    const dur = vars.duration ?? 0.5;
    el.style.transition = `transform ${dur}s cubic-bezier(0.22,1,0.36,1), opacity ${dur}s ease`;
    if (vars.opacity !== undefined) el.style.opacity = String(vars.opacity);
    if (vars.pointerEvents !== undefined) el.style.pointerEvents = vars.pointerEvents;
    if (vars.x !== undefined || vars.y !== undefined || vars.scale !== undefined) {
      const x = vars.x ?? 0;
      const y = vars.y ?? 0;
      const s = vars.scale ?? 1;
      el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    }
    if (typeof vars.onComplete === 'function') setTimeout(vars.onComplete, dur * 1000);
  },
  fromTo(el, fromVars, toVars) {
    if (!el) return;
    el.style.transition = 'none';
    el.style.opacity = String(fromVars.opacity ?? 1);
    el.style.transform = `translate3d(${fromVars.x ?? 0}px, ${fromVars.y ?? 0}px, 0) scale(${fromVars.scale ?? 1})`;
    void el.offsetWidth;
    this.to(el, { ...toVars, x: fromVars.x ?? 0, y: fromVars.y ?? 0 });
  }
};
const rig = document.getElementById('camera-rig');
const iframe = document.getElementById('app-frame');
const cursor = document.getElementById('cine-cursor');
const ripple = document.getElementById('cursor-ripple');
const captionBox = document.getElementById('feature-caption');
const capKicker = document.getElementById('cap-kicker');
const capTitle = document.getElementById('cap-title');
const capDesc = document.getElementById('cap-desc');
const hud = document.getElementById('trailer-hud');
const hudAct = document.getElementById('hud-act');
const preroll = document.getElementById('preroll-overlay');
const prerollNum = document.getElementById('preroll-number');
const prerollInline = document.getElementById('preroll-inline');
const endCard = document.getElementById('end-card');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const doc = () => iframe.contentDocument;
const win = () => iframe.contentWindow;

function setCaption(actLabel, kicker, title, desc) {
  hudAct.textContent = actLabel;
  capKicker.textContent = kicker;
  capTitle.textContent = title;
  capDesc.textContent = desc;
  gsap.to(captionBox, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' });
}

function setCamera(scale = 1, targetRigX = window.innerWidth / 2, targetRigY = window.innerHeight / 2) {
  if (scale <= 1.02) {
    gsap.to(rig, { x: 0, y: 0, scale: 1, duration: 0.9, ease: 'power3.out' });
    return;
  }
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const dx = (cx - targetRigX) * scale;
  const dy = (cy - targetRigY) * scale;
  const maxPanX = window.innerWidth * 0.42;
  const maxPanY = window.innerHeight * 0.44;
  gsap.to(rig, {
    x: Math.max(-maxPanX, Math.min(maxPanX, dx)),
    y: Math.max(-maxPanY, Math.min(maxPanY, dy)),
    scale,
    duration: 0.9,
    ease: 'power3.out'
  });
}

async function locateInRig(selector, timeoutMs = 4000) {
  const deadline = Date.now() + timeoutMs;
  let el = doc()?.querySelector(selector);
  while (!el && Date.now() < deadline) {
    await sleep(60);
    el = doc()?.querySelector(selector);
  }
  if (!el) throw new Error(`Trailer target not found: ${selector}`);
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  await sleep(300);

  const rect = el.getBoundingClientRect();
  const screenEl = document.getElementById('device-screen');
  const unscaledLeft = window.innerWidth / 2 - screenEl.clientWidth / 2;
  const unscaledTop = window.innerHeight / 2 - screenEl.clientHeight / 2;

  return {
    el,
    x: unscaledLeft + rect.left + rect.width / 2,
    y: unscaledTop + rect.top + rect.height / 2
  };
}

async function glideTo(selector, { zoom = 1.55, waitAfter = 420 } = {}) {
  const { el, x, y } = await locateInRig(selector);
  gsap.to(cursor, { opacity: 1, x: x - 6, y: y - 4, duration: 0.65, ease: 'power3.out' });
  setCamera(zoom, x, y);
  await sleep(680);
  if (waitAfter > 0) await sleep(waitAfter);
  return { el, x, y };
}

async function clickTarget(selector, opts = {}) {
  const { el, x, y } = await glideTo(selector, opts);
  gsap.to(cursor, { scale: 0.84, duration: 0.12 });
  gsap.fromTo(
    ripple,
    { x: x - 22, y: y - 22, scale: 0.35, opacity: 0.95 },
    { scale: 1.5, opacity: 0, duration: 0.55, ease: 'power2.out' }
  );
  await sleep(130);
  gsap.to(cursor, { scale: 1, duration: 0.12 });
  const freshEl = doc().querySelector(selector) || el;
  freshEl.click();
  await sleep(400);
  return freshEl;
}

async function setInputValue(selector, val, { zoom = 1.6, charDelay = 45 } = {}) {
  const el = await clickTarget(selector, { zoom, waitAfter: 180 });
  el.focus();
  el.value = '';
  el.dispatchEvent(new Event('input', { bubbles: true }));
  for (const ch of String(val)) {
    el.value += ch;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(charDelay);
  }
  el.dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(260);
  return el;
}

async function setTimeInput(selector, hhmm, opts = {}) {
  const el = await clickTarget(selector, opts);
  el.value = hhmm;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(450);
  return el;
}

async function runTrailerScript() {
  // Wait for the iframe's initial load and ES module render to complete naturally
  const deadline = Date.now() + 8000;
  while ((!doc() || !doc().querySelector('#btn-new-record')) && Date.now() < deadline) {
    await sleep(60);
  }
  await sleep(350);

  gsap.to(hud, { opacity: 1, duration: 0.5 });

  // =========================================================================
  // ACT 01: OPEN SCHEDULE MODULE FROM MEDICATION ENTRY
  // =========================================================================
  setCamera(1);
  setCaption(
    'ACT 01 / 05',
    '01 · Schedule Module TRD',
    'Opening the Schedule Sheet from Medication Entry',
    'Reads interval, start time, and duration (1–30 days) and launches the dedicated pharmacist sheet.'
  );
  await clickTarget('#btn-new-record', { zoom: 1.5, waitAfter: 300 });
  await setInputValue('#patient-name-input', 'Amina Okafor (Fictional)', { zoom: 1.6, charDelay: 35 });
  await clickTarget('#btn-patient-next', { zoom: 1.5, waitAfter: 350 });

  await setInputValue('#med-name-input', 'Fictimox', { zoom: 1.55, charDelay: 45 });
  await setInputValue('#med-strength-val', '500', { zoom: 1.55, charDelay: 55 });
  await setTimeInput('#med-start-time', '10:00', { zoom: 1.55 });
  await setInputValue('#med-duration-days', '3', { zoom: 1.55, charDelay: 80 });
  await clickTarget('#btn-review-schedule-options', { zoom: 1.5, waitAfter: 500 });

  // =========================================================================
  // ACT 02: SLEEP WINDOW & 1,440-MINUTE START-TIME SUGGESTIONS (T7 & T8)
  // =========================================================================
  setCamera(1);
  await sleep(700);
  setCaption(
    'ACT 02 / 05',
    '02 · Start-Time Suggestions (T7 & T8)',
    'Live Sleep Window & Optimal Start Ranges',
    '10:00 puts 2 of 8 doses inside 00:00–05:59. Tapping "06:00 to 07:59" updates the form and turns the verdict green.'
  );
  await glideTo('.sch-bar-wrap', { zoom: 1.65, waitAfter: 1100 });
  await clickTarget('[data-suggest-start="06:00"]', { zoom: 1.65, waitAfter: 1100 });

  // =========================================================================
  // ACT 03: FRESH START NEXT DAY & 24H CLOCK (T3 & T4)
  // =========================================================================
  setCamera(1);
  await sleep(500);
  setCaption(
    'ACT 03 / 05',
    '03 · Fresh Start & 24h Clock (T3 & T4)',
    'Minute-Level Day 2 Restart & Ignored Rollovers',
    'Switch to Fresh Start, edit Day 2 restart to 07:30, and inspect the 15 h 30 m gap & 24h ring clock.'
  );
  await clickTarget('[data-plan-mode="fresh"]', { zoom: 1.5, waitAfter: 550 });
  await setTimeInput('#sch-fresh-input', '07:30', { zoom: 1.6 });

  const daySel = doc().querySelector('#sch-day-select');
  if (daySel) {
    daySel.value = '2';
    daySel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  await glideTo('#sch-day-select', { zoom: 1.5, waitAfter: 1200 });
  await clickTarget('#sch-use-btn', { zoom: 1.55, waitAfter: 700 });
  await glideTo('#schedule-summary', { zoom: 1.65, waitAfter: 900 });

  // =========================================================================
  // ACT 04: 6-HOUR INTERVAL & OPTIONS A–D (T1, T2, T10)
  // =========================================================================
  setCamera(1);
  await sleep(500);
  setCaption(
    'ACT 04 / 05',
    '04 · 6-Hour Options A–D (T1, T2, T10)',
    'Prescriber vs. Pharmacist-Led Daily Patterns',
    'At 6h no start is fully clear (amber bar). Compare all 5 cards with mini clocks, select Option A, and save.'
  );
  await clickTarget('[data-interval-preset="6"]', { zoom: 1.55, waitAfter: 350 });
  await setTimeInput('#med-start-time', '08:00', { zoom: 1.55 });
  await clickTarget('#btn-review-schedule-options', { zoom: 1.5, waitAfter: 600 });
  setCamera(1);
  await sleep(900);
  await glideTo('.sch-plan-grid', { zoom: 1.45, waitAfter: 900 });
  await clickTarget('[data-plan-mode="A"]', { zoom: 1.5, waitAfter: 700 });
  await clickTarget('#sch-use-btn', { zoom: 1.55, waitAfter: 600 });
  await clickTarget('#btn-med-next', { zoom: 1.5, waitAfter: 800 });

  // =========================================================================
  // ACT 05: 17 / 17 AUTOMATED & TRD ACCEPTANCE TESTS
  // =========================================================================
  setCamera(1);
  await sleep(500);
  setCaption(
    'ACT 05 / 05',
    '05 · Verified TRD Acceptance Suite',
    '17 / 17 Unit & TRD Tests Passing',
    'Every scheduling rule, sleep-window boundary, and start-time range verified in-browser with zero dependencies.'
  );
  await clickTarget('#hdr-home-btn', { zoom: 1.5, waitAfter: 350 });
  const qaDetails = doc().querySelector('details');
  if (qaDetails && !qaDetails.open) qaDetails.open = true;
  await sleep(300);
  await clickTarget('#btn-run-tests', { zoom: 1.5, waitAfter: 1200 });
  setCamera(1);
  await sleep(2200);

  // End Card
  gsap.to(captionBox, { opacity: 0, y: 12, duration: 0.4 });
  gsap.to(hud, { opacity: 0, duration: 0.4 });
  gsap.to(cursor, { opacity: 0, duration: 0.3 });
  gsap.to(endCard, { opacity: 1, pointerEvents: 'auto', duration: 0.8, ease: 'power2.out' });
}

let countdownTimer = null;
let started = false;

function startTrailerNow() {
  if (started) return;
  started = true;
  clearInterval(countdownTimer);
  gsap.to(preroll, {
    opacity: 0,
    duration: 0.55,
    onComplete: () => {
      preroll.style.display = 'none';
      runTrailerScript().catch((err) => console.error('Trailer error:', err));
    }
  });
}

let remaining = 10;
countdownTimer = setInterval(() => {
  remaining--;
  if (remaining <= 0) {
    prerollNum.textContent = '0';
    prerollInline.textContent = '0';
    startTrailerNow();
  } else {
    prerollNum.textContent = String(remaining);
    prerollInline.textContent = String(remaining);
  }
}, 1000);

document.getElementById('btn-skip-wait').addEventListener('click', startTrailerNow);
document.getElementById('btn-replay-trailer').addEventListener('click', () => window.location.reload());
