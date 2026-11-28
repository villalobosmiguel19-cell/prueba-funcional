/**
 * Estados operacionales de un hallazgo.
 *
 * Es una lista fija (no un catálogo editable) para que las métricas, los
 * filtros y el CSV mantengan un significado estable. Las etiquetas y colores
 * se pueden ajustar aquí sin tocar la lógica.
 */

export const FINDING_STATUSES = Object.freeze([
  {
    code: 'abierto',
    label: 'Abierto',
    color: '#38bdf8',
    description: 'Detectado y pendiente de asignación o inicio.',
    terminal: false,
  },
  {
    code: 'en_revision',
    label: 'En revisión',
    color: '#a78bfa',
    description: 'En evaluación técnica o presupuestaria.',
    terminal: false,
  },
  {
    code: 'en_proceso',
    label: 'En proceso',
    color: '#f59e0b',
    description: 'Con trabajo de corrección en ejecución.',
    terminal: false,
  },
  {
    code: 'cerrado',
    label: 'Cerrado',
    color: '#22c55e',
    description: 'Corregido y verificado en terreno.',
    terminal: true,
  },
  {
    code: 'anulado',
    label: 'Anulado',
    color: '#94a3b8',
    description: 'Descartado por duplicado o error de registro.',
    terminal: true,
  },
]);

export const DEFAULT_STATUS = 'abierto';
export const STATUS_CODES = FINDING_STATUSES.map((status) => status.code);

const STATUS_BY_CODE = new Map(FINDING_STATUSES.map((status) => [status.code, status]));

export function getStatus(code) {
  return STATUS_BY_CODE.get(code) || STATUS_BY_CODE.get(DEFAULT_STATUS);
}

export function isStatus(value) {
  return STATUS_CODES.includes(value);
}

export function isTerminalStatus(code) {
  return Boolean(STATUS_BY_CODE.get(code)?.terminal);
}

/** Estados considerados "en gestión" para los indicadores del panel. */
export function isInProgressStatus(code) {
  return code === 'en_revision' || code === 'en_proceso';
}
