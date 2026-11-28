/** Servicio de fotografías: metadatos ligeros + Blob comprimidos. */

import { LIMITS } from '../../core/config.js';
import { AppError, NotFoundError } from '../../core/errors.js';
import { newId } from '../../core/ids.js';
import { runTransaction, STORES } from '../../persistence/db.js';
import { findFinding } from '../../persistence/repositories/findings-repository.js';
import {
  allPhotos,
  findPhoto,
  findPhotoData,
  photosForFinding,
  putPhoto,
  putPhotoData,
  removePhoto,
  removePhotosForFinding,
} from '../../persistence/repositories/photos-repository.js';

function assertPreparedPhoto(photo) {
  if (!photo || !(photo.blob instanceof Blob)) {
    throw new AppError('La fotografía no se pudo procesar. Intenta nuevamente.');
  }
  if (!String(photo.type || '').startsWith('image/')) {
    throw new AppError('El archivo procesado no es una imagen válida.');
  }
  if (photo.blob.size > LIMITS.maxPhotoBytes) {
    throw new AppError('La fotografía supera el tamaño máximo permitido después de comprimirla.');
  }
}

/**
 * @param {{ db: IDBDatabase }} deps
 */
export function createPhotosService({ db }) {
  function listForFinding(findingId) {
    return runTransaction(db, [STORES.photos], 'readonly', (stores) =>
      photosForFinding(stores, findingId),
    );
  }

  async function addPhotos(findingId, preparedPhotos = []) {
    if (!Array.isArray(preparedPhotos) || preparedPhotos.length === 0) return [];
    preparedPhotos.forEach(assertPreparedPhoto);

    return runTransaction(
      db,
      [STORES.findings, STORES.photos, STORES.photoData],
      'readwrite',
      async (stores) => {
        const finding = await findFinding(stores, findingId);
        if (!finding) throw new NotFoundError('El hallazgo no existe o fue eliminado.');

        const existing = await photosForFinding(stores, findingId);
        if (existing.length + preparedPhotos.length > LIMITS.maxPhotosPerFinding) {
          throw new AppError(
            `Cada hallazgo admite hasta ${LIMITS.maxPhotosPerFinding} fotografías. Elimina alguna antes de agregar más.`,
          );
        }

        const timestamp = new Date().toISOString();
        let hasPrimary = existing.some((photo) => photo.isPrimary);
        const saved = [];
        for (const photo of preparedPhotos) {
          const record = {
            id: newId('pho'),
            findingId,
            name: String(photo.name || 'fotografia.jpg').slice(0, 160),
            type: photo.type,
            size: Number(photo.blob.size) || 0,
            width: Number(photo.width) || null,
            height: Number(photo.height) || null,
            isPrimary: hasPrimary ? false : true,
            createdAt: timestamp,
          };
          await putPhoto(stores, record);
          await putPhotoData(
            stores,
            record.id,
            photo.blob,
            photo.thumbBlob instanceof Blob ? photo.thumbBlob : null,
          );
          saved.push(record);
          hasPrimary = true;
        }
        return saved;
      },
    );
  }

  function removeOne(photoId) {
    return runTransaction(
      db,
      [STORES.photos, STORES.photoData],
      'readwrite',
      async (stores) => {
        const photo = await findPhoto(stores, photoId);
        if (!photo) throw new NotFoundError('La fotografía no existe o ya fue eliminada.');
        await removePhoto(stores, photoId);

        if (photo.isPrimary) {
          const remaining = await photosForFinding(stores, photo.findingId);
          const next = [...remaining].sort((a, b) =>
            String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
          )[0];
          if (next) {
            await putPhoto(stores, { ...next, isPrimary: true });
            return { id: photoId, findingId: photo.findingId, primaryPhotoId: next.id };
          }
        }
        return { id: photoId, findingId: photo.findingId, primaryPhotoId: null };
      },
    );
  }

  function setPrimary(findingId, photoId) {
    return runTransaction(
      db,
      [STORES.photos],
      'readwrite',
      async (stores) => {
        const photos = await photosForFinding(stores, findingId);
        const target = photos.find((photo) => photo.id === photoId);
        if (!target) throw new NotFoundError('La fotografía no pertenece a este hallazgo.');
        for (const photo of photos) {
          const isPrimary = photo.id === photoId;
          if (Boolean(photo.isPrimary) !== isPrimary) {
            await putPhoto(stores, { ...photo, isPrimary });
          }
        }
        return { findingId, primaryPhotoId: photoId };
      },
    );
  }

  function removeForFinding(findingId) {
    return runTransaction(
      db,
      [STORES.photos, STORES.photoData],
      'readwrite',
      (stores) => removePhotosForFinding(stores, findingId),
    );
  }

  function getData(photoId) {
    return runTransaction(db, [STORES.photoData, STORES.photos], 'readonly', async (stores) => {
      const [data, meta] = await Promise.all([
        findPhotoData(stores, photoId),
        findPhoto(stores, photoId),
      ]);
      if (!data || !meta) return null;
      return { ...data, meta };
    });
  }

  /** Devuelve solo la miniatura (o la imagen completa si no hay miniatura). */
  function getThumbnail(photoId) {
    return runTransaction(db, [STORES.photoData], 'readonly', async (stores) => {
      const data = await findPhotoData(stores, photoId);
      if (!data) return null;
      return data.thumbBlob || data.blob || null;
    });
  }

  function usage() {
    return runTransaction(db, [STORES.photos], 'readonly', async (stores) => {
      const photos = await allPhotos(stores);
      return {
        count: photos.length,
        bytes: photos.reduce((sum, photo) => sum + (Number(photo.size) || 0), 0),
      };
    });
  }

  return { listForFinding, addPhotos, removePhoto: removeOne, setPrimary, removeForFinding, getData, getThumbnail, usage };
}
