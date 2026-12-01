"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const WebSocket = require("ws");

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = path.resolve(__dirname, "../public");
const PROTOCOL = "n13-room-v2";
const MAX_PLAYERS = 4;
const MAX_ROOMS = 128;
const MAX_CONNECTIONS = 256;
const MAX_ROOM_CODE = 16;
const MAX_PAYLOAD = 4096;
const RESUME_MS = 30_000;
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
const POSE_RATE = 75;
const FUSE_POINTS = [[14, 50], [158, 10], [42, 66], [46, 18], [142, 70]];
const DOOR_POINTS = { K: [26, 54], V: [146, 14], D: [86, 2] };
const LEVER_POINTS = [[134, 6], [30, 70], [118, 14]];
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
};

function randomId(bytes = 8) { return randomBytes(bytes).toString("hex"); }
function roomSeed(code) {
  let h = 2166136261;
  for (const ch of code) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function derivePuzzle(seed) {
  const r = rng32(seed), sequence = [0, 1, 2];
  for (let i = 2; i > 0; i--) { const j = (r() * (i + 1)) | 0; [sequence[i], sequence[j]] = [sequence[j], sequence[i]]; }
  const code = [(r() * 10) | 0, (r() * 10) | 0, (r() * 10) | 0, 1 + ((r() * 9) | 0)];
  const signalRng = rng32((seed ^ 0x13a71) >>> 0);
  const signal = Array.from({ length: 4 }, () => (signalRng() * 3) | 0);
  return { sequence, code: code.join(""), signal };
}
function finiteBetween(value, min, max) { return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max; }
function distance(a, point) { return Math.hypot(a.x - point[0], a.z - point[1]); }
function sanitizeRoomCode(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, MAX_ROOM_CODE) || "ala1";
}
function createRoom(code, now = Date.now()) {
  const seed = roomSeed(code);
  return {
    code, seed, puzzle: derivePuzzle(seed), players: new Map(), hostId: null, enemy: null,
    enemyAt: 0, leverProgress: 0, revision: 0,
    state: { fuseMask: 0, keyOpen: false, vaultOpen: false, exitOpen: false, signalSolved: false, completed: false },
    createdAt: now, lastActive: now,
  };
}

function createGameServer(options = {}) {
  const port = options.port ?? PORT, host = options.host ?? HOST;
  const root = path.resolve(options.root || ROOT);
  const allowlist = new Set(String(options.allowedOrigins ?? process.env.ALLOWED_ORIGINS ?? "").split(",").map((x) => x.trim()).filter(Boolean));
  const rooms = new Map(), sockets = new Set();

  function send(ws, message) {
    if (ws && ws.readyState === WebSocket.OPEN) { try { ws.send(JSON.stringify(message)); } catch {} }
  }
  function roomMembers(room, except = null) {
    return [...room.players.values()].filter((p) => p.ws && p.ws !== except && p.ws.readyState === WebSocket.OPEN);
  }
  function broadcast(room, message, except = null) { for (const p of roomMembers(room, except)) send(p.ws, message); }
  function roomView(room, except = null) { return roomMembers(room, except).map((p) => ({ id: p.id, pose: p.pose })); }
  function roomState(room) {
    return { revision: room.revision, fuseMask: room.state.fuseMask, keyOpen: room.state.keyOpen,
      vaultOpen: room.state.vaultOpen, exitOpen: room.state.exitOpen, signalSolved: room.state.signalSolved,
      completed: room.state.completed, hostId: room.hostId, seed: room.seed, enemy: room.enemy };
  }
  function publishState(room) { room.revision++; room.lastActive = Date.now(); broadcast(room, { type: "state", state: roomState(room) }); }
  function chooseHost(room) {
    const active = roomMembers(room).sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    const next = active[0]?.id || null;
    if (room.hostId !== next) { room.hostId = next; broadcast(room, { type: "host", id: next }); }
  }
  function reject(ws, code, message, close = false) {
    send(ws, { type: "error", code, message });
    if (close && ws.readyState === WebSocket.OPEN) ws.close(1008, code.slice(0, 120));
  }
  function originAllowed(req) {
    const origin = req.headers.origin;
    if (typeof origin !== "string" || origin.length > 512) return false;
    if (allowlist.has(origin)) return true;
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  }
  function expireRooms(now = Date.now()) {
    for (const [code, room] of rooms) {
      for (const [id, p] of room.players) if (!p.ws && p.resumeUntil <= now) room.players.delete(id);
      const live = roomMembers(room).length > 0;
      if (!live && now - room.lastActive > ROOM_TTL_MS) rooms.delete(code);
      else if (!live) room.hostId = null;
    }
  }

  const server = http.createServer((req, res) => {
    const u = new URL(req.url || "/", "http://localhost");
    if (u.pathname === "/health") {
      const players = [...rooms.values()].reduce((n, room) => n + roomMembers(room).length, 0);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
      res.end(JSON.stringify({ ok: true, protocol: PROTOCOL, rooms: rooms.size, players, maxPlayers: MAX_PLAYERS }));
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" }); res.end("Método não permitido"); return;
    }
    let decoded;
    try { decoded = decodeURIComponent(u.pathname); } catch { res.writeHead(400); res.end("Caminho inválido"); return; }
    const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
    const file = path.resolve(root, relative);
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); res.end("Acesso negado"); return; }
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" }); res.end("Arquivo não encontrado"); return; }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
        "Content-Length": stat.size, "Cache-Control": path.extname(file) === ".html" ? "no-cache" : "public, max-age=300",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
      });
      if (req.method === "HEAD") res.end(); else fs.createReadStream(file).pipe(res);
    });
  });

  const wss = new WebSocket.Server({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false, clientTracking: true });
  server.on("upgrade", (req, socket, head) => {
    let pathname = "";
    try { pathname = new URL(req.url || "/", "http://localhost").pathname; } catch {}
    if (pathname !== "/ws" || !originAllowed(req) || wss.clients.size >= MAX_CONNECTIONS) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"); socket.destroy(); return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });

  wss.on("connection", (ws) => {
    const client = { ws, player: null, tokens: POSE_RATE, tokenAt: Date.now(), strikes: 0, alive: true };
    sockets.add(client);
    ws.on("pong", () => { client.alive = true; });
    ws.on("message", (buffer) => {
      if (buffer.length > MAX_PAYLOAD) return reject(ws, "message-too-large", "A mensagem excede o limite.", true);
      const now = Date.now();
      client.tokens = Math.min(POSE_RATE, client.tokens + ((now - client.tokenAt) / 1000) * POSE_RATE); client.tokenAt = now;
      if (client.tokens < 1) { if (++client.strikes >= 3) reject(ws, "rate-limited", "Muitas mensagens; conexão encerrada.", true); return; }
      client.tokens--;
      let msg;
      try { msg = JSON.parse(buffer.toString("utf8")); } catch { return reject(ws, "invalid-json", "Mensagem inválida."); }
      if (!msg || typeof msg !== "object" || Array.isArray(msg) || typeof msg.type !== "string") return reject(ws, "invalid-message", "Formato de mensagem inválido.");
      if (!client.player) { if (msg.type !== "join") return reject(ws, "join-required", "Entre em uma sala primeiro.", true); joinRoom(client, msg); return; }
      if (msg.type === "pose") handlePose(client, msg);
      else if (msg.type === "action") handleAction(client, msg);
      else if (msg.type === "enemy") handleEnemy(client, msg);
      else if (msg.type === "ping") send(ws, { type: "pong", nonce: String(msg.nonce || "").slice(0, 40), serverTime: Date.now() });
      else if (msg.type === "leave") ws.close(1000, "leave");
      else reject(ws, "unknown-message", "Tipo de mensagem desconhecido.");
    });
    ws.on("close", () => {
      sockets.delete(client);
      const player = client.player;
      if (!player || player.ws !== ws) return;
      player.ws = null; player.resumeUntil = Date.now() + RESUME_MS;
      const room = rooms.get(player.roomCode);
      if (!room) return;
      room.lastActive = Date.now(); broadcast(room, { type: "player-left", id: player.id, reconnectable: true }); chooseHost(room);
    });
    ws.on("error", () => {});
  });

  function joinRoom(client, msg) {
    const ws = client.ws;
    if (msg.build !== PROTOCOL) return reject(ws, "build-mismatch", "Versão incompatível do jogo. Atualize a página.", true);
    const code = sanitizeRoomCode(msg.room);
    let room = rooms.get(code);
    if (!room) {
      expireRooms();
      if (rooms.size >= MAX_ROOMS) return reject(ws, "server-full", "O servidor está cheio de salas. Tente novamente mais tarde.", true);
      room = createRoom(code); rooms.set(code, room);
    }
    let player = null;
    if (typeof msg.token === "string" && /^[a-f0-9]{48}$/.test(msg.token))
      player = [...room.players.values()].find((p) => p.token === msg.token && (!p.ws || p.resumeUntil > Date.now())) || null;
    const wasDisconnected = !player?.ws || player.ws.readyState >= WebSocket.CLOSING;
    if (player?.ws && player.ws !== ws) player.ws.close(4001, "seat-replaced");
    if (!player) {
      const reserved = [...room.players.values()].filter((p) => p.ws || p.resumeUntil > Date.now()).length;
      if (reserved >= MAX_PLAYERS) return reject(ws, "room-full", "Esta sala já tem quatro sobreviventes.", true);
      player = { id: randomId(8), token: randomId(24), roomCode: code, ws: null,
        pose: { x: 86, z: 94, yaw: 0, flash: true, hidden: false, noise: 0, dead: false, height: 0, seq: 0 },
        seq: -1, joinedAt: Date.now(), lastPoseAt: Date.now(), lastShotAt: 0, lastRepelAt: 0, resumeUntil: 0 };
      room.players.set(player.id, player);
    }
    player.ws = ws; player.resumeUntil = 0; player.lastPoseAt = Date.now(); client.player = player;
    chooseHost(room); room.lastActive = Date.now();
    send(ws, { type: "welcome", id: player.id, token: player.token, room: code, build: PROTOCOL,
      resumed: wasDisconnected && player.seq >= 0, hostId: room.hostId, seed: room.seed,
      revision: room.revision, state: roomState(room), players: roomView(room, ws) });
    broadcast(room, { type: wasDisconnected ? "player-returned" : "player-joined", id: player.id, pose: player.pose }, ws);
    broadcast(room, { type: "roster", players: roomView(room) });
  }

  function handlePose(client, msg) {
    const player = client.player, room = rooms.get(player.roomCode), v = msg.pose;
    if (!room || !v || typeof v !== "object" || Array.isArray(v)) return reject(client.ws, "invalid-pose", "Posição inválida.");
    if (!Number.isSafeInteger(v.seq) || v.seq <= player.seq) return;
    if (!finiteBetween(v.x, 0, 172) || !finiteBetween(v.z, 0, 100) || !finiteBetween(v.yaw, -1000, 1000) || !finiteBetween(v.height, -8, 5) || !finiteBetween(v.noise, 0, 1)) {
      player.strikes = (player.strikes || 0) + 1; if (player.strikes >= 4) reject(client.ws, "invalid-pose", "Posição fora dos limites.", true); return;
    }
    const now = Date.now(), elapsed = Math.max(0.05, Math.min(1, (now - player.lastPoseAt) / 1000));
    if (Math.hypot(v.x - player.pose.x, v.z - player.pose.z) > 10 * elapsed + 1.4) {
      send(client.ws, { type: "pose-correct", pose: player.pose, reason: "speed-limit" }); return;
    }
    player.seq = v.seq; player.lastPoseAt = now;
    player.pose = { x: Math.round(v.x * 100) / 100, z: Math.round(v.z * 100) / 100,
      yaw: Math.atan2(Math.sin(v.yaw), Math.cos(v.yaw)), flash: v.flash === true,
      hidden: v.hidden === true, noise: Math.round(v.noise * 10) / 10,
      height: Math.round(v.height * 100) / 100, dead: player.pose.dead || v.dead === true, seq: v.seq };
    room.lastActive = now; broadcast(room, { type: "pose", id: player.id, pose: player.pose }, client.ws);
    if (player.pose.dead) broadcast(room, { type: "player-downed", id: player.id }, client.ws);
  }

  function near(player, point, radius) { return distance(player.pose, point) <= radius; }
  function handleAction(client, msg) {
    const player = client.player, room = rooms.get(player.roomCode), action = msg.action;
    if (!room || !action || typeof action !== "object" || Array.isArray(action) || typeof action.kind !== "string") return reject(client.ws, "invalid-action", "Ação inválida.");
    const { kind } = action;
    if (kind === "fuse") {
      const i = action.index;
      if (!Number.isInteger(i) || i < 0 || i >= FUSE_POINTS.length) return reject(client.ws, "invalid-action", "Fusível inválido.");
      const bit = 1 << i;
      if (room.state.fuseMask & bit) return send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind });
      if (!near(player, FUSE_POINTS[i], 3.25)) return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "too-far" });
      room.state.fuseMask |= bit; send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind });
      publishState(room); broadcast(room, { type: "event", event: "fuse", playerId: player.id, index: i }); return;
    }
    if (kind === "key-door") {
      if (!near(player, DOOR_POINTS.K, 5.2) || String(action.code || "") !== room.puzzle.code) return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "locked" });
      room.state.keyOpen = true; send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind }); publishState(room); return;
    }
    if (kind === "lever") {
      const i = action.index;
      if (!Number.isInteger(i) || i < 0 || i >= LEVER_POINTS.length || !near(player, LEVER_POINTS[i], 3.2)) return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "too-far" });
      if (i === room.puzzle.sequence[room.leverProgress]) room.leverProgress++;
      else room.leverProgress = i === room.puzzle.sequence[0] ? 1 : 0;
      const solved = room.leverProgress >= room.puzzle.sequence.length;
      if (solved) { room.state.vaultOpen = true; room.leverProgress = 0; }
      send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind, solved, progress: room.leverProgress });
      broadcast(room, { type: "lever", playerId: player.id, index: i, solved }); if (solved) publishState(room); return;
    }
    if (kind === "vault-door") {
      if (!room.state.vaultOpen || !near(player, DOOR_POINTS.V, 5.2)) return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "locked" });
      send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind }); return;
    }
    if (kind === "exit") {
      if (room.state.fuseMask !== 31 || !near(player, DOOR_POINTS.D, 5.2)) return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "objective-incomplete" });
      room.state.exitOpen = true; room.state.completed = true; send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind });
      publishState(room); broadcast(room, { type: "event", event: "escape", playerId: player.id }); return;
    }
    if (kind === "signal-solved") {
      if (!near(player, [86, 89.3], 8) || String(action.pattern || "") !== room.puzzle.signal.join(""))
        return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "incorrect-or-too-far" });
      if (!room.state.signalSolved) { room.state.signalSolved = true; publishState(room); }
      send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind }); return;
    }
    if (kind === "shot" || kind === "gunshot" || kind === "repel") {
      const now = Date.now(), isHost = player.id === room.hostId;
      const isRepel = kind === "repel";
      const cooldown = isRepel ? 1400 : 350;
      const lastAt = isRepel ? player.lastRepelAt : player.lastShotAt;
      const radius = isRepel ? 15 : kind === "shot" ? 32 : 40;
      if (isHost || !room.enemy || !near(player, [room.enemy.x, room.enemy.z], radius) || now - lastAt < cooldown)
        return send(client.ws, { type: "action-ack", id: action.id, accepted: false, kind, reason: "invalid-or-rate-limited" });
      if (isRepel) player.lastRepelAt = now; else player.lastShotAt = now;
      send(client.ws, { type: "action-ack", id: action.id, accepted: true, kind });
      broadcast(room, { type: "event", event: kind, playerId: player.id }); return;
    }
    if (kind === "scare") {
      if (room.hostId !== player.id || !["shadow", "rush", "whisper", "blackout"].includes(action.variant)) return reject(client.ws, "forbidden-action", "Evento inválido.");
      broadcast(room, { type: "scare", variant: action.variant, seed: Number(action.seed) >>> 0 }, client.ws); return;
    }
    reject(client.ws, "unknown-action", "Ação desconhecida.");
  }

  function handleEnemy(client, msg) {
    const player = client.player, room = rooms.get(player.roomCode);
    if (!room || player.id !== room.hostId) return reject(client.ws, "not-host", "Somente o anfitrião sincroniza a criatura.");
    const e = msg.enemy;
    if (!e || typeof e !== "object" || !finiteBetween(e.x, 0, 172) || !finiteBetween(e.z, 0, 100) || !finiteBetween(e.yaw, -1000, 1000) || !Number.isInteger(e.state) || e.state < 0 || e.state > 5 || !Number.isInteger(e.health) || e.health < 0 || e.health > 3 || !Number.isSafeInteger(e.seq) || (room.enemy && e.seq <= room.enemy.seq)) return reject(client.ws, "invalid-enemy", "Estado da criatura inválido.");
    const now = Date.now();
    if (room.enemy) {
      const elapsed = Math.max(0.05, Math.min(1, (now - room.enemyAt) / 1000));
      if (Math.hypot(e.x - room.enemy.x, e.z - room.enemy.z) > 12 * elapsed + 2) return;
    }
    let caughtId = null;
    if (typeof e.caughtId === "string" && room.players.has(e.caughtId)) {
      const caught = room.players.get(e.caughtId);
      if (caught && !caught.pose.dead && Math.hypot(caught.pose.x - e.x, caught.pose.z - e.z) <= 2.7) {
        caughtId = e.caughtId; caught.pose = { ...caught.pose, dead: true };
      }
    }
    room.enemy = { x: Math.round(e.x * 10) / 10, z: Math.round(e.z * 10) / 10,
      yaw: Math.atan2(Math.sin(e.yaw), Math.cos(e.yaw)), state: e.state, health: e.health, seq: e.seq, caughtId };
    room.enemyAt = now; broadcast(room, { type: "enemy", enemy: room.enemy }, client.ws);
  }

  const heartbeat = setInterval(() => {
    const now = Date.now(); expireRooms(now);
    for (const client of sockets) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (!client.alive) { client.ws.terminate(); continue; }
      client.alive = false; client.ws.ping();
    }
  }, 25_000);
  heartbeat.unref?.();

  return {
    server, wss, rooms,
    async listen() {
      if (server.listening) return server.address();
      await new Promise((resolve, reject) => {
        const onError = (err) => { server.off("listening", onListening); reject(err); };
        const onListening = () => { server.off("error", onError); resolve(); };
        server.once("error", onError); server.once("listening", onListening); server.listen(port, host);
      });
      return server.address();
    },
    async close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.close(1001, "server-shutdown");
      await new Promise((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve()); setTimeout(resolve, 1500).unref?.();
      });
    },
  };
}

if (require.main === module) {
  const app = createGameServer();
  app.listen().then((address) => console.log(`Necrotério 13 — servidor ${PROTOCOL} em http://${address.address}:${address.port}`))
    .catch((error) => { console.error("Não foi possível iniciar o servidor:", error.message); process.exitCode = 1; });
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await app.close(); process.exit(0); });
}

module.exports = { createGameServer, PROTOCOL, MAX_PLAYERS, derivePuzzle, roomSeed };
