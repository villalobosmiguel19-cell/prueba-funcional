/**
 * Utilidades de DOM sin framework.
 *
 * Todo el texto se inserta con textContent: la aplicación nunca interpreta
 * HTML de los datos del usuario. Solo los iconos usan marcado estático.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const ICONS = {
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14l-5-4.87 6.91-1.01Z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v3"/><path d="M12 10v8"/><path d="M17 6v12"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  tag: '<path d="M20.59 13.41 12 22l-9-9V3h10l7.59 7.59a2 2 0 0 1 0 2.82Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54Z"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0 5 5L21 21H10L3.9 14.9a4 4 0 0 1 5-5Z"/>',
};

export function icon(name, { size = 18, className = '' } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  svg.innerHTML = ICONS[name] || '';
  return svg;
}

function appendChildren(node, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false || child === true) continue;
    if (Array.isArray(child)) appendChildren(node, child);
    else if (child instanceof Node) node.append(child);
    else node.append(document.createTextNode(String(child)));
  }
}

/**
 * Crea un elemento. `props.html` solo se usa con marcado estático propio.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class' || key === 'className') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key in node && key !== 'list' && typeof value !== 'object') {
      try {
        node[key] = value;
      } catch {
        node.setAttribute(key, String(value));
      }
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  appendChildren(node, children);
  return node;
}

export function fragment(...children) {
  const node = document.createDocumentFragment();
  appendChildren(node, children);
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

/** Aviso flotante no bloqueante. */
export function showToast(message, { type = 'info', timeout = 4500 } = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return null;
  const iconName = type === 'ok' ? 'check' : type === 'error' || type === 'warn' ? 'alert' : 'info';
  const toast = el(
    'div',
    { class: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status' },
    icon(iconName),
    el('span', {}, message),
  );
  const remove = () => toast.remove();
  toast.addEventListener('click', remove);
  region.append(toast);
  while (region.children.length > 3) region.firstElementChild.remove();
  if (timeout > 0) setTimeout(remove, timeout);
  return toast;
}

let dialogCounter = 0;

/**
 * Abre un diálogo modal con cuerpo y acciones propios.
 * @param {{ title: string, description?: string, body?: Node, actions?: Array<object>, onClose?: Function }} options
 */
export function showModal({ title, description = '', body = null, actions = [], onClose = null } = {}) {
  const root = document.getElementById('modal-root');
  const titleId = `dialog-title-${(dialogCounter += 1)}`;
  const dialog = el('dialog', { class: 'dialog', 'aria-labelledby': titleId });
  const bodyEl = el('div', { class: 'dialog__body' }, body);
  const footer = el('div', { class: 'dialog__actions' });
  let closed = false;

  const close = () => {
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else if (!closed) {
      closed = true;
      dialog.remove();
      onClose?.();
    }
  };

  dialog.append(
    el(
      'div',
      { class: 'dialog__head' },
      el(
        'div',
        { class: 'grow' },
        el('h2', { class: 'dialog__title', id: titleId }, title),
        description ? el('p', { class: 'dialog__sub' }, description) : null,
      ),
      el(
        'button',
        { class: 'dialog__close', type: 'button', title: 'Cerrar', 'aria-label': 'Cerrar', onclick: close },
        icon('close'),
      ),
    ),
    bodyEl,
    footer,
  );

  for (const action of actions) {
    const button = el(
      'button',
      {
        class: `btn ${action.variant ? `btn--${action.variant}` : 'btn--secondary'}`,
        type: 'button',
        onclick: () => action.onClick?.({ close, dialog }),
      },
      action.icon ? icon(action.icon) : null,
      action.label,
    );
    if (action.autofocus) button.autofocus = true;
    footer.append(button);
  }
  if (actions.length === 0) footer.remove();

  dialog.addEventListener('close', () => {
    if (closed) return;
    closed = true;
    dialog.remove();
    onClose?.();
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });

  root.append(dialog);
  if (typeof dialog.showModal === 'function') {
    try {
      dialog.showModal();
    } catch {
      dialog.setAttribute('open', '');
    }
  } else {
    dialog.setAttribute('open', '');
  }

  const focusTarget = bodyEl.querySelector('input, select, textarea, button');
  if (focusTarget) setTimeout(() => focusTarget.focus(), 30);

  return { dialog, body: bodyEl, footer, close };
}

/** Confirmación modal. Devuelve true solo si el usuario confirma. */
export function confirmAction({
  title = 'Confirmar acción',
  message = '',
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  details = null,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    showModal({
      title,
      body: el('div', { class: 'stack-sm' }, el('p', { class: 'small' }, message), details),
      actions: [
        {
          label: cancelLabel,
          variant: 'secondary',
          onClick: ({ close }) => {
            settled = true;
            close();
            resolve(false);
          },
        },
        {
          label: confirmLabel,
          variant: danger ? 'danger' : 'primary',
          onClick: ({ close }) => {
            settled = true;
            close();
            resolve(true);
          },
        },
      ],
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      },
    });
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: filename, rel: 'noopener' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function downloadText(text, filename, mime = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

/** Convierte bytes a texto legible. Se reexporta para las vistas. */
export { formatBytes } from '../core/format.js';
