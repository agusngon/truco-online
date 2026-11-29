'use strict';
/* Juega miles de partidas con bots y con jugadas al azar para cazar errores de reglas. */
const assert = require('assert');
const { Truco, jerarquia, puntosEnvido, ganadorDeMano } = require('../lib/truco');
const { decidir } = require('../lib/bot');

function rngSemilla(s) {
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---- casos puntuales ----
assert.strictEqual(jerarquia('1e') > jerarquia('1b'), true);
assert.strictEqual(jerarquia('1b') > jerarquia('7e'), true);
assert.strictEqual(jerarquia('7e') > jerarquia('7o'), true);
assert.strictEqual(jerarquia('7o') > jerarquia('3c'), true);
assert.strictEqual(jerarquia('3c') > jerarquia('2e'), true);
assert.strictEqual(jerarquia('2e') > jerarquia('1o'), true);
assert.strictEqual(jerarquia('1o'), jerarquia('1c'));
assert.strictEqual(jerarquia('1c') > jerarquia('12e'), true);
assert.strictEqual(jerarquia('10b') > jerarquia('7c'), true);
assert.strictEqual(jerarquia('7b') > jerarquia('6e'), true);
assert.strictEqual(jerarquia('4o'), 1);

assert.strictEqual(puntosEnvido(['7e', '6e', '1b']), 33);
assert.strictEqual(puntosEnvido(['12e', '11e', '1b']), 20);
assert.strictEqual(puntosEnvido(['12e', '5e', '4e']), 29);
assert.strictEqual(puntosEnvido(['7e', '6b', '1o']), 7);
assert.strictEqual(puntosEnvido(['12e', '11b', '10o']), 0);
assert.strictEqual(puntosEnvido(['7o', '7e', '7c']), 7);

assert.strictEqual(ganadorDeMano([0, 0], 1), 0);
assert.strictEqual(ganadorDeMano([0, 1], 1), null);
assert.strictEqual(ganadorDeMano([0, 1, 1], 0), 1);
assert.strictEqual(ganadorDeMano(['parda', 1], 0), 1);
assert.strictEqual(ganadorDeMano([0, 'parda'], 1), 0);
assert.strictEqual(ganadorDeMano([0, 1, 'parda'], 1), 0);
assert.strictEqual(ganadorDeMano(['parda', 'parda'], 1), null);
assert.strictEqual(ganadorDeMano(['parda', 'parda', 0], 1), 0);
assert.strictEqual(ganadorDeMano(['parda', 'parda', 'parda'], 1), 1);

// mano armada: envido + truco con el envido primero
{
  const g = new Truco({ n: 2, objetivo: 30 });
  g.repartir([['7e', '6e', '4b'], ['1e', '12o', '11o']]); // mano = asiento 1 tras el segundo reparto
  const mano = g.mano.mano, otro = 1 - mano;
  assert.ok(g.cantar(mano, 'truco').ok);
  assert.deepStrictEqual(g.permitidas(mano), []);
  assert.ok(g.permitidas(otro).includes('envido'), 'el envido está primero');
  assert.ok(g.cantar(otro, 'envido').ok);
  assert.ok(g.permitidas(mano).includes('real'));
  assert.ok(g.cantar(mano, 'real').ok);
  assert.ok(g.cantar(otro, 'quiero').ok);
  // asiento 0 tiene 33, asiento 1 tiene 20
  assert.strictEqual(g.puntos[0], 5);
  assert.ok(g.mano.truco.pendiente, 'vuelve el truco pendiente');
  assert.ok(g.cantar(otro, 'retruco').ok);
  assert.ok(g.cantar(mano, 'noquiero').ok);
  assert.strictEqual(g.puntos[otro], (otro === 0 ? 5 : 0) + 2);
  assert.ok(g.mano.terminada);
}
// envido no querido y cadenas
{
  const casos = [[['envido'], 1], [['real'], 1], [['falta'], 1], [['envido', 'envido'], 2], [['envido', 'real'], 2], [['envido', 'envido', 'real'], 4], [['envido', 'envido', 'real', 'falta'], 7], [['real', 'falta'], 3]];
  for (const [cadena, esperado] of casos) {
    const g = new Truco({ n: 2 });
    let quien = g.mano.mano;
    for (const c of cadena) { assert.ok(g.cantar(quien, c).ok, cadena.join()); quien = 1 - quien; }
    assert.ok(g.cantar(quien, 'noquiero').ok);
    assert.strictEqual(g.puntos[1 - quien], esperado, cadena.join());
  }
}
// falta envido querida: lo que le falta al que va ganando
{
  const g = new Truco({ n: 2, objetivo: 30 });
  g.puntos = [10, 22];
  g.repartir([['7e', '6e', '4b'], ['1e', '12o', '11o']]);
  g.cantar(0, 'falta'); g.cantar(1, 'quiero');
  assert.strictEqual(g.puntos[0], 18);
}
// parda en primera: vuelve a salir el mismo y define la segunda
{
  const g = new Truco({ n: 2 });
  g.repartir([['3e', '4b', '5b'], ['3o', '1e', '6c']]);
  const m = g.mano.mano;
  g.jugar(m, m === 0 ? '3e' : '3o'); g.jugar(1 - m, m === 0 ? '3o' : '3e');
  assert.strictEqual(g.mano.bazas[0].gana, 'parda');
  assert.strictEqual(g.mano.turno, m);
  g.jugar(m, m === 0 ? '4b' : '1e'); g.jugar(1 - m, m === 0 ? '1e' : '4b');
  assert.ok(g.mano.terminada);
  assert.strictEqual(g.mano.resultado.gana, 1);
}
// flor contra flor
{
  const g = new Truco({ n: 2, flor: true });
  g.repartir([['7e', '6e', '4e'], ['1o', '12o', '5o']]); // 37 vs 26
  const m = g.mano.mano;
  assert.ok(!g.permitidas(m).includes('envido'), 'con flor no se canta envido');
  g.cantar(m, 'flor');
  assert.ok(g.permitidas(1 - m).includes('contraflor'));
  g.cantar(1 - m, 'contraflor');
  g.cantar(m, 'quiero');
  assert.strictEqual(g.puntos[0], 6);
}

// ---- partidas completas ----
function partida({ n, objetivo, flor, semilla, modo }) {
  const rng = rngSemilla(semilla);
  const g = new Truco({ n, objetivo, flor, rng });
  let pasos = 0, manos = 0;
  while (!g.terminado) {
    assert.ok(++pasos < 20000, 'la partida no termina');
    if (g.mano.terminada) { assert.ok(g.siguienteMano()); manos++; continue; }
    // invariantes
    const total = g.mano.quedan.reduce((s, c) => s + c.length, 0) + g.mano.bazas.reduce((s, b) => s + b.jugadas.length, 0);
    assert.strictEqual(total, 3 * n);
    const pend = [g.mano.truco.pendiente, g.mano.envido.pendiente, g.mano.flor.pendiente].filter(Boolean).length;
    assert.ok(pend <= 1, 'más de un canto pendiente');
    const pueden = [];
    for (let a = 0; a < n; a++) { const P = g.permitidas(a); if (P.length) pueden.push([a, P]); }
    assert.ok(pueden.length > 0, 'nadie puede hacer nada (mesa trabada)');
    assert.ok(g.esperandoA().asientos.length > 0, 'no se espera a nadie');

    let hecho = false;
    if (modo === 'bots') {
      for (let a = 0; a < n && !hecho; a++) {
        const d = decidir(g, a, { rng });
        if (!d) continue;
        const r = d.tipo === 'jugar' ? g.jugar(a, d.carta) : g.cantar(a, d.que);
        assert.ok(r.ok, `bot hizo algo inválido: ${JSON.stringify(d)} ${r.error}`);
        hecho = true;
      }
      assert.ok(hecho, 'ningún bot supo qué hacer');
    } else {
      const [a, P] = pueden[Math.floor(rng() * pueden.length)];
      // sesgo a jugar cartas para que avance
      const que = P.includes('jugar') && rng() < 0.6 ? 'jugar' : P[Math.floor(rng() * P.length)];
      const r = que === 'jugar'
        ? g.jugar(a, g.mano.quedan[a][Math.floor(rng() * g.mano.quedan[a].length)])
        : g.cantar(a, que);
      assert.ok(r.ok, `acción permitida rechazada: ${que} ${r.error}`);
      // y una acción NO permitida tiene que rechazarse sin romper nada
      const b = Math.floor(rng() * n);
      if (!g.terminado && !g.mano.terminada) {
        const Q = g.permitidas(b);
        for (const x of ['truco', 'retruco', 'vale4', 'envido', 'real', 'falta', 'quiero', 'noquiero', 'flor', 'contraflor', 'resto', 'achico', 'mazo']) {
          if (!Q.includes(x)) { assert.ok(g.cantar(b, x).error); break; }
        }
      }
    }
    assert.ok(g.puntos[0] <= objetivo && g.puntos[1] <= objetivo);
  }
  assert.ok(g.ganador === 0 || g.ganador === 1);
  assert.strictEqual(g.puntos[g.ganador], objetivo);
  assert.ok(g.puntos[1 - g.ganador] < objetivo);
  return { manos, pasos };
}

let total = 0, manos = 0;
for (const modo of ['bots', 'azar']) {
  for (const n of [2, 4, 6]) {
    for (const flor of [false, true]) {
      for (const objetivo of [15, 30]) {
        for (let s = 1; s <= 150; s++) {
          const r = partida({ n, objetivo, flor, semilla: s * 7919 + n * 13 + (flor ? 1 : 0) + objetivo, modo });
          total++; manos += r.manos;
        }
      }
    }
  }
}
console.log(`OK reglas: ${total} partidas completas, ${manos} manos, sin errores.`);
