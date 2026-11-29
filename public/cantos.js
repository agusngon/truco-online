/*
 * Convierte lo que escuchó el micrófono en un canto del truco.
 * Sirve en el navegador (window.Cantos) y en Node (para las pruebas).
 *
 * El reconocedor de voz no conoce la palabra "envido": suele escribir "envío",
 * "en vivo", "enviado", "en video"... Por eso acá se compara por parecido y no
 * letra por letra. Como el juego solo acepta lo que se puede cantar en ese
 * momento, conviene ser generoso al escuchar.
 */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Cantos = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizar(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /** Cuántas letras hay que cambiar para pasar de a a b (cuenta letras cruzadas como un solo cambio). */
  function distancia(a, b, tope) {
    var m = a.length, n = b.length, i, j;
    tope = tope || 2;
    if (Math.abs(m - n) > tope) return tope + 1;
    var d = [];
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) {
      for (j = 1; j <= n; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[m][n];
  }

  // Palabras que ya significan otra cosa en el juego: nunca se "corrigen".
  var PROPIAS = { no: 1, real: 1, falta: 1, vale: 1, flor: 1, resto: 1, achico: 1, al: 1, me: 1, voy: 1, con: 1, el: 1, la: 1, quiero: 1, truco: 1, retruco: 1, envido: 1, mazo: 1, cuatro: 1, contraflor: 1, si: 1, se: 1, lo: 1, te: 1, le: 1 };
  // Formas seguras: valen aunque estén en medio de una frase.
  var SEGURAS = {
    embido: 'envido', enbido: 'envido', emvido: 'envido', envidos: 'envido', envidio: 'envido', invido: 'envido',
    truko: 'truco', trucco: 'truco', trucos: 'truco',
    retruko: 'retruco', retrucos: 'retruco',
    kiero: 'quiero', maso: 'mazo', quatro: 'cuatro', '4': 'cuatro', valecuatro: 'vale cuatro', bale: 'vale',
  };

  /**
   * Devuelve las palabras "traducidas" al vocabulario del truco.
   * amplia=true: además acepta parecidos ("envío", "en vivo", "trucho", "quiere").
   */
  function traducir(palabras, amplia) {
    var out = [], n = palabras.length, corta = n <= 3;
    for (var i = 0; i < n; i++) {
      var p = palabras[i], sig = palabras[i + 1];
      // dos palabras que juntas son una
      if (sig !== undefined) {
        var junta = p + sig;
        if (p === 're' && (sig === 'truco' || SEGURAS[sig] === 'truco' || (amplia && distancia(sig, 'truco') <= 1))) { out.push('retruco'); i++; continue; }
        if (p === 'contra' && sig === 'flor') { out.push('contraflor'); i++; continue; }
        if (p.length <= 3 && !PROPIAS[sig] && (junta === 'envido' || junta === 'enbido' || junta === 'embido' || (amplia && distancia(junta, 'envido') <= 1))) { out.push('envido'); i++; continue; }
      }
      if (PROPIAS[p]) { out.push(p); continue; }
      if (SEGURAS[p]) { out.push.apply(out, SEGURAS[p].split(' ')); continue; }
      if (amplia) {
        if (p.length >= 5 && distancia(p, 'envido') <= (corta ? 2 : 1)) { out.push('envido'); continue; }
        if (p.length >= 6 && distancia(p, 'retruco') <= (corta ? 2 : 1)) { out.push('retruco'); continue; }
        if (p.length >= 4 && distancia(p, 'truco') <= (n === 1 ? 2 : 1)) { out.push('truco'); continue; }
        if (p.length >= 5 && distancia(p, 'quiero') <= (corta ? 1 : 0)) { out.push('quiero'); continue; }
        if (p.length >= 9 && distancia(p, 'contraflor') <= 1) { out.push('contraflor'); continue; }
        if (p === 'cuadro' || p === 'cuatros') { out.push('cuatro'); continue; }
      }
      out.push(p);
    }
    // "leal envido", "alta envido", "dale cuatro": la palabra de al lado dice cuál era
    if (amplia) {
      for (var k = 0; k < out.length - 1; k++) {
        if (out[k + 1] === 'envido' && !PROPIAS[out[k]]) {
          if (distancia(out[k], 'real') <= 1 || out[k] === 'ideal' || out[k] === 'reales') out[k] = 'real';
          else if (distancia(out[k], 'falta') <= 1) out[k] = 'falta';
        }
        if (out[k + 1] === 'cuatro' && !PROPIAS[out[k]] && distancia(out[k], 'vale') <= 1) out[k] = 'vale';
        if (out[k] === 'al' && (out[k + 1] === 'marzo' || out[k + 1] === 'mazos' || out[k + 1] === 'vaso')) out[k + 1] = 'mazo';
      }
    }
    return out;
  }

  var MULETILLA = { che: 1, eh: 1, ah: 1, loco: 1, amigo: 1, viejo: 1, pa: 1, papa: 1, dale: 1, ya: 1, nomas: 1, ahora: 1, primero: 1, esta: 1, boludo: 1, hermano: 1, eso: 1, bueno: 1, y: 1, si: 1, a: 1, ver: 1, pues: 1, entonces: 1, yo: 1, te: 1, le: 1, les: 1, canto: 1, digo: 1, va: 1 };
  // Si antes del canto viene una de estas, es charla sobre el juego y no un canto.
  var FRENO = { no: 1, ni: 1, nunca: 1, sin: 1, cantar: 1, cantarle: 1, cantes: 1, cantaste: 1, cantara: 1, cantaron: 1, dijo: 1, dije: 1, digas: 1, decir: 1, dijiste: 1 };

  // De más específico a menos. [canto, patrón, soloSiEsFraseCorta]
  var PATRONES = [
    ['resto', '(?:contraflor )?al resto'],
    ['contraflor', 'contraflor'],
    ['achico', 'me achico'],
    ['noquiero', 'no (?:lo |la |te |se |le )?quiero'],
    ['noquiero', 'no se quiere'],
    ['falta', 'falta envido'],
    ['falta', '(?:la )?falta', true],
    ['real', 'real envido'],
    ['real', '(?:el )?real', true],
    ['vale4', '(?:quiero )?vale cuatro'],
    ['retruco', '(?:quiero )?retruco'],
    ['retruco', 'quiero (?:el )?truco'],
    ['envido', 'envido(?: envido)*'],
    ['truco', 'truco'],
    ['quiero', 'flor quiero'],
    ['flor', 'flor'],
    ['mazo', '(?:me voy )?al mazo'],
    ['mazo', 'mazo', true],
    ['mazo', 'me voy', true],
    ['quiero', 'quiero(?: quiero)?'],
  ];
  var SIN_FRENO = { noquiero: 1, achico: 1 };

  function contar(s) { s = s.trim(); return s ? s.split(' ').length : 0; }

  function buscar(pal, desde, modo) {
    // modo 'cola': el canto es lo último que se dijo. 'cabeza': es lo primero. 'dentro': está en una frase corta.
    var fin = pal.length;
    if (modo === 'cola') while (fin > desde && MULETILLA[pal[fin - 1]]) fin--;
    var ini = desde;
    if (modo === 'cabeza') while (ini < fin && MULETILLA[pal[ini]] && pal[ini] !== 'si') ini++;
    var seg = pal.slice(0, fin).join(' ');
    var largoSeg = fin - desde;
    for (var i = 0; i < PATRONES.length; i++) {
      var canto = PATRONES[i][0], pat = PATRONES[i][1], soloCorta = PATRONES[i][2];
      var m, inicio;
      if (modo === 'cola') {
        if (soloCorta && !(largoSeg <= 3)) continue;
        m = new RegExp('(?:^| )(' + pat + ')$').exec(seg);
        if (!m) continue;
        inicio = contar(seg.slice(0, m.index + (m[0].length - m[1].length)));
        if (soloCorta && inicio > desde + 1) continue;
      } else {
        if (soloCorta) continue;
        if (canto === 'quiero' && pat.indexOf('flor') < 0 && largoSeg > 3) continue; // "quiero ver qué hace" no es un quiero
        var resto = pal.slice(ini, fin).join(' ');
        m = new RegExp(modo === 'cabeza' ? '^(' + pat + ')(?: |$)' : '(?:^| )(' + pat + ')(?: |$)').exec(resto);
        if (!m) continue;
        inicio = ini + contar(resto.slice(0, m.index + m[0].indexOf(m[1])));
      }
      if (inicio < desde) continue;
      if (!SIN_FRENO[canto]) {
        var frenado = false;
        for (var k = Math.max(desde, inicio - 3); k < inicio; k++) if (FRENO[pal[k]]) frenado = true;
        if (frenado) continue;
      }
      return { canto: canto, desde: inicio, hasta: inicio + contar(m[1]) };
    }
    return null;
  }

  /**
   * @param {string} textoCrudo  lo que devolvió el reconocedor
   * @param {number} [desde]     palabras ya usadas de esta misma frase (para no repetir un canto)
   * @returns {{canto:string, texto:string, desde:number, hasta:number}|null}
   * cantos: truco retruco vale4 envido real falta quiero noquiero flor contraflor resto achico mazo
   */
  function interpretar(textoCrudo, desde) {
    var t = normalizar(textoCrudo);
    if (!t) return null;
    desde = desde || 0;
    var palabras = t.split(' ');
    var amplia = traducir(palabras, true), estricta = traducir(palabras, false);
    var r = buscar(amplia, Math.min(desde, amplia.length), 'cola');
    if (!r) r = buscar(estricta, Math.min(desde, estricta.length), 'cabeza');
    if (!r && estricta.length - desde <= 6) r = buscar(estricta, Math.min(desde, estricta.length), 'dentro');
    if (!r) return null;
    r.texto = t;
    return r;
  }

  /* ---------- segundo intento: comparar por sonido contra lo que se puede cantar ahora ---------- */

  /** Cómo suena una frase, sin importar cómo se escriba: "en bidón" y "envido" quedan casi iguales. */
  function sonido(s) {
    return normalizar(s).replace(/ /g, '')
      .replace(/h/g, '').replace(/qu/g, 'k').replace(/c([ei])/g, 's$1').replace(/c/g, 'k')
      .replace(/v/g, 'b').replace(/z/g, 's').replace(/x/g, 's').replace(/ll/g, 'y').replace(/w/g, 'u')
      .replace(/g([ei])/g, 'j$1').replace(/(.)\1+/g, '$1');
  }

  var FORMAS = {
    truco: ['truco'], retruco: ['retruco', 'quiero retruco'], vale4: ['vale cuatro', 'quiero vale cuatro'],
    envido: ['envido'], real: ['real envido'], falta: ['falta envido'],
    quiero: ['quiero'], noquiero: ['no quiero'],
    flor: ['flor'], contraflor: ['contraflor'], resto: ['contraflor al resto', 'al resto'], achico: ['me achico', 'con flor me achico'],
    mazo: ['al mazo', 'me voy al mazo'],
  };

  var TODOS = Object.keys(FORMAS);

  /**
   * Cuando la frase no se entendió como canto: ¿suena casi igual a algo que se puede cantar ahora?
   * Solo mira lo último que se dijo (hasta 4 palabras) y exige un parecido claro.
   * @param {string[]} permitidos  cantos válidos en este momento
   */
  function adivinar(textoCrudo, permitidos, desde) {
    var t = normalizar(textoCrudo);
    if (!t || !permitidos || !permitidos.length) return null;
    if (interpretar(textoCrudo, desde)) return null; // ya es un canto claro: no convertirlo en otro
    var pal = t.split(' ');
    desde = Math.min(desde || 0, pal.length);
    var fin = pal.length;
    while (fin > desde && MULETILLA[pal[fin - 1]] && pal[fin - 1] !== 'si') fin--;
    // De la frase más larga a la más corta: "real en bidón" es real envido, no un envido suelto.
    for (var largo = Math.min(4, fin - desde); largo >= 1; largo--) {
      var ini = fin - largo, trozo = pal.slice(ini, fin);
      var s = sonido(trozo.join(' '));
      if (s.length < 4) continue;
      var frenado = false;
      for (var k = Math.max(desde, ini - 3); k < ini; k++) if (FRENO[pal[k]]) frenado = true;
      var tieneNo = trozo.indexOf('no') >= 0 || pal[ini - 1] === 'no';
      var mejor = null, segundo = Infinity;
      for (var i = 0; i < TODOS.length; i++) {
        var canto = TODOS[i], formas = FORMAS[canto];
        if (frenado && !SIN_FRENO[canto]) continue;
        if (canto === 'quiero' && tieneNo) continue;      // nunca convertir un "no ..." en "quiero"
        if (canto === 'noquiero' && !tieneNo) continue;   // ni inventar un "no"
        var nota = Infinity;
        for (var f = 0; f < formas.length; f++) {
          var obj = sonido(formas[f]);
          var tope = obj.length <= 5 ? 1 : 2;
          var d = distancia(s, obj, tope);
          if (d <= tope) nota = Math.min(nota, d / obj.length);
        }
        if (nota === Infinity) continue;
        if (!mejor || nota < mejor.nota) { if (mejor) segundo = mejor.nota; mejor = { canto: canto, nota: nota }; }
        else if (nota < segundo) segundo = nota;
      }
      if (!mejor) continue;
      if (permitidos.indexOf(mejor.canto) < 0) return null; // suena más a un canto que ahora no se puede: no torcerlo hacia otro
      if (segundo - mejor.nota < 0.08) return null; // dos cantos distintos suenan igual de cerca: no adivinar
      return { canto: mejor.canto, texto: t, desde: ini, hasta: fin, adivinado: true };
    }
    return null;
  }

  var COMO_SE_DICE = {
    truco: 'Truco', retruco: 'Quiero retruco', vale4: 'Quiero vale cuatro',
    envido: 'Envido', real: 'Real envido', falta: 'Falta envido',
    quiero: 'Quiero', noquiero: 'No quiero',
    flor: 'Flor', contraflor: 'Contraflor', resto: 'Contraflor al resto', achico: 'Con flor me achico',
    mazo: 'Me voy al mazo',
  };

  return { interpretar: interpretar, adivinar: adivinar, sonido: sonido, normalizar: normalizar, distancia: distancia, COMO_SE_DICE: COMO_SE_DICE };
});
