/** Controles de formulario reutilizables y manejo de errores por campo. */

import { el } from './dom.js';

function describedBy(name) {
  return `field-error-${name}`;
}

/** Envoltura accesible: etiqueta, control, ayuda y mensaje de error. */
export function field({ label, name, control, hint = '', required = false } = {}) {
  if (!control.id) control.id = `field-${name}`;
  if (required) control.setAttribute('aria-required', 'true');
  control.setAttribute('aria-describedby', describedBy(name));
  return el(
    'div',
    { class: 'field' },
    el('label', { for: control.id }, label, required ? el('span', { class: 'field__required', 'aria-hidden': 'true' }, '*') : null),
    control,
    hint ? el('p', { class: 'field__hint' }, hint) : null,
    el('p', { class: 'field__error', id: describedBy(name), 'data-error-for': name, role: 'alert' }),
  );
}

export function textInput({ name, type = 'text', value = '', ...rest } = {}) {
  return el('input', { id: `field-${name}`, name, type, value, ...rest });
}

export function textareaInput({ name, value = '', rows = 5, ...rest } = {}) {
  return el('textarea', { id: `field-${name}`, name, rows, ...rest }, value);
}

/**
 * @param {{ name: string, options: Array<{value: string, label: string}>, value?: string, placeholder?: string }} options
 */
export function selectInput({ name, options = [], value = '', placeholder = '', ...rest } = {}) {
  const select = el('select', { id: `field-${name}`, name, ...rest });
  if (placeholder) select.append(el('option', { value: '' }, placeholder));
  for (const option of options) {
    select.append(el('option', { value: option.value }, option.label));
  }
  select.value = value ?? '';
  if (select.value !== (value ?? '') && placeholder) select.value = '';
  return select;
}

export function checkInput({ name, label, checked = false } = {}) {
  return el(
    'label',
    { class: 'check-field', for: `field-${name}` },
    el('input', { id: `field-${name}`, name, type: 'checkbox', checked }),
    el('span', {}, label),
  );
}

export function setSelectOptions(select, options = [], { value = '', placeholder = '' } = {}) {
  select.replaceChildren();
  if (placeholder) select.append(el('option', { value: '' }, placeholder));
  for (const option of options) select.append(el('option', { value: option.value }, option.label));
  select.value = value;
  if (!select.value && placeholder) select.value = '';
  select.disabled = options.length === 0 && Boolean(placeholder);
}

export function clearFieldErrors(form) {
  if (!form) return;
  for (const node of form.querySelectorAll('[data-error-for]')) node.textContent = '';
  for (const node of form.querySelectorAll('[aria-invalid="true"]')) node.removeAttribute('aria-invalid');
}

/** Pinta los errores de validación que entrega el servicio (`error.fields`). */
export function applyFieldErrors(form, fields = {}) {
  clearFieldErrors(form);
  let first = null;
  for (const [name, message] of Object.entries(fields || {})) {
    const slot = form.querySelector(`[data-error-for="${name}"]`);
    if (slot) slot.textContent = message;
    const control = form.elements?.[name];
    if (control && typeof control.setAttribute === 'function') {
      control.setAttribute('aria-invalid', 'true');
      if (!first) first = control;
    }
  }
  if (first) {
    first.focus({ preventScroll: true });
    first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

const busyStates = new WeakMap();

/** Activa o desactiva un botón mostrando un texto de progreso. */
export function setBusy(button, busy, busyLabel = 'Guardando…') {
  if (!button) return;
  if (busy) {
    const original = [...button.childNodes];
    busyStates.set(button, original);
    button.replaceChildren(document.createTextNode(busyLabel));
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  } else {
    const original = busyStates.get(button);
    if (original) {
      button.replaceChildren(...original);
      busyStates.delete(button);
    }
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}
