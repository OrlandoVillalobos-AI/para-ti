// Datos del regalo en el navegador: manifiesto, descargas, descifrado y llave recordada.

import {
  abrir, derivarLlave, hexABytes, FORMATO, NORMALIZACION, ITERACIONES_MINIMAS,
} from './candado.js';

export class ErrorDeRed extends Error {}      // no llegó, llegó incompleto o tardó demasiado
export class ErrorDeVersion extends Error {}  // manifiesto que esta página no entiende o no acepta

const TOPE_DESCARGA = 30000;  // ms por intento, cuerpo incluido
const TOPE_MEMORIA = 1500;    // ms por operación de IndexedDB
const HEX_SECRETO = /^[0-9a-f]{32}$/i;

const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms));
const aTexto = (bytes) => new TextDecoder().decode(bytes);

function conTope(promesa, ms) {
  let reloj;
  const tope = new Promise((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new Error('tiempo agotado')), ms);
  });
  return Promise.race([promesa, tope]).finally(() => clearTimeout(reloj));
}

// Una petición con tope de tiempo. Todo lo que falle aquí es de red.
async function pedir(traer, ruta, cache, tope) {
  const control = new AbortController();
  const peticion = (async () => {
    const respuesta = await traer(ruta, { cache, signal: control.signal });
    if (respuesta.status !== 200) throw new Error(`respuesta ${respuesta.status}`);
    return new Uint8Array(await respuesta.arrayBuffer());
  })();
  try {
    return await conTope(peticion, tope);
  } catch {
    control.abort();
    throw new ErrorDeRed(`no se pudo traer ${ruta}`);
  }
}

// El fragmento gana; si no trae el secreto, se mira ?k=.
export function leerSecreto(ubicacion) {
  const { hash = '', search = '' } = ubicacion;
  const candidatos = [hash.replace(/^#/, ''), new URLSearchParams(search).get('k')];
  const hex = candidatos.find((texto) => HEX_SECRETO.test(texto || ''));
  return hex ? hexABytes(hex) : null;
}

const esObjeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const esHex = (v, largo) => typeof v === 'string' && v.length === largo * 2 && /^[0-9a-f]+$/i.test(v);
const esArchivo = (v) => esObjeto(v) && typeof v.ruta === 'string' && v.ruta !== ''
  && Number.isInteger(v.bytes) && v.bytes >= 0;

export function validarManifiesto(m, opciones = {}) {
  const { minimo = ITERACIONES_MINIMAS } = opciones;
  const exigir = (vale, campo) => {
    if (!vale) throw new ErrorDeVersion(`manifiesto no válido: ${campo}`);
  };
  exigir(esObjeto(m), 'objeto');
  exigir(m.formato === FORMATO, 'formato');
  exigir(m.normalizacion === NORMALIZACION, 'normalizacion');
  for (const campo of ['candado', 'ensayo', 'recordar']) exigir(typeof m[campo] === 'boolean', campo);
  exigir(esHex(m.sello, 8), 'sello');
  exigir(esObjeto(m.etiqueta) && typeof m.etiqueta.para === 'string' && typeof m.etiqueta.de === 'string', 'etiqueta');
  exigir(typeof m.pista === 'string', 'pista');
  exigir(esObjeto(m.archivos) && esArchivo(m.archivos.contenido), 'archivos');
  exigir(Object.values(m.archivos).every(esArchivo), 'archivos');
  if (m.candado) {
    const { kdf } = m;
    exigir(esObjeto(kdf) && kdf.nombre === 'PBKDF2' && kdf.hash === 'SHA-256', 'kdf');
    exigir(Number.isInteger(kdf.iteraciones) && kdf.iteraciones >= minimo, 'iteraciones');
    exigir(esHex(kdf.sal, 16), 'sal');
  }
  return m;
}

export async function traerManifiesto(traer = fetch, opciones = {}) {
  const { tope = TOPE_DESCARGA } = opciones;
  const bytes = await pedir(traer, 'datos/manifiesto.json', 'no-store', tope);
  let manifiesto;
  try {
    manifiesto = JSON.parse(aTexto(bytes));
  } catch {
    throw new ErrorDeRed('el manifiesto llegó incompleto');
  }
  return validarManifiesto(manifiesto, opciones);
}

export function crearAlmacen(manifiesto, traer = fetch, esperas = [1000, 3000, 8000], tope = TOPE_DESCARGA) {
  const descargas = new Map();  // nombre -> promesa de sus bytes
  const fallidos = new Set();   // nombres que ya fallaron: se piden saltando la caché
  const fila = [];              // nombres que esperan precarga
  let activas = 0;

  async function descargar(nombre) {
    const { ruta, bytes: largo } = manifiesto.archivos[nombre];
    for (let intento = 0; ; intento++) {
      try {
        const datos = await pedir(traer, ruta, fallidos.has(nombre) ? 'reload' : 'default', tope);
        if (datos.length !== largo) throw new ErrorDeRed(`${ruta} llegó incompleto`);
        return datos;
      } catch (error) {
        fallidos.add(nombre);
        if (intento >= esperas.length) throw error;
        await pausa(esperas[intento]);
      }
    }
  }

  function bytes(nombre) {
    if (!Object.prototype.hasOwnProperty.call(manifiesto.archivos, nombre)) {
      return Promise.reject(new ErrorDeVersion(`el manifiesto no trae ${nombre}`));
    }
    let descarga = descargas.get(nombre);
    if (!descarga) {
      descarga = descargar(nombre);
      descargas.set(nombre, descarga);
      descarga.catch(() => descargas.delete(nombre));
    }
    return descarga;
  }

  async function trabajar() {
    activas++;
    while (fila.length) {
      try {
        await bytes(fila.shift());
      } catch {
        // el error le llegará a quien pida ese archivo
      }
    }
    activas--;
  }

  function precargar(nombres) {
    fila.push(...nombres);
    while (activas < 2 && fila.length) trabajar();
  }

  return { bytes, precargar };
}

export async function llaveDe(manifiesto, secreto, palabra) {
  const { sal, iteraciones } = manifiesto.kdf;
  return derivarLlave(secreto, palabra, hexABytes(sal), iteraciones);
}

async function claroDe(manifiesto, almacen, llave, nombre) {
  const datos = await almacen.bytes(nombre);
  return manifiesto.candado ? abrir(llave, datos, manifiesto.sello, nombre) : datos;
}

export async function abrirContenido(manifiesto, almacen, llave) {
  return JSON.parse(aTexto(await claroDe(manifiesto, almacen, llave, 'contenido')));
}

const direcciones = new WeakMap();  // almacén -> (archivo -> promesa de su dirección)

async function direccionDe(manifiesto, almacen, llave, archivo) {
  const nombre = `foto:${archivo}`;
  const claro = await claroDe(manifiesto, almacen, llave, nombre);
  if (!manifiesto.candado) return manifiesto.archivos[nombre].ruta;
  return URL.createObjectURL(new Blob([claro], { type: 'image/jpeg' }));
}

export async function abrirFoto(manifiesto, almacen, llave, archivo) {
  let porArchivo = direcciones.get(almacen);
  if (!porArchivo) direcciones.set(almacen, (porArchivo = new Map()));
  let direccion = porArchivo.get(archivo);
  if (!direccion) {
    direccion = direccionDe(manifiesto, almacen, llave, archivo);
    porArchivo.set(archivo, direccion);
    direccion.catch(() => porArchivo.delete(archivo));
  }
  return direccion;
}

// Una operación sobre la base 'regalo', almacén 'llaves'. Abre y cierra cada vez.
function enBase(modo, operacion) {
  return new Promise((listo, fallo) => {
    const pedido = indexedDB.open('regalo', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('llaves');
    pedido.onerror = () => fallo(pedido.error);
    pedido.onsuccess = () => {
      const base = pedido.result;
      const cerrar = (fin, valor) => {
        base.close();
        fin(valor);
      };
      try {
        const transaccion = base.transaction('llaves', modo);
        const peticion = operacion(transaccion.objectStore('llaves'));
        transaccion.oncomplete = () => cerrar(listo, peticion.result);
        transaccion.onabort = () => cerrar(fallo, transaccion.error);
      } catch (error) {
        cerrar(fallo, error);
      }
    };
  });
}

// Recordar es comodidad: si la base falta, tarda o falla, se sigue como si nada.
async function conMemoria(modo, operacion) {
  try {
    return await conTope(enBase(modo, operacion), TOPE_MEMORIA);
  } catch {
    return null;
  }
}

export const memoria = {
  async leer(sello) {
    return (await conMemoria('readonly', (llaves) => llaves.get(sello))) ?? null;
  },
  async guardar(sello, llave) {
    await conMemoria('readwrite', (llaves) => llaves.put(llave, sello));
  },
  async olvidar(sello) {
    await conMemoria('readwrite', (llaves) => llaves.delete(sello));
  },
};
