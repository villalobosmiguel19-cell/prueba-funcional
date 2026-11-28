/**
 * Acceso a fotografías.
 *
 * Los metadatos viven en `photos` (livianos) y los Blob en `photoData`, para
 * que listar hallazgos nunca cargue megabytes de imágenes en memoria.
 */

import { requestToPromise, STORES } from '../db.js';
import {
  clearStore,
  countRecords,
  deleteRecord,
  readAll,
  readAllByIndex,
  readRecord,
  writeRecord,
} from '../idb-helpers.js';

export function allPhotos(stores) {
  return readAll(stores[STORES.photos]);
}

export function photosForFinding(stores, findingId) {
  return readAllByIndex(stores[STORES.photos], 'by_finding', findingId);
}

export function findPhoto(stores, id) {
  return readRecord(stores[STORES.photos], id);
}

export function putPhoto(stores, photo) {
  return writeRecord(stores[STORES.photos], photo);
}

export function findPhotoData(stores, id) {
  return readRecord(stores[STORES.photoData], id);
}

export function putPhotoData(stores, id, blob, thumbBlob) {
  return writeRecord(stores[STORES.photoData], { id, blob, thumbBlob });
}

export function removePhoto(stores, id) {
  return Promise.all([
    deleteRecord(stores[STORES.photos], id),
    deleteRecord(stores[STORES.photoData], id),
  ]);
}

/** Elimina metadatos y binarios de todas las fotos de un hallazgo. */
export async function removePhotosForFinding(stores, findingId) {
  const keys = await requestToPromise(
    stores[STORES.photos].index('by_finding').getAllKeys(findingId),
  );
  for (const key of keys) {
    await deleteRecord(stores[STORES.photos], key);
    await deleteRecord(stores[STORES.photoData], key);
  }
  return keys.length;
}

export function countPhotos(stores) {
  return countRecords(stores[STORES.photos]);
}

export function clearPhotoData(stores) {
  return Promise.all([clearStore(stores[STORES.photos]), clearStore(stores[STORES.photoData])]);
}

