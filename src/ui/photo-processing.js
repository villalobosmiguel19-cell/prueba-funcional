/**
 * Preparación de fotografías en el navegador.
 *
 * Cada imagen se decodifica respetando su orientación EXIF, se reduce a un
 * máximo de 1600 px de lado y se recomprime a JPEG (~72 %) para que quepa en
 * IndexedDB. También se genera una miniatura de 320 px para las galerías.
 */

import { LIMITS } from '../core/config.js';
import { AppError } from '../core/errors.js';
import { formatBytes } from '../core/format.js';

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const THUMB_QUALITY = 0.6;

export function isImageFile(file) {
  if (!file) return false;
  if (typeof file.type === 'string' && file.type.startsWith('image/')) return true;
  return !file.type && IMAGE_EXTENSION.test(String(file.name || ''));
}

function baseName(name) {
  return String(name || 'fotografia')
    .replace(/\.[^.]+$/, '')
    .slice(0, 120) || 'fotografia';
}

async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        /* seguimos con <img> */
      }
    }
  }
  return decodeWithImageElement(file);
}

function decodeWithImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new AppError(
          `No se pudo leer «${file.name}». Si es una foto HEIC del iPhone, cambia el formato de cámara a «Más compatible» o compártela desde la galería.`,
        ),
      );
    };
    image.src = url;
  });
}

function scaledCanvas(source, maxEdge) {
  const width = Number(source.width) || 0;
  const height = Number(source.height) || 0;
  if (!width || !height) throw new AppError('La imagen no tiene dimensiones válidas.');
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new AppError('Este navegador no pudo procesar la imagen.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  return { canvas, width: targetWidth, height: targetHeight };
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new AppError('No se pudo comprimir la fotografía. Intenta con otra imagen.'));
      },
      'image/jpeg',
      quality,
    );
  });
}

function tooLargeMessage(file) {
  return `«${file.name}» pesa ${formatBytes(file.size)} y supera el máximo de ${formatBytes(
    LIMITS.maxSourcePhotoBytes,
  )} antes de comprimir. Tómala con menor resolución.`;
}

/**
 * Procesa un archivo y devuelve el registro listo para `photos.addPhotos`.
 * @returns {Promise<{ name: string, type: string, width: number, height: number, blob: Blob, thumbBlob: Blob|null }>}
 */
export async function preparePhoto(file) {
  if (!isImageFile(file)) {
    throw new AppError(`«${file?.name || 'archivo'}» no es una imagen compatible.`);
  }
  if (file.size > LIMITS.maxSourcePhotoBytes) throw new AppError(tooLargeMessage(file));

  const source = await decodeImage(file);
  try {
    let { canvas, width, height } = scaledCanvas(source, LIMITS.photoMaxEdge);
    let blob = await canvasToBlob(canvas, LIMITS.photoQuality);

    if (blob.size > LIMITS.maxPhotoBytes) {
      const smaller = scaledCanvas(source, 1200);
      blob = await canvasToBlob(smaller.canvas, 0.55);
      width = smaller.width;
      height = smaller.height;
    }
    if (blob.size > LIMITS.maxPhotoBytes) {
      throw new AppError(`«${file.name}» sigue siendo demasiado grande después de comprimirla.`);
    }

    let thumbBlob = null;
    try {
      const thumb = scaledCanvas(source, LIMITS.thumbnailMaxEdge);
      thumbBlob = await canvasToBlob(thumb.canvas, THUMB_QUALITY);
    } catch {
      thumbBlob = null;
    }

    return {
      name: `${baseName(file.name)}.jpg`,
      type: 'image/jpeg',
      width,
      height,
      blob,
      thumbBlob,
    };
  } finally {
    source.close?.();
  }
}

/**
 * Procesa varios archivos en serie (evita saturar la memoria del teléfono).
 * @param {FileList|File[]} files
 * @param {{ limit?: number, onProgress?: (done: number, total: number) => void }} options
 */
export async function preparePhotos(files, { limit = LIMITS.maxPhotosPerFinding, onProgress } = {}) {
  const list = [...(files || [])];
  if (list.length === 0) return [];
  if (list.length > limit) {
    throw new AppError(
      `Solo puedes agregar ${limit} fotografía${limit === 1 ? '' : 's'} más a este hallazgo.`,
    );
  }
  const prepared = [];
  for (let index = 0; index < list.length; index += 1) {
    onProgress?.(index, list.length);
    prepared.push(await preparePhoto(list[index]));
  }
  onProgress?.(list.length, list.length);
  return prepared;
}

/** Convierte un Blob de imagen en una URL temporal para mostrarla. */
export function previewUrl(blob) {
  return blob ? URL.createObjectURL(blob) : '';
}
