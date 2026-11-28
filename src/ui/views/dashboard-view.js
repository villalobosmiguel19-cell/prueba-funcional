/** Panel: indicadores, distribución y accesos rápidos. */

import { formatDateTime, pluralize } from '../../core/format.js';
import { findingCard, pageHead } from '../components.js';
import { el, icon } from '../dom.js';

function stat({ label, value, hint = '', tone = '' }) {
  return el(
    'div',
    { class: `stat ${tone ? `stat--${tone}` : ''}` },
    el('p', { class: 'stat__label' }, label),
    el('p', { class: 'stat__value' }, value),
    hint ? el('p', { class: 'stat__hint' }, hint) : null,
  );
}

function bars(rows, { unitLabel = '' } = {}) {
  if (!rows.length) return el('p', { class: 'muted small' }, 'Sin datos todavía.');
  const top = Math.max(1, ...rows.map((row) => Number(row.count) || 0));
  return el(
    'div',
    { class: 'metric-list' },
    rows.map((row) =>
      el(
        'div',
        { class: 'metric-row' },
        el(
          'div',
          { class: 'metric-row__label' },
          el('span', { class: 'metric-row__dot', style: { background: row.color || 'var(--brand)' } }),
          el('span', { class: 'grow' }, row.name),
        ),
        el(
          'div',
          { class: 'metric-row__bar', role: 'img', 'aria-label': `${row.name}: ${row.count} ${unitLabel}` },
          el('div', {
            class: 'metric-row__fill',
            style: { width: `${Math.round(((Number(row.count) || 0) / top) * 100)}%` },
          }),
        ),
        el('span', { class: 'metric-row__value' }, String(row.count)),
      ),
    ),
  );
}

function onboarding(ctx, plantCount) {
  const steps = [
    {
      title: 'Crea tus plantas y áreas',
      text: 'Son la base para ubicar cada hallazgo. Puedes partir con una sola planta.',
      action: el(
        'button',
        { class: 'btn btn--sm btn--secondary', type: 'button', onclick: () => ctx.navigate('catalogos') },
        'Ir a Catálogos',
      ),
    },
    {
      title: 'Revisa categorías y prioridades',
      text: 'La app ya trae categorías y prioridades genéricas; ajústalas a tu operación.',
      action: el(
        'button',
        { class: 'btn btn--sm btn--secondary', type: 'button', onclick: () => ctx.navigate('catalogos') },
        'Revisar catálogos',
      ),
    },
    {
      title: 'Registra tu primer hallazgo',
      text: 'Adjunta hasta 12 fotografías comprimidas por hallazgo, sin salir del teléfono.',
      action: el(
        'button',
        { class: 'btn btn--sm btn--primary', type: 'button', onclick: () => ctx.navigate('hallazgos/nuevo') },
        icon('plus'),
        'Nuevo hallazgo',
      ),
    },
    {
      title: 'Exporta un respaldo al terminar',
      text: 'Los datos viven solo en este navegador. Un respaldo JSON o CSV te protege ante pérdidas.',
      action: el(
        'button',
        { class: 'btn btn--sm btn--secondary', type: 'button', onclick: () => ctx.navigate('respaldo') },
        'Ir a Respaldo',
      ),
    },
  ];

  return el(
    'section',
    { class: 'card card--accent stack-sm', 'aria-labelledby': 'onboarding-title' },
    el('h2', { id: 'onboarding-title' }, plantCount ? 'Primeros pasos' : 'Prepara la aplicación'),
    el(
      'p',
      { class: 'small muted' },
      plantCount
        ? 'Ya tienes plantas creadas. Este es el flujo recomendado para empezar.'
        : 'Aún no hay plantas registradas: crea la primera para poder ubicar hallazgos.',
    ),
    el(
      'ol',
      { class: 'checklist' },
      steps.map((step) =>
        el(
          'li',
          {},
          el(
            'div',
            { class: 'grow stack-sm' },
            el('strong', {}, step.title),
            el('p', { class: 'small muted' }, step.text),
            step.action,
          ),
        ),
      ),
    ),
  );
}

export async function dashboardView(ctx) {
  const { metrics, recent, catalogs } = await ctx.findings.dashboard();

  const head = pageHead({
    eyebrow: 'Panel operacional',
    title: 'Estado de los hallazgos',
    subtitle:
      'Todo se calcula en este dispositivo, sin conexión ni servidores. Registra, prioriza y cierra hallazgos desde terreno.',
    actions: [
      el(
        'button',
        { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('hallazgos/nuevo') },
        icon('plus'),
        'Nuevo hallazgo',
      ),
      el(
        'button',
        { class: 'btn btn--secondary', type: 'button', onclick: () => ctx.navigate('hallazgos') },
        icon('search'),
        'Buscar',
      ),
    ],
  });

  const stats = el(
    'div',
    { class: 'stat-grid' },
    stat({ label: 'Total', value: metrics.total, hint: pluralize(metrics.active, 'activo', 'activos') }),
    stat({ label: 'Abiertos', value: metrics.open, tone: 'brand', hint: 'Pendientes de gestión' }),
    stat({ label: 'En gestión', value: metrics.inProgress, tone: 'warn', hint: 'En revisión o proceso' }),
    stat({
      label: 'Cerrados',
      value: metrics.closed,
      tone: 'ok',
      hint: metrics.active ? `${metrics.closedRate}% de los activos` : 'Sin hallazgos activos',
    }),
    stat({
      label: 'Crítica abierta',
      value: metrics.criticalOpen,
      tone: metrics.criticalOpen ? 'alert' : '',
      hint: 'Prioridad 1 sin cerrar',
    }),
    stat({
      label: 'Sin responsable',
      value: metrics.withoutResponsible,
      tone: metrics.withoutResponsible ? 'warn' : '',
      hint: 'Requieren asignación',
    }),
    stat({ label: 'Fotografías', value: metrics.photosTotal, hint: 'Guardadas localmente' }),
    stat({ label: 'Últimos 7 días', value: metrics.thisWeek, hint: 'Según fecha de detección' }),
  );

  const statusRows = metrics.byStatus.map((status) => ({
    name: status.label,
    count: status.count,
    color: status.color,
  }));

  const priorityRows = metrics.byPriority.map((priority) => ({
    name: priority.name,
    count: priority.count,
    color: priority.color,
  }));

  const plantRows = metrics.byPlant.slice(0, 6).map((plant) => ({
    name: plant.name,
    count: plant.count,
    color: 'var(--brand)',
  }));

  const recentSection = recent.length
    ? el(
        'div',
        { class: 'item-list' },
        recent.map((finding) =>
          findingCard(finding, { onOpen: (item) => ctx.navigate(`hallazgos/${item.id}`) }),
        ),
      )
    : el(
        'div',
        { class: 'empty' },
        el('div', { class: 'empty__icon' }, icon('wrench', { size: 24 })),
        el('h3', {}, 'Todavía no hay hallazgos'),
        el('p', { class: 'small' }, 'Crea el primero en menos de un minuto, incluso sin señal.'),
        el(
          'button',
          { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('hallazgos/nuevo') },
          icon('plus'),
          'Registrar hallazgo',
        ),
      );

  const lastUpdated = metrics.lastUpdated
    ? `Última actualización: ${formatDateTime(metrics.lastUpdated)}`
    : 'Sin actividad registrada';

  return el(
    'div',
    { class: 'stack-lg' },
    head,
    !catalogs.plants.length || metrics.total === 0 ? onboarding(ctx, catalogs.plants.length) : null,
    stats,
    el(
      'div',
      { class: 'grid-2' },
      el(
        'section',
        { class: 'card' },
        el(
          'div',
          { class: 'card__head' },
          el(
            'div',
            {},
            el('h2', { class: 'card__title' }, 'Por estado'),
            el('p', { class: 'card__sub' }, 'Distribución de todos los hallazgos registrados'),
          ),
        ),
        bars(statusRows, { unitLabel: 'hallazgos' }),
      ),
      el(
        'section',
        { class: 'card' },
        el(
          'div',
          { class: 'card__head' },
          el(
            'div',
            {},
            el('h2', { class: 'card__title' }, 'Por prioridad'),
            el('p', { class: 'card__sub' }, 'Ordenadas de mayor a menor criticidad'),
          ),
        ),
        bars(priorityRows, { unitLabel: 'hallazgos' }),
      ),
    ),
    el(
      'div',
      { class: 'grid-2' },
      el(
        'section',
        { class: 'card' },
        el(
          'div',
          { class: 'card__head' },
          el(
            'div',
            {},
            el('h2', { class: 'card__title' }, 'Hallazgos por planta'),
            el('p', { class: 'card__sub' }, 'Las seis plantas con más registros'),
          ),
          el(
            'button',
            { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => ctx.navigate('catalogos') },
            'Gestionar',
          ),
        ),
        bars(plantRows, { unitLabel: 'hallazgos' }),
      ),
      el(
        'section',
        { class: 'card' },
        el(
          'div',
          { class: 'card__head' },
          el(
            'div',
            {},
            el('h2', { class: 'card__title' }, 'Resumen de gestión'),
            el('p', { class: 'card__sub' }, lastUpdated),
          ),
        ),
        el(
          'dl',
          { class: 'detail-list' },
          el('div', {}, el('dt', {}, 'Tasa de cierre'), el('dd', {}, metrics.active ? `${metrics.closedRate}%` : '—')),
          el(
            'div',
            {},
            el('dt', {}, 'Tiempo medio de cierre'),
            el('dd', {}, metrics.averageCloseDays === null ? 'Sin cierres aún' : `${metrics.averageCloseDays} días`),
          ),
          el('div', {}, el('dt', {}, 'Anulados'), el('dd', {}, String(metrics.cancelled))),
          el(
            'div',
            {},
            el('dt', {}, 'Categorías con hallazgos'),
            el('dd', {}, String(metrics.byCategory.length)),
          ),
        ),
        el(
          'div',
          { class: 'btn-row', style: { marginTop: '14px' } },
          el(
            'button',
            { class: 'btn btn--sm btn--secondary', type: 'button', onclick: () => ctx.navigate('respaldo') },
            icon('download'),
            'Respaldar',
          ),
          el(
            'button',
            { class: 'btn btn--sm btn--secondary', type: 'button', onclick: () => ctx.navigate('ayuda') },
            icon('info'),
            'Ayuda',
          ),
        ),
      ),
    ),
    el(
      'section',
      { class: 'stack' },
      el(
        'div',
        { class: 'row-between' },
        el('h2', {}, 'Actividad reciente'),
        el(
          'button',
          { class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => ctx.navigate('hallazgos') },
          'Ver todos',
          icon('arrowRight', { size: 16 }),
        ),
      ),
      recentSection,
    ),
  );
}
