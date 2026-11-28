import assert from 'node:assert/strict';
import test from 'node:test';

import { ConflictError, NotFoundError } from '../src/core/errors.js';
import { createHarness, findingInput, seedBase } from './helpers/harness.js';

test('crea catálogos y los devuelve ordenados con sus áreas anidadas', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  await harness.catalogs.create('plants', { name: 'Planta Centro' });
  await harness.catalogs.create('areas', { plantId: base.plant.id, name: 'Almacén' });

  const catalogs = await harness.catalogs.list();
  assert.deepEqual(
    catalogs.plants.map((plant) => plant.name),
    ['Planta Centro', 'Planta Norte'],
  );
  const north = catalogs.plants.find((plant) => plant.id === base.plant.id);
  assert.deepEqual(north.areas.map((area) => area.name), ['Almacén', 'Envasado']);
  assert.equal(north.usageCount, 0);
});

test('impide nombres duplicados sin distinguir mayúsculas', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  await harness.catalogs.create('categories', { name: 'Techumbres nuevas' });
  await assert.rejects(
    () => harness.catalogs.create('categories', { name: 'techumbres nuevas' }),
    ConflictError,
  );
});

test('valida que el área pertenezca a una planta existente', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  await assert.rejects(
    () => harness.catalogs.create('areas', { plantId: 'pla_inexistente', name: 'Bodega' }),
    (error) => Boolean(error.fields?.plantId),
  );
});

test('no permite eliminar catálogos en uso ni plantas con áreas', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  await harness.findings.create(findingInput(base));

  await assert.rejects(() => harness.catalogs.remove('categories', base.category.id), ConflictError);
  await assert.rejects(() => harness.catalogs.remove('priorities', base.priority.id), ConflictError);
  await assert.rejects(() => harness.catalogs.remove('responsibles', base.responsible.id), ConflictError);
  await assert.rejects(() => harness.catalogs.remove('plants', base.plant.id), ConflictError);
  await assert.rejects(() => harness.catalogs.remove('areas', base.area.id), ConflictError);

  const emptyPlant = await harness.catalogs.create('plants', { name: 'Planta Vacía' });
  const freeArea = await harness.catalogs.create('areas', {
    plantId: emptyPlant.id,
    name: 'Área libre',
  });
  await assert.rejects(() => harness.catalogs.remove('plants', emptyPlant.id), /área/i);
  await harness.catalogs.remove('areas', freeArea.id);
  await harness.catalogs.remove('plants', emptyPlant.id);
});

test('edita y desactiva registros conservando su identidad', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);

  const updated = await harness.catalogs.update('responsibles', base.responsible.id, {
    name: 'Ana María Pérez',
    role: 'Jefa de turno',
    active: false,
  });
  assert.equal(updated.id, base.responsible.id);
  assert.equal(updated.createdAt, base.responsible.createdAt);
  assert.equal(updated.active, false);
  assert.equal(updated.role, 'Jefa de turno');

  await assert.rejects(
    () => harness.catalogs.update('priorities', base.priority.id, { level: 0, color: '#000000' }),
    (error) => Boolean(error.fields?.level),
  );
  await assert.rejects(
    () => harness.catalogs.update('priorities', base.priority.id, { level: 2, color: 'rojo' }),
    (error) => Boolean(error.fields?.color),
  );

  const south = await harness.catalogs.create('plants', { name: 'Planta Sur' });
  const southStorage = await harness.catalogs.create('areas', { plantId: south.id, name: 'Bodega' });
  await harness.catalogs.create('areas', { plantId: base.plant.id, name: 'Bodega' });

  const renamed = await harness.catalogs.update('areas', southStorage.id, { name: 'Envasado' });
  assert.equal(renamed.name, 'Envasado');
  const keptPlant = await harness.catalogs.update('areas', southStorage.id, {
    plantId: base.plant.id,
    name: 'Envasado 2',
  });
  assert.equal(keptPlant.plantId, south.id);

  const southWorkshop = await harness.catalogs.create('areas', { plantId: south.id, name: 'Taller' });
  await assert.rejects(
    () => harness.catalogs.update('areas', southWorkshop.id, { name: 'envasado 2' }),
    ConflictError,
  );
});

test('elimina catálogos sin uso y reporta inexistentes', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);

  const result = await harness.catalogs.remove('categories', base.category.id);
  assert.equal(result.removed, true);
  const catalogs = await harness.catalogs.list();
  assert.equal(catalogs.categories.some((item) => item.id === base.category.id), false);
  await assert.rejects(() => harness.catalogs.remove('categories', base.category.id), NotFoundError);
});
