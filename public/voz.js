/*
 * La voz de la mesa:
 *  1) la llamada entre los jugadores (WebRTC, audio directo de navegador a navegador)
 *  2) el oído del juego: reconoce los cantos que decís y avisa a la app
 */
window.Voz = (function () {
  'use strict';

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  var st = {
    enLlamada: false,
    entrando: false,
    silenciado: false,
    escuchando: false,      // el reconocedor está activo
    quiereEscuchar: false,  // el usuario lo dejó prendido
    soportaReconocer: !!SR,
    soportaLlamada: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection),
    error: '',
    errorOido: '',
    oido: '',
    estadoPares: {},        // id -> 'conectando' | 'conectado' | 'falló'
  };

  var cfg = {
    accion: function () { return Promise.resolve({}); },
    enviarSenal: function () { return Promise.resolve(); },
    alCambiar: function () {},
    alHablar: function () {},
    alOir: function () {},
    alCanto: function () { return false; },
    permitidos: function () { return []; },
    miId: null,
  };

  var flujo = null, flujoMedicion = null, ctxAudio = null;
  var pares = new Map();        // id -> { pc, audio, medidor }
  var iceEnEspera = new Map();  // id -> [candidatos que llegaron antes que la oferta]
  var iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  var medidores = new Map();
  var ultimaVozPropia = 0, ultimaVozAjena = 0, entreALas = 0;
  var colaSenales = Promise.resolve();

  function cambio() { try { cfg.alCambiar(); } catch (e) { console.error(e); } }

  /* ================= llamada ================= */

  function senal(para, datos) {
    // de a una y en orden: la oferta tiene que llegar antes que sus candidatos
    colaSenales = colaSenales.then(function () { return cfg.enviarSenal(para, datos); }).catch(function () {});
    return colaSenales;
  }

  function medir(id, stream, esPropio) {
    dejarDeMedir(id);
    if (!ctxAudio) return;
    try {
      var fuente = ctxAudio.createMediaStreamSource(stream);
      var analizador = ctxAudio.createAnalyser();
      analizador.fftSize = 512;
      fuente.connect(analizador);
      var datos = new Float32Array(analizador.fftSize);
      var hablando = false, hasta = 0;
      var timer = setInterval(function () {
        analizador.getFloatTimeDomainData(datos);
        var s = 0;
        for (var i = 0; i < datos.length; i++) s += datos[i] * datos[i];
        var rms = Math.sqrt(s / datos.length);
        var ahora = Date.now();
        if (esPropio && rms > 0.005) ultimaVozPropia = ahora;
        if (!esPropio && rms > 0.02) ultimaVozAjena = ahora;
        if (rms > 0.02) hasta = ahora + 450;
        var h = ahora < hasta && !(esPropio && st.silenciado);
        if (h !== hablando) { hablando = h; cfg.alHablar(id, h); }
      }, 90);
      medidores.set(id, { timer: timer, fuente: fuente });
    } catch (e) { /* sin medidor no pasa nada */ }
  }

  function dejarDeMedir(id) {
    var m = medidores.get(id);
    if (!m) return;
    clearInterval(m.timer);
    try { m.fuente.disconnect(); } catch (e) {}
    medidores.delete(id);
    cfg.alHablar(id, false);
  }

  function cerrarPar(id) {
    var p = pares.get(id);
    if (!p) return;
    pares.delete(id);
    try { p.pc.onicecandidate = p.pc.ontrack = p.pc.onconnectionstatechange = null; p.pc.close(); } catch (e) {}
    if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
    clearTimeout(p.reintento);
    dejarDeMedir(id);
    delete st.estadoPares[id];
  }

  function crearPar(id, ofrezco) {
    cerrarPar(id);
    var pc = new RTCPeerConnection({ iceServers: iceServers });
    var p = { pc: pc, audio: null, ofrezco: ofrezco, reintento: null };
    pares.set(id, p);
    st.estadoPares[id] = 'conectando';
    flujo.getTracks().forEach(function (t) { pc.addTrack(t, flujo); });

    pc.onicecandidate = function (e) { if (e.candidate) senal(id, { tipo: 'ice', c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.ontrack = function (e) {
      var stream = e.streams[0] || new MediaStream([e.track]);
      if (!p.audio) {
        p.audio = document.createElement('audio');
        p.audio.autoplay = true;
        p.audio.setAttribute('playsinline', '');
        document.getElementById('audios').appendChild(p.audio);
      }
      p.audio.srcObject = stream;
      var pr = p.audio.play();
      if (pr && pr.catch) pr.catch(function () {});
      medir(id, stream, false);
    };
    pc.onconnectionstatechange = function () {
      var s = pc.connectionState;
      if (s === 'connected') st.estadoPares[id] = 'conectado';
      else if (s === 'failed') {
        st.estadoPares[id] = 'falló';
        // quien ofreció vuelve a intentar un par de veces
        if (p.ofrezco && st.enLlamada && (p.intentos || 0) < 2) {
          var n = (p.intentos || 0) + 1;
          p.reintento = setTimeout(function () { if (st.enLlamada && pares.get(id) === p) { var q = crearPar(id, true); q.intentos = n; ofrecer(id, q); } }, 1500);
        }
      } else if (s === 'connecting' || s === 'new') st.estadoPares[id] = 'conectando';
      cambio();
    };
    return p;
  }

  function ofrecer(id, p) {
    return p.pc.createOffer().then(function (o) { return p.pc.setLocalDescription(o); })
      .then(function () { return senal(id, { tipo: 'oferta', sdp: p.pc.localDescription }); })
      .catch(function (e) { console.warn('oferta', e); });
  }

  function vaciarIce(id, p) {
    var cola = iceEnEspera.get(id) || [];
    iceEnEspera.delete(id);
    cola.forEach(function (c) { p.pc.addIceCandidate(c).catch(function () {}); });
  }

  function recibirSenal(de, d) {
    if (!st.enLlamada || !flujo || !d) return;
    var p = pares.get(de);
    if (d.tipo === 'oferta') {
      p = crearPar(de, false);
      p.pc.setRemoteDescription(d.sdp)
        .then(function () { vaciarIce(de, p); return p.pc.createAnswer(); })
        .then(function (a) { return p.pc.setLocalDescription(a); })
        .then(function () { return senal(de, { tipo: 'respuesta', sdp: p.pc.localDescription }); })
        .catch(function (e) { console.warn('respuesta', e); });
      cambio();
    } else if (d.tipo === 'respuesta') {
      if (!p) return;
      p.pc.setRemoteDescription(d.sdp).then(function () { vaciarIce(de, p); }).catch(function (e) { console.warn(e); });
    } else if (d.tipo === 'ice') {
      if (p && p.pc.remoteDescription && p.pc.remoteDescription.type) p.pc.addIceCandidate(d.c).catch(function () {});
      else { if (!iceEnEspera.has(de)) iceEnEspera.set(de, []); iceEnEspera.get(de).push(d.c); }
    } else if (d.tipo === 'chau') {
      cerrarPar(de); cambio();
    }
  }

  function anunciarme() {
    return cfg.accion({ tipo: 'llamada', dentro: true }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'No pude entrar a la llamada');
      (r.pares || []).forEach(function (id) { var p = crearPar(id, true); ofrecer(id, p); });
    });
  }

  function entrar() {
    if (st.enLlamada || st.entrando) return Promise.resolve();
    if (!st.soportaLlamada) { st.error = 'Este navegador no permite llamadas. Probá con Chrome, Edge o Safari actualizados.'; cambio(); return Promise.resolve(); }
    st.entrando = true; st.error = ''; cambio();
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
      .then(function (s) {
        flujo = s;
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!ctxAudio && AC) ctxAudio = new AC();
          if (ctxAudio && ctxAudio.state === 'suspended') ctxAudio.resume();
          flujoMedicion = flujo.clone(); // copia para medir mi voz aunque esté silenciado
          medir(cfg.miId, flujoMedicion, true);
        } catch (e) {}
        return fetch('/api/config').then(function (r) { return r.json(); }).then(function (c) { if (c.iceServers) iceServers = c.iceServers; }).catch(function () {});
      })
      .then(function () {
        st.enLlamada = true; st.silenciado = false; entreALas = Date.now(); ultimaVozPropia = 0; ultimaVozAjena = 0;
        return anunciarme();
      })
      .then(function () { st.entrando = false; cambio(); })
      .catch(function (e) {
        st.entrando = false; st.enLlamada = false;
        if (flujo) { flujo.getTracks().forEach(function (t) { t.stop(); }); flujo = null; }
        st.error = (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'))
          ? 'El navegador no tiene permiso para usar el micrófono. Habilitalo desde el candado de la barra de direcciones y volvé a intentar.'
          : (e && e.name === 'NotFoundError') ? 'No encontré ningún micrófono conectado.'
          : 'No pude entrar a la llamada: ' + ((e && e.message) || 'error desconocido');
        cambio();
      });
  }

  function salir(avisar) {
    if (!st.enLlamada && !flujo) return;
    Array.from(pares.keys()).forEach(function (id) { if (avisar !== false) senal(id, { tipo: 'chau' }); cerrarPar(id); });
    dejarDeMedir(cfg.miId);
    [flujo, flujoMedicion].forEach(function (f) { if (f) f.getTracks().forEach(function (t) { t.stop(); }); });
    flujo = flujoMedicion = null;
    st.enLlamada = false; st.silenciado = false;
    if (avisar !== false) cfg.accion({ tipo: 'llamada', dentro: false });
    cambio();
  }

  function silenciar(si) {
    st.silenciado = si === undefined ? !st.silenciado : !!si;
    if (flujo) flujo.getAudioTracks().forEach(function (t) { t.enabled = !st.silenciado; });
    cambio();
  }

  /** Con cada estado de la mesa: cortar con quien se fue y volver a anunciarme si el servidor me perdió. */
  var reanunciando = false;
  function sincronizar(jugadores, yo) {
    if (!st.enLlamada) return;
    var enLlamada = {};
    jugadores.forEach(function (j) { if (j.enLlamada && j.conectado) enLlamada[j.id] = true; });
    Array.from(pares.keys()).forEach(function (id) { if (!enLlamada[id]) cerrarPar(id); });
    var mio = jugadores.find(function (j) { return j.id === yo; });
    if (mio && !mio.enLlamada && !reanunciando && !st.entrando) {
      reanunciando = true;
      anunciarme().catch(function () {}).then(function () { reanunciando = false; });
    }
  }

  /**
   * ¿Lo que se escuchó lo dije yo, o salió del parlante?
   * Solo se duda cuando otro jugador habló hace un instante: si nadie más
   * estaba hablando, lo que oyó el micrófono fui yo.
   */
  function habloHacePoco() {
    if (!st.enLlamada || !medidores.has(cfg.miId)) return true; // sin llamada no hay cómo saberlo
    var ahora = Date.now();
    if (ahora - ultimaVozAjena > 3000) return true;
    // si el medidor nunca registró mi voz, no está midiendo bien: no bloquear por eso
    if (!ultimaVozPropia) return ahora - entreALas > 15000;
    return ahora - ultimaVozPropia < 5000;
  }

  /* ================= reconocimiento de cantos ================= */

  var reco = null, sesionReco = 0;
  var usadas = {};      // frase del reconocedor -> palabras ya convertidas en canto
  var timerFrase = null;
  var arranques = [];
  function procesar(k, alternativas, final) {
    var N = window.Cantos.normalizar;
    var ya = usadas[k] || 0;
    var palabras = N(alternativas[0]).split(' ');
    st.oido = palabras.slice(-6).join(' ');
    cfg.alOir(st.oido, final);

    var candidatos = [];
    var sumar = function (c) { if (c && !candidatos.some(function (x) { return x.canto === c.canto; })) candidatos.push(c); };
    alternativas.forEach(function (a) { sumar(window.Cantos.interpretar(a, ya)); });
    // segundo intento: lo que suena casi igual a algo que se puede cantar ahora
    var permitidos = cfg.permitidos();
    alternativas.forEach(function (a) { sumar(window.Cantos.adivinar(a, permitidos, ya)); });

    clearTimeout(timerFrase);
    if (!candidatos.length) return;
    var disparar = function (esFinal) {
      if (cfg.alCanto(candidatos, esFinal)) usadas[k] = Math.max(usadas[k] || 0, candidatos[0].hasta);
    };
    if (final) { disparar(true); return; }
    // Frase a medio decir: esperar lo justo por si sigue.
    var c = candidatos[0];
    var sigue = (c.canto === 'quiero' && (permitidos.indexOf('retruco') >= 0 || permitidos.indexOf('vale4') >= 0)) ||
      (c.canto === 'contraflor' && permitidos.indexOf('resto') >= 0);
    var solo = c.desde - ya <= 1 && !c.adivinado; // el canto es todo lo que dijo
    var espera = sigue ? 550 : c.adivinado ? 450 : solo ? 90 : 280;
    timerFrase = setTimeout(function () { disparar(false); }, espera);
  }

  function arrancarReco() {
    if (!st.quiereEscuchar || !SR || reco) return;
    var ahora = Date.now();
    arranques = arranques.filter(function (x) { return ahora - x < 6000; });
    if (arranques.length >= 6) {
      st.quiereEscuchar = false;
      st.errorOido = 'El reconocimiento de voz no arranca en este navegador. Pasa en Brave, en algunos celulares y cuando choca con la llamada. Probá con Chrome o Edge; mientras tanto podés cantar con los botones.';
      cambio(); return;
    }
    arranques.push(ahora);
    var r = new SR();
    var sesion = ++sesionReco;
    r.lang = 'es-AR';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 6;
    r.onstart = function () { st.escuchando = true; st.errorOido = ''; cambio(); };
    r.onresult = function (e) {
      arranques = []; // si escucha, anda
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var res = e.results[i], alts = [];
        for (var k = 0; k < res.length; k++) alts.push(res[k].transcript);
        procesar(sesion + ':' + i, alts, res.isFinal);
      }
    };
    r.onerror = function (e) {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        st.quiereEscuchar = false;
        st.errorOido = 'El navegador no tiene permiso para usar el micrófono.';
      } else if (e.error === 'audio-capture') {
        st.errorOido = 'No pude tomar el micrófono para reconocer la voz.';
      } else if (e.error === 'network') {
        st.errorOido = 'El reconocimiento de voz necesita internet y no pudo conectarse.';
      } else if (e.error === 'language-not-supported') {
        st.quiereEscuchar = false;
        st.errorOido = 'Este navegador no reconoce español. Probá con Chrome o Edge.';
      }
    };
    r.onend = function () {
      if (reco === r) reco = null;
      st.escuchando = false;
      cambio();
      usadas = {};
      if (st.quiereEscuchar) setTimeout(arrancarReco, 120);
    };
    reco = r;
    try { r.start(); } catch (e) { reco = null; }
  }

  function escuchar(si) {
    var quiere = si === undefined ? !st.quiereEscuchar : !!si;
    if (quiere && !SR) { st.errorOido = 'Este navegador no reconoce la voz. Usá Chrome o Edge en la compu; mientras tanto podés cantar con los botones.'; cambio(); return; }
    st.quiereEscuchar = quiere;
    st.errorOido = '';
    if (quiere) { arranques = []; arrancarReco(); }
    else if (reco) { try { reco.stop(); } catch (e) {} }
    cambio();
  }

  // al volver a la pestaña, el reconocedor a veces quedó dormido
  document.addEventListener('visibilitychange', function () { if (!document.hidden && st.quiereEscuchar && !reco) arrancarReco(); });
  window.addEventListener('pagehide', function () { salir(); });

  return {
    estado: st,
    configurar: function (c) { Object.keys(c).forEach(function (k) { cfg[k] = c[k]; }); },
    entrar: entrar, salir: salir, silenciar: silenciar, sincronizar: sincronizar, recibirSenal: recibirSenal,
    escuchar: escuchar, habloHacePoco: habloHacePoco,
    _procesar: procesar, // para pruebas
  };
})();
