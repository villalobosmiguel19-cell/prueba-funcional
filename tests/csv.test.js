import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildCsv,
  csvFileName,
  escapeCsvValue,
  excelDateTime,
  sanitizeCsvValue,
} from '../src/modules/reportes/csv.js';

test('neutraliza fórmulas de Excel en todos los campos', () => {
  assert.equal(sanitizeCsvValue('=HYPERLINK("http://x")'), `'=HYPERLINK("http://x")`);
  assert.equal(sanitizeCsvValue('+34 912345678'), "'+34 912345678");
  assert.equal(sanitizeCsvValue('-100'), "'-100");
  assert.equal(sanitizeCsvValue('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvValue('   =1+1'), "'   =1+1");
  assert.equal(sanitizeCsvValue('texto normal'), 'texto normal');
});

test('escapa comillas, punto y coma y saltos de línea', () => {
  assert.equal(escapeCsvValue('Drenaje; obstruido'), '"Drenaje; obstruido"');
  assert.equal(escapeCsvValue('Dijo "revisar"'), '"Dijo ""revisar"""');
  assert.equal(escapeCsvValue('Línea 1\nLínea 2'), 'Línea 1 Línea 2');
  assert.equal(escapeCsvValue(null), '');
});

test('convierte instantes ISO a fecha local legible', () => {
  assert.equal(excelDateTime('2026-11-27T09:30'), '2026-11-27 09:30');
  assert.match(excelDateTime('2026-11-27T12:30:00.000Z'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.equal(excelDateTime(''), '');
});

test('genera CSV con BOM, encabezados y una fila por hallazgo', () => {
  const csv = buildCsv([
    {
      code: 'H-000001',
      occurredAt: '2026-11-27T09:30',
      statusLabel: 'Abierto',
      plantName: 'Planta Norte',
      areaName: 'Envasado',
      sector: 'Nave 2',
      location: 'Pasillo',
      categoryName: 'Drenajes',
      priorityName: 'Crítica',
      responsibleName: 'Ana Pérez',
      description: '=Formula maliciosa',
      observations: 'Dijo "revisar"; con\nsalto',
      photoCount: 2,
      createdAt: '2026-11-27T09:31:00.000Z',
      updatedAt: '2026-11-27T09:31:00.000Z',
    },
  ]);

  assert.ok(csv.startsWith('\ufeffCódigo;Fecha y hora;Estado;'));
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes(`'=Formula maliciosa`));
  assert.ok(lines[1].includes('"Dijo ""revisar""; con salto"'));
  assert.ok(lines[1].includes(';2;'));
});

test('incluye encabezados incluso sin registros', () => {
  const csv = buildCsv([]);
  assert.ok(csv.startsWith('\ufeffCódigo;'));
  assert.equal(csv.trim().split('\r\n').length, 1);
});

test('propone un nombre de archivo estable', () => {
  assert.equal(csvFileName(new Date(2026, 10, 27, 9, 5)), 'hallazgos-20261127-0905.csv');
});
