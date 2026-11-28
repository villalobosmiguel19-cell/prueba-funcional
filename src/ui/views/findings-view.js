/** Listado de hallazgos: búsqueda, filtros, paginación local y exportación CSV. */

import { buildCsv, csvFileName } from '../../modules/reportes/csv.js';
import {
  activeFilterChips,
  filtersFromQuery,
  filtersToQuery,
  hasActiveFilters,
  normalizeFilters,
} from '../../modules/findings/findings-filters.js';
import { FINDING_STATUSES } from '../../modules/findings/statuses.js';
import { pluralize } from '../../core/format.js';
import { emptyState, findingCard, pageHead } from '../components.js';
import { downloadText, el, icon } from '../dom.js';
import { field, selectInput, textInput } from '../form-fields.js';

const PAGE_SIZE = 40;

function catalogOptions(items, { includeInactive = true } = {}) {
  return items
    .filter((item) => includeInactive || item.active)
    .map((item) => ({ value: item.id, label: item.active === false ? `${item.name} (inactivo/a)` : item.name }));
}

export async function findingsView(ctx, { query = '' } = {}) {
  const catalogs = await ctx.getCatalogs();
  let filters = filtersFromQuery(query);
  let rows = await ctx.findings.list(filters);
  let visible = PAGE_SIZE;
  let requestToken = 0;

  const countLabel = el('span', {}, '');
  const chipsHost = el('div', { class: 'chip-row' });
  const resultsHost = el('div', { class: 'item-list' });
  const moreHost = el('div', { class: 'center' });

  const searchInput = textInput({
    name: 'q',
    type: 'search',
    value: filters.q,
    placeholder: 'Código, descripción, sector, responsable…',
    autocomplete: 'off',
  });

  const plantSelect = selectInput({
    name: 'plantId',
    value: filters.plantId,
    placeholder: 'Todas las plantas',
    options: catalogOptions(catalogs.plants),
  });
  const areaSelect = selectInput({
    name: 'areaId',
    value: filters.areaId,
    placeholder: 'Todas las áreas',
    options: [],
  });
  const categorySelect = selectInput({
    name: 'categoryId',
    value: filters.categoryId,
    placeholder: 'Todas las categorías',
    options: catalogOptions(catalogs.categories),
  });
  const prioritySelect = selectInput({
    name: 'priorityId',
    value: filters.priorityId,
    placeholder: 'Todas las prioridades',
    options: catalogOptions(catalogs.priorities),
  });
  const responsibleSelect = selectInput({
    name: 'responsibleId',
    value: filters.responsibleId,
    placeholder: 'Todos los responsables',
    options: catalogOptions(catalogs.responsibles),
  });
  const statusSelect = selectInput({
    name: 'status',
    value: filters.status,
    placeholder: 'Todos los estados',
    options: FINDING_STATUSES.map((status) => ({ value: status.code, label: status.label })),
  });
  const dateFromInput = el('input', {
    id: 'field-dateFrom',
    name: 'dateFrom',
    type: 'date',
    value: filters.dateFrom,
  });
  const dateToInput = el('input', {
    id: 'field-dateTo',
    name: 'dateTo',
    type: 'date',
    value: filters.dateTo,
  });

  function syncAreaOptions() {
    const pool = catalogs.areas.filter((area) => !filters.plantId || area.plantId === filters.plantId);
    areaSelect.replaceChildren();
    areaSelect.append(el('option', { value: '' }, 'Todas las áreas'));
    for (const option of catalogOptions(pool)) areaSelect.append(el('option', { value: option.value }, option.label));
    areaSelect.value = filters.areaId;
    if (areaSelect.value !== filters.areaId) areaSelect.value = '';
    areaSelect.disabled = pool.length === 0;
  }

  function syncControls() {
    if (document.activeElement !== searchInput) searchInput.value = filters.q;
    plantSelect.value = filters.plantId;
    syncAreaOptions();
    categorySelect.value = filters.categoryId;
    prioritySelect.value = filters.priorityId;
    responsibleSelect.value = filters.responsibleId;
    statusSelect.value = filters.status;
    dateFromInput.value = filters.dateFrom;
    dateToInput.value = filters.dateTo;
  }

  function syncUrl() {
    const qs = filtersToQuery(filters);
    const hash = `#/hallazgos${qs ? `?${qs}` : ''}`;
    history.replaceState(null, '', hash);
  }

  function renderChips() {
    chipsHost.replaceChildren();
    for (const chip of activeFilterChips(filters, catalogs)) {
      chipsHost.append(
        el(
          'span',
          { class: 'chip' },
          chip.label,
          el(
            'button',
            {
              type: 'button',
              title: `Quitar filtro: ${chip.label}`,
              'aria-label': `Quitar filtro ${chip.label}`,
              onclick: () => applyFilters({ [chip.key]: '' }),
            },
            icon('close', { size: 14 }),
          ),
        ),
      );
    }
    updateFilterCount();
  }

  function renderResults() {
    countLabel.textContent = pluralize(rows.length, 'hallazgo', 'hallazgos');
    resultsHost.replaceChildren();
    moreHost.replaceChildren();

    if (rows.length === 0) {
      resultsHost.append(
        hasActiveFilters(filters)
          ? emptyState({
              title: 'Sin coincidencias',
              message: 'Ningún hallazgo cumple los filtros activos. Prueba con menos criterios.',
              iconName: 'search',
              action: el(
                'button',
                { class: 'btn btn--secondary', type: 'button', onclick: () => applyFilters(normalizeFilters()) },
                'Limpiar filtros',
              ),
            })
          : emptyState({
              title: 'Aún no hay hallazgos',
              message: 'Registra el primero: puedes hacerlo sin conexión y adjuntar fotografías.',
              iconName: 'wrench',
              action: el(
                'button',
                { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('hallazgos/nuevo') },
                icon('plus'),
                'Nuevo hallazgo',
              ),
            }),
      );
      return;
    }

    for (const finding of rows.slice(0, visible)) {
      resultsHost.append(findingCard(finding, { onOpen: (item) => ctx.navigate(`hallazgos/${item.id}`) }));
    }

    if (rows.length > visible) {
      moreHost.append(
        el(
          'button',
          {
            class: 'btn btn--secondary',
            type: 'button',
            onclick: () => {
              visible += PAGE_SIZE;
              renderResults();
            },
          },
          `Mostrar ${Math.min(PAGE_SIZE, rows.length - visible)} más de ${rows.length - visible}`,
        ),
      );
    }
  }

  async function refreshResults() {
    const token = (requestToken += 1);
    visible = PAGE_SIZE;
    try {
      const next = await ctx.findings.list(filters);
      if (token !== requestToken) return;
      rows = next;
      renderChips();
      renderResults();
    } catch (error) {
      if (token !== requestToken) return;
      ctx.toast(ctx.errorMessage(error), { type: 'error' });
    }
  }

  function applyFilters(next, { immediate = true } = {}) {
    filters = normalizeFilters({ ...filters, ...next });
    if (!Object.prototype.hasOwnProperty.call(next, 'areaId') && Object.prototype.hasOwnProperty.call(next, 'plantId')) {
      filters.areaId = '';
    }
    syncControls();
    syncUrl();
    if (immediate) refreshResults();
  }

  function exportCsv() {
    if (rows.length === 0) {
      ctx.toast('No hay hallazgos que exportar con los filtros actuales.', { type: 'warn' });
      return;
    }
    downloadText(buildCsv(rows), csvFileName(), 'text/csv;charset=utf-8');
    ctx.toast(`CSV generado con ${pluralize(rows.length, 'hallazgo', 'hallazgos')}.`, { type: 'ok' });
  }

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applyFilters({ q: searchInput.value }, { immediate: true }), 260);
  });
  searchInput.addEventListener('search', () => applyFilters({ q: searchInput.value }));

  plantSelect.addEventListener('change', () => applyFilters({ plantId: plantSelect.value, areaId: '' }));
  areaSelect.addEventListener('change', () => applyFilters({ areaId: areaSelect.value }));
  categorySelect.addEventListener('change', () => applyFilters({ categoryId: categorySelect.value }));
  prioritySelect.addEventListener('change', () => applyFilters({ priorityId: prioritySelect.value }));
  responsibleSelect.addEventListener('change', () => applyFilters({ responsibleId: responsibleSelect.value }));
  statusSelect.addEventListener('change', () => applyFilters({ status: statusSelect.value }));
  dateFromInput.addEventListener('change', () => applyFilters({ dateFrom: dateFromInput.value }));
  dateToInput.addEventListener('change', () => applyFilters({ dateTo: dateToInput.value }));

  const filterCount = el('span', { class: 'badge badge--soft' }, '0 activos');
  const head = pageHead({
    eyebrow: 'Registro',
    title: 'Hallazgos',
    subtitle: 'Busca, filtra y exporta. Los filtros quedan en la dirección para poder compartir o volver atrás.',
    actions: [
      el(
        'button',
        { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('hallazgos/nuevo') },
        icon('plus'),
        'Nuevo hallazgo',
      ),
      el(
        'button',
        { class: 'btn btn--secondary', type: 'button', onclick: exportCsv },
        icon('download'),
        'Exportar CSV',
      ),
    ],
  });

  const panel = el(
    'details',
    { class: 'filter-panel', open: hasActiveFilters(filters) },
    el(
      'summary',
      { class: 'filter-panel__summary' },
      el('span', { class: 'row' }, icon('filter', { size: 16 }), 'Filtros y búsqueda'),
      filterCount,
    ),
    el(
      'div',
      { class: 'filter-panel__body' },
      field({
        label: 'Búsqueda libre',
        name: 'q',
        control: searchInput,
        hint: 'Encuentra por código, descripción, sector, ubicación, planta o responsable. No distingue tildes.',
      }),
      el(
        'div',
        { class: 'filter-grid' },
        field({ label: 'Planta', name: 'plantId', control: plantSelect }),
        field({ label: 'Área', name: 'areaId', control: areaSelect }),
        field({ label: 'Categoría', name: 'categoryId', control: categorySelect }),
        field({ label: 'Prioridad', name: 'priorityId', control: prioritySelect }),
      ),
      el(
        'div',
        { class: 'filter-grid' },
        field({ label: 'Responsable', name: 'responsibleId', control: responsibleSelect }),
        field({ label: 'Estado', name: 'status', control: statusSelect }),
        field({ label: 'Desde', name: 'dateFrom', control: dateFromInput }),
        field({ label: 'Hasta', name: 'dateTo', control: dateToInput }),
      ),
      el(
        'div',
        { class: 'row-between' },
        el(
          'p',
          { class: 'small muted' },
          'Los filtros se aplican sobre los datos guardados en este dispositivo.',
        ),
        el(
          'button',
          {
            class: 'btn btn--sm btn--ghost',
            type: 'button',
            onclick: () => applyFilters(normalizeFilters()),
          },
          icon('close'),
          'Limpiar filtros',
        ),
      ),
    ),
  );

  const results = el(
    'section',
    { class: 'stack' },
    el('div', { class: 'result-bar' }, countLabel, el('span', { class: 'tiny' }, 'Más recientes primero')),
    chipsHost,
    resultsHost,
    moreHost,
  );

  function updateFilterCount() {
    const count = activeFilterChips(filters, catalogs).length;
    filterCount.textContent = count === 0 ? 'Sin filtros' : `${count} activo${count === 1 ? '' : 's'}`;
  }

  syncControls();
  renderChips();
  renderResults();

  if (typeof ctx.onCleanup === 'function') ctx.onCleanup(() => clearTimeout(searchTimer));

  return el('div', { class: 'stack-lg' }, head, panel, results);
}
