/** Respaldo completo (JSON), exportación CSV y borrado de datos locales. */

import { LIMITS } from '../../core/config.js';
import { errorMessage } from '../../core/errors.js';
import { formatDateTime } from '../../core/format.js';
import { buildCsv, csvFileName } from '../../modules/reportes/csv.js';
import { pageHead } from '../components.js';
import { confirmAction, downloadText, el, formatBytes, icon } from '../dom.js';
import { setBusy } from '../form-fields.js';

function summaryRows(summary) {
  return el(
    'dl',
    { class: 'detail-list' },
    summary.exportedAt
      ? el('div', {}, el('dt', {}, 'Exportado'), el('dd', {}, formatDateTime(summary.exportedAt)))
      : null,
    el('div', {}, el('dt', {}, 'Hallazgos'), el('dd', {}, String(summary.findings))),
    el('div', {}, el('dt', {}, 'Fotografías'), el('dd', {}, String(summary.photos))),
    el('div', {}, el('dt', {}, 'Peso de fotos'), el('dd', {}, formatBytes(summary.photoBytes))),
    el(
      'div',
      {},
      el('dt', {}, 'Catálogos'),
      el(
        'dd',
        {},
        `${summary.plants} plantas · ${summary.areas} áreas · ${summary.categories} categorías · ${summary.priorities} prioridades · ${summary.responsibles} responsables`,
      ),
    ),
  );
}

export async function backupView(ctx) {
  const [stats, usage] = await Promise.all([ctx.findings.stats(), ctx.photos.usage()]);
  let estimate = null;
  try {
    if (navigator.storage?.estimate) estimate = await navigator.storage.estimate();
  } catch {
    estimate = null;
  }

  const exportJsonButton = el(
    'button',
    { class: 'btn btn--primary', type: 'button' },
    icon('download'),
    'Descargar respaldo JSON',
  );
  const exportCsvButton = el(
    'button',
    { class: 'btn btn--secondary', type: 'button' },
    icon('download'),
    'Exportar CSV de hallazgos',
  );

  async function exportJson() {
    setBusy(exportJsonButton, true, 'Preparando…');
    try {
      const result = await ctx.backups.exportBackup();
      downloadText(result.json, result.filename, 'application/json');
      ctx.toast(
        `Respaldo generado: ${result.summary.findings} hallazgos y ${result.summary.photos} fotografías.`,
        { type: 'ok', timeout: 7000 },
      );
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    } finally {
      setBusy(exportJsonButton, false);
    }
  }

  async function exportCsv() {
    setBusy(exportCsvButton, true, 'Generando…');
    try {
      const rows = await ctx.findings.list({});
      if (rows.length === 0) {
        ctx.toast('No hay hallazgos para exportar.', { type: 'warn' });
        return;
      }
      downloadText(buildCsv(rows), csvFileName(), 'text/csv;charset=utf-8');
      ctx.toast(`CSV generado con ${rows.length} hallazgos.`, { type: 'ok' });
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    } finally {
      setBusy(exportCsvButton, false);
    }
  }

  exportJsonButton.addEventListener('click', exportJson);
  exportCsvButton.addEventListener('click', exportCsv);

  // -------------------------------- Importación -----------------------------

  const importInput = el('input', {
    id: 'import-file',
    class: 'file-input',
    type: 'file',
    accept: '.json,application/json',
  });
  const previewHost = el('div', { class: 'stack-sm' });
  let pendingText = '';

  async function handleImportFile(fileList) {
    const file = fileList?.[0];
    importInput.value = '';
    previewHost.replaceChildren();
    pendingText = '';
    if (!file) return;
    try {
      if (file.size > LIMITS.maxBackupChars) {
        ctx.toast('El archivo es demasiado grande para procesarlo en este dispositivo.', { type: 'error' });
        return;
      }
      const text = await file.text();
      if (text.length > LIMITS.maxBackupChars) {
        ctx.toast('El archivo es demasiado grande para procesarlo en este dispositivo.', { type: 'error' });
        return;
      }
      const preview = ctx.backups.previewBackup(text);
      if (!preview.ok) {
        previewHost.append(
          el(
            'div',
            { class: 'notice notice--danger' },
            icon('alert'),
            el(
              'div',
              { class: 'stack-sm' },
              el('strong', {}, 'El respaldo no se puede importar'),
              el(
                'ul',
                { class: 'small', style: { margin: '0', paddingLeft: '18px' } },
                preview.errors.slice(0, 8).map((message) => el('li', {}, message)),
                preview.errors.length > 8
                  ? el('li', {}, `…y ${preview.errors.length - 8} problema(s) más.`)
                  : null,
              ),
            ),
          ),
        );
        return;
      }

      pendingText = text;
      const importButton = el(
        'button',
        { class: 'btn btn--danger', type: 'button' },
        icon('upload'),
        'Importar y reemplazar datos',
      );
      importButton.addEventListener('click', async () => {
        const confirmed = await confirmAction({
          title: 'Reemplazar todos los datos',
          message:
            'La importación borra los hallazgos, catálogos y fotografías actuales de este dispositivo y los reemplaza por el contenido del respaldo. Exporta un respaldo antes si no estás seguro.',
          confirmLabel: 'Importar y reemplazar',
          danger: true,
        });
        if (!confirmed) return;
        setBusy(importButton, true, 'Importando…');
        try {
          const result = await ctx.backups.importBackupText(pendingText);
          await ctx.ensureInitialData?.();
          ctx.invalidateCatalogs();
          ctx.toast(
            `Respaldo importado: ${result.findings} hallazgos y ${result.photos} fotografías.`,
            { type: 'ok', timeout: 7000 },
          );
          ctx.navigate('panel');
        } catch (error) {
          ctx.toast(errorMessage(error), { type: 'error', timeout: 8000 });
        } finally {
          setBusy(importButton, false);
        }
      });

      previewHost.append(
        el(
          'div',
          { class: 'card card--flat stack-sm' },
          el('p', { class: 'strong' }, 'Archivo validado'),
          summaryRows(preview.summary),
          el(
            'div',
            { class: 'notice notice--warn' },
            icon('alert'),
            el('div', {}, 'Al importar se reemplaza todo el contenido actual de este navegador.'),
          ),
          importButton,
        ),
      );
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    }
  }

  importInput.addEventListener('change', () => handleImportFile(importInput.files));

  async function clearEverything() {
    const first = await confirmAction({
      title: 'Borrar todos los datos',
      message:
        'Se eliminarán todos los hallazgos, fotografías y catálogos de este navegador. La acción no se puede deshacer.',
      confirmLabel: 'Continuar',
      danger: true,
    });
    if (!first) return;
    const second = await confirmAction({
      title: '¿Descargaste un respaldo?',
      message: 'Esta es la última confirmación. Después de borrar, no habrá forma de recuperar los datos locales.',
      confirmLabel: 'Sí, borrar todo',
      cancelLabel: 'Cancelar',
      danger: true,
    });
    if (!second) return;
    try {
      await ctx.backups.clearAllData();
      await ctx.ensureInitialData?.();
      ctx.invalidateCatalogs();
      ctx.toast('Datos locales eliminados. Se recrearon los catálogos iniciales.', { type: 'ok' });
      ctx.navigate('panel');
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    }
  }

  const stat = (label, value, hint = '') =>
    el(
      'div',
      { class: 'stat' },
      el('p', { class: 'stat__label' }, label),
      el('p', { class: 'stat__value' }, value),
      hint ? el('p', { class: 'stat__hint' }, hint) : null,
    );

  const statsGrid = el(
    'div',
    { class: 'stat-grid' },
    stat('Hallazgos', stats.findings),
    stat('Fotografías', usage.count),
    stat('Peso de fotos', formatBytes(usage.bytes)),
    stat('Catálogos', stats.catalogs),
    stat('Uso del navegador', estimate ? formatBytes(estimate.usage) : '—', 'Incluye caché y otros datos'),
    stat('Cuota estimada', estimate ? formatBytes(estimate.quota) : '—', 'Espacio máximo del navegador'),
  );

  const exportCard = el(
    'section',
    { class: 'card stack' },
    el(
      'div',
      { class: 'card__head' },
      el(
        'div',
        {},
        el('h2', { class: 'card__title' }, 'Exportar'),
        el('p', { class: 'card__sub' }, 'Descarga una copia completa o una planilla para Excel.'),
      ),
    ),
    el(
      'p',
      { class: 'small muted' },
      'El respaldo JSON incluye hallazgos, catálogos y fotografías comprimidas en base64. Guárdalo en un lugar seguro: es la única forma de recuperar los datos si cambias de teléfono o borras la aplicación.',
    ),
    el('div', { class: 'btn-row' }, exportJsonButton, exportCsvButton),
    el(
      'p',
      { class: 'tiny muted' },
      `Con muchas fotografías, preparar el respaldo puede tardar varios segundos. Límite de texto: ${Math.round(
        LIMITS.maxBackupChars / (1024 * 1024),
      )} MB.`,
    ),
  );

  const importCard = el(
    'section',
    { class: 'card stack' },
    el(
      'div',
      { class: 'card__head' },
      el(
        'div',
        {},
        el('h2', { class: 'card__title' }, 'Importar'),
        el('p', { class: 'card__sub' }, 'Restaura un respaldo JSON generado por esta aplicación.'),
      ),
    ),
    el(
      'div',
      { class: 'photo-picker' },
      el(
        'p',
        { class: 'small muted' },
        'Selecciona el archivo .json. Primero se valida completo; nada se modifica hasta que confirmes.',
      ),
      el(
        'div',
        { class: 'photo-picker__actions' },
        importInput,
        el(
          'label',
          { class: 'btn btn--secondary', for: 'import-file' },
          icon('upload'),
          'Elegir archivo de respaldo',
        ),
      ),
    ),
    previewHost,
    el(
      'p',
      { class: 'tiny muted' },
      'La importación reemplaza los datos actuales. Si el archivo tiene errores, se rechaza completo.',
    ),
  );

  const dangerCard = el(
    'section',
    { class: 'card danger-zone stack' },
    el('h2', { class: 'card__title' }, 'Borrar datos locales'),
    el(
      'p',
      { class: 'small muted' },
      'Elimina hallazgos, fotografías y catálogos de este navegador, y recrea los catálogos iniciales. No afecta a otros dispositivos.',
    ),
    el(
      'button',
      { class: 'btn btn--danger', type: 'button', onclick: clearEverything },
      icon('trash'),
      'Borrar todos los datos',
    ),
  );

  const tipsCard = el(
    'section',
    { class: 'card stack-sm' },
    el('h2', { class: 'card__title' }, 'Buenas prácticas'),
    el(
      'ul',
      { class: 'small muted', style: { margin: '0', paddingLeft: '18px' } },
      el('li', {}, 'Exporta un respaldo al final de cada jornada o antes de actualizar la app.'),
      el('li', {}, 'El CSV sirve para revisar en Excel, pero no incluye fotografías ni permite restaurar.'),
      el('li', {}, 'El navegador puede borrar los datos si el teléfono se queda sin espacio.'),
      el('li', {}, 'Instala la app en la pantalla de inicio para que el almacenamiento sea más estable.'),
    ),
  );

  const head = pageHead({
    eyebrow: 'Datos',
    title: 'Respaldo y exportación',
    subtitle:
      'Los datos viven únicamente en este navegador. Exporta respaldos periódicos y guárdalos fuera del teléfono.',
  });

  return el(
    'div',
    { class: 'stack-lg' },
    head,
    el(
      'div',
      { class: 'notice' },
      icon('shield'),
      el(
        'div',
        {},
        el('strong', {}, 'Sin servidores ni cuentas.'),
        el(
          'p',
          { class: 'small muted' },
          'Nada se envía a internet: todo se guarda en el almacenamiento local del dispositivo.',
        ),
      ),
    ),
    statsGrid,
    el('div', { class: 'grid-2' }, exportCard, importCard),
    el('div', { class: 'grid-2' }, dangerCard, tipsCard),
  );
}

