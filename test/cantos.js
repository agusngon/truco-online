'use strict';
const assert = require('assert');
const { interpretar } = require('../public/cantos');

const casos = [
  ['Truco', 'truco'], ['¡Truco!', 'truco'], ['dale, truco', 'truco'], ['te canto truco che', 'truco'],
  ['Quiero retruco', 'retruco'], ['retruco', 'retruco'], ['re truco', 'retruco'], ['quiero re truco', 'retruco'], ['quiero truco', 'retruco'],
  ['Quiero vale cuatro', 'vale4'], ['vale 4', 'vale4'], ['quiero vale 4', 'vale4'], ['valecuatro', 'vale4'], ['dale cuatro', 'vale4'],
  ['Envido', 'envido'], ['envido envido', 'envido'], ['en vido', 'envido'], ['embido', 'envido'],
  ['el envido está primero', 'envido'], ['primero envido', 'envido'],
  ['Real envido', 'real'], ['Falta envido', 'falta'], ['la falta', 'falta'],
  ['Quiero', 'quiero'], ['sí, quiero', 'quiero'], ['bueno dale quiero', 'quiero'],
  ['No quiero', 'noquiero'], ['no, no quiero', 'noquiero'], ['no la quiero', 'noquiero'], ['no se quiere', 'noquiero'], ['no quiero nada', 'noquiero'],
  ['Flor', 'flor'], ['contraflor', 'contraflor'], ['contra flor', 'contraflor'], ['contraflor al resto', 'resto'], ['al resto', 'resto'],
  ['con flor me achico', 'achico'], ['con flor quiero', 'quiero'],
  ['me voy al mazo', 'mazo'], ['al mazo', 'mazo'], ['al maso', 'mazo'],

  // lo que el reconocedor suele escribir cuando decís "envido"
  ['envío', 'envido'], ['Envío.', 'envido'], ['enviado', 'envido'], ['envidia', 'envido'], ['En vídeo', 'envido'], ['en vivo', 'envido'],
  ['en video', 'envido'], ['olvido', 'envido'], ['convido', 'envido'], ['en vino', 'envido'], ['invito', 'envido'],
  ['real en video', 'real'], ['real envío', 'real'], ['leal envido', 'real'], ['falta en vivo', 'falta'], ['falta envío', 'falta'], ['alta envido', 'falta'],
  // y con los demás cantos
  ['trucho', 'truco'], ['turco', 'truco'], ['tuco', 'truco'], ['troco', 'truco'], ['quiero retrucó', 'retruco'], ['re trucho', 'retruco'],
  ['quiere', 'quiero'], ['kiero', 'quiero'], ['no quiere', 'noquiero'],

  // cantar al final de una frase larga, o cantar y seguir hablando
  ['che qué calor que hace hoy en buenos aires truco', 'truco'],
  ['bueno a ver qué tenemos acá envido', 'envido'],
  ['envido a ver qué tenés', 'envido'],
  ['truco y a llorar a la iglesia', 'truco'],
  ['no quiero nada de eso', 'noquiero'],

  // charla que NO tiene que disparar nada
  ['no sé si cantarle truco o esperar un poco más', null],
  ['no cantes truco', null], ['no le cantes envido', null], ['me dijo truco', null],
  ['quiero ver qué hace el otro primero', null],
  ['pasame la sal', null], ['qué calor que hace', null], ['está en vivo el partido de hoy', null],
  ['', null], ['jaja', null], ['el turco no vino', null], ['la verdad que hoy no quiero salir a ningún lado con este frío', null],
];

let mal = 0;
for (const [frase, esperado] of casos) {
  const r = interpretar(frase);
  const obtuvo = r ? r.canto : null;
  if (obtuvo !== esperado) { mal++; console.log(`  ✗ "${frase}" → ${obtuvo} (esperaba ${esperado})`); }
}

// un canto ya usado no se repite cuando la misma frase vuelve a llegar, pero uno nuevo sí entra
const a = interpretar('bueno truco');
assert.strictEqual(interpretar('bueno truco', a.hasta), null, 'repitió un canto ya usado');
assert.strictEqual(interpretar('Bueno, truco.', a.hasta), null);
const b = interpretar('bueno truco dale quiero', a.hasta);
assert.ok(b && b.canto === 'quiero', 'no tomó el canto nuevo de la misma frase');

// segundo intento por sonido, contra lo que se puede cantar en ese momento
const { adivinar } = require('../public/cantos');
const P1 = ['envido', 'real', 'falta', 'truco', 'mazo'];
const P2 = ['quiero', 'noquiero', 'retruco', 'envido', 'real', 'falta'];
const P3 = ['quiero', 'noquiero', 'vale4'];
const porSonido = [
  [P1, 'en bidón', 'envido'], [P1, 'embudo', 'envido'], [P1, 'he venido', 'envido'], [P1, 'un vídeo', 'envido'],
  [P1, 'truck', 'truco'], [P1, 'true co', 'truco'], [P1, 'rial en vivo', 'real'], [P1, 'real en bidón', 'real'], [P1, 'falta en vídeo', 'falta'],
  [P2, 'quiero retrato', 'retruco'], [P2, 'no quiera', 'noquiero'], [P2, 'cuero', 'quiero'],
  [P3, 'vale cuadro', 'vale4'], [P3, 'bale cuatro', 'vale4'],
  // no tiene que inventar cantos
  [P1, 'emilio', null], [P1, 'falta el vidrio', null], [P1, 'hola cómo estás', null], [P1, 'pasame la sal', null], [P1, 'bendito', null],
  [P1, 'qué calor', null], [P1, 'no cantes en bidón', null], [P3, 'quiero ver el cuadro', null], [[], 'envido', null],
  [['truco'], 'envido', null], [P2, 'truco', null], [P2, 'trucho', null], [['quiero', 'noquiero', 'retruco'], 'quiero retrato', 'retruco'], [['quiero', 'noquiero'], 'no quiero', 'noquiero'], [['quiero', 'noquiero'], 'no fiero', 'noquiero'],
];
for (const [P, frase, esperado] of porSonido) {
  const directo = interpretar(frase);
  const r = directo ? (P.includes(directo.canto) ? directo : null) : adivinar(frase, P, 0);
  const obtuvo = r ? r.canto : null;
  if (obtuvo !== esperado) { mal++; console.log(`  ✗ por sonido "${frase}" → ${obtuvo} (esperaba ${esperado})`); }
}

assert.strictEqual(mal, 0, `${mal} frases mal interpretadas`);
console.log(`OK voz: ${casos.length + porSonido.length} frases interpretadas bien.`);
