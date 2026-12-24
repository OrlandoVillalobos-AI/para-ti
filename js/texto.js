// texto.js: funciones puras sobre los textos del regalo. No toca el DOM.

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

// La fecha se parte a mano: con new Date('2000-01-02') la zona horaria puede correr el día.
function partes(iso) {
  const [anio, mes, dia] = String(iso).split('-').map(Number);
  return { anio, mes, dia };
}

export function fechaLarga(iso) {
  const { anio, mes, dia } = partes(iso);
  return `${dia} de ${MESES[mes - 1]} de ${anio}`;
}

export function anioDe(iso) {
  return partes(iso).anio;
}

// Se comparan los dos días de calendario en UTC, donde todos duran 24 horas.
export function diasJuntos(desdeIso, hoy) {
  const { anio, mes, dia } = partes(desdeIso);
  const inicio = Date.UTC(anio, mes - 1, dia);
  const fin = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((fin - inicio) / 86400000);
}

export function sinHuerfanas(texto) {
  return String(texto).replace(/(\S)\s+(\S+)\s*$/, '$1\u00a0$2');
}

// Índices de párrafo tras los que se dobla la carta: los límites más cercanos a 1/3 y 2/3.
export function doblecesDe(parrafos) {
  if (parrafos.length < 3) return [];
  let suma = 0;
  const limites = parrafos.map((p) => (suma += p.length)).slice(0, -1);
  const masCercano = (meta) => limites.reduce(
    (mejor, valor, i) => (Math.abs(valor - meta) < Math.abs(limites[mejor] - meta) ? i : mejor), 0);
  return [...new Set([masCercano(suma / 3), masCercano((suma * 2) / 3)])];
}

export function rellenar(plantilla, datos) {
  return String(plantilla).replace(/\{(\w+)\}/g, (hueco, clave) =>
    (Object.prototype.hasOwnProperty.call(datos, clave) ? String(datos[clave]) : hueco));
}

// Parte una nota en frases sin quitar ni un carácter: unidas, dan el texto original.
export function frases(texto) {
  const todo = String(texto);
  const corte = /[.!?…]+["'”’»)\]]*\s+/g;
  const salida = [];
  let desde = 0;
  while (corte.exec(todo)) {
    salida.push(todo.slice(desde, corte.lastIndex));
    desde = corte.lastIndex;
  }
  if (desde < todo.length) salida.push(todo.slice(desde));
  return salida;
}
