/*
  Módulo asistente · sitios.cloud
  Burbuja de chat con IA que contesta con la información del negocio (API /api/asistente).
  Termina siempre en algo concreto: abrir el formulario de agenda/pedido del sitio o seguir por WhatsApp.

  Uso (al final del <body>, después del formulario de agenda si lo hay):
    <link rel="stylesheet" href="css/asistente.css">
    <script src="js/asistente.js" defer
      data-slug="dra-maricela-torres"            (solo en sitios con varios negocios, p. ej. muestras)
      data-nombre="Dra. Maricela Torres"
      data-saludo="¡Hola! Soy el asistente virtual del consultorio. ¿En qué le ayudo?"
      data-sugerencias="¿Qué horario tienen?|¿Dónde están?|Quiero agendar"
      data-agendar="Agendar cita"               (texto del botón; abre el primer [data-agendar] del sitio)
      data-whatsapp="5255XXXXXXXX"              (si falta, lo toma del botón flotante de WhatsApp)
      data-demo                                 (muestras: el botón de WhatsApp solo muestra el aviso del kit)
    ></script>
*/
(function () {
  'use strict';

  var script = document.currentScript;
  var cfg = script ? script.dataset : {};
  var API = cfg.api || '/api/asistente';
  var CLAVE = 'asistente:' + (cfg.slug || location.pathname);
  var MAX_HISTORIAL = 12;

  var historial = [];
  try { historial = JSON.parse(sessionStorage.getItem(CLAVE) || '[]') || []; } catch (e) { historial = []; }
  function guardar() { try { sessionStorage.setItem(CLAVE, JSON.stringify(historial.slice(-MAX_HISTORIAL))); } catch (e) {} }

  function numeroWhatsApp() {
    if (cfg.whatsapp) return cfg.whatsapp.replace(/\D/g, '');
    var a = document.querySelector('a[href*="wa.me/"]');
    var m = a && a.getAttribute('href').match(/wa\.me\/(\d+)/);
    return m ? m[1] : '';
  }

  function el(tag, clase, texto) {
    var n = document.createElement(tag);
    if (clase) n.className = clase;
    if (texto != null) n.textContent = texto;
    return n;
  }

  // ---------- Estructura ----------
  var lanzador = el('button', 'asis-lanzador');
  lanzador.type = 'button';
  lanzador.setAttribute('data-muestra-ok', '');
  lanzador.setAttribute('aria-label', 'Abrir el asistente virtual');
  lanzador.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>';
  var globo = el('span', 'asis-globo', '¿Dudas? Pregúntame');

  var panel = el('section', 'asis-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Asistente virtual');
  panel.hidden = true;

  var cabeza = el('header', 'asis-cabeza');
  var titulos = el('div');
  titulos.appendChild(el('strong', null, cfg.nombre || 'Asistente virtual'));
  titulos.appendChild(el('span', null, 'Asistente virtual · responde al instante'));
  var cerrar = el('button', 'asis-cerrar', '×');
  cerrar.type = 'button';
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.setAttribute('data-muestra-ok', '');
  cabeza.appendChild(titulos);
  cabeza.appendChild(cerrar);

  var lista = el('div', 'asis-mensajes');
  lista.setAttribute('aria-live', 'polite');

  var sugerencias = el('div', 'asis-sugerencias');
  var form = el('form', 'asis-form');
  var entrada = el('textarea');
  entrada.rows = 1;
  entrada.maxLength = 500;
  entrada.placeholder = 'Escribe tu pregunta…';
  entrada.setAttribute('aria-label', 'Tu pregunta');
  var enviar = el('button', 'asis-enviar');
  enviar.type = 'button'; // no submit: el kit de muestras bloquea los envíos de formularios
  enviar.setAttribute('aria-label', 'Enviar');
  enviar.setAttribute('data-muestra-ok', '');
  enviar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"/></svg>';
  form.appendChild(entrada);
  form.appendChild(enviar);

  var nota = el('p', 'asis-nota', 'Asistente con IA: puede equivocarse. Para confirmar, escríbenos por WhatsApp.');

  panel.appendChild(cabeza);
  panel.appendChild(lista);
  panel.appendChild(sugerencias);
  panel.appendChild(form);
  panel.appendChild(nota);

  // ---------- Mensajes ----------
  function burbuja(rol, texto) {
    var b = el('div', 'asis-msg asis-msg--' + (rol === 'user' ? 'yo' : 'bot'), texto);
    lista.appendChild(b);
    lista.scrollTop = lista.scrollHeight;
    return b;
  }

  function botonesAccion(acciones) {
    if (!acciones || !acciones.length) return;
    var caja = el('div', 'asis-acciones');
    if (acciones.indexOf('agendar') > -1 && document.querySelector('[data-agendar]')) {
      var ag = el('button', 'asis-accion', cfg.agendar || 'Agendar');
      ag.type = 'button';
      ag.setAttribute('data-muestra-ok', '');
      ag.addEventListener('click', function () {
        abrirCerrar(false);
        var destino = document.querySelector('[data-agendar]');
        if (destino) destino.click();
      });
      caja.appendChild(ag);
    }
    if (acciones.indexOf('whatsapp') > -1) caja.appendChild(enlaceWhatsApp());
    if (caja.children.length) { lista.appendChild(caja); lista.scrollTop = lista.scrollHeight; }
  }

  function enlaceWhatsApp() {
    var preguntas = historial.filter(function (m) { return m.role === 'user'; }).slice(-3).map(function (m) { return '• ' + m.content; });
    var texto = 'Hola, vengo del asistente de su sitio.' + (preguntas.length ? '\nPregunté:\n' + preguntas.join('\n') : '');
    var a = el('a', 'asis-accion asis-accion--wa', 'Seguir por WhatsApp');
    a.href = 'https://wa.me/' + numeroWhatsApp() + '?text=' + encodeURIComponent(texto);
    a.target = '_blank';
    a.rel = 'noopener';
    if (cfg.demo != null) a.setAttribute('data-muestra', 'abrirá WhatsApp con un resumen de esta conversación');
    else a.setAttribute('data-muestra-ok', '');
    return a;
  }

  function pintarSugerencias() {
    sugerencias.innerHTML = '';
    if (historial.length) return;
    (cfg.sugerencias || '¿Qué horario tienen?|¿Dónde están?').split('|').forEach(function (s) {
      var b = el('button', 'asis-sugerencia', s.trim());
      b.type = 'button';
      b.setAttribute('data-muestra-ok', '');
      b.addEventListener('click', function () { preguntar(s.trim()); });
      sugerencias.appendChild(b);
    });
  }

  var ocupado = false;
  function preguntar(texto) {
    texto = (texto || '').trim().slice(0, 500);
    if (!texto || ocupado) return;
    ocupado = true;
    enviar.disabled = true;
    historial.push({ role: 'user', content: texto });
    guardar();
    burbuja('user', texto);
    sugerencias.innerHTML = '';
    var escribiendo = el('div', 'asis-msg asis-msg--bot asis-escribiendo');
    escribiendo.innerHTML = '<span></span><span></span><span></span>';
    escribiendo.setAttribute('aria-label', 'Escribiendo');
    lista.appendChild(escribiendo);
    lista.scrollTop = lista.scrollHeight;

    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: cfg.slug || undefined, mensajes: historial.slice(-MAX_HISTORIAL) })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (res) {
        escribiendo.remove();
        if (!res.ok || !res.d.respuesta) throw res;
        historial.push({ role: 'assistant', content: res.d.respuesta });
        guardar();
        burbuja('assistant', res.d.respuesta);
        botonesAccion(res.d.acciones);
      })
      .catch(function (err) {
        escribiendo.remove();
        historial.pop(); // la pregunta sin respuesta no se queda en el historial
        guardar();
        var msg = err && err.status === 429
          ? 'Recibí muchos mensajes seguidos. Para seguir, escríbenos por WhatsApp.'
          : 'No pude responder en este momento. Escríbenos por WhatsApp y con gusto te atendemos.';
        burbuja('assistant', msg);
        botonesAccion(['whatsapp']);
      })
      .then(function () { ocupado = false; enviar.disabled = false; entrada.focus(); });
  }

  // ---------- Abrir / cerrar ----------
  var iniciado = false;
  function abrirCerrar(abrir) {
    panel.hidden = !abrir;
    lanzador.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    document.body.classList.toggle('asis-abierto', abrir);
    globo.hidden = true;
    if (abrir && !iniciado) {
      iniciado = true;
      burbuja('assistant', cfg.saludo || '¡Hola! Soy el asistente virtual. ¿En qué te ayudo?');
      historial.forEach(function (m) { burbuja(m.role, m.content); });
      pintarSugerencias();
    }
    if (abrir) setTimeout(function () { entrada.focus(); }, 50);
  }

  lanzador.addEventListener('click', function () { abrirCerrar(panel.hidden); });
  cerrar.addEventListener('click', function () { abrirCerrar(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) abrirCerrar(false); });
  function enviarEntrada() { var t = entrada.value; entrada.value = ''; preguntar(t); }
  enviar.addEventListener('click', enviarEntrada);
  form.addEventListener('submit', function (e) { e.preventDefault(); enviarEntrada(); });
  entrada.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviarEntrada(); }
  });

  function montar() {
    document.body.appendChild(lanzador);
    document.body.appendChild(globo);
    document.body.appendChild(panel);
    setTimeout(function () { if (panel.hidden && !iniciado) globo.classList.add('asis-globo--visible'); }, 2500);
    setTimeout(function () { globo.classList.remove('asis-globo--visible'); }, 12000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
