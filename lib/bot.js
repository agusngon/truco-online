'use strict';
/*
 * Un jugador automático sencillo: sirve para probar la mesa solo
 * o para completar equipos cuando falta gente.
 */
const { jerarquia, puntosEnvido, puntosFlor } = require('./truco');

function fuerza(juego, a) {
  const h = juego.mano, T = juego.equipo(a);
  let f = 0;
  for (const c of h.quedan[a]) {
    const r = jerarquia(c);
    f += r >= 11 ? 1.2 : r >= 10 ? 0.9 : r >= 8 ? 0.5 : r >= 5 ? 0.15 : 0;
  }
  for (const b of h.bazas) if (b.gana === T) f += 1; else if (b.gana === 'parda') f += 0.3;
  return f;
}

function elegirCarta(juego, a) {
  const h = juego.mano, T = juego.equipo(a);
  const mias = h.quedan[a].slice().sort((x, y) => jerarquia(x) - jerarquia(y)); // de menor a mayor
  const baza = h.bazas[h.bazas.length - 1];
  if (!baza.jugadas.length) {
    // salgo yo: en primera la más alta; si ya gané una, la más baja
    const gane = h.bazas.some((b) => b.gana === T);
    return gane ? mias[0] : mias[mias.length - 1];
  }
  let rival = 0, propio = 0;
  for (const j of baza.jugadas) {
    const r = jerarquia(j.carta);
    if (juego.equipo(j.asiento) === T) propio = Math.max(propio, r); else rival = Math.max(rival, r);
  }
  if (propio > rival) return mias[0]; // mi compañero ya la gana
  const mata = mias.find((c) => jerarquia(c) > rival);
  if (mata) return mata;
  const emparda = mias.find((c) => jerarquia(c) === rival);
  if (emparda && h.bazas.some((b) => b.gana === T)) return emparda;
  return mias[0];
}

/**
 * Devuelve {tipo:'jugar', carta} | {tipo:'cantar', que} | null.
 * `responde`: si a este bot le corresponde contestar los cantos de su equipo.
 */
function decidir(juego, a, { responde = true, rng = Math.random } = {}) {
  const P = juego.permitidas(a);
  if (!P.length) return null;
  const h = juego.mano;
  const tantos = puntosEnvido(h.cartas[a]);
  const f = fuerza(juego, a);
  const azar = rng();

  if (h.flor.pendiente) {
    if (P.includes('achico')) return { tipo: 'cantar', que: puntosFlor(h.cartas[a]) >= 32 ? 'contraflor' : 'achico' };
    if (!responde && !juego.florDe(a)) return null;
    const pf = juego.florDe(a) ? puntosFlor(h.cartas[a]) : 0;
    const umbral = h.flor.pendiente.tipo === 'resto' ? 34 : 30;
    return { tipo: 'cantar', que: pf >= umbral ? 'quiero' : 'noquiero' };
  }

  if (h.envido.pendiente) {
    if (P.includes('flor')) return { tipo: 'cantar', que: 'flor' };
    if (!responde) return null;
    const c = h.envido.cadena;
    if (c.includes('falta')) return { tipo: 'cantar', que: tantos >= 31 || (tantos >= 29 && azar < 0.3) ? 'quiero' : 'noquiero' };
    const enJuego = c.reduce((s, x) => s + (x === 'real' ? 3 : 2), 0);
    if (tantos >= 32 && P.includes('real') && azar < 0.6) return { tipo: 'cantar', que: 'real' };
    if (tantos >= 30 && P.includes('envido') && azar < 0.4) return { tipo: 'cantar', que: 'envido' };
    const umbral = enJuego >= 5 ? 29 : enJuego >= 4 ? 28 : 26;
    return { tipo: 'cantar', que: tantos >= umbral || azar < 0.07 ? 'quiero' : 'noquiero' };
  }

  if (h.truco.pendiente) {
    if (P.includes('flor')) return { tipo: 'cantar', que: 'flor' };
    if (P.includes('envido') && tantos >= 28) return { tipo: 'cantar', que: tantos >= 31 ? 'real' : 'envido' };
    if (!responde) return null;
    const nivel = h.truco.pendiente.nivel;
    if (nivel === 1 && f >= 2.3 && P.includes('retruco')) return { tipo: 'cantar', que: 'retruco' };
    if (nivel === 2 && f >= 2.8 && P.includes('vale4')) return { tipo: 'cantar', que: 'vale4' };
    const umbral = [0, 1.0, 1.6, 2.1][nivel];
    return { tipo: 'cantar', que: f >= umbral || azar < 0.08 ? 'quiero' : 'noquiero' };
  }

  if (!P.includes('jugar')) return null; // los bots solo cantan en su turno

  if (P.includes('flor')) return { tipo: 'cantar', que: 'flor' };
  if (P.includes('envido')) {
    if (tantos >= 31 && azar < 0.75) return { tipo: 'cantar', que: 'real' };
    if (tantos >= 27 && azar < 0.8) return { tipo: 'cantar', que: 'envido' };
    if (tantos < 20 && azar < 0.04) return { tipo: 'cantar', que: 'envido' }; // mentir un poco
  }
  const sube = ['truco', 'retruco', 'vale4'].find((x) => P.includes(x));
  if (sube) {
    const umbral = { truco: 2.0, retruco: 2.6, vale4: 3.0 }[sube];
    if (f >= umbral && azar < 0.7) return { tipo: 'cantar', que: sube };
    if (sube === 'truco' && azar < 0.03) return { tipo: 'cantar', que: sube };
  }
  return { tipo: 'jugar', carta: elegirCarta(juego, a) };
}

module.exports = { decidir };
