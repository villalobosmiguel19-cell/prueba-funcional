/** Metadatos de la aplicación (correlativos, tema, versión de esquema). */

import { STORES } from '../db.js';
import { readRecord, writeRecord } from '../idb-helpers.js';

export async function getMetaValue(stores, key, fallback = null) {
  const record = await readRecord(stores[STORES.meta], key);
  return record && record.value !== undefined ? record.value : fallback;
}

export function setMetaValue(stores, key, value) {
  return writeRecord(stores[STORES.meta], { key, value });
}

/** Reserva el siguiente correlativo dentro de la misma transacción. */
export async function takeNextSequence(stores, key) {
  const current = Number(await getMetaValue(stores, key, 0)) || 0;
  const next = current + 1;
  await setMetaValue(stores, key, next);
  return next;
}

/** Fija el correlativo (se usa al importar un respaldo). */
export function setSequence(stores, key, value) {
  const safe = Math.max(0, Number(value) || 0);
  return setMetaValue(stores, key, safe);
}
