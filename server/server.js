const http = require("http");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");

const PORT = process.env.PORT || 3001;
const ROOT = path.join(__dirname, "../public");
const rooms = new Map();

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, "index.html");
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Erro ao abrir o jogo");
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(data);
  });
});

const wss = new WebSocket.Server({ server });

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(room, data, except) {
  for (const player of room.players.values()) {
    if (player.ws !== except) send(player.ws, data);
  }
}

wss.on("connection", ws => {
  const player = {
    ws,
    id: require("crypto").randomBytes(5).toString("hex"),
    roomCode: null,
    presence: {}
  };

  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === "join") {
      const code = String(msg.room || "ala1").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "ala1";
      if (player.roomCode) return;
      let room = rooms.get(code);
      if (!room) {
        room = { players: new Map() };
        rooms.set(code, room);
      }
      player.roomCode = code;
      room.players.set(player.id, player);
      send(ws, {
        type: "welcome",
        id: player.id,
        players: [...room.players.values()]
          .filter(p => p !== player)
          .map(p => ({ id: p.id, presence: p.presence }))
      });
      broadcast(room, { type: "player-joined", id: player.id }, ws);
      return;
    }

    if (msg.type === "presence" && player.roomCode) {
      const room = rooms.get(player.roomCode);
      if (!room) return;
      player.presence = msg.presence && typeof msg.presence === "object" ? msg.presence : {};
      broadcast(room, { type: "presence", id: player.id, presence: player.presence }, ws);
    }
  });

  ws.on("close", () => {
    if (!player.roomCode) return;
    const room = rooms.get(player.roomCode);
    if (!room) return;
    room.players.delete(player.id);
    broadcast(room, { type: "player-left", id: player.id });
    if (room.players.size === 0) rooms.delete(player.roomCode);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Necrotério 13 online na porta ${PORT}`);
});
