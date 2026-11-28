/** Catálogos editables: plantas, áreas, categorías, prioridades y responsables. */

import { LIMITS } from '../../core/config.js';
import { errorMessage, ValidationError } from '../../core/errors.js';
import { pluralize } from '../../core/format.js';
import { pageHead } from '../components.js';
import { confirmAction, el, icon, showModal, showToast } from '../dom.js';
import {
  applyFieldErrors,
  checkInput,
  clearFieldErrors,
  field,
  selectInput,
  setBusy,
  textInput,
} from '../form-fields.js';

const KIND_LABELS = {
  plants: 'planta',
  areas: 'área',
  categories: 'categoría',
  priorities: 'prioridad',
  responsibles: 'responsable',
};

function activePlants(plants) {
  return plants.filter((plant) => plant.active !== false);
}

function usageText(item) {
  return item.usageCount ? pluralize(item.usageCount, 'hallazgo', 'hallazgos') : 'Sin uso';
}

function rowActions({ onEdit, onToggle, onRemove, active, name }) {
  return el(
    'div',
    { class: 'list-row__actions' },
    el(
      'button',
      {
        class: 'btn btn--sm btn--ghost',
        type: 'button',
        title: `Editar ${name}`,
        'aria-label': `Editar ${name}`,
        onclick: onEdit,
      },
      icon('edit', { size: 16 }),
    ),
    el(
      'button',
      {
        class: 'btn btn--sm btn--ghost',
        type: 'button',
        title: active ? `Desactivar ${name}` : `Activar ${name}`,
        'aria-label': active ? `Desactivar ${name}` : `Activar ${name}`,
        onclick: onToggle,
      },
      icon(active ? 'close' : 'check', { size: 16 }),
    ),
    el(
      'button',
      {
        class: 'btn btn--sm btn--ghost',
        type: 'button',
        title: `Eliminar ${name}`,
        'aria-label': `Eliminar ${name}`,
        onclick: onRemove,
      },
      icon('trash', { size: 16 }),
    ),
  );
}

/** Formulario modal para crear o editar un registro de catálogo. */
function openCatalogForm(ctx, { kind, item = null, plants = [], presetPlantId = '' }) {
  const isEdit = Boolean(item);
  const label = KIND_LABELS[kind];

  const nameInput = textInput({
    name: 'name',
    value: item?.name || '',
    required: true,
    maxlength: kind === 'priorities' ? 60 : LIMITS.catalogNameMax,
    placeholder: `Nombre de la ${label}`,
    autocomplete: 'off',
  });
  const activeInput = checkInput({
    name: 'active',
    label: 'Activo (disponible al registrar hallazgos)',
    checked: item ? item.active !== false : true,
  });

  const form = el('form', { class: 'stack', novalidate: true });
  const fields = [field({ label: `Nombre de la ${label}`, name: 'name', control: nameInput, required: true })];

  let plantSelect = null;
  if (kind === 'areas') {
    const plantsForSelect = activePlants(plants);
    if (item && !plantsForSelect.some((plant) => plant.id === item.plantId)) {
      const current = plants.find((plant) => plant.id === item.plantId);
      if (current) plantsForSelect.push(current);
    }
    if (plantsForSelect.length === 0) {
      showToast('Primero crea una planta para poder agregar áreas.', { type: 'warn' });
      return;
    }
    plantSelect = selectInput({
      name: 'plantId',
      value: item?.plantId || presetPlantId || plantsForSelect[0]?.id || '',
      options: plantsForSelect.map((plant) => ({ value: plant.id, label: plant.name })),
      disabled: isEdit,
      required: true,
    });
    fields.push(
      field({
        label: 'Planta',
        name: 'plantId',
        control: plantSelect,
        required: true,
        hint: isEdit ? 'La planta de un área no se puede cambiar.' : '',
      }),
    );
  }

  let roleInput = null;
  if (kind === 'responsibles') {
    roleInput = textInput({
      name: 'role',
      value: item?.role || '',
      maxlength: LIMITS.catalogRoleMax,
      placeholder: 'Ej.: Supervisora de mantenimiento',
      autocomplete: 'off',
    });
    fields.push(field({ label: 'Cargo o rol', name: 'role', control: roleInput }));
  }

  let levelInput = null;
  let colorInput = null;
  if (kind === 'priorities') {
    levelInput = textInput({
      name: 'level',
      type: 'number',
      value: item?.level ?? 3,
      min: 1,
      max: 9,
      step: 1,
      required: true,
    });
    colorInput = el('input', {
      id: 'field-color',
      name: 'color',
      type: 'color',
      value: item?.color || '#d97706',
      required: true,
    });
    fields.push(
      el(
        'div',
        { class: 'field-grid' },
        field({
          label: 'Nivel (1 = más crítica)',
          name: 'level',
          control: levelInput,
          required: true,
          hint: 'Entre 1 y 9.',
        }),
        field({ label: 'Color', name: 'color', control: colorInput, required: true }),
      ),
    );
  }

  fields.push(activeInput);
  form.append(...fields);

  const modal = showModal({
    title: isEdit ? `Editar ${label}` : `Nueva ${label}`,
    description: isEdit ? `Actualiza los datos de «${item.name}».` : `Completa los datos de la nueva ${label}.`,
    body: form,
    actions: [
      { label: 'Cancelar', variant: 'secondary', onClick: ({ close }) => close() },
      {
        label: isEdit ? 'Guardar cambios' : 'Crear',
        variant: 'primary',
        onClick: () => form.requestSubmit(),
      },
    ],
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    const payload = {
      name: nameInput.value,
      active: activeInput.querySelector('input').checked,
    };
    if (kind === 'areas') payload.plantId = item?.plantId || plantSelect.value;
    if (kind === 'responsibles') payload.role = roleInput.value;
    if (kind === 'priorities') {
      payload.level = Number(levelInput.value);
      payload.color = colorInput.value;
    }

    const saveButton = modal.footer.querySelector('.btn--primary');
    setBusy(saveButton, true, 'Guardando…');
    try {
      if (isEdit) await ctx.catalogService.update(kind, item.id, payload);
      else await ctx.catalogService.create(kind, payload);
      ctx.invalidateCatalogs();
      ctx.toast(isEdit ? `«${payload.name}» actualizado.` : `«${payload.name}» creado.`, { type: 'ok' });
      modal.close();
      ctx.rerender();
    } catch (error) {
      if (error instanceof ValidationError) {
        applyFieldErrors(form, error.fields || {});
        ctx.toast(error.message, { type: 'error' });
      } else {
        ctx.toast(errorMessage(error), { type: 'error' });
      }
    } finally {
      setBusy(saveButton, false);
    }
  });
}

export async function catalogsView(ctx) {
  const data = await ctx.catalogService.list();
  const plants = data.plants || [];

  async function toggleActive(kind, item) {
    try {
      await ctx.catalogService.update(kind, item.id, { active: item.active === false });
      ctx.invalidateCatalogs();
      ctx.toast(item.active === false ? `«${item.name}» activado.` : `«${item.name}» desactivado.`, { type: 'ok' });
      ctx.rerender();
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error' });
    }
  }

  async function removeItem(kind, item) {
    const label = KIND_LABELS[kind];
    const confirmed = await confirmAction({
      title: `Eliminar ${label}`,
      message: `Se eliminará «${item.name}» de los catálogos. Si ya tiene hallazgos asociados, la operación se rechazará: en ese caso desactívala.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await ctx.catalogService.remove(kind, item.id);
      ctx.invalidateCatalogs();
      ctx.toast(`«${item.name}» eliminado.`, { type: 'ok' });
      ctx.rerender();
    } catch (error) {
      ctx.toast(errorMessage(error), { type: 'error', timeout: 7000 });
    }
  }

  function catalogRow(kind, item, { metaPrefix = '' } = {}) {
    const active = item.active !== false;
    const metaParts = [metaPrefix, usageText(item), active ? '' : 'Inactivo/a'].filter(Boolean);
    return el(
      'div',
      { class: `list-row ${active ? '' : 'list-row--inactive'}` },
      kind === 'priorities'
        ? el('span', { class: 'metric-row__dot', style: { background: item.color || 'var(--muted)' } })
        : null,
      el(
        'div',
        { class: 'list-row__main' },
        el('p', { class: 'list-row__name' }, item.name),
        el('p', { class: 'list-row__meta' }, metaParts.join(' · ')),
      ),
      rowActions({
        name: item.name,
        active,
        onEdit: () => openCatalogForm(ctx, { kind, item, plants }),
        onToggle: () => toggleActive(kind, item),
        onRemove: () => removeItem(kind, item),
      }),
    );
  }

  function sectionCard({ title, subtitle, addLabel, onAdd, children, isEmpty, emptyMessage }) {
    return el(
      'section',
      { class: 'card stack' },
      el(
        'div',
        { class: 'card__head' },
        el('div', {}, el('h2', { class: 'card__title' }, title), el('p', { class: 'card__sub' }, subtitle)),
        el('button', { class: 'btn btn--sm btn--secondary', type: 'button', onclick: onAdd }, icon('plus'), addLabel),
      ),
      isEmpty ? el('p', { class: 'muted small' }, emptyMessage) : children,
    );
  }

  const plantsCard = el(
    'section',
    { class: 'card stack' },
    el(
      'div',
      { class: 'card__head' },
      el(
        'div',
        {},
        el('h2', { class: 'card__title' }, `Plantas y áreas (${plants.length})`),
        el('p', { class: 'card__sub' }, 'Cada planta agrupa sus áreas. Se usan para ubicar los hallazgos.'),
      ),
      el(
        'button',
        { class: 'btn btn--sm btn--secondary', type: 'button', onclick: () => openCatalogForm(ctx, { kind: 'plants' }) },
        icon('plus'),
        'Añadir planta',
      ),
    ),
    plants.length === 0
      ? el(
          'div',
          { class: 'notice notice--warn' },
          icon('alert'),
          el('div', {}, 'Aún no hay plantas. Crea la primera para poder registrar hallazgos.'),
        )
      : el(
          'div',
          {},
          plants.map((plant) =>
            el(
              'div',
              {},
              catalogRow('plants', plant),
              el(
                'div',
                { class: 'sub-list' },
                plant.areas.length === 0
                  ? el('p', { class: 'tiny muted' }, 'Sin áreas registradas en esta planta.')
                  : plant.areas.map((area) => catalogRow('areas', area)),
                el(
                  'button',
                  {
                    class: 'btn btn--sm btn--ghost',
                    type: 'button',
                    onclick: () => openCatalogForm(ctx, { kind: 'areas', plants, presetPlantId: plant.id }),
                  },
                  icon('plus', { size: 15 }),
                  'Añadir área',
                ),
              ),
            ),
          ),
        ),
  );

  const categoriesCard = sectionCard({
    title: `Categorías (${data.categories.length})`,
    subtitle: 'Tipos de hallazgo. Se muestran en el formulario y los filtros.',
    addLabel: 'Añadir',
    onAdd: () => openCatalogForm(ctx, { kind: 'categories' }),
    isEmpty: data.categories.length === 0,
    emptyMessage: 'Sin categorías. Puedes crear las que necesites.',
    children: el('div', {}, data.categories.map((category) => catalogRow('categories', category))),
  });

  const prioritiesCard = sectionCard({
    title: `Prioridades (${data.priorities.length})`,
    subtitle: 'Nivel 1 es la más crítica. El color marca la tarjeta del hallazgo.',
    addLabel: 'Añadir',
    onAdd: () => openCatalogForm(ctx, { kind: 'priorities' }),
    isEmpty: data.priorities.length === 0,
    emptyMessage: 'Sin prioridades. Crea al menos una para clasificar hallazgos.',
    children: el('div', {}, data.priorities.map((priority) => catalogRow('priorities', priority))),
  });

  const responsiblesCard = sectionCard({
    title: `Responsables (${data.responsibles.length})`,
    subtitle: 'Personas o cargos a cargo de la corrección. El cargo es opcional.',
    addLabel: 'Añadir',
    onAdd: () => openCatalogForm(ctx, { kind: 'responsibles' }),
    isEmpty: data.responsibles.length === 0,
    emptyMessage: 'Sin responsables. Puedes asignarlos más adelante.',
    children: el(
      'div',
      {},
      data.responsibles.map((responsible) =>
        catalogRow('responsibles', responsible, { metaPrefix: responsible.role || '' }),
      ),
    ),
  });

  const head = pageHead({
    eyebrow: 'Configuración',
    title: 'Catálogos',
    subtitle:
      'Administra plantas, áreas, categorías, prioridades y responsables. Los registros inactivos dejan de aparecer al crear hallazgos, pero se conservan en el historial.',
  });

  return el(
    'div',
    { class: 'stack-lg' },
    head,
    plantsCard,
    el('div', { class: 'grid-2' }, categoriesCard, prioritiesCard),
    responsiblesCard,
  );
}

