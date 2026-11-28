/**
 * Exportación e importación de respaldos completos (datos + fotografías).
 *
 * La importación es atómica: primero valida todo y luego reemplaza los datos
 * dentro de una única transacción. Si algo falla, el dispositivo queda igual.
 */

import { APP_VERSION, LIMITS, META_KEYS } from '../../core/config.js';
import { AppError } from '../../core/errors.js';
import { parseFindingSequence } from '../../core/ids.js';
import { CATALOG_STORES, runTransaction, STORES } from '../../persistence/db.js';
import { clearStore } from '../../persistence/idb-helpers.js';
import { loadCatalogs } from '../../persistence/repositories/catalogs-repository.js';
import { allFindings } from '../../persistence/repositories/findings-repository.js';
import {
  allPhotos,
  findPhotoData,
  putPhoto,
  putPhotoData,
} from '../../persistence/repositories/photos-repository.js';
import { setSequence } from '../../persistence/repositories/meta-repository.js';
import {
  BackupValidationError,
  backupFileName,
  base64ToBytes,
  buildBackupPayload,
  validateBackupPayload,
} from './backup-format.js';

function storeList(...names) {
  return [...new Set(names.flat())];
}

const backupStores = () =>
  storeList(STORES.findings, STORES.photos, STORES.photoData, CATALOG_STORES, STORES.meta);

/**
 * @param {{ db: IDBDatabase }} deps
 */
export function createBackupService({ db }) {
  async function exportBackup() {
    const data = await runTransaction(
      db,
      storeList(STORES.findings, STORES.photos, STORES.photoData, CATALOG_STORES),
      'readonly',
      async (stores) => {
        const [findings, photos, catalogs] = await Promise.all([
          allFindings(stores),
          allPhotos(stores),
          loadCatalogs(stores),
        ]);
        const blobs = new Map();
        for (const photo of photos) {
          blobs.set(photo.id, await findPhotoData(stores, photo.id));
        }
        return { findings, photos, catalogs, blobs };
      },
    );

    const payload = await buildBackupPayload({
      findings: data.findings,
      catalogs: data.catalogs,
      photos: data.photos,
      readPhotoData: (id) => data.blobs.get(id) || null,
      appVersion: APP_VERSION,
    });
    return {
      filename: backupFileName(),
      json: JSON.stringify(payload, null, 2),
      summary: {
        findings: payload.data.findings.length,
        photos: payload.data.photos.length,
        photoBytes: payload.data.photos.reduce((sum, photo) => sum + (Number(photo.size) || 0), 0),
      },
    };
  }

  function previewBackup(text) {
    if (typeof text !== 'string' || !text.trim()) {
      return { ok: false, errors: ['El archivo está vacío.'], summary: null, payload: null };
    }
    if (text.length > LIMITS.maxBackupChars) {
      return {
        ok: false,
        errors: ['El archivo supera el tamaño máximo permitido (400 MB de texto).'],
        summary: null,
        payload: null,
      };
    }
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      return {
        ok: false,
        errors: [
          'El archivo no es un JSON válido. Verifica que sea un respaldo descargado por esta aplicación.',
        ],
        summary: null,
        payload: null,
      };
    }
    const validation = validateBackupPayload(payload);
    return { ...validation, payload };
  }

  async function importBackupText(text) {
    const preview = previewBackup(text);
    if (!preview.ok) throw new BackupValidationError(preview.errors);
    const { payload, summary } = preview;

    const preparedCatalogs = {};
    for (const key of Object.keys(payload.data.catalogs)) {
      preparedCatalogs[key] = payload.data.catalogs[key].map((item) => ({
        ...item,
        active: Boolean(item.active),
      }));
    }

    const preparedFindings = payload.data.findings.map((finding) => ({
      ...finding,
      areaId: finding.areaId || null,
      responsibleId: finding.responsibleId || null,
      sector: finding.sector || '',
      location: finding.location || '',
      observations: finding.observations || '',
      closedAt: finding.closedAt || null,
    }));

    const preparedPhotos = payload.data.photos.map((photo) => ({
      meta: {
        id: photo.id,
        findingId: photo.findingId,
        name: photo.name,
        type: photo.type,
        size: Number(photo.size),
        width: photo.width ?? null,
        height: photo.height ?? null,
        isPrimary: Boolean(photo.isPrimary),
        createdAt: photo.createdAt || new Date().toISOString(),
      },
      blob: new Blob([base64ToBytes(photo.dataBase64)], { type: photo.type }),
      thumbBlob: photo.thumbBase64
        ? new Blob([base64ToBytes(photo.thumbBase64)], { type: 'image/jpeg' })
        : null,
    }));

    const maxSequence = preparedFindings.reduce(
      (max, finding) => Math.max(max, parseFindingSequence(finding.code)),
      0,
    );

    await runTransaction(db, backupStores(), 'readwrite', async (stores) => {
      await clearStore(stores[STORES.findings]);
      await clearStore(stores[STORES.photos]);
      await clearStore(stores[STORES.photoData]);
      for (const name of CATALOG_STORES) await clearStore(stores[name]);

      for (const [key, items] of Object.entries(preparedCatalogs)) {
        for (const item of items) {
          await stores[key].put(item);
        }
      }
      for (const finding of preparedFindings) {
        await stores[STORES.findings].put(finding);
      }
      for (const photo of preparedPhotos) {
        await putPhoto(stores, photo.meta);
        await putPhotoData(stores, photo.meta.id, photo.blob, photo.thumbBlob);
      }
      await setSequence(stores, META_KEYS.findingSequence, maxSequence);
    });

    return { ...summary, findings: preparedFindings.length, photos: preparedPhotos.length };
  }

  /** Borra hallazgos, fotos y catálogos (los datos iniciales se recrean aparte). */
  async function clearAllData() {
    if (!db) throw new AppError('El almacenamiento local no está disponible.');
    await runTransaction(db, backupStores(), 'readwrite', async (stores) => {
      for (const name of [
        STORES.findings,
        STORES.photos,
        STORES.photoData,
        ...CATALOG_STORES,
        STORES.meta,
      ]) {
        await clearStore(stores[name]);
      }
    });
    return { cleared: true };
  }

  return { exportBackup, previewBackup, importBackupText, clearAllData };
}

