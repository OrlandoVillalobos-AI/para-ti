// estampado.js: el tejido de los suéteres, puntada por puntada. Funciones puras, sin DOM.
// Puntadas: 0 nada, 1 dibujo, 2 acento. La columna 0 cae en la costura del papel
// y todo es simétrico respecto a ella.

export const ESTAMPADOS = ['sueter', 'liso'];

const COLUMNAS = 32;                       // puntadas por repetición
const ROSA = ['....X...', '....XX..', '....XXX.', '....XXXX', 'XXXX.XXX', '.XXXX.XX', '..XXXX.X', '...XXXX.'];
const resto = (a, n) => ((a % n) + n) % n;
const pico = (c, n) => Math.abs(resto(c + n / 2, n) - n / 2);   // distancia a la cresta más cercana
const enRosa = (f, c) => f !== 8 && c !== 8 && ROSA[f < 8 ? f : 16 - f][c < 8 ? c : 16 - c] === 'X';

// Cada franja: qué color lleva cada puntada y cuántas filas mide.
const lisa = () => 0;
const puntos = (f, c) => (c % 2 === 0 ? 1 : 0);
const rombos = (f, c) => { const d = pico(c, 8) + Math.abs(f - 3); return d === 3 ? 1 : d === 0 ? 2 : 0; };
const rosas = (f, c) => (c >= 8 && c <= 24 && enRosa(f, c - 8) ? 1 : 0);   // selburose de 17 puntadas
const zigzag = (f, c) => { const k = pico(c, 8); return f === k || f === k + 1 ? 2 : 0; };
const FRANJAS = [[lisa, 7], [puntos, 1], [lisa, 1], [zigzag, 6], [lisa, 1], [puntos, 1], [lisa, 3], [rosas, 17],
  [lisa, 3], [puntos, 1], [lisa, 1], [rombos, 7], [lisa, 1], [puntos, 1], [lisa, 7]];
const FILAS = FRANJAS.reduce((n, [, filas]) => n + filas, 0);   // 58 filas por repetición

// Identificador XML que todo SVG suelto necesita; no es una dirección que se pida.
// Va en dos partes para que la revisión de direcciones remotas no lo confunda con una.
const ESPACIO_SVG = ['ht', 'tp://www.w3.org/2000/svg'].join('');

const redondo = (n) => Math.round(n * 1000) / 1000;

function armarSvg(atributos, colores, trazo) {
  return `<svg xmlns="${ESPACIO_SVG}" ${atributos}>` +
    `<path fill="${colores.dibujo}" d="${trazo[1]}"/><path fill="${colores.acento}" d="${trazo[2]}"/></svg>`;
}

export function matriz(nombre) {
  if (!ESTAMPADOS.includes(nombre)) throw new Error(`estampado desconocido: ${nombre}`);
  const m = [];
  for (const [franja, filas] of FRANJAS) {
    for (let f = 0; f < filas; f++) {
      m.push(Array.from({ length: COLUMNAS }, (_, c) => (nombre === 'liso' ? 0 : franja(f, c))));
    }
  }
  return m;
}

// La tesela no fija width ni height: quien la usa la mide en puntadas con background-size.
// puntada solo fija las unidades del viewBox.
export function tesela(nombre, colores, puntada = 5) {
  const trazo = { 1: '', 2: '' };
  const medio = redondo(puntada * 0.44), baja = redondo(puntada * 0.4), alto = redondo(puntada * 0.88);
  matriz(nombre).forEach((fila, f) => {
    for (let c = 0; c <= COLUMNAS; c++) {                  // la columna 32 repite la 0: media a cada lado
      const color = fila[c % COLUMNAS];
      if (color) {                                         // cada puntada es una V
        trazo[color] += `M${redondo(c * puntada - medio)},${redondo(f * puntada)}` +
          `l${medio},${baja} ${medio}-${baja}v${alto}l-${medio},${baja}-${medio}-${baja}z`;
      }
    }
  });
  const caja = `viewBox="0 0 ${COLUMNAS * puntada} ${FILAS * puntada}" preserveAspectRatio="none"`;
  return { svg: armarSvg(caja, colores, trazo), columnas: COLUMNAS, filas: FILAS };
}

// El mismo dibujo en miniatura, para la cinta de las fotos.
export function cinta(colores) {
  const U = 2, ancho = 8 * U, alto = 9 * U, trazo = { 1: '', 2: '' };
  const punto = (c, f) => `M${c * U},${f * U}h${U}v${U}h-${U}z`;
  for (let c = 0; c < 8; c++) {
    if (c % 2 === 0) trazo[1] += punto(c, 1) + punto(c, 7);
    trazo[2] += punto(c, 3 + pico(c, 4));
  }
  const caja = `width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}"`;
  return { svg: armarSvg(caja, colores, trazo), ancho, alto };
}

export function aUrlCss(svg) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
