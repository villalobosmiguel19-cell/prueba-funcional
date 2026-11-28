/** Piezas visuales compartidas por panel, listado y detalle. */

import { displayText, formatDateTime, truncate } from '../core/format.js';
import { el, icon } from './dom.js';

export function statusBadge(item) {
  return el(
    'span',
    { class: 'badge badge--status', style: { color: item.statusColor || 'var(--muted)' } },
    el('span', { class: 'badge__dot', 'aria-hidden': 'true' }),
    displayText(item.statusLabel, 'Sin estado'),
  );
}

export function priorityBadge(item) {
  return el(
    'span',
    { class: 'badge badge--priority', style: { color: item.priorityColor || 'var(--muted)' } },
    icon('alert', { size: 12 }),
    displayText(item.priorityName, 'Sin prioridad'),
  );
}

export function metaItem(iconName, text) {
  if (!text) return null;
  return el('span', {}, icon(iconName, { size: 14 }), text);
}

export function pageHead({ eyebrow, title, subtitle, actions = null }) {
  return el(
    'div',
    { class: 'page-head' },
    el(
      'div',
      { class: 'grow' },
      eyebrow ? el('p', { class: 'page-head__eyebrow' }, eyebrow) : null,
      el('h1', {}, title),
      subtitle ? el('p', { class: 'page-head__sub' }, subtitle) : null,
    ),
    actions ? el('div', { class: 'btn-row' }, actions) : null,
  );
}

export function emptyState({ title, message, action = null, iconName = 'image' }) {
  return el(
    'div',
    { class: 'empty' },
    el('div', { class: 'empty__icon' }, icon(iconName, { size: 24 })),
    el('h3', {}, title),
    el('p', { class: 'small' }, message),
    action,
  );
}

/** Tarjeta de hallazgo usada en listado y panel. */
export function findingCard(finding, { onOpen } = {}) {
  const card = el('article', { class: 'finding-card' });
  card.style.setProperty('--priority-color', finding.priorityColor || 'var(--line)');

  const open = () => onOpen?.(finding);

  card.append(
    el(
      'div',
      { class: 'finding-card__top' },
      el(
        'div',
        { class: 'grow stack-sm' },
        el(
          'div',
          { class: 'row' },
          el(
            'a',
            {
              class: 'finding-card__code',
              href: `#/hallazgos/${finding.id}`,
              onclick: (event) => {
                if (!onOpen) return;
                event.preventDefault();
                open();
              },
            },
            finding.code,
          ),
          finding.photoCount > 0
            ? el('span', { class: 'badge badge--soft' }, icon('camera', { size: 12 }), `${finding.photoCount}`)
            : null,
        ),
        el('p', { class: 'finding-card__title' }, truncate(finding.description, 170) || 'Sin descripción'),
      ),
      el('div', { class: 'finding-card__badges' }, statusBadge(finding), priorityBadge(finding)),
    ),
    el(
      'div',
      { class: 'finding-card__meta' },
      metaItem('pin', finding.plantName + (finding.areaName ? ` · ${finding.areaName}` : '')),
      metaItem('tag', finding.categoryName),
      metaItem('calendar', formatDateTime(finding.occurredAt)),
      finding.responsibleName ? metaItem('user', finding.responsibleName) : null,
    ),
    el(
      'div',
      { class: 'finding-card__foot' },
      el(
        'span',
        { class: 'tiny' },
        `Actualizado ${formatDateTime(finding.updatedAt)}`,
      ),
      el(
        'button',
        { class: 'btn btn--sm btn--secondary', type: 'button', onclick: open },
        'Ver detalle',
        icon('arrowRight', { size: 16 }),
      ),
    ),
  );
  return card;
}
