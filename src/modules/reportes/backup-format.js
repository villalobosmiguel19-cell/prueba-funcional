/**
 * Formato de respaldo completo (JSON con fotografías en base64).
 *
 * Un respaldo contiene catálogos, hallazgos y fotos, y se valida por completo
 * antes de reemplazar nada en el dispositivo. El formato es versionado para
 * poder migrarlo en el futuro.
 */

import { BACKUP_FORMAT, BACKUP_VERSION, LIMITS } from '../../core/config.js';
import { AppError } from '../../core/errors.js';
import { isValidLocalDateTime } from '../../core/validators.js';
import { isStatus } from '../findings/statuses.js';

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const FINDING_CODE = /^H-\d{6,}$/;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const CATALOG_KEYS = ['plants', 'areas', 'categories', 'responsibles', 'priorities'];

export class BackupValidationError extends AppError {
  constructor(errors) {
    super('El respaldo tiene problemas y no se importó.', { code: 'backup_invalid' });
    this.name = 'BackupValidationError';
    this.errors = errors;
  }
}

export function bytesToBase64(bytes) {
  const chunk = 0x8000;
  let binary = '';
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return globalThis.btoa(binary);
}

export function base64ToBytes(value) {
  const binary = globalThis.atob(String(value));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function isValidBase64(value) {
  const text = String(value || '');
  if (!text || text.length % 4 !== 0 || !BASE64.test(text)) return false;
  try {
    globalThis.atob(text);
    return true;
  } catch {
    return false;
  }
}

/** Cantidad de bytes que representa una cadena base64 ya validada. */
export function base64ByteLength(value) {
  const text = String(value || '');
  if (!text) return 0;
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  return (text.length / 4) * 3 - padding;
}

async function blobToBase64(blob) {
  if (!(blob instanceof Blob)) return null;
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}

function pickCatalogItem(item) {
  const base = {
    id: item.id,
    name: item.name,
    active: Boolean(item.active),
    createdAt: item.createdAt || null,
    updatedAt: item.updatedAt || null,
  };
  if (item.plantId) base.plantId = item.plantId;
  if (item.role !== undefined) base.role = item.role;
  if (item.level !== undefined) base.level = Number(item.level);
  if (item.color !== undefined) base.color = item.color;
  return base;
}

/**
 * Construye el objeto de respaldo listo para serializar.
 * `readPhotoData(id)` debe devolver `{ blob, thumbBlob }`.
 */
export async function buildBackupPayload({
  findings,
  catalogs,
  photos,
  readPhotoData,
  appVersion = '0.0.0',
  now = new Date(),
}) {
  const exportedPhotos = [];
  for (const photo of photos || []) {
    const data = await readPhotoData(photo.id);
    if (!data?.blob) continue;
    const entry = {
      id: photo.id,
      findingId: photo.findingId,
      name: photo.name,
      type: photo.type,
      size: Number(photo.size) || data.blob.size,
      width: photo.width ?? null,
      height: photo.height ?? null,
      isPrimary: Boolean(photo.isPrimary),
      createdAt: photo.createdAt || null,
      dataBase64: await blobToBase64(data.blob),
    };
    const thumb = await blobToBase64(data.thumbBlob);
    if (thumb) entry.thumbBase64 = thumb;
    exportedPhotos.push(entry);
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    appVersion,
    exportedAt: now.toISOString(),
    scope: 'local-device',
    data: {
      catalogs: Object.fromEntries(
        CATALOG_KEYS.map((key) => [key, (catalogs?.[key] || []).map(pickCatalogItem)]),
      ),
      findings: (findings || []).map((finding) => ({ ...finding })),
      photos: exportedPhotos,
    },
  };
}

export function backupFileName(now = new Date()) {
  const pad = (number) => String(number).padStart(2, '0');
  return `respaldo-prueba-funcional-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

function validDateLike(value) {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

const LOCAL_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * Valida íntegramente un respaldo antes de importarlo.
 * Devuelve `{ ok, errors, summary }`; nunca modifica datos.
 */
export function validateBackupPayload(payload) {
  const errors = [];
  const summary = {
    findings: 0,
    photos: 0,
    photoBytes: 0,
    plants: 0,
    areas: 0,
    categories: 0,
    responsibles: 0,
    priorities: 0,
    exportedAt: payload?.exportedAt || null,
  };
  const add = (message) => {
    if (errors.length < 60) errors.push(message);
  };

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, errors: ['El archivo no contiene un objeto JSON de respaldo.'], summary };
  }
  if (payload.format !== BACKUP_FORMAT) {
    add('El archivo no es un respaldo de Prueba Funcional.');
  }
  if (Number(payload.version) !== BACKUP_VERSION) {
    add(
      `La versión del respaldo (${payload.version ?? 'desconocida'}) no es compatible con esta aplicación (versión ${BACKUP_VERSION}).`,
    );
  }

  const data = payload.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: [...errors, 'El respaldo no contiene el bloque «data».'], summary };
  }

  const catalogs = data.catalogs;
  if (!catalogs || typeof catalogs !== 'object' || Array.isArray(catalogs)) {
    add('El respaldo no contiene los catálogos.');
  }

  const collections = {};
  const catalogIds = {};
  for (const key of CATALOG_KEYS) {
    const items = catalogs?.[key];
    if (!Array.isArray(items)) {
      add(`Falta la lista de catálogo «${key}».`);
      collections[key] = [];
      catalogIds[key] = new Set();
      continue;
    }
    summary[key] = items.length;
    collections[key] = items;
    const ids = new Set();
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const where = `${key}[${index}]`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        add(`${where}: registro inválido.`);
        continue;
      }
      const id = String(item.id || '');
      if (!SAFE_ID.test(id)) add(`${where}: identificador inválido.`);
      else if (ids.has(id)) add(`${where}: identificador duplicado (${id}).`);
      else ids.add(id);

      const name = typeof item.name === 'string' ? item.name.trim() : '';
      if (name.length < 2 || name.length > 120) {
        add(`${where}: el nombre debe tener entre 2 y 120 caracteres.`);
      }
      if (typeof item.active !== 'boolean') {
        add(`${where}: el campo «active» debe ser verdadero o falso.`);
      }
    }
    catalogIds[key] = ids;
  }

  for (const area of collections.areas) {
    if (!catalogIds.plants.has(String(area?.plantId || ''))) {
      add(`Área «${area?.name || area?.id || '?'}»: la planta indicada no existe en el respaldo.`);
    }
  }
  for (const priority of collections.priorities) {
    const level = Number(priority?.level);
    if (!Number.isInteger(level) || level < 1 || level > 9) {
      add(`Prioridad «${priority?.name || priority?.id || '?'}»: el nivel debe ser un entero entre 1 y 9.`);
    }
    if (!HEX_COLOR.test(String(priority?.color || ''))) {
      add(`Prioridad «${priority?.name || priority?.id || '?'}»: el color debe tener formato #RRGGBB.`);
    }
  }
  for (const responsible of collections.responsibles) {
    if (
      responsible?.role !== undefined &&
      (typeof responsible.role !== 'string' || responsible.role.length > 120)
    ) {
      add(`Responsable «${responsible?.name || responsible?.id || '?'}»: el cargo no es válido.`);
    }
  }

  const findings = Array.isArray(data.findings) ? data.findings : [];
  if (!Array.isArray(data.findings)) add('El respaldo no incluye la lista de hallazgos.');
  summary.findings = findings.length;
  if (findings.length > LIMITS.maxFindings) {
    add(`El respaldo contiene más de ${LIMITS.maxFindings} hallazgos.`);
  }
  const findingIds = new Set();
  const codes = new Set();
  for (let index = 0; index < findings.length; index += 1) {
    const finding = findings[index];
    const where = `Hallazgo #${index + 1}`;
    if (!finding || typeof finding !== 'object' || Array.isArray(finding)) {
      add(`${where}: registro inválido.`);
      continue;
    }
    const id = String(finding.id || '');
    if (!SAFE_ID.test(id)) add(`${where}: identificador inválido.`);
    else if (findingIds.has(id)) add(`${where}: identificador duplicado (${id}).`);
    else findingIds.add(id);

    const code = String(finding.code || '');
    if (!FINDING_CODE.test(code)) add(`${where}: el código debe tener formato H-000001.`);
    else if (codes.has(code)) add(`${where}: código duplicado (${code}).`);
    else codes.add(code);

    if (
      !LOCAL_MINUTE.test(String(finding.occurredAt || '')) ||
      !isValidLocalDateTime(finding.occurredAt)
    ) {
      add(`${where}: fecha y hora inválidas.`);
    }
    if (!catalogIds.plants.has(String(finding.plantId || ''))) add(`${where}: la planta no existe.`);
    if (finding.areaId) {
      if (!catalogIds.areas.has(String(finding.areaId))) add(`${where}: el área no existe.`);
      else {
        const area = collections.areas.find((item) => item.id === finding.areaId);
        if (area && area.plantId !== finding.plantId) add(`${where}: el área no pertenece a la planta.`);
      }
    }
    if (!catalogIds.categories.has(String(finding.categoryId || ''))) {
      add(`${where}: la categoría no existe.`);
    }
    if (!catalogIds.priorities.has(String(finding.priorityId || ''))) {
      add(`${where}: la prioridad no existe.`);
    }
    if (finding.responsibleId && !catalogIds.responsibles.has(String(finding.responsibleId))) {
      add(`${where}: el responsable no existe.`);
    }
    if (!isStatus(finding.status)) {
      add(`${where}: estado desconocido (${finding.status ?? 'vacío'}).`);
    }
    if (typeof finding.description !== 'string' || finding.description.length < LIMITS.descriptionMin) {
      add(`${where}: falta la descripción.`);
    } else if (finding.description.length > LIMITS.descriptionMax) {
      add(`${where}: la descripción es demasiado larga.`);
    }
    for (const [field, max] of [
      ['observations', LIMITS.observationsMax],
      ['sector', LIMITS.sectorMax],
      ['location', LIMITS.locationMax],
    ]) {
      const value = finding[field];
      if (value !== undefined && value !== null && (typeof value !== 'string' || value.length > max)) {
        add(`${where}: el campo «${field}» no es válido.`);
      }
    }
    if (!validDateLike(finding.createdAt) || !validDateLike(finding.updatedAt)) {
      add(`${where}: fechas de auditoría inválidas.`);
    }
    if (finding.closedAt && !validDateLike(finding.closedAt)) {
      add(`${where}: la fecha de cierre no es válida.`);
    }
  }

  const photos = Array.isArray(data.photos) ? data.photos : [];
  if (!Array.isArray(data.photos)) add('El respaldo no incluye la lista de fotografías.');
  summary.photos = photos.length;
  if (photos.length > LIMITS.maxPhotoCount) {
    add(`El respaldo contiene más de ${LIMITS.maxPhotoCount} fotografías.`);
  }
  const photoIds = new Set();
  const primaries = new Map();
  const photosPerFinding = new Map();
  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index];
    const where = `Fotografía #${index + 1}`;
    if (!photo || typeof photo !== 'object' || Array.isArray(photo)) {
      add(`${where}: registro inválido.`);
      continue;
    }
    const id = String(photo.id || '');
    if (!SAFE_ID.test(id)) add(`${where}: identificador inválido.`);
    else if (photoIds.has(id)) add(`${where}: identificador duplicado (${id}).`);
    else photoIds.add(id);

    const findingId = String(photo.findingId || '');
    if (!findingIds.has(findingId)) add(`${where}: el hallazgo asociado no existe.`);
    photosPerFinding.set(findingId, (photosPerFinding.get(findingId) || 0) + 1);

    if (!ALLOWED_IMAGE_TYPES.has(String(photo.type || ''))) {
      add(`${where}: tipo de imagen no permitido (${photo.type || 'vacío'}).`);
    }
    const size = Number(photo.size);
    if (!Number.isInteger(size) || size <= 0 || size > LIMITS.maxPhotoBytes) {
      add(`${where}: tamaño de imagen inválido.`);
    }
    const encoded = String(photo.dataBase64 || '');
    if (!isValidBase64(encoded)) {
      add(`${where}: los datos de la imagen están dañados.`);
    } else if (Number.isInteger(size) && base64ByteLength(encoded) !== size) {
      add(`${where}: el tamaño declarado no coincide con los datos de la imagen.`);
    }
    if (Number.isInteger(size) && size > 0) summary.photoBytes += size;

    if (typeof photo.isPrimary !== 'boolean') {
      add(`${where}: el campo «isPrimary» debe ser verdadero o falso.`);
    } else if (photo.isPrimary) {
      primaries.set(findingId, (primaries.get(findingId) || 0) + 1);
      if (primaries.get(findingId) > 1) {
        add(`${where}: el hallazgo ${findingId} tiene más de una fotografía principal.`);
      }
    }
    if (photo.thumbBase64 && !isValidBase64(String(photo.thumbBase64))) {
      add(`${where}: la miniatura está dañada.`);
    }
    if (photo.createdAt && !validDateLike(photo.createdAt)) {
      add(`${where}: fecha de creación inválida.`);
    }
  }
  for (const [findingId, count] of photosPerFinding.entries()) {
    if (count > LIMITS.maxPhotosPerFinding) {
      add(`El hallazgo ${findingId} tiene más de ${LIMITS.maxPhotosPerFinding} fotografías.`);
    }
  }

  return { ok: errors.length === 0, errors, summary };
}


