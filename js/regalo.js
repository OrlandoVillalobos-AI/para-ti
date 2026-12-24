// regalo.js: arranca la página y une la portada, el candado y el interior.
import { bytesAHex, ErrorDeLlave, ErrorDePalabra } from './candado.js';
import {
  ErrorDeRed, leerSecreto, traerManifiesto, crearAlmacen, llaveDe, abrirContenido, abrirFoto, memoria,
} from './datos.js';
import { aplicarDiseno, resolverDiseno } from './temas.js';
import { crearPortada } from './portada.js';
import { construirInterior, crearRevelado } from './interior.js';

const DESDE_SU_ETIQUETA = 'Abre el regalo desde su etiqueta.';
const NO_CARGO = 'No se pudo cargar. Toca para intentar otra vez.';
const TENSADO_MINIMO = 450;       // ms que el moño se ve tenso, por rápido que sea todo
const TOPE_CONTENIDO = 9000;      // ms sin contenido antes de avisar; la descarga sigue
const TOPE_PREPARATIVOS = 2500;   // ms para dejar listo el interior antes de abrir

const html = document.documentElement;
const marcha = { estado: 'cargando' };    // cargando | cerrado | tenso | abriendo | abierto
window.__regalo = marcha;

const espera = (ms) => new Promise((listo) => setTimeout(listo, ms));
const cuadro = () => new Promise((listo) => requestAnimationFrame(() => listo()));

function anunciarEnsayo() {
  html.classList.add('ensayo');
  const cinta = document.createElement('div');
  cinta.className = 'cinta-ensayo';
  cinta.textContent = 'Ensayo';
  document.body.append(cinta);
}

// Sin una de sus hojas de estilo el regalo se ve roto.
function faltaUnaHoja() {
  return [...document.querySelectorAll('link[rel="stylesheet"]')].some((hoja) => {
    try {
      return !hoja.sheet || !hoja.sheet.cssRules.length;
    } catch {
      return true;
    }
  });
}

// La portada no va a llegar: se avisa ya, sin esperar los 10 s del guardián.
function rendirse() {
  if (window.__guardian) window.__guardian.mostrar();
}

// Un tropiezo de red justo al acercar la etiqueta no debe costar una pantalla de aviso.
async function pedirManifiesto() {
  for (const pausa of [0, 1000, 2500]) {
    if (pausa) await espera(pausa);
    try {
      return await traerManifiesto();
    } catch (error) {
      console.warn(error);
    }
  }
  return null;
}

// El secreto que llegó en ?k= pasa al fragmento, y ahí se queda.
function pasarAlFragmento(secreto) {
  const direccion = new URL(window.location.href);
  if (!secreto || !direccion.searchParams.has('k')) return;
  direccion.searchParams.delete('k');
  direccion.hash = bytesAHex(secreto);
  window.history.replaceState(null, '', direccion.href);
}

// Las dos letras de lectura, para que el interior no cambie de letra ya abierto.
function cargarLetras(familia) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  return Promise.all([`19px "${familia}"`, `italic 19px "${familia}"`]
    .map((letra) => document.fonts.load(letra).catch(() => {})));
}

async function arrancar() {
  if (faltaUnaHoja()) {
    // por si algún navegador corre el módulo antes que las hojas: se mira otra vez al terminar de cargar
    if (document.readyState !== 'complete') {
      await new Promise((listo) => window.addEventListener('load', listo, { once: true }));
    }
    if (faltaUnaHoja()) return rendirse();
  }
  const diseno = resolverDiseno(window.REGALO_DISENO);
  aplicarDiseno(diseno, html);
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';

  const manifiesto = await pedirManifiesto();
  if (!manifiesto) return rendirse();     // el guardián deja recargar
  if (manifiesto.ensayo) anunciarEnsayo();

  const secreto = leerSecreto(window.location);
  pasarAlFragmento(secreto);
  let recordada = manifiesto.candado ? await memoria.leer(manifiesto.sello) : null;

  const almacen = crearAlmacen(manifiesto);
  almacen.precargar(['contenido', ...Object.keys(manifiesto.archivos).filter((n) => n !== 'contenido')]);

  const dentro = document.getElementById('dentro');
  let revelado = null;                    // existe cuando el interior ya está construido
  let intentando = false;

  const portada = crearPortada({
    raiz: document.getElementById('portada'),
    diseno,
    etiqueta: manifiesto.etiqueta,
    pista: manifiesto.pista,
    conCandado: manifiesto.candado && !recordada,
    alIntentar,
  });

  // Sin secreto ni llave recordada no hay palabra que sirva: no se pide.
  function exigirEtiqueta() {
    if (manifiesto.candado && !recordada && !secreto) portada.avisar(DESDE_SU_ETIQUETA, { bloquear: true });
  }

  // Abre el contenido y deja el interior pintado bajo la portada. false: todavía no llega.
  async function preparar(palabra) {
    const tope = espera(TOPE_CONTENIDO);
    const llave = manifiesto.candado ? recordada || await llaveDe(manifiesto, secreto, palabra) : null;
    const llego = await Promise.race([
      almacen.bytes('contenido').then(() => true),
      tope.then(() => false),
    ]);
    if (!llego) return false;             // la descarga sigue; el siguiente toque la aprovecha

    const contenido = await abrirContenido(manifiesto, almacen, llave);
    if (llave && !recordada && manifiesto.recordar) memoria.guardar(manifiesto.sello, llave);  // sin esperar

    const { nodo, fotos } = construirInterior(contenido, { diseno });
    const nuevo = crearRevelado({
      fotos,
      traerFoto: (archivo) => abrirFoto(manifiesto, almacen, llave, archivo),
    });
    dentro.replaceChildren(nodo);         // antes de abrir: la portada mide ahí el hilo

    const pintado = Promise.all([cargarLetras(diseno.tipografia.titulos), nuevo.preparar(2)])
      .then(cuadro)
      .then(cuadro);
    await Promise.race([pintado, espera(TOPE_PREPARATIVOS)]);
    revelado = nuevo;
    return true;
  }

  async function abrir() {
    marcha.estado = 'abriendo';
    await portada.abrir();
    marcha.estado = 'abierto';
    revelado.encender();
    document.getElementById('saludo').focus({ preventScroll: true });
  }

  async function fallar(error) {
    marcha.estado = 'cerrado';
    if (error instanceof ErrorDeRed) {
      portada.avisar(diseno.textos.sinConexion);
    } else if (error instanceof ErrorDeLlave && recordada) {
      // el contenido llegó completo y la llave guardada no lo abre: se vuelve a pedir la palabra
      await memoria.olvidar(manifiesto.sello);
      recordada = null;
      portada.envolver(true);
      exigirEtiqueta();
    } else if (error instanceof ErrorDeLlave || error instanceof ErrorDePalabra) {
      portada.resistir(diseno.textos.error);
    } else {
      console.error(error);               // no es la palabra: nunca se dice que lo sea
      portada.avisar(NO_CARGO);
    }
  }

  async function alIntentar(palabra) {
    if (intentando) return;
    intentando = true;
    portada.tensar();                     // antes de cualquier await: los toques repetidos no cuentan
    marcha.estado = 'tenso';
    const minimo = espera(TENSADO_MINIMO);
    try {
      if (!revelado && !await preparar(palabra)) {
        marcha.estado = 'cerrado';
        portada.avisar(diseno.textos.sinConexion);
      } else {
        await minimo;
        await abrir();
      }
    } catch (error) {
      await minimo;
      await fallar(error);
    } finally {
      intentando = false;
    }
  }

  // "Volver a envolver": lo abierto se queda en memoria y basta un toque para reabrir.
  dentro.addEventListener('click', (evento) => {
    if (!evento.target.closest('#envolver')) return;
    portada.envolver(false);
    marcha.estado = 'cerrado';
    window.scrollTo(0, 0);
  });
  window.addEventListener('pageshow', (evento) => {
    if (evento.persisted) portada.medir();
  });

  exigirEtiqueta();
  await portada.mostrar();
  window.__regaloListo = true;
  if (window.__guardian) window.__guardian.quitar();
  if (marcha.estado === 'cargando') marcha.estado = 'cerrado';   // pudo tocarlo durante el fundido
}

arrancar().catch((error) => console.error(error));   // el guardián avisa
