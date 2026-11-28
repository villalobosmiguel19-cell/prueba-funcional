# Historial de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es/1.1.0/) y
versionado semántico.

## [1.0.0] — 2026-11-27

Primera versión funcional completa, local y sin backend.

### Añadido

- Shell PWA en español con router por hash, tema claro/oscuro, aviso de conexión
  y botón de instalación.
- Panel con 8 indicadores, distribución por estado/prioridad/planta, resumen de
  gestión y actividad reciente.
- CRUD de hallazgos con correlativo `H-000001`, validaciones por campo y estados
  operacionales (abierto, en revisión, en proceso, cerrado, anulado).
- Fotografías comprimidas en el dispositivo (1600 px, JPEG 72 %, miniatura de
  320 px), hasta 12 por hallazgo, con foto principal, visor y eliminación.
- Listado con búsqueda sin tildes, filtros por catálogo/estado/fechas, chips de
  filtros activos, paginación local y exportación CSV del resultado filtrado.
- Catálogos de plantas (con áreas anidadas), categorías, prioridades y
  responsables; activación/desactivación y bloqueo de borrado en uso.
- Respaldo JSON completo con fotografías, validación previa, importación atómica,
  vista previa y borrado total con doble confirmación.
- Exportación CSV compatible con Excel en español (BOM, `;`, neutralización de
  fórmulas).
- Service worker con precache del shell, navegación red-primero, caché de
  recursos y limpieza de versiones anteriores.
- Manifest, iconos 192/512/maskable/Apple, favicon SVG y generador de iconos sin
  dependencias.
- Servidor estático local sin dependencias (`npm run serve`) con soporte de red
  local para probar en el teléfono.
- Workflow de GitHub Actions que ejecuta pruebas y publica en GitHub Pages, más
  `.nojekyll` para despliegue por rama.
- Documentación: README, ARCHITECTURE, DECISIONS, TESTING, ROADMAP, TASKS y este
  CHANGELOG.

### Despliegue

- Publicada en GitHub Pages:
  https://villalobosmiguel19-cell.github.io/prueba-funcional/ (repositorio
  público, Pages en modo *GitHub Actions*).
- Workflow de CI/CD validado: pruebas y despliegue en `success`; flujo E2E
  completo repetido contra la URL pública y recursos con HTTP 200.

### Corregido durante el desarrollo

- Validación de fechas de filtro como fechas de calendario reales.
- Búsqueda insensible a mayúsculas y tildes.
- Validación del tamaño real de las fotos al importar respaldos (longitud base64
  vs. bytes declarados).
- Nombres duplicados de catálogo al crear y editar, incluidos áreas por planta.
- Eliminación bloqueada de catálogos en uso y de plantas con áreas.
- Validación del campo de prioridad (nivel entero 1–9 y color `#RRGGBB`).
- Métodos de mutación de catálogos, hallazgos y fotos convertidos a `async`.
- Pruebas de metadatos de fotos y de papelera de catálogos.

### Pruebas

- 36 pruebas automatizadas de la capa de datos (`node --test` +
  `fake-indexeddb`).
- Humo manual en Chrome (escritorio y viewport móvil): catálogos, alta con foto,
  edición, cambio de estado, búsqueda y panel.

### Limitaciones conocidas

- Sin sincronización entre dispositivos ni usuarios.
- El respaldo incluye fotos en base64 y puede ser grande.
- HEIC depende del soporte del navegador.
- No hay reportes PDF ni geolocalización.
