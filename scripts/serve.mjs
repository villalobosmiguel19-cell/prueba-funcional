/**
 * Servidor estático mínimo para probar la PWA en el navegador o el teléfono.
 *
 * Uso:
 *   npm run serve                 → http://127.0.0.1:4173
 *   npm run serve -- --port 8080  → otro puerto
 *   npm run serve -- --host 0.0.0.0  → accesible desde la red local (teléfono)
 *
 * No usa dependencias: solo Node.js.
 */

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_PORT = 4173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function readArg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  const prefixed = process.argv.find((arg) => arg.startsWith(`--${name}=`));
  if (prefixed) return prefixed.split('=').slice(1).join('=');
  return fallback;
}

const port = Number(readArg('port', process.env.PORT || DEFAULT_PORT));
const host = readArg('host', process.env.HOST || '127.0.0.1');

function sendText(response, status, text) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(text);
}

const server = createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(response, 405, 'Método no permitido. Usa GET.');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname);
  } catch {
    sendText(response, 400, 'Solicitud inválida.');
    return;
  }

  let filePath = resolve(ROOT, `.${pathname}`);
  if (!filePath.startsWith(ROOT + sep) && filePath !== ROOT) {
    sendText(response, 403, 'Acceso denegado.');
    return;
  }

  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = resolve(filePath, 'index.html');
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    sendText(response, 404, `No encontrado: ${pathname}`);
    return;
  }

  const extension = extname(filePath).toLowerCase();
  const type = MIME_TYPES[extension] || 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  };

  if (request.method === 'HEAD') {
    response.writeHead(200, { ...headers, 'Content-Length': statSync(filePath).size });
    response.end();
    return;
  }

  response.writeHead(200, headers);
  createReadStream(filePath)
    .on('error', () => sendText(response, 500, 'Error al leer el archivo.'))
    .pipe(response);
});

function localAddresses() {
  if (host !== '0.0.0.0' && host !== '::') return [];
  const addresses = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address);
    }
  }
  return addresses;
}

server.listen(port, host, () => {
  console.log('Servidor listo para Prueba Funcional');
  console.log(`  Local:   http://127.0.0.1:${port}/`);
  for (const address of localAddresses()) {
    console.log(`  Red:     http://${address}:${port}/`);
  }
  console.log('Detén el servidor con Ctrl+C.');
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`El puerto ${port} ya está en uso. Prueba: npm run serve -- --port ${port + 1}`);
  } else {
    console.error('No se pudo iniciar el servidor:', error.message);
  }
  process.exitCode = 1;
});
