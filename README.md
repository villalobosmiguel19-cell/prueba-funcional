# Prueba Funcional — Hallazgos de infraestructura

PWA estática en español para registrar hallazgos de infraestructura en terreno.
Funciona sin backend, sin cuentas y sin conexión: los datos y las fotografías se
guardan únicamente en el navegador del dispositivo (IndexedDB).

> Estado: versión `1.0.0`, publicada en
> **https://villalobosmiguel19-cell.github.io/prueba-funcional/** y probada en
> Chrome/Edge de escritorio y con diseño móvil primero.

## Funcionalidades

- **Panel operacional** con totales, abiertos, en gestión, cerrados, crítica
  abierta, sin responsable, fotografías y actividad de los últimos 7 días.
- **Hallazgos** con correlativo legible (`H-000001`), fecha y hora de detección,
  planta, área, sector, ubicación, categoría, prioridad, responsable, estado,
  descripción y observaciones.
- **Fotografías** comprimidas en el dispositivo (máx. 1600 px, JPEG ~72 %,
  miniatura de 320 px) y guardadas como Blob. Hasta 12 por hallazgo.
- **Búsqueda y filtros** por texto (sin distinguir tildes), planta, área,
  categoría, prioridad, responsable, estado y rango de fechas. Los filtros se
  reflejan en la URL (`#/hallazgos?q=...`) y se pueden quitar con chips.
- **Catálogos editables** de plantas, áreas, categorías, prioridades y
  responsables, con activación/desactivación y protección contra borrar
  registros en uso.
- **Respaldo completo** en JSON (datos + fotos en base64) con validación previa
  y reemplazo atómico; **exportación CSV** compatible con Excel en español.
- **PWA instalable** con manifest, iconos, service worker y funcionamiento
  offline tras la primera visita.
- **Tema** claro/oscuro, interfaz accesible por teclado, mensajes en español y
  confirmaciones antes de acciones destructivas.

## Requisitos

- Node.js 20 o superior (solo para desarrollo, pruebas y servidor local).
- Navegador moderno: Chrome, Edge, Safari o Firefox actualizados.
- No hay dependencias en tiempo de ejecución. `fake-indexeddb` es la única
  dependencia de desarrollo (pruebas de la capa de datos).

## Inicio rápido

```bash
cd prueba-funcional
npm ci          # instala fake-indexeddb
npm test        # 36 pruebas de la capa de datos
npm run serve   # http://127.0.0.1:4173
```

Abre `http://127.0.0.1:4173/` en el navegador. La primera vez se crean las
categorías y prioridades genéricas; las plantas, áreas y responsables los creas
tú en **Catálogos**.

### Probar en el teléfono

1. Conecta el teléfono a la misma red Wi-Fi que el computador.
2. Ejecuta `npm run serve -- --host 0.0.0.0` y anota la dirección de **Red**
   que imprime la consola (por ejemplo `http://192.168.1.20:4173/`).
3. Abre esa dirección en Chrome (Android) o Safari (iPhone).
4. Instálala: menú ⋮ → «Instalar aplicación» en Android; Compartir → «Agregar a
   inicio» en iPhone.
5. Para comprobar el modo offline: activa modo avión, cierra la pestaña y vuelve
   a abrir la app instalada. Debe seguir mostrando los hallazgos y permitir
   registrar nuevos.

> El service worker y la instalación requieren `http://localhost`, `http://127.0.0.1`
> o HTTPS. No funcionan abriendo `index.html` con `file://`.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run serve` | Servidor estático local sin dependencias (puerto 4173). |
| `npm test` | Ejecuta la suite con `node --test` y `fake-indexeddb`. |
| `npm run test:watch` | Repite las pruebas al cambiar archivos. |
| `npm run check` | Verifica la sintaxis de los módulos críticos y del service worker. |
| `npm run verify` | `check` + `test`. |
| `npm run icons` | Regenera los iconos PNG de `assets/icons` sin dependencias. |

## Estructura del proyecto

```text
prueba-funcional/
├─ index.html                 Shell de la aplicación
├─ manifest.webmanifest       Metadatos de instalación
├─ service-worker.js          Caché del shell y estrategia offline
├─ assets/
│  ├─ css/app.css             Estilos (móvil primero, tema claro/oscuro)
│  └─ icons/                  Iconos PNG/SVG generados
├─ src/
│  ├─ core/                   Configuración, errores, formato, IDs, validaciones
│  ├─ persistence/            IndexedDB, helpers y repositorios
│  ├─ modules/
│  │  ├─ catalogs/            Catálogos y datos iniciales
│  │  ├─ findings/            Hallazgos, filtros, métricas, fotos y estados
│  │  └─ reportes/            Respaldo JSON y CSV
│  └─ ui/                     Shell, componentes, formularios y vistas
├─ scripts/                   Servidor local y generador de iconos
├─ tests/                     Pruebas de la capa de datos
├─ .github/workflows/         CI + despliegue a GitHub Pages
├─ README.md                  Guía de uso y publicación
├─ ARCHITECTURE.md            Diseño técnico
├─ DECISIONS.md               Registro de decisiones
├─ TESTING.md                 Pruebas y checklist manual
├─ CHANGELOG.md               Historial de versiones
├─ ROADMAP.md                 Evolución prevista
└─ TASKS.md                   Estado del trabajo
```

## Cómo se guardan los datos

| Dato | Almacén IndexedDB | Notas |
| --- | --- | --- |
| Hallazgos | `findings` | Un registro por hallazgo, índices por estado, prioridad, planta y fecha. |
| Metadatos de fotos | `photos` | Nombre, tipo, tamaño, dimensiones, principal y fecha. |
| Binarios de fotos | `photoData` | `Blob` comprimido + miniatura; se cargan solo al abrir el detalle. |
| Catálogos | `plants`, `areas`, `categories`, `responsibles`, `priorities` | Editables; los inactivos no aparecen al crear hallazgos. |
| Secuencia y metadatos | `meta` | Correlativo de hallazgos, instalación y versión de esquema. |

No hay sincronización automática. Cada navegador/dispositivo tiene su propia copia.
Borrar los datos del sitio, usar modo privado o desinstalar el navegador puede
eliminar la información.

### Límites de la versión

- 20 000 hallazgos por dispositivo.
- 12 fotografías por hallazgo; 50 000 fotografías en total.
- Entrada por foto: 12 MB; tras comprimir: 4 MB (lado máximo 1600 px).
- Respaldo JSON: 400 MB de texto.
- Descripción 5–4000 caracteres; observaciones hasta 4000.

## Respaldos

- **JSON**: incluye catálogos, hallazgos y fotografías en base64. Es la única
  forma de restaurar la aplicación en otro dispositivo.
- **CSV**: planilla para Excel (UTF-8 con BOM, delimitador `;`, fórmulas
  neutralizadas). No incluye fotos ni permite restaurar.
- La importación **valida todo antes de escribir** y reemplaza los datos en una
  única transacción: si algo falla, el dispositivo queda igual.
- Exporta un respaldo al final de cada jornada y guárdalo fuera del teléfono
  (correo, nube corporativa o equipo de escritorio).

## Publicar en GitHub Pages

**Estado actual:** publicado en
**https://villalobosmiguel19-cell.github.io/prueba-funcional/** desde el
repositorio [villalobosmiguel19-cell/prueba-funcional](https://github.com/villalobosmiguel19-cell/prueba-funcional),
con Pages configurado en modo *GitHub Actions*.

El proyecto usa rutas relativas (`./assets/...`, `./src/...`) para funcionar
tanto en la raíz de un dominio como en un subdirectorio
(`https://usuario.github.io/repositorio/`).

### Opción A — GitHub Actions (recomendada)

El repositorio incluye `.github/workflows/pages.yml`, que ejecuta las pruebas y
publica el sitio.

1. Crea un repositorio nuevo y sube **el contenido de esta carpeta** como raíz
   del repositorio (no la carpeta `infrastructure-findings` completa).
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Haz push a `main` (o ejecuta el workflow manualmente desde **Actions**).
4. El sitio queda en `https://usuario.github.io/repositorio/`.

### Opción B — Rama principal (sin Actions)

1. Sube el contenido de esta carpeta a `main`.
2. **Settings → Pages → Deploy from a branch → main / (root)**.
3. El archivo `.nojekyll` evita el procesamiento de Jekyll y mantiene las rutas.

### Actualizaciones

Tras cambiar archivos del shell (HTML, CSS o módulos), sube `CACHE_VERSION` en
`service-worker.js` para renovar la caché de forma atómica. Los recursos usan
caché con revalidación en segundo plano, pero la versión evita mezclar mitades de
dos despliegues. En los teléfonos, cierra y vuelve a abrir la app instalada para
tomar la nueva versión.

## Solución de problemas

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| Queda en «Cargando datos locales…» | Módulo no encontrado o IndexedDB bloqueada | Revisa la consola; abre con `npm run serve` y cierra otras pestañas de la app. |
| «No se pudo abrir el almacenamiento local» | Modo privado o almacenamiento deshabilitado | Usa una ventana normal con espacio libre. |
| Una foto HEIC no carga | El navegador no decodifica HEIC | iPhone: Ajustes → Cámara → Formatos → «Más compatible», o comparte desde la galería. |
| La app muestra una versión antigua | Service worker con caché previa | Cierra todas las pestañas/instancia y ábrela de nuevo; o borra datos del sitio. |
| Error 404 en GitHub Pages | Se publicó la carpeta padre | Publica el contenido de `prueba-funcional` como raíz del repositorio. |
| No aparece «Instalar» en iPhone | Safari no ofrece el aviso automático | Compartir → «Agregar a inicio». |

## Privacidad

- No hay backend, analítica ni envío de datos a terceros.
- Las fotografías se procesan con `<canvas>` en el propio dispositivo.
- La aplicación no solicita ubicación ni permisos especiales.
- Los respaldos los controla el usuario; guárdalos con las mismas precauciones
  que cualquier documento con información operacional.

## Documentación

- [ARCHITECTURE.md](ARCHITECTURE.md): capas, modelo de datos y decisiones técnicas.
- [DECISIONS.md](DECISIONS.md): registro de decisiones (ADR).
- [TESTING.md](TESTING.md): pruebas automatizadas y checklist manual.
- [CHANGELOG.md](CHANGELOG.md): cambios de la versión.
- [ROADMAP.md](ROADMAP.md): evolución prevista.
- [TASKS.md](TASKS.md): estado del trabajo y pendientes.

## Licencia

Uso interno. Sin licencia pública (`UNLICENSED`).

