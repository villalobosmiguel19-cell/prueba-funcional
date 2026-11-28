/**
 * Validaciones puras (sin DOM ni IndexedDB) reutilizadas por la interfaz,
 * los servicios y las pruebas.
 */

import { LIMITS } from './config.js';
import { AppError, ValidationError } from './errors.js';
import { STATUS_CODES, DEFAULT_STATUS, isStatus } from '../modules/findings/statuses.js';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function text(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

/** Verifica que una fecha local (sin zona) exista realmente en el calendario. */
export function isValidLocalDateTime(value) {
  const match = LOCAL_DATE_TIME.exec(text(value));
  if (!match) return false;
  const [, year, month, day, hour, minute, second = '0'] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );
  return (
    date.getFullYear() === Number(year) &&
    date.getMonth() === Number(month) - 1 &&
    date.getDate() === Number(day) &&
    date.getHours() === Number(hour) &&
    date.getMinutes() === Number(minute)
  );
}

export function normalizeLocalDateTime(value) {
  const trimmed = text(value);
  const match = LOCAL_DATE_TIME.exec(trimmed);
  if (!match) return '';
  const [, year, month, day, hour, minute] = match;
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function fail(errors) {
  if (Object.keys(errors).length === 0) return;
  throw new ValidationError('Revisa los campos marcados antes de guardar.', errors);
}

/**
 * Normaliza y valida los datos de un hallazgo.
 * @param {object} input
 * @param {{ partial?: boolean }} options
 */
export function validateFindingInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object') {
    throw new ValidationError('No se recibieron datos del hallazgo.', {
      form: 'No se recibieron datos del hallazgo.',
    });
  }
  const errors = {};
  const output = {};
  const read = (key, fallback) => (hasOwn(input, key) ? input[key] : fallback);

  if (!partial || hasOwn(input, 'occurredAt')) {
    const occurredAt = normalizeLocalDateTime(read('occurredAt', ''));
    if (!occurredAt) {
      errors.occurredAt = 'Indica la fecha y hora del hallazgo.';
    } else if (!isValidLocalDateTime(occurredAt)) {
      errors.occurredAt = 'La fecha y hora no son válidas.';
    } else {
      output.occurredAt = occurredAt;
    }
  }

  const validateId = (key, label, required) => {
    if (!partial && !hasOwn(input, key)) {
      if (required) errors[key] = `Selecciona ${label}.`;
      return;
    }
    if (partial && !hasOwn(input, key)) return;
    const value = text(read(key, ''));
    if (!value) {
      if (required) errors[key] = `Selecciona ${label}.`;
      else output[key] = null;
      return;
    }
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(value)) {
      errors[key] = `${label} no es válido.`;
      return;
    }
    output[key] = value;
  };

  validateId('plantId', 'una planta', true);
  validateId('areaId', 'un área', false);
  validateId('categoryId', 'una categoría', true);
  validateId('priorityId', 'una prioridad', true);
  validateId('responsibleId', 'un responsable', false);

  const validateText = (key, { label, max, min = 0, required = false }) => {
    if (!partial && !hasOwn(input, key) && required) {
      errors[key] = `${label} es obligatorio.`;
      return;
    }
    if (partial && !hasOwn(input, key)) return;
    const value = text(read(key, ''));
    if (required && value.length < min) {
      errors[key] = `${label} debe tener al menos ${min} caracteres.`;
      return;
    }
    if (value.length > max) {
      errors[key] = `${label} no puede superar ${max} caracteres.`;
      return;
    }
    output[key] = value;
  };

  validateText('sector', { label: 'El sector', max: LIMITS.sectorMax });
  validateText('location', { label: 'La ubicación', max: LIMITS.locationMax });
  validateText('description', {
    label: 'La descripción',
    min: LIMITS.descriptionMin,
    max: LIMITS.descriptionMax,
    required: true,
  });
  validateText('observations', { label: 'Las observaciones', max: LIMITS.observationsMax });

  if (!partial || hasOwn(input, 'status')) {
    const status = text(read('status', DEFAULT_STATUS)) || DEFAULT_STATUS;
    if (!isStatus(status)) {
      errors.status = `El estado debe ser: ${STATUS_CODES.join(', ')}.`;
    } else {
      output.status = status;
    }
  }

  fail(errors);
  return output;
}

/** Valida el nombre y el estado de un catálogo simple. */
export function validateCatalogName(input, { nameMax = LIMITS.catalogNameMax } = {}) {
  const errors = {};
  const name = text(input?.name);
  if (name.length < 2) errors.name = 'El nombre debe tener al menos 2 caracteres.';
  if (name.length > nameMax) errors.name = `El nombre no puede superar ${nameMax} caracteres.`;
  if (input?.active !== undefined && typeof input.active !== 'boolean') {
    errors.active = 'El estado activo debe ser verdadero o falso.';
  }
  fail(errors);
  return { name, active: input?.active !== false };
}

/** Valida un área: nombre + planta asociada. */
export function validateAreaInput(input) {
  const base = validateCatalogName(input);
  const plantId = text(input?.plantId);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(plantId)) {
    throw new ValidationError('Revisa los datos del área.', {
      plantId: 'Selecciona la planta del área.',
    });
  }
  return { ...base, plantId };
}

/** Valida un responsable (nombre + cargo opcional). */
export function validateResponsibleInput(input) {
  const base = validateCatalogName(input);
  const role = text(input?.role);
  if (role.length > LIMITS.catalogRoleMax) {
    throw new ValidationError('Revisa los datos del responsable.', {
      role: `El cargo no puede superar ${LIMITS.catalogRoleMax} caracteres.`,
    });
  }
  return { ...base, role };
}

/** Valida una prioridad (nombre, nivel 1..9 y color hexadecimal). */
export function validatePriorityInput(input) {
  const base = validateCatalogName(input, { nameMax: 60 });
  const errors = {};
  const level = Number(input?.level);
  if (!Number.isInteger(level) || level < 1 || level > 9) {
    errors.level = 'El nivel debe ser un número entero entre 1 y 9.';
  }
  const color = text(input?.color);
  if (!HEX_COLOR.test(color)) {
    errors.color = 'El color debe tener formato #RRGGBB.';
  }
  fail(errors);
  return { ...base, level, color: color.toLowerCase() };
}

export function assertPhotoFile(file, { maxBytes = LIMITS.maxSourcePhotoBytes } = {}) {
  if (!file) throw new AppError('No se seleccionó ninguna fotografía.');
  if (!String(file.type || '').startsWith('image/')) {
    throw new AppError(`«${file.name || 'archivo'}» no es una imagen compatible.`);
  }
  if (Number(file.size) > maxBytes) {
    throw new AppError(`«${file.name || 'imagen'}» excede el tamaño máximo permitido.`);
  }
}
