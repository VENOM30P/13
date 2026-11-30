
const http = require("http");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");

const PORT = process.env.PORT || 3001;
const ROOT = path.join(__dirname, "../public");
const players = new Map();

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, "index.html");

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(500);
      return res.end("Erro ao abrir o jogo");
    }

    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8"
    });

    res.end(data);
  });
});

const wss = new WebSocket.Server({ server });

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcast(data, except) {
  for (const player of players.values()) {
    if (player.ws !== except) {
      send(player.ws, data);
    }
  }
}

wss.on("connection", ws => {
  const player = {
    ws,
    id: Math.random().toString(36).slice(2, 10),
    presence: {}
  };

  ws.on("message", raw => {
    let msg;

    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type === "join") {
      players.set(player.id, player);

      send(ws, {
        type: "welcome",
        id: player.id,
        players: [...players.values()]
          .filter(p => p !== player)
          .map(p => ({
            id: p.id,
            presence: p.presence
          }))
      });

      broadcast({
        type: "player-joined",
        id: player.id
      }, ws);
    }

    if (msg.type === "presence") {
      player.presence = msg.presence || {};

      broadcast({
        type: "presence",
        id: player.id,
        presence: player.presence
      }, ws);
    }
  });

  ws.on("close", () => {
    players.delete(player.id);

    broadcast({
      type: "player-left",
      id: player.id
    });
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Necrotério 13 online na porta ${PORT}`);
});

