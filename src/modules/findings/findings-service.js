/**
 * Servicio de hallazgos: validación, correlativos, CRUD, panel e informes.
 * Toda la persistencia ocurre en IndexedDB, en el dispositivo del usuario.
 */

import { LIMITS, META_KEYS } from '../../core/config.js';
import { NotFoundError, ValidationError } from '../../core/errors.js';
import { formatFindingCode, newId } from '../../core/ids.js';
import { validateFindingInput } from '../../core/validators.js';
import { CATALOG_STORES, runTransaction, STORES } from '../../persistence/db.js';
import { loadCatalogs } from '../../persistence/repositories/catalogs-repository.js';
import {
  allFindings,
  countFindings,
  findFinding,
  putFinding,
  removeFinding,
} from '../../persistence/repositories/findings-repository.js';
import {
  allPhotos,
  countPhotos,
  removePhotosForFinding,
} from '../../persistence/repositories/photos-repository.js';
import { takeNextSequence } from '../../persistence/repositories/meta-repository.js';
import { filterFindings } from './findings-filters.js';
import { buildPriorityMatrix, computeDashboard } from './findings-metrics.js';
import { getStatus } from './statuses.js';

function storeList(...names) {
  return [...new Set(names.flat())];
}

function decorate(finding, catalogs, photoStats) {
  const plant = catalogs.plants.find((item) => item.id === finding.plantId);
  const area = catalogs.areas.find((item) => item.id === finding.areaId);
  const category = catalogs.categories.find((item) => item.id === finding.categoryId);
  const priority = catalogs.priorities.find((item) => item.id === finding.priorityId);
  const responsible = catalogs.responsibles.find((item) => item.id === finding.responsibleId);
  const status = getStatus(finding.status);
  const photos = photoStats.get(finding.id) || { count: 0, primaryPhotoId: null };

  const decorated = {
    ...finding,
    plantName: plant?.name || '',
    areaName: area?.name || '',
    categoryName: category?.name || '',
    priorityName: priority?.name || '',
    priorityLevel: Number(priority?.level) || 9,
    priorityColor: priority?.color || '#64748b',
    responsibleName: responsible?.name || '',
    responsibleRole: responsible?.role || '',
    statusLabel: status.label,
    statusColor: status.color,
    statusTerminal: status.terminal,
    photoCount: photos.count,
    primaryPhotoId: photos.primaryPhotoId,
  };
  decorated.searchText = [
    decorated.code,
    decorated.description,
    decorated.observations,
    decorated.sector,
    decorated.location,
    decorated.plantName,
    decorated.areaName,
    decorated.categoryName,
    decorated.priorityName,
    decorated.responsibleName,
    decorated.statusLabel,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('es');
  return decorated;
}

function photoStatsFrom(photos) {
  const stats = new Map();
  const ordered = [...photos].sort((a, b) => {
    if (Boolean(b.isPrimary) !== Boolean(a.isPrimary)) return Number(b.isPrimary) - Number(a.isPrimary);
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
  for (const photo of ordered) {
    const current = stats.get(photo.findingId) || { count: 0, primaryPhotoId: null };
    current.count += 1;
    if (!current.primaryPhotoId) current.primaryPhotoId = photo.id;
    stats.set(photo.findingId, current);
  }
  return stats;
}

async function snapshot(stores) {
  const [findings, photos, catalogs] = await Promise.all([
    allFindings(stores),
    allPhotos(stores),
    loadCatalogs(stores),
  ]);
  return { findings, photos, catalogs };
}

function decorateAll(snapshotData) {
  const photoStats = photoStatsFrom(snapshotData.photos);
  return snapshotData.findings.map((finding) => decorate(finding, snapshotData.catalogs, photoStats));
}

function assertReferences(catalogs, data) {
  const fields = {};

  const plant = catalogs.plants.find((item) => item.id === data.plantId);
  if (!plant) fields.plantId = 'La planta seleccionada no existe en los catálogos.';

  if (data.areaId) {
    const area = catalogs.areas.find((item) => item.id === data.areaId);
    if (!area) fields.areaId = 'El área seleccionada no existe.';
    else if (area.plantId !== data.plantId) fields.areaId = 'El área no pertenece a la planta indicada.';
  }
  if (!catalogs.categories.some((item) => item.id === data.categoryId)) {
    fields.categoryId = 'La categoría seleccionada no existe.';
  }
  if (!catalogs.priorities.some((item) => item.id === data.priorityId)) {
    fields.priorityId = 'La prioridad seleccionada no existe.';
  }
  if (data.responsibleId && !catalogs.responsibles.some((item) => item.id === data.responsibleId)) {
    fields.responsibleId = 'El responsable seleccionado no existe.';
  }
  if (Object.keys(fields).length > 0) {
    throw new ValidationError('Revisa la ubicación y clasificación del hallazgo.', fields);
  }
}

/**
 * @param {{ db: IDBDatabase }} deps
 */
export function createFindingsService({ db }) {
  const readStores = () => storeList(STORES.findings, STORES.photos, CATALOG_STORES);
  const writeStores = () => storeList(STORES.findings, STORES.meta, CATALOG_STORES);

  function list(filters = {}) {
    return runTransaction(db, readStores(), 'readonly', async (stores) => {
      const data = await snapshot(stores);
      return filterFindings(decorateAll(data), filters);
    });
  }

  function get(id) {
    return runTransaction(db, readStores(), 'readonly', async (stores) => {
      const data = await snapshot(stores);
      const finding = data.findings.find((item) => item.id === id);
      if (!finding) throw new NotFoundError('El hallazgo no existe o fue eliminado.');
      const photos = data.photos
        .filter((photo) => photo.findingId === id)
        .sort((a, b) => {
          if (Boolean(b.isPrimary) !== Boolean(a.isPrimary)) {
            return Number(b.isPrimary) - Number(a.isPrimary);
          }
          return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
        });
      return { ...decorate(finding, data.catalogs, photoStatsFrom(data.photos)), photos };
    });
  }

  async function create(input) {
    const data = validateFindingInput(input);
    return runTransaction(db, writeStores(), 'readwrite', async (stores) => {
      const catalogs = await loadCatalogs(stores);
      assertReferences(catalogs, data);
      const total = await countFindings(stores);
      if (total >= LIMITS.maxFindings) {
        throw new ValidationError(
          `Se alcanzó el máximo de ${LIMITS.maxFindings} hallazgos en este dispositivo. Exporta un respaldo y depura registros antiguos.`,
          { form: 'Capacidad de almacenamiento alcanzada.' },
        );
      }
      const sequence = await takeNextSequence(stores, META_KEYS.findingSequence);
      const now = new Date().toISOString();
      const finding = {
        id: newId('fnd'),
        code: formatFindingCode(sequence),
        occurredAt: data.occurredAt,
        plantId: data.plantId,
        areaId: data.areaId || null,
        sector: data.sector || '',
        location: data.location || '',
        categoryId: data.categoryId,
        priorityId: data.priorityId,
        responsibleId: data.responsibleId || null,
        description: data.description,
        observations: data.observations || '',
        status: data.status,
        createdAt: now,
        updatedAt: now,
        closedAt: data.status === 'cerrado' ? now : null,
      };
      await putFinding(stores, finding);
      return finding;
    });
  }

  async function update(id, input) {
    const changes = validateFindingInput(input, { partial: true });
    return runTransaction(db, writeStores(), 'readwrite', async (stores) => {
      const current = await findFinding(stores, id);
      if (!current) throw new NotFoundError('El hallazgo no existe o fue eliminado.');
      const merged = validateFindingInput({ ...current, ...changes });
      const catalogs = await loadCatalogs(stores);
      assertReferences(catalogs, merged);
      const now = new Date().toISOString();
      const updated = {
        ...current,
        ...merged,
        id: current.id,
        code: current.code,
        createdAt: current.createdAt,
        updatedAt: now,
        closedAt: merged.status === 'cerrado' ? current.closedAt || now : null,
      };
      await putFinding(stores, updated);
      return updated;
    });
  }

  function setStatus(id, status) {
    return update(id, { status });
  }

  function remove(id) {
    return runTransaction(
      db,
      storeList(STORES.findings, STORES.photos, STORES.photoData),
      'readwrite',
      async (stores) => {
        const current = await findFinding(stores, id);
        if (!current) throw new NotFoundError('El hallazgo no existe o fue eliminado.');
        await removePhotosForFinding(stores, id);
        await removeFinding(stores, id);
        return { id, code: current.code };
      },
    );
  }

  async function dashboard() {
    return runTransaction(db, readStores(), 'readonly', async (stores) => {
      const data = await snapshot(stores);
      const decorated = decorateAll(data);
      const sorted = filterFindings(decorated, {});
      return {
        metrics: computeDashboard(decorated, { photosTotal: data.photos.length }),
        recent: sorted.slice(0, 6),
        catalogs: data.catalogs,
      };
    });
  }

  async function matrix() {
    return runTransaction(db, readStores(), 'readonly', async (stores) => {
      const data = await snapshot(stores);
      const decorated = decorateAll(data);
      const priorities = [...data.catalogs.priorities].sort(
        (a, b) => Number(a.level) - Number(b.level) || String(a.name).localeCompare(String(b.name), 'es'),
      );
      return buildPriorityMatrix(decorated, data.catalogs.plants, priorities);
    });
  }

  function stats() {
    return runTransaction(
      db,
      storeList(STORES.findings, STORES.photos, CATALOG_STORES),
      'readonly',
      async (stores) => {
        const catalogs = await loadCatalogs(stores);
        return {
          findings: await countFindings(stores),
          photos: await countPhotos(stores),
          catalogs: Object.values(catalogs).reduce((sum, items) => sum + items.length, 0),
        };
      },
    );
  }

  return { list, get, create, update, setStatus, remove, dashboard, matrix, stats };
}

