/**
 * Arranque de la aplicación: servicios, router por hash, tema e instalación.
 *
 * La app no usa backend: todos los servicios trabajan contra IndexedDB en el
 * dispositivo y las vistas se renderizan con módulos ES nativos.
 */

import { APP_VERSION } from '../core/config.js';
import { errorMessage } from '../core/errors.js';
import { ensureInitialData } from '../modules/catalogs/defaults.js';
import { createCatalogsService } from '../modules/catalogs/catalogs-service.js';
import { createFindingsService } from '../modules/findings/findings-service.js';
import { createPhotosService } from '../modules/findings/photos-service.js';
import { createBackupService } from '../modules/reportes/backup-service.js';
import { openDatabase } from '../persistence/db.js';
import { el, icon, showToast } from './dom.js';
import { backupView } from './views/backup-view.js';
import { catalogsView } from './views/catalogs-view.js';
import { dashboardView } from './views/dashboard-view.js';
import { findingDetailView } from './views/finding-detail-view.js';
import { findingFormView } from './views/finding-form-view.js';
import { findingsView } from './views/findings-view.js';
import { helpView } from './views/help-view.js';

const THEME_KEY = 'prueba-funcional-theme';
const appRoot = document.getElementById('app');
const themeButton = document.getElementById('theme-button');
const installButton = document.getElementById('install-button');
const offlineBanner = document.getElementById('offline-banner');

let services = null;
let catalogCache = null;
let cleanups = [];
let deferredInstallPrompt = null;

function runCleanups() {
  for (const cleanup of cleanups.splice(0)) {
    try {
      cleanup();
    } catch {
      /* una limpieza no debe romper la navegación */
    }
  }
}

function onCleanup(fn) {
  if (typeof fn === 'function') cleanups.push(fn);
}

async function getCatalogs(force = false) {
  if (!catalogCache || force) catalogCache = await services.catalogs.list();
  return catalogCache;
}

function invalidateCatalogs() {
  catalogCache = null;
}

// -------------------------------- Navegación --------------------------------

function parseRoute() {
  const raw = location.hash.replace(/^#/, '');
  const [pathPart, query = ''] = raw.split('?');
  return {
    segments: pathPart.split('/').filter(Boolean).map((part) => decodeURIComponent(part)),
    query,
  };
}

function navigate(path) {
  const normalized = String(path).replace(/^#?\/?/, '');
  const target = `#/${normalized}`;
  if (location.hash === target) {
    void renderRoute({ scroll: false });
    return;
  }
  location.hash = target;
}

function updateTabs(section) {
  for (const tab of document.querySelectorAll('.tab[data-route]')) {
    if (tab.dataset.route === section) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
}

function setPageTitle(title) {
  document.title = title ? `${title} · Prueba Funcional` : 'Prueba Funcional';
}

let ctx = null;

function errorPanel(error, { title = 'No se pudo cargar la vista' } = {}) {
  return el(
    'div',
    { class: 'card error-panel stack' },
    el('div', { class: 'row' }, icon('alert'), el('h2', {}, title)),
    el('p', { class: 'small' }, errorMessage(error)),
    el(
      'div',
      { class: 'btn-row' },
      el(
        'button',
        {
          class: 'btn btn--secondary',
          type: 'button',
          onclick: () => renderRoute({ scroll: false }),
        },
        'Reintentar',
      ),
      el(
        'button',
        { class: 'btn btn--ghost', type: 'button', onclick: () => navigate('ayuda') },
        'Abrir ayuda',
      ),
    ),
  );
}

async function renderRoute({ scroll = true } = {}) {
  runCleanups();
  if (!ctx) return;
  const { segments, query } = parseRoute();
  const section = segments[0] || 'panel';
  updateTabs(section);
  appRoot.setAttribute('aria-busy', 'true');

  try {
    let view;
    if (section === 'panel' && segments.length === 1) {
      setPageTitle('Panel');
      view = await dashboardView(ctx);
    } else if (section === 'hallazgos') {
      if (segments.length === 1) {
        setPageTitle('Hallazgos');
        view = await findingsView(ctx, { query });
      } else if (segments[1] === 'nuevo' && segments.length === 2) {
        setPageTitle('Nuevo hallazgo');
        view = await findingFormView(ctx);
      } else if (segments.length === 3 && segments[2] === 'editar') {
        setPageTitle('Editar hallazgo');
        view = await findingFormView(ctx, { id: segments[1] });
      } else if (segments.length === 2) {
        setPageTitle('Detalle del hallazgo');
        view = await findingDetailView(ctx, { id: segments[1] });
      } else {
        view = notFoundView('hallazgos');
      }
    } else if (section === 'catalogos' && segments.length === 1) {
      setPageTitle('Catálogos');
      view = await catalogsView(ctx);
    } else if (section === 'respaldo' && segments.length === 1) {
      setPageTitle('Respaldo');
      view = await backupView(ctx);
    } else if (section === 'ayuda' && segments.length === 1) {
      setPageTitle('Ayuda');
      view = helpView(ctx);
    } else {
      view = notFoundView(section);
    }

    appRoot.classList.remove('app-loading');
    appRoot.replaceChildren(view);
    appRoot.removeAttribute('aria-busy');
    if (scroll) window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (error) {
    console.error('[prueba-funcional] Error al renderizar la vista', error);
    appRoot.classList.remove('app-loading');
    appRoot.replaceChildren(errorPanel(error));
    appRoot.removeAttribute('aria-busy');
  }
}

function notFoundView(section) {
  setPageTitle('Página no encontrada');
  return el(
    'div',
    { class: 'card stack' },
    el('div', { class: 'row' }, icon('alert'), el('h2', {}, 'Página no encontrada')),
    el('p', { class: 'small muted' }, `La dirección #/${section} no existe en esta aplicación.`),
    el(
      'button',
      { class: 'btn btn--primary', type: 'button', onclick: () => navigate('panel') },
      icon('back'),
      'Volver al panel',
    ),
  );
}

// ---------------------------------- Tema -----------------------------------

function applyTheme(theme) {
  const value = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = value;
  try {
    localStorage.setItem(THEME_KEY, value);
  } catch {
    /* almacenamiento no disponible */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', value === 'light' ? '#f1f5f9' : '#0b1220');
  if (themeButton) {
    themeButton.replaceChildren(
      el('span', { class: 'sr-only' }, 'Cambiar tema claro u oscuro'),
      icon(value === 'dark' ? 'sun' : 'moon'),
    );
    themeButton.title = value === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  }
}

function setupTheme() {
  let stored = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch {
    stored = null;
  }
  const preferred = stored || (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  applyTheme(preferred);
  themeButton?.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  });
}

// ------------------------- Conexión e instalación --------------------------

function setupNetwork() {
  const update = () => {
    if (offlineBanner) offlineBanner.hidden = navigator.onLine;
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

function promptInstall() {
  if (!deferredInstallPrompt) {
    showToast(
      'Para instalar: abre el menú del navegador y elige «Instalar aplicación» o «Agregar a la pantalla principal».',
      { type: 'info', timeout: 7000 },
    );
    return;
  }
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  prompt.prompt();
  if (installButton) installButton.hidden = true;
  if (ctx) ctx.installAvailable = false;
  prompt.userChoice
    ?.then((choice) => {
      if (choice?.outcome === 'accepted') showToast('Instalación iniciada.', { type: 'ok' });
    })
    .catch(() => {
      /* el usuario puede cancelar */
    });
}

// --------------------------- Service worker --------------------------------

function setupInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installButton) installButton.hidden = false;
    if (ctx) ctx.installAvailable = true;
  });
  installButton?.addEventListener('click', promptInstall);
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installButton) installButton.hidden = true;
    if (ctx) ctx.installAvailable = false;
    showToast('Aplicación instalada. Ya puedes usarla sin conexión.', { type: 'ok' });
  });
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  try {
    const registration = await navigator.serviceWorker.register('./service-worker.js', { scope: './' });
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          showToast('Hay una nueva versión disponible. Cierra y vuelve a abrir la app para actualizarla.', {
            type: 'info',
            timeout: 9000,
          });
        }
      });
    });
  } catch (error) {
    console.warn('[prueba-funcional] No se pudo registrar el service worker', error);
  }
}

// --------------------------------- Arranque --------------------------------

function fatalError(error) {
  return el(
    'div',
    { class: 'card error-panel stack' },
    el('div', { class: 'row' }, icon('alert'), el('h2', {}, 'No se pudo iniciar la aplicación')),
    el('p', { class: 'small' }, errorMessage(error)),
    el(
      'p',
      { class: 'small muted' },
      'Verifica que el navegador permita almacenamiento local, que no estés en modo privado y que haya espacio libre en el dispositivo.',
    ),
    el(
      'button',
      { class: 'btn btn--primary', type: 'button', onclick: () => location.reload() },
      icon('check'),
      'Reintentar',
    ),
  );
}

async function boot() {
  const versionLabel = document.getElementById('app-version');
  if (versionLabel) versionLabel.textContent = APP_VERSION;

  setupTheme();
  setupNetwork();
  setupInstall();

  if (!location.hash) {
    history.replaceState(null, '', '#/panel');
  }

  window.addEventListener('hashchange', () => {
    void renderRoute();
  });
  window.addEventListener('pagehide', runCleanups);

  try {
    const db = await openDatabase();
    await ensureInitialData(db);
    services = {
      db,
      catalogs: createCatalogsService({ db }),
      findings: createFindingsService({ db }),
      photos: createPhotosService({ db }),
      backups: createBackupService({ db }),
    };
    catalogCache = null;

    ctx = {
      findings: services.findings,
      photos: services.photos,
      backups: services.backups,
      catalogService: services.catalogs,
      getCatalogs,
      invalidateCatalogs,
      ensureInitialData: () => ensureInitialData(db),
      navigate,
      rerender: () => renderRoute({ scroll: false }),
      toast: showToast,
      errorMessage,
      onCleanup,
      installAvailable: Boolean(deferredInstallPrompt),
      promptInstall,
    };

    await renderRoute();
    void registerServiceWorker();
  } catch (error) {
    console.error('[prueba-funcional] Error de arranque', error);
    appRoot.classList.remove('app-loading');
    appRoot.replaceChildren(fatalError(error));
    appRoot.removeAttribute('aria-busy');
  }
}

void boot();
