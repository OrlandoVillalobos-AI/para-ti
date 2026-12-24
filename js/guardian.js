// guardian.js: si la página no logra arrancar, lo dice y deja intentar otra vez.
// Script clásico y sencillo a propósito: es lo que tiene que funcionar cuando lo demás falla.
(function () {
  'use strict';
  var TOPE = 10000;   // ms para que regalo.js muestre la portada
  var aviso = null;

  function mostrar() {
    if (window.__regaloListo || aviso) return;
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', mostrar);
      return;
    }
    // un botón: en iOS un bloque cualquiera no siempre recibe el toque
    aviso = document.createElement('button');
    aviso.type = 'button';
    aviso.textContent = 'No se pudo cargar. Toca para intentar otra vez.';
    var estilo = aviso.style;
    estilo.webkitAppearance = 'none';
    estilo.appearance = 'none';
    estilo.position = 'fixed';
    estilo.top = estilo.right = estilo.bottom = estilo.left = '0';
    estilo.zIndex = '1000';
    estilo.width = '100%';
    estilo.height = '100%';
    estilo.margin = '0';
    estilo.padding = '32px';
    estilo.border = '0';
    estilo.boxSizing = 'border-box';
    estilo.background = 'var(--envoltura, #8FA58A)';
    estilo.color = 'var(--tinta, #25302A)';
    estilo.font = '400 22px/1.4 "Sorts Mill Goudy", Georgia, serif';
    estilo.textAlign = 'center';
    estilo.cursor = 'pointer';
    aviso.addEventListener('click', function () { window.location.reload(); });
    document.body.appendChild(aviso);
  }

  var reloj = setTimeout(mostrar, TOPE);

  // Un script que no llega (también un módulo que ese script importa) no dará señales solo.
  window.addEventListener('error', function (evento) {
    if (evento.target && evento.target.tagName === 'SCRIPT') mostrar();
  }, true);

  // regalo.js llama a mostrar si ya sabe que no podrá, y a quitar cuando la portada se ve,
  // aunque haya llegado tarde.
  window.__guardian = {
    mostrar: mostrar,
    quitar: function () {
      clearTimeout(reloj);
      if (aviso) aviso.remove();
      aviso = null;
    }
  };
})();
