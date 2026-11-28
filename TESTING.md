# Pruebas y verificación

## Automatizadas

```bash
npm test          # suite completa (node --test)
npm run check     # sintaxis de app.js, servicios críticos y service worker
npm run verify    # check + test
```

La suite usa `fake-indexeddb` y una base aislada por prueba. Resultado esperado:
**36 pruebas, 36 correctas**.

| Archivo | Pruebas | Qué cubre |
| --- | --- | --- |
| `tests/backup.test.js` | 6 | Exportar/importar con fotos y correlativo, validaciones, atomicidad, borrado total, formato inválido. |
| `tests/catalogs.test.js` | 6 | Orden y áreas anidadas, nombres duplicados, áreas por planta, bloqueo de borrado en uso, edición/desactivación, borrado sin uso. |
| `tests/csv.test.js` | 6 | BOM/encabezados, escape, fechas locales, neutralización de fórmulas, hoja vacía, nombre de archivo. |
| `tests/filters.test.js` | 7 | Normalización, búsqueda con tildes, combinación de filtros, orden, bordes de fecha, query ↔ filtros, chips. |
| `tests/findings.test.js` | 6 | Alta con correlativo, validaciones y áreas cruzadas, cambio de estado/cierre, borrado con fotos, panel, secuencia tras borrar. |
| `tests/photos.test.js` | 5 | Metadatos vs. binarios, foto principal, promoción al eliminar, archivos inválidos, límite por hallazgo. |

Ejecutar un subconjunto:

```bash
node --test --test-name-pattern="respaldo" tests/backup.test.js
```

## Humo en navegador (realizado)

Con `npm run serve` y Chrome headless vía DevTools Protocol se verificó:

1. El panel renderiza con 8 indicadores y sin excepciones de JavaScript.
2. Crear planta y área desde Catálogos con los diálogos modales.
3. Crear un hallazgo con una fotografía PNG: se comprimió, mostró la miniatura y
   quedó guardada (`H-000001`, 1 foto).
4. Editar el sector y confirmar el cambio en el detalle.
5. Cambiar el estado a «En proceso» y ver el badge actualizado.
6. Buscar «drenaje» y obtener 1 resultado.
7. Panel con métricas coherentes (total 1, en gestión 1, fotos 1, sin
   responsable 1).
8. Capturas a 1280 px y 390 px sin desbordes horizontales (las pestañas caben en
   móvil y el contenido se apila).

Además se confirmó que no hay errores de consola ni peticiones externas.

### Verificación sobre el sitio publicado (2026-11-27)

- URL: https://villalobosmiguel19-cell.github.io/prueba-funcional/
- Workflow `Publicar PWA en GitHub Pages`: job de pruebas y job de despliegue en
  `success`.
- `index.html`, `manifest.webmanifest`, `service-worker.js`, icono 192 y CSS
  responden **HTTP 200** con el MIME correcto.
- El flujo E2E completo (catálogos, alta con foto, edición, estado, búsqueda y
  panel) se repitió contra la URL pública, con IndexedDB limpia y sin
  excepciones de JavaScript.

## Checklist manual antes de publicar

### Instalación y offline

- [ ] `npm run serve`, abrir en escritorio y comprobar que no hay errores en
      consola ni recursos 404.
- [ ] Instalar desde Chrome/Edge y abrir la app instalada.
- [ ] Activar modo avión, cerrar y reabrir: panel, listado y formulario siguen
      funcionando.
- [ ] Registrar un hallazgo sin conexión; al volver la conexión los datos siguen
      ahí (no hay sincronización remota).
- [ ] Repetir en Android (Chrome) y iPhone (Safari → Agregar a inicio).

### Hallazgos y fotos

- [ ] Alta con todos los campos y sin campos opcionales.
- [ ] Validaciones: descripción corta, fecha inválida, planta sin categoría.
- [ ] Adjuntar 2–3 fotos, verificar compresión y contador `n / 12`.
- [ ] Marcar otra foto como principal, eliminar la principal y confirmar que se
      promueve la siguiente.
- [ ] Abrir el visor a pantalla completa y cerrarlo; no quedan URLs de objeto.
- [ ] Editar, cerrar y reabrir un hallazgo; `closedAt` aparece y desaparece según
      corresponda.

### Filtros y reportes

- [ ] Buscar con y sin tildes; los filtros quedan en la URL y sobreviven a
      recargar.
- [ ] Quitar filtros con las chips y con «Limpiar filtros».
- [ ] Exportar CSV y abrirlo en Excel: acentos correctos, columnas separadas,
      fórmulas tratadas como texto.
- [ ] Exportar respaldo JSON, borrar todos los datos, importar el respaldo y
      verificar hallazgos, catálogos y fotos.
- [ ] Intentar importar un JSON ajeno o dañado: se rechaza sin modificar datos.
- [ ] Cancelar el doble diálogo de borrado: no se elimina nada.

### Interfaz

- [ ] Tema claro/oscuro persiste al recargar.
- [ ] Navegación solo con teclado (Tab, Enter, Esc en diálogos) y foco visible.
- [ ] Layout a 360, 390, 768 y 1280 px sin scroll horizontal.
- [ ] Avisos `aria-live` anuncian guardados y errores.
- [ ] Service worker: tras un despliegue, la app muestra la versión nueva al
      cerrar y reabrir.

## Limitaciones de la verificación

- La suite de Node no ejecuta DOM, canvas, service worker ni el flujo de
  instalación; esos puntos dependen del checklist manual.
- El procesamiento HEIC depende del navegador; Safari en iOS suele requerir
  «Más compatible» o compartir desde la galería.
- No hay pruebas E2E versionadas: el humo en navegador se ejecutó con un script
  temporal de CDP y capturas.
- El rendimiento con decenas de miles de hallazgos no se ha medido en un
  teléfono de gama baja; el listado pagina a 40 tarjetas y no carga Blob.

## Datos de prueba

Usa datos ficticios. No importes respaldos con información real en entornos de
desarrollo ni subas respaldos al repositorio (`.gitignore` bloquea `*.json` de
respaldo y `respaldos/`).

## Depuración rápida

1. Abre DevTools → Application → IndexedDB → `prueba-funcional`.
2. Revisa `meta.findingSequence` y los almacenes `findings`/`photos`.
3. Application → Service Workers → «Update» o «Unregister» para forzar una
   versión nueva.
4. Application → Storage → «Clear site data» para empezar de cero (exporta antes).
