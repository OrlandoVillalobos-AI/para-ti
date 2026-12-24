// interior.js: construye el interior (saludo, recuerdos, contador, carta) y revela las fotos.
// Todo texto entra con textContent.
import {
  fechaLarga, anioDe, diasJuntos, sinHuerfanas, doblecesDe, rellenar, frases,
} from './texto.js';

// Proporción del hueco según el formato; 'natural' usa las medidas de la foto.
const PROPORCION = { normal: '4 / 3', alta: '3 / 4', cuadrada: '1 / 1', chica: '4 / 5' };

// El moñito del final del hilo. Dibujo fijo, sin nada del contenido.
const MONITO = '<svg class="monito" viewBox="-20 -14 40 34" aria-hidden="true" focusable="false">'
  + '<path d="M0,0 C-4.3,-10.3 -17.2,-11.2 -16.3,-3.4 C-15.5,4.3 -6,3.4 0,0 C6,3.4 15.5,4.3 16.3,-3.4 C17.2,-11.2 4.3,-10.3 0,0"/>'
  + '<path d="M0,0 C-1.7,6.9 -5.2,12.9 -9.5,18 M0,0 C1.7,6 4.3,11.2 7.7,15.5"/>'
  + '<circle r="3"/></svg>';

function el(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined && texto !== null) nodo.textContent = texto;
  return nodo;
}

function monito() {
  // Leído como HTML, el SVG sale con su espacio de nombres sin escribir ninguna dirección.
  return new DOMParser().parseFromString(MONITO, 'text/html').body.firstElementChild;
}

// Una foto impresa en papel: marco (la impresión), hueco reservado y pie opcional.
function impresion(foto) {
  const formato = foto.formato || 'normal';
  const marco = el('figure', 'foto ' + formato);
  const hueco = el('div', 'hueco');
  const img = el('img');
  img.alt = foto.alt || '';
  img.decoding = 'async';
  if (foto.foco) img.style.objectPosition = foto.foco;

  let proporcion = PROPORCION[formato] || PROPORCION.normal;
  if (formato === 'natural' && foto.ancho > 0 && foto.alto > 0) {
    proporcion = `${foto.ancho} / ${foto.alto}`;
    if (foto.alto > foto.ancho) marco.classList.add('vertical');
  }
  hueco.style.aspectRatio = proporcion;

  hueco.append(img);
  marco.append(hueco);
  if (foto.pie) marco.append(el('figcaption', 'pie', foto.pie));
  return { archivo: foto.archivo, img, marco };
}

function recuerdo(momento, indice, fotos) {
  // 'par' e 'impar' alternan el giro de las impresiones y el lado de la cinta
  const articulo = el('article', 'recuerdo ' + (indice % 2 ? 'par' : 'impar'));

  const fecha = el('p', 'fecha');
  const tiempo = el('time', '', fechaLarga(momento.fecha));
  tiempo.dateTime = momento.fecha;
  fecha.append(tiempo);
  articulo.append(fecha, el('h2', '', sinHuerfanas(momento.titulo)));

  let anterior = null;
  for (const foto of momento.fotos || []) {
    const una = impresion(foto);
    fotos.push(una);
    if (foto.formato === 'chica' && anterior) {
      // va encimada sobre la anterior: las dos comparten grupo
      const grupo = el('div', 'fotos');
      anterior.replaceWith(grupo);
      grupo.append(anterior, una.marco);
      anterior = null;
    } else {
      articulo.append(una.marco);
      anterior = una.marco;
    }
  }

  if (momento.nota) {
    const nota = el('p', 'nota');
    for (const frase of frases(momento.nota)) nota.append(el('span', '', frase));
    articulo.append(nota);
  }
  return articulo;
}

// Tira del tejido con un renglón debajo: el año o el contador.
function corte(clase, texto) {
  const bloque = el('div', 'corte ' + clase);
  const tira = el('div', 'tira');
  tira.setAttribute('aria-hidden', 'true');
  bloque.append(tira, el('p', '', texto));
  return bloque;
}

function carta(datos) {
  const seccion = el('section', 'carta');
  seccion.setAttribute('aria-label', 'Carta');
  const parrafos = datos.parrafos || [];
  const dobleces = doblecesDe(parrafos);
  let pliego = el('div', 'pliego');
  seccion.append(pliego);
  parrafos.forEach((parrafo, i) => {
    pliego.append(el('p', '', parrafo));
    if (dobleces.includes(i)) {
      pliego = el('div', 'pliego');
      seccion.append(pliego);
    }
  });
  if (datos.firma) pliego.append(el('p', 'firma', datos.firma));
  return seccion;
}

export function construirInterior(contenido, opciones = {}) {
  const { diseno = {}, hoy = new Date() } = opciones;
  const detalles = diseno.detalles || {};
  const fotos = [];

  const columna = el('div', 'interior');
  if (diseno.fotos && diseno.fotos.cinta === false) columna.classList.add('sin-cinta');
  if (detalles.revelado === false) columna.classList.add('sin-revelado');

  const recorrido = el('div', 'recorrido');
  const hilo = el('div', 'hilo');
  hilo.setAttribute('aria-hidden', 'true');

  const saludo = el('header', 'saludo');
  const titulo = el('h1', '', sinHuerfanas(contenido.saludo.titulo));
  titulo.id = 'saludo';
  titulo.tabIndex = -1;
  saludo.append(titulo);
  if (contenido.saludo.linea) saludo.append(el('p', '', sinHuerfanas(contenido.saludo.linea)));
  recorrido.append(hilo, saludo);

  // en orden de fecha; las de un mismo día conservan el orden del archivo
  const momentos = [...contenido.momentos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  let anio = null;
  momentos.forEach((momento, i) => {
    const este = anioDe(momento.fecha);
    if (anio !== null && este !== anio && detalles.separadoresDeAnio !== false) {
      recorrido.append(corte('anio', String(este)));
    }
    anio = este;
    recorrido.append(recuerdo(momento, i, fotos));
  });

  if (contenido.desde && contenido.contador && detalles.contador !== false) {
    const dias = diasJuntos(contenido.desde, hoy);
    recorrido.append(corte('contador', rellenar(contenido.contador, { dias })));
  }
  recorrido.append(monito());
  columna.append(recorrido);

  if (contenido.carta) columna.append(carta(contenido.carta));

  const envolver = el('button', '', (diseno.textos && diseno.textos.envolver) || 'Volver a envolver');
  envolver.type = 'button';
  envolver.id = 'envolver';
  columna.append(envolver);

  const nodo = document.createDocumentFragment();
  nodo.append(columna);
  return { nodo, fotos };
}

/* ── Revelado ── */

// Resuelve cuando la imagen está lista para pintarse.
function decodificar(img) {
  return new Promise((bien, mal) => {
    const porEventos = () => {
      const fallar = () => mal(new Error('foto ilegible'));
      if (img.complete) {
        if (img.naturalWidth > 0) bien(); else fallar();
        return;
      }
      img.addEventListener('load', () => bien(), { once: true });
      img.addEventListener('error', fallar, { once: true });
    };
    // decode() a veces rechaza imágenes sanas; en ese caso deciden los eventos de carga
    if (typeof img.decode === 'function') img.decode().then(bien, porEventos);
    else porEventos();
  });
}

export function crearRevelado(opciones) {
  const { fotos, traerFoto, margen = 1.5 } = opciones;
  const lista = fotos.map((f) => ({
    archivo: f.archivo, img: f.img, marco: f.marco,
    carga: null, lista: false, aLaVista: false, boton: null,
  }));
  const porMarco = new Map(lista.map((f) => [f.marco, f]));
  let mirada = null;

  function revelar(f) {
    if (!f.lista || !f.aLaVista) return;
    mirada.unobserve(f.marco);
    // dos cuadros de por medio: el tono pálido se pinta antes de pasar a su color
    requestAnimationFrame(() => requestAnimationFrame(() => f.marco.classList.add('revelada')));
  }

  // La impresión queda en blanco y toda ella es un botón para reintentar.
  function marcarFalla(f) {
    f.marco.classList.add('fallida');
    if (f.boton) return;
    f.boton = el('button', 'reintentar');
    f.boton.type = 'button';
    f.boton.setAttribute('aria-label', 'Volver a cargar la foto');
    f.boton.addEventListener('click', () => { cargar(f); });
    f.marco.append(f.boton);
  }

  function quitarFalla(f) {
    f.marco.classList.remove('fallida');
    if (!f.boton) return;
    f.boton.remove();
    f.boton = null;
  }

  // Una sola carga a la vez por foto; si falla, la siguiente llamada vuelve a intentar.
  function cargar(f) {
    if (!f.carga) {
      f.carga = Promise.resolve()
        .then(() => traerFoto(f.archivo))
        .then((direccion) => {
          f.img.src = direccion;
          return decodificar(f.img);
        })
        .then(() => {
          f.lista = true;
          quitarFalla(f);
          revelar(f);
        }, () => {
          f.carga = null;
          f.img.removeAttribute('src');
          marcarFalla(f);
        });
    }
    return f.carga;
  }

  function preparar(n) {
    return Promise.all(lista.slice(0, n).map(cargar)).then(() => {});
  }

  function encender() {
    if (mirada) return;
    // en píxeles: un porcentaje en rootMargin se mediría contra el ancho
    const lejos = Math.round(window.innerHeight * margen);
    const cercania = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue;
        cercania.unobserve(entrada.target);
        cargar(porMarco.get(entrada.target));
      }
    }, { rootMargin: `${lejos}px 0px` });

    mirada = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        const f = porMarco.get(entrada.target);
        f.aLaVista = entrada.isIntersecting && entrada.intersectionRatio >= 0.25;
        // agotó sus reintentos: al pasar otra vez por ella se vuelve a pedir, sin tocarla
        if (f.aLaVista && f.boton) cargar(f);
        revelar(f);
      }
    }, { threshold: [0, 0.25] });

    for (const f of lista) {
      if (!f.lista) cercania.observe(f.marco);
      mirada.observe(f.marco);
    }
  }

  return { preparar, encender };
}
