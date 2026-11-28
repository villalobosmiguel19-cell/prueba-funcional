/** Lógica de negocio de los catálogos editables. */

import { compareText } from '../../core/format.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors.js';
import { newId } from '../../core/ids.js';
import {
  validateAreaInput,
  validateCatalogName,
  validatePriorityInput,
  validateResponsibleInput,
} from '../../core/validators.js';
import { CATALOG_STORES, runTransaction, STORES } from '../../persistence/db.js';
import { readAll } from '../../persistence/idb-helpers.js';
import {
  catalogItem,
  catalogList,
  loadCatalogs,
  putCatalogItem,
  removeCatalogItem,
  storeNameFor,
} from '../../persistence/repositories/catalogs-repository.js';

const KIND_LABELS = {
  plants: 'planta',
  areas: 'área',
  categories: 'categoría',
  responsibles: 'responsable',
  priorities: 'prioridad',
};

const KIND_ARTICLES = {
  plants: 'la planta',
  areas: 'el área',
  categories: 'la categoría',
  responsibles: 'el responsable',
  priorities: 'la prioridad',
};

/** Une nombres de almacén sin duplicados (IDB rechaza repetidos). */
function storeList(...names) {
  return [...new Set(names.flat())];
}

function sortItems(items) {
  return [...items].sort((a, b) => compareText(a.name, b.name));
}

function sortPriorities(items) {
  return [...items].sort((a, b) => Number(a.level) - Number(b.level) || compareText(a.name, b.name));
}

function withAreas(plants, areas) {
  const grouped = new Map();
  for (const area of areas) {
    if (!grouped.has(area.plantId)) grouped.set(area.plantId, []);
    grouped.get(area.plantId).push(area);
  }
  return plants.map((plant) => ({ ...plant, areas: sortItems(grouped.get(plant.id) || []) }));
}

function countUsage(findings, kind, id) {
  const field = {
    plants: 'plantId',
    areas: 'areaId',
    categories: 'categoryId',
    responsibles: 'responsibleId',
    priorities: 'priorityId',
  }[kind];
  if (!field) return 0;
  return findings.filter((finding) => finding[field] === id).length;
}

function assertUniqueName(items, name, kind, ignoreId = null) {
  const normalized = name.toLocaleLowerCase('es');
  const duplicate = items.find(
    (item) => item.id !== ignoreId && String(item.name).toLocaleLowerCase('es') === normalized,
  );
  if (duplicate) throw new ConflictError(`Ya existe ${KIND_ARTICLES[kind]} «${name}».`);
}

function normalizeInput(kind, input) {
  switch (kind) {
    case 'plants':
    case 'categories':
      return validateCatalogName(input);
    case 'areas':
      return validateAreaInput(input);
    case 'responsibles':
      return validateResponsibleInput(input);
    case 'priorities':
      return validatePriorityInput(input);
    default:
      throw new ValidationError('Tipo de catálogo no reconocido.', {
        kind: 'Tipo de catálogo no reconocido.',
      });
  }
}

function newRecord(kind, data) {
  const timestamp = new Date().toISOString();
  const base = {
    id: newId(kind.slice(0, 3)),
    active: data.active,
    name: data.name,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  if (kind === 'areas') return { ...base, plantId: data.plantId };
  if (kind === 'responsibles') return { ...base, role: data.role };
  if (kind === 'priorities') return { ...base, level: data.level, color: data.color };
  return base;
}

/**
 * @param {{ db: IDBDatabase }} deps
 */
export function createCatalogsService({ db }) {
  async function list() {
    return runTransaction(
      db,
      storeList(CATALOG_STORES, STORES.findings),
      'readonly',
      async (stores) => {
        const [catalogs, findings] = await Promise.all([
          loadCatalogs(stores),
          readAll(stores[STORES.findings]),
        ]);
        const decorate = (kind, items) =>
          items.map((item) => ({ ...item, usageCount: countUsage(findings, kind, item.id) }));
        return {
          plants: withAreas(sortItems(decorate('plants', catalogs.plants)), catalogs.areas),
          areas: sortItems(decorate('areas', catalogs.areas)),
          categories: sortItems(decorate('categories', catalogs.categories)),
          responsibles: sortItems(decorate('responsibles', catalogs.responsibles)),
          priorities: sortPriorities(decorate('priorities', catalogs.priorities)),
        };
      },
    );
  }

  function get(kind, id) {
    return runTransaction(db, [storeNameFor(kind)], 'readonly', (stores) =>
      catalogItem(stores, kind, id),
    );
  }

  async function create(kind, input) {
    const data = normalizeInput(kind, input);
    return runTransaction(
      db,
      storeList(storeNameFor(kind), kind === 'areas' ? STORES.plants : []),
      'readwrite',
      async (stores) => {
        const items = await catalogList(stores, kind);
        if (kind === 'areas') {
          const plant = await catalogItem(stores, 'plants', data.plantId);
          if (!plant) {
            throw new ValidationError('Revisa los datos del área.', {
              plantId: 'La planta seleccionada no existe.',
            });
          }
          const repeated = items.find(
            (item) =>
              item.plantId === data.plantId &&
              String(item.name).toLocaleLowerCase('es') === data.name.toLocaleLowerCase('es'),
          );
          if (repeated) throw new ConflictError(`Esa planta ya tiene un área «${data.name}».`);
        } else {
          assertUniqueName(items, data.name, kind);
        }
        const record = newRecord(kind, data);
        await putCatalogItem(stores, kind, record);
        return record;
      },
    );
  }

  async function update(kind, id, input) {
    return runTransaction(db, [storeNameFor(kind)], 'readwrite', async (stores) => {
      const current = await catalogItem(stores, kind, id);
      if (!current) throw new NotFoundError(`No existe ${KIND_ARTICLES[kind]} que intentas editar.`);
      const data = normalizeInput(kind, { ...current, ...input });
      if (kind === 'areas') data.plantId = current.plantId;
      const items = await catalogList(stores, kind);
      if (kind === 'areas') {
        const normalized = data.name.toLocaleLowerCase('es');
        const repeated = items.find(
          (item) =>
            item.id !== id &&
            item.plantId === data.plantId &&
            String(item.name).toLocaleLowerCase('es') === normalized,
        );
        if (repeated) throw new ConflictError(`Esa planta ya tiene un área «${data.name}».`);
      } else {
        assertUniqueName(items, data.name, kind, id);
      }
      const updated = {
        ...current,
        ...data,
        id: current.id,
        createdAt: current.createdAt,
        updatedAt: new Date().toISOString(),
      };
      if (kind === 'areas') updated.plantId = current.plantId;
      await putCatalogItem(stores, kind, updated);
      return updated;
    });
  }

  function remove(kind, id) {
    return runTransaction(
      db,
      storeList(storeNameFor(kind), CATALOG_STORES, STORES.findings),
      'readwrite',
      async (stores) => {
        const current = await catalogItem(stores, kind, id);
        if (!current) {
          throw new NotFoundError(`No existe ${KIND_ARTICLES[kind]} que intentas eliminar.`);
        }
        const findings = await readAll(stores[STORES.findings]);
        const used = countUsage(findings, kind, id);
        if (used > 0) {
          throw new ConflictError(
            `No se puede eliminar ${KIND_ARTICLES[kind]} «${current.name}»: tiene ${used} hallazgo(s) asociado(s). Desactívala en su lugar.`,
          );
        }
        if (kind === 'plants') {
          const areas = await catalogList(stores, 'areas');
          const linked = areas.filter((area) => area.plantId === id).length;
          if (linked > 0) {
            throw new ConflictError(
              `No se puede eliminar ${KIND_ARTICLES[kind]} «${current.name}»: tiene ${linked} área(s) asociada(s).`,
            );
          }
        }
        await removeCatalogItem(stores, kind, id);
        return { removed: true, kind, id };
      },
    );
  }

  return { list, get, create, update, remove, labels: KIND_LABELS };
}

