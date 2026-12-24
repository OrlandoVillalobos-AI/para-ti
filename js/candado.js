// Cifrado y descifrado del regalo. Lo usan la página y las herramientas.
// Sin importaciones: solo WebCrypto, disponible en el navegador y en Node.

export const FORMATO = 1;
export const NORMALIZACION = 1;
export const ITERACIONES_MINIMAS = 600000;

export class ErrorDeLlave extends Error {}     // la etiqueta GCM no valida
export class ErrorDeFormato extends Error {}   // archivo de menos de 28 bytes o hex inválido
export class ErrorDePalabra extends Error {}   // palabra vacía tras normalizar

const LARGO_IV = 12;
const LARGO_ETIQUETA = 16;

const aUtf8 = (texto) => new TextEncoder().encode(texto);

// Sin tildes ni mayúsculas; solo quedan letras y dígitos.
export function normalizar(palabra) {
  return palabra
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function hexABytes(hex) {
  if (typeof hex !== 'string' || !/^(?:[0-9a-f]{2})*$/i.test(hex)) {
    throw new ErrorDeFormato('hex inválido');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function bytesAHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function derivarLlave(secreto, palabra, sal, iteraciones, opciones = {}) {
  const { extraible = false, usos = ['decrypt'] } = opciones;
  const limpia = normalizar(palabra);
  if (!limpia) throw new ErrorDePalabra('palabra vacía');

  // material = secreto del enlace seguido de la palabra
  const bytesPalabra = aUtf8(limpia);
  const material = new Uint8Array(secreto.length + bytesPalabra.length);
  material.set(secreto, 0);
  material.set(bytesPalabra, secreto.length);

  const base = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    base,
    { name: 'AES-GCM', length: 256 },
    extraible,
    usos,
  );
}

// Ata cada archivo a su sellado y a su nombre lógico.
export function datoAutenticado(sello, nombre) {
  return aUtf8(`regalo/1\n${sello}\n${nombre}`);
}

function parametros(iv, sello, nombre) {
  return { name: 'AES-GCM', iv, additionalData: datoAutenticado(sello, nombre), tagLength: LARGO_ETIQUETA * 8 };
}

export async function sellar(llave, claro, sello, nombre) {
  const iv = crypto.getRandomValues(new Uint8Array(LARGO_IV));
  const cifrado = await crypto.subtle.encrypt(parametros(iv, sello, nombre), llave, claro);
  const sellado = new Uint8Array(LARGO_IV + cifrado.byteLength);
  sellado.set(iv, 0);
  sellado.set(new Uint8Array(cifrado), LARGO_IV);
  return sellado;
}

export async function abrir(llave, sellado, sello, nombre) {
  if (sellado.length < LARGO_IV + LARGO_ETIQUETA) throw new ErrorDeFormato('archivo demasiado corto');
  const iv = sellado.subarray(0, LARGO_IV);
  const cifrado = sellado.subarray(LARGO_IV);
  try {
    return new Uint8Array(await crypto.subtle.decrypt(parametros(iv, sello, nombre), llave, cifrado));
  } catch (error) {
    if (error && error.name === 'OperationError') throw new ErrorDeLlave('la llave no abre este archivo');
    throw error;
  }
}
