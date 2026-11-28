/**
 * Configuración global de la aplicación.
 *
 * La app es 100% estática: no hay backend ni CDN. Todos los datos viven en el
 * IndexedDB del navegador del teléfono, por lo que estos límites protegen el
 * espacio disponible y la memoria del equipo.
 */

export const APP_NAME = 'Prueba Funcional';
export const APP_SUBTITLE = 'Registro operacional de hallazgos de infraestructura';
export const APP_VERSION = '1.0.0';
export const APP_REPO_SLUG = 'prueba-funcional';

export const DB_NAME = 'prueba-funcional';
export const DB_VERSION = 1;

export const BACKUP_FORMAT = 'prueba-funcional-backup';
export const BACKUP_VERSION = 1;

export const META_KEYS = {
  findingSequence: 'findingSequence',
  theme: 'theme',
  installedAt: 'installedAt',
  schemaVersion: 'schemaVersion',
};

export const LIMITS = {
  maxFindings: 20000,
  maxPhotosPerFinding: 12,
  maxPhotoCount: 50000,
  maxSourcePhotoBytes: 12 * 1024 * 1024,
  maxPhotoBytes: 4 * 1024 * 1024,
  maxBackupChars: 400 * 1024 * 1024,
  photoMaxEdge: 1600,
  thumbnailMaxEdge: 320,
  photoQuality: 0.72,
  descriptionMin: 5,
  descriptionMax: 4000,
  observationsMax: 4000,
  sectorMax: 120,
  locationMax: 200,
  catalogNameMax: 120,
  catalogRoleMax: 120,
};

export const DEFAULT_PRIORITIES = [
  { name: 'Crítica', level: 1, color: '#dc2626' },
  { name: 'Alta', level: 2, color: '#ea580c' },
  { name: 'Media', level: 3, color: '#d97706' },
  { name: 'Baja', level: 4, color: '#16a34a' },
];

export const DEFAULT_CATEGORIES = [
  'Pisos y pavimentos',
  'Muros y tabiques',
  'Techumbres',
  'Puertas y portones',
  'Drenajes',
  'Servicios sanitarios',
  'Estructuras metálicas',
  'Pintura y terminaciones',
  'Instalaciones',
  'Otros',
];
