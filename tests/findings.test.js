import assert from 'node:assert/strict';
import test from 'node:test';

import { ValidationError } from '../src/core/errors.js';
import { createHarness, findingInput, preparedPhoto, seedBase } from './helpers/harness.js';

test('crea hallazgos con correlativo y nombres de catálogo resueltos', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);

  const created = await harness.findings.create(findingInput(base));
  assert.equal(created.code, 'H-000001');
  assert.equal(created.status, 'abierto');

  const detail = await harness.findings.get(created.id);
  assert.equal(detail.plantName, 'Planta Norte');
  assert.equal(detail.areaName, 'Envasado');
  assert.equal(detail.categoryName, 'Drenajes de proceso');
  assert.equal(detail.priorityName, 'Crítica test');
  assert.equal(detail.responsibleName, 'Ana Pérez');
  assert.equal(detail.statusLabel, 'Abierto');
  assert.equal(detail.photoCount, 0);

  const second = await harness.findings.create(findingInput(base, { status: 'en_proceso' }));
  assert.equal(second.code, 'H-000002');
});

test('rechaza datos inválidos y áreas de otra planta', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const otherPlant = await harness.catalogs.create('plants', { name: 'Planta Sur' });
  const otherArea = await harness.catalogs.create('areas', {
    plantId: otherPlant.id,
    name: 'Bodega',
  });

  await assert.rejects(
    () => harness.findings.create(findingInput(base, { description: 'abc' })),
    (error) => error instanceof ValidationError && Boolean(error.fields.description),
  );

  await assert.rejects(
    () => harness.findings.create(findingInput(base, { areaId: otherArea.id })),
    (error) => error instanceof ValidationError && Boolean(error.fields.areaId),
  );

  await assert.rejects(
    () => harness.findings.create(findingInput(base, { occurredAt: '2026-02-31T10:00' })),
    (error) => error instanceof ValidationError && Boolean(error.fields.occurredAt),
  );
});

test('actualiza el estado y registra la fecha de cierre', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);

  const created = await harness.findings.create(findingInput(base));
  const closed = await harness.findings.update(created.id, {
    status: 'cerrado',
    observations: 'Corregido y verificado.',
  });
  assert.equal(closed.status, 'cerrado');
  assert.ok(closed.closedAt);
  assert.equal(closed.code, 'H-000001');

  const reopened = await harness.findings.setStatus(created.id, 'en_proceso');
  assert.equal(reopened.status, 'en_proceso');
  assert.equal(reopened.closedAt, null);
});

test('elimina el hallazgo junto con sus fotografías y binarios', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));

  const [photo] = await harness.photos.addPhotos(finding.id, [preparedPhoto()]);
  assert.ok(await harness.photos.getData(photo.id));

  await harness.findings.remove(finding.id);

  await assert.rejects(() => harness.findings.get(finding.id));
  assert.deepEqual(await harness.photos.listForFinding(finding.id), []);
  assert.equal(await harness.photos.getData(photo.id), null);
  const usage = await harness.photos.usage();
  assert.equal(usage.count, 0);
});

test('el panel resume estados, prioridades y fotos', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);

  const first = await harness.findings.create(findingInput(base));
  await harness.findings.create(findingInput(base, { status: 'cerrado' }));
  await harness.findings.create(findingInput(base, { status: 'en_revision' }));
  await harness.photos.addPhotos(first.id, [preparedPhoto(), preparedPhoto({ name: 'b.jpg' })]);

  const { metrics, recent } = await harness.findings.dashboard();
  assert.equal(metrics.total, 3);
  assert.equal(metrics.open, 1);
  assert.equal(metrics.inProgress, 1);
  assert.equal(metrics.closed, 1);
  assert.equal(metrics.criticalOpen, 2);
  assert.equal(metrics.photosTotal, 2);
  assert.equal(recent.length, 3);
  assert.equal(metrics.byPlant[0].name, 'Planta Norte');

  const stats = await harness.findings.stats();
  assert.equal(stats.findings, 3);
  assert.equal(stats.photos, 2);
  assert.ok(stats.catalogs >= 19);
});

test('mantiene el correlativo tras eliminar registros', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);

  const first = await harness.findings.create(findingInput(base));
  await harness.findings.remove(first.id);
  const second = await harness.findings.create(findingInput(base));
  assert.equal(second.code, 'H-000002');
});
