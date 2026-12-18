// Frontend module for Technical Specification drawer & pop-up
// Displays clean, solid-surface technical specs without logos or background images.
// Guarantees zero variant flicker using active-model resolution, AbortController, cache, and skeleton loading.
import { getCurrentUser, openAuthModal } from './auth.js?v=20261212';

let drawerEl = null;
let getModelIdFn = null;
let currentVariant = '5kgf'; // Single source of truth: '5kgf' | '20kgf' | '50kgf'
let activeAbortController = null;
let lastFocus = null;
const specsCache = new Map();

// Map internal model IDs to canonical variants
export function toCanonicalVariant(id) {
  if (!id) return '5kgf';
  const clean = String(id).toLowerCase().replace(/[^0-9a-z]/g, '');
  if (clean.includes('50') || clean === 'ultra50') return '50kgf';
  if (clean.includes('20') || clean === 'pro20') return '20kgf';
  return '5kgf';
}

function resolveActiveVariant(explicitVariant) {
  if (explicitVariant) return toCanonicalVariant(explicitVariant);
  const fromCallback = getModelIdFn ? getModelIdFn() : null;
  if (fromCallback) return toCanonicalVariant(fromCallback);
  const activeBtn = document.querySelector('.models [data-model][aria-pressed="true"]');
  if (activeBtn?.dataset?.model) return toCanonicalVariant(activeBtn.dataset.model);
  const fromUrl = new URLSearchParams(window.location.search).get('model');
  if (fromUrl) return toCanonicalVariant(fromUrl);
  return currentVariant;
}

export function getCurrentVariant() {
  return resolveActiveVariant();
}

export function setCurrentVariant(variant) {
  currentVariant = toCanonicalVariant(variant);
}

export function initSpecs(getModelId) {
  getModelIdFn = getModelId;
  currentVariant = resolveActiveVariant(new URLSearchParams(window.location.search).get('model'));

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

  // Track model switches while modal is open
  window.addEventListener('dynox:model-changed', (e) => {
    const newVariant = toCanonicalVariant(e.detail?.modelId);
    currentVariant = newVariant;
    if (drawerEl && !drawerEl.hidden) {
      updateSpecVariant(newVariant);
    }
  });

  // Expose global handler for auth button and OAuth return
  window.__dynoxOpenSpecs = (variant) => {
    openSpecDrawer(variant);
  };
}

export async function openSpecDrawer(variant) {
  const targetVariant = resolveActiveVariant(variant);
  currentVariant = targetVariant;

  if (!getCurrentUser()) {
    // Preserve intent: store returnTo=specs and variant for post-login
    sessionStorage.setItem('dynox_returnTo', 'specs');
    sessionStorage.setItem('dynox_returnVariant', targetVariant);
    openAuthModal('login', 'Sign in to view and download technical specifications.');
    return;
  }

  // Ensure sign-in modal is closed before opening specs
  const authModal = document.getElementById('authModal');
  if (authModal) authModal.hidden = true;
  document.body.classList.remove('modal-open');

  drawerEl = document.getElementById('specDrawer');
  if (!drawerEl) return;

  // Render target variant skeleton or cached data BEFORE showing drawer to prevent stale 5kg flash
  if (specsCache.has(targetVariant)) {
    renderSpecData(targetVariant, specsCache.get(targetVariant));
  } else {
    renderSkeleton(targetVariant);
  }

  lastFocus = document.activeElement;
  drawerEl.hidden = false;
  document.body.classList.add('spec-drawer-open');

  await loadAndRenderSpecs(targetVariant);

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
  const targetVariant = resolveActiveVariant(variant);
  currentVariant = targetVariant;
  await loadAndRenderSpecs(targetVariant);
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

function renderSpecData(variant, data) {
  const bodyEl = document.getElementById('specDrawerBody');
  const titleEl = document.getElementById('specModelTitle');
  const badgeEl = document.getElementById('specBadge');
  const footerEl = document.getElementById('specDrawerFooter');

  if (titleEl) titleEl.textContent = data.title;
  if (badgeEl) badgeEl.textContent = data.badge;

  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="specs-modal-inner">
        <!-- Section 1: Key Parameters -->
        <div class="spec-section">
          <h3 class="spec-section-title">Key Parameters</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:34%;">Parameter</th><th style="width:66%;">Specification</th></tr>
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

        <!-- Section 2: Measurement Ranges -->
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

        <!-- Section 3: Mechanical & Structural -->
        <div class="spec-section">
          <h3 class="spec-section-title">Mechanical &amp; Structural</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:34%;">Parameter</th><th style="width:66%;">Specification</th></tr>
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
                <tr><th style="width:34%;">Parameter</th><th style="width:66%;">Specification</th></tr>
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

        <!-- Section 5: Electronics & DAQ -->
        <div class="spec-section">
          <h3 class="spec-section-title">Electronics &amp; DAQ</h3>
          <div class="spec-table-box">
            <table class="specs-data-table">
              <thead>
                <tr><th style="width:34%;">Parameter</th><th style="width:66%;">Specification</th></tr>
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
      </div>
    `;
  }

  if (footerEl) {
    const pdfHref = data.pdf || `/api/datasheet?variant=${encodeURIComponent(variant)}`;
    footerEl.innerHTML = `<a class="btn primary btn-download-spec" href="${escapeHtml(pdfHref)}" download>Download Technical Datasheet (PDF)</a>`;
  }
}

async function loadAndRenderSpecs(variant) {
  const bodyEl = document.getElementById('specDrawerBody');
  if (!bodyEl) return;

  // Abort any in-flight requests to prevent out-of-order responses
  if (activeAbortController) {
    activeAbortController.abort();
  }
  activeAbortController = new AbortController();
  const signal = activeAbortController.signal;

  if (!specsCache.has(variant)) {
    renderSkeleton(variant);
  }

  try {
    const res = await fetch(`/api/specs?variant=${encodeURIComponent(variant)}`, { signal });
    if (res.status === 401) {
      closeSpecDrawer();
      openAuthModal('login', 'Sign in to view and download technical specifications.');
      return;
    }
    if (!res.ok) {
      throw new Error(`Failed to load specs: ${res.statusText}`);
    }

    const data = await res.json();
    if (signal.aborted) return;

    specsCache.set(variant, data);
    renderSpecData(variant, data);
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
