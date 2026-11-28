import assert from 'node:assert/strict';
import test from 'node:test';

import {
  activeFilterChips,
  filterFindings,
  filtersFromQuery,
  filtersToQuery,
  matchesFilters,
  normalizeFilters,
} from '../src/modules/findings/findings-filters.js';

function fixture(overrides = {}) {
  return {
    id: 'fnd_1',
    code: 'H-000001',
    occurredAt: '2026-11-20T08:00',
    status: 'abierto',
    plantId: 'pla_1',
    areaId: 'are_1',
    categoryId: 'cat_1',
    priorityId: 'pri_1',
    responsibleId: 'res_1',
    plantName: 'Planta Norte',
    areaName: 'Envasado',
    categoryName: 'Drenajes',
    priorityName: 'Crítica',
    responsibleName: 'Ana Pérez',
    statusLabel: 'Abierto',
    description: 'Drenaje obstruido',
    observations: '',
    sector: 'Nave 2',
    location: 'Pasillo central',
    searchText:
      'h-000001 drenaje obstruido nave 2 pasillo central planta norte envasado drenajes crítica ana pérez abierto',
    ...overrides,
  };
}

test('normaliza filtros y descarta estados o fechas inválidas', () => {
  assert.deepEqual(normalizeFilters({ status: 'inventado', dateFrom: '2026-13-01', q: '  drenaje ' }), {
    q: 'drenaje',
    plantId: '',
    areaId: '',
    categoryId: '',
    priorityId: '',
    responsibleId: '',
    status: '',
    dateFrom: '',
    dateTo: '',
  });
});

test('busca por varias palabras y por nombre de catálogo', () => {
  const findings = [fixture(), fixture({ id: 'fnd_2', code: 'H-000002', description: 'Puerta suelta', searchText: 'h-000002 puerta suelta' })];
  assert.equal(filterFindings(findings, { q: 'drenaje nave' }).length, 1);
  assert.equal(filterFindings(findings, { q: 'ANA PEREZ' }).length, 1);
  assert.equal(filterFindings(findings, { q: 'inexistente' }).length, 0);
});

test('combina filtros por catálogo, estado y rango de fechas', () => {
  const findings = [
    fixture(),
    fixture({ id: 'fnd_2', occurredAt: '2026-10-01T09:00', status: 'cerrado' }),
    fixture({ id: 'fnd_3', status: 'en_proceso', plantId: 'pla_2' }),
  ];
  assert.equal(filterFindings(findings, { status: 'abierto' }).length, 1);
  assert.equal(filterFindings(findings, { dateFrom: '2026-10-01', dateTo: '2026-10-31' }).length, 1);
  assert.equal(filterFindings(findings, { plantId: 'pla_2' }).length, 1);
  assert.equal(filterFindings(findings, { plantId: 'pla_1', status: 'abierto' }).length, 1);
});

test('ordena por fecha descendente y código como desempate', () => {
  const findings = [
    fixture({ id: 'a', code: 'H-000001', occurredAt: '2026-11-01T08:00' }),
    fixture({ id: 'b', code: 'H-000003', occurredAt: '2026-11-05T08:00' }),
    fixture({ id: 'c', code: 'H-000002', occurredAt: '2026-11-01T08:00' }),
  ];
  assert.deepEqual(
    filterFindings(findings, {}).map((finding) => finding.id),
    ['b', 'c', 'a'],
  );
});

test('matchers aceptan fechas al borde del rango', () => {
  const finding = fixture({ occurredAt: '2026-11-20T23:59' });
  assert.equal(matchesFilters(finding, { dateFrom: '2026-11-20', dateTo: '2026-11-20' }), true);
  assert.equal(matchesFilters(finding, { dateFrom: '2026-11-21' }), false);
});

test('convierte filtros a query y de vuelta', () => {
  const query = filtersToQuery({ q: 'piso', plantId: 'pla_1', status: 'abierto' });
  assert.equal(query, 'q=piso&plantId=pla_1&status=abierto');
  assert.deepEqual(filtersFromQuery(query), {
    q: 'piso',
    plantId: 'pla_1',
    areaId: '',
    categoryId: '',
    priorityId: '',
    responsibleId: '',
    status: 'abierto',
    dateFrom: '',
    dateTo: '',
  });
});

test('describe los filtros activos para las chips', () => {
  const chips = activeFilterChips(
    { q: 'drenaje', plantId: 'pla_1', status: 'cerrado', dateFrom: '2026-11-01' },
    { plants: [{ id: 'pla_1', name: 'Planta Norte' }] },
  );
  assert.deepEqual(
    chips.map((chip) => chip.label),
    ['Búsqueda: “drenaje”', 'Planta: Planta Norte', 'Estado: Cerrado', 'Desde: 2026-11-01'],
  );
});
