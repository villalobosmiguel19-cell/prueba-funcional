/**
 * Apertura de IndexedDB y utilidades transaccionales.
 *
 * El almacenamiento pertenece a cada navegador/dispositivo: no hay servidor ni
 * sincronización. La fábrica de IndexedDB se puede inyectar para las pruebas.
 */

import { DB_NAME, DB_VERSION } from '../core/config.js';
import { AppError } from '../core/errors.js';

export const STORES = Object.freeze({
  findings: 'findings',
  photos: 'photos',
  photoData: 'photoData',
  plants: 'plants',
  areas: 'areas',
  categories: 'categories',
  responsibles: 'responsibles',
  priorities: 'priorities',
  meta: 'meta',
});

export const CATALOG_STORES = Object.freeze([
  STORES.plants,
  STORES.areas,
  STORES.categories,
  STORES.responsibles,
  STORES.priorities,
]);

const INDEXES = Object.freeze({
  [STORES.findings]: [
    ['by_status', 'status'],
    ['by_priority', 'priorityId'],
    ['by_plant', 'plantId'],
    ['by_occurred', 'occurredAt'],
  ],
  [STORES.photos]: [
    ['by_finding', 'findingId'],
    ['by_created', 'createdAt'],
  ],
  [STORES.areas]: [['by_plant', 'plantId']],
  [STORES.priorities]: [['by_level', 'level']],
});

function ensureIndex(store, name, keyPath) {
  if (!store.indexNames.contains(name)) {
    store.createIndex(name, keyPath, { unique: false });
  }
}

function upgradeSchema(db, transaction) {
  const ensureStore = (name, options = {}) => {
    if (db.objectStoreNames.contains(name)) return transaction.objectStore(name);
    return db.createObjectStore(name, options);
  };

  ensureStore(STORES.findings, { keyPath: 'id' });
  ensureStore(STORES.photos, { keyPath: 'id' });
  ensureStore(STORES.photoData, { keyPath: 'id' });
  ensureStore(STORES.plants, { keyPath: 'id' });
  ensureStore(STORES.areas, { keyPath: 'id' });
  ensureStore(STORES.categories, { keyPath: 'id' });
  ensureStore(STORES.responsibles, { keyPath: 'id' });
  ensureStore(STORES.priorities, { keyPath: 'id' });
  ensureStore(STORES.meta, { keyPath: 'key' });

  for (const [storeName, indexes] of Object.entries(INDEXES)) {
    const store = transaction.objectStore(storeName);
    for (const [indexName, keyPath] of indexes) ensureIndex(store, indexName, keyPath);
  }
}

/**
 * Abre (o crea) la base local.
 * @param {{ factory?: IDBFactory, name?: string, version?: number }} options
 */
export function openDatabase(options = {}) {
  const factory = options.factory || globalThis.indexedDB;
  const name = options.name || DB_NAME;
  const version = options.version || DB_VERSION;

  if (!factory) {
    return Promise.reject(
      new AppError(
        'Este navegador no permite almacenamiento local (IndexedDB). Prueba con Chrome, Safari o Edge actualizados, fuera del modo privado.',
      ),
    );
  }

  return new Promise((resolve, reject) => {
    let request;
    try {
      request = factory.open(name, version);
    } catch (error) {
      reject(new AppError(`No se pudo abrir el almacenamiento local: ${error.message}`));
      return;
    }

    request.onupgradeneeded = () => {
      try {
        upgradeSchema(request.result, request.transaction);
      } catch (error) {
        request.transaction?.abort();
        reject(new AppError(`No se pudo preparar el almacenamiento local: ${error.message}`));
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new AppError(`No se pudo abrir el almacenamiento local: ${request.error?.message || 'error desconocido'}`));
    request.onblocked = () =>
      reject(new AppError('Otra pestaña de la aplicación está usando una versión distinta. Cierra las demás pestañas e inténtalo de nuevo.'));
  });
}

export function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Ejecuta trabajo dentro de una única transacción. Si `work` falla, la
 * transacción se aborta completa (operaciones atómicas para importar/borrar).
 */
export function runTransaction(db, storeNames, mode, work) {
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = db.transaction(storeNames, mode);
    } catch (error) {
      reject(error);
      return;
    }
    const stores = {};
    for (const name of storeNames) stores[name] = transaction.objectStore(name);

    let result;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error || new AppError('La operación de almacenamiento falló.'));
    };

    transaction.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    transaction.onerror = () => fail(transaction.error);
    transaction.onabort = () => fail(transaction.error);

    Promise.resolve()
      .then(() => work(stores, transaction))
      .then((value) => {
        result = value;
      })
      .catch((error) => {
        fail(error);
        try {
          transaction.abort();
        } catch {
          /* la transacción ya terminó */
        }
      });
  });
}

export function closeDatabase(db) {
  try {
    db?.close();
  } catch {
    /* nada que cerrar */
  }
}

export function deleteDatabase({ factory = globalThis.indexedDB, name = DB_NAME } = {}) {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new AppError('IndexedDB no está disponible.'));
      return;
    }
    const request = factory.deleteDatabase(name);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve(false);
  });
}
