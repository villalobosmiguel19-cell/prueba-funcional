/** Acceso a los catálogos locales (plantas, áreas, categorías, responsables, prioridades). */

import { CATALOG_STORES, STORES } from '../db.js';
import {
  clearStore,
  countRecords,
  deleteRecord,
  readAll,
  readRecord,
  writeRecord,
} from '../idb-helpers.js';

export const CATALOG_KINDS = Object.freeze({
  plants: STORES.plants,
  areas: STORES.areas,
  categories: STORES.categories,
  responsibles: STORES.responsibles,
  priorities: STORES.priorities,
});

export function storeNameFor(kind) {
  const name = CATALOG_KINDS[kind];
  if (!name) throw new Error(`Catálogo desconocido: ${kind}`);
  return name;
}

export function catalogList(stores, kind) {
  return readAll(stores[storeNameFor(kind)]);
}

export function catalogItem(stores, kind, id) {
  return readRecord(stores[storeNameFor(kind)], id);
}

export function putCatalogItem(stores, kind, item) {
  return writeRecord(stores[storeNameFor(kind)], item);
}

export function removeCatalogItem(stores, kind, id) {
  return deleteRecord(stores[storeNameFor(kind)], id);
}

export async function loadCatalogs(stores) {
  const [plants, areas, categories, responsibles, priorities] = await Promise.all([
    catalogList(stores, 'plants'),
    catalogList(stores, 'areas'),
    catalogList(stores, 'categories'),
    catalogList(stores, 'responsibles'),
    catalogList(stores, 'priorities'),
  ]);
  return { plants, areas, categories, responsibles, priorities };
}

export async function countCatalogItems(stores) {
  let total = 0;
  for (const name of CATALOG_STORES) total += await countRecords(stores[name]);
  return total;
}

export async function clearCatalogs(stores) {
  for (const name of CATALOG_STORES) await clearStore(stores[name]);
}
