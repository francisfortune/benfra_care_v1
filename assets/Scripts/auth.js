/* ============================================================
   SEEK CARE — AUTH PAGE
   One Auth module. Swap its methods for firebase/auth later.
   ============================================================ */

/* ---------- Auth module (mock) ---------- */
const Auth = {
  async signIn({ email, password }) {
    // REAL:
    // import { signInWithEmailAndPassword, getAuth } from "firebase/auth";
    // const cred = await signInWithEmailAndPassword(getAuth(), email, password);
    // return { pharmacyId: ..., userId: cred.user.uid };
    if (!email || !password) throw new Error('Missing credentials');
    if (password.length < 6) throw new Error('Incorrect email or password');
    return { pharmacyId: 'ph_demo', userId: 'usr_demo', email };
  },

  async signUp({ pharmacyName, fullName, email, password }) {
    // REAL:
    // import { createUserWithEmailAndPassword, updateProfile, getAuth } from "firebase/auth";
    // const cred = await createUserWithEmailAndPassword(getAuth(), email, password);
    // await updateProfile(cred.user, { displayName: fullName });
    // then POST /api/pharmacies { name: pharmacyName, ownerId: cred.user.uid }
    if (!pharmacyName || !fullName || !email || !password) throw new Error('Missing required fields');
    if (password.length < 8) throw new Error('Password must be at least 8 characters');
    return { pharmacyId: 'ph_new', userId: 'usr_new', email };
  },

  async resetPassword(email) {
    // REAL: await sendPasswordResetEmail(getAuth(), email);
    if (!email) throw new Error('Enter your email first');
    return { sent: true };
  },
};

/* ---------- DOM helpers ---------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const toastStack = $('#toast-stack');
function toast(message, type = '') {
  const t = document.createElement('div');
  t.className = 'toast' + (type ? ` toast--${type}` : '');
  t.textContent = message;
  toastStack.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(10px)';
    t.style.transition = 'opacity .25s, transform .25s';
    setTimeout(() => t.remove(), 300);
  }, 2600);
}

/* ---------- Tabs ---------- */
const tabsEl = $('.auth-tabs');
const forms  = {
  login:  $('#form-login'),
  signup: $('#form-signup'),
};

function switchTab(name) {
  tabsEl.dataset.active = name;
  $$('.auth-tab').forEach(btn => {
    const active = btn.dataset.tab === name;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  Object.entries(forms).forEach(([key, form]) => {
    const active = key === name;
    form.classList.toggle('is-active', active);
    form.hidden = !active;
  });
  // focus first input
  const first = forms[name].querySelector('input');
  if (first) setTimeout(() => first.focus(), 60);
}

$$('[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
$$('[data-goto]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.goto));
});

/* ---------- Password visibility ---------- */
$$('[data-toggle-password]').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.togglePassword);
    if (!input) return;
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    btn.textContent = showing ? 'Show' : 'Hide';
    btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
  });
});

/* ---------- Password strength ---------- */
const strengthRules = [
  { test: v => v.length >= 8,        weight: 1 },
  { test: v => /[A-Z]/.test(v),      weight: 1 },
  { test: v => /[a-z]/.test(v),      weight: 1 },
  { test: v => /\d/.test(v),         weight: 1 },
  { test: v => /[^A-Za-z0-9]/.test(v), weight: 1 },
];

function scorePassword(value) {
  if (!value) return 0;
  const passed = strengthRules.reduce((sum, r) => sum + (r.test(value) ? r.weight : 0), 0);
  return Math.min(100, Math.round((passed / strengthRules.length) * 100));
}

const strengthInput = $('#signup-password');
const strengthBar   = $('[data-strength-bar]');
const strengthLabel = $('[data-strength-label]');

if (strengthInput) {
  strengthInput.addEventListener('input', () => {
    const score = scorePassword(strengthInput.value);
    strengthBar.style.width = score + '%';
    strengthBar.style.background =
      score < 40 ? 'var(--color-danger)' :
      score < 70 ? 'var(--color-warning)' :
                   'var(--color-success)';
    strengthLabel.textContent =
      !strengthInput.value ? 'Password strength' :
      score < 40 ? 'Weak' :
      score < 70 ? 'Good' :
                   'Strong';
  });
}

/* ---------- Error rendering ---------- */
function setError(id, message) {
  const el = document.getElementById(id);
  if (!el) return;
  if (message) {
    el.textContent = message;
    el.hidden = false;
  } else {
    el.textContent = '';
    el.hidden = true;
  }
}

function markInvalid(input, invalid) {
  if (!input) return;
  if (invalid) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

/* ---------- Login submit ---------- */
forms.login.addEventListener('submit', async (e) => {
  e.preventDefault();
  setError('login-error', '');

  const email = $('#login-email');
  const password = $('#login-password');
  markInvalid(email, false);
  markInvalid(password, false);

  if (!email.value.trim())  { markInvalid(email, true);  setError('login-error', 'Enter your pharmacy email.'); return; }
  if (!password.value)      { markInvalid(password, true); setError('login-error', 'Enter your password.'); return; }

const btn = forms.login.querySelector('button[type="submit"]');
btn.disabled = true;
btn.classList.add('is-loading');

  try {
    const result = await Auth.signIn({ email: email.value.trim(), password: password.value });
    // TODO: persist session (e.g. localStorage token from firebase)
    // For now, just route to the workspace.
    toast('Signed in', 'success');
    setTimeout(() => { window.location.href = 'index.html'; }, 500);
    return result;
  } catch (err) {
    setError('login-error', err.message || 'Could not sign in.');
} finally {
  btn.disabled = false;
  btn.classList.remove('is-loading');
}
});

/* ---------- Sign up submit ---------- */
forms.signup.addEventListener('submit', async (e) => {
  e.preventDefault();
  setError('signup-error', '');

  const pharmacyName = $('#signup-pharmacy');
  const fullName     = $('#signup-name');
  const email        = $('#signup-email');
  const password     = $('#signup-password');
  const terms        = $('#signup-terms');

  [pharmacyName, fullName, email, password].forEach(i => markInvalid(i, false));

  if (!pharmacyName.value.trim()) { markInvalid(pharmacyName, true); setError('signup-error', 'Enter your pharmacy name.'); return; }
  if (!fullName.value.trim())     { markInvalid(fullName, true);     setError('signup-error', 'Enter your full name.'); return; }
  if (!email.value.trim())        { markInvalid(email, true);        setError('signup-error', 'Enter your work email.'); return; }
  if (password.value.length < 8)  { markInvalid(password, true);     setError('signup-error', 'Password must be at least 8 characters.'); return; }
  if (!terms.checked)             { setError('signup-error', 'Please accept the Terms and Privacy Policy.'); return; }

const btn = forms.signup.querySelector('button[type="submit"]');
btn.disabled = true;
btn.classList.add('is-loading');

  try {
    const result = await Auth.signUp({
      pharmacyName: pharmacyName.value.trim(),
      fullName: fullName.value.trim(),
      email: email.value.trim(),
      password: password.value,
    });
    // TODO: persist session
    toast('Pharmacy account created', 'success');
    setTimeout(() => { window.location.href = 'index.html'; }, 500);
    return result;
  } catch (err) {
    setError('signup-error', err.message || 'Could not create account.');
  } finally {
  btn.disabled = false;
  btn.classList.remove('is-loading');
}
});

/* ---------- Forgot password ---------- */
$('[data-action="forgot-password"]').addEventListener('click', async () => {
  const email = $('#login-email').value.trim();
  if (!email) {
    setError('login-error', 'Enter your pharmacy email first, then tap Forgot.');
    $('#login-email').focus();
    return;
  }
  try {
    await Auth.resetPassword(email);
    toast('Reset link sent to ' + email, 'success');
    setError('login-error', '');
  } catch (err) {
    setError('login-error', err.message || 'Could not send reset link.');
  }
});

/* ---------- Boot ---------- */
(function boot() {
  // default tab
  switchTab('login');
})();


(function boot() {
  // suppress indicator animation on first paint
  const indicator = document.querySelector('.auth-tab__indicator');
  if (indicator) {
    indicator.style.transition = 'none';
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        indicator.style.transition = '';
      });
    });
  }
  switchTab('login');
})();