// Frontend authentication client & state management for DynoX.
// Manages user session, top bar actions, and automatic "Specs" opening upon authentication.
import { toCanonicalVariant, getCurrentVariant } from './specs.js';

let currentUser = null;
let csrfToken = '';
const listeners = new Set();

export function onAuthStateChanged(cb) {
  listeners.add(cb);
  cb(currentUser);
  return () => listeners.delete(cb);
}

function notify() {
  for (const cb of listeners) {
    try { cb(currentUser); } catch (e) { console.error(e); }
  }
}

export function getCurrentUser() {
  return currentUser;
}

export function getCsrfToken() {
  return csrfToken;
}

// Check session on page load
export async function checkAuth() {
  try {
    const res = await fetch('/api/auth/me');
    const data = await res.json();
    if (data.csrfToken) csrfToken = data.csrfToken;
    if (res.ok && data.authenticated && data.user) {
      currentUser = data.user;
    } else {
      currentUser = null;
    }
  } catch (err) {
    currentUser = null;
  }
  notify();
  renderTopBarActions();
  return currentUser;
}

export async function login({ email, password }) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken
    },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to sign in');
  }
  currentUser = data.user;
  closeAuthModal();
  notify();
  renderTopBarActions();
  handlePostAuthIntent();
  return currentUser;
}

export async function signup({ name, email, password, organisation }) {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken
    },
    body: JSON.stringify({ name, email, password, organisation })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to sign up');
  }
  return data;
}

export async function forgotPassword(email) {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken
    },
    body: JSON.stringify({ email })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to request password reset');
  }
  return data;
}

export async function resetPassword(token, password) {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken
    },
    body: JSON.stringify({ token, password })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to reset password');
  }
  currentUser = data.user;
  notify();
  renderTopBarActions();
  handlePostAuthIntent();
  return data;
}

export async function verifyEmail(token) {
  const res = await fetch('/api/auth/verify-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken
    },
    body: JSON.stringify({ token })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Email verification failed');
  }
  currentUser = data.user;
  notify();
  renderTopBarActions();
  handlePostAuthIntent();
  return data;
}

export async function logout() {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken }
    });
  } finally {
    currentUser = null;
    notify();
    renderTopBarActions();
  }
}

// Automatically fulfill stored intent (e.g. open specs pop-up directly) after login
export function handlePostAuthIntent() {
  const returnTo = sessionStorage.getItem('dynox_returnTo');
  const returnVariant = sessionStorage.getItem('dynox_returnVariant');
  sessionStorage.removeItem('dynox_returnTo');
  sessionStorage.removeItem('dynox_returnVariant');

  if (returnTo === 'specs' && window.__dynoxOpenSpecs) {
    closeAuthModal();
    setTimeout(() => {
      window.__dynoxOpenSpecs(returnVariant || getCurrentVariant());
    }, 150);
  } else if (returnTo === 'save') {
    closeAuthModal();
    setTimeout(() => {
      if (window.__rts?.saveImage) window.__rts.saveImage();
    }, 150);
  } else if (returnTo === 'quote') {
    closeAuthModal();
    setTimeout(() => {
      if (window.__dynoxOpenQuote) window.__dynoxOpenQuote();
    }, 150);
  }
}

// Dynamic Top Bar Actions rendering
// "Sign in" renamed to "Specs" per Master Prompt B1
export function renderTopBarActions() {
  const container = document.querySelector('.topbar .actions');
  if (!container) return;

  container.innerHTML = '';

  // In assembled/default view, only Specs and Save Image show initially.
  // After login, Get a quote and the logged-in user menu appear.
  const bSpec = document.createElement('button');
  bSpec.id = 'bSpec';
  bSpec.className = 'btn primary';
  bSpec.textContent = 'Specs';
  bSpec.setAttribute('aria-haspopup', 'dialog');
  bSpec.addEventListener('click', () => {
    if (currentUser) {
      if (window.__dynoxOpenSpecs) window.__dynoxOpenSpecs(getCurrentVariant());
    } else {
      sessionStorage.setItem('dynox_returnTo', 'specs');
      sessionStorage.setItem('dynox_returnVariant', getCurrentVariant());
      openAuthModal('login');
    }
  });

  const bSave = document.createElement('button');
  bSave.id = 'bSave';
  bSave.className = 'btn';
  bSave.textContent = 'Save image';
  bSave.addEventListener('click', (e) => {
    if (!currentUser) {
      e.stopImmediatePropagation();
      sessionStorage.setItem('dynox_returnTo', 'save');
      openAuthModal('login');
    }
  });

  container.appendChild(bSpec);
  container.appendChild(bSave);

  if (currentUser) {
    const bQuote = document.createElement('button');
    bQuote.id = 'bQuote';
    bQuote.className = 'btn primary';
    bQuote.textContent = 'Get a quote';
    bQuote.addEventListener('click', () => {
      if (window.__dynoxOpenQuote) window.__dynoxOpenQuote();
    });
    container.appendChild(bQuote);
  }

  if (currentUser) {
    // User profile avatar & logout menu
    const userWrap = document.createElement('div');
    userWrap.className = 'user-menu-wrap';

    const userPill = document.createElement('button');
    userPill.className = 'btn user-pill';
    userPill.title = currentUser.email;
    userPill.innerHTML = `
      <span class="user-avatar">${(currentUser.name || currentUser.email)[0].toUpperCase()}</span>
      <span class="user-name">${escapeHtml(currentUser.name || currentUser.email.split('@')[0])}</span>
    `;

    const dropdown = document.createElement('div');
    dropdown.className = 'user-dropdown';
    dropdown.hidden = true;
    dropdown.innerHTML = `
      <div class="user-info">
        <p class="user-info-name">${escapeHtml(currentUser.name || '')}</p>
        <p class="user-info-email">${escapeHtml(currentUser.email)}</p>
      </div>
      <a href="/admin/logs" class="btn admin-link" style="margin-bottom:8px;text-align:center;display:block;text-decoration:none;">Admin Logs</a>
      <button id="bLogout" class="btn text-danger">Sign out</button>
    `;

    userPill.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.hidden = !dropdown.hidden;
    });

    document.addEventListener('click', () => {
      dropdown.hidden = true;
    });

    userWrap.appendChild(userPill);
    userWrap.appendChild(dropdown);
    container.appendChild(userWrap);

    const bLogout = dropdown.querySelector('#bLogout');
    bLogout.addEventListener('click', () => logout());
  }

  // Dispatch custom event for app.js and quote.js
  window.dispatchEvent(new CustomEvent('dynox:auth-buttons-rendered', { detail: { user: currentUser } }));
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// Auth Modal UI Controller
export function initAuthModal() {
  const modal = document.getElementById('authModal');
  if (!modal) return;

  const closeBtn = document.getElementById('authClose');
  if (closeBtn) closeBtn.addEventListener('click', closeAuthModal);

  modal.addEventListener('click', (e) => {
    if (e.target.id === 'authModal') closeAuthModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) {
      e.stopPropagation();
      closeAuthModal();
    }
  });

  // Switch tabs
  const tabLogin = document.getElementById('tabAuthLogin');
  const tabSignup = document.getElementById('tabAuthSignup');
  if (tabLogin && tabSignup) {
    tabLogin.addEventListener('click', () => switchAuthView('login'));
    tabSignup.addEventListener('click', () => switchAuthView('signup'));
  }

  // Forgot password link
  const linkForgot = document.getElementById('linkForgotPassword');
  if (linkForgot) {
    linkForgot.addEventListener('click', (e) => {
      e.preventDefault();
      switchAuthView('forgot');
    });
  }

  const linkBackToLogin = document.getElementById('linkBackToLogin');
  if (linkBackToLogin) {
    linkBackToLogin.addEventListener('click', (e) => {
      e.preventDefault();
      switchAuthView('login');
    });
  }

  // Google sign in button (preserves variant and returnTo intent)
  const bGoogle = document.getElementById('bGoogleSignIn');
  if (bGoogle) {
    bGoogle.addEventListener('click', async () => {
      const variant = getCurrentVariant();
      const returnTo = sessionStorage.getItem('dynox_returnTo') || 'specs';
      const targetUrl = `/api/auth/google?returnTo=${encodeURIComponent(returnTo)}&variant=${encodeURIComponent(variant)}`;

      try {
        const res = await fetch(targetUrl);
        if (res.status === 503) {
          const data = await res.json().catch(() => ({}));
          const statusEl = document.getElementById('loginStatus');
          if (statusEl) {
            statusEl.className = 'auth-status warn';
            statusEl.textContent = data.error || 'Google Sign-In is not configured yet. Please sign in with email & password or set GOOGLE_CLIENT_ID.';
            statusEl.hidden = false;
          }
          return;
        }
        window.location.href = targetUrl;
      } catch {
        window.location.href = targetUrl;
      }
    });
  }

  // Form submit handlers
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('loginStatus');
      const submitBtn = loginForm.querySelector('button[type="submit"]');
      const email = loginForm.elements.email.value;
      const password = loginForm.elements.password.value;

      statusEl.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in…';

      try {
        await login({ email, password });
        closeAuthModal();
      } catch (err) {
        statusEl.className = 'auth-status error';
        statusEl.textContent = err.message;
        statusEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign in';
      }
    });
  }

  const signupForm = document.getElementById('signupForm');
  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('signupStatus');
      const submitBtn = signupForm.querySelector('button[type="submit"]');
      const name = signupForm.elements.name.value;
      const email = signupForm.elements.email.value;
      const organisation = signupForm.elements.organisation.value;
      const password = signupForm.elements.password.value;

      statusEl.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account…';

      try {
        const res = await signup({ name, email, password, organisation });
        statusEl.className = 'auth-status ok';
        statusEl.textContent = res.message;
        statusEl.hidden = false;
        signupForm.reset();
      } catch (err) {
        statusEl.className = 'auth-status error';
        statusEl.textContent = err.message;
        statusEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create account';
      }
    });
  }

  const forgotForm = document.getElementById('forgotForm');
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('forgotStatus');
      const submitBtn = forgotForm.querySelector('button[type="submit"]');
      const email = forgotForm.elements.email.value;

      statusEl.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending link…';

      try {
        const res = await forgotPassword(email);
        statusEl.className = 'auth-status ok';
        statusEl.textContent = res.message;
        statusEl.hidden = false;
        forgotForm.reset();
      } catch (err) {
        statusEl.className = 'auth-status error';
        statusEl.textContent = err.message;
        statusEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send reset link';
      }
    });
  }

  checkUrlAuthParams();
}

export function openAuthModal(initialView = 'login') {
  const modal = document.getElementById('authModal');
  if (!modal) return;
  switchAuthView(initialView);
  modal.hidden = false;
  document.body.classList.add('modal-open');
}

export function closeAuthModal() {
  const modal = document.getElementById('authModal');
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove('modal-open');
}

export function switchAuthView(view) {
  const views = ['login', 'signup', 'forgot', 'reset'];
  views.forEach((v) => {
    const el = document.getElementById(`authView_${v}`);
    if (el) el.hidden = v !== view;
  });

  const tabLogin = document.getElementById('tabAuthLogin');
  const tabSignup = document.getElementById('tabAuthSignup');
  const tabsWrap = document.getElementById('authTabs');

  if (tabsWrap) {
    tabsWrap.hidden = (view === 'forgot' || view === 'reset');
  }
  if (tabLogin) tabLogin.classList.toggle('active', view === 'login');
  if (tabSignup) tabSignup.classList.toggle('active', view === 'signup');
}

async function checkUrlAuthParams() {
  const params = new URLSearchParams(window.location.search);
  const verifyToken = params.get('verifyEmail');
  const resetToken = params.get('resetPassword');
  const authError = params.get('authError');
  const loginSuccess = params.get('login');
  const returnTo = params.get('returnTo');
  const variant = params.get('variant');

  if (verifyToken) {
    openAuthModal('login');
    const statusEl = document.getElementById('loginStatus');
    statusEl.className = 'auth-status ok';
    statusEl.textContent = 'Verifying your email…';
    statusEl.hidden = false;
    try {
      await verifyEmail(verifyToken);
      statusEl.textContent = 'Email verified successfully! You are now signed in.';
      setTimeout(() => {
        closeAuthModal();
        handlePostAuthIntent();
      }, 1500);
    } catch (err) {
      statusEl.className = 'auth-status error';
      statusEl.textContent = err.message;
    }
    history.replaceState(null, '', window.location.pathname);
  } else if (resetToken) {
    openAuthModal('reset');
    const resetForm = document.getElementById('resetForm');
    if (resetForm) {
      resetForm.onsubmit = async (e) => {
        e.preventDefault();
        const statusEl = document.getElementById('resetStatus');
        const pw = resetForm.elements.password.value;
        statusEl.hidden = true;
        try {
          await resetPassword(resetToken, pw);
          statusEl.className = 'auth-status ok';
          statusEl.textContent = 'Password reset! You are now logged in.';
          setTimeout(() => {
            closeAuthModal();
            handlePostAuthIntent();
          }, 1500);
          history.replaceState(null, '', window.location.pathname);
        } catch (err) {
          statusEl.className = 'auth-status error';
          statusEl.textContent = err.message;
          statusEl.hidden = false;
        }
      };
    }
  } else if (loginSuccess === 'success') {
    // Post-OAuth redirect handling
    history.replaceState(null, '', window.location.pathname);
    closeAuthModal();
    if (returnTo === 'specs' && window.__dynoxOpenSpecs) {
      setTimeout(() => {
        closeAuthModal();
        window.__dynoxOpenSpecs(variant || getCurrentVariant());
      }, 200);
    } else if (returnTo === 'save') {
      setTimeout(() => {
        closeAuthModal();
        if (window.__rts?.saveImage) window.__rts.saveImage();
      }, 200);
    } else if (returnTo === 'quote') {
      setTimeout(() => {
        closeAuthModal();
        if (window.__dynoxOpenQuote) window.__dynoxOpenQuote();
      }, 200);
    }
  } else if (authError) {
    openAuthModal('login');
    const statusEl = document.getElementById('loginStatus');
    statusEl.className = 'auth-status error';
    statusEl.textContent = `Sign in error: ${authError.replace(/_/g, ' ')}`;
    statusEl.hidden = false;
    history.replaceState(null, '', window.location.pathname);
  }
}
