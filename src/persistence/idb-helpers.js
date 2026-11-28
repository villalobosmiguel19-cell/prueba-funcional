/** Envoltorios mínimos sobre IDBRequest para no repetir promesas. */

import { requestToPromise } from './db.js';

export function readAll(store) {
  return requestToPromise(store.getAll());
}

export function readAllByIndex(store, indexName, value) {
  return requestToPromise(store.index(indexName).getAll(value));
}

export function readRecord(store, key) {
  return requestToPromise(store.get(key));
}

export function writeRecord(store, value) {
  return requestToPromise(store.put(value));
}

export function deleteRecord(store, key) {
  return requestToPromise(store.delete(key));
}

export function clearStore(store) {
  return requestToPromise(store.clear());
}

export function countRecords(store) {
  return requestToPromise(store.count());
}

/** Borra todos los registros de un índice (se usa al eliminar un hallazgo). */
export async function deleteByIndex(store, indexName, value) {
  const keys = await requestToPromise(store.index(indexName).getAllKeys(value));
  for (const key of keys) {
    await requestToPromise(store.delete(key));
  }
  return keys.length;
}
