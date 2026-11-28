# Estado de tareas

Actualizado: 2026-11-27 · Versión 1.0.0

## Completado

### Núcleo y datos

- [x] Configuración central (límites, prioridades y categorías iniciales).
- [x] Errores de dominio y mensajes en español.
- [x] Utilidades de fecha, bytes, texto y comparación.
- [x] IDs con prefijo y correlativo `H-000001`.
- [x] Validaciones puras (fechas reales, referencias, prioridades).
- [x] Esquema IndexedDB v1 con índices y transacciones atómicas.
- [x] Repositorios de hallazgos, fotos, catálogos y metadatos.
- [x] Siembra inicial de categorías y prioridades.

### Dominio

- [x] Servicio de catálogos con unicidad, áreas por planta y bloqueo de borrado.
- [x] Servicio de hallazgos (CRUD, correlativo, panel, matriz, estadísticas).
- [x] Servicio de fotos (metadatos/binarios, principal, límite, miniaturas).
- [x] Filtros y orden con búsqueda sin tildes y fechas validadas.
- [x] Métricas del panel y matriz planta × prioridad.
- [x] Respaldo JSON versionado, validación completa e importación atómica.
- [x] Exportación CSV con BOM, `;` y neutralización de fórmulas.

### Interfaz

- [x] Shell HTML accesible, header, pestañas, pie y avisos.
- [x] Estilos móvil primero, tema oscuro/claro y estados vacíos.
- [x] Router por hash con títulos y pestaña activa.
- [x] Panel con indicadores, barras y accesos rápidos.
- [x] Listado con filtros, chips, paginación y exportación CSV.
- [x] Formulario de alta/edición con validación por campo.
- [x] Selector de fotos con compresión, miniaturas y contador.
- [x] Detalle con ficha, galería, visor, foto principal y cambio de estado.
- [x] Catálogos con formularios modales, activación y borrado protegido.
- [x] Respaldo con vista previa, importación, exportación y borrado doble.
- [x] Ayuda con instalación, privacidad, límites y preguntas frecuentes.
- [x] Tema persistente, botón de instalación y banner offline.
- [x] Manejo de errores de arranque y de vista.

### PWA y despliegue

- [x] Manifest con `start_url`/`scope` relativos, iconos any y maskable.
- [x] Iconos PNG/SVG generados sin dependencias.
- [x] Service worker con precache, navegación red-primero y revalidación.
- [x] Servidor local con MIME, no-cache y direcciones de red.
- [x] `.nojekyll` y workflow de GitHub Pages con pruebas.
- [x] `.gitignore` para dependencias y respaldos.
- [x] Repositorio público `villalobosmiguel19-cell/prueba-funcional` con Pages
      activo en modo *GitHub Actions* y sitio en
      https://villalobosmiguel19-cell.github.io/prueba-funcional/.

### Documentación

- [x] README con inicio rápido, despliegue y solución de problemas.
- [x] ARCHITECTURE, DECISIONS, TESTING, CHANGELOG, ROADMAP y TASKS.

### Verificación

- [x] `npm test`: 36/36 pruebas correctas.
- [x] `node --check` sobre app, servicios críticos y service worker; imports de
      los 43 módulos validados.
- [x] Humo en Chrome headless: catálogos, alta con foto, edición, estado,
      búsqueda y panel sin errores de consola.
- [x] Capturas a 1280 px y 390 px; ajuste de pestañas en móvil.
- [x] Workflow de Pages: jobs de pruebas y despliegue en `success`.
- [x] Flujo E2E completo repetido contra la URL pública, sin excepciones.
- [x] Recursos publicados con HTTP 200 y MIME correcto (HTML, manifest, service
      worker, icono PNG y CSS).

## Pendiente de verificación manual

- [ ] Instalación real en Android (Chrome) e iPhone (Safari).
- [ ] Ciclo completo offline: modo avión, cierre, reapertura y alta de hallazgo.
- [ ] Exportar → borrar → importar un respaldo con varias fotos.
- [ ] Abrir el CSV en Excel/Google Sheets en español.
- [ ] Revisión de accesibilidad con lector de pantalla y teclado en móvil.
- [ ] Prueba de cuota: llenar almacenamiento y comprobar el mensaje.
- [ ] Rotar `CACHE_VERSION` y confirmar la actualización en un dispositivo con la
      versión anterior instalada.

## Backlog priorizado

| Prioridad | Tarea | Notas |
| --- | --- | --- |
| Alta | Reporte PDF por hallazgo | Incluye fotos, datos y espacio para firma. |
| Alta | E2E versionadas con Playwright | Cubrir alta con foto, filtros y respaldo. |
| Alta | Recordatorio de respaldo | Aviso tras N días o N hallazgos sin exportar. |
| Media | Historial de estados | Auditoría de cambios y comentarios. |
| Media | Adjuntar documentos PDF | Reutilizar el patrón metadatos + binario. |
| Media | Importación CSV validada | Útil para migrar registros existentes. |
| Media | Búsqueda por rango de fechas de cierre | Hoy filtra por fecha de detección. |
| Baja | Geolocalización opcional | Requiere consentimiento explícito. |
| Baja | QR por planta/área | Prellena el formulario en terreno. |
| Baja | Sincronización corporativa | Necesita API, autenticación y conflictos. |

## Fuera de alcance en esta entrega

- Cambios en la aplicación existente fuera de `prueba-funcional`.
- Publicación en otros hosts o dominios personalizados.
