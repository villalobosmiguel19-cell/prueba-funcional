/** Utilidades compartidas por las pruebas: base IndexedDB aislada por test. */

import 'fake-indexeddb/auto';

import { ensureInitialData } from '../../src/modules/catalogs/defaults.js';
import { createCatalogsService } from '../../src/modules/catalogs/catalogs-service.js';
import { createFindingsService } from '../../src/modules/findings/findings-service.js';
import { createPhotosService } from '../../src/modules/findings/photos-service.js';
import { createBackupService } from '../../src/modules/reportes/backup-service.js';
import { closeDatabase, deleteDatabase, openDatabase } from '../../src/persistence/db.js';

let counter = 0;

export async function createHarness() {
  const name = `pf-test-${process.pid}-${Date.now()}-${(counter += 1)}`;
  const db = await openDatabase({ name });
  await ensureInitialData(db);
  return {
    db,
    name,
    catalogs: createCatalogsService({ db }),
    findings: createFindingsService({ db }),
    photos: createPhotosService({ db }),
    backups: createBackupService({ db }),
    async close() {
      closeDatabase(db);
      await deleteDatabase({ name });
    },
  };
}

export async function seedBase(harness) {
  const plant = await harness.catalogs.create('plants', { name: 'Planta Norte' });
  const area = await harness.catalogs.create('areas', { plantId: plant.id, name: 'Envasado' });
  const category = await harness.catalogs.create('categories', { name: 'Drenajes de proceso' });
  const priority = await harness.catalogs.create('priorities', {
    name: 'Crítica test',
    level: 1,
    color: '#dc2626',
  });
  const responsible = await harness.catalogs.create('responsibles', {
    name: 'Ana Pérez',
    role: 'Supervisora',
  });
  return { plant, area, category, priority, responsible };
}

export function findingInput(base, overrides = {}) {
  return {
    occurredAt: '2026-11-27T09:30',
    plantId: base.plant.id,
    areaId: base.area.id,
    sector: 'Nave 2',
    location: 'Junto al drenaje',
    categoryId: base.category.id,
    priorityId: base.priority.id,
    responsibleId: base.responsible.id,
    description: 'Drenaje obstruido en el sector de envasado.',
    observations: 'Se solicita inspección del turno.',
    status: 'abierto',
    ...overrides,
  };
}

export function jpegBlob(bytes = [1, 2, 3, 4]) {
  return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });
}

export function preparedPhoto(overrides = {}) {
  return {
    name: 'evidencia.jpg',
    type: 'image/jpeg',
    width: 800,
    height: 600,
    blob: jpegBlob(),
    thumbBlob: jpegBlob([9, 9, 9]),
    ...overrides,
  };
}
