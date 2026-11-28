import assert from 'node:assert/strict';
import test from 'node:test';

import { AppError, NotFoundError } from '../src/core/errors.js';
import { createHarness, findingInput, preparedPhoto, seedBase } from './helpers/harness.js';

test('guarda metadatos livianos y binarios por separado', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));

  const saved = await harness.photos.addPhotos(finding.id, [
    preparedPhoto({ name: 'frente.jpg', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) }),
    preparedPhoto({ name: 'detalle.jpg' }),
  ]);
  assert.equal(saved.length, 2);
  assert.equal(saved[0].isPrimary, true);
  assert.equal(saved[1].isPrimary, false);

  const metadata = await harness.photos.listForFinding(finding.id);
  assert.equal(metadata.length, 2);
  assert.equal(metadata[0].blob, undefined);
  assert.equal(metadata[0].thumbBlob, undefined);
  assert.equal(metadata.find((photo) => photo.name === 'frente.jpg').size, 3);

  const data = await harness.photos.getData(saved[0].id);
  assert.equal(data.blob.size, 3);
  assert.equal(data.blob.type, 'image/jpeg');
  assert.equal(data.meta.findingId, finding.id);

  const thumbnail = await harness.photos.getThumbnail(saved[0].id);
  assert.equal(thumbnail.size, 3);
  assert.equal(await harness.photos.getThumbnail('pho_inexistente'), null);

  const [withoutThumb] = await harness.photos.addPhotos(finding.id, [
    preparedPhoto({ name: 'sin-miniatura.jpg', thumbBlob: null }),
  ]);
  const fallback = await harness.photos.getThumbnail(withoutThumb.id);
  assert.equal(fallback.size, 4);
  await harness.photos.removePhoto(withoutThumb.id);

  const detail = await harness.findings.get(finding.id);
  assert.equal(detail.photoCount, 2);
  assert.equal(detail.primaryPhotoId, saved[0].id);

  const usage = await harness.photos.usage();
  assert.equal(usage.count, 2);
  assert.ok(usage.bytes > 0);
});

test('cambia la fotografía principal sin afectar al resto', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));
  const saved = await harness.photos.addPhotos(finding.id, [
    preparedPhoto({ name: 'a.jpg' }),
    preparedPhoto({ name: 'b.jpg' }),
  ]);

  await harness.photos.setPrimary(finding.id, saved[1].id);
  const metadata = await harness.photos.listForFinding(finding.id);
  assert.equal(metadata.find((photo) => photo.id === saved[0].id).isPrimary, false);
  assert.equal(metadata.find((photo) => photo.id === saved[1].id).isPrimary, true);

  const detail = await harness.findings.get(finding.id);
  assert.equal(detail.primaryPhotoId, saved[1].id);
});

test('al eliminar la principal promueve la siguiente fotografía', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));
  const saved = await harness.photos.addPhotos(finding.id, [
    preparedPhoto({ name: 'a.jpg' }),
    preparedPhoto({ name: 'b.jpg' }),
  ]);

  await harness.photos.removePhoto(saved[0].id);
  const metadata = await harness.photos.listForFinding(finding.id);
  assert.equal(metadata.length, 1);
  assert.equal(metadata[0].isPrimary, true);
  assert.equal(await harness.photos.getData(saved[0].id), null);
});

test('rechaza archivos que no son imágenes y fotos inexistentes', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));

  await assert.rejects(
    () =>
      harness.photos.addPhotos(finding.id, [
        preparedPhoto({ type: 'application/pdf', blob: new Blob([new Uint8Array([1])], { type: 'application/pdf' }) }),
      ]),
    AppError,
  );
  await assert.rejects(() => harness.photos.removePhoto('pho_inexistente'), NotFoundError);
});

test('limita la cantidad de fotografías por hallazgo', async (t) => {
  const harness = await createHarness();
  t.after(() => harness.close());
  const base = await seedBase(harness);
  const finding = await harness.findings.create(findingInput(base));

  const batch = Array.from({ length: 12 }, (_, index) => preparedPhoto({ name: `foto-${index}.jpg` }));
  await harness.photos.addPhotos(finding.id, batch);
  await assert.rejects(
    () => harness.photos.addPhotos(finding.id, [preparedPhoto({ name: 'extra.jpg' })]),
    /hasta 12 fotografías/,
  );
});
