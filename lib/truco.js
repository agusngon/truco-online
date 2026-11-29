'use strict';
/*
 * Motor de reglas del truco argentino.
 * No sabe nada de red ni de pantallas: recibe jugadas y cantos, y lleva la cuenta.
 *
 * Cartas: "<numero><palo>", palo en e(spada) b(asto) o(ro) c(opa). Ej: "1e", "12c".
 * Asientos: 0..n-1 alrededor de la mesa. Equipo = asiento % 2.
 */

const PALOS = ['e', 'b', 'o', 'c'];
const NUMEROS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

const num = (c) => parseInt(c, 10);
const palo = (c) => c[c.length - 1];

function jerarquia(c) {
  const n = num(c), p = palo(c);
  if (n === 1 && p === 'e') return 14;
  if (n === 1 && p === 'b') return 13;
  if (n === 7 && p === 'e') return 12;
  if (n === 7 && p === 'o') return 11;
  if (n === 3) return 10;
  if (n === 2) return 9;
  if (n === 1) return 8;
  if (n === 12) return 7;
  if (n === 11) return 6;
  if (n === 10) return 5;
  if (n === 7) return 4;
  if (n === 6) return 3;
  if (n === 5) return 2;
  return 1;
}

const valorEnvido = (c) => (num(c) >= 10 ? 0 : num(c));

function puntosEnvido(cartas) {
  let mejor = 0;
  for (const p of PALOS) {
    const vs = cartas.filter((c) => palo(c) === p).map(valorEnvido).sort((a, b) => b - a);
    if (vs.length >= 2) mejor = Math.max(mejor, 20 + vs[0] + vs[1]);
    else if (vs.length === 1) mejor = Math.max(mejor, vs[0]);
  }
  return mejor;
}

const tieneFlor = (cartas) => cartas.length === 3 && cartas.every((c) => palo(c) === palo(cartas[0]));
const puntosFlor = (cartas) => 20 + cartas.reduce((s, c) => s + valorEnvido(c), 0);

function mazoNuevo() {
  const m = [];
  for (const p of PALOS) for (const n of NUMEROS) m.push(`${n}${p}`);
  return m;
}

function mezclar(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const PUNTOS_TRUCO = [1, 2, 3, 4];
const CANTO_TRUCO = ['truco', 'retruco', 'vale4'];
const VALOR_ENVIDO = { envido: 2, real: 3 };

/** Quién gana la mano según las bazas jugadas hasta ahora (null = todavía no se sabe). */
function ganadorDeMano(w, equipoMano) {
  if (w.length < 2) return null;
  const [r1, r2, r3] = w;
  if (r1 !== 'parda' && r1 === r2) return r1;
  if (r1 === 'parda' && r2 !== 'parda') return r2;
  if (r1 !== 'parda' && r2 === 'parda') return r1;
  if (w.length < 3) return null;
  if (r1 === 'parda' && r2 === 'parda') return r3 !== 'parda' ? r3 : equipoMano;
  return r3 !== 'parda' ? r3 : r1;
}

class Truco {
  constructor({ n = 2, objetivo = 30, flor = false, rng = Math.random } = {}) {
    if (![2, 4, 6].includes(n)) throw new Error('El truco se juega de a 2, 4 o 6');
    this.n = n;
    this.objetivo = objetivo;
    this.conFlor = !!flor;
    this.rng = rng;
    this.puntos = [0, 0];
    this.terminado = false;
    this.ganador = null;
    this.eventos = [];
    this.evId = 0;
    this.numMano = 0;
    this.reparte = n - 1; // así el primer mano es el asiento 0
    this.mano = null;
    this.repartir();
  }

  equipo(a) { return a % 2; }
  distanciaAlMano(a) { return (a - this.mano.mano + this.n) % this.n; }

  ev(e) {
    e.id = ++this.evId;
    this.eventos.push(e);
    if (this.eventos.length > 80) this.eventos.splice(0, this.eventos.length - 80);
  }

  repartir(cartasFijas) {
    const m = mezclar(mazoNuevo(), this.rng);
    const cartas = [];
    for (let a = 0; a < this.n; a++) cartas.push(cartasFijas ? cartasFijas[a].slice() : m.splice(0, 3));
    const mano = (this.reparte + 1) % this.n;
    this.numMano++;
    this.mano = {
      num: this.numMano,
      reparte: this.reparte,
      mano,
      cartas,
      quedan: cartas.map((c) => c.slice()),
      bazas: [{ sale: mano, jugadas: [], gana: null, ganaAsiento: null }],
      turno: mano,
      truco: { nivel: 0, tieneElQuiero: null, pendiente: null },
      envido: { cadena: [], pendiente: null, cerrado: false, resultado: null },
      flor: { cantaron: [], pendiente: null, cerrada: false, resultado: null },
      trucoEnEspera: null,
      terminada: false,
      resultado: null,
      anotado: [],
    };
    this.ev({ t: 'reparto', mano, reparte: this.reparte, num: this.numMano });
  }

  siguienteMano() {
    if (this.terminado) return false;
    if (!this.mano.terminada) return false;
    this.reparte = (this.reparte + 1) % this.n;
    this.repartir();
    return true;
  }

  /* ---------- consultas ---------- */

  jugoPrimera(a) { return this.mano.quedan[a].length < 3; }
  enPrimera() { return this.mano.bazas.length === 1; }
  florDe(a) { return this.conFlor && tieneFlor(this.mano.cartas[a]); }

  envidoAbierto(a) {
    const h = this.mano;
    return this.enPrimera() && !h.envido.cerrado && h.envido.cadena.length === 0 &&
      h.truco.nivel === 0 && !this.jugoPrimera(a) && !this.florDe(a) && h.flor.cantaron.length === 0;
  }

  florAbierta(a) {
    const h = this.mano;
    return this.florDe(a) && this.enPrimera() && !this.jugoPrimera(a) && !h.flor.cerrada &&
      !h.flor.cantaron.includes(a) && h.truco.nivel === 0;
  }

  /** Lo que puede hacer el asiento `a` en este instante. */
  permitidas(a) {
    if (this.terminado || !this.mano || this.mano.terminada) return [];
    if (a < 0 || a >= this.n) return [];
    const h = this.mano, T = this.equipo(a), A = [];

    if (h.flor.pendiente) {
      const fp = h.flor.pendiente;
      if (fp.equipo === T) return A;
      const tengo = this.florDe(a);
      if (fp.tipo === 'flor') { if (tengo) A.push('contraflor', 'resto', 'achico'); }
      else if (fp.tipo === 'contraflor') { A.push('quiero', 'noquiero'); if (tengo) A.push('resto'); }
      else A.push('quiero', 'noquiero');
      return A;
    }

    if (h.envido.pendiente) {
      if (h.envido.pendiente.equipo === T) return A;
      const c = h.envido.cadena;
      A.push('quiero', 'noquiero');
      if (c.length === 1 && c[0] === 'envido') A.push('envido');
      if (!c.includes('real') && !c.includes('falta')) A.push('real');
      if (!c.includes('falta')) A.push('falta');
      if (this.florDe(a) && !this.jugoPrimera(a) && !h.flor.cantaron.includes(a) && !h.flor.cerrada) A.push('flor');
      return A;
    }

    if (h.truco.pendiente) {
      const tp = h.truco.pendiente;
      if (tp.equipo === T) return A;
      A.push('quiero', 'noquiero');
      if (tp.nivel < 3) A.push(CANTO_TRUCO[tp.nivel]);
      if (tp.nivel === 1 && this.envidoAbierto(a)) A.push('envido', 'real', 'falta');
      if (tp.nivel === 1 && this.florAbierta(a)) A.push('flor');
      return A;
    }

    if (h.turno === a) A.push('jugar');
    if (h.truco.nivel < 3 && (h.truco.tieneElQuiero === null || h.truco.tieneElQuiero === T)) {
      A.push(CANTO_TRUCO[h.truco.nivel]);
    }
    if (this.envidoAbierto(a)) A.push('envido', 'real', 'falta');
    if (this.florAbierta(a)) A.push('flor');
    if (h.turno === a) A.push('mazo');
    return A;
  }

  /** A quién le toca hablar o jugar (para mostrar "esperando a..."). */
  esperandoA() {
    if (this.terminado || this.mano.terminada) return { tipo: 'nadie', asientos: [] };
    const out = [];
    for (let a = 0; a < this.n; a++) if (this.permitidas(a).some((x) => x === 'jugar' || x === 'quiero' || x === 'achico')) out.push(a);
    const h = this.mano;
    const tipo = (h.flor.pendiente || h.envido.pendiente || h.truco.pendiente) ? 'respuesta' : 'carta';
    return { tipo, asientos: out };
  }

  /* ---------- acciones ---------- */

  jugar(a, carta) {
    if (!this.permitidas(a).includes('jugar')) return { error: 'No es tu turno de jugar' };
    const h = this.mano;
    const i = h.quedan[a].indexOf(carta);
    if (i < 0) return { error: 'No tenés esa carta' };
    h.quedan[a].splice(i, 1);
    const b = h.bazas[h.bazas.length - 1];
    b.jugadas.push({ asiento: a, carta });
    this.ev({ t: 'carta', asiento: a, carta, baza: h.bazas.length - 1 });
    if (b.jugadas.length < this.n) { h.turno = (a + 1) % this.n; return { ok: true }; }

    // se completó la baza
    const mejor = [0, 0], quien = [null, null];
    for (const j of b.jugadas) {
      const e = this.equipo(j.asiento), r = jerarquia(j.carta);
      if (r > mejor[e]) { mejor[e] = r; quien[e] = j.asiento; }
    }
    if (mejor[0] === mejor[1]) { b.gana = 'parda'; b.ganaAsiento = null; }
    else { b.gana = mejor[0] > mejor[1] ? 0 : 1; b.ganaAsiento = quien[b.gana]; }
    this.ev({ t: 'baza', baza: h.bazas.length - 1, gana: b.gana, asiento: b.ganaAsiento });

    const g = ganadorDeMano(h.bazas.map((x) => x.gana), this.equipo(h.mano));
    if (g !== null) { this.cerrarMano(g, PUNTOS_TRUCO[h.truco.nivel], 'bazas'); return { ok: true }; }
    const sale = b.gana === 'parda' ? b.sale : b.ganaAsiento;
    h.bazas.push({ sale, jugadas: [], gana: null, ganaAsiento: null });
    h.turno = sale;
    return { ok: true };
  }

  cantar(a, que) {
    if (!this.permitidas(a).includes(que) || que === 'jugar') return { error: 'Ahora no se puede cantar eso' };
    const h = this.mano, T = this.equipo(a);
    this.ev({ t: 'canto', asiento: a, que });

    switch (que) {
      case 'truco': case 'retruco': case 'vale4': {
        const nivel = CANTO_TRUCO.indexOf(que) + 1;
        if (h.truco.pendiente) { // "quiero retruco": acepta lo anterior y sube
          h.truco.nivel = h.truco.pendiente.nivel;
          h.envido.cerrado = true; h.flor.cerrada = true;
        }
        h.truco.pendiente = { nivel, equipo: T, asiento: a };
        return { ok: true };
      }
      case 'envido': case 'real': case 'falta': {
        if (!h.envido.pendiente && h.truco.pendiente) { // el envido está primero
          h.trucoEnEspera = h.truco.pendiente; h.truco.pendiente = null;
        }
        h.envido.cadena.push(que);
        h.envido.pendiente = { equipo: T, asiento: a };
        return { ok: true };
      }
      case 'flor': {
        if (h.envido.pendiente || h.envido.cadena.length) { h.envido.pendiente = null; h.envido.cadena = []; }
        if (h.truco.pendiente) { h.trucoEnEspera = h.truco.pendiente; h.truco.pendiente = null; }
        h.envido.cerrado = true;
        h.flor.cantaron.push(a);
        const rivalesConFlor = this.asientos().filter((s) => this.equipo(s) !== T && this.florDe(s) && !this.jugoPrimera(s) && !h.flor.cantaron.includes(s));
        if (rivalesConFlor.length) h.flor.pendiente = { tipo: 'flor', equipo: T, asiento: a, antes: null };
        else { this.anotar(T, 3, 'flor'); this.retomarTruco(); }
        return { ok: true };
      }
      case 'contraflor': case 'resto': {
        const antes = h.flor.pendiente.tipo;
        if (!h.flor.cantaron.includes(a)) h.flor.cantaron.push(a);
        h.flor.pendiente = { tipo: que, equipo: T, asiento: a, antes };
        return { ok: true };
      }
      case 'achico': {
        const fp = h.flor.pendiente;
        h.flor.pendiente = null; h.flor.cerrada = true;
        this.anotar(fp.equipo, 4, 'flor');
        this.retomarTruco();
        return { ok: true };
      }
      case 'quiero': return this.quiero(a);
      case 'noquiero': return this.noQuiero(a);
      case 'mazo': {
        const extra = (this.enPrimera() && h.envido.cadena.length === 0 && !h.envido.cerrado && h.flor.cantaron.length === 0) ? 1 : 0;
        this.cerrarMano(1 - T, PUNTOS_TRUCO[h.truco.nivel] + extra, 'mazo');
        return { ok: true };
      }
    }
    return { error: 'Canto desconocido' };
  }

  asientos() { return Array.from({ length: this.n }, (_, i) => i); }

  faltaParaGanar() { return this.objetivo - Math.max(this.puntos[0], this.puntos[1]); }

  mejorDeCadaEquipo(fn, filtro) {
    const mejor = [null, null];
    for (const s of this.asientos()) {
      if (filtro && !filtro(s)) continue;
      const e = this.equipo(s), v = fn(this.mano.cartas[s]);
      const m = mejor[e];
      if (!m || v > m.tantos || (v === m.tantos && this.distanciaAlMano(s) < this.distanciaAlMano(m.asiento))) mejor[e] = { asiento: s, tantos: v };
    }
    return mejor;
  }

  comparar(mejor) {
    const [a, b] = mejor;
    if (!b) return 0; if (!a) return 1;
    if (a.tantos !== b.tantos) return a.tantos > b.tantos ? 0 : 1;
    return this.distanciaAlMano(a.asiento) < this.distanciaAlMano(b.asiento) ? 0 : 1;
  }

  quiero(a) {
    const h = this.mano, T = this.equipo(a);
    if (h.flor.pendiente) {
      const fp = h.flor.pendiente;
      const mejor = this.mejorDeCadaEquipo(puntosFlor, (s) => this.florDe(s));
      const gana = this.comparar(mejor);
      const pts = fp.tipo === 'resto' ? this.faltaParaGanar() : 6;
      h.flor.pendiente = null; h.flor.cerrada = true;
      h.flor.resultado = { gana, pts, mejor };
      this.ev({ t: 'tantos', juego: 'flor', gana, pts, dice: this.loQueSeDice(mejor, gana) });
      this.anotar(gana, pts, fp.tipo === 'resto' ? 'contraflor al resto' : 'contraflor');
      this.retomarTruco();
      return { ok: true };
    }
    if (h.envido.pendiente) {
      const c = h.envido.cadena;
      const pts = c.includes('falta') ? this.faltaParaGanar() : c.reduce((s, x) => s + VALOR_ENVIDO[x], 0);
      const mejor = this.mejorDeCadaEquipo(puntosEnvido);
      const gana = this.comparar(mejor);
      h.envido.pendiente = null; h.envido.cerrado = true;
      h.envido.resultado = { gana, pts, mejor, querido: true };
      this.ev({ t: 'tantos', juego: 'envido', gana, pts, dice: this.loQueSeDice(mejor, gana) });
      this.anotar(gana, pts, nombreCadena(c));
      this.retomarTruco();
      return { ok: true };
    }
    const tp = h.truco.pendiente;
    h.truco.nivel = tp.nivel; h.truco.tieneElQuiero = T; h.truco.pendiente = null;
    h.envido.cerrado = true; h.flor.cerrada = true;
    return { ok: true };
  }

  /** Como en la mesa: el mano dice sus tantos; el otro dice "son mejores" o "son buenas". */
  loQueSeDice(mejor, gana) {
    const primero = this.equipo(this.mano.mano), segundo = 1 - primero;
    return [
      { asiento: mejor[primero].asiento, tantos: mejor[primero].tantos },
      gana === segundo
        ? { asiento: mejor[segundo].asiento, tantos: mejor[segundo].tantos, mejores: true }
        : { asiento: mejor[segundo].asiento, tantos: null, buenas: true },
    ];
  }

  noQuiero(a) {
    const h = this.mano;
    if (h.flor.pendiente) {
      const fp = h.flor.pendiente;
      const pts = (fp.tipo === 'resto' && fp.antes === 'contraflor') ? 6 : 4;
      h.flor.pendiente = null; h.flor.cerrada = true;
      this.anotar(fp.equipo, pts, 'flor no querida');
      this.retomarTruco();
      return { ok: true };
    }
    if (h.envido.pendiente) {
      const c = h.envido.cadena, ep = h.envido.pendiente;
      const previos = c.slice(0, -1);
      const pts = previos.length ? previos.reduce((s, x) => s + (VALOR_ENVIDO[x] || 0), 0) : 1;
      h.envido.pendiente = null; h.envido.cerrado = true;
      h.envido.resultado = { gana: ep.equipo, pts, querido: false };
      this.anotar(ep.equipo, pts, nombreCadena(c) + ' no querido');
      this.retomarTruco();
      return { ok: true };
    }
    const tp = h.truco.pendiente;
    h.truco.pendiente = null;
    this.cerrarMano(tp.equipo, PUNTOS_TRUCO[tp.nivel - 1], 'noquiero');
    return { ok: true };
  }

  retomarTruco() {
    const h = this.mano;
    if (h.trucoEnEspera && !h.terminada && !this.terminado) { h.truco.pendiente = h.trucoEnEspera; }
    h.trucoEnEspera = null;
  }

  anotar(equipoGanador, pts, motivo) {
    if (this.terminado) return;
    this.puntos[equipoGanador] = Math.min(this.objetivo, this.puntos[equipoGanador] + pts);
    this.mano.anotado.push({ equipo: equipoGanador, pts, motivo });
    this.ev({ t: 'puntos', equipo: equipoGanador, pts, motivo });
    if (this.puntos[equipoGanador] >= this.objetivo) {
      this.terminado = true; this.ganador = equipoGanador;
      this.mano.terminada = true; this.mano.turno = null;
      this.mano.truco.pendiente = null; this.mano.envido.pendiente = null; this.mano.flor.pendiente = null;
      this.ev({ t: 'fin', gana: equipoGanador });
    }
  }

  cerrarMano(equipoGanador, pts, motivo) {
    const h = this.mano;
    h.terminada = true; h.turno = null;
    h.resultado = { gana: equipoGanador, pts, motivo };
    const nombre = motivo === 'mazo' ? 'se fueron al mazo' : motivo === 'noquiero' ? nombreTruco(h.truco.nivel + 1) + ' no querido' : nombreTruco(h.truco.nivel);
    this.ev({ t: 'finMano', gana: equipoGanador, pts, motivo });
    this.anotar(equipoGanador, pts, nombre);
  }

  /** Estado visto desde un asiento (solo sus cartas). a = -1 para quien mira. */
  vista(a) {
    const h = this.mano;
    let muestra = null;
    if (h.terminada) {
      // al terminar la mano, quien ganó los tantos muestra sus cartas
      const r = (h.envido.resultado && h.envido.resultado.querido && h.envido.resultado) || h.flor.resultado;
      if (r && r.mejor && r.mejor[r.gana]) muestra = { asiento: r.mejor[r.gana].asiento, cartas: h.cartas[r.mejor[r.gana].asiento] };
    }
    return {
      n: this.n, objetivo: this.objetivo, conFlor: this.conFlor,
      puntos: this.puntos.slice(), terminado: this.terminado, ganador: this.ganador,
      numMano: h.num, reparte: h.reparte, mano: h.mano, turno: h.turno,
      misCartas: a >= 0 ? h.quedan[a].slice() : [],
      misTantos: a >= 0 ? puntosEnvido(h.cartas[a]) : null,
      tengoFlor: a >= 0 ? this.florDe(a) : false,
      quedan: h.quedan.map((c) => c.length),
      bazas: h.bazas.map((b) => ({ sale: b.sale, jugadas: b.jugadas.slice(), gana: b.gana, ganaAsiento: b.ganaAsiento })),
      truco: { nivel: h.truco.nivel, tieneElQuiero: h.truco.tieneElQuiero, pendiente: h.truco.pendiente },
      envido: { cadena: h.envido.cadena.slice(), pendiente: h.envido.pendiente, cerrado: h.envido.cerrado },
      flor: { pendiente: h.flor.pendiente, cantaron: h.flor.cantaron.slice() },
      trucoEnEspera: !!h.trucoEnEspera,
      manoTerminada: h.terminada, resultado: h.resultado, anotado: h.anotado.slice(), muestra,
      permitidas: a >= 0 ? this.permitidas(a) : [],
      esperando: this.esperandoA(),
      eventos: this.eventos.slice(-40),
    };
  }
}

function nombreTruco(nivel) { return ['mano', 'truco', 'retruco', 'vale cuatro'][nivel] || 'truco'; }
function nombreCadena(c) {
  const N = { envido: 'envido', real: 'real envido', falta: 'falta envido' };
  return c.map((x) => N[x]).join(' + ');
}

module.exports = { Truco, jerarquia, puntosEnvido, puntosFlor, tieneFlor, valorEnvido, ganadorDeMano, mazoNuevo, num, palo, PALOS, NUMEROS, CANTO_TRUCO };
