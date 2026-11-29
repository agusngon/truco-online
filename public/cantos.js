/*
 * Convierte lo que escuchó el micrófono en un canto del truco.
 * Sirve en el navegador (window.Cantos) y en Node (para las pruebas).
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

  // Formas en que el reconocedor suele escribir cada palabra.
  var ENVIDO = '(?:en ?[vb]ido|em[vb]ido|envidio|en ?[vb]idos)';
  var ENVIDO_DUDOSO = '(?:en video|en vivo|enviado|convido|en vino|olvido|en vida)';
  var TRUCO = '(?:truco|truko|trucco|trucos)';
  var TRUCO_DUDOSO = '(?:troco|turco|trucho|truca|truque)';
  var QUIERO = '(?:quiero|kiero)';
  var CUATRO = '(?:cuatro|4|quatro)';

  var MAX_PALABRAS = 6;
  // muletillas que no cambian el canto: "dale, truco", "bueno quiero", "te canto envido che"
  var RELLENO = /\b(?:dale|bueno|che|y|si|eh|ah|te|le|les|canto|digo|va|ahi|pues|entonces|yo|vamos|a ver|primero|esta|el|la|un|una)\b/g;

  function re(s) { return new RegExp('\\b' + s + '\\b'); }

  /**
   * @returns {{canto:string, texto:string}|null}
   * cantos: truco retruco vale4 envido real falta quiero noquiero flor contraflor resto achico mazo
   */
  function interpretar(textoCrudo) {
    var t = normalizar(textoCrudo);
    if (!t) return null;
    if (t.split(' ').length > MAX_PALABRAS) return null; // una frase larga es charla, no un canto
    var solo = t.replace(RELLENO, ' ').replace(/\s+/g, ' ').trim(); // la frase sin muletillas
    var canto = null;

    if (re('(?:contra ?flor )?al resto').test(t)) canto = 'resto';
    else if (re('contra ?flor').test(t)) canto = 'contraflor';
    else if (re('me achico').test(t)) canto = 'achico';
    else if (re('no (?:lo |la |te |se |le )?' + QUIERO).test(t) || re('no se quiere').test(t)) canto = 'noquiero';
    else if (re('falta ' + ENVIDO).test(t) || re('^(?:falta|falta ' + ENVIDO_DUDOSO + ')$').test(solo)) canto = 'falta';
    else if (re('real ' + ENVIDO).test(t) || re('^(?:real|real ' + ENVIDO_DUDOSO + ')$').test(solo)) canto = 'real';
    else if (re('[vb]ale ?' + CUATRO).test(t)) canto = 'vale4';
    else if (re('re ?' + TRUCO).test(t) || re(QUIERO + ' (?:el |re )?' + TRUCO).test(t) || re('^(?:recluto|re turco|retruque|retrucho)$').test(solo)) canto = 'retruco';
    else if (re(ENVIDO).test(t) || re('^' + ENVIDO_DUDOSO + '$').test(solo)) canto = 'envido';
    else if (re(TRUCO).test(t) || re('^' + TRUCO_DUDOSO + '$').test(solo)) canto = 'truco';
    else if (re('flor').test(t)) canto = re(QUIERO).test(t) ? 'quiero' : 'flor';
    else if (re('al ma[zs]o').test(t) || solo === 'mazo' || solo === 'me voy') canto = 'mazo';
    else if (re(QUIERO).test(t)) canto = 'quiero';

    return canto ? { canto: canto, texto: t } : null;
  }

  var COMO_SE_DICE = {
    truco: 'Truco', retruco: 'Quiero retruco', vale4: 'Quiero vale cuatro',
    envido: 'Envido', real: 'Real envido', falta: 'Falta envido',
    quiero: 'Quiero', noquiero: 'No quiero',
    flor: 'Flor', contraflor: 'Contraflor', resto: 'Contraflor al resto', achico: 'Con flor me achico',
    mazo: 'Me voy al mazo',
  };

  return { interpretar: interpretar, normalizar: normalizar, COMO_SE_DICE: COMO_SE_DICE };
});
