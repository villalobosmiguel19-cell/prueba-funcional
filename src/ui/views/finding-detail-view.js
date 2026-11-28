/** Detalle de un hallazgo: ficha, fotografías, estado y eliminación. */

import { LIMITS } from '../../core/config.js';
import { errorMessage } from '../../core/errors.js';
import { formatBytes, formatDateTime, pluralize } from '../../core/format.js';
import { FINDING_STATUSES, getStatus } from '../../modules/findings/statuses.js';
import { pageHead, priorityBadge, statusBadge } from '../components.js';
import { confirmAction, el, icon, showToast } from '../dom.js';
import { selectInput, setBusy } from '../form-fields.js';
import { preparePhotos } from '../photo-processing.js';

function detailRow(label, value) {
  return el('div', {}, el('dt', {}, label), el('dd', {}, value || '—'));
}

export async function findingDetailView(ctx, { id } = {}) {
  const finding = await ctx.findings.get(id);
  const photos = finding.photos || [];
  const status = getStatus(finding.status);

  const thumbUrls = new Set();
  let disposed = false;
  if (typeof ctx.onCleanup === 'function') {
    ctx.onCleanup(() => {
      disposed = true;
      for (const url of thumbUrls) URL.revokeObjectURL(url);
      thumbUrls.clear();
    });
  }

  async function openLightbox(photo) {
    try {
      const data = await ctx.photos.getData(photo.id);
      if (!data?.blob) {
        showToast('La imagen ya no está disponible en este dispositivo.', { type: 'error' });
        return;
      }
      const url = URL.createObjectURL(data.blob);
      const dialog = el('dialog', { class: 'lightbox', 'aria-label': photo.name });
      const close = () => {
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
        else {
          URL.revokeObjectURL(url);
          dialog.remove();
        }
      };
      dialog.append(
        el('img', { class: 'lightbox__img', src: url, alt: photo.name }),
        el(
          'div',
          { class: 'lightbox__bar' },
          el(
            'div',
            {},
            el('p', { class: 'small strong' }, photo.name),
            el('p', { class: 'tiny muted' }, `${formatDateTime(photo.createdAt)} · ${formatBytes(photo.size)}`),
          ),
          el(
            'button',
            { class: 'btn btn--sm btn--secondary', type: 'button', onclick: close },
            icon('close'),
            'Cerrar',
          ),
        ),
      );
      dialog.addEventListener('close', () => {
        URL.revokeObjectURL(url);
        dialog.remove();
      });
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) close();
      });
      document.body.append(dialog);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } catch (error) {
      showToast(errorMessage(error), { type: 'error' });
    }
  }

  async function makePrimary(photo) {
    try {
      await ctx.photos.setPrimary(finding.id, photo.id);
      ctx.toast('Fotografía principal actualizada.', { type: 'ok' });
      ctx.rerender();
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    }
  }

  async function removePhoto(photo) {
    const confirmed = await confirmAction({
      title: 'Eliminar fotografía',
      message: `Se eliminará «${photo.name}» de este hallazgo. Esta acción no se puede deshacer.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await ctx.photos.removePhoto(photo.id);
      ctx.toast('Fotografía eliminada.', { type: 'ok' });
      ctx.rerender();
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    }
  }

  const gallery = el('div', { class: 'gallery' });
  const photoCount = photos.length;

  if (photoCount === 0) {
    gallery.append(
      el(
        'div',
        { class: 'empty', style: { gridColumn: '1 / -1' } },
        el('div', { class: 'empty__icon' }, icon('camera', { size: 24 })),
        el('h3', {}, 'Sin fotografías'),
        el('p', { class: 'small' }, 'Agrega evidencia desde la cámara o la galería del teléfono.'),
      ),
    );
  } else {
    for (const photo of photos) {
      const imageHolder = el('div', { class: 'photo-loading' }, 'Cargando…');
      const button = el(
        'button',
        {
          class: 'thumb-card__button',
          type: 'button',
          title: `Ampliar ${photo.name}`,
          'aria-label': `Ampliar ${photo.name}`,
          onclick: () => openLightbox(photo),
        },
        imageHolder,
        photo.isPrimary ? el('span', { class: 'thumb-card__flag' }, 'Principal') : null,
      );
      const card = el(
        'div',
        { class: `thumb-card ${photo.isPrimary ? 'thumb-card--primary' : ''}` },
        button,
        el(
          'div',
          { class: 'thumb-card__actions' },
          photo.isPrimary
            ? el('span', { class: 'tiny muted' }, formatBytes(photo.size))
            : el(
                'button',
                {
                  class: 'btn btn--sm btn--ghost',
                  type: 'button',
                  title: 'Marcar como principal',
                  onclick: () => makePrimary(photo),
                },
                icon('star', { size: 15 }),
                'Principal',
              ),
          el(
            'button',
            {
              class: 'btn btn--sm btn--ghost',
              type: 'button',
              title: 'Eliminar fotografía',
              onclick: () => removePhoto(photo),
            },
            icon('trash', { size: 15 }),
          ),
        ),
      );
      gallery.append(card);

      ctx.photos
        .getThumbnail?.(photo.id)
        .then((blob) => {
          if (disposed) return;
          if (!blob) throw new Error('sin miniatura');
          const url = URL.createObjectURL(blob);
          thumbUrls.add(url);
          imageHolder.replaceWith(el('img', { src: url, alt: photo.name, loading: 'lazy' }));
        })
        .catch(() => {
          if (!disposed) imageHolder.textContent = 'No disponible';
        });
    }
  }

  const remaining = Math.max(0, LIMITS.maxPhotosPerFinding - photoCount);
  const addInput = el('input', {
    id: 'add-photos',
    class: 'file-input',
    type: 'file',
    accept: 'image/*',
    multiple: true,
  });
  const addHint = el('p', { class: 'field__hint', 'aria-live': 'polite' });

  async function handleAddPhotos(fileList) {
    const files = [...(fileList || [])];
    addInput.value = '';
    if (files.length === 0) return;
    const room = Math.max(0, LIMITS.maxPhotosPerFinding - photoCount);
    if (files.length > room) {
      showToast(`Solo quedan ${room} espacios para fotografías en este hallazgo.`, { type: 'warn' });
      return;
    }
    addInput.disabled = true;
    try {
      const prepared = await preparePhotos(files, {
        limit: room,
        onProgress: (done, total) => {
          addHint.textContent = `Procesando ${done} de ${total}…`;
        },
      });
      await ctx.photos.addPhotos(finding.id, prepared);
      ctx.toast(`${pluralize(prepared.length, 'fotografía agregada', 'fotografías agregadas')}.`, { type: 'ok' });
      ctx.rerender();
    } catch (error) {
      addHint.textContent = '';
      ctx.toast(errorMessage(error), { type: 'error' });
    } finally {
      addInput.disabled = false;
    }
  }

  addInput.addEventListener('change', () => handleAddPhotos(addInput.files));

  const photoControls =
    remaining > 0
      ? el(
          'div',
          { class: 'stack-sm' },
          el(
            'div',
            { class: 'photo-picker__actions' },
            addInput,
            el(
              'label',
              { class: 'btn btn--sm btn--secondary', for: 'add-photos' },
              icon('camera'),
              'Agregar fotografías',
            ),
            el(
              'span',
              { class: 'tiny muted' },
              `${remaining} espacio${remaining === 1 ? '' : 's'} disponible${remaining === 1 ? '' : 's'}`,
            ),
          ),
          addHint,
        )
      : el('p', { class: 'tiny muted' }, `Límite alcanzado: ${LIMITS.maxPhotosPerFinding} fotografías por hallazgo.`);

  const statusSelect = selectInput({
    name: 'status',
    value: finding.status,
    options: FINDING_STATUSES.map((item) => ({ value: item.code, label: item.label })),
  });
  const statusHelp = el('p', { class: 'field__hint' }, status.description);
  const statusButton = el(
    'button',
    { class: 'btn btn--sm btn--primary', type: 'button' },
    icon('check'),
    'Actualizar estado',
  );

  statusSelect.addEventListener('change', () => {
    statusHelp.textContent = getStatus(statusSelect.value).description;
  });

  statusButton.addEventListener('click', async () => {
    if (statusSelect.value === finding.status) {
      showToast('El hallazgo ya tiene ese estado.', { type: 'info' });
      return;
    }
    setBusy(statusButton, true, 'Actualizando…');
    try {
      await ctx.findings.setStatus(finding.id, statusSelect.value);
      ctx.toast(`Estado actualizado a «${getStatus(statusSelect.value).label}».`, { type: 'ok' });
      ctx.rerender();
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    } finally {
      setBusy(statusButton, false);
    }
  });

  async function removeFinding() {
    const confirmed = await confirmAction({
      title: `Eliminar ${finding.code}`,
      message:
        'Se eliminarán el hallazgo y todas sus fotografías de este dispositivo. Exporta un respaldo antes si necesitas conservarlo.',
      confirmLabel: 'Eliminar definitivamente',
      danger: true,
      details: el('p', { class: 'tiny muted' }, finding.description),
    });
    if (!confirmed) return;
    try {
      await ctx.findings.remove(finding.id);
      ctx.toast(`Hallazgo ${finding.code} eliminado.`, { type: 'ok' });
      ctx.navigate('hallazgos');
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    }
  }


  const head = pageHead({
    eyebrow: 'Hallazgo',
    title: finding.code,
    subtitle: truncateText(finding.description, 160),
    actions: [
      el(
        'button',
        { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate(`hallazgos/${finding.id}/editar`) },
        icon('edit'),
        'Editar',
      ),
      el(
        'button',
        { class: 'btn btn--secondary', type: 'button', onclick: () => ctx.navigate('hallazgos') },
        icon('back'),
        'Volver',
      ),
    ],
  });

  const mainCard = el(
    'section',
    { class: 'card stack' },
    el(
      'div',
      { class: 'row-between' },
      el('div', { class: 'row' }, statusBadge(finding), priorityBadge(finding)),
      el('span', { class: 'tiny muted' }, `Actualizado ${formatDateTime(finding.updatedAt)}`),
    ),
    el('div', {}, el('h2', { class: 'section-title' }, 'Descripción'), el('p', { class: 'prose' }, finding.description)),
    finding.observations
      ? el(
          'div',
          {},
          el('h2', { class: 'section-title' }, 'Observaciones'),
          el('p', { class: 'prose' }, finding.observations),
        )
      : null,
  );

  const galleryCard = el(
    'section',
    { class: 'card stack' },
    el(
      'div',
      { class: 'card__head' },
      el(
        'div',
        {},
        el('h2', { class: 'card__title' }, 'Fotografías'),
        el(
          'p',
          { class: 'card__sub' },
          `${photoCount} de ${LIMITS.maxPhotosPerFinding} · Guardadas en este dispositivo`,
        ),
      ),
    ),
    photoControls,
    gallery,
  );

  const fichaCard = el(
    'section',
    { class: 'card stack' },
    el('h2', { class: 'card__title' }, 'Ficha'),
    el(
      'dl',
      { class: 'detail-list' },
      detailRow('Planta', finding.plantName),
      detailRow('Área', finding.areaName),
      detailRow('Sector', finding.sector),
      detailRow('Ubicación', finding.location),
      detailRow('Categoría', finding.categoryName),
      detailRow('Prioridad', finding.priorityName),
      detailRow(
        'Responsable',
        finding.responsibleName
          ? `${finding.responsibleName}${finding.responsibleRole ? ` · ${finding.responsibleRole}` : ''}`
          : '',
      ),
      detailRow('Detectado', formatDateTime(finding.occurredAt)),
      detailRow('Registrado', formatDateTime(finding.createdAt)),
      finding.closedAt ? detailRow('Cerrado', formatDateTime(finding.closedAt)) : null,
    ),
  );

  const statusCard = el(
    'section',
    { class: 'card stack-sm' },
    el('h2', { class: 'card__title' }, 'Estado'),
    statusSelect,
    statusHelp,
    statusButton,
  );

  const actionsCard = el(
    'section',
    { class: 'card stack-sm' },
    el('h2', { class: 'card__title' }, 'Acciones'),
    el(
      'button',
      {
        class: 'btn btn--secondary btn--block',
        type: 'button',
        onclick: () => ctx.navigate(`hallazgos/${finding.id}/editar`),
      },
      icon('edit'),
      'Editar datos',
    ),
    el(
      'button',
      { class: 'btn btn--ghost btn--block', type: 'button', onclick: () => ctx.navigate('respaldo') },
      icon('download'),
      'Exportar respaldo',
    ),
    el('hr', { style: { border: '0', borderTop: '1px solid var(--line-soft)', margin: '6px 0' } }),
    el(
      'button',
      { class: 'btn btn--danger btn--block', type: 'button', onclick: removeFinding },
      icon('trash'),
      'Eliminar hallazgo',
    ),
  );

  return el(
    'div',
    { class: 'stack-lg' },
    head,
    el(
      'div',
      { class: 'detail-grid' },
      el('div', { class: 'stack' }, mainCard, galleryCard),
      el('div', { class: 'stack' }, fichaCard, statusCard, actionsCard),
    ),
  );
}

function truncateText(value, max) {
  const text = String(value || '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

