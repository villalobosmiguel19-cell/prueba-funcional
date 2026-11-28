/**
 * Exportación CSV compatible con Excel.
 *
 * Protecciones aplicadas:
 *  - BOM UTF-8 y delimitador `;` para Excel en español.
 *  - Comillas dobles escapadas y campos multilínea entre comillas.
 *  - Neutralización de fórmulas: todo valor que empiece con = + - @ (o tab/CR)
 *    se prefija con un apóstrofo para que Excel lo trate como texto.
 */

export const CSV_COLUMNS = Object.freeze([
  { key: 'code', label: 'Código' },
  { key: 'occurredAt', label: 'Fecha y hora' },
  { key: 'statusLabel', label: 'Estado' },
  { key: 'plantName', label: 'Planta' },
  { key: 'areaName', label: 'Área' },
  { key: 'sector', label: 'Sector' },
  { key: 'location', label: 'Ubicación específica' },
  { key: 'categoryName', label: 'Categoría' },
  { key: 'priorityName', label: 'Prioridad' },
  { key: 'responsibleName', label: 'Responsable' },
  { key: 'description', label: 'Descripción' },
  { key: 'observations', label: 'Observaciones' },
  { key: 'photoCount', label: 'Fotografías' },
  { key: 'createdAt', label: 'Registrado' },
  { key: 'updatedAt', label: 'Actualizado' },
]);

const FORMULA_START = /^[\u0000-\u0020]*[=+\-@\t\r]/;

function plain(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

/** Convierte un instante ISO a fecha local legible por Excel (YYYY-MM-DD HH:mm). */
export function excelDateTime(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value.replace('T', ' ');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return plain(value);
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Neutraliza fórmulas y quita caracteres de control que rompen el CSV. */
export function sanitizeCsvValue(value) {
  let text = plain(value).replace(/\u0000/g, '').replace(/\r\n|\r|\n/g, ' ');
  text = text.replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (FORMULA_START.test(text)) text = `'${text}`;
  return text;
}

export function escapeCsvValue(value) {
  const text = sanitizeCsvValue(value);
  if (/[;"\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Construye el contenido CSV completo (con BOM) a partir de hallazgos decorados. */
export function buildCsv(findings, { header = true } = {}) {
  const rows = [];
  if (header) rows.push(CSV_COLUMNS.map((column) => escapeCsvValue(column.label)).join(';'));
  for (const finding of findings || []) {
    rows.push(
      CSV_COLUMNS.map((column) => {
        if (column.key === 'occurredAt' || column.key === 'createdAt' || column.key === 'updatedAt') {
          return escapeCsvValue(excelDateTime(finding[column.key]));
        }
        return escapeCsvValue(finding[column.key]);
      }).join(';'),
    );
  }
  return `\ufeff${rows.join('\r\n')}\r\n`;
}

export function csvFileName(now = new Date()) {
  const pad = (number) => String(number).padStart(2, '0');
  return `hallazgos-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.csv`;
}
