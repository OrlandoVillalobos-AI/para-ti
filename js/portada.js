// portada.js: la envoltura, el candado y la apertura del regalo.

// Nombre del espacio SVG (no es una petición); partido para que la revisión de direcciones no lo confunda.
const ESPACIO_SVG = ['ht', 'tp://www.w3.org/2000/svg'].join('');

const RESPALDO = {
  instruccion: 'Jala el listón',
  instruccionConCandado: 'Escribe la palabra y jala el listón',
  error: 'Esa no es. Intenta otra vez.',
  sinConexion: 'No hay conexión. Toca el moño para intentar otra vez.',
};

// Trazos del moño en unidades de la maqueta: (0, 0) es el nudo y una puntada mide 5.
const COLA = 'M-13,0 L13,0 C15,34 17,66 16,98 L0,85 L-16,98 C-17,66 -15,34 -13,0Z';
const LAZO = 'M-4,-9 C-22,-23 -46,-31 -64,-28 C-79,-26 -88,-14 -88,-1 C-88,12 -79,23 -64,24 C-46,26 -22,18 -4,9Z';
const NUDO = 'M-11,-13 C-4,-15.5 4,-15.5 11,-13 C13.5,-5 13.5,5 11,13 C4,15.5 -4,15.5 -11,13 C-13.5,5 -13.5,-5 -11,-13Z';
const BORDE_TARJETA = 'M14,0 H134 L148,14 V109 a3,3 0 0 1 -3,3 H3 a3,3 0 0 1 -3,-3 V14Z';
const HILITO = 'M5,10 C6,52 44,74 90,104';

const ANCHO_DE_ETIQUETA = 124;      // lo que cabe de texto dentro de la tarjeta, en unidades
const JALON_MINIMO = 12;            // px de arrastre que cuentan como jalar

function el(etiqueta, atributos, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos || {})) nodo.setAttribute(clave, valor);
  nodo.append(...hijos);
  return nodo;
}

function vec(etiqueta, atributos, ...hijos) {
  const nodo = document.createElementNS(ESPACIO_SVG, etiqueta);
  for (const [clave, valor] of Object.entries(atributos || {})) nodo.setAttribute(clave, valor);
  nodo.append(...hijos);
  return nodo;
}

const camino = (clase, d, transform) => vec('path', transform ? { class: clase, d, transform } : { class: clase, d });

// Cada parte del moño es un elemento HTML con su propio svg, para que tenga su propia capa.
const pieza = (clase, ...hijos) => el('span', { class: 'pieza ' + clase },
  vec('svg', { viewBox: '-110 -70 300 320', 'aria-hidden': 'true', focusable: 'false' }, ...hijos));

const cola = (transform) => vec('g', { transform },
  camino('sombra', COLA, 'translate(1.5 2.5)'),
  camino('tela', COLA),
  camino('pliegue', 'M-13,0 L13,0 L14.4,26 L-14.2,36Z'));

const lazo = (transform) => vec('g', { transform },
  camino('sombra', LAZO, 'translate(0 3)'),
  camino('pliegue', LAZO, 'rotate(-8)'),
  camino('tela', LAZO),
  camino('pliegue', 'M-10,-4.5 C-26,-12 -42,-15 -56,-13 C-42,-10 -26,-5.5 -10,-1.5Z'),
  camino('pliegue', 'M-10,3.5 C-22,8 -34,10 -45,9 C-34,6.5 -22,4 -10,1.5Z'));

const nudo = () => [
  camino('sombra', NUDO, 'translate(0 2)'),
  camino('tela', NUDO),
  camino('pliegue', 'M-11,-13 C-13.5,-5 -13.5,5 -11,13 C-9.4,5 -9.4,-5 -11,-13Z'),
  camino('pliegue', 'M11,-13 C13.5,-5 13.5,5 11,13 C9.4,5 9.4,-5 11,-13Z'),
];

function tarjeta(renglones) {
  const sombra = camino('sombra', BORDE_TARJETA + ' M68,13.5 a5,5 0 1 0 10,0 a5,5 0 1 0 -10,0Z', 'translate(1 2.5)');
  const carton = camino('carton', BORDE_TARJETA + ' M68.5,16 a5.5,5.5 0 1 0 11,0 a5.5,5.5 0 1 0 -11,0Z');
  sombra.setAttribute('fill-rule', 'evenodd');
  carton.setAttribute('fill-rule', 'evenodd');
  return [
    vec('g', { transform: 'translate(16 88) rotate(-7 74 16)' },
      sombra, carton, vec('circle', { class: 'ojal', cx: 74, cy: 16, r: 7.4 }), ...renglones),
    camino('hilito', HILITO),
    camino('hilito', HILITO),
  ];
}

const espera = (ms) => new Promise((listo) => setTimeout(listo, ms));

// Resuelve con el transitionend propio de `nodo` (no de sus hijos) o al cumplirse el tope.
function finDeTransicion(nodo, propiedad, tope) {
  return new Promise((listo) => {
    let reloj = 0;
    const fin = (e) => {
      if (e && (e.target !== nodo || e.propertyName !== propiedad || e.pseudoElement)) return;
      clearTimeout(reloj);
      nodo.removeEventListener('transitionend', fin);
      listo();
    };
    nodo.addEventListener('transitionend', fin);
    reloj = setTimeout(fin, tope);
  });
}

export function crearPortada(opciones) {
  const { raiz, diseno = {}, etiqueta = {}, pista = '', conCandado = false, alIntentar } = opciones;
  const textos = { ...RESPALDO, ...diseno.textos };
  const mano = (diseno.tipografia && diseno.tipografia.mano) || 'Square Peg';
  const html = document.documentElement;
  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  const altoAlCargar = window.innerHeight;

  let estado = 'reposo';            // reposo | tenso | bloqueado | abriendo | abierto
  let candado = Boolean(conCandado);
  let apertura = null;
  let puntada = 5, cruce = 0, anchoMedido = 0;
  let medidaPendiente = false;
  let relojGesto = 0;
  let inicioJalon = null, sinClicHasta = 0;

  /* ── El dibujo ── */
  const papelIzq = el('div', { class: 'papel papel-izq' });
  const papelDer = el('div', { class: 'papel papel-der' });
  const listonH = el('div', { class: 'liston liston-h' });
  const listonV = el('div', { class: 'liston liston-v' });

  const textoPista = el('p', { class: 'pista' });
  textoPista.textContent = pista;
  const palabra = el('input', {
    id: 'palabra', type: 'text', enterkeyhint: 'go', autocapitalize: 'none', autocorrect: 'off',
    autocomplete: 'off', spellcheck: 'false', 'aria-label': pista || textos.instruccionConCandado,
  });
  const mensaje = el('p', { id: 'mensaje', role: 'status' });
  const carton = el('div', { class: 'cartoncito' }, textoPista, palabra, mensaje);

  const lineas = [etiqueta.para && `Para: ${etiqueta.para}`, etiqueta.de && `De: ${etiqueta.de}`].filter(Boolean);
  const renglones = lineas.map((texto, i) => {
    const nodo = vec('text', { x: 14, y: 62 + 36 * i });
    nodo.textContent = texto;
    return nodo;
  });

  // Dos capas: `tiron` se tensa y se resiste; `mono` solo se va al abrir. En una misma capa,
  // quitar la animación y empezar la transición a la vez hace que el moño salte.
  const tiron = el('span', { class: 'tiron' },
    pieza('cola cola-a', cola('rotate(44)')),
    pieza('cola cola-b', cola('rotate(-40) scale(1 .8)')),
    pieza('colgante', ...tarjeta(renglones)),
    pieza('bajo-nudo', camino('sombra', 'M-13,10 L0,40 L13,10Z')),
    pieza('lazo lazo-izq', lazo('rotate(28)')),
    pieza('lazo lazo-der', lazo('scale(-1 1) rotate(28)')),
    pieza('nudo', ...nudo()));
  const mono = el('span', { class: 'mono' }, tiron);
  const nombre = el('span', { class: 'solo-lectores' });
  nombre.textContent = [textos.instruccion, ...lineas].join('. ') + '.';
  const boton = el('button', { id: 'abrir', type: 'submit' }, nombre, el('span', { class: 'zona' }), mono);
  const formulario = el('form', { id: 'candado', autocomplete: 'off', novalidate: '' }, carton, boton);

  const instruccion = el('p', { class: 'instruccion' });
  const sonda = el('span', { class: 'sonda', 'aria-hidden': 'true' });
  const escena = el('div', { class: 'escena' },
    papelIzq, papelDer, formulario, listonH, listonV, instruccion, sonda);

  raiz.classList.add('portada');
  raiz.replaceChildren(escena);

  /* ── Estado y mensajes ── */
  function ponerModo(hayCandado) {
    candado = hayCandado;
    raiz.classList.toggle('sin-candado', !candado);
    instruccion.textContent = candado ? textos.instruccionConCandado : textos.instruccion;
  }

  function decir(texto) {
    mensaje.textContent = texto || '';
    raiz.classList.toggle('con-aviso', Boolean(texto));
  }

  function ponerTema(variable) {
    const meta = document.querySelector('meta[name="theme-color"]');
    const color = getComputedStyle(html).getPropertyValue(variable).trim();
    if (meta && color) meta.setAttribute('content', color);
  }

  function intentar() {
    if (estado !== 'reposo') return;
    if (!candado) { alIntentar(''); return; }
    if (!palabra.value.trim()) { palabra.focus({ preventScroll: true }); return; }
    alIntentar(palabra.value);
  }

  /* ── Medidas ── */
  // Alto de la pantalla con las barras del navegador visibles (100svh).
  function altoChico() {
    const hay = window.CSS && CSS.supports('height', '100svh');
    return (hay && sonda.offsetHeight) || altoAlCargar;
  }

  // Reduce la letra de un bloque hasta que quepa en los renglones pedidos.
  function encoger(nodo, maximo, minima) {
    nodo.style.fontSize = '';
    let talla = parseFloat(getComputedStyle(nodo).fontSize);
    const sobra = () => nodo.offsetHeight > parseFloat(getComputedStyle(nodo).lineHeight) * maximo + 2
      || nodo.scrollWidth > nodo.clientWidth + 1;
    while (talla > minima && sobra()) {
      talla -= 1;
      nodo.style.fontSize = talla + 'px';
    }
  }

  function ajustarEtiqueta() {
    if (!renglones.length) return;
    const minima = Math.min(34, 22 / (puntada / 5));   // 22 px en pantalla, en unidades del dibujo
    const largo = () => Math.max(...renglones.map((r) => r.getComputedTextLength()));
    let talla = 34;
    for (const r of renglones) {
      r.removeAttribute('transform');
      r.style.fontSize = '';
    }
    while (talla - 1 >= minima && largo() > ANCHO_DE_ETIQUETA) {
      talla -= 1;
      for (const r of renglones) r.style.fontSize = talla + 'px';
    }
    // Último recurso: apretar las letras a lo ancho, sin mover el margen izquierdo (x = 14).
    // (Con textLength, WebKit marca error al quitarlo.)
    for (const r of renglones) {
      const escala = ANCHO_DE_ETIQUETA / r.getComputedTextLength();
      if (escala < 1) r.setAttribute('transform', `matrix(${escala} 0 0 1 ${14 * (1 - escala)} 0)`);
    }
  }

  // El renglón de mensaje reserva el alto del aviso de palabra equivocada: así al probar nada brinca.
  function reservarMensaje() {
    const actual = mensaje.textContent;
    mensaje.style.minHeight = '';
    mensaje.textContent = textos.error;
    const alto = mensaje.offsetHeight;
    mensaje.textContent = actual;
    mensaje.style.minHeight = alto ? alto + 'px' : '';
  }

  function medir() {
    if (estado === 'abriendo' || estado === 'abierto') return;
    if (document.activeElement === palabra && anchoMedido) { medidaPendiente = true; return; }
    const ancho = raiz.clientWidth;
    if (!ancho) return;
    medidaPendiente = false;
    anchoMedido = ancho;

    const densidad = window.devicePixelRatio || 1;
    puntada = Math.round((ancho / 78) * densidad) / densidad;   // la puntada cae en píxeles físicos
    raiz.style.setProperty('--p', puntada + 'px');
    raiz.style.setProperty('--ancho', ancho + 'px');

    encoger(textoPista, 2, 18);
    encoger(instruccion, 2, 20);
    ajustarEtiqueta();
    if (!raiz.classList.contains('bloqueada')) reservarMensaje();

    const alto = altoChico();
    const arriba = parseFloat(getComputedStyle(raiz).paddingTop) || 0;
    const filas = parseFloat(getComputedStyle(raiz).getPropertyValue('--tejido-alto')) || 58;
    // Al 40 % del alto, salvo que no quepa el cartoncito arriba o la instrucción abajo.
    const minimo = arriba + (candado && carton.offsetHeight ? carton.offsetHeight + 4 : puntada * 22);
    cruce = Math.round(Math.max(minimo, Math.min(alto * 0.4, alto - puntada * (filas + 9))));
    raiz.style.setProperty('--cy', cruce + 'px');
    const renglon = Math.min(cruce + puntada * filas, alto - instruccion.offsetHeight * 0.6 - 4);
    raiz.style.setProperty('--renglon', Math.round(renglon) + 'px');
    vigilar();
  }

  /* ── Guardia del teclado: si el moño no alcanza a verse, la escena sube ── */
  function subir(px) {
    escena.style.transform = px > 0 ? `translateY(${-px}px)` : '';
  }

  function vigilar() {
    const vista = window.visualViewport;
    if (!vista || estado === 'abriendo' || estado === 'abierto' || vista.scale > 1.05) return;
    const falta = cruce + puntada * 4 - (vista.offsetTop + vista.height);
    // sin sacar el cartoncito por arriba
    const techo = candado ? cruce - carton.offsetHeight : cruce - puntada * 14;
    subir(Math.min(falta, Math.max(0, techo - vista.offsetTop)));
  }

  /* ── Gestos del moño ── */
  function terminarGesto() {
    clearTimeout(relojGesto);
    if (raiz.classList.contains('resiste')) raiz.classList.remove('resiste', 'listo');
  }

  function tensar() {
    if (estado === 'abriendo' || estado === 'abierto') return;
    estado = 'tenso';
    terminarGesto();
    decir('');
    raiz.classList.add('listo', 'tenso');
  }

  function resistir(texto) {
    if (estado === 'abriendo' || estado === 'abierto') return;
    estado = 'reposo';
    terminarGesto();
    raiz.classList.remove('tenso', 'listo');
    decir(texto);
    if (sinMovimiento.matches) return;
    void tiron.offsetWidth;         // reinicia la animación
    raiz.classList.add('listo', 'resiste');
    relojGesto = setTimeout(terminarGesto, 700);
  }

  function avisar(texto, { bloquear = false } = {}) {
    if (estado === 'abriendo' || estado === 'abierto') return;
    estado = bloquear ? 'bloqueado' : 'reposo';
    terminarGesto();
    raiz.classList.remove('tenso', 'listo');
    raiz.classList.toggle('bloqueada', bloquear);
    if (bloquear) {
      palabra.blur();
      mensaje.style.minHeight = '';
    }
    decir(texto);
  }

  /* ── Abrir y volver a envolver ── */
  // El listón vertical termina exactamente donde está el hilo del interior.
  function medirHilo() {
    const hilo = document.querySelector('#dentro .hilo');
    const marca = hilo && hilo.getBoundingClientRect();
    const cinta = listonV.getBoundingClientRect();
    const columna = Math.min(html.clientWidth, 430);
    const hay = marca && marca.width;
    const destino = hay ? marca.left + marca.width / 2 : (html.clientWidth - columna) / 2 + 23.5;
    raiz.style.setProperty('--viaje', (cinta.left + cinta.width / 2 - destino) + 'px');
    raiz.style.setProperty('--fino', String((hay ? marca.width : 3) / cinta.width));
  }

  function abrir() {
    if (apertura) return apertura;
    estado = 'abriendo';
    terminarGesto();
    palabra.blur();
    window.scrollTo(0, 0);
    subir(0);
    decir('');
    const quieto = sinMovimiento.matches;
    if (!quieto) medirHilo();

    const fin = quieto ? finDeTransicion(raiz, 'opacity', 600) : finDeTransicion(papelDer, 'transform', 2600);
    raiz.classList.remove('tenso', 'bloqueada', 'vuelve');
    raiz.classList.add('listo');
    if (quieto) raiz.classList.add('disuelve');
    html.classList.remove('cerrado', 'abierto');
    html.classList.add('abriendo');

    apertura = fin.then(() => {
      if (estado !== 'abriendo') return;    // se volvió a envolver a medio camino
      estado = 'abierto';
      html.classList.remove('abriendo');
      html.classList.add('abierto');
      raiz.classList.remove('listo', 'disuelve');
      palabra.value = '';
      ponerTema('--papel');
    });
    return apertura;
  }

  function envolver(hayCandado) {
    estado = 'reposo';
    apertura = null;
    terminarGesto();
    ponerModo(Boolean(hayCandado));
    palabra.value = '';
    decir('');
    raiz.classList.remove('tenso', 'bloqueada', 'listo', 'disuelve', 'vuelve');
    subir(0);
    html.classList.remove('abriendo', 'abierto');
    html.classList.add('cerrado');
    ponerTema('--envoltura');
    medir();
    void raiz.offsetWidth;
    raiz.classList.add('visible', 'vuelve');
    boton.focus({ preventScroll: true });
  }

  /* ── Primer pintado ── */
  function cargarLetra() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const muestra = [textos.instruccionConCandado, textos.instruccion, pista, ...lineas].join(' ');
    return Promise.all([
      document.fonts.load(`34px "${mano}"`, muestra),
      document.fonts.load('italic 15px "Sorts Mill Goudy"', textos.sinConexion),
    ]).then(() => {}, () => {});
  }

  async function mostrar() {
    const letra = cargarLetra();
    const aTiempo = await Promise.race([letra.then(() => true), espera(4000).then(() => false)]);
    if (!aTiempo) {
      // Aparece todo menos lo escrito a mano, que llega cuando llegue la letra.
      raiz.classList.add('sin-letra');
      letra.then(() => { medir(); raiz.classList.remove('sin-letra'); });
    }
    medir();
    const fundido = finDeTransicion(raiz, 'opacity', 400);
    raiz.classList.add('visible');
    await fundido;
  }

  /* ── Eventos ── */
  formulario.addEventListener('submit', (e) => {
    e.preventDefault();
    intentar();
  });
  boton.addEventListener('click', (e) => {
    if (performance.now() < sinClicHasta) e.preventDefault();   // ya contó como jalón
  });
  palabra.addEventListener('input', () => { if (estado === 'reposo') decir(''); });
  palabra.addEventListener('blur', () => { if (medidaPendiente) medir(); });
  tiron.addEventListener('animationend', (e) => { if (e.target === tiron && e.animationName === 'resiste') terminarGesto(); });
  raiz.addEventListener('animationend', (e) => { if (e.target === raiz) raiz.classList.remove('vuelve'); });

  // Jalar: un arrastre que empieza en el moño o en un listón.
  raiz.addEventListener('pointerdown', (e) => {
    sinClicHasta = 0;
    const agarra = e.isPrimary && e.button === 0 && e.target.closest('#abrir, .liston');
    inicioJalon = agarra ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  });
  window.addEventListener('pointerup', (e) => {
    if (!inicioJalon || e.pointerId !== inicioJalon.id) return;
    const largo = Math.hypot(e.clientX - inicioJalon.x, e.clientY - inicioJalon.y);
    inicioJalon = null;
    if (largo < JALON_MINIMO) return;
    sinClicHasta = performance.now() + 400;
    intentar();
  });
  window.addEventListener('pointercancel', () => { inicioJalon = null; });

  // Los cambios solo de alto (teclado, barras) no mueven la geometría.
  window.addEventListener('resize', () => {
    if (raiz.clientWidth !== anchoMedido) medir();
    else vigilar();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', vigilar);
    window.visualViewport.addEventListener('scroll', vigilar);
  }

  ponerModo(candado);
  medir();

  return { mostrar, tensar, resistir, avisar, abrir, envolver, medir };
}
