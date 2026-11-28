/** Identificadores únicos para registros y fotografías. */

export function newId(prefix = '') {
  const uuid = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : fallbackUuid();
  return prefix ? `${prefix}_${uuid}` : uuid;
}

function fallbackUuid() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Formatea el correlativo legible de un hallazgo (H-000001). */
export function formatFindingCode(sequence) {
  return `H-${String(sequence).padStart(6, '0')}`;
}

/** Extrae el número de un código de hallazgo; 0 si no coincide. */
export function parseFindingSequence(code) {
  const match = /^H-(\d{1,9})$/.exec(String(code || '').trim());
  return match ? Number(match[1]) : 0;
}
