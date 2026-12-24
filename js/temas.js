// temas.js: temas incluidos, validación del diseño y aplicación como variables CSS.

import { ESTAMPADOS, tesela, cinta, aUrlCss } from './estampado.js';

export const TEMAS = {
  posada: {
    colores: { envoltura: '#8FA58A', dibujo: '#F4EFE3', acento: '#BF2F58', papel: '#F7F5EE', tinta: '#25302A', secundario: '#5E7862' },
    estampado: 'sueter',
    tipografia: { titulos: 'Sorts Mill Goudy', mano: 'Square Peg' },
    fotos: { giro: 1, borde: 8, cinta: true },
    detalles: { revelado: true, separadoresDeAnio: true, contador: true },
    textos: {
      instruccion: 'Jala el listón',
      instruccionConCandado: 'Escribe la palabra y jala el listón',
      error: 'Esa no es. Intenta otra vez.',
      sinConexion: 'No hay conexión. Toca el moño para intentar otra vez.',
      envolver: 'Volver a envolver',
    },
  },
};

export const FUENTES = {
  'Sorts Mill Goudy': { respaldo: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif' },
  'Square Peg': { respaldo: '"Bradley Hand", "Segoe Print", cursive' },
};

const NUMEROS = { giro: [0, 3], borde: [0, 14] };
const LARGO_DE_TEXTO = 80;

const tiene = (objeto, clave) => Object.prototype.hasOwnProperty.call(objeto, clave);
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const esColor = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const esBooleano = (v) => typeof v === 'boolean';
const esFuente = (v) => typeof v === 'string' && tiene(FUENTES, v);
const esTexto = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= LARGO_DE_TEXTO;
const enRango = ([min, max]) => (v) => typeof v === 'number' && v >= min && v <= max;

// Copia de `base` donde cada clave conocida toma el valor pedido solo si es válido.
function mezclar(base, pedido, valida) {
  const salida = {};
  for (const clave of Object.keys(base)) {
    const valor = esObjeto(pedido) && tiene(pedido, clave) ? pedido[clave] : undefined;
    salida[clave] = valida(valor, clave) ? valor : base[clave];
  }
  return salida;
}

// Objeto parcial o undefined -> diseño completo y válido (siempre una copia nueva).
export function resolverDiseno(entrada) {
  const pedido = esObjeto(entrada) ? entrada : {};
  const tema = typeof pedido.tema === 'string' && tiene(TEMAS, pedido.tema) ? pedido.tema : 'posada';
  const base = TEMAS[tema];
  return {
    tema,
    colores: mezclar(base.colores, pedido.colores, esColor),
    estampado: ESTAMPADOS.includes(pedido.estampado) ? pedido.estampado : base.estampado,
    tipografia: mezclar(base.tipografia, pedido.tipografia, esFuente),
    fotos: mezclar(base.fotos, pedido.fotos, (v, clave) => (clave === 'cinta' ? esBooleano(v) : enRango(NUMEROS[clave])(v))),
    detalles: mezclar(base.detalles, pedido.detalles, esBooleano),
    textos: mezclar(base.textos, pedido.textos, esTexto),
  };
}

const canales = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const aHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mezcla = (a, b, parteDeB) => {
  const otro = canales(b);
  return aHex(canales(a).map((v, i) => v * (1 - parteDeB) + otro[i] * parteDeB));
};

// Tono para pliegues: menos luz y un poco más de saturación. Las tres constantes están
// ajustadas para que el frambuesa de posada dé el pliegue aprobado (#98213F).
export function sombraDe(hex) {
  const [r, g, b] = canales(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const luz = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * luz - 1));
  let tono = 0;                                             // en grados
  if (d !== 0) {
    if (max === r) tono = 60 * ((g - b) / d);
    else if (max === g) tono = 60 * ((b - r) / d + 2);
    else tono = 60 * ((r - g) / d + 4);
  }
  const l = luz * 0.777;
  const s = Math.min(1, sat * 1.064);
  const h = tono + 2;
  const a = s * Math.min(l, 1 - l);
  const canal = (n) => {
    const k = (((n + h / 30) % 12) + 12) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return aHex([canal(0), canal(8), canal(4)]);
}

// raiz = document.documentElement. diseno: el que entrega resolverDiseno.
export function aplicarDiseno(diseno, raiz) {
  const { colores, estampado, tipografia, fotos } = diseno;
  const hilos = { dibujo: colores.dibujo, acento: colores.acento };
  const tejido = tesela(estampado, hilos, 5);
  const liso = estampado === 'liso';
  const letra = (nombre) => `"${nombre}", ${FUENTES[nombre].respaldo}`;
  const variables = {
    '--envoltura': colores.envoltura,
    '--dibujo': colores.dibujo,
    '--acento': colores.acento,
    '--acento-sombra': sombraDe(colores.acento),
    '--papel': colores.papel,
    '--tinta': colores.tinta,
    '--secundario': colores.secundario,
    '--secundario-letra': mezcla(colores.secundario, colores.tinta, 0.1),
    '--letra': letra(tipografia.titulos),
    '--mano': letra(tipografia.mano),
    '--giro': `${fotos.giro}deg`,
    '--borde': `${fotos.borde}px`,
    '--tejido': liso ? 'none' : aUrlCss(tejido.svg),
    '--tejido-ancho': String(tejido.columnas),             // en puntadas
    '--tejido-alto': String(tejido.filas),
    '--cinta': liso ? 'none' : aUrlCss(cinta(hilos).svg),
    '--col': 'min(100vw, 430px)',
  };
  for (const [nombre, valor] of Object.entries(variables)) raiz.style.setProperty(nombre, valor);

  // Barras del navegador: color de la envoltura mientras está cerrado, del papel ya abierto.
  const meta = raiz.ownerDocument && raiz.ownerDocument.querySelector('meta[name="theme-color"]');
  if (meta) {
    const abierto = raiz.classList && raiz.classList.contains('abierto');
    meta.content = abierto ? colores.papel : colores.envoltura;
  }
}
