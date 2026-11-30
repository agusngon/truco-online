'use strict';
/* Levanta el servidor de verdad y juega partidas enteras por la red: humanos simulados + bots. */
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const path = require('path');
const PJ = require('../public/personajes');

const PUERTO = 4100 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PUERTO}`;

function pedir(metodo, ruta, cuerpo) {
  return new Promise((ok, mal) => {
    const datos = cuerpo ? JSON.stringify(cuerpo) : null;
    const req = http.request(BASE + ruta, { method: metodo, headers: datos ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(datos) } : {} }, (res) => {
      let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => { try { ok({ codigo: res.statusCode, ...JSON.parse(t) }); } catch (e) { ok({ codigo: res.statusCode, texto: t }); } });
    });
    req.on('error', mal);
    if (datos) req.write(datos);
    req.end();
  });
}

function escuchar(sala, token, alRecibir) {
  const req = http.get(`${BASE}/api/eventos?sala=${sala}&token=${token}`, (res) => {
    let buf = '';
    res.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const bloque = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = (bloque.match(/^event: (.*)$/m) || [])[1];
        const d = (bloque.match(/^data: (.*)$/m) || [])[1];
        if (ev && d) alRecibir(ev, JSON.parse(d));
      }
    });
  });
  return () => req.destroy();
}

async function partida({ humanos, bots, flor, objetivo }) {
  const creador = await pedir('POST', '/api/crear', { nombre: 'Ana', personaje: 'rubia' });
  assert.strictEqual(creador.codigo, 200);
  const sala = creador.sala;
  const gente = [{ ...creador, nombre: 'Ana' }];
  for (let i = 1; i < humanos; i++) {
    const r = await pedir('POST', '/api/entrar', { sala, nombre: `Amigo${i}`, personaje: 'rubia' });
    assert.strictEqual(r.codigo, 200, JSON.stringify(r));
    gente.push({ ...r, nombre: `Amigo${i}` });
  }
  const act = (j, m) => pedir('POST', '/api/accion', { sala, token: j.token, ...m });

  // armar equipos parejos: los humanos ya se reparten solos; los bots completan
  let estado = null;
  const cortes = [];
  const señales = [];
  const senas = [];
  await new Promise((listo) => {
    let primero = true;
    gente.forEach((j) => cortes.push(escuchar(sala, j.token, (ev, d) => {
      if (ev === 'senal') señales.push({ para: j.id, ...d });
      if (ev === 'sena') senas.push({ para: j.id, ...d });
      if (ev !== 'estado') return;
      j.estado = d; if (j === gente[0]) estado = d;
      if (primero && gente.every((x) => x.estado)) { primero = false; listo(); }
    })));
  });
  assert.strictEqual((await act(gente[1] || gente[0], { tipo: 'empezar' })).codigo, humanos > 1 ? 400 : (bots ? 400 : 400), 'no se puede empezar con equipos desparejos o sin ser anfitrión');
  for (let i = 0; i < bots; i++) {
    const cuenta = [0, 1].map((e) => estado.jugadores.filter((p) => p.equipo === e).length);
    const r = await act(gente[0], { tipo: 'bot', equipo: cuenta[0] <= cuenta[1] ? 0 : 1 });
    assert.strictEqual(r.codigo, 200, JSON.stringify(r));
    await new Promise((r2) => setTimeout(r2, 15));
  }
  assert.strictEqual((await act(gente[0], { tipo: 'ajustes', objetivo, flor })).codigo, 200);
  // personajes: todos tienen uno, nadie repite, no se puede sacar el de otro
  await new Promise((r) => setTimeout(r, 40));
  const pjs = estado.jugadores.map((p) => p.personaje);
  assert.ok(pjs.every((x) => PJ.some((p) => p.id === x)), 'alguien quedó sin personaje válido');
  assert.strictEqual(new Set(pjs).size, pjs.length, 'personajes repetidos');
  assert.strictEqual(estado.jugadores.find((p) => p.id === gente[0].id).personaje, 'rubia', 'no respetó el elegido');
  if (pjs.length > 1) {
    const ajeno = estado.jugadores.find((p) => p.id !== gente[0].id).personaje;
    assert.strictEqual((await act(gente[0], { tipo: 'personaje', personaje: ajeno })).codigo, 400);
  }
  assert.strictEqual((await act(gente[0], { tipo: 'personaje', personaje: 'inventado' })).codigo, 400);
  assert.ok(!pjs.includes('joveninversor'), 'el personaje del dueño le tocó a otro');
  assert.strictEqual((await act(gente[0], { tipo: 'personaje', personaje: 'joveninversor' })).codigo, 400, 'cualquiera eligió el del dueño');
  assert.strictEqual((await act(gente[0], { tipo: 'personaje', personaje: 'joveninversor', clave: 'mala' })).codigo, 400);
  assert.strictEqual((await act(gente[0], { tipo: 'personaje', personaje: 'joveninversor', clave: 'secreta' })).codigo, 200, 'el dueño no pudo elegirlo');
  const libre = PJ.find((p) => !pjs.includes(p.id) && !p.exclusivo);
  assert.strictEqual((await act(gente[0], { tipo: 'personaje', personaje: libre.id })).codigo, 200);
  // nadie ve cartas ajenas, y un token inventado no entra
  assert.strictEqual((await pedir('POST', '/api/accion', { sala, token: 'trucho', tipo: 'empezar' })).codigo, 403);
  const e = await act(gente[0], { tipo: 'empezar' });
  assert.strictEqual(e.codigo, 200, JSON.stringify(e));

  // señalización de la llamada entre dos humanos
  if (humanos >= 2) {
    const a = await act(gente[0], { tipo: 'llamada', dentro: true });
    assert.deepStrictEqual(a.pares, []);
    const b = await act(gente[1], { tipo: 'llamada', dentro: true });
    assert.deepStrictEqual(b.pares, [gente[0].id]);
    await pedir('POST', '/api/senal', { sala, token: gente[1].token, para: gente[0].id, datos: { tipo: 'oferta', sdp: 'x' } });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(señales.some((s) => s.para === gente[0].id && s.de === gente[1].id && s.datos.sdp === 'x'), 'la señal no llegó');
  }

  // señas: el compañero las ve todas; cada rival, alrededor de una de cada cuatro
  if (humanos >= 4) {
    await new Promise((r) => setTimeout(r, 60));
    const yo = gente[0], compa = gente[2], rivales = [gente[1], gente[3]];
    assert.strictEqual(estado.jugadores.find((p) => p.id === compa.id).equipo, estado.jugadores.find((p) => p.id === yo.id).equipo);
    senas.length = 0;
    const N = 80;
    for (let i = 0; i < N; i++) {
      const r = await act(yo, { tipo: 'sena', sena: 'guino' });
      if (r.codigo !== 200) { assert.ok(r.error === 'Las señas se hacen durante la mano', r.error); break; }
    }
    await new Promise((r) => setTimeout(r, 80));
    const enviadas = senas.filter((x) => x.para === compa.id).length;
    console.log(`  señas: el compañero vio ${enviadas}, los rivales ${rivales.map((rv) => senas.filter((x) => x.para === rv.id).length).join(' y ')}`);
    if (enviadas > 20) {
      for (const rv of rivales) {
        const vistas = senas.filter((x) => x.para === rv.id).length;
        assert.ok(vistas > enviadas * 0.08 && vistas < enviadas * 0.5, `un rival vio ${vistas} de ${enviadas} señas`);
        assert.ok(senas.filter((x) => x.para === rv.id).every((x) => x.pescada === true));
      }
      assert.ok(senas.filter((x) => x.para === yo.id).length === 0, 'me llegó mi propia seña');
    }
    assert.strictEqual((await act(yo, { tipo: 'sena', sena: 'inventada' })).codigo, 400);
    // cartas a la vista: solo las del compañero, solo si el anfitrión lo activa
    assert.strictEqual(yo.estado.companeros, null);
    assert.strictEqual((await act(gente[1], { tipo: 'ajustes', verCompanero: true })).codigo, 400, 'cualquiera cambió el ajuste');
    assert.strictEqual((await act(yo, { tipo: 'ajustes', verCompanero: true })).codigo, 200);
    await new Promise((r) => setTimeout(r, 60));
    const c = yo.estado.companeros;
    if (!yo.estado.juego.manoTerminada) {
      const miAsiento = estado.jugadores.find((p) => p.id === yo.id).asiento;
      const asientoCompa = estado.jugadores.find((p) => p.id === compa.id).asiento;
      assert.ok(c && Array.isArray(c[asientoCompa]), 'no veo las cartas de mi compañero');
      assert.deepStrictEqual(Object.keys(c).map(Number).filter((s) => s % 2 !== miAsiento % 2), [], 'veo cartas de un rival');
      assert.deepStrictEqual(c[asientoCompa], compa.estado.juego.misCartas);
    }
    assert.strictEqual((await act(yo, { tipo: 'ajustes', verCompanero: false })).codigo, 200);
  }

  // jugar hasta el final: cada humano hace una acción permitida al azar
  const inicio = Date.now();
  let jugadas = 0;
  for (;;) {
    assert.ok(Date.now() - inicio < 60000, 'la partida por red no termina');
    if (estado.fase === 'fin') break;
    let hizoAlgo = false;
    for (const j of gente) {
      const g = j.estado.juego;
      if (!g || g.manoTerminada) continue;
      assert.ok(g.misCartas.length <= 3);
      assert.strictEqual(JSON.stringify(g).includes('"cartas":[['), false, 'se filtraron cartas ajenas');
      const P = g.permitidas;
      if (!P.length) continue;
      const responder = P.filter((x) => ['quiero', 'noquiero', 'achico'].includes(x));
      let r;
      if (responder.length) r = await act(j, { tipo: 'cantar', que: responder[Math.floor(Math.random() * responder.length)] });
      else if (P.includes('jugar') && Math.random() < 0.8) r = await act(j, { tipo: 'jugar', carta: g.misCartas[0] });
      else if (P.includes('jugar') || Math.random() < 0.05) { const c = P.filter((x) => x !== 'jugar'); r = await act(j, { tipo: 'cantar', que: c[Math.floor(Math.random() * c.length)] }); }
      if (r) { hizoAlgo = true; jugadas++; }
      // el estado cambió: releer antes de seguir (una acción vieja puede rebotar, y está bien)
    }
    await new Promise((r) => setTimeout(r, hizoAlgo ? 12 : 20));
  }
  const g = estado.juego;
  assert.ok(g.terminado && (g.ganador === 0 || g.ganador === 1));
  assert.strictEqual(g.puntos[g.ganador], objetivo);
  // revancha
  assert.strictEqual((await act(gente[0], { tipo: 'revancha' })).codigo, 200);
  await new Promise((r) => setTimeout(r, 40));
  assert.strictEqual(estado.fase, 'jugando');
  cortes.forEach((c) => c());
  return { jugadas, manos: g.numMano };
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, CLAVE_DUENO: 'secreta', PAUSA_SENA_MS: 0, PORT: PUERTO, DEMORA_BOT_MS: 3, PAUSA_MANO_MS: 8 }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => srv.stdout.once('data', ok));
  try {
    const salud = await pedir('GET', '/salud');
    assert.ok(salud.ok);
    const pagina = await pedir('GET', '/');
    assert.strictEqual(pagina.codigo, 200);
    const fuera = await pedir('GET', '/../server.js');
    assert.notStrictEqual(fuera.codigo, 200);
    let total = 0;
    for (const cfg of [
      { humanos: 1, bots: 1, flor: false, objetivo: 15 },
      { humanos: 2, bots: 0, flor: false, objetivo: 15 },
      { humanos: 2, bots: 2, flor: true, objetivo: 15 },
      { humanos: 4, bots: 0, flor: false, objetivo: 15 },
      { humanos: 3, bots: 3, flor: true, objetivo: 30 },
      { humanos: 6, bots: 0, flor: false, objetivo: 15 },
    ]) {
      const r = await partida(cfg);
      total++;
      console.log(`  partida ${cfg.humanos} humanos + ${cfg.bots} bots, a ${cfg.objetivo}${cfg.flor ? ', con flor' : ''}: ${r.manos} manos`);
    }
    console.log(`OK servidor: ${total} partidas completas por red.`);
  } finally {
    srv.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
