# Decisiones de arquitectura (ADR)

Registro breve de las decisiones relevantes y su contexto. Formato: contexto,
decisión y consecuencias.

## ADR-001 — Aplicación estática sin backend

**Contexto:** se necesita registrar hallazgos en terreno, a veces sin señal, sin
infraestructura de servidores ni presupuesto operativo.

**Decisión:** PWA 100 % estática; los datos viven en IndexedDB del navegador.

**Consecuencias:** cero costos de backend y máxima privacidad; no hay
sincronización ni respaldo automático, por lo que el respaldo JSON es crítico.
Cada dispositivo es una copia independiente.

## ADR-002 — Módulos ES nativos, sin build step

**Contexto:** el equipo debe poder auditar y desplegar el código sin herramientas.

**Decisión:** HTML, CSS y JavaScript con `<script type="module">`; sin bundler,
transpilador ni framework.

**Consecuencias:** despliegue = copiar archivos; el navegador debe soportar
módulos ES (todos los actuales). No hay minificación ni tree-shaking, aceptable
para el tamaño del proyecto. Se requiere servidor HTTP (no `file://`).

## ADR-003 — Rutas por hash y rutas relativas

**Contexto:** el destino principal es GitHub Pages, posiblemente en un
subdirectorio (`/repositorio/`), sin control del servidor.

**Decisión:** router por `location.hash` (`#/hallazgos/...`) y todas las rutas de
recursos relativas (`./src/...`).

**Consecuencias:** no se necesitan rewrites ni configuración de 404; el sitio
funciona igual en raíz o subcarpeta. Las URLs no son «bonitas» y el SEO es
irrelevante para una app interna.

## ADR-004 — Fotos comprimidas en el cliente y almacenamiento separado

**Contexto:** las fotos de teléfono pesan varios MB y llenarían la cuota; listar
hallazgos no debe cargar imágenes.

**Decisión:** recomprimir a JPEG (máx. 1600 px, ~72 %) y miniatura de 320 px;
separar metadatos (`photos`) de binarios (`photoData`).

**Consecuencias:** menor uso de disco y memoria; se pierde calidad original y
metadatos EXIF (incluida geolocalización). Las miniaturas se generan también para
evitar leer el Blob completo en la galería.

## ADR-005 — Respaldo JSON versionado con validación previa

**Contexto:** cambiar de teléfono o recuperar datos exige un formato completo y
confiable.

**Decisión:** un único JSON con catálogos, hallazgos y fotos en base64, campo
`format` y `version`; validación exhaustiva y reemplazo atómico en una
transacción.

**Consecuencias:** respaldos grandes (fotos en base64 crecen ~33 %), pero
portables y verificables. Un archivo inválido nunca deja datos a medias. Cambios
de formato requerirán migración y subir `BACKUP_VERSION`.

## ADR-006 — Estados fijos, catálogos editables

**Contexto:** los estados afectan métricas, filtros y reportes; las categorías,
prioridades y responsables varían por operación.

**Decisión:** estados como lista fija en código; el resto como catálogos
editables con activación.

**Consecuencias:** métricas estables y comparables; agregar un estado requiere
cambio de código y revisión de etiquetas. Los catálogos se adaptan sin despliegue.

## ADR-007 — CSV para Excel en español y neutralización de fórmulas

**Contexto:** los reportes se abren en Excel local; los textos pueden empezar con
`=`, `+`, `-` o `@`.

**Decisión:** BOM UTF-8, delimitador `;`, saltos `\r\n` y prefijo `'` en valores
que parezcan fórmulas.

**Consecuencias:** apertura directa en Excel en español y protección básica
contra inyección de fórmulas. El CSV no reemplaza al respaldo JSON.

## ADR-008 — Service worker con precache y revalidación

**Contexto:** se requiere uso offline tras la primera visita y actualizaciones
sin dejar una app a medio actualizar.

**Decisión:** precache del shell completo; navegación red-primero con fallback a
`index.html`; recursos caché-primero con revalidación en segundo plano;
`CACHE_VERSION` manual.

**Consecuencias:** offline inmediato y actualizaciones eventuales. Si se olvida
subir `CACHE_VERSION`, los archivos nuevos igual se revalidan, pero un cambio
incompatible podría mezclar versiones; el versionado es parte del checklist de
despliegue.

## ADR-009 — ID interno + código legible

**Contexto:** las referencias internas deben ser estables aunque se renombren
catálogos; los usuarios necesitan un identificador corto para terreno.

**Decisión:** `id` tipo UUID con prefijo (`fnd_`, `pho_`, `pla_`…) y `code`
correlativo `H-000001` guardado en `meta`, generado en la transacción de alta.

**Consecuencias:** integridad referencial robusta y lectura humana simple. El
correlativo no se reutiliza al eliminar; al importar se recalcula el máximo.

## ADR-010 — Pruebas con `node:test` y `fake-indexeddb`

**Contexto:** se necesita verificar servicios y transacciones sin navegador ni
frameworks pesados.

**Decisión:** pruebas nativas de Node con una base IndexedDB aislada por test.

**Consecuencias:** suite rápida y sin dependencias de UI; no cubre DOM, canvas,
service worker ni instalación PWA, que se validan con checklist manual y pruebas
de humo en navegador.

## ADR-011 — Tema en `localStorage`

**Contexto:** la preferencia visual debe aplicarse antes del primer render y no
requiere persistencia transaccional.

**Decisión:** guardar `prueba-funcional-theme` en `localStorage`, con detección
inicial de `prefers-color-scheme`.

**Consecuencias:** aplicación instantánea del tema sin abrir IndexedDB; la
preferencia no viaja con los datos ni con el respaldo. Si el almacenamiento está
bloqueado, se usa el tema del sistema.

## ADR-012 — Catálogos: desactivar antes que borrar

**Contexto:** borrar una planta o categoría en uso rompería hallazgos históricos.

**Decisión:** bloquear el borrado si existen hallazgos asociados (o áreas, en el
caso de plantas) y ofrecer desactivación; los inactivos no aparecen en formularios
nuevos pero se conservan en filtros y reportes.

**Consecuencias:** historial consistente y menos errores operativos. La interfaz
debe explicar por qué no se puede borrar un registro.

## ADR-013 — DOM seguro y accesible sin framework

**Contexto:** los datos provienen de texto libre y se muestran en un dispositivo
de terreno.

**Decisión:** crear nodos con `textContent`, usar `<dialog>` nativo, etiquetas
asociadas, `aria-invalid`, avisos `aria-live` y foco al primer error; iconos SVG
estáticos.

**Consecuencias:** se evita XSS por construcción y se mantiene una base
accesible. El código de vistas es más verboso que con plantillas JSX.

## ADR-014 — Publicación con GitHub Actions y Pages

**Contexto:** se necesita un despliegue reproducible sin servidores.

**Decisión:** workflow que ejecuta `npm ci && npm test` y publica el artefacto
estático; alternativa documentada con rama principal y `.nojekyll`.

**Consecuencias:** cada push a `main` valida pruebas y publica. El repositorio debe
contener esta carpeta como raíz; publicar la carpeta padre rompería las rutas.

**Estado:** aplicado en `villalobosmiguel19-cell/prueba-funcional` (público),
Pages en modo *GitHub Actions*; sitio en
https://villalobosmiguel19-cell.github.io/prueba-funcional/.
