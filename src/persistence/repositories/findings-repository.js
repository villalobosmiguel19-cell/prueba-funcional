/** Acceso al almacén de hallazgos. Recibe los stores de una transacción. */

import { STORES } from '../db.js';
import { countRecords, deleteRecord, readAll, readRecord, writeRecord } from '../idb-helpers.js';

export function allFindings(stores) {
  return readAll(stores[STORES.findings]);
}

export function findFinding(stores, id) {
  return readRecord(stores[STORES.findings], id);
}

export function putFinding(stores, finding) {
  return writeRecord(stores[STORES.findings], finding);
}

export function removeFinding(stores, id) {
  return deleteRecord(stores[STORES.findings], id);
}

export function countFindings(stores) {
  return countRecords(stores[STORES.findings]);
}
