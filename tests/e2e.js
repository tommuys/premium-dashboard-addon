// End-to-end test v0.1.1: backend tegen een nep-Home Assistant, als Ingress-browser.
// Gebruik (vanuit addon-dashboard, na npm ci): node tests/e2e.js
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');
const WebSocket = require('ws');

const HA_PORT = 8123, APP_PORT = 8099;
const TOKEN = 'TEST-TOKEN-' + Math.random().toString(36).slice(2);
const INGRESS = { 'X-Ingress-Path': '/api/hassio_ingress/test' };
const states = [
  { entity_id: 'light.woonkamer_staande_lamp', state: 'on', attributes: { brightness: 128, access_token: 'geheim', friendly_name: 'Staande lamp', nested: { latitude: 50.9 } } },
  { entity_id: 'sensor.laadpaal_status', state: 'Available', attributes: { connection_status: 'online', serial_number: 'VT_1' } },
  { entity_id: 'lock.voordeur', state: 'locked', attributes: {} },        // niet op allowlist
  { entity_id: 'camera.deurbel_high_resolution_channel', state: 'idle', attributes: { access_token: 'x' } }, // niet op allowlist
];
const calls = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- nep Home Assistant ----
const ha = new WebSocket.Server({ port: HA_PORT, path: '/api/websocket' });
ha.on('connection', (c) => {
  c.send(JSON.stringify({ type: 'auth_required', ha_version: 'test' }));
  c.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.type === 'auth') {
      if (m.access_token !== TOKEN) return c.send(JSON.stringify({ type: 'auth_invalid' }));
      c.send(JSON.stringify({ type: 'auth_ok', ha_version: 'test' }));
    } else if (m.type === 'get_states') {
      c.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: states }));
    } else if (m.type === 'subscribe_events') {
      c.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: null }));
      setTimeout(() => c.send(JSON.stringify({ type: 'event', event: { event_type: 'state_changed', data: { new_state: { entity_id: 'light.woonkamer_staande_lamp', state: 'off', attributes: { brightness: 0 } } } } })), 1500);
    } else if (m.type === 'call_service') {
      calls.push(m);
      if (m.service_data && m.service_data.brightness_pct === 10) return c.send(JSON.stringify({ id: m.id, type: 'result', success: false, error: { code: 'x', message: 'Lamp reageert niet' } }));
      c.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: null }));
    }
  });
});

const app = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, SUPERVISOR_TOKEN: TOKEN, HA_WS_URL: `ws://127.0.0.1:${HA_PORT}/api/websocket`, INGRESS_GATEWAY: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let appLog = '';
app.stdout.on('data', (d) => (appLog += d));
app.stderr.on('data', (d) => (appLog += d));

function cleanup(code) { try { app.kill(); } catch {} ha.close(); process.exit(code); }

(async () => {
  await sleep(800);

  // 0. Zonder Ingress-headers: geweigerd
  const noIng = await fetch(`http://127.0.0.1:${APP_PORT}/`).catch(() => null);
  assert.ok(noIng && noIng.status === 403, 'zonder Ingress-header: 403');

  // 1. Met Ingress: frontend en padbeveiliging
  const ok = await fetch(`http://127.0.0.1:${APP_PORT}/`, { headers: INGRESS });
  assert.strictEqual(ok.status, 200, 'index via Ingress');
  const pt = await fetch(`http://127.0.0.1:${APP_PORT}/..%2Fserver.js`, { headers: INGRESS });
  assert.ok(pt.status !== 200, 'pad-traversal geweigerd');
  const bad = await fetch(`http://127.0.0.1:${APP_PORT}/x%00.html`, { headers: INGRESS });
  assert.ok(bad.status === 400 || bad.status === 404, 'nul-byte geweigerd');

  // 2. Browser verbinden (met Ingress-header)
  const received = [];
  const b = new WebSocket(`ws://127.0.0.1:${APP_PORT}/ws`, { headers: INGRESS });
  b.on('message', (raw) => received.push(JSON.parse(raw.toString())));
  await new Promise((r, j) => { b.on('open', r); b.on('error', j); });
  await sleep(700);

  // 3. Snapshot: alleen allowlist, alleen toegestane attributen
  const snap = received.find((m) => m.type === 'snapshot' && m.states.length);
  assert.ok(snap, 'snapshot ontvangen');
  assert.strictEqual(snap.states.length, 2, 'alleen allowlist-entiteiten (lock en camera weggelaten)');
  const all = JSON.stringify(received);
  assert.ok(!all.includes(TOKEN), 'token nooit naar browser');
  assert.ok(!all.includes('geheim') && !all.includes('latitude') && !all.includes('serial_number'), 'geen gevoelige attributen');
  assert.ok(!all.includes('lock.voordeur') && !all.includes('camera.deurbel'), 'niet-toegestane entiteiten weggelaten');

  // 4. Realtime batch
  await sleep(1200);
  const st = received.find((m) => m.type === 'states' && m.states.some((s) => s.state === 'off'));
  assert.ok(st, 'realtime wijziging ontvangen (gebundeld)');

  // 5. Toegestane bediening
  b.send(JSON.stringify({ type: 'call_service', entity_id: 'light.woonkamer_staande_lamp', service: 'light.turn_on', data: { brightness_pct: 50 } }));
  await sleep(400);
  assert.ok(calls.some((c) => c.domain === 'light' && c.service === 'turn_on'), 'toegestane dienst uitgevoerd');

  // 6. Geweigerd: entiteit, dienst, veld, bereik
  const cases = [
    [{ entity_id: 'lock.voordeur', service: 'lock.unlock', data: {} }, 'Entiteit niet toegestaan'],
    [{ entity_id: 'light.woonkamer_staande_lamp', service: 'light.turn_off', data: { brightness_pct: 1 } }, 'Veld'],
    [{ entity_id: 'light.woonkamer_staande_lamp', service: 'light.turn_on', data: { brightness_pct: 500 } }, 'buiten bereik'],
    [{ entity_id: 'light.woonkamer_staande_lamp', service: 'script.run', data: {} }, 'Actie niet toegestaan'],
  ];
  for (const [msg, expect] of cases) {
    const before = received.length;
    b.send(JSON.stringify({ type: 'call_service', ...msg }));
    await sleep(300);
    const err = received.slice(before).find((m) => m.type === 'error');
    assert.ok(err && err.message.includes(expect), `geweigerd: ${expect} (${err && err.message})`);
  }
  assert.ok(!calls.some((c) => c.service === 'unlock' || c.service === 'run'), 'niets geweigerds naar HA');

  // 7. Time-out/foutmelding van HA wordt doorgegeven
  b.send(JSON.stringify({ type: 'call_service', entity_id: 'light.woonkamer_staande_lamp', service: 'light.turn_on', data: { brightness_pct: 10 } }));
  await sleep(500);
  assert.ok(received.some((m) => m.type === 'error' && m.message === 'Lamp reageert niet'), 'HA-foutmelding doorgegeven');

  // 8. Ratelimiet
  for (let i = 0; i < 8; i++) b.send(JSON.stringify({ type: 'call_service', entity_id: 'light.woonkamer_staande_lamp', service: 'light.toggle', data: {} }));
  await sleep(400);
  assert.ok(received.some((m) => m.type === 'error' && m.message.includes('Te veel')), 'ratelimiet actief');

  console.log('ALLE TESTS GESLAAGD (v0.1.1)');
  b.close();
  cleanup(0);
})().catch((e) => {
  console.error('TEST MISLUKT:', e.message);
  console.error('--- log add-on ---\n' + appLog);
  cleanup(1);
});
