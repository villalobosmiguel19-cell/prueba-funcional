/** Ayuda: instalación, uso sin conexión, privacidad y límites. */

import { APP_VERSION, LIMITS } from '../../core/config.js';
import { formatBytes } from '../../core/format.js';
import { pageHead } from '../components.js';
import { el, icon } from '../dom.js';

function helpSection(title, iconName, children) {
  return el(
    'section',
    { class: 'card stack-sm' },
    el('div', { class: 'row' }, icon(iconName), el('h2', { class: 'card__title' }, title)),
    children,
  );
}

export function helpView(ctx) {
  const installButton = ctx.installAvailable
    ? el(
        'button',
        { class: 'btn btn--primary', type: 'button', onclick: () => ctx.promptInstall?.() },
        icon('phone'),
        'Instalar en este dispositivo',
      )
    : null;

  const head = pageHead({
    eyebrow: 'Ayuda',
    title: 'Cómo usar Prueba Funcional',
    subtitle:
      'Una aplicación estática para registrar hallazgos de infraestructura en terreno. Sin backend, sin cuentas y sin envío de datos.',
    actions: installButton ? [installButton] : [],
  });

  return el(
    'div',
    { class: 'stack-lg' },
    head,
    el(
      'div',
      { class: 'help-grid' },
      helpSection(
        'Primeros pasos',
        'wrench',
        el(
          'ol',
          { class: 'checklist' },
          el(
            'li',
            {},
            el(
              'div',
              { class: 'stack-sm' },
              el('strong', {}, 'Crea plantas y áreas'),
              el('p', { class: 'small muted' }, 'En Catálogos. Cada área pertenece a una planta.'),
            ),
          ),
          el(
            'li',
            {},
            el(
              'div',
              { class: 'stack-sm' },
              el('strong', {}, 'Ajusta categorías, prioridades y responsables'),
              el('p', { class: 'small muted' }, 'Vienen valores genéricos listos para usar.'),
            ),
          ),
          el(
            'li',
            {},
            el(
              'div',
              { class: 'stack-sm' },
              el('strong', {}, 'Registra hallazgos con fotos'),
              el('p', { class: 'small muted' }, 'Cada foto se comprime antes de guardarse.'),
            ),
          ),
          el(
            'li',
            {},
            el(
              'div',
              { class: 'stack-sm' },
              el('strong', {}, 'Exporta un respaldo'),
              el('p', { class: 'small muted' }, 'Al final de la jornada, guarda el JSON fuera del teléfono.'),
            ),
          ),
        ),
      ),
      helpSection(
        'Instalar en el teléfono',
        'phone',
        el(
          'ul',
          {},
          el('li', {}, el('strong', {}, 'Android (Chrome): '), 'menú ⋮ → «Instalar aplicación» o «Agregar a la pantalla principal».'),
          el('li', {}, el('strong', {}, 'iPhone (Safari): '), 'botón Compartir → «Agregar a inicio». Debe abrirse en Safari, no en otra app.'),
          el('li', {}, el('strong', {}, 'Escritorio: '), 'icono de instalación en la barra de direcciones de Chrome o Edge.'),
          el('li', {}, 'Tras instalarla, la app abre sin barra del navegador y puede funcionar sin conexión.'),
        ),
      ),
      helpSection(
        'Funcionamiento sin conexión',
        'shield',
        el(
          'ul',
          {},
          el('li', {}, 'La primera visita descarga la aplicación; después queda en caché.'),
          el('li', {}, 'Los hallazgos y las fotos se guardan en IndexedDB, dentro del navegador.'),
          el('li', {}, 'Puedes registrar, editar, filtrar y exportar sin señal.'),
          el('li', {}, 'Si ves una versión antigua tras una actualización, cierra la app y ábrela de nuevo.'),
        ),
      ),
      helpSection(
        'Privacidad y propiedad de los datos',
        'database',
        el(
          'ul',
          {},
          el('li', {}, 'Nada se envía a un servidor: no hay backend ni analítica.'),
          el('li', {}, 'Cada navegador/dispositivo tiene su propia copia. No hay sincronización automática.'),
          el('li', {}, 'Borrar los datos del sitio, usar modo privado o desinstalar el navegador puede eliminar la información.'),
          el('li', {}, 'Para mover datos a otro teléfono: exporta el JSON en el origen e impórtalo en el destino.'),
        ),
      ),
    ),
    el(
      'div',
      { class: 'grid-2' },
      helpSection(
        'Límites de la versión',
        'info',
        el(
          'dl',
          { class: 'detail-list' },
          el('div', {}, el('dt', {}, 'Hallazgos'), el('dd', {}, LIMITS.maxFindings.toLocaleString('es-CL'))),
          el('div', {}, el('dt', {}, 'Fotos por hallazgo'), el('dd', {}, String(LIMITS.maxPhotosPerFinding))),
          el(
            'div',
            {},
            el('dt', {}, 'Tamaño por foto'),
            el('dd', {}, `máx. ${formatBytes(LIMITS.maxPhotoBytes)} tras comprimir`),
          ),
          el('div', {}, el('dt', {}, 'Entrada por foto'), el('dd', {}, `máx. ${formatBytes(LIMITS.maxSourcePhotoBytes)}`)),
          el('div', {}, el('dt', {}, 'Lado máximo'), el('dd', {}, `${LIMITS.photoMaxEdge} px`)),
          el(
            'div',
            {},
            el('dt', {}, 'Respaldo'),
            el('dd', {}, `${Math.round(LIMITS.maxBackupChars / (1024 * 1024))} MB de texto`),
          ),
        ),
      ),
      helpSection(
        'Preguntas frecuentes',
        'alert',
        el(
          'dl',
          { class: 'stack-sm' },
          el(
            'div',
            {},
            el('dt', { class: 'strong small' }, '¿Se sincroniza entre teléfonos?'),
            el(
              'dd',
              { class: 'small muted', style: { margin: '2px 0 8px' } },
              'No. Usa el respaldo JSON para transferir la información.',
            ),
          ),
          el(
            'div',
            {},
            el('dt', { class: 'strong small' }, '¿Por qué no puedo subir una foto HEIC?'),
            el(
              'dd',
              { class: 'small muted', style: { margin: '2px 0 8px' } },
              'El navegador no siempre puede decodificar HEIC. En iPhone, Ajustes → Cámara → Formatos → «Más compatible», o comparte la foto desde la galería.',
            ),
          ),
          el(
            'div',
            {},
            el('dt', { class: 'strong small' }, '¿Puedo borrar un catálogo en uso?'),
            el(
              'dd',
              { class: 'small muted', style: { margin: '2px 0 8px' } },
              'No: primero reasigna o elimina los hallazgos asociados. También puedes desactivarlo para que no aparezca en nuevos registros.',
            ),
          ),
          el(
            'div',
            {},
            el('dt', { class: 'strong small' }, '¿Cómo publico la app en GitHub Pages?'),
            el(
              'dd',
              { class: 'small muted', style: { margin: '2px 0 8px' } },
              'Publica el contenido de esta carpeta en un repositorio con GitHub Pages (rama principal, carpeta raíz). El flujo de trabajo incluido en .github/workflows/pages.yml lo hace automáticamente. Revisa README.md para el paso a paso.',
            ),
          ),
        ),
      ),
    ),
    el(
      'div',
      { class: 'notice' },
      icon('info'),
      el(
        'div',
        {},
        el('strong', {}, `Versión ${APP_VERSION}`),
        el(
          'p',
          { class: 'small muted' },
          'Aplicación estática en HTML, CSS y JavaScript (módulos ES). Sin dependencias en tiempo de ejecución. Pruebas de la capa de datos con fake-indexeddb.',
        ),
      ),
    ),
  );
}
