// Frontend module for Technical Specification drawer & pop-up
// Displays clean, solid-surface technical specs without logos or background images.
// Guarantees zero variant flicker using AbortController, skeleton loading, and single-source-of-truth currentVariant.
import { getCurrentUser, openAuthModal } from './auth.js';

let drawerEl = null;
let currentVariant = '5kgf'; // Single source of truth: '5kgf' | '10kgf' | '20kgf' | '50kgf'
let activeAbortController = null;
let lastFocus = null;

// Map internal model IDs to canonical variants
export function toCanonicalVariant(id) {
  if (!id) return '5kgf';
  const clean = String(id).toLowerCase().replace(/[^0-9a-z]/g, '');
  if (clean.includes('50') || clean === 'ultra50') return '50kgf';
  if (clean.includes('20') || clean === 'pro20') return '20kgf';
  if (clean.includes('10') || clean === 'standard10') return '10kgf';
  return '5kgf';
}

export function getCurrentVariant() {
  return currentVariant;
}

export function setCurrentVariant(variant) {
  currentVariant = toCanonicalVariant(variant);
}

export function initSpecs(getModelId) {
  drawerEl = document.getElementById('specDrawer');
  if (!drawerEl) return;

  const closeBtn = document.getElementById('specClose');
  if (closeBtn) closeBtn.addEventListener('click', closeSpecDrawer);

  drawerEl.addEventListener('click', (e) => {
    if (e.target.id === 'specDrawer') closeSpecDrawer();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !drawerEl.hidden) {
      e.stopPropagation();
      closeSpecDrawer();
    }
  });

  // Dynamic button render listener
  window.addEventListener('dynox:auth-buttons-rendered', () => {
    const bSpec = document.getElementById('bSpec');
    if (bSpec) {
      bSpec.addEventListener('click', () => {
        openSpecDrawer(toCanonicalVariant(getModelId ? getModelId() : currentVariant));
      });
    }
  });

  // Track model switches while modal is open
  window.addEventListener('dynox:model-changed', (e) => {
    const newVariant = toCanonicalVariant(e.detail?.modelId);
    currentVariant = newVariant;
    if (!drawerEl.hidden) {
      updateSpecVariant(newVariant);
    }
  });

  // Expose global handler for OAuth return or deep link
  window.__dynoxOpenSpecs = (variant) => {
    openSpecDrawer(toCanonicalVariant(variant || currentVariant));
  };
}

export async function openSpecDrawer(variant) {
  currentVariant = toCanonicalVariant(variant || currentVariant);

  if (!getCurrentUser()) {
    // Preserve intent: store returnTo=specs and variant for post-login
    sessionStorage.setItem('dynox_returnTo', 'specs');
    sessionStorage.setItem('dynox_returnVariant', currentVariant);
    openAuthModal('login');
    return;
  }

  // Ensure sign-in modal is closed before opening specs
  const authModal = document.getElementById('authModal');
  if (authModal) authModal.hidden = true;
  document.body.classList.remove('modal-open');

  drawerEl = document.getElementById('specDrawer');
  if (!drawerEl) return;

  lastFocus = document.activeElement;
  drawerEl.hidden = false;
  document.body.classList.add('spec-drawer-open');

  await loadAndRenderSpecs(currentVariant);

  const closeBtn = document.getElementById('specClose');
  if (closeBtn) closeBtn.focus();
}

export function closeSpecDrawer() {
  if (!drawerEl) return;
  drawerEl.hidden = true;
  document.body.classList.remove('spec-drawer-open');
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (lastFocus) lastFocus.focus();
}

export async function updateSpecVariant(variant) {
  currentVariant = toCanonicalVariant(variant);
  await loadAndRenderSpecs(currentVariant);
}

// Skeleton renderer to eliminate any flicker
function renderSkeleton(variant) {
  const bodyEl = document.getElementById('specDrawerBody');
  const titleEl = document.getElementById('specModelTitle');
  const badgeEl = document.getElementById('specBadge');
  const footerEl = document.getElementById('specDrawerFooter');

  const kgfNumber = variant.replace('kgf', '');
  if (titleEl) titleEl.textContent = `Technical Specifications, DYNOX ${kgfNumber} kgf`;
  if (badgeEl) badgeEl.textContent = `${kgfNumber} kgf`;

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="spec-skeleton-wrap">
        <div class="spec-skeleton-bar lg"></div>
        <div class="spec-skeleton-bar md"></div>
        <div class="spec-skeleton-table">
          <div class="spec-skeleton-row"></div>
          <div class="spec-skeleton-row"></div>
          <div class="spec-skeleton-row"></div>
          <div class="spec-skeleton-row"></div>
          <div class="spec-skeleton-row"></div>
        </div>
      </div>
    `;
  }
  if (footerEl) {
    footerEl.innerHTML = '';
  }
}

async function loadAndRenderSpecs(variant) {
  const bodyEl = document.getElementById('specDrawerBody');
  const titleEl = document.getElementById('specModelTitle');
  const badgeEl = document.getElementById('specBadge');
  const footerEl = document.getElementById('specDrawerFooter');

  if (!bodyEl) return;

  // Abort any in-flight requests to prevent out-of-order responses
  if (activeAbortController) {
    activeAbortController.abort();
  }
  activeAbortController = new AbortController();
  const signal = activeAbortController.signal;

  // Immediate skeleton matching requested variant
  renderSkeleton(variant);

  try {
    const res = await fetch(`/api/specs?variant=${encodeURIComponent(variant)}`, { signal });
    if (res.status === 401) {
      closeSpecDrawer();
      openAuthModal('login');
      return;
    }
    if (!res.ok) {
      throw new Error(`Failed to load specs: ${res.statusText}`);
    }

    const data = await res.json();
    if (signal.aborted) return;

    if (titleEl) titleEl.textContent = data.title;
    if (badgeEl) badgeEl.textContent = data.badge;

    // Render cleanly formatted sections in the required order:
    // Key parameters, Measurement ranges, Mechanical and structural, Compatibility, Electronics and software, Included, Safety
    bodyEl.innerHTML = `
      <div class="specs-modal-inner">
        <!-- Section 1: Key parameters -->
        <div class="spec-section">
          <h3 class="spec-section-title">Key Parameters</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:32%;">Parameter</th><th style="width:68%;">Specification / Description</th></tr>
              </thead>
              <tbody>
                ${(data.keyParameters || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td class="cell-val">${escapeHtml(r.spec)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Section 2: Measurement ranges (Parameter / Min / Max / Tolerance / Unit) -->
        <div class="spec-section">
          <h3 class="spec-section-title">Measurement Ranges</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr>
                  <th>Parameter</th>
                  <th>Min</th>
                  <th>Max</th>
                  <th>Tolerance</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                ${(data.measurementRanges || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td>${escapeHtml(r.min)}</td>
                    <td><strong>${escapeHtml(r.max)}</strong></td>
                    <td><span class="range-pill">${escapeHtml(r.tolerance)}</span></td>
                    <td>${escapeHtml(r.unit)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Section 3: Mechanical and structural -->
        <div class="spec-section">
          <h3 class="spec-section-title">Mechanical and Structural</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:32%;">Parameter</th><th style="width:68%;">Specification</th></tr>
              </thead>
              <tbody>
                ${(data.mechanical || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td class="cell-val">${escapeHtml(r.spec)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Section 4: Compatibility -->
        <div class="spec-section">
          <h3 class="spec-section-title">Compatibility</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:32%;">Parameter</th><th style="width:68%;">Specification</th></tr>
              </thead>
              <tbody>
                ${(data.compatibility || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td class="cell-val">${escapeHtml(r.spec)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Section 5: Electronics and software -->
        <div class="spec-section">
          <h3 class="spec-section-title">Electronics and Software</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:32%;">Parameter</th><th style="width:68%;">Specification</th></tr>
              </thead>
              <tbody>
                ${(data.electronics || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td class="cell-val">${escapeHtml(r.spec)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Section 6: Included & Safety -->
        <div class="spec-section">
          <h3 class="spec-section-title">Included and Safety</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:32%;">Parameter</th><th style="width:68%;">Details</th></tr>
              </thead>
              <tbody>
                ${(data.included || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td class="cell-val">${escapeHtml(r.spec)}</td>
                  </tr>
                `).join('')}
                ${(data.safety || []).map((r) => `
                  <tr>
                    <td class="cell-param">${escapeHtml(r.param)}</td>
                    <td class="cell-val">${escapeHtml(r.spec)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Download button removed per UI cleanup requirements.
  } catch (err) {
    if (err.name === 'AbortError') return;
    bodyEl.innerHTML = `<div class="spec-error"><p>Could not load specifications: ${escapeHtml(err.message)}</p></div>`;
  }
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}
