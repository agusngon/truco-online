'use strict';
const assert = require('assert');
const { interpretar } = require('../public/cantos');

const casos = [
  ['Truco', 'truco'], ['¡Truco!', 'truco'], ['dale, truco', 'truco'], ['te canto truco che', 'truco'],
  ['Quiero retruco', 'retruco'], ['retruco', 'retruco'], ['re truco', 'retruco'], ['quiero re truco', 'retruco'], ['quiero truco', 'retruco'],
  ['Quiero vale cuatro', 'vale4'], ['vale 4', 'vale4'], ['quiero vale 4', 'vale4'], ['valecuatro', 'vale4'],
  ['Envido', 'envido'], ['envido envido', 'envido'], ['en vido', 'envido'], ['embido', 'envido'], ['En vídeo', 'envido'], ['en vivo', 'envido'],
  ['el envido está primero', 'envido'], ['primero envido', 'envido'],
  ['Real envido', 'real'], ['real en video', 'real'], ['Falta envido', 'falta'], ['falta en vivo', 'falta'], ['la falta', 'falta'],
  ['Quiero', 'quiero'], ['sí, quiero', 'quiero'], ['bueno dale quiero', 'quiero'],
  ['No quiero', 'noquiero'], ['no, no quiero', 'noquiero'], ['no la quiero', 'noquiero'], ['no se quiere', 'noquiero'],
  ['Flor', 'flor'], ['contraflor', 'contraflor'], ['contra flor', 'contraflor'], ['contraflor al resto', 'resto'], ['al resto', 'resto'],
  ['con flor me achico', 'achico'], ['con flor quiero', 'quiero'],
  ['me voy al mazo', 'mazo'], ['al mazo', 'mazo'],
  // charla que NO tiene que disparar nada
  ['no sé si cantarle truco o esperar un poco más', null],
  ['pasame la sal', null], ['qué calor que hace', null], ['está en vivo el partido de hoy', null],
  ['', null], ['jaja', null], ['el turco no vino', null],
];

let mal = 0;
for (const [frase, esperado] of casos) {
  const r = interpretar(frase);
  const obtuvo = r ? r.canto : null;
  if (obtuvo !== esperado) { mal++; console.log(`  ✗ "${frase}" → ${obtuvo} (esperaba ${esperado})`); }
}
assert.strictEqual(mal, 0, `${mal} frases mal interpretadas`);
console.log(`OK voz: ${casos.length} frases interpretadas bien.`);
