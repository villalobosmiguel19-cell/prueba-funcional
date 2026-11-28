import assert from 'node:assert/strict';
import test from 'node:test';

import { BackupValidationError, validateBackupPayload } from '../src/modules/reportes/backup-format.js';
import { createHarness, findingInput, preparedPhoto, seedBase } from './helpers/harness.js';

async function buildSource() {
  const harness = await createHarness();
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));
  await harness.photos.addPhotos(finding.id, [
    preparedPhoto({ name: 'a.jpg', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) }),
    preparedPhoto({ name: 'b.jpg', blob: new Blob([new Uint8Array([4, 5, 6, 7])], { type: 'image/jpeg' }) }),
  ]);
  const exported = await harness.backups.exportBackup();
  const payload = JSON.parse(exported.json);
  return { harness, base, finding, exported, payload };
}

test('exporta un respaldo válido con catálogos, hallazgos y fotos', async (t) => {
  const { harness, exported, payload } = await buildSource();
  t.after(() => harness.close());

  assert.equal(payload.format, 'prueba-funcional-backup');
  assert.equal(payload.version, 1);
  assert.match(exported.filename, /^respaldo-prueba-funcional-\d{8}-\d{4}\.json$/);
  assert.equal(payload.data.findings.length, 1);
  assert.equal(payload.data.photos.length, 2);
  assert.ok(payload.data.photos[0].dataBase64.length > 0);
  assert.ok(payload.data.photos[0].thumbBase64);

  const validation = validateBackupPayload(payload);
  assert.equal(validation.ok, true, validation.errors.join(' | '));
  assert.equal(validation.summary.findings, 1);
  assert.equal(validation.summary.photos, 2);
  assert.equal(validation.summary.plants, 1);
});

test('importa el respaldo en otro dispositivo y conserva fotos y correlativo', async (t) => {
  const source = await buildSource();
  const target = await createHarness();
  t.after(async () => {
    await source.harness.close();
    await target.close();
  });

  const targetBase = await seedBase(target);
  await target.findings.create(findingInput(targetBase));

  const result = await target.backups.importBackupText(source.exported.json);
  assert.equal(result.findings, 1);
  assert.equal(result.photos, 2);

  const imported = await target.findings.list({});
  assert.equal(imported.length, 1);
  assert.equal(imported[0].code, 'H-000001');
  assert.equal(imported[0].plantName, 'Planta Norte');
  assert.equal(imported[0].photoCount, 2);

  const photos = await target.photos.listForFinding(imported[0].id);
  assert.equal(photos.length, 2);
  const data = await target.photos.getData(photos[0].id);
  assert.equal(data.blob.size, photos[0].size);

  const next = await target.findings.create({
    occurredAt: '2026-11-28T10:00',
    plantId: imported[0].plantId,
    areaId: imported[0].areaId,
    categoryId: imported[0].categoryId,
    priorityId: imported[0].priorityId,
    responsibleId: imported[0].responsibleId,
    sector: '',
    location: '',
    description: 'Segundo hallazgo después de importar.',
    observations: '',
    status: 'abierto',
  });
  assert.equal(next.code, 'H-000002');
});

test('rechaza referencias inexistentes, códigos duplicados y fotos dañadas', async (t) => {
  const { harness, payload } = await buildSource();
  t.after(() => harness.close());

  const dangling = structuredClone(payload);
  dangling.data.findings[0].plantId = 'pla_inexistente';
  const danglingResult = validateBackupPayload(dangling);
  assert.equal(danglingResult.ok, false);
  assert.ok(danglingResult.errors.some((message) => /planta no existe/i.test(message)));

  const duplicated = structuredClone(payload);
  duplicated.data.findings.push({ ...duplicated.data.findings[0], id: 'fnd_otro' });
  const duplicateResult = validateBackupPayload(duplicated);
  assert.equal(duplicateResult.ok, false);
  assert.ok(duplicateResult.errors.some((message) => /código duplicado/i.test(message)));

  const corrupted = structuredClone(payload);
  corrupted.data.photos[0].dataBase64 = '!!!!';
  const corruptedResult = validateBackupPayload(corrupted);
  assert.equal(corruptedResult.ok, false);
  assert.ok(corruptedResult.errors.some((message) => /dañados/i.test(message)));

  const wrongSize = structuredClone(payload);
  wrongSize.data.photos[0].size += 1;
  const wrongSizeResult = validateBackupPayload(wrongSize);
  assert.equal(wrongSizeResult.ok, false);
  assert.ok(wrongSizeResult.errors.some((message) => /no coincide/i.test(message)));
});

test('un respaldo inválido no modifica los datos existentes', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  await harness.findings.create(findingInput(base));

  const before = await harness.findings.list({});
  const { payload } = await buildSource();
  payload.data.findings[0].categoryId = 'cat_inexistente';

  await assert.rejects(
    () => harness.backups.importBackupText(JSON.stringify(payload)),
    BackupValidationError,
  );

  const after = await harness.findings.list({});
  assert.equal(after.length, before.length);
  assert.equal(after[0].code, before[0].code);
  const catalogs = await harness.catalogs.list();
  assert.equal(catalogs.plants.length, 1);
});

test('borrar todos los datos deja la aplicación vacía', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  await harness.findings.create(findingInput(base));

  await harness.backups.clearAllData();
  assert.deepEqual(await harness.findings.list({}), []);
  const catalogs = await harness.catalogs.list();
  assert.equal(catalogs.plants.length, 0);
  assert.equal(catalogs.categories.length, 0);
  const usage = await harness.photos.usage();
  assert.equal(usage.count, 0);
});

test('detecta JSON inválido y respaldos de otro formato', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());

  const broken = harness.backups.previewBackup('{no es json');
  assert.equal(broken.ok, false);
  assert.match(broken.errors[0], /JSON/i);

  const source = await buildSource();
  t.after(() => source.harness.close());
  source.payload.format = 'otra-app';
  const validation = validateBackupPayload(source.payload);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((message) => /no es un respaldo/i.test(message)));
});

