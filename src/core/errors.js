/** Errores de dominio compartidos por servicios y vistas. */

export class AppError extends Error {
  constructor(message, { code = 'app_error', fields = null } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.fields = fields;
  }
}

/** Error de validación con detalle por campo (clave = nombre del campo). */
export class ValidationError extends AppError {
  constructor(message, fields = {}) {
    super(message, { code: 'validation_error', fields });
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'El registro no existe en este dispositivo.') {
    super(message, { code: 'not_found' });
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message) {
    super(message, { code: 'conflict' });
    this.name = 'ConflictError';
  }
}

/** Convierte cualquier excepción en un mensaje legible en español. */
export function errorMessage(error) {
  if (!error) return 'Ocurrió un error inesperado.';
  if (error instanceof AppError) return error.message;
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'No queda espacio de almacenamiento en este dispositivo. Libera espacio o exporta un respaldo.';
  }
  if (error.message) return error.message;
  return String(error);
}
