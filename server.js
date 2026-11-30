'use strict';
/*
 * Truco online: servidor de salas.
 * Sin dependencias: solo Node. Arranca con `node server.js`.
 *
 *  - Las jugadas viajan por HTTP (POST /api/accion).
 *  - Cada jugador recibe el estado de la mesa en vivo por Server-Sent Events (GET /api/eventos).
 *  - La llamada de voz va directo entre navegadores (WebRTC); el servidor solo pasa los mensajes
 *    para que se encuentren (POST /api/senal).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Truco, jerarquia, puntosEnvido, num } = require('./lib/truco');
const { decidir } = require('./lib/bot');
const PERSONAJES = require('./public/personajes');
const IDS_PERSONAJES = new Set(PERSONAJES.map((p) => p.id));
const EXCLUSIVOS = new Set(PERSONAJES.filter((p) => p.exclusivo).map((p) => p.id));
// El personaje del dueño solo lo puede usar quien entra con esta clave (?dueno=CLAVE en el link).
const CLAVE_DUENO = process.env.CLAVE_DUENO || '';
function esDueno(m) {
  if (!CLAVE_DUENO || typeof m.clave !== 'string') return false;
  const a = Buffer.from(m.clave), b = Buffer.from(CLAVE_DUENO);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const PUERTO = process.env.PORT || 3000;
const PUBLICO = path.join(__dirname, 'public');
const PAUSA_ENTRE_MANOS = Number(process.env.PAUSA_MANO_MS || 6500);
const DEMORA_BOT = Number(process.env.DEMORA_BOT_MS || 1100);
const MAX_SALAS = 2000;
const PAUSA_SENA = Number(process.env.PAUSA_SENA_MS ?? 900);

/* ---------- señas ----------
 * El compañero siempre ve la seña. Cada rival la "pesca" una de cada cuatro veces,
 * como en la mesa de verdad cuando alguien está atento. Quien la hace no sabe quién la vio. */
const SENAS = ['cejas', 'guino', 'mueca_der', 'mueca_izq', 'labio', 'beso', 'boca', 'envido'];
const CHANCE_PESCAR = 4;

function mandarSena(sala, de, sena) {
  for (const p of sala.jugadores) {
    if (p === de || p.asiento === null || p.bot) continue;
    const compa = p.equipo === de.equipo;
    if (!compa && crypto.randomInt(CHANCE_PESCAR) !== 0) continue;
    for (const res of p.conexiones) enviar(res, 'sena', { de: de.id, sena, pescada: !compa, mano: sala.juego.numMano });
  }
}

// Lo que un bot le marca a su compañero, según la convención de siempre.
function senasDeBot(cartas) {
  const out = [];
  for (const c of cartas.slice().sort((a, b) => jerarquia(b) - jerarquia(a))) {
    const s = { '1e': 'cejas', '1b': 'guino', '7e': 'mueca_der', '7o': 'mueca_izq' }[c] ||
      (num(c) === 3 ? 'labio' : num(c) === 2 ? 'beso' : num(c) === 1 ? 'boca' : null);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= 2) break;
  }
  if (puntosEnvido(cartas) >= 27) out.push('envido');
  return out;
}

function programarSenasBot(sala, g) {
  const numMano = g.numMano;
  for (const b of sala.jugadores) {
    if (!b.bot || b.asiento === null || !hayHumanoEnEquipo(sala, b.equipo)) continue;
    senasDeBot(g.mano.cartas[b.asiento]).forEach((sena, i) => {
      setTimeout(() => {
        if (sala.juego !== g || g.numMano !== numMano || g.mano.terminada || sala.fase !== 'jugando') return;
        mandarSena(sala, b, sena);
      }, 1500 + i * 1700 + Math.random() * 900);
    });
  }
}

// Huella de lo que hay publicado: cambia con cada actualización del juego.
const VERSION = (() => {
  const h = crypto.createHash('sha1');
  for (const f of ['index.html', 'app.js', 'voz.js', 'cantos.js', 'estilo.css', 'personajes.js']) {
    try { h.update(fs.readFileSync(path.join(PUBLICO, f))); } catch (_) { /* */ }
  }
  return h.digest('hex').slice(0, 8);
})();

const salas = new Map();

/* ---------- utilidades ---------- */

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function codigoNuevo() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += LETRAS[crypto.randomInt(LETRAS.length)];
    if (!salas.has(c)) return c;
  }
}
const idNuevo = (bytes) => crypto.randomBytes(bytes).toString('hex');

function limpiarNombre(n) {
  n = String(n || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return n || 'Jugador';
}

function iceServers() {
  const lista = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URLS) {
    lista.push({
      urls: process.env.TURN_URLS.split(',').map((s) => s.trim()).filter(Boolean),
      username: process.env.TURN_USERNAME || '',
      credential: process.env.TURN_CREDENTIAL || '',
    });
  }
  return lista;
}

/* ---------- salas ---------- */

function crearSala() {
  const sala = {
    codigo: codigoNuevo(),
    tocada: Date.now(),
    jugadores: [],
    ajustes: { objetivo: 30, flor: false, verCompanero: false },
    fase: 'sala', // sala | jugando | fin
    juego: null,
    anfitrion: null,
    timerBot: null,
    timerMano: null,
    proximaMano: null,
  };
  salas.set(sala.codigo, sala);
  return sala;
}

/** El personaje pedido si está libre en la mesa; si no, uno libre al azar. */
function personajeLibre(sala, pedido, excepto, dueno = false) {
  const usados = new Set(sala.jugadores.filter((p) => p !== excepto).map((p) => p.personaje));
  if (IDS_PERSONAJES.has(pedido) && !usados.has(pedido) && (dueno || !EXCLUSIVOS.has(pedido))) return pedido;
  const libres = PERSONAJES.map((p) => p.id).filter((id) => !usados.has(id) && !EXCLUSIVOS.has(id));
  return libres[crypto.randomInt(libres.length)];
}

function agregarJugador(sala, nombre, bot = false, personaje = null, dueno = false) {
  const enEquipo = (e) => sala.jugadores.filter((j) => j.equipo === e).length;
  const j = {
    id: idNuevo(4), token: idNuevo(16), nombre: limpiarNombre(nombre), bot,
    personaje: personajeLibre(sala, personaje, null, dueno), dueno,
    equipo: enEquipo(0) <= enEquipo(1) ? 0 : 1,
    asiento: null, conexiones: new Set(), enLlamada: false, timerCaida: null,
  };
  sala.jugadores.push(j);
  if (!bot && !sala.anfitrion) sala.anfitrion = j.id;
  return j;
}

const conectado = (j) => j.bot || j.conexiones.size > 0;

function estadoPara(sala, j) {
  return {
    sala: sala.codigo,
    fase: sala.fase,
    yo: j.id,
    soyDueno: !!j.dueno,
    anfitrion: sala.anfitrion,
    ajustes: sala.ajustes,
    jugadores: sala.jugadores.map((p) => ({
      id: p.id, nombre: p.nombre, bot: p.bot, equipo: p.equipo, asiento: p.asiento,
      conectado: conectado(p), enLlamada: p.enLlamada, personaje: p.personaje,
    })),
    juego: sala.juego ? sala.juego.vista(j.asiento === null ? -1 : j.asiento) : null,
    companeros: cartasDeCompaneros(sala, j),
    proximaMano: sala.proximaMano,
    ahora: Date.now(),
    version: VERSION,
  };
}

/** Con "cartas a la vista" activado: las cartas que le quedan a cada compañero. */
function cartasDeCompaneros(sala, j) {
  const g = sala.juego;
  if (!g || !sala.ajustes.verCompanero || j.asiento === null || g.mano.terminada) return null;
  const out = {};
  for (let s = 0; s < g.n; s++) if (s !== j.asiento && s % 2 === j.asiento % 2) out[s] = g.mano.quedan[s].slice();
  return out;
}

function enviar(res, evento, datos) {
  try { res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`); } catch (_) { /* conexión caída */ }
}

function difundir(sala) {
  sala.tocada = Date.now();
  for (const j of sala.jugadores) for (const res of j.conexiones) enviar(res, 'estado', estadoPara(sala, j));
}

function hayHumanoEnEquipo(sala, equipo) {
  return sala.jugadores.some((j) => !j.bot && j.asiento !== null && j.equipo === equipo && conectado(j));
}

/** Después de cada cambio: avisa a todos y pone a pensar a los bots o agenda la próxima mano. */
function avanzar(sala) {
  clearTimeout(sala.timerBot); sala.timerBot = null;
  const g = sala.juego;
  if (g && sala.fase === 'jugando') {
    if (g.terminado) {
      sala.fase = 'fin';
      clearTimeout(sala.timerMano); sala.timerMano = null; sala.proximaMano = null;
    } else if (g.mano.terminada) {
      if (!sala.timerMano) {
        sala.proximaMano = Date.now() + PAUSA_ENTRE_MANOS;
        sala.timerMano = setTimeout(() => pasarDeMano(sala), PAUSA_ENTRE_MANOS);
      }
    } else {
      if (sala.senasBot !== g.numMano) { sala.senasBot = g.numMano; programarSenasBot(sala, g); }
      for (const j of sala.jugadores) {
        if (!j.bot || j.asiento === null) continue;
        const opciones = { responde: !hayHumanoEnEquipo(sala, j.equipo) };
        if (!decidir(g, j.asiento, opciones)) continue;
        sala.timerBot = setTimeout(() => {
          sala.timerBot = null;
          if (sala.juego !== g || sala.fase !== 'jugando') return;
          const d = decidir(g, j.asiento, { responde: !hayHumanoEnEquipo(sala, j.equipo) });
          if (d) { if (d.tipo === 'jugar') g.jugar(j.asiento, d.carta); else g.cantar(j.asiento, d.que); }
          avanzar(sala);
        }, DEMORA_BOT * (0.75 + Math.random() * 0.7));
        break;
      }
    }
  }
  difundir(sala);
}

function pasarDeMano(sala) {
  clearTimeout(sala.timerMano); sala.timerMano = null; sala.proximaMano = null;
  if (sala.juego && sala.fase === 'jugando') sala.juego.siguienteMano();
  avanzar(sala);
}

function empezar(sala) {
  const eq = [0, 1].map((e) => sala.jugadores.filter((j) => j.equipo === e));
  if (eq[0].length !== eq[1].length || eq[0].length < 1 || eq[0].length > 3) {
    return { error: 'Los equipos tienen que quedar parejos: 1 contra 1, 2 contra 2 o 3 contra 3' };
  }
  eq[0].forEach((j, i) => { j.asiento = i * 2; });
  eq[1].forEach((j, i) => { j.asiento = i * 2 + 1; });
  sala.juego = new Truco({ n: sala.jugadores.length, objetivo: sala.ajustes.objetivo, flor: sala.ajustes.flor });
  sala.fase = 'jugando';
  return { ok: true };
}

const NOMBRES_BOT = ['Tito', 'Chola', 'Pocho', 'Nelly', 'Cacho', 'Beba'];

function accion(sala, j, m) {
  const esAnfitrion = sala.anfitrion === j.id;
  const g = sala.juego;
  switch (m.tipo) {
    case 'equipo': {
      if (sala.fase !== 'sala') return { error: 'La partida ya empezó' };
      const quien = m.jugador && esAnfitrion ? sala.jugadores.find((p) => p.id === m.jugador) : j;
      if (!quien) return { error: 'No encuentro a ese jugador' };
      const e = m.equipo === 1 ? 1 : 0;
      if (sala.jugadores.filter((p) => p.equipo === e && p !== quien).length >= 3) return { error: 'Ese equipo ya tiene 3 jugadores' };
      quien.equipo = e;
      return { ok: true };
    }
    case 'ajustes': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede cambiar las reglas' };
      // ver las cartas del compañero se puede cambiar en cualquier momento; el resto, antes de repartir
      if (typeof m.verCompanero === 'boolean') sala.ajustes.verCompanero = m.verCompanero;
      if (m.objetivo === undefined && m.flor === undefined) return { ok: true };
      if (sala.fase !== 'sala') return { error: 'La partida ya empezó' };
      if (m.objetivo === 15 || m.objetivo === 30) sala.ajustes.objetivo = m.objetivo;
      if (typeof m.flor === 'boolean') sala.ajustes.flor = m.flor;
      return { ok: true };
    }
    case 'bot': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede sumar bots' };
      if (sala.fase !== 'sala') return { error: 'La partida ya empezó' };
      if (sala.jugadores.length >= 6) return { error: 'La mesa está completa' };
      const e = m.equipo === 1 ? 1 : 0;
      if (sala.jugadores.filter((p) => p.equipo === e).length >= 3) return { error: 'Ese equipo ya tiene 3 jugadores' };
      const libre = NOMBRES_BOT.find((n) => !sala.jugadores.some((p) => p.nombre === `Bot ${n}`)) || 'Bot';
      const b = agregarJugador(sala, `Bot ${libre}`, true);
      b.equipo = e;
      return { ok: true };
    }
    case 'sacar': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede sacar jugadores' };
      if (sala.fase !== 'sala') return { error: 'La partida ya empezó' };
      const i = sala.jugadores.findIndex((p) => p.id === m.jugador && p.id !== j.id);
      if (i < 0) return { error: 'No encuentro a ese jugador' };
      const [fuera] = sala.jugadores.splice(i, 1);
      for (const res of fuera.conexiones) { enviar(res, 'fuera', {}); res.end(); }
      return { ok: true };
    }
    case 'empezar': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede empezar' };
      if (sala.fase !== 'sala') return { error: 'La partida ya empezó' };
      return empezar(sala);
    }
    case 'revancha': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede pedir revancha' };
      if (sala.fase !== 'fin') return { error: 'La partida no terminó' };
      sala.juego = new Truco({ n: sala.jugadores.length, objetivo: sala.ajustes.objetivo, flor: sala.ajustes.flor });
      sala.fase = 'jugando';
      return { ok: true };
    }
    case 'aSala': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede volver a armar equipos' };
      clearTimeout(sala.timerMano); sala.timerMano = null; sala.proximaMano = null;
      sala.juego = null; sala.fase = 'sala';
      sala.jugadores = sala.jugadores.filter((p) => p.bot || conectado(p) || p.id === sala.anfitrion);
      for (const p of sala.jugadores) p.asiento = null;
      return { ok: true };
    }
    case 'aBot': {
      if (!esAnfitrion) return { error: 'Solo quien creó la sala puede hacer eso' };
      const p = sala.jugadores.find((x) => x.id === m.jugador);
      if (!p || p.bot) return { error: 'No encuentro a ese jugador' };
      if (conectado(p)) return { error: 'Ese jugador sigue conectado' };
      p.bot = true; p.fueHumano = true;
      return { ok: true };
    }
    case 'jugar': {
      if (sala.fase !== 'jugando' || j.asiento === null) return { error: 'No hay partida en curso' };
      return g.jugar(j.asiento, String(m.carta));
    }
    case 'cantar': {
      if (sala.fase !== 'jugando' || j.asiento === null) return { error: 'No hay partida en curso' };
      return g.cantar(j.asiento, String(m.que));
    }
    case 'seguir': {
      if (sala.fase !== 'jugando' || !g.mano.terminada || g.terminado) return { error: 'Todavía no' };
      clearTimeout(sala.timerMano); sala.timerMano = null; sala.proximaMano = null;
      g.siguienteMano();
      return { ok: true };
    }
    case 'personaje': {
      const pedido = String(m.personaje || '');
      if (!IDS_PERSONAJES.has(pedido)) return { error: 'No conozco ese personaje' };
      if (esDueno(m)) j.dueno = true;
      if (EXCLUSIVOS.has(pedido) && !j.dueno) return { error: 'Ese personaje es solo del dueño del juego' };
      const quien = sala.jugadores.find((p) => p !== j && p.personaje === pedido);
      if (quien) return { error: `Ese personaje ya lo eligió ${quien.nombre}` };
      j.personaje = pedido;
      return { ok: true };
    }
    case 'sena': {
      if (sala.fase !== 'jugando' || j.asiento === null || !g || g.mano.terminada) return { error: 'Las señas se hacen durante la mano' };
      if (!SENAS.includes(m.sena)) return { error: 'No conozco esa seña' };
      const ahora = Date.now();
      if (ahora - (j.ultimaSena || 0) < PAUSA_SENA) return { error: 'Más despacio con las señas' };
      j.ultimaSena = ahora;
      mandarSena(sala, j, m.sena);
      return { ok: true, quieto: true };
    }
    case 'llamada': {
      j.enLlamada = !!m.dentro;
      const pares = j.enLlamada ? sala.jugadores.filter((p) => p !== j && p.enLlamada && conectado(p) && !p.bot).map((p) => p.id) : [];
      return { ok: true, pares };
    }
    case 'salir': {
      j.enLlamada = false;
      if (sala.fase === 'sala') {
        sala.jugadores = sala.jugadores.filter((p) => p !== j);
        reasignarAnfitrion(sala);
      }
      for (const res of j.conexiones) res.end();
      j.conexiones.clear();
      return { ok: true };
    }
  }
  return { error: 'No entiendo ese pedido' };
}

function reasignarAnfitrion(sala) {
  const actual = sala.jugadores.find((p) => p.id === sala.anfitrion);
  if (actual && conectado(actual) && !actual.bot) return;
  const otro = sala.jugadores.find((p) => !p.bot && conectado(p));
  if (otro) sala.anfitrion = otro.id;
}

/* ---------- HTTP ---------- */

const TIPOS = { '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function json(res, codigo, datos) {
  const cuerpo = JSON.stringify(datos);
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(cuerpo);
}

function leerCuerpo(req) {
  return new Promise((ok, mal) => {
    let datos = '', largo = 0;
    req.on('data', (c) => {
      largo += c.length;
      if (largo > 65536) { mal(new Error('demasiado grande')); req.destroy(); return; }
      datos += c;
    });
    req.on('end', () => { try { ok(datos ? JSON.parse(datos) : {}); } catch (e) { mal(e); } });
    req.on('error', mal);
  });
}

function buscar(m) {
  const sala = salas.get(String(m.sala || '').toUpperCase());
  if (!sala) return { error: 'Esa sala no existe o ya se cerró', codigo: 404 };
  const j = sala.jugadores.find((p) => p.token === m.token && !p.bot) ||
    sala.jugadores.find((p) => p.token === m.token && p.fueHumano);
  if (!j) return { error: 'No estás en esta sala', codigo: 403 };
  return { sala, j };
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ruta = url.pathname;

  try {
    if (req.method === 'GET' && ruta === '/salud') return json(res, 200, { ok: true, salas: salas.size, version: VERSION });
    if (req.method === 'GET' && ruta === '/api/config') return json(res, 200, { iceServers: iceServers() });

    if (req.method === 'POST' && ruta === '/api/crear') {
      const m = await leerCuerpo(req);
      if (salas.size >= MAX_SALAS) return json(res, 503, { error: 'Hay demasiadas mesas abiertas, probá en un rato' });
      const sala = crearSala();
      const j = agregarJugador(sala, m.nombre, false, m.personaje, esDueno(m));
      return json(res, 200, { sala: sala.codigo, token: j.token, id: j.id });
    }

    if (req.method === 'POST' && ruta === '/api/entrar') {
      const m = await leerCuerpo(req);
      const sala = salas.get(String(m.sala || '').toUpperCase().trim());
      if (!sala) return json(res, 404, { error: 'Esa sala no existe o ya se cerró' });
      const nombre = limpiarNombre(m.nombre);
      // ¿vuelve alguien que ya estaba?
      let j = m.token && sala.jugadores.find((p) => p.token === m.token && (!p.bot || p.fueHumano));
      if (!j && sala.fase !== 'sala') {
        // partida empezada: se puede retomar el lugar de alguien desconectado con el mismo nombre
        j = sala.jugadores.find((p) => (!p.bot || p.fueHumano) && p.conexiones.size === 0 && p.nombre.toLowerCase() === nombre.toLowerCase());
        if (!j) return json(res, 409, { error: 'La partida ya empezó. Si se te cortó, entrá con el mismo nombre que tenías.' });
        j.token = idNuevo(16);
      }
      if (!j) {
        if (sala.jugadores.length >= 6) return json(res, 409, { error: 'La mesa está completa (6 jugadores)' });
        let final = nombre, k = 2;
        while (sala.jugadores.some((p) => p.nombre.toLowerCase() === final.toLowerCase())) final = `${nombre.slice(0, 14)} ${k++}`;
        j = agregarJugador(sala, final, false, m.personaje, esDueno(m));
      }
      if (j.fueHumano) { j.bot = false; j.fueHumano = false; }
      if (esDueno(m)) j.dueno = true;
      difundir(sala);
      return json(res, 200, { sala: sala.codigo, token: j.token, id: j.id });
    }

    if (req.method === 'GET' && ruta === '/api/eventos') {
      const r = buscar({ sala: url.searchParams.get('sala'), token: url.searchParams.get('token') });
      if (r.error) return json(res, r.codigo, { error: r.error });
      const { sala, j } = r;
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 1500\n\n');
      clearTimeout(j.timerCaida); j.timerCaida = null;
      if (j.fueHumano) { j.bot = false; j.fueHumano = false; }
      j.conexiones.add(res);
      reasignarAnfitrion(sala);
      avanzar(sala);
      const latido = setInterval(() => { try { res.write(': latido\n\n'); } catch (_) { /* */ } }, 20000);
      req.on('close', () => {
        clearInterval(latido);
        j.conexiones.delete(res);
        if (j.conexiones.size === 0) {
          clearTimeout(j.timerCaida);
          j.timerCaida = setTimeout(() => {
            if (j.conexiones.size > 0 || !salas.has(sala.codigo)) return;
            j.enLlamada = false;
            reasignarAnfitrion(sala);
            avanzar(sala);
          }, 6000);
        }
      });
      return;
    }

    if (req.method === 'POST' && ruta === '/api/accion') {
      const m = await leerCuerpo(req);
      const r = buscar(m);
      if (r.error) return json(res, r.codigo, { error: r.error });
      const out = accion(r.sala, r.j, m);
      if (out.ok && !out.quieto) avanzar(r.sala);
      return json(res, out.ok ? 200 : 400, out);
    }

    if (req.method === 'POST' && ruta === '/api/senal') {
      const m = await leerCuerpo(req);
      const r = buscar(m);
      if (r.error) return json(res, r.codigo, { error: r.error });
      const para = r.sala.jugadores.find((p) => p.id === m.para);
      if (para) for (const c of para.conexiones) enviar(c, 'senal', { de: r.j.id, datos: m.datos });
      return json(res, 200, { ok: true });
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      let archivo = ruta === '/' ? '/index.html' : decodeURIComponent(ruta);
      archivo = path.normalize(path.join(PUBLICO, archivo));
      if (!archivo.startsWith(PUBLICO + path.sep)) return json(res, 403, { error: 'no' });
      fs.readFile(archivo, (err, datos) => {
        if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No encontrado'); }
        const esPagina = archivo.endsWith('index.html');
        const esImagen = archivo.endsWith('.webp');
        if (esPagina) datos = Buffer.from(datos.toString('utf8').split('__VERSION__').join(VERSION));
        res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream', 'Cache-Control': esImagen ? 'public, max-age=86400' : 'no-cache' });
        res.end(req.method === 'HEAD' ? undefined : datos);
      });
      return;
    }
    json(res, 404, { error: 'No encontrado' });
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: 'Pedido inválido' });
  }
});

// las salas sin nadie conectado se cierran solas a las 2 horas
setInterval(() => {
  const ahora = Date.now();
  for (const [codigo, sala] of salas) {
    const alguien = sala.jugadores.some((j) => !j.bot && j.conexiones.size > 0);
    if (alguien) { sala.tocada = ahora; continue; }
    if (ahora - sala.tocada > 2 * 60 * 60 * 1000) {
      clearTimeout(sala.timerBot); clearTimeout(sala.timerMano);
      salas.delete(codigo);
    }
  }
}, 60000).unref();

servidor.listen(PUERTO, () => {
  console.log(`Truco online andando en http://localhost:${PUERTO}`);
});
