# Arquitectura

Aplicación estática de una sola página, sin build step y sin backend. Todo el
estado persistente vive en IndexedDB; el estado de navegación vive en el hash de
la URL.

## Objetivos y no objetivos

**Objetivos**

- Registrar hallazgos de infraestructura desde un teléfono, incluso sin señal.
- Guardar fotografías comprimidas sin depender de un servidor.
- Mantener una copia portable (JSON) y una planilla operativa (CSV).
- Publicarse como archivos estáticos en GitHub Pages o cualquier hosting simple.

**No objetivos (v1.0.0)**

- Multiusuario, autenticación o sincronización entre dispositivos.
- Mapas, geolocalización, firmas o reportes PDF.
- Edición colaborativa en tiempo real.

## Capas

```text
┌───────────────────────────────────────────────────────────┐
│ UI (src/ui)                                               │
│  app.js · router hash · tema · instalación · SW           │
│  views/*: panel, listado, formulario, detalle, catálogos, │
│           respaldo, ayuda                                 │
│  components.js · dom.js · form-fields.js                  │
│  photo-processing.js (canvas)                             │
└───────────────▲───────────────────────────────────────────┘
                │ ctx: servicios + navegación + avisos
┌───────────────┴───────────────────────────────────────────┐
│ Dominio (src/modules)                                     │
│  catalogs-service · defaults                              │
│  findings-service · findings-filters · findings-metrics   │
│  statuses · photos-service                                │
│  reportes: backup-service · backup-format · csv           │
└───────────────▲───────────────────────────────────────────┘
                │ repositorios + transacciones
┌───────────────┴───────────────────────────────────────────┐
│ Persistencia (src/persistence)                            │
│  db.js (apertura, esquema, runTransaction)                │
│  idb-helpers.js · repositories/*                          │
└───────────────────────────────────────────────────────────┘
```

Reglas de dependencia:

- `core` no importa UI ni persistencia (solo `validators` importa los estados).
- `modules` puede importar `core` y `persistence`; nunca `ui`.
- `ui` puede importar todo lo anterior; nunca toca IndexedDB directamente.
- Las vistas reciben un objeto `ctx` y no importan servicios concretos.

## Arranque

1. `src/ui/app.js` aplica el tema y configura red/instalación.
2. `openDatabase()` abre `prueba-funcional` (versión 1) y crea almacenes e índices.
3. `ensureInitialData(db)` siembra categorías y prioridades genéricas una vez.
4. Se crean los servicios (`catalogs`, `findings`, `photos`, `backups`).
5. `renderRoute()` resuelve la vista según `location.hash`.
6. Se registra `service-worker.js`.

Si el almacenamiento falla, se muestra un panel de error con instrucciones y un
botón para reintentar.

## Router

Rutas por hash, con query opcional:

| Hash | Vista |
| --- | --- |
| `#/panel` | Panel |
| `#/hallazgos?q=...&status=...` | Listado con filtros |
| `#/hallazgos/nuevo` | Alta |
| `#/hallazgos/:id` | Detalle |
| `#/hallazgos/:id/editar` | Edición |
| `#/catalogos` | Catálogos |
| `#/respaldo` | Respaldo/exportación |
| `#/ayuda` | Ayuda |

Ventajas: no requiere reescritura del servidor y funciona en subdirectorios de
GitHub Pages. Los filtros se guardan con `history.replaceState` para no perder el
foco del buscador.

Cada vista registra limpieza (`ctx.onCleanup`) para revocar URLs de objeto y
temporizadores antes de renderizar la siguiente.

## Modelo de datos

Esquema IndexedDB `prueba-funcional` v1.

| Almacén | Clave | Índices | Contenido |
| --- | --- | --- | --- |
| `findings` | `id` | `status`, `priorityId`, `plantId`, `occurredAt` | Hallazgo |
| `photos` | `id` | `findingId`, `createdAt` | Metadatos de foto |
| `photoData` | `id` | — | `blob`, `thumbBlob` |
| `plants` | `id` | — | Nombre, activo |
| `areas` | `id` | `plantId` | Nombre, activo, planta |
| `categories` | `id` | — | Nombre, activo |
| `responsibles` | `id` | — | Nombre, cargo, activo |
| `priorities` | `id` | `level` | Nombre, nivel 1–9, color, activo |
| `meta` | `key` | — | Secuencia, instalación, esquema |

### Hallazgo

```js
{
  id: 'fnd_<uuid>',
  code: 'H-000001',                // correlativo legible
  occurredAt: '2026-11-27T09:30',  // fecha local sin zona
  plantId, areaId|null, sector, location,
  categoryId, priorityId, responsibleId|null,
  description, observations,
  status: 'abierto' | 'en_revision' | 'en_proceso' | 'cerrado' | 'anulado',
  createdAt, updatedAt, closedAt|null
}
```

Al decorar un hallazgo se agregan nombres de catálogo, color y nivel de
prioridad, etiqueta/color de estado, conteo de fotos, foto principal y un
`searchText` normalizado. El listado nunca carga los Blob: solo metadatos.

### Correlativo

`findings.create` toma `findingSequence` del almacén `meta` dentro de la misma
transacción de escritura, incrementa y formatea `H-000001`. Si la creación falla,
la transacción se aborta y el número no se consume. Al importar un respaldo se
recalcula el máximo desde los códigos existentes.

### Estados

Lista fija en `modules/findings/statuses.js` (no editable) para que métricas,
filtros y CSV mantengan significado estable. `cerrado` y `anulado` son terminales;
al cerrar se registra `closedAt`, y al reabrir se limpia.

## Lógica de dominio

- **Validaciones** (`core/validators.js`): textos, largos, fechas locales
  reales (rechaza 31/02), referencias de catálogo, nivel/color de prioridad.
  Errores con detalle por campo (`ValidationError.fields`).
- **Filtros** (`findings-filters.js`): funciones puras; búsqueda por tokens con
  `fold()` (minúsculas y sin tildes), filtros por ID, estado y rango de fechas
  inclusive; orden por fecha descendente y código.
- **Métricas** (`findings-metrics.js`): panel (estado, prioridad, planta,
  categoría, tasa de cierre, tiempo medio) y matriz planta × prioridad.
- **Catálogos** (`catalogs-service.js`): nombres únicos sin distinguir
  mayúsculas, áreas por planta, borrado bloqueado si hay hallazgos o áreas,
  desactivación en lugar de borrado.
- **Fotos** (`photos-service.js`): metadatos y blobs separados, máximo por
  hallazgo, promoción automática de la siguiente foto al eliminar la principal.

## Fotografías

`src/ui/photo-processing.js`:

1. Valida tipo de imagen y tamaño de entrada (12 MB).
2. Decodifica respetando la orientación EXIF (`createImageBitmap` con
   `imageOrientation: 'from-image'`, fallback a `<img>`).
3. Escala a un lado máximo de 1600 px y recomprime a JPEG (`quality 0.72`).
4. Si aún supera 4 MB, reintenta a 1200 px y calidad 0.55.
5. Genera miniatura de 320 px (JPEG 0.6).
6. Devuelve `{ name, type, width, height, blob, thumbBlob }`.

La galería pide solo la miniatura (`photos.getThumbnail`), y el visor carga el
Blob completo bajo demanda. Las URLs de objeto se revocan al cerrar el visor o
cambiar de vista.

## Respaldo y CSV

### Respaldo (`modules/reportes`)

```json
{
  "format": "prueba-funcional-backup",
  "version": 1,
  "exportedAt": "2026-11-27T12:00:00.000Z",
  "appVersion": "1.0.0",
  "data": {
    "findings": [],
    "catalogs": { "plants": [], "areas": [], "categories": [], "responsibles": [], "priorities": [] },
    "photos": [
      { "id": "pho_...", "findingId": "fnd_...", "type": "image/jpeg", "size": 1234, "isPrimary": true,
        "dataBase64": "...", "thumbBase64": "..." }
    ]
  }
}
```

- `buildBackupPayload` convierte Blob → base64 por bloques.
- `validateBackupPayload` comprueba formato, versión, referencias, IDs, fechas,
  base64 válido, tamaño declarado vs. real, cantidad de fotos y una única foto
  principal por hallazgo.
- `importBackupText` valida todo, prepara los registros y reemplaza los datos en
  **una sola transacción**; si algo falla, no se modifica nada.
- La importación no confía en los archivos: nunca ejecuta HTML ni evalúa datos.

### CSV (`modules/reportes/csv.js`)

- BOM UTF-8 y `;` para Excel en español.
- Comillas escapadas y saltos de línea normalizados.
- Neutralización de fórmulas (`= + - @`, tab, CR) con apóstrofo.
- Fechas locales `YYYY-MM-DD HH:mm`.

## PWA y caché

- `manifest.webmanifest` con `start_url: "./"`, `scope: "./"` e iconos
  `any` + `maskable`.
- `service-worker.js` precachea el shell y todos los módulos.
- Navegación: red primero y respaldo en `index.html` cacheado.
- Recursos: caché primero con revalidación en segundo plano.
- `CACHE_VERSION` debe subirse al cambiar el shell para renovar de forma atómica.
- El registro se omite en `file://` y en navegadores sin soporte.

## Seguridad y accesibilidad

- Todo el texto del usuario se inserta con `textContent`; solo los iconos usan
  `innerHTML` con marcado estático propio.
- La app no usa `eval`, `Function`, `document.write` ni carga scripts remotos.
- No hay peticiones de red salvo el propio shell (verificable en DevTools).
- Formularios con `<label>`, `aria-invalid`, mensajes `role="alert"`, foco al
  primer error, `dialog` nativo, `aria-live` en avisos, enlace «Saltar al
  contenido» y foco visible.
- Compatibilidad con `prefers-reduced-motion`.

## Rendimiento

- Listados paginados a 40 tarjetas; los Blob se leen solo al abrir el detalle.
- Índices para filtrar fotos por hallazgo y ordenar por fecha.
- Transacciones cortas y una transacción por operación de escritura.
- Procesamiento de fotos secuencial para no saturar la memoria del teléfono.
- `navigator.storage.estimate()` visible en Respaldo para detectar presión de
  cuota.

## Puntos de extensión previstos

- Añadir campos al hallazgo: `validators`, `findings-service`, formulario,
  detalle y CSV.
- Nuevos estados: `statuses.js` (impacta métricas y filtros automáticamente).
- Reportes PDF: módulo en `modules/reportes` + botón en Respaldo.
- Sincronización: reemplazar la capa de servicios por una que combine IndexedDB
  con una API, manteniendo las vistas.
