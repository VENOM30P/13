"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const WebSocket = require("ws");
const { createGameServer, PROTOCOL, MAX_PLAYERS } = require("../server/server.js");

function makeClient(baseUrl) {
  const u = new URL(baseUrl);
  const wsUrl = `ws://${u.host}/ws`;
  const ws = new WebSocket(wsUrl, { origin: u.origin });
  const queue = [];
  const waiters = [];
  ws.on("message", (raw) => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    const i = waiters.findIndex((w) => w.test(message));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(message);
    else queue.push(message);
  });
  const opened = new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  return {
    ws,
    opened,
    send(message) { ws.send(JSON.stringify(message)); },
    next(testFn, timeoutMs = 1500) {
      const i = queue.findIndex(testFn);
      if (i >= 0) return Promise.resolve(queue.splice(i, 1)[0]);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const j = waiters.findIndex((w) => w.resolve === wrappedResolve);
          if (j >= 0) waiters.splice(j, 1);
          reject(new Error("Tempo esgotado aguardando mensagem do servidor"));
        }, timeoutMs);
        const wrappedResolve = (value) => { clearTimeout(timer); resolve(value); };
        waiters.push({ test: testFn, resolve: wrappedResolve });
      });
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) return;
      await new Promise((resolve) => {
        const timer = setTimeout(() => { ws.terminate(); resolve(); }, 500);
        ws.once("close", () => { clearTimeout(timer); resolve(); });
        if (ws.readyState === WebSocket.OPEN) ws.close(1000, "test-end");
      });
    },
  };
}

async function withServer(run) {
  const app = createGameServer({ port: 0, host: "127.0.0.1" });
  const address = await app.listen();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try { await run({ app, baseUrl }); }
  finally { await app.close(); }
}

async function join(baseUrl, room, token) {
  const client = makeClient(baseUrl);
  await client.opened;
  client.send({ type: "join", room, build: PROTOCOL, ...(token ? { token } : {}) });
  const welcome = await client.next((m) => m.type === "welcome" || m.type === "error");
  return { client, welcome };
}

test("serve o jogo, o script externo e uma verificação de saúde sem cache", async () => {
  await withServer(async ({ baseUrl }) => {
    const page = await fetch(`${baseUrl}/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    assert.match(await page.text(), /NECROTÉRIO 13/);
    const script = await fetch(`${baseUrl}/game.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get("content-type"), /javascript/);
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("cache-control"), "no-store");
    assert.deepEqual(await health.json(), { ok: true, protocol: PROTOCOL, rooms: 0, players: 0, maxPlayers: MAX_PLAYERS });
  });
});

test("cria sala cooperativa, elege anfitrião e limita a quatro sobreviventes", async () => {
  await withServer(async ({ baseUrl }) => {
    const room = `limite${Date.now()}`;
    const clients = [];
    try {
      const first = await join(baseUrl, room);
      clients.push(first.client);
      assert.equal(first.welcome.type, "welcome");
      assert.equal(first.welcome.build, PROTOCOL);
      assert.equal(first.welcome.hostId, first.welcome.id);
      assert.equal(first.welcome.state.fuseMask, 0);
      assert.equal("code" in first.welcome.state, false);
      for (let i = 1; i < MAX_PLAYERS; i++) {
        const next = await join(baseUrl, room);
        clients.push(next.client);
        assert.equal(next.welcome.type, "welcome");
        assert.equal(next.welcome.players.length, i);
      }
      const overflow = makeClient(baseUrl);
      clients.push(overflow);
      await overflow.opened;
      overflow.send({ type: "join", room, build: PROTOCOL });
      const error = await overflow.next((m) => m.type === "error");
      assert.equal(error.code, "room-full");
    } finally { await Promise.all(clients.map((c) => c.close())); }
  });
});

test("o servidor não aceita coleta de fusível à distância nem índices inválidos", async () => {
  await withServer(async ({ app, baseUrl }) => {
    const room = `acao${Date.now()}`;
    const { client, welcome } = await join(baseUrl, room);
    try {
      assert.equal(welcome.type, "welcome");
      client.send({ type: "action", action: { id: "f1", kind: "fuse", index: 0 } });
      const denied = await client.next((m) => m.type === "action-ack" && m.id === "f1");
      assert.equal(denied.accepted, false);
      assert.equal(denied.reason, "too-far");
      client.send({ type: "action", action: { id: "bad", kind: "fuse", index: 99 } });
      const invalid = await client.next((m) => m.type === "error" && m.code === "invalid-action");
      assert.equal(invalid.type, "error");
      assert.equal(app.rooms.get(welcome.room).state.fuseMask, 0);
    } finally { await client.close(); }
  });
});

test("sincroniza poses válidas, rejeita teleporte e só o anfitrião envia estado da criatura", async () => {
  await withServer(async ({ baseUrl }) => {
    const room = `mov${Date.now()}`;
    const one = await join(baseUrl, room);
    const two = await join(baseUrl, room);
    try {
      assert.equal(one.welcome.type, "welcome");
      assert.equal(two.welcome.type, "welcome");
      one.client.send({ type: "pose", pose: { seq: 1, x: 86.1, z: 94, yaw: 0, height: 0, noise: 0, flash: true, hidden: false, dead: false } });
      const pose = await two.client.next((m) => m.type === "pose" && m.id === one.welcome.id);
      assert.equal(pose.pose.x, 86.1);
      one.client.send({ type: "pose", pose: { seq: 2, x: 150, z: 70, yaw: 0, height: 0, noise: 0, flash: true, hidden: false, dead: false } });
      const correction = await one.client.next((m) => m.type === "pose-correct");
      assert.equal(correction.reason, "speed-limit");
      two.client.send({ type: "enemy", enemy: { seq: 1, x: 86, z: 30, yaw: 0, state: 0, health: 3 } });
      const authority = await two.client.next((m) => m.type === "error" && m.code === "not-host");
      assert.equal(authority.code, "not-host");
    } finally { await Promise.all([one.client.close(), two.client.close()]); }
  });
});

test("recupera a vaga do mesmo jogador com token curto de reconexão", async () => {
  await withServer(async ({ baseUrl }) => {
    const first = await join(baseUrl, `recon${Date.now()}`);
    try {
      assert.equal(first.welcome.type, "welcome");
      first.client.send({ type: "pose", pose: { seq: 1, x: 86.1, z: 94, yaw: 0, height: 0, noise: 0, flash: true, hidden: false, dead: false } });
      await new Promise((resolve) => setTimeout(resolve, 80));
      first.client.ws.terminate();
      await new Promise((resolve) => setTimeout(resolve, 30));
      const resumed = await join(baseUrl, first.welcome.room, first.welcome.token);
      try {
        assert.equal(resumed.welcome.type, "welcome");
        assert.equal(resumed.welcome.id, first.welcome.id);
        assert.equal(resumed.welcome.resumed, true);
      } finally { await resumed.client.close(); }
    } finally { await first.client.close(); }
  });
});

test("recusa versões incompatíveis antes de admitir alguém na sala", async () => {
  await withServer(async ({ baseUrl }) => {
    const client = makeClient(baseUrl);
    await client.opened;
    client.send({ type: "join", room: "versao", build: "versao-antiga" });
    try {
      const error = await client.next((m) => m.type === "error");
      assert.equal(error.code, "build-mismatch");
    } finally { await client.close(); }
  });
});

test("valida e sincroniza o rádio, e aplica limite e autoridade a tiros e repulsões", async () => {
  await withServer(async ({ app, baseUrl }) => {
    const host = await join(baseUrl, `acoes${Date.now()}`);
    const guest = await join(baseUrl, host.welcome.room);
    try {
      host.client.send({ type: "enemy", enemy: { seq: 1, x: 86, z: 90, yaw: 0, state: 0, health: 3 } });
      guest.client.send({ type: "action", action: { id: "shot-1", kind: "shot" } });
      const [shotAck, shotEvent] = await Promise.all([
        guest.client.next((m) => m.type === "action-ack" && m.id === "shot-1"),
        host.client.next((m) => m.type === "event" && m.event === "shot"),
      ]);
      assert.equal(shotAck.accepted, true);
      assert.equal(shotEvent.playerId, guest.welcome.id);

      guest.client.send({ type: "action", action: { id: "shot-2", kind: "shot" } });
      const limited = await guest.client.next((m) => m.type === "action-ack" && m.id === "shot-2");
      assert.equal(limited.accepted, false);
      assert.equal(limited.reason, "invalid-or-rate-limited");

      guest.client.send({ type: "action", action: { id: "repel-1", kind: "repel" } });
      const [repelAck, repelEvent] = await Promise.all([
        guest.client.next((m) => m.type === "action-ack" && m.id === "repel-1"),
        host.client.next((m) => m.type === "event" && m.event === "repel"),
      ]);
      assert.equal(repelAck.accepted, true);
      assert.equal(repelEvent.playerId, guest.welcome.id);

      const room = app.rooms.get(host.welcome.room);
      guest.client.send({ type: "action", action: { id: "radio-bad", kind: "signal-solved", pattern: "wrong" } });
      const rejected = await guest.client.next((m) => m.type === "action-ack" && m.id === "radio-bad");
      assert.equal(rejected.accepted, false);
      assert.equal(room.state.signalSolved, false);
      guest.client.send({ type: "action", action: { id: "radio-ok", kind: "signal-solved", pattern: room.puzzle.signal.join("") } });
      const [radioAck, radioState] = await Promise.all([
        guest.client.next((m) => m.type === "action-ack" && m.id === "radio-ok"),
        host.client.next((m) => m.type === "state" && m.state.signalSolved),
      ]);
      assert.equal(radioAck.accepted, true);
      assert.equal(radioState.state.signalSolved, true);
    } finally { await Promise.all([host.client.close(), guest.client.close()]); }
  });
});
