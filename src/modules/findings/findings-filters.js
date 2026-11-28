/**
 * Filtros y orden de hallazgos. Funciones puras: reciben hallazgos ya
 * decorados con nombres de catálogo (`searchText`) y no tocan la base.
 */

import { STATUS_CODES } from './statuses.js';

export const EMPTY_FILTERS = Object.freeze({
  q: '',
  plantId: '',
  areaId: '',
  categoryId: '',
  priorityId: '',
  responsibleId: '',
  status: '',
  dateFrom: '',
  dateTo: '',
});

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidDateOnly(value) {
  const match = DATE_ONLY.exec(value);
  if (!match) return false;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return (
    date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
  );
}

/** Minúsculas y sin tildes: "Pérez" y "perez" deben encontrarse. */
function fold(value) {
  return String(value || '')
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeFilters(raw = {}) {
  const filters = {};
  for (const key of Object.keys(EMPTY_FILTERS)) {
    const value = raw?.[key];
    filters[key] = value === null || value === undefined ? '' : String(value).trim();
  }
  if (filters.status && !STATUS_CODES.includes(filters.status)) filters.status = '';
  if (filters.dateFrom && !isValidDateOnly(filters.dateFrom)) filters.dateFrom = '';
  if (filters.dateTo && !isValidDateOnly(filters.dateTo)) filters.dateTo = '';
  return filters;
}

export function hasActiveFilters(filters) {
  return Object.values(normalizeFilters(filters)).some(Boolean);
}

export function filtersToQuery(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(normalizeFilters(filters))) {
    if (value) params.set(key, value);
  }
  return params.toString();
}

export function filtersFromQuery(query) {
  if (!query) return normalizeFilters();
  const params = typeof query === 'string' ? new URLSearchParams(query) : query;
  return normalizeFilters(Object.fromEntries(params.entries()));
}

function searchableText(finding) {
  if (finding.searchText) return fold(finding.searchText);
  return fold(
    [finding.code, finding.description, finding.observations, finding.sector, finding.location]
      .filter(Boolean)
      .join(' '),
  );
}

export function matchesFilters(finding, rawFilters) {
  const filters = normalizeFilters(rawFilters);
  const tokens = fold(filters.q).split(/\s+/).filter(Boolean);
  if (tokens.length > 0) {
    const haystack = searchableText(finding);
    if (!tokens.every((token) => haystack.includes(token))) return false;
  }
  if (filters.plantId && finding.plantId !== filters.plantId) return false;
  if (filters.areaId && finding.areaId !== filters.areaId) return false;
  if (filters.categoryId && finding.categoryId !== filters.categoryId) return false;
  if (filters.priorityId && finding.priorityId !== filters.priorityId) return false;
  if (filters.responsibleId && finding.responsibleId !== filters.responsibleId) return false;
  if (filters.status && finding.status !== filters.status) return false;

  const day = String(finding.occurredAt || '').slice(0, 10);
  if (filters.dateFrom && day < filters.dateFrom) return false;
  if (filters.dateTo && day > filters.dateTo) return false;
  return true;
}

export function sortFindings(findings) {
  return [...findings].sort((a, b) => {
    const byDate = String(b.occurredAt || '').localeCompare(String(a.occurredAt || ''));
    if (byDate !== 0) return byDate;
    return String(b.code || '').localeCompare(String(a.code || ''));
  });
}

export function filterFindings(findings, filters) {
  return sortFindings(findings.filter((finding) => matchesFilters(finding, filters)));
}

/** Etiquetas legibles de los filtros activos (para las "chips" de la lista). */
export function activeFilterChips(filters, catalogs = {}) {
  const normalized = normalizeFilters(filters);
  const chips = [];
  if (normalized.q) chips.push({ key: 'q', label: `Búsqueda: “${normalized.q}”` });
  const lookup = (items, id) => items?.find((item) => item.id === id)?.name || '';

  if (normalized.plantId) {
    chips.push({ key: 'plantId', label: `Planta: ${lookup(catalogs.plants, normalized.plantId)}` });
  }
  if (normalized.areaId) {
    chips.push({ key: 'areaId', label: `Área: ${lookup(catalogs.areas, normalized.areaId)}` });
  }
  if (normalized.categoryId) {
    chips.push({
      key: 'categoryId',
      label: `Categoría: ${lookup(catalogs.categories, normalized.categoryId)}`,
    });
  }
  if (normalized.priorityId) {
    chips.push({
      key: 'priorityId',
      label: `Prioridad: ${lookup(catalogs.priorities, normalized.priorityId)}`,
    });
  }
  if (normalized.responsibleId) {
    chips.push({
      key: 'responsibleId',
      label: `Responsable: ${lookup(catalogs.responsibles, normalized.responsibleId)}`,
    });
  }
  if (normalized.status) {
    const labels = { abierto: 'Abierto', en_revision: 'En revisión', en_proceso: 'En proceso', cerrado: 'Cerrado', anulado: 'Anulado' };
    chips.push({ key: 'status', label: `Estado: ${labels[normalized.status] || normalized.status}` });
  }
  if (normalized.dateFrom) chips.push({ key: 'dateFrom', label: `Desde: ${normalized.dateFrom}` });
  if (normalized.dateTo) chips.push({ key: 'dateTo', label: `Hasta: ${normalized.dateTo}` });
  return chips;
}
