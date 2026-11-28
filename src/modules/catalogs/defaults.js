/**
 * Datos iniciales de catálogos.
 *
 * No se precargan hallazgos, plantas, áreas ni responsables reales: solo
 * categorías y prioridades genéricas para que el formulario sea usable desde
 * el primer minuto. El usuario crea el resto en Catálogos.
 */

import { DEFAULT_CATEGORIES, DEFAULT_PRIORITIES, META_KEYS } from '../../core/config.js';
import { newId } from '../../core/ids.js';
import { runTransaction, STORES } from '../../persistence/db.js';
import { readAll } from '../../persistence/idb-helpers.js';
import { putCatalogItem } from '../../persistence/repositories/catalogs-repository.js';
import { setMetaValue } from '../../persistence/repositories/meta-repository.js';

const nowIso = () => new Date().toISOString();

export async function ensureInitialData(db) {
  const needsSeed = await runTransaction(
    db,
    [STORES.categories, STORES.priorities, STORES.meta],
    'readonly',
    async (stores) => {
      const [categories, priorities, meta] = await Promise.all([
        readAll(stores[STORES.categories]),
        readAll(stores[STORES.priorities]),
        readAll(stores[STORES.meta]),
      ]);
      const installed = meta.some((item) => item.key === META_KEYS.installedAt);
      return { empty: categories.length === 0 && priorities.length === 0, installed };
    },
  );

  if (!needsSeed.empty && needsSeed.installed) return false;

  await runTransaction(
    db,
    [STORES.categories, STORES.priorities, STORES.meta],
    'readwrite',
    async (stores) => {
      const [categories, priorities, meta] = await Promise.all([
        readAll(stores[STORES.categories]),
        readAll(stores[STORES.priorities]),
        readAll(stores[STORES.meta]),
      ]);
      if (categories.length === 0) {
        for (const name of DEFAULT_CATEGORIES) {
          await putCatalogItem(stores, 'categories', {
            id: newId('cat'),
            name,
            active: true,
            createdAt: nowIso(),
          });
        }
      }
      if (priorities.length === 0) {
        for (const priority of DEFAULT_PRIORITIES) {
          await putCatalogItem(stores, 'priorities', {
            id: newId('pri'),
            ...priority,
            active: true,
            createdAt: nowIso(),
          });
        }
      }
      if (!meta.some((item) => item.key === META_KEYS.installedAt)) {
        await setMetaValue(stores, META_KEYS.installedAt, nowIso());
      }
      await setMetaValue(stores, META_KEYS.schemaVersion, 1);
    },
  );
  return true;
}
