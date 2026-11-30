/* Truco online: la pantalla. Habla con el servidor y dibuja la mesa. */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var PALO = { e: 'espada', b: 'basto', o: 'oro', c: 'copa' };
  var DICE = window.Cantos.COMO_SE_DICE;

  var sesion = null;      // { sala, token, id }
  var estado = null;      // lo último que mandó el servidor
  var fuente = null;      // EventSource
  var conectado = true;
  var ultimoEvento = 0;
  var primerEstado = true;
  var registro = [];
  var globos = [];        // { asiento, texto, desde }
  var cartasNuevas = {};  // carta -> momento
  var hablando = {};      // id -> true
  var ecoHasta = {};      // canto -> hasta cuándo ignorarlo (lo acaba de cantar otro)
  var recienCantado = {}; // canto -> momento (para no repetir)
  var ultimoHtml = '';
  var cuentaMano = null;  // { clave, total, desde }
  var sonido = leer('truco:sonido') !== 'no';
  var form = { nombre: leer('truco:nombre') || '', codigo: '', error: '', ocupado: false };
  var PERSONAJES = window.Personajes || [];
  var NOMBRE_PERSONAJE = {};
  PERSONAJES.forEach(function (p) { NOMBRE_PERSONAJE[p.id] = p.nombre; new Image().src = 'personajes/' + p.id + '.svg'; });
  form.personaje = leer('truco:personaje');
  if (!NOMBRE_PERSONAJE[form.personaje] && PERSONAJES.length) form.personaje = PERSONAJES[Math.floor(Math.random() * PERSONAJES.length)].id;
  var eligiendo = false;       // el selector de personaje abierto en la sala de espera

  /* señas: [emoji, botón, cómo se cuenta de otro, cómo se cuenta de vos, rótulo corto] */
  var SENAS = {
    cejas: ['🤨', 'Levantar las cejas', 'levantó las cejas', 'levantaste las cejas', 'cejas'],
    guino: ['😉', 'Guiñar el ojo', 'guiñó el ojo', 'guiñaste el ojo', 'guiño'],
    mueca_der: ['😏', 'Mueca a la derecha', 'hizo una mueca a la derecha', 'hiciste una mueca a la derecha', 'mueca →'],
    mueca_izq: ['😏', 'Mueca a la izquierda', 'hizo una mueca a la izquierda', 'hiciste una mueca a la izquierda', '← mueca'],
    labio: ['😬', 'Morderse el labio', 'se mordió el labio', 'te mordiste el labio', 'labio'],
    beso: ['😘', 'Tirar un beso', 'tiró un beso', 'tiraste un beso', 'beso'],
    boca: ['😮', 'Abrir la boca', 'abrió la boca', 'abriste la boca', 'boca'],
    envido: ['😤', 'Tengo envido', 'avisó que tiene envido', 'avisaste que tenés envido', 'envido'],
  };
  var senasActivas = [];  // { id, sena, desde }: el gesto que se ve sobre la cara
  var senasMano = [];     // lo que se vio en esta mano, para la lista del panel
  var esperaSena = 0;
  var EXCLUSIVO = {}, DESTACADO = {};
  PERSONAJES.forEach(function (p) { if (p.exclusivo) EXCLUSIVO[p.id] = true; if (p.destacado || p.exclusivo) DESTACADO[p.id] = true; });
  // ?dueno=CLAVE en el link: se guarda en este navegador y se saca de la dirección
  (function () {
    var q = new URLSearchParams(location.search), c = q.get('dueno');
    if (!c) return;
    guardar('truco:dueno', c.slice(0, 200));
    q.delete('dueno');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : ''));
  })();
  var CLAVE = leer('truco:dueno') || undefined;
  if (EXCLUSIVO[form.personaje] && !CLAVE) form.personaje = null;
  var avisePersonaje = false;  // ya avisé que el personaje elegido estaba tomado
  var salaUrl = (new URLSearchParams(location.search).get('sala') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  var VERSION = (document.querySelector('meta[name=version]') || {}).content || '';
  /** Si el servidor publica una versión más nueva que esta página, recargar (una sola vez por versión). */
  function revisarVersion(v) {
    if (!v || !VERSION || VERSION.charAt(0) === '_' || v === VERSION) return;
    try {
      if (sessionStorage.getItem('truco:recargado') === v) return;
      sessionStorage.setItem('truco:recargado', v);
    } catch (e) { return; }
    location.reload();
  }
  function preguntarVersion() {
    return fetch('/salud').then(function (r) { return r.json(); }).then(function (d) { revisarVersion(d.version); }).catch(function () {});
  }

  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guardar(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ================= red ================= */

  function pedir(ruta, cuerpo) {
    return fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
      .then(function (r) { return r.json().catch(function () { return { error: 'El servidor no contestó bien' }; }); })
      .catch(function () { return { error: 'No hay conexión con el servidor' }; });
  }

  function accion(m, callado) {
    if (!sesion) return Promise.resolve({ error: 'Sin sala' });
    m.sala = sesion.sala; m.token = sesion.token;
    return pedir('/api/accion', m).then(function (r) { if (r.error && !callado) aviso(r.error, 'mal'); return r; });
  }

  function faltaNombre() {
    if (form.nombre.trim()) return false;
    form.error = 'Poné tu nombre para sentarte a la mesa.'; render();
    var el = document.getElementById('nombre'); if (el) el.focus();
    return true;
  }

  function crear() {
    if (form.ocupado || faltaNombre()) return;
    form.ocupado = true; form.error = '';
    guardar('truco:nombre', form.nombre);
    pedir('/api/crear', { nombre: form.nombre, personaje: form.personaje, clave: CLAVE }).then(function (r) {
      form.ocupado = false;
      if (r.error) { form.error = r.error; return render(); }
      abrirSesion(r);
    });
  }

  function entrar(codigo, token) {
    if (form.ocupado || (!token && faltaNombre())) return;
    codigo = String(codigo || '').toUpperCase().trim();
    if (codigo.length !== 4) { form.error = 'El código de la mesa tiene 4 letras.'; return render(); }
    form.ocupado = true; form.error = '';
    guardar('truco:nombre', form.nombre);
    pedir('/api/entrar', { sala: codigo, nombre: form.nombre, token: token, personaje: form.personaje, clave: CLAVE }).then(function (r) {
      form.ocupado = false;
      if (r.error) {
        form.error = r.error;
        if (/no existe/.test(r.error)) {
          guardar('truco:sesion:' + codigo, null);
          if (token) { // venía a retomar una mesa que ya no está
            salaUrl = ''; history.replaceState(null, '', location.pathname);
            form.error = 'Esa mesa ya no existe: se cerró o el juego se actualizó. Creá una nueva.';
          }
        }
        return render();
      }
      abrirSesion(r);
    });
  }

  function abrirSesion(r) {
    sesion = { sala: r.sala, token: r.token, id: r.id };
    guardar('truco:sesion:' + r.sala, JSON.stringify(sesion));
    history.replaceState(null, '', '?sala=' + r.sala);
    salaUrl = r.sala;
    primerEstado = true; ultimoEvento = 0; registro = []; globos = [];
    eligiendo = true; avisePersonaje = false;
    Voz.configurar({ miId: sesion.id });
    escucharServidor();
  }

  function escucharServidor() {
    if (fuente) fuente.close();
    fuente = new EventSource('/api/eventos?sala=' + sesion.sala + '&token=' + sesion.token);
    fuente.addEventListener('estado', function (e) {
      conectado = true;
      recibirEstado(JSON.parse(e.data));
    });
    fuente.addEventListener('senal', function (e) { var d = JSON.parse(e.data); Voz.recibirSenal(d.de, d.datos); });
    fuente.addEventListener('sena', function (e) { recibirSena(JSON.parse(e.data)); });
    fuente.addEventListener('fuera', function () { cerrarSesion('Te sacaron de la mesa.'); });
    fuente.onerror = function () {
      conectado = false; render();
      preguntarVersion();
      if (fuente.readyState === 2) {
        // el servidor nos rechazó: ¿sigue existiendo la mesa?
        var s = sesion;
        setTimeout(function () {
          if (sesion !== s) return;
          pedir('/api/entrar', { sala: s.sala, nombre: form.nombre, token: s.token }).then(function (r) {
            if (sesion !== s) return;
            if (r.error === 'No hay conexión con el servidor') return escucharServidor();
            if (r.error) return cerrarSesion('La mesa se cerró. Podés crear una nueva.');
            sesion.token = r.token; sesion.id = r.id;
            guardar('truco:sesion:' + s.sala, JSON.stringify(sesion));
            escucharServidor();
          });
        }, 1500);
      }
    };
  }

  function cerrarSesion(mensaje) {
    if (fuente) fuente.close();
    fuente = null;
    Voz.salir(false); Voz.escuchar(false);
    if (sesion) guardar('truco:sesion:' + sesion.sala, null);
    sesion = null; estado = null; salaUrl = '';
    history.replaceState(null, '', location.pathname);
    form.error = mensaje || '';
    render();
  }

  /* ================= estado y eventos ================= */

  function jugadorEn(a) { return estado.jugadores.find(function (j) { return j.asiento === a; }); }
  function yo() { return estado.jugadores.find(function (j) { return j.id === estado.yo; }); }
  function nombreDe(a) { var j = jugadorEn(a); return j ? (j.id === estado.yo ? 'Vos' : j.nombre) : '?'; }
  function nombreEquipo(e, minus) {
    var m = yo();
    var n = (m && m.asiento !== null) ? (m.equipo === e ? 'Nosotros' : 'Ellos') : 'Equipo ' + (e + 1);
    return minus ? n.toLowerCase() : n;
  }
  function nombreCadena(c) { return c.map(function (x) { return { envido: 'envido', real: 'real envido', falta: 'falta envido' }[x]; }).join(' + '); }

  function recibirEstado(nuevo) {
    revisarVersion(nuevo.version);
    var antes = estado;
    estado = nuevo;
    var g = estado.juego;
    if (!g) { ultimoEvento = 0; registro = []; globos = []; }
    else {
      var evs = g.eventos;
      if (evs.length && evs[evs.length - 1].id < ultimoEvento) { ultimoEvento = 0; registro = []; globos = []; primerEstado = true; }
      var callado = primerEstado;
      evs.forEach(function (ev) { if (ev.id > ultimoEvento) { procesarEvento(ev, callado); ultimoEvento = ev.id; } });
      if (!callado && antes && antes.juego && !antes.juego.permitidas.includes('jugar') && g.permitidas.includes('jugar')) sonar('turno');
    }
    if (!avisePersonaje) {
      avisePersonaje = true;
      var mio = yo();
      if (mio && mio.personaje && mio.personaje !== form.personaje && NOMBRE_PERSONAJE[form.personaje]) {
        aviso(NOMBRE_PERSONAJE[form.personaje] + ' ya estaba en la mesa. Te tocó ' + NOMBRE_PERSONAJE[mio.personaje] + '; podés cambiarlo.');
      }
    }
    primerEstado = false;
    Voz.sincronizar(estado.jugadores, estado.yo);
    render();
  }

  function globo(asiento, texto) {
    globos = globos.filter(function (b) { return b.asiento !== asiento; }); // un globo por jugador
    globos.push({ asiento: asiento, texto: texto, desde: Date.now() });
    setTimeout(render, 3100);
  }

  function anotarLinea(html, clase) {
    registro.push({ html: html, clase: clase || '' });
    if (registro.length > 70) registro.shift();
  }

  function activarSena(id, sena) {
    senasActivas = senasActivas.filter(function (x) { return x.id !== id; });
    senasActivas.push({ id: id, sena: sena, desde: Date.now() });
    setTimeout(render, 2850);
  }

  function recibirSena(d) {
    if (!estado || !estado.juego || d.mano !== estado.juego.numMano || !SENAS[d.sena]) return;
    var j = estado.jugadores.find(function (x) { return x.id === d.de; });
    if (!j) return;
    activarSena(j.id, d.sena);
    senasMano.push({ nombre: j.nombre, sena: d.sena, tipo: d.pescada ? 'pescada' : 'compa' });
    if (senasMano.length > 12) senasMano.shift();
    aviso(d.pescada ? '¡Le pescaste una seña a ' + j.nombre + '! ' + SENAS[d.sena][2].replace(/^./, function (c) { return c.toUpperCase(); }) + '.'
      : j.nombre + ' te hizo una seña: ' + SENAS[d.sena][2] + '.', d.pescada ? 'pesca' : 'oi');
    render();
  }

  function hacerSena(sena) {
    if (Date.now() < esperaSena || !SENAS[sena]) return;
    esperaSena = Date.now() + 1000;
    setTimeout(render, 1050);
    accion({ tipo: 'sena', sena: sena }).then(function (r) {
      if (!r.ok) return;
      activarSena(estado.yo, sena);
      senasMano.push({ nombre: 'Vos', sena: sena, tipo: 'mia' });
      if (senasMano.length > 12) senasMano.shift();
      render();
    });
    render();
  }

  function procesarEvento(ev, callado) {
    var g = estado.juego, mio = yo();
    switch (ev.t) {
      case 'reparto':
        senasMano = []; senasActivas = [];
        if (!callado) killfeed = [];
        anotarLinea('Mano ' + ev.num + '. ' + (nombreDe(ev.mano) === 'Vos' ? 'Sos mano.' : 'Es mano ' + esc(nombreDe(ev.mano)) + '.'), 'sep');
        break;
      case 'canto': {
        var frase = DICE[ev.que] || ev.que;
        anotarLinea('<b>' + esc(nombreDe(ev.asiento)) + '</b>: ' + esc(frase));
        if (callado) break;
        globo(ev.asiento, '¡' + frase + '!');
        sonar('canto');
        var j = jugadorEn(ev.asiento);
        if (!mio || ev.asiento !== mio.asiento) {
          ecoHasta[ev.que] = Date.now() + 1800;
          if (j && j.bot) decir(frase, ev.que);
        }
        break;
      }
      case 'carta':
        if (callado) break;
        cartasNuevas[ev.carta] = Date.now();
        sonar('carta');
        break;
      case 'baza': {
        var cual = ['Primera', 'Segunda', 'Tercera'][ev.baza];
        if (!callado) {
          var bz = g.bazas[ev.baza];
          if (ev.gana === 'parda') kill({ tipo: 'parda', cual: cual.toLowerCase() });
          else if (bz) {
            var victima = null, mejor = -1;
            bz.jugadas.forEach(function (x) { if (x.asiento % 2 !== ev.gana && jerarquia(x.carta) > mejor) { mejor = jerarquia(x.carta); victima = x.asiento; } });
            var primeraSangre = ev.baza === 0;
            kill({ tipo: 'baza', a: ev.asiento, v: victima, tag: primeraSangre ? 'PRIMERA SANGRE' : '' });
          }
        }
        anotarLinea(ev.gana === 'parda' ? cual + ': parda' : cual + ' para ' + nombreEquipo(ev.gana, true) + ' (' + esc(nombreDe(ev.asiento)) + ')');
        break;
      }
      case 'tantos': {
        var d = ev.dice, partes = d.map(function (x) {
          return '<b>' + esc(nombreDe(x.asiento)) + '</b> ' + (x.buenas ? 'son buenas' : x.tantos + (x.mejores ? ' son mejores' : ''));
        });
        anotarLinea((ev.juego === 'flor' ? 'Flor: ' : 'Envido: ') + partes.join(', '));
        if (!callado) kill({ tipo: 'tag', equipo: ev.gana, texto: (ev.juego === 'flor' ? 'flor' : 'envido') + ' por ' + ev.pts });
        if (callado) break;
        d.forEach(function (x, i) {
          setTimeout(function () {
            if (!estado || !estado.juego) return;
            globo(x.asiento, x.buenas ? 'Son buenas' : x.tantos + (x.mejores ? ' son mejores' : ''));
            render();
          }, 700 + i * 1100);
        });
        break;
      }
      case 'finMano': {
        if (callado) break;
        if (ev.motivo === 'noquiero') kill({ tipo: 'tag', equipo: ev.gana, texto: 'no le quisieron', tag: 'HEADSHOT' });
        else if (ev.motivo === 'mazo') kill({ tipo: 'tag', equipo: 1 - ev.gana, texto: 'se fueron al mazo', tag: '☠' });
        else if (g.bazas.every(function (b) { return b.gana === ev.gana || b.gana === null; })) kill({ tipo: 'tag', equipo: ev.gana, texto: 'ganaron sin perder una', tag: 'FLAWLESS' });
        break;
      }
      case 'puntos':
        anotarLinea('+' + ev.pts + ' ' + nombreEquipo(ev.equipo, true) + ' (' + esc(ev.motivo) + ')', 'pts');
        break;
      case 'fin':
        anotarLinea('Partida para ' + nombreEquipo(ev.gana, true) + '.', 'sep');
        if (!callado) sonar('fin');
        break;
    }
  }

  /* ================= sonidos ================= */

  var ctx = null;
  function audio() {
    if (!ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  document.addEventListener('pointerdown', function () { if (sonido) audio(); }, { passive: true });

  function nota(frec, cuando, dur, tipo, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo || 'triangle'; o.frequency.value = frec;
    g.gain.setValueAtTime(0, ctx.currentTime + cuando);
    g.gain.linearRampToValueAtTime(vol || 0.12, ctx.currentTime + cuando + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + cuando + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(ctx.currentTime + cuando); o.stop(ctx.currentTime + cuando + dur + 0.02);
  }

  function sonar(cual) {
    if (!sonido || !ctx || ctx.state !== 'running') return;
    try {
      if (cual === 'carta') {
        var n = ctx.sampleRate * 0.07, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
        var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1800; g.gain.value = 0.5;
        s.connect(f); f.connect(g); g.connect(ctx.destination); s.start();
      } else if (cual === 'canto') { nota(392, 0, 0.12, 'square', 0.05); nota(523, 0.09, 0.16, 'square', 0.05); }
      else if (cual === 'turno') nota(660, 0, 0.18, 'sine', 0.1);
      else if (cual === 'fin') { nota(392, 0, 0.2); nota(523, 0.18, 0.2); nota(659, 0.36, 0.2); nota(784, 0.54, 0.45); }
    } catch (e) {}
  }

  function decir(frase, que) {
    if (!sonido || !window.speechSynthesis) return;
    try {
      var u = new SpeechSynthesisUtterance(frase);
      u.lang = 'es-AR'; u.rate = 1.05; u.volume = 0.9;
      ecoHasta[que] = Date.now() + 2600;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ================= avisos ================= */

  var ultimoAviso = { texto: '', cuando: 0 };
  function aviso(texto, clase) {
    var ahora = Date.now();
    if (texto === ultimoAviso.texto && ahora - ultimoAviso.cuando < 2500) return;
    ultimoAviso = { texto: texto, cuando: ahora };
    var el = document.createElement('div');
    el.className = 'aviso ' + (clase || '');
    el.textContent = texto;
    var caja = document.getElementById('avisos');
    caja.appendChild(el);
    while (caja.children.length > 3) caja.firstChild.remove();
    setTimeout(function () { el.remove(); }, 4000);
  }

  /* ================= cantar ================= */

  function cantar(que) {
    recienCantado[que] = Date.now();
    return accion({ tipo: 'cantar', que: que });
  }

  /** Llega del micrófono: una o más interpretaciones posibles de lo que dije. */
  function alCanto(candidatos, final) {
    var g = estado && estado.juego;
    if (!g || estado.fase !== 'jugando') return false;
    var P = g.permitidas, ahora = Date.now();
    for (var i = 0; i < candidatos.length; i++) {
      var que = candidatos[i].canto;
      if (que === 'noquiero' && !P.includes('noquiero') && P.includes('achico')) que = 'achico';
      if (que === 'quiero' && !P.includes('quiero') && P.includes('contraflor') && /flor/.test(candidatos[i].texto)) que = 'contraflor';
      if (!P.includes(que)) continue;
      if (ahora < (ecoHasta[que] || 0)) return true;            // es el eco de lo que acaba de cantar otro
      if (ahora - (recienCantado[que] || 0) < 1500) return true; // ya lo canté recién
      if (!Voz.habloHacePoco()) {                                // sonó por el parlante, no fui yo
        if (final) aviso('Escuché «' + DICE[que] + '» pero no lo canté: me pareció que venía del parlante. Si fuiste vos, decilo de nuevo.');
        return true;
      }
      cantar(que);
      aviso('Te escuché: «' + DICE[que] + '»', 'oi');
      return true;
    }
    if (final && candidatos.length && Voz.habloHacePoco() && ahora >= (ecoHasta[candidatos[0].canto] || 0)) {
      aviso('Escuché «' + DICE[candidatos[0].canto] + '», pero ahora no se puede cantar eso.');
    }
    return false;
  }

  Voz.configurar({
    accion: function (m) { return accion(m, true); },
    enviarSenal: function (para, datos) { return sesion ? pedir('/api/senal', { sala: sesion.sala, token: sesion.token, para: para, datos: datos }) : Promise.resolve(); },
    alCambiar: function () { render(); },
    alHablar: function (id, si) {
      if (si) hablando[id] = true; else delete hablando[id];
      document.querySelectorAll('[data-jug="' + id + '"]').forEach(function (el) { el.classList.toggle('habla', si); });
    },
    alOir: function (texto) { var el = document.getElementById('dicho'); if (el) el.textContent = texto ? '«' + texto + '»' : ''; },
    alCanto: alCanto,
    permitidos: function () { var g = estado && estado.juego; return g && estado.fase === 'jugando' ? g.permitidas.filter(function (x) { return x !== 'jugar'; }) : []; },
  });

  /* ================= dibujo ================= */

  var NOMBRE_NUM = { 1: 'as', 10: 'sota', 11: 'caballo', 12: 'rey' };
  function naipe(carta, clases, estilo) {
    var n = parseInt(carta, 10), p = carta.slice(-1);
    return '<div class="naipe ' + (clases || '') + '" style="background-image:url(cartas/' + carta + '.webp);' + (estilo || '') + '" role="img" aria-label="' + (NOMBRE_NUM[n] || n) + ' de ' + PALO[p] + '"><b class="indice">' + n + '</b></div>';
  }
  // que las cartas ya estén cargadas cuando se reparten
  ['e', 'b', 'o', 'c'].forEach(function (p) { [1, 2, 3, 4, 5, 6, 7, 10, 11, 12].forEach(function (n) { new Image().src = 'cartas/' + n + p + '.webp'; }); });
  new Image().src = 'cartas/dorso.webp';

  function ico(nombre) { return '<svg class="ico" aria-hidden="true"><use href="#ico-' + nombre + '"/></svg>'; }

  /** Colores relativos a quien mira: tu equipo siempre azul, los rivales siempre rojo. */
  function bando(equipo) {
    var mio = estado && yo();
    if (!mio || mio.equipo === undefined || mio.equipo === null) return 'e' + equipo;
    return equipo === mio.equipo ? 'e0 aliado' : 'e1 rival';
  }

  function retrato(id) {
    return NOMBRE_PERSONAJE[id] ? '<img src="personajes/' + id + '.svg" alt="" draggable="false">' : '';
  }

  function cara(j, chica) {
    var dentro = retrato(j.personaje) || esc((j.nombre || '?').trim().charAt(0).toUpperCase());
    return '<span class="cara ' + bando(j.equipo) + (chica ? ' chica' : '') + (DESTACADO[j.personaje] ? ' dueno' : '') + '" title="' + esc(NOMBRE_PERSONAJE[j.personaje] || '') + '">' + dentro +
      (j.bot ? '<span class="es-bot" aria-label="bot">🤖</span>' : '') +
      (j.enLlamada ? '<svg class="mic" aria-label="en la llamada"><use href="#ico-mic"/></svg>' : '') + '</span>';
  }

  /** Grilla de personajes. ocupados: id -> nombre de quien lo tiene. */
  function selector(elegido, ocupados, soyDueno) {
    ocupados = ocupados || {};
    return '<div class="personajes" role="radiogroup" aria-label="Personajes">' + PERSONAJES.map(function (p) {
      var dueno = ocupados[p.id], mio = p.id === elegido;
      var bloqueado = p.exclusivo && !soyDueno && !mio;
      var titulo = bloqueado ? p.nombre + ': solo para el dueño del juego' : dueno && !mio ? 'Lo tiene ' + dueno : p.nombre;
      return '<button type="button" class="personaje' + (mio ? ' elegido' : '') + (p.exclusivo || p.destacado ? ' exclusivo' : '') + '" role="radio" aria-checked="' + mio + '" data-a="elegir-personaje" data-id="' + p.id + '"' +
        ((dueno && !mio) || bloqueado ? ' disabled' : '') + ' title="' + esc(titulo) + '">' +
        '<img src="personajes/' + p.id + '.svg" alt="' + esc(p.nombre) + '" draggable="false">' +
        (bloqueado ? '<span class="dueno">Solo el dueño</span>' : dueno && !mio ? '<span class="dueno">' + esc(dueno) + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function render() {
    if (!sesion || !estado) return renderInicio();
    var html = barra();
    if (!conectado) html += '<div class="sin-conexion">Se cortó la conexión. Reconectando…</div>';
    html += estado.fase === 'sala' ? renderSala() : renderMesa();
    if (html === ultimoHtml && app.firstChild) return; // nada cambió: no tocar la pantalla (así no se pierde un clic a medio hacer)
    ultimoHtml = html;
    app.innerHTML = html;
    var reg = app.querySelector('.registro');
    if (reg) reg.scrollTop = reg.scrollHeight;
  }

  function renderInicio() {
    ultimoHtml = '';
    var invitado = !!salaUrl;
    var foco = document.activeElement && document.activeElement.id;
    app.innerHTML =
      '<div class="inicio"><div>' +
      '<h1>Truco</h1>' +
      '<p class="bajada">Cantá con la voz y jugá con tus amigos, cada uno desde su casa.</p>' +
      '<div class="abanico" aria-hidden="true">' + naipe('1e') + naipe('7o') + naipe('1b') + '</div>' +
      '</div>' +
      '<form class="entrada" novalidate>' +
      '<h2>' + (invitado ? 'Te invitaron a la mesa ' + esc(salaUrl) : 'Sentate a la mesa') + '</h2>' +
      '<label for="nombre">Tu nombre</label>' +
      '<input id="nombre" maxlength="16" autocomplete="nickname" placeholder="Como te dicen" value="' + esc(form.nombre) + '">' +
      '<p class="sos">Tu personaje lo elegís adentro de la mesa.</p>' +
      (invitado
        ? '<button class="boton oro" type="submit" data-a="entrar-invitado"' + (form.ocupado ? ' disabled' : '') + '>Entrar a la mesa</button>' +
          '<p class="o"><button type="button" class="boton liso chico" style="color:#1d1612;box-shadow:inset 0 0 0 1.5px #c9b993;width:auto;margin:0" data-a="sin-invitacion">Mejor crear otra mesa</button></p>'
        : '<button class="boton oro" type="submit" data-a="crear"' + (form.ocupado ? ' disabled' : '') + '>Crear una mesa</button>' +
          '<p class="o">o entrá a la de un amigo</p>' +
          '<div class="fila"><div><label for="codigo" style="margin-top:.4rem">Código de la mesa</label>' +
          '<input id="codigo" class="codigo" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD" value="' + esc(form.codigo) + '"></div>' +
          '<button class="boton" type="button" data-a="entrar-codigo"' + (form.ocupado ? ' disabled' : '') + '>Entrar</button></div>') +
      (form.error ? '<p class="error-form" role="alert">' + esc(form.error) + '</p>' : '') +
      '<p class="nota">De 2, 4 o 6 jugadores. La llamada y los cantos por voz andan mejor en Chrome o Edge, en la compu.</p>' +
      '</form></div>' +
      '<p class="creditos">Naipes: <a href="https://commons.wikimedia.org/wiki/File:Baraja_espa%C3%B1ola_completa.png" target="_blank" rel="noopener">Baraja española completa</a>, de Basquetteur (Wikimedia Commons), licencia CC BY-SA. Recortados en cartas sueltas.</p>';
    if (foco) { var el = document.getElementById(foco); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }
  }

  function barra() {
    var v = Voz.estado, h = '';
    h += '<header class="barra"><span class="marca">Truco<small>AD TEAM</small></span>';
    h += '<span class="sala">Mesa <b>' + esc(estado.sala) + '</b><button class="boton liso chico" data-a="copiar">Copiar invitación</button></span>';
    h += '<span class="hueco"></span><span class="voz">';
    if (!v.enLlamada) {
      h += '<button class="boton oro chico" data-a="llamar"' + (v.entrando ? ' disabled' : '') + '>' + ico('tel') + (v.entrando ? 'Conectando…' : 'Entrar a la llamada') + '</button>';
    } else {
      h += '<button class="boton chico ' + (v.silenciado ? 'rojo' : 'verde') + '" data-a="silenciar" aria-pressed="' + v.silenciado + '">' + ico(v.silenciado ? 'mic-no' : 'mic') + (v.silenciado ? 'Estás silenciado' : 'Micrófono abierto') + '</button>';
      h += '<button class="boton liso chico" data-a="colgar">Colgar</button>';
    }
    if (v.soportaReconocer) h += '<button class="boton liso chico" data-a="oido" aria-pressed="' + v.quiereEscuchar + '">Cantos por voz: ' + (v.quiereEscuchar ? 'sí' : 'no') + '</button>';
    h += '<button class="boton liso chico" data-a="sonido" aria-pressed="' + sonido + '" aria-label="Sonidos" title="Sonidos y voz de los bots">' + ico(sonido ? 'son' : 'son-no') + '</button>';
    h += '<button class="boton liso chico" data-a="salir">Salir</button>';
    h += '</span></header>';
    if (v.error) h += '<div class="sin-conexion">' + esc(v.error) + '</div>';
    return h;
  }

  function renderSala() {
    var soyAnfitrion = estado.anfitrion === estado.yo;
    var anfitrion = estado.jugadores.find(function (j) { return j.id === estado.anfitrion; });
    var link = location.origin + location.pathname + '?sala=' + estado.sala;
    var h = '<section class="sala-espera">';
    h += '<h1>Armen los equipos</h1>';
    h += '<div class="invita"><span>Pasales este link a tus amigos:</span><span class="link">' + esc(link) + '</span><button class="boton oro chico" data-a="copiar">Copiar</button></div>';
    var mio = yo();
    if (mio) {
      var ocupados = {};
      estado.jugadores.forEach(function (j) { if (j.id !== estado.yo && j.personaje) ocupados[j.personaje] = j.nombre; });
      h += '<div class="mi-personaje' + (DESTACADO[mio.personaje] ? ' dueno' : '') + '"><span class="retrato-grande">' + retrato(mio.personaje) + '</span>' +
        '<p>' + (eligiendo ? 'Elegí tu personaje. Ahora sos ' : 'Sos ') + '<b>' + esc(NOMBRE_PERSONAJE[mio.personaje] || '') + '</b></p>' +
        '<button class="boton ' + (eligiendo ? 'oro' : 'liso') + ' chico" data-a="cambiar-personaje" aria-expanded="' + eligiendo + '">' + (eligiendo ? 'Listo' : 'Cambiar personaje') + '</button></div>';
      if (eligiendo) h += selector(mio.personaje, ocupados, estado.soyDueno);
    }
    h += '<div class="equipos">';
    [0, 1].forEach(function (e) {
      var lista = estado.jugadores.filter(function (j) { return j.equipo === e; });
      var mio = yo();
      h += '<div class="equipo ' + bando(e) + '"><h2>Equipo ' + (e + 1) + (mio && mio.equipo === e ? ' <small>tu equipo</small>' : '') + '</h2>';
      lista.forEach(function (j) {
        h += '<div class="jug' + (j.conectado ? '' : ' ido') + (hablando[j.id] ? ' habla' : '') + '" data-jug="' + j.id + '">' + cara(j, true) +
          '<span class="nombre">' + esc(j.nombre) + (j.id === estado.yo ? ' (vos)' : '') + '</span>' +
          '<span class="dato">' + (j.id === estado.anfitrion ? 'armó la mesa' : !j.conectado ? 'desconectado' : '') + '</span>' +
          (soyAnfitrion && j.id !== estado.yo ? '<button data-a="cambiar" data-id="' + j.id + '" data-eq="' + (1 - e) + '" title="Pasar al otro equipo" aria-label="Pasar a ' + esc(j.nombre) + ' al otro equipo">⇄</button><button data-a="sacar" data-id="' + j.id + '" title="Sacar de la mesa" aria-label="Sacar a ' + esc(j.nombre) + '">✕</button>' : '') +
          '</div>';
      });
      for (var i = lista.length; i < 3; i++) h += '<div class="lugar">' + (i === 0 ? 'Nadie todavía' : 'Lugar libre') + '</div>';
      h += '<div class="pie">';
      if (mio && mio.equipo !== e && lista.length < 3) h += '<button class="boton liso chico" data-a="equipo" data-eq="' + e + '">Pasarme a este equipo</button>';
      if (soyAnfitrion && lista.length < 3 && estado.jugadores.length < 6) h += '<button class="boton liso chico" data-a="bot" data-eq="' + e + '">Sumar un bot</button>';
      h += '</div></div>';
    });
    h += '</div>';

    var a = estado.ajustes, des = soyAnfitrion ? '' : ' disabled';
    h += '<div class="reglas">';
    h += '<div class="grupo"><span>Se juega a</span><span class="selector">' +
      '<button data-a="objetivo" data-v="15" aria-pressed="' + (a.objetivo === 15) + '"' + des + '>15</button>' +
      '<button data-a="objetivo" data-v="30" aria-pressed="' + (a.objetivo === 30) + '"' + des + '>30</button></span></div>';
    h += '<div class="grupo"><span class="selector">' +
      '<button data-a="flor" data-v="no" aria-pressed="' + (!a.flor) + '"' + des + '>Sin flor</button>' +
      '<button data-a="flor" data-v="si" aria-pressed="' + (!!a.flor) + '"' + des + '>Con flor</button></span></div>';
    h += '<div class="grupo"><span>Cartas del compañero</span><span class="selector">' +
      '<button data-a="ver-companero" data-v="no" aria-pressed="' + !a.verCompanero + '"' + des + '>Ocultas</button>' +
      '<button data-a="ver-companero" data-v="si" aria-pressed="' + !!a.verCompanero + '"' + des + '>A la vista</button></span></div>';
    h += '</div>';

    var n0 = estado.jugadores.filter(function (j) { return j.equipo === 0; }).length, n1 = estado.jugadores.length - n0;
    var parejo = n0 === n1 && n0 >= 1;
    h += '<div class="empezar">';
    if (soyAnfitrion) {
      h += '<button class="boton oro" data-a="empezar"' + (parejo ? '' : ' disabled') + '>Repartir</button>';
      h += '<p>' + (parejo ? 'Juegan ' + n0 + ' contra ' + n1 + '.' : estado.jugadores.length === 1 ? 'Falta gente. Esperá a tus amigos o sumá un bot para probar.' : 'Los equipos tienen que quedar parejos: ahora son ' + n0 + ' contra ' + n1 + '.') + '</p>';
    } else {
      h += '<p>' + (parejo ? 'Listo para jugar ' + n0 + ' contra ' + n1 + '. ' : '') + 'Empieza cuando ' + esc(anfitrion ? anfitrion.nombre : 'quien armó la mesa') + ' reparta.</p>';
    }
    h += '</div>' + tiraOido(false) + '</section>';
    return h;
  }

  function posicion(k, n, rx, ry) {
    var ang = (90 - k * 360 / n) * Math.PI / 180;
    return { x: 50 + rx * Math.cos(ang), y: 50 + ry * Math.sin(ang), cos: Math.cos(ang), sin: Math.sin(ang) };
  }

  function fosforos(p, objetivo) {
    var grupos = objetivo / 5, alto = grupos * 38 + (grupos > 3 ? 14 : 0) + 4, s = '';
    var palo = function (x1, y1, x2, y2) {
      return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#ead9ae" stroke-width="3.4" stroke-linecap="round"/><circle cx="' + x1 + '" cy="' + y1 + '" r="3" fill="#c8452c"/>';
    };
    for (var g = 0; g < grupos; g++) {
      var y = 6 + g * 38 + (g >= 3 ? 14 : 0), x = 31, t = 28, cant = Math.max(0, Math.min(5, p - g * 5));
      if (g === 3) s += '<line x1="6" y1="' + (y - 11) + '" x2="86" y2="' + (y - 11) + '" stroke="rgba(251,243,223,.3)" stroke-width="1.5" stroke-dasharray="4 4"/>';
      if (cant >= 1) s += palo(x, y, x, y + t);
      if (cant >= 2) s += palo(x + t, y, x + 2, y);
      if (cant >= 3) s += palo(x + t, y + t, x + t, y + 2);
      if (cant >= 4) s += palo(x, y + t, x + t - 2, y + t);
      if (cant >= 5) s += palo(x + 4, y + t - 4, x + t - 4, y + 4);
    }
    return '<svg viewBox="0 0 92 ' + alto + '" aria-hidden="true">' + s + '</svg>';
  }

  /* ---------- el escenario alrededor de la mesa ---------- */
  function agujero(x, y, t, giro) {
    return '<svg class="agujero" style="left:' + x + '%;top:' + y + '%;width:' + t + 'px;height:' + t + 'px;transform:translate(-50%,-50%) rotate(' + (giro || 0) + 'deg)"><use href="#agujero"/></svg>';
  }
  function vaina(x, y, giro) {
    return '<svg class="vaina" style="left:' + x + '%;top:' + y + '%;transform:rotate(' + giro + 'deg)"><use href="#vaina"/></svg>';
  }
  var BARANDA = (function () {
    // agujeros de bala sobre la baranda de madera
    var h = '';
    [[205, 14], [332, 12], [98, 15], [150, 11], [28, 13]].forEach(function (p) {
      var a = p[0] * Math.PI / 180;
      h += agujero((50 + 43.6 * Math.cos(a)).toFixed(1), (50 + 41.6 * Math.sin(a)).toFixed(1), p[1], p[0]);
    });
    return h;
  })();
  var DECO_IZQ = '<div class="deco izq" aria-hidden="true">' +
    '<div class="poster se-busca"><span class="cinta"></span>' +
    '<b class="titulo">SE BUSCA</b><img src="personajes/pinocho.svg" alt=""><b class="quien">PINOCHO</b>' +
    '<span class="motivo">por no devolver la guita</span><span class="recompensa">RECOMPENSA $$$</span>' +
    agujero(78, 24, 20, 30) + '</div>' +
    '<div class="sticker pufeta"><span>GORDO</span><span>PUFETA</span></div>' +
    vaina(18, 92, 70) + vaina(36, 96, -20) + vaina(70, 90, 110) + '</div>';
  var DECO_DER = '<div class="deco der" aria-hidden="true">' +
    '<div class="poster perno"><span class="clavo"></span><span class="clavo otro"></span>' +
    '<img src="personajes/perno.svg" alt=""><b>FILO,</b><b>PEDAZO</b><b>DE PERNO</b></div>' +
    '<div class="diana"><svg viewBox="0 0 100 100">' +
    [46, 38, 30, 22, 14, 6].map(function (r, i) { return '<circle cx="50" cy="50" r="' + r + '" fill="' + (i % 2 ? '#fbf3df' : '#c8452c') + '" stroke="#2a1a12" stroke-width="1.5"/>'; }).join('') +
    '<path d="M50 2v96M2 50h96" stroke="#2a1a12" stroke-width=".8" opacity=".4"/>' +
    '<use href="#agujero" x="42" y="41" width="13" height="13"/><use href="#agujero" x="58" y="30" width="11" height="11"/><use href="#agujero" x="30" y="60" width="11" height="11"/>' +
    '</svg><span class="sello">HEADSHOT</span></div>' +
    vaina(24, 94, -60) + vaina(62, 97, 15) + '</div>';
  var MARCA_AGUA = '<div class="marca-agua" aria-hidden="true"><svg class="mira-grande"><use href="#mira"/></svg><span>AD TEAM</span></div>';

  /* ---------- kill feed: la mano contada como una partida de tiros ---------- */
  var killfeed = [];
  function jerarquia(c) {
    var n = parseInt(c, 10), p = c.slice(-1);
    if (n === 1 && p === 'e') return 14; if (n === 1 && p === 'b') return 13;
    if (n === 7 && p === 'e') return 12; if (n === 7 && p === 'o') return 11;
    return { 3: 10, 2: 9, 1: 8, 12: 7, 11: 6, 10: 5, 7: 4, 6: 3, 5: 2, 4: 1 }[n];
  }
  function kill(linea) {
    linea.desde = Date.now();
    killfeed.push(linea);
    if (killfeed.length > 6) killfeed.shift();
    setTimeout(render, 7100);
  }
  function quienKill(a) {
    var j = jugadorEn(a);
    if (!j) return '';
    return '<span class="k-quien ' + bando(j.equipo) + '">' + (retrato(j.personaje) ? '<span class="k-cara">' + retrato(j.personaje) + '</span>' : '') + esc(j.id === estado.yo ? 'Vos' : j.nombre) + '</span>';
  }
  function renderKillfeed(ahora) {
    killfeed = killfeed.filter(function (k) { return ahora - k.desde < 7000; });
    if (!killfeed.length) return '';
    return '<div class="killfeed" aria-live="off">' + killfeed.slice(-4).map(function (k) {
      var h = '<div class="kill' + (k.tag ? ' con-tag' : '') + '" style="animation-delay:-' + (ahora - k.desde) + 'ms">';
      if (k.tipo === 'baza') h += quienKill(k.a) + '<svg class="k-mira"><use href="#mira"/></svg>' + quienKill(k.v);
      else if (k.tipo === 'parda') h += '<span class="k-texto">Parda en ' + k.cual + '</span>';
      else h += '<span class="k-quien ' + bando(k.equipo) + '">' + nombreEquipo(k.equipo) + '</span><span class="k-texto">' + esc(k.texto) + '</span>';
      if (k.tag) h += '<b class="k-tag">' + k.tag + '</b>';
      return h + '</div>';
    }).join('') + '</div>';
  }

  function renderMesa() {
    var g = estado.juego, mio = yo();
    var miAsiento = mio && mio.asiento !== null ? mio.asiento : 0;
    var P = g.permitidas, ahora = Date.now();
    var h = '<div class="juego"><div class="centro-juego">';

    /* --- la mesa --- */
    h += '<div class="escena' + (g.n === 6 ? ' seis' : '') + '">' + DECO_IZQ + DECO_DER;
    h += '<div class="mesa"><div class="baranda"></div><div class="pano">' + MARCA_AGUA + '</div>' + BARANDA;
    var nivel = g.truco.nivel;
    h += '<div class="apuesta">' + (nivel ? ['', 'Truco', 'Retruco', 'Vale cuatro'][nivel] + '<small>la mano vale ' + (nivel + 1) + '</small>' : 'Mano ' + g.numMano) + '</div>';

    var chico = window.innerWidth < 900;
    var seis = g.n === 6;
    var RX = chico ? 39 : seis ? 45 : 44, RY = chico ? 41 : seis ? 45 : 43;
    // con seis, las cartas jugadas de cada uno van más afuera para que no se amontonen en el centro
    var CX = seis ? (chico ? 27 : 28) : 23, CY = seis ? (chico ? 25 : 26) : 21;
    var esperados = g.esperando.asientos;
    for (var a = 0; a < g.n; a++) {
      var j = jugadorEn(a); if (!j) continue;
      var k = (a - miAsiento + g.n) % g.n;
      var ps = posicion(k, g.n, RX, RY), pc = posicion(k, g.n, CX, CY);
      var toca = !g.manoTerminada && esperados.includes(a);
      var lado = bando(j.equipo);
      h += '<div class="asiento ' + lado + (toca ? ' turno' : '') + (j.conectado ? '' : ' ido') + (j.id === estado.yo ? ' yo' : '') + (hablando[j.id] ? ' habla' : '') + '" data-jug="' + j.id + '" style="--x:' + ps.x.toFixed(1) + '%;--y:' + ps.y.toFixed(1) + '%">' +
        cara(j) + gestoDe(j.id, ahora) + '<span class="nombre">' + esc(j.id === estado.yo ? j.nombre + ' (vos)' : j.nombre) + '</span>' +
        '<span class="marcas">' + (j.id === estado.yo ? '' : '<span class="lado">' + (lado.indexOf('aliado') >= 0 ? 'compa' : lado.indexOf('rival') >= 0 ? 'rival' : '') + '</span>') +
        (g.mano === a ? '<span class="es-mano">mano</span>' : '') +
        (j.id === estado.yo ? '' : estado.companeros && estado.companeros[a]
          ? '<span class="vista" title="Cartas de tu compañero">' + estado.companeros[a].map(function (c) { return naipe(c); }).join('') + '</span>'
          : '<span class="dorsos">' + '<i></i>'.repeat(g.quedan[a]) + '</span>') +
        (!j.conectado ? '<span>sin conexión</span>' : '') + '</span>' +
        (!j.conectado && !j.bot && estado.anfitrion === estado.yo ? '<button class="boton chico suplente" data-a="a-bot" data-id="' + j.id + '">Que siga un bot</button>' : '') + '</div>';

      var cartas = '';
      g.bazas.forEach(function (b) {
        var jug = b.jugadas.find(function (x) { return x.asiento === a; });
        if (!jug) return;
        var cl = b.gana === null ? '' : (b.gana !== 'parda' && b.ganaAsiento === a) ? 'gano' : 'perdio';
        if (b.gana === 'parda') cl = '';
        var nueva = cartasNuevas[jug.carta] && ahora - cartasNuevas[jug.carta] < 300;
        cartas += naipe(jug.carta, cl + (nueva ? ' nueva' : ''), '--dx:' + Math.round(ps.cos * 70) + ';--dy:' + Math.round(ps.sin * 70));
      });
      if (cartas) h += '<div class="jugadas" style="--x:' + pc.x.toFixed(1) + '%;--y:' + pc.y.toFixed(1) + '%">' + cartas + '</div>';
    }

    globos = globos.filter(function (b) { return ahora - b.desde < 3000; });
    globos.forEach(function (b) {
      var j = jugadorEn(b.asiento); if (!j) return;
      var k = (b.asiento - miAsiento + g.n) % g.n, ps = posicion(k, g.n, 40, 36);
      var gx = Math.max(chico ? 24 : 12, Math.min(chico ? 76 : 88, ps.x));
      h += '<div class="globo ' + bando(j.equipo) + (ps.y < 35 ? ' abajo' : '') + '" style="--x:' + gx.toFixed(1) + '%;--y:' + ps.y.toFixed(1) + '%;animation-delay:-' + (ahora - b.desde) + 'ms">' + esc(b.texto) + '</div>';
    });
    h += '</div>' + renderKillfeed(ahora) + '</div>';

    /* --- cartel, mano y cantos --- */
    if (g.terminado) h += resumenFinal(g);
    else if (g.manoTerminada) h += resumenMano(g);
    else if (mio && mio.asiento !== null) {
      h += cartel(g, P);
      h += '<div class="abajo"><div class="bloque-mano"><div class="mi-mano' + (P.includes('jugar') ? ' toca' : '') + '">';
      g.misCartas.forEach(function (c) {
        h += '<button data-a="jugar" data-carta="' + c + '"' + (P.includes('jugar') ? '' : ' disabled') + ' aria-label="Jugar el ' + parseInt(c, 10) + ' de ' + PALO[c.slice(-1)] + '">' + naipe(c) + '</button>';
      });
      h += '</div>';
      h += '<p class="tantos">' + (g.bazas.length === 1 && !g.envido.cerrado ? (g.tengoFlor ? 'Tenés flor' : 'Tenés ' + g.misTantos + ' de envido') : '&nbsp;') + '</p></div>';
      h += '<div class="bloque-cantos">' + botones(g, P) + '</div></div>';
    }
    h += tiraOido(true);
    h += '</div>';

    /* --- anotador y registro --- */
    h += '<aside class="lateral"><div class="anotador"><div class="cols">';
    var orden = mio && mio.asiento !== null ? [mio.equipo, 1 - mio.equipo] : [0, 1];
    orden.forEach(function (e) {
      h += '<div class="col ' + bando(e) + '"><h3>' + nombreEquipo(e) + '</h3><div class="total">' + g.puntos[e] + '</div>' + fosforos(g.puntos[e], g.objetivo) + '</div>';
    });
    h += '</div><p class="meta">A ' + g.objetivo + (g.conFlor ? ', con flor' : ', sin flor') + '</p></div>';
    if (g.n > 2 && mio && mio.asiento !== null) h += panelSenas(g);
    h += '<div class="registro" aria-label="Lo que pasó en la mesa">' + registro.map(function (r) { return '<p class="' + r.clase + '">' + r.html + '</p>'; }).join('') + '</div>';
    h += '</aside></div>';
    return h;
  }

  function gestoDe(id, ahora) {
    var s = senasActivas.find(function (x) { return x.id === id && ahora - x.desde < 2800; });
    if (!s) return '';
    return '<span class="gesto" style="animation-delay:-' + (ahora - s.desde) + 'ms" aria-label="' + esc(SENAS[s.sena][1]) + '">' +
      '<span class="emo">' + SENAS[s.sena][0] + '</span><span class="rotulo">' + esc(SENAS[s.sena][4]) + '</span></span>';
  }

  function panelSenas(g) {
    var activo = !g.manoTerminada && !g.terminado && Date.now() >= esperaSena;
    var h = '<section class="senas" aria-label="Señas"><h3>Señas</h3>' +
      '<p class="ayuda">Tu compañero siempre las ve. Cada rival puede pescarla, una de cada cuatro veces.</p><div class="botones-senas">';
    Object.keys(SENAS).forEach(function (id) {
      var s = SENAS[id];
      h += '<button class="boton-sena' + (id === 'envido' ? ' ancha' : '') + '" data-a="sena" data-sena="' + id + '"' + (activo ? '' : ' disabled') + '>' +
        '<span class="emo">' + s[0] + '</span><span>' + s[1] + '</span></button>';
    });
    h += '</div>';
    if (senasMano.length) {
      h += '<ul class="senas-mano">' + senasMano.map(function (x) {
        var s = SENAS[x.sena];
        if (x.tipo === 'mia') return '<li class="mia">' + s[0] + ' Vos ' + s[3] + '</li>';
        return '<li class="' + x.tipo + '">' + s[0] + ' <b>' + esc(x.nombre) + '</b> ' + s[2] + (x.tipo === 'pescada' ? ' <em>(pescada)</em>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    var vista = estado.ajustes.verCompanero;
    if (estado.anfitrion === estado.yo) {
      h += '<div class="opcion-vista"><span>Cartas del compañero</span><span class="selector">' +
        '<button data-a="ver-companero" data-v="no" aria-pressed="' + !vista + '">Ocultas</button>' +
        '<button data-a="ver-companero" data-v="si" aria-pressed="' + vista + '">A la vista</button></span></div>';
    } else if (vista) {
      h += '<p class="ayuda">En esta mesa se ven las cartas del compañero.</p>';
    }
    return h + '</section>';
  }

  function cartel(g, P) {
    var txt = '', mio = false;
    var pend = g.flor.pendiente || g.envido.pendiente || g.truco.pendiente;
    if (pend) {
      var que = g.flor.pendiente ? { flor: 'flor', contraflor: 'contraflor', resto: 'contraflor al resto' }[g.flor.pendiente.tipo]
        : g.envido.pendiente ? nombreCadena(g.envido.cadena)
        : ['', 'truco', 'retruco', 'vale cuatro'][g.truco.pendiente.nivel];
      var quien = esc(nombreDe(pend.asiento));
      if (P.length) { txt = '<span><b>' + quien + '</b> cantó ' + que + '. ¿Qué decís?</span>'; mio = true; }
      else if (yo().equipo === pend.equipo) txt = 'Cantaron ' + que + '. Esperando que contesten.';
      else txt = '<span><b>' + quien + '</b> cantó ' + que + '. Contesta tu compañero que tiene flor.</span>';
    } else if (P.includes('jugar')) { txt = 'Te toca. Tirá una carta o cantá.'; mio = true; }
    else if (g.turno !== null) txt = 'Juega ' + esc(nombreDe(g.turno)) + '.';
    return '<p class="cartel' + (mio ? ' mio' : '') + '">' + txt + '</p>';
  }

  function botones(g, P) {
    var b = function (que, texto, clase) {
      return '<button class="boton canto ' + (clase || '') + '" data-a="cantar" data-que="' + que + '"' + (P.includes(que) ? '' : ' disabled') + '>' + texto + '</button>';
    };
    var responde = P.includes('quiero') || P.includes('noquiero') || P.includes('achico');
    var h = '';
    if (responde) {
      h += '<div class="responder">';
      if (P.includes('quiero')) h += b('quiero', 'Quiero', 'verde');
      if (P.includes('noquiero')) h += b('noquiero', 'No quiero', 'rojo');
      if (P.includes('achico')) h += b('achico', 'Con flor me achico', 'rojo');
      h += '</div><div class="cantos">';
      if (P.includes('retruco')) h += b('retruco', 'Quiero retruco', 'oro');
      if (P.includes('vale4')) h += b('vale4', 'Quiero vale cuatro', 'oro');
      ['envido', 'real', 'falta'].forEach(function (q) { if (P.includes(q)) h += b(q, { envido: 'Envido', real: 'Real envido', falta: 'Falta envido' }[q]); });
      if (P.includes('flor')) h += b('flor', 'Flor', 'oro');
      if (P.includes('contraflor')) h += b('contraflor', 'Contraflor', 'oro');
      if (P.includes('resto')) h += b('resto', 'Contraflor al resto', 'oro');
      h += '</div>';
      return h;
    }
    h += '<div class="cantos">';
    var sube = ['truco', 'retruco', 'vale4'][Math.min(g.truco.nivel, 2)];
    h += b(sube, { truco: 'Truco', retruco: 'Retruco', vale4: 'Vale cuatro' }[sube], 'oro ancho');
    h += b('envido', 'Envido') + b('real', 'Real envido') + b('falta', 'Falta envido');
    if (g.conFlor && g.tengoFlor) h += b('flor', 'Flor', 'oro');
    h += b('mazo', 'Irme al mazo', 'liso');
    h += '</div>';
    return h;
  }

  function resumenMano(g) {
    var r = g.resultado, h = '<div class="resumen">';
    h += '<h2>' + (r ? 'Mano para ' + nombreEquipo(r.gana, true) : 'Fin de la mano') + '</h2><ul>';
    g.anotado.forEach(function (x) { h += '<li><b>+' + x.pts + ' ' + nombreEquipo(x.equipo, true) + '</b> por ' + esc(x.motivo) + '</li>'; });
    h += '</ul>';
    if (g.muestra) {
      h += '<div class="muestra"><span>' + esc(nombreDe(g.muestra.asiento)) + ' ' + (nombreDe(g.muestra.asiento) === 'Vos' ? 'mostrás' : 'muestra') + ' los tantos:</span>' + g.muestra.cartas.map(function (c) { return naipe(c); }).join('') + '</div>';
    }
    h += '<button class="boton" data-a="seguir">Repartir ya</button>';
    if (estado.proximaMano) {
      var clave = g.numMano + ':' + estado.proximaMano;
      if (!cuentaMano || cuentaMano.clave !== clave) cuentaMano = { clave: clave, total: Math.max(500, estado.proximaMano - estado.ahora), desde: Date.now() };
      h += '<div class="cuenta"><i style="animation-duration:' + cuentaMano.total + 'ms;animation-delay:-' + (Date.now() - cuentaMano.desde) + 'ms"></i></div>';
    }
    return h + '</div>';
  }

  function resumenFinal(g) {
    var mio = yo(), gane = mio && mio.asiento !== null && mio.equipo === g.ganador;
    var soyAnfitrion = estado.anfitrion === estado.yo;
    var anfitrion = estado.jugadores.find(function (j) { return j.id === estado.anfitrion; });
    var h = '<div class="resumen final">';
    h += '<h2>' + (mio && mio.asiento !== null ? (gane ? '¡Ganamos!' : 'Ganaron ellos') : 'Ganó el equipo ' + (g.ganador + 1)) + '</h2>';
    h += '<p>' + g.puntos[g.ganador] + ' a ' + g.puntos[1 - g.ganador] + '</p>';
    if (soyAnfitrion) h += '<p style="margin-top:.6rem"><button class="boton oro" data-a="revancha">Jugar la revancha</button><button class="boton" data-a="a-sala">Armar equipos de nuevo</button></p>';
    else h += '<p style="margin-top:.6rem">' + esc(anfitrion ? anfitrion.nombre : 'Quien armó la mesa') + ' decide si hay revancha.</p>';
    return h + '</div>';
  }

  function tiraOido(enMesa) {
    var v = Voz.estado, h;
    if (!v.soportaReconocer) {
      return '<div class="oido"><span class="luz"></span><span class="ayuda">Este navegador no reconoce la voz. Usá Chrome o Edge en la compu para cantar hablando; con los botones podés jugar igual.</span></div>';
    }
    if (v.errorOido) return '<div class="oido problema"><span>' + esc(v.errorOido) + '</span><button class="boton liso chico" data-a="oido">Probar de nuevo</button></div>';
    if (v.quiereEscuchar) {
      h = '<div class="oido activo"><span class="luz"></span><span>Te escucho.</span>' +
        '<span class="ayuda">' + (enMesa ? 'Decí «truco», «envido», «quiero», «no quiero»…' : 'Cuando empiece la mano, cantá hablando.') + '</span>' +
        '<span class="dicho" id="dicho">' + (v.oido ? '«' + esc(v.oido) + '»' : '') + '</span></div>';
    } else {
      h = '<div class="oido"><span class="luz"></span><span class="ayuda">Los cantos por voz están apagados.</span><button class="boton liso chico" data-a="oido">Prender</button></div>';
    }
    var fallas = Object.keys(v.estadoPares).filter(function (id) { return v.estadoPares[id] === 'falló'; })
      .map(function (id) { var j = estado.jugadores.find(function (x) { return x.id === id; }); return j ? j.nombre : null; }).filter(Boolean);
    if (fallas.length) h += '<div class="oido problema"><span>No se pudo conectar el audio con ' + esc(fallas.join(', ')) + '. Alguna de las dos redes bloquea la conexión directa.</span></div>';
    return h;
  }

  /* ================= clics ================= */

  app.addEventListener('input', function (e) {
    if (e.target.id === 'nombre') form.nombre = e.target.value;
    if (e.target.id === 'codigo') { form.codigo = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); e.target.value = form.codigo; }
  });
  app.addEventListener('submit', function (e) {
    e.preventDefault();
    if (salaUrl) entrar(salaUrl); else if (form.codigo.length === 4) entrar(form.codigo); else crear();
  });

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    var a = el.dataset.a;
    if (a === 'crear' || a === 'entrar-invitado') return; // lo maneja el submit
    e.preventDefault();
    switch (a) {
      case 'entrar-codigo': entrar(form.codigo); break;
      case 'elegir-personaje':
        form.personaje = el.dataset.id; guardar('truco:personaje', form.personaje);
        if (sesion && estado) accion({ tipo: 'personaje', personaje: el.dataset.id, clave: CLAVE });
        else renderInicio();
        break;
      case 'cambiar-personaje': eligiendo = !eligiendo; render(); break;
      case 'sin-invitacion': salaUrl = ''; form.error = ''; history.replaceState(null, '', location.pathname); render(); break;
      case 'copiar': {
        var link = location.origin + location.pathname + '?sala=' + estado.sala;
        var listo = function () { aviso('Invitación copiada. Pegala en el grupo.', 'oi'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(listo, function () { aviso(link); });
        else aviso(link);
        break;
      }
      case 'llamar':
        Voz.entrar().then(function () { if (Voz.estado.enLlamada && Voz.estado.soportaReconocer && !Voz.estado.quiereEscuchar) Voz.escuchar(true); });
        break;
      case 'colgar': Voz.salir(); break;
      case 'silenciar': Voz.silenciar(); break;
      case 'oido': Voz.escuchar(Voz.estado.errorOido ? true : undefined); break;
      case 'sonido': sonido = !sonido; guardar('truco:sonido', sonido ? 'si' : 'no'); if (!sonido && window.speechSynthesis) speechSynthesis.cancel(); render(); break;
      case 'salir': accion({ tipo: 'salir' }, true).then(function () { cerrarSesion(''); }); break;
      case 'equipo': accion({ tipo: 'equipo', equipo: Number(el.dataset.eq) }); break;
      case 'cambiar': accion({ tipo: 'equipo', equipo: Number(el.dataset.eq), jugador: el.dataset.id }); break;
      case 'bot': accion({ tipo: 'bot', equipo: Number(el.dataset.eq) }); break;
      case 'sacar': accion({ tipo: 'sacar', jugador: el.dataset.id }); break;
      case 'objetivo': accion({ tipo: 'ajustes', objetivo: Number(el.dataset.v) }); break;
      case 'flor': accion({ tipo: 'ajustes', flor: el.dataset.v === 'si' }); break;
      case 'ver-companero': accion({ tipo: 'ajustes', verCompanero: el.dataset.v === 'si' }); break;
      case 'sena': hacerSena(el.dataset.sena); break;
      case 'empezar': accion({ tipo: 'empezar' }); break;
      case 'jugar': accion({ tipo: 'jugar', carta: el.dataset.carta }); break;
      case 'cantar': cantar(el.dataset.que); break;
      case 'seguir': accion({ tipo: 'seguir' }, true); break;
      case 'revancha': accion({ tipo: 'revancha' }); break;
      case 'a-sala': accion({ tipo: 'aSala' }); break;
      case 'a-bot': accion({ tipo: 'aBot', jugador: el.dataset.id }); break;
    }
  });

  /* ================= arranque ================= */

  // mantiene despierto el hosting gratuito mientras hay una mesa abierta
  setInterval(function () { if (sesion) preguntarVersion(); }, 4 * 60 * 1000);

  if (salaUrl) {
    var previa = null;
    try { previa = JSON.parse(leer('truco:sesion:' + salaUrl) || 'null'); } catch (e) {}
    if (previa && previa.token) { render(); entrar(salaUrl, previa.token); }
    else render();
  } else render();

  window.__truco = { estado: function () { return estado; }, alCanto: alCanto }; // para pruebas
})();
