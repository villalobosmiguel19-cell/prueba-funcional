# Hoja de ruta

Prioridades orientativas. La versión 1.0.0 ya cubre el ciclo completo de registro
local, catálogos, fotografías, búsqueda y respaldo.

## 1.1 — Robustez operativa (corto plazo)

- [ ] Reporte PDF por hallazgo y por planta (con fotos y firmas).
- [ ] Adjuntar documentos livianos (PDF de cotización, acta) con el mismo modelo
      de metadatos + binario.
- [ ] Recordatorio de respaldo: aviso cuando pasen N días sin exportar.
- [ ] Historial de estados por hallazgo (quién, cuándo, comentario).
- [ ] Importación CSV de hallazgos existentes con validación y vista previa.
- [ ] Pruebas E2E versionadas (Playwright) para alta con foto, filtros y respaldo.

## 1.2 — Trabajo en equipo (medio plazo)

- [ ] Exportar/importar respaldos parciales por planta o rango de fechas.
- [ ] Modo supervisor con asignación masiva de responsables.
- [ ] Comentarios y evidencias de cierre con fecha comprometida.
- [ ] Panel de cumplimiento por responsable y tiempo de respuesta.
- [ ] Firma digital simple en el cierre (canvas → PNG).

## 1.3 — Sincronización opcional (largo plazo)

- [ ] Adaptador de sincronización con una API corporativa, manteniendo IndexedDB
      como caché offline.
- [ ] Resolución de conflictos por `updatedAt` y bitácora de cambios.
- [ ] Autenticación y roles (lectura, registro, administración).
- [ ] Cifrado en reposo de fotografías y datos sensibles.
- [ ] Sincronización selectiva por planta para equipos con poca conectividad.

## Ideas sin compromiso

- Geolocalización opcional por hallazgo y mapa de planta.
- Códigos QR por planta/área para abrir el formulario prellenado.
- Plantillas de hallazgos frecuentes.
- Estadísticas históricas y comparación entre períodos.
- Exportación a formatos de mantenimiento (SAP PM, Maximo) según cliente.

## No objetivos

- Convertirse en un CMMS completo con órdenes de trabajo, inventario y compras.
- Edición colaborativa en tiempo real.
- Backend propio administrado por este proyecto sin requisitos de TI del cliente.
