/** Formulario de alta y edición de hallazgos. */

import { LIMITS } from '../../core/config.js';
import { errorMessage, ValidationError } from '../../core/errors.js';
import { toDateTimeInputValue } from '../../core/format.js';
import { DEFAULT_STATUS, FINDING_STATUSES } from '../../modules/findings/statuses.js';
import { pageHead } from '../components.js';
import { el, icon, showToast } from '../dom.js';
import {
  applyFieldErrors,
  clearFieldErrors,
  field,
  selectInput,
  setBusy,
  setSelectOptions,
  textareaInput,
  textInput,
} from '../form-fields.js';
import { preparePhotos } from '../photo-processing.js';

function sortByName(items) {
  return [...items].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es', { sensitivity: 'base' }));
}

/** Muestra solo registros activos, pero conserva el valor actual aunque esté inactivo. */
function activeWithCurrent(items, currentId) {
  const active = items.filter((item) => item.active !== false);
  const current = items.find((item) => item.id === currentId);
  if (current && !active.some((item) => item.id === current.id)) active.push(current);
  return active;
}

function optionList(items) {
  return items.map((item) => ({
    value: item.id,
    label: item.active === false ? `${item.name} (inactivo/a)` : item.name,
  }));
}

export async function findingFormView(ctx, { id = null } = {}) {
  const isEdit = Boolean(id);
  const catalogs = await ctx.getCatalogs();
  const existing = isEdit ? await ctx.findings.get(id) : null;

  const plants = sortByName(activeWithCurrent(catalogs.plants, existing?.plantId));
  const categories = sortByName(activeWithCurrent(catalogs.categories, existing?.categoryId));
  const priorities = [...activeWithCurrent(catalogs.priorities, existing?.priorityId)].sort(
    (a, b) => Number(a.level) - Number(b.level) || String(a.name).localeCompare(String(b.name), 'es'),
  );
  const responsibles = sortByName(activeWithCurrent(catalogs.responsibles, existing?.responsibleId));

  if (!isEdit && (plants.length === 0 || categories.length === 0 || priorities.length === 0)) {
    return el(
      'div',
      { class: 'stack-lg' },
      pageHead({ eyebrow: 'Registro', title: 'Nuevo hallazgo' }),
      el(
        'div',
        { class: 'card stack' },
        el('div', { class: 'notice notice--warn' }, icon('alert'), el('div', {}, el('strong', {}, 'Faltan datos base'))),
        el(
          'p',
          { class: 'small muted' },
          'Para registrar un hallazgo necesitas al menos una planta, una categoría y una prioridad activas. Las categorías y prioridades genéricas se crean la primera vez que abres la app.',
        ),
        el(
          'div',
          { class: 'btn-row' },
          el(
            'button',
            { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('catalogos') },
            icon('database'),
            'Ir a Catálogos',
          ),
          el(
            'button',
            { class: 'btn btn--secondary', type: 'button', onclick: () => ctx.navigate('panel') },
            'Volver al panel',
          ),
        ),
      ),
    );
  }

  const isCreate = !isEdit;
  const initial = existing || {};
  const initialPlantId = initial.plantId || plants[0]?.id || '';

  const occurredInput = textInput({
    name: 'occurredAt',
    type: 'datetime-local',
    value: initial.occurredAt ? toDateTimeInputValue(initial.occurredAt) : toDateTimeInputValue(),
    required: true,
  });
  const plantSelect = selectInput({
    name: 'plantId',
    value: initialPlantId,
    options: optionList(plants),
    required: true,
  });
  const areaSelect = selectInput({ name: 'areaId', value: initial.areaId || '', placeholder: 'Sin área específica' });
  const sectorInput = textInput({
    name: 'sector',
    value: initial.sector || '',
    maxlength: LIMITS.sectorMax,
    placeholder: 'Ej.: Nave 2, sector poniente',
    autocomplete: 'off',
  });
  const locationInput = textInput({
    name: 'location',
    value: initial.location || '',
    maxlength: LIMITS.locationMax,
    placeholder: 'Ej.: Junto al drenaje de la línea 3',
    autocomplete: 'off',
  });
  const categorySelect = selectInput({
    name: 'categoryId',
    value: initial.categoryId || categories[0]?.id || '',
    options: optionList(categories),
    required: true,
  });
  const prioritySelect = selectInput({
    name: 'priorityId',
    value: initial.priorityId || priorities[0]?.id || '',
    options: optionList(priorities),
    required: true,
  });
  const responsibleSelect = selectInput({
    name: 'responsibleId',
    value: initial.responsibleId || '',
    placeholder: 'Sin responsable asignado',
    options: optionList(responsibles),
  });
  const statusSelect = selectInput({
    name: 'status',
    value: initial.status || DEFAULT_STATUS,
    options: FINDING_STATUSES.map((status) => ({ value: status.code, label: status.label })),
    required: true,
  });
  const descriptionInput = textareaInput({
    name: 'description',
    value: initial.description || '',
    rows: 5,
    maxlength: LIMITS.descriptionMax,
    required: true,
    placeholder: 'Describe el hallazgo, su ubicación y el riesgo observado.',
  });
  const observationsInput = textareaInput({
    name: 'observations',
    value: initial.observations || '',
    rows: 3,
    maxlength: LIMITS.observationsMax,
    placeholder: 'Acciones sugeridas, compromisos, referencias… (opcional)',
  });

  function areaOptions(plantId, currentId = '') {
    const pool = catalogs.areas.filter((area) => !plantId || area.plantId === plantId);
    return optionList(sortByName(activeWithCurrent(pool, currentId)));
  }

  setSelectOptions(areaSelect, areaOptions(plantSelect.value, initial.areaId || ''), {
    value: initial.areaId || '',
    placeholder: 'Sin área específica',
  });

  plantSelect.addEventListener('change', () => {
    setSelectOptions(areaSelect, areaOptions(plantSelect.value), { placeholder: 'Sin área específica' });
  });

  // ------------------------------- Fotografías ------------------------------

  const prepared = [];
  const previewUrls = new Map();
  let photoBusy = false;

  const photoInput = el('input', {
    id: 'photo-input',
    class: 'file-input',
    type: 'file',
    accept: 'image/*',
    multiple: true,
  });
  const photoStatus = el('p', { class: 'field__hint', 'aria-live': 'polite' });
  const photoCounter = el('span', { class: 'badge badge--soft' }, `0 / ${LIMITS.maxPhotosPerFinding}`);
  const previewGrid = el('div', { class: 'preview-grid' });

  function setPhotoCounter() {
    photoCounter.textContent = `${prepared.length} / ${LIMITS.maxPhotosPerFinding}`;
    photoInput.disabled = photoBusy || prepared.length >= LIMITS.maxPhotosPerFinding;
  }

  function renderPreviews() {
    previewGrid.replaceChildren();
    for (const photo of prepared) {
      let url = previewUrls.get(photo);
      if (!url) {
        url = URL.createObjectURL(photo.thumbBlob || photo.blob);
        previewUrls.set(photo, url);
      }
      previewGrid.append(
        el(
          'div',
          { class: 'preview' },
          el('img', { src: url, alt: photo.name }),
          el(
            'button',
            {
              class: 'preview__remove',
              type: 'button',
              title: `Quitar ${photo.name}`,
              'aria-label': `Quitar ${photo.name}`,
              onclick: () => {
                const index = prepared.indexOf(photo);
                if (index >= 0) prepared.splice(index, 1);
                const removedUrl = previewUrls.get(photo);
                if (removedUrl) URL.revokeObjectURL(removedUrl);
                previewUrls.delete(photo);
                setPhotoCounter();
                renderPreviews();
              },
            },
            icon('close', { size: 14 }),
          ),
          el('span', { class: 'preview__state' }, photo.name),
        ),
      );
    }
  }

  async function handlePhotoFiles(fileList) {
    const files = [...(fileList || [])];
    photoInput.value = '';
    if (files.length === 0) return;
    const remaining = LIMITS.maxPhotosPerFinding - prepared.length;
    if (files.length > remaining) {
      showToast(
        `Solo puedes agregar ${remaining} fotografía${remaining === 1 ? '' : 's'} más (máximo ${LIMITS.maxPhotosPerFinding} por hallazgo).`,
        { type: 'warn' },
      );
      if (remaining === 0) return;
    }
    photoBusy = true;
    setPhotoCounter();
    try {
      const selected = files.slice(0, remaining);
      const ready = await preparePhotos(selected, {
        limit: remaining,
        onProgress: (done, total) => {
          photoStatus.textContent = `Procesando ${done} de ${total}…`;
        },
      });
      prepared.push(...ready);
      photoStatus.textContent = `${ready.length} fotografía${ready.length === 1 ? ' lista' : 's listas'} (comprimidas para ahorrar espacio).`;
      renderPreviews();
    } catch (error) {
      photoStatus.textContent = '';
      showToast(errorMessage(error), { type: 'error' });
    } finally {
      photoBusy = false;
      setPhotoCounter();
    }
  }

  photoInput.addEventListener('change', () => handlePhotoFiles(photoInput.files));

  const photoPicker = isCreate
    ? el(
        'section',
        { class: 'photo-picker' },
        el(
          'div',
          { class: 'row-between' },
          el(
            'div',
            {},
            el('p', { class: 'strong' }, 'Fotografías'),
            el(
              'p',
              { class: 'field__hint' },
              'Se comprimen en el teléfono (lado máximo 1600 px) antes de guardarse. Hasta 12 por hallazgo.',
            ),
          ),
          photoCounter,
        ),
        el(
          'div',
          { class: 'photo-picker__actions' },
          photoInput,
          el('label', { class: 'btn btn--secondary', for: 'photo-input' }, icon('camera'), 'Agregar fotografías'),
          el('span', { class: 'field__hint' }, 'Puedes seleccionar varias o tomar una foto.'),
        ),
        photoStatus,
        previewGrid,
      )
    : el(
        'div',
        { class: 'notice' },
        icon('camera'),
        el(
          'div',
          {},
          el('strong', {}, 'Las fotografías se gestionan en el detalle.'),
          el('p', { class: 'small muted' }, 'Guarda los cambios y abre el hallazgo para agregar, marcar o eliminar fotos.'),
        ),
      );


  if (typeof ctx.onCleanup === 'function') {
    ctx.onCleanup(() => {
      for (const url of previewUrls.values()) URL.revokeObjectURL(url);
      previewUrls.clear();
    });
  }

  const form = el('form', { class: 'stack', novalidate: true });
  const submitButton = el(
    'button',
    { class: 'btn btn--primary', type: 'submit' },
    icon(isCreate ? 'check' : 'download'),
    isCreate ? 'Guardar hallazgo' : 'Guardar cambios',
  );

  form.append(
    el(
      'section',
      { class: 'card stack' },
      el('h2', { class: 'card__title' }, 'Detección'),
      el(
        'div',
        { class: 'field-grid' },
        field({
          label: 'Fecha y hora del hallazgo',
          name: 'occurredAt',
          control: occurredInput,
          required: true,
          hint: 'Se usa para ordenar y filtrar por fecha.',
        }),
        field({ label: 'Estado', name: 'status', control: statusSelect, required: true }),
      ),
    ),
    el(
      'section',
      { class: 'card stack' },
      el('h2', { class: 'card__title' }, 'Ubicación'),
      el(
        'div',
        { class: 'field-grid' },
        field({ label: 'Planta', name: 'plantId', control: plantSelect, required: true }),
        field({ label: 'Área', name: 'areaId', control: areaSelect, hint: 'Opcional. Se filtra según la planta.' }),
        field({ label: 'Sector', name: 'sector', control: sectorInput }),
        field({ label: 'Ubicación específica', name: 'location', control: locationInput }),
      ),
    ),
    el(
      'section',
      { class: 'card stack' },
      el('h2', { class: 'card__title' }, 'Clasificación'),
      el(
        'div',
        { class: 'field-grid field-grid--3' },
        field({ label: 'Categoría', name: 'categoryId', control: categorySelect, required: true }),
        field({ label: 'Prioridad', name: 'priorityId', control: prioritySelect, required: true }),
        field({
          label: 'Responsable',
          name: 'responsibleId',
          control: responsibleSelect,
          hint: 'Puedes asignarlo después.',
        }),
      ),
    ),
    el(
      'section',
      { class: 'card stack' },
      el('h2', { class: 'card__title' }, 'Descripción'),
      field({
        label: 'Descripción del hallazgo',
        name: 'description',
        control: descriptionInput,
        required: true,
        hint: `Entre ${LIMITS.descriptionMin} y ${LIMITS.descriptionMax} caracteres.`,
      }),
      field({ label: 'Observaciones', name: 'observations', control: observationsInput }),
    ),
    photoPicker,
    el(
      'div',
      { class: 'form-actions form-actions--sticky' },
      submitButton,
      el(
        'button',
        {
          class: 'btn btn--secondary',
          type: 'button',
          onclick: () => ctx.navigate(isEdit ? `hallazgos/${id}` : 'hallazgos'),
        },
        'Cancelar',
      ),
      el('span', { class: 'field__hint grow' }, 'Los datos se guardan solo en este dispositivo.'),
    ),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (photoBusy) {
      showToast('Espera a que terminen de procesarse las fotografías.', { type: 'warn' });
      return;
    }
    clearFieldErrors(form);
    const values = {
      occurredAt: occurredInput.value,
      plantId: plantSelect.value,
      areaId: areaSelect.value,
      sector: sectorInput.value,
      location: locationInput.value,
      categoryId: categorySelect.value,
      priorityId: prioritySelect.value,
      responsibleId: responsibleSelect.value,
      description: descriptionInput.value,
      observations: observationsInput.value,
      status: statusSelect.value,
    };

    setBusy(submitButton, true, isCreate ? 'Guardando…' : 'Actualizando…');
    try {
      if (isCreate) {
        const created = await ctx.findings.create(values);
        let photoError = '';
        if (prepared.length > 0) {
          try {
            await ctx.photos.addPhotos(created.id, prepared);
          } catch (error) {
            photoError = errorMessage(error);
          }
        }
        if (photoError) {
          ctx.toast(
            `Hallazgo ${created.code} guardado, pero las fotografías no se pudieron agregar: ${photoError}`,
            { type: 'warn', timeout: 8000 },
          );
        } else {
          ctx.toast(
            `Hallazgo ${created.code} registrado${prepared.length ? ` con ${prepared.length} fotografía${prepared.length === 1 ? '' : 's'}` : ''}.`,
            { type: 'ok' },
          );
        }
        ctx.navigate(`hallazgos/${created.id}`);
      } else {
        await ctx.findings.update(id, values);
        ctx.toast(`Hallazgo ${existing.code} actualizado.`, { type: 'ok' });
        ctx.navigate(`hallazgos/${id}`);
      }
    } catch (error) {
      if (error instanceof ValidationError) {
        applyFieldErrors(form, error.fields || {});
        ctx.toast(error.message, { type: 'error' });
      } else {
        ctx.toast(errorMessage(error), { type: 'error' });
      }
    } finally {
      setBusy(submitButton, false);
    }
  });

  const head = pageHead({
    eyebrow: isEdit ? 'Editar hallazgo' : 'Nuevo hallazgo',
    title: isEdit ? existing.code : 'Registrar hallazgo',
    subtitle: isEdit
      ? `Creado el ${toDateTimeInputValue(existing.createdAt).replace('T', ' ')} · Última actualización ${toDateTimeInputValue(existing.updatedAt).replace('T', ' ')}`
      : 'Completa los datos mínimos. Puedes adjuntar fotografías comprimidas sin conexión.',
    actions: [
      el(
        'button',
        {
          class: 'btn btn--secondary',
          type: 'button',
          onclick: () => ctx.navigate(isEdit ? `hallazgos/${id}` : 'hallazgos'),
        },
        icon('back'),
        isEdit ? 'Volver al detalle' : 'Volver al listado',
      ),
    ],
  });

  return el('div', { class: 'stack-lg' }, head, form);
}

