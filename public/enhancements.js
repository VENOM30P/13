"use strict";

(() => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const n13ToneNames = ["VERDE", "ÂMBAR", "RUBI"];
  const n13ToneColors = [0x74d59b, 0xe4bd62, 0xe46d70];
  const n13ToneFreqs = [392, 523, 659];
  const n13CoopProtocol = "n13-room-v2";
  const n13MaxPlayers = 4;
  let n13RoomClient = null;
  let n13RoomCode = "";
  let n13RoomStarted = false;
  let n13RoomPaused = false;
  let n13RoomFatal = false;
  let n13RoomState = null;
  let n13LastRevision = -1;
  let n13PoseSeq = 0;
  let n13EnemySeq = 0;
  let n13LastKillSeq = 0;
  let n13EnemyState = null;
  let n13SentAt = 0;
  let n13EnemySentAt = 0;
  let n13PingAt = 0;
  let n13RoomPlayers = new Map();
  let n13ReconnectTimer = 0;
  let n13SignalOpen = false;
  let n13SignalSolved = false;
  let n13SignalPattern = [0, 2, 1, 0];
  let n13SignalIndex = 0;
  let n13SignalPlayback = false;
  let n13SignalTimer = 0;
  let n13ParkourReward = false;
  let n13ParkourProgress = -1;
  let n13ParkourCheckpoint = { x: 85.5, z: 94, y: 0 };
  let n13FallCooldown = 0;
  let n13ScareTimer = 28;
  let n13ScareCooldown = 0;
  let n13ScareCount = 0;
  let n13Ghost = null;
  let n13GhostT = 0;
  let n13GhostLife = 1;
  let n13GhostBaseScale = 1;
  let n13CameraKick = 0;
  let n13BlackoutT = 0;
  let n13OldFlicker = 0;
  let n13MonsterBlend = 0;
  let n13MonsterLunge = 0;
  let n13RemoteAnimationTime = 0;
  let n13RunClock = 0;
  let n13LastStateName = "patrol";
  let n13LastFootstep = 0;

  const n13RemoteStates = new Map();
  const n13WorldActions = { fuse: "fuse", key: "key-door", lever: "lever", vault: "vault-door", exit: "exit" };
  const n13RoomStatus = $("cs");
  const n13CoopHud = $("coopHud");
  const n13SignalPanel = $("signalPanel");
  const n13SignalSequence = $("signalSequence");
  const n13SignalStatus = $("signalStatus");
  const n13ScareOverlay = $("scareOverlay");
  const n13SignalButtons = [...document.querySelectorAll(".signal-key")];

  function n13Send(packet) {
    if (!n13RoomClient || !n13RoomClient.connected || n13RoomClient.socket.readyState !== WebSocket.OPEN) return false;
    try {
      n13RoomClient.socket.send(JSON.stringify(packet));
      return true;
    } catch {
      return false;
    }
  }

  function n13Action(kind, data = {}) {
    if (!coop || !n13RoomClient?.connected) return;
    n13Send({ type: "action", action: { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, kind, ...data } });
  }

  function n13ApplyRoomState(state) {
    if (!state || !coop || state.revision < n13LastRevision) return;
    n13LastRevision = state.revision;
    n13RoomState = state;
    const mask = (state.fuseMask | 0) | (state.keyOpen ? 32 : 0) | (state.vaultOpen ? 64 : 0);
    myMask = mask;
    have = 0;
    fuses.forEach((f, i) => {
      f.got = (state.fuseMask & (1 << i)) !== 0 ? 1 : 0;
      f.m.visible = !f.got;
      have += f.got;
    });
    if (state.keyOpen && !DK.open) openDoor(DK, true);
    if (state.vaultOpen && !DV.open) openDoor(DV, true);
    if (state.fuseMask === 31) {
      doorM.emissive.setHex(0x0a4020);
      dl.color.setHex(0x30ff80);
    }
    if (state.enemy) n13EnemyState = state.enemy;
    if (state.signalSolved) n13CompleteSignal(false);
    if (state.completed && running) n13LegacyEnd(true);
  }

  function n13PutRemote(id, pose) {
    if (!id || id === myPeer || !pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return;
    n13RemoteStates.set(id, pose);
    let a = remotes[id];
    if (!a) {
      a = remotes[id] = mkAvatar(id);
      a.g.position.set(pose.x, pose.height || 0, pose.z);
      a.tx = pose.x;
      a.tz = pose.z;
      a.ty = pose.yaw || 0;
      a.lastSeq = pose.seq || 0;
    }
    if ((pose.seq || 0) < (a.lastSeq || 0)) return;
    a.lastSeq = pose.seq || 0;
    a.tx = pose.x;
    a.tz = pose.z;
    a.ty = pose.yaw || 0;
    a.height = pose.height || 0;
    a.fl = !!pose.flash;
    a.hid = !!pose.hidden;
    a.nz = pose.noise || 0;
    a.dead = !!pose.dead;
  }

  function n13RemoveRemote(id) {
    n13RemoteStates.delete(id);
    if (remotes[id]) {
      scene.remove(remotes[id].g);
      remotes[id].g.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material?.dispose?.();
        }
      });
      delete remotes[id];
    }
    n13UpdateTeamHud();
  }

  function n13UpdateTeamHud() {
    if (!n13CoopHud) return;
    n13CoopHud.classList.toggle("active", coop && !!n13RoomCode);
    $("roomLabel").textContent = coop ? `SALA ${n13RoomCode.toUpperCase()}${AUTH ? " · ANFITRIÃO" : ""}` : "SALA —";
    const active = n13RoomClient?.connected ? [...n13RoomPlayers.keys()].filter((id) => id !== myPeer).length + 1 : 1;
    $("teamList").textContent = `${Math.min(active, n13MaxPlayers)}/${n13MaxPlayers} ${n13RoomClient?.connected ? "· ONLINE" : "· RECONECTANDO"}`;
  }

  function n13HandleRoomMessage(msg, socket) {
    if (!msg || typeof msg !== "object" || socket !== n13RoomClient?.socket) return;
    if (msg.type === "welcome") {
      n13RoomClient.connected = true;
      n13RoomClient.retryCount = 0;
      n13RoomClient.id = msg.id;
      n13RoomClient.token = msg.token;
      n13RoomCode = msg.room;
      myPeer = msg.id;
      roomCode = msg.room.toUpperCase();
      hostPeer = msg.hostId;
      AUTH = msg.hostId === msg.id;
      coop = true;
      try { sessionStorage.setItem(`n13-room-${msg.room}`, msg.token); } catch {}
      n13RoomPlayers.clear();
      for (const entry of msg.players || []) {
        n13RoomPlayers.set(entry.id, entry.pose);
        n13PutRemote(entry.id, entry.pose);
      }
      n13RoomState = msg.state || null;
      n13EnemyState = msg.state?.enemy || null;
      n13UpdateTeamHud();
      if (!n13RoomStarted) {
        n13RoomStarted = true;
        n13RoomPaused = false;
        start();
        n13ApplyRoomState(msg.state);
        note(`Ala ${n13RoomCode.toUpperCase()} conectada. Você é ${AUTH ? "o anfitrião" : "um sobrevivente"}.`);
      } else {
        n13RoomPaused = false;
        n13RoomFatal = false;
        n13ApplyRoomState(msg.state);
        if (n13EnemyState) {
          m.x = n13EnemyState.x;
          m.z = n13EnemyState.z;
          st = ST[n13EnemyState.state] || "patrol";
          mhp = n13EnemyState.health;
          mon.rotation.y = n13EnemyState.yaw;
        }
        note("Conexão recuperada. Seu progresso cooperativo foi sincronizado.");
      }
      n13RoomStatus.textContent = `Sala ${roomCode} · ${AUTH ? "anfitrião" : "conectado"} · 2–4 sobreviventes`;
      return;
    }
    if (msg.type === "error") {
      n13RoomStatus.textContent = msg.message || "Falha na sala.";
      if (["room-full", "server-full", "build-mismatch", "forbidden-action"].includes(msg.code)) n13RoomFatal = true;
      if (msg.code === "room-full" || msg.code === "server-full" || msg.code === "build-mismatch") {
        n13RoomClient.retryCount = 99;
        n13RoomClient.manual = true;
      }
      return;
    }
    if (msg.type === "host") {
      hostPeer = msg.id;
      AUTH = hostPeer === myPeer;
      n13UpdateTeamHud();
      if (AUTH && n13EnemyState) {
        m.x = n13EnemyState.x;
        m.z = n13EnemyState.z;
        st = ST[n13EnemyState.state] || "patrol";
        mhp = n13EnemyState.health;
      }
      return;
    }
    if (msg.type === "state") {
      n13ApplyRoomState(msg.state);
      return;
    }
    if (msg.type === "pose") {
      n13RoomPlayers.set(msg.id, msg.pose);
      n13PutRemote(msg.id, msg.pose);
      return;
    }
    if (msg.type === "roster") {
      const live = new Map((msg.players || []).map((p) => [p.id, p.pose]));
      n13RoomPlayers = live;
      for (const [id, pose] of live) n13PutRemote(id, pose);
      for (const id of Object.keys(remotes)) if (!live.has(id)) n13RemoveRemote(id);
      n13UpdateTeamHud();
      return;
    }
    if (msg.type === "player-joined" || msg.type === "player-returned") {
      if (msg.id !== myPeer && msg.pose) n13PutRemote(msg.id, msg.pose);
      n13UpdateTeamHud();
      return;
    }
    if (msg.type === "player-left") {
      n13RoomPlayers.delete(msg.id);
      n13RemoveRemote(msg.id);
      note("Um sobrevivente perdeu a conexão. A vaga pode ser recuperada por 30 segundos.");
      return;
    }
    if (msg.type === "pose-correct") {
      if (msg.pose && Number.isFinite(msg.pose.x) && Number.isFinite(msg.pose.z)) {
        const error = Math.hypot(msg.pose.x - p.x, msg.pose.z - p.z);
        if (error > 3) {
          p.x = msg.pose.x;
          p.z = msg.pose.z;
          jumpY = msg.pose.height || 0;
          jumpV = 0;
        }
      }
      return;
    }
    if (msg.type === "enemy") {
      n13EnemyState = msg.enemy;
      if (msg.enemy?.caughtId === myPeer && running && !dead) end(false);
      return;
    }
    if (msg.type === "event") {
      if (msg.event === "shot" && AUTH && st !== "banished" && st !== "flee") hurt();
      else if (msg.event === "repel" && AUTH && st !== "banished") setSt("flee", 6);
      else if (msg.event === "gunshot" && AUTH && st !== "chase" && st !== "flee" && st !== "banished") {
        const shooter = remotes[msg.playerId];
        if (shooter) { tgt = cc(shooter.tx, shooter.tz); setSt("investigate", 5); }
      }
      else if (msg.event === "escape" && running) end(true);
      else if (msg.event === "fuse" && msg.playerId !== myPeer) note(`Um companheiro recuperou o fusível ${msg.index + 1}.`);
      return;
    }
    if (msg.type === "lever") {
      if (msg.solved) note("O cofre cedeu. O barulho alcançou o saguão.");
      return;
    }
    if (msg.type === "scare") {
      n13TriggerScare(msg.variant, msg.seed, false);
      return;
    }
    if (msg.type === "player-downed" && msg.id !== myPeer) {
      const teammate = remotes[msg.id];
      if (teammate) teammate.dead = true;
      return;
    }
    if (msg.type === "pong") {
      n13RoomClient.lastPong = performance.now();
    }
  }

  function n13ConnectSocket(reconnect = false) {
    if (!n13RoomClient || n13RoomClient.manual) return;
    const client = n13RoomClient;
    const configuredSocket = String(window.N13_WS_URL || "").trim();
    const socketUrl = configuredSocket
      ? `${configuredSocket.replace(/\/$/, "")}${configuredSocket.endsWith("/ws") ? "" : "/ws"}`
      : `${location.protocol === "https:" ? "wss://" : "ws://"}${location.host}/ws`;
    const socket = new WebSocket(socketUrl);
    client.socket = socket;
    client.connected = false;
    n13RoomStatus.textContent = reconnect ? "Reconectando à ala…" : "Conectando ao servidor…";
    socket.addEventListener("open", () => {
      if (socket !== client.socket) return;
      let token = client.token;
      if (!token) {
        try { token = sessionStorage.getItem(`n13-room-${client.room}`) || ""; } catch {}
      }
      socket.send(JSON.stringify({ type: "join", room: client.room, build: n13CoopProtocol, token }));
    });
    socket.addEventListener("message", (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      n13HandleRoomMessage(msg, socket);
    });
    socket.addEventListener("error", () => {
      if (socket === client.socket) n13RoomStatus.textContent = "Sem resposta do servidor. Tentando reconectar…";
    });
    socket.addEventListener("close", () => {
      if (socket !== client.socket || client.manual) return;
      client.connected = false;
      n13RoomPaused = true;
      keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.ShiftLeft = 0;
      joy.x = joy.y = 0;
      AUTH = false;
      n13RoomStatus.textContent = "Conexão interrompida · recuperando a sala…";
      n13UpdateTeamHud();
      if (client.retryCount >= 6 || n13RoomFatal) {
        n13RoomStatus.textContent = "Não foi possível recuperar esta sala. Verifique o servidor e tente entrar novamente.";
        return;
      }
      const delay = Math.min(8000, 700 * 2 ** client.retryCount) + Math.random() * 250;
      client.retryCount++;
      clearTimeout(n13ReconnectTimer);
      n13ReconnectTimer = setTimeout(() => n13ConnectSocket(true), delay);
    });
  }

  function n13StartCoop() {
    try { initAudio(); if (ac?.state === "suspended") ac.resume(); } catch {}
    const queryRoom = new URLSearchParams(location.search).get("sala") || "";
    const code = ($("rc").value || queryRoom || "ala1").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "ala1";
    if (n13RoomClient) n13RoomClient.leave();
    n13RoomCode = code;
    n13RoomStarted = false;
    n13RoomPaused = false;
    n13RoomFatal = false;
    n13LastRevision = -1;
    n13RoomPlayers.clear();
    clearRemotes();
    n13RoomClient = {
      room: code, socket: null, connected: false, retryCount: 0, manual: false, token: "", lastPong: 0,
      send(packet) { return n13Send(packet); },
      leave() {
        this.manual = true;
        this.connected = false;
        clearTimeout(n13ReconnectTimer);
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
          try { this.socket.send(JSON.stringify({ type: "leave" })); } catch {}
          this.socket.close(1000, "leave-room");
        }
      },
      peers() { return [...n13RoomPlayers.entries()].map(([peer, pose]) => ({ peer, pose })); },
    };
    mp = n13RoomClient;
    coop = true;
    n13ConnectSocket(false);
  }

  function n13NetTick(dt) {
    if (!coop || !n13RoomClient) return;
    const client = n13RoomClient;
    n13SentAt -= dt;
    if (client.connected && n13SentAt <= 0) {
      n13SentAt = 0.033;
      n13Send({ type: "pose", pose: {
        seq: ++n13PoseSeq, x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +yaw.toFixed(3),
        height: +jumpY.toFixed(2), flash: !!flash, hidden: !!hidden, noise: +noiseL.toFixed(1), dead: !!dead,
      } });
    }
    n13PingAt -= dt;
    if (client.connected && n13PingAt <= 0) {
      n13PingAt = 1;
      n13Send({ type: "ping", nonce: `${Date.now()}` });
    }
    if (client.connected && AUTH) {
      n13EnemySentAt -= dt;
      if (n13EnemySentAt <= 0) {
        n13EnemySentAt = 0.033;
        const caughtId = klN > n13LastKillSeq ? klId : null;
        if (caughtId) n13LastKillSeq = klN;
        n13Send({ type: "enemy", enemy: {
          seq: ++n13EnemySeq, x: +m.x.toFixed(1), z: +m.z.toFixed(1), yaw: +mon.rotation.y.toFixed(2),
          state: Math.max(0, ST.indexOf(st)), health: Math.max(0, Math.min(3, mhp)), caughtId,
        } });
      }
    } else if (n13EnemyState && !AUTH) {
      const target = n13EnemyState;
      const k = 1 - Math.exp(-dt / 0.09);
      m.x += (target.x - m.x) * k;
      m.z += (target.z - m.z) * k;
      mon.position.set(m.x, 0, m.z);
      mon.rotation.y += Math.atan2(Math.sin(target.yaw - mon.rotation.y), Math.cos(target.yaw - mon.rotation.y)) * k;
      st = ST[target.state] || "patrol";
      mhp = target.health;
      mon.visible = st !== "banished";
    }
    for (const [id, pose] of n13RoomPlayers) if (id !== myPeer) n13PutRemote(id, pose);
    for (const id of Object.keys(remotes)) if (!n13RoomPlayers.has(id)) n13RemoveRemote(id);
    n13UpdateTeamHud();
    if (dead && running && Object.values(remotes).every((avatar) => avatar.dead)) {
      n13RoomClient.leave();
      coop = false;
      n13LegacyEnd(false);
    }
  }

  function n13BuildMonsterDetails() {
    const scar = new T.MeshStandardMaterial({ color: 0x351d20, roughness: 0.38, metalness: 0.04 });
    const wet = new T.MeshPhongMaterial({ color: 0x4d1519, specular: 0x554448, shininess: 55 });
    const oldBone = bone;
    const add = (geometry, material, x, y, z, parent = body) => {
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    // A second, uneven shoulder mass breaks the human silhouette; exposed cartilage and torn hide catch the lantern.
    add(new T.SphereGeometry(0.23, 12, 8), sk, -0.31, 0.82, -0.015).scale.set(1.08, 0.72, 0.9);
    add(new T.SphereGeometry(0.19, 12, 8), sk, 0.29, 0.9, 0.01).scale.set(0.85, 1.15, 0.75);
    add(new T.TorusGeometry(0.2, 0.025, 6, 16, Math.PI * 1.32), oldBone, 0.02, 0.72, 0.14).rotation.z = -0.35;
    add(new T.SphereGeometry(0.1, 10, 8), wet, -0.04, 0.58, 0.2).scale.set(1.15, 0.7, 0.35);
    // Vertebrae protrude along the back, while long asymmetrical horns crown the patient’s skull.
    for (let i = 0; i < 8; i++) {
      const y = 0.12 + i * 0.11;
      const bead = add(new T.SphereGeometry(0.055 - i * 0.002, 7, 6), oldBone, (i % 2 ? 0.025 : -0.025), y, -0.18);
      bead.scale.set(0.9, 1.25, 0.75);
      const spine = add(new T.ConeGeometry(0.035, 0.16 + (i % 3) * 0.035, 5), scar, i % 2 ? 0.045 : -0.045, y + 0.035, -0.25);
      spine.rotation.x = Math.PI / 2;
      spine.rotation.z = i % 2 ? 0.18 : -0.18;
    }
    const hornL = add(new T.ConeGeometry(0.065, 0.45, 7), oldBone, -0.12, 0.34, -0.01, head);
    hornL.rotation.z = 0.32;
    hornL.rotation.x = -0.18;
    const hornR = add(new T.ConeGeometry(0.045, 0.28, 6), scar, 0.12, 0.32, -0.02, head);
    hornR.rotation.z = -0.52;
    hornR.rotation.x = 0.13;
    for (const side of [-1, 1]) {
      const cheek = add(new T.ConeGeometry(0.045, 0.19, 5), oldBone, side * 0.12, -0.01, 0.095, head);
      cheek.rotation.z = side * 0.8;
      const eyeSocket = add(new T.TorusGeometry(0.043, 0.012, 5, 12), scar, side * 0.066, 0.122, 0.17, head);
      eyeSocket.scale.set(1.1, 0.7, 1);
    }
    // Rope-like tendons on the forearms and a second row of hooked claws create a more predatory silhouette.
    for (let side = 0; side < arms.length; side++) {
      const arm = arms[side];
      for (let i = 0; i < 3; i++) {
        const tendon = add(new T.CylinderGeometry(0.009, 0.015, 0.68, 5), wet, (i - 1) * 0.055, -0.43, 0.035, arm);
        tendon.rotation.z = (i - 1) * 0.11;
      }
      const hook = add(new T.ConeGeometry(0.022, 0.24, 5), oldBone, side ? 0.08 : -0.08, -1.0, 0.025, arm);
      hook.rotation.x = Math.PI;
      hook.rotation.z = side ? -0.18 : 0.18;
    }
    const ribWire = new T.CatmullRomCurve3([
      new T.Vector3(-0.18, 0.52, 0.16), new T.Vector3(-0.11, 0.47, 0.24),
      new T.Vector3(0.03, 0.42, 0.25), new T.Vector3(0.16, 0.48, 0.17),
    ]);
    add(new T.TubeGeometry(ribWire, 20, 0.012, 5, false), scar, 0, 0, 0);
    const scarWire = new T.CatmullRomCurve3([
      new T.Vector3(-0.08, 0.86, 0.13), new T.Vector3(-0.03, 0.72, 0.19),
      new T.Vector3(0.02, 0.59, 0.2), new T.Vector3(0.08, 0.49, 0.14),
    ]);
    add(new T.TubeGeometry(scarWire, 18, 0.012, 5, false), wet, 0, 0, 0);
    // A broken patient tag swings from the chest; it is cosmetic and never affects hit detection.
    const tag = new T.Group();
    tag.position.set(0.12, 0.46, 0.23);
    tag.rotation.z = -0.12;
    body.add(tag);
    const plate = new T.Mesh(new T.BoxGeometry(0.12, 0.17, 0.018), new T.MeshStandardMaterial({ color: 0x9b927d, metalness: 0.58, roughness: 0.48 }));
    plate.castShadow = true;
    tag.add(plate);
    const tagMark = new T.Mesh(new T.BoxGeometry(0.06, 0.018, 0.004), new T.MeshBasicMaterial({ color: 0x7d1f22 }));
    tagMark.position.z = 0.012;
    tag.add(tagMark);
    n13MonsterTag = tag;
    for (const mesh of [scar, wet]) mesh.needsUpdate = true;
  }
  let n13MonsterTag = null;
  n13BuildMonsterDetails();

  function n13BuildFirstPersonArms() {
    const rig = new T.Group();
    cam.add(rig);
    const sleeve = new T.MeshStandardMaterial({ color: 0x26332c, roughness: 0.9 });
    const glove = new T.MeshStandardMaterial({ color: 0x443a32, roughness: 0.82 });
    const cuff = new T.MeshStandardMaterial({ color: 0x907747, metalness: 0.2, roughness: 0.7 });
    const hands = [];
    for (const side of [-1, 1]) {
      const arm = new T.Group();
      arm.position.set(side * 0.22, -0.22, -0.34);
      rig.add(arm);
      const forearm = new T.Mesh(new T.CylinderGeometry(0.075, 0.105, 0.43, 10), sleeve);
      forearm.rotation.x = -0.28;
      forearm.position.set(side * 0.08, -0.02, -0.06);
      arm.add(forearm);
      const cuffMesh = new T.Mesh(new T.TorusGeometry(0.078, 0.012, 5, 12), cuff);
      cuffMesh.rotation.x = Math.PI / 2;
      cuffMesh.position.set(side * 0.08, -0.19, -0.01);
      arm.add(cuffMesh);
      const palm = new T.Mesh(new T.SphereGeometry(0.075, 9, 7), glove);
      palm.scale.set(0.9, 0.56, 1.12);
      palm.position.set(side * 0.08, -0.25, -0.015);
      arm.add(palm);
      const thumb = new T.Mesh(new T.CylinderGeometry(0.02, 0.022, 0.11, 6), glove);
      thumb.position.set(side * 0.14, -0.27, -0.035);
      thumb.rotation.z = side * -0.65;
      arm.add(thumb);
      hands.push(arm);
    }
    return { rig, hands };
  }
  const n13FPArms = n13BuildFirstPersonArms();

  function n13BuildRemoteAvatar(id) {
    let hash = 0;
    for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    const accent = new T.Color().setHSL(hash / 360, 0.48, 0.56);
    const root = new T.Group();
    const cloth = new T.MeshStandardMaterial({ color: 0x26302e, roughness: 0.94 });
    const leather = new T.MeshStandardMaterial({ color: 0x4a3d2e, roughness: 0.82 });
    const trim = new T.MeshStandardMaterial({ color: accent, roughness: 0.65, metalness: 0.18 });
    const darkMat = new T.MeshStandardMaterial({ color: 0x101514, roughness: 0.95 });
    const visorMat = new T.MeshStandardMaterial({ color: 0x17201d, emissive: accent, emissiveIntensity: 0.22, roughness: 0.45 });
    const sphere = (parent, sx, sy, sz, material, x, y, z) => {
      const mesh = new T.Mesh(new T.SphereGeometry(1, 10, 8), material);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const torso = new T.Group();
    torso.position.y = 0.92;
    root.add(torso);
    sphere(torso, 0.25, 0.34, 0.17, cloth, 0, 0, 0);
    const vest = new T.Mesh(new T.BoxGeometry(0.29, 0.31, 0.055), leather);
    vest.position.set(0, 0.01, 0.16);
    torso.add(vest);
    const badge = new T.Mesh(new T.BoxGeometry(0.095, 0.042, 0.012), trim);
    badge.position.set(0.08, 0.15, 0.192);
    torso.add(badge);
    const pack = new T.Mesh(new T.BoxGeometry(0.22, 0.34, 0.14), darkMat);
    pack.position.set(0, 0.04, -0.19);
    torso.add(pack);
    const head = new T.Group();
    head.position.set(0, 0.37, 0.015);
    torso.add(head);
    sphere(head, 0.17, 0.18, 0.16, leather, 0, 0, 0);
    const mask = new T.Mesh(new T.BoxGeometry(0.2, 0.1, 0.16), darkMat);
    mask.position.set(0, -0.06, 0.08);
    head.add(mask);
    const visor = new T.Mesh(new T.BoxGeometry(0.22, 0.055, 0.035), visorMat);
    visor.position.set(0, 0.01, 0.142);
    head.add(visor);
    const eyes = [];
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(0.022, 6, 5), new T.MeshBasicMaterial({ color: accent }));
      eye.position.set(side * 0.05, 0.013, 0.165);
      head.add(eye);
      eyes.push(eye);
    }
    const armsGroup = [-1, 1].map((side) => {
      const arm = new T.Group();
      arm.position.set(side * 0.25, 0.2, 0.015);
      torso.add(arm);
      const upper = new T.Mesh(new T.CylinderGeometry(0.06, 0.075, 0.32, 8), cloth);
      upper.position.y = -0.16;
      arm.add(upper);
      const elbow = new T.Group();
      elbow.position.y = -0.31;
      arm.add(elbow);
      const lower = new T.Mesh(new T.CylinderGeometry(0.04, 0.055, 0.29, 8), leather);
      lower.position.y = -0.14;
      elbow.add(lower);
      const hand = sphere(elbow, 0.045, 0.052, 0.04, darkMat, 0, -0.31, 0.02);
      return { arm, elbow, hand };
    });
    const legsGroup = [-1, 1].map((side) => {
      const leg = new T.Group();
      leg.position.set(side * 0.12, 0.68, 0);
      root.add(leg);
      const thigh = new T.Mesh(new T.CylinderGeometry(0.085, 0.065, 0.38, 8), cloth);
      thigh.position.y = -0.18;
      leg.add(thigh);
      const knee = new T.Group();
      knee.position.y = -0.36;
      leg.add(knee);
      const shin = new T.Mesh(new T.CylinderGeometry(0.055, 0.07, 0.34, 8), leather);
      shin.position.y = -0.16;
      knee.add(shin);
      const boot = new T.Mesh(new T.BoxGeometry(0.12, 0.09, 0.22), darkMat);
      boot.position.set(0, -0.34, 0.055);
      knee.add(boot);
      return { leg, knee };
    });
    const lamp = new T.Group();
    lamp.position.set(0.27, 1.25, 0.25);
    root.add(lamp);
    const lens = new T.Mesh(new T.SphereGeometry(0.065, 8, 6), new T.MeshBasicMaterial({ color: 0xe9e2b2 }));
    lamp.add(lens);
    const rim = new T.Mesh(new T.TorusGeometry(0.067, 0.012, 5, 12), leather);
    lamp.add(rim);
    scene.add(root);
    return { g: root, lan: lens, tx: 0, tz: 0, ty: 0, torso, head, arms: armsGroup, legs: legsGroup, eyes, walk: 0, height: 0, fl: true, hid: false, dead: false };
  }
  mkAvatar = n13BuildRemoteAvatar;

  const n13LegacyUpdate = update;
  const n13LegacyStart = start;
  const n13LegacyInteract = interact;
  const n13LegacyJump = jump;
  const n13LegacyNetTick = netTick;
  const n13LegacyOpenDoor = openDoor;
  const n13LegacyPull = pull;
  const n13LegacyShoot = shoot;
  const n13LegacyRepel = repel;
  const n13LegacyEnd = end;
  const n13LegacyInitPuzzle = initPuzzle;

  function n13CreateEnvironmentDetails() {
    // Ceiling runs of old copper and steam pipe give the maze a readable, industrial silhouette.
    const pipeMat = new T.MeshStandardMaterial({ color: 0x202a28, metalness: 0.65, roughness: 0.55 });
    const clampMat = new T.MeshStandardMaterial({ color: 0x675d48, metalness: 0.62, roughness: 0.48 });
    const addPipe = (a, b, radius = 0.075) => {
      const startV = new T.Vector3(...a), endV = new T.Vector3(...b);
      const curve = new T.LineCurve3(startV, endV);
      const mesh = new T.Mesh(new T.TubeGeometry(curve, 1, radius, 7, false), pipeMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      for (let i = 1; i < 5; i++) {
        const t = i / 5;
        const collar = new T.Mesh(new T.TorusGeometry(radius * 1.32, 0.015, 5, 8), clampMat);
        collar.position.lerpVectors(startV, endV, t);
        collar.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), endV.clone().sub(startV).normalize());
        scene.add(collar);
      }
    };
    for (const [x1, x2, z] of [[9, 42, 7.5], [10, 44, 12.5], [44, 95, 34], [98, 157, 66], [41, 135, 14]]) {
      addPipe([x1, H - 0.18, z], [x2, H - 0.18, z], 0.065);
      addPipe([x1, H - 0.42, z + 0.22], [x2, H - 0.42, z + 0.22], 0.035);
    }
    // Green-black glass tanks and emergency lamps add depth to the starting hall.
    const alarm = new T.Group();
    alarm.position.set(86, 0, 82.2);
    const housing = new T.Mesh(new T.BoxGeometry(1.15, 0.52, 0.38), new T.MeshStandardMaterial({ color: 0x202321, metalness: 0.7, roughness: 0.45 }));
    housing.position.y = H - 0.36;
    alarm.add(housing);
    const screen = new T.Mesh(new T.PlaneGeometry(0.56, 0.19), new T.MeshBasicMaterial({ color: 0xa2352c }));
    screen.position.set(0, H - 0.35, 0.2);
    alarm.add(screen);
    scene.add(alarm);
    const alarmLight = new T.PointLight(0x9d352c, 0.32, 6, 1.8);
    alarmLight.position.set(86, 2.5, 82.4);
    scene.add(alarmLight);
    n13AlarmLight = alarmLight;
  }
  let n13AlarmLight = null;
  n13CreateEnvironmentDetails();

  const n13Parkour = [];
  const n13ParkourMaterials = {
    body: new T.MeshStandardMaterial({ color: 0x39413b, metalness: 0.72, roughness: 0.58 }),
    top: new T.MeshStandardMaterial({ color: 0x586657, metalness: 0.3, roughness: 0.76 }),
    warning: new T.MeshBasicMaterial({ color: 0xd79643 }),
    glow: new T.MeshBasicMaterial({ color: 0x9fe0c0 }),
  };
  const n13Pit = { minX: 59.1, maxX: 82.4, minZ: 91.2, maxZ: 98.15 };
  const n13PitMat = new T.MeshStandardMaterial({ color: 0x030605, roughness: 1, metalness: 0 });
  const n13PitMesh = new T.Mesh(new T.PlaneGeometry(n13Pit.maxX - n13Pit.minX, n13Pit.maxZ - n13Pit.minZ), n13PitMat);
  n13PitMesh.rotation.x = -Math.PI / 2;
  n13PitMesh.position.set((n13Pit.minX + n13Pit.maxX) / 2, 0.035, (n13Pit.minZ + n13Pit.maxZ) / 2);
  scene.add(n13PitMesh);
  const n13Depth = new T.Mesh(new T.BoxGeometry(n13Pit.maxX - n13Pit.minX, 3.4, n13Pit.maxZ - n13Pit.minZ), new T.MeshBasicMaterial({ color: 0x010302 }));
  n13Depth.position.set((n13Pit.minX + n13Pit.maxX) / 2, -1.72, (n13Pit.minZ + n13Pit.maxZ) / 2);
  scene.add(n13Depth);
  const n13CourseSpecs = [
    [79.4, 94, 0.28, 1.35, 1.35],
    [75.5, 92.5, 0.58, 1.35, 1.35],
    [71.6, 95, 0.84, 1.35, 1.35],
    [67.7, 92.3, 0.48, 1.4, 1.4],
    [63.8, 95, 1.02, 1.35, 1.35],
    [60.2, 93.2, 0.36, 1.35, 1.35],
  ];
  n13CourseSpecs.forEach(([x, z, top, hx, hz], index) => {
    const group = new T.Group();
    group.position.set(x, top - 0.18, z);
    const base = new T.Mesh(new T.BoxGeometry(hx * 2, 0.36, hz * 2), n13ParkourMaterials.body);
    base.position.y = 0;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    const upper = new T.Mesh(new T.BoxGeometry(hx * 1.86, 0.045, hz * 1.86), n13ParkourMaterials.top);
    upper.position.y = 0.2;
    group.add(upper);
    const stripe = new T.Mesh(new T.BoxGeometry(hx * 1.5, 0.025, 0.06), index % 2 ? n13ParkourMaterials.warning : n13ParkourMaterials.glow);
    stripe.position.set(0, 0.23, hz * 0.55);
    group.add(stripe);
    scene.add(group);
    n13Parkour.push({ group, x, z, top, hx, hz, index, moving: index === 3, baseZ: z, phase: index * 1.7 });
  });
  // A lit retrieval marker turns the optional course into a compact risk/reward diversion.
  const n13Token = new T.Group();
  n13Token.position.set(55.8, 0.1, 94);
  const n13TokenCase = new T.Mesh(new T.BoxGeometry(0.46, 0.12, 0.34), new T.MeshStandardMaterial({ color: 0x252e29, metalness: 0.6, roughness: 0.5 }));
  n13TokenCase.position.y = 0.42;
  n13Token.add(n13TokenCase);
  const n13TokenCore = new T.Mesh(new T.OctahedronGeometry(0.17, 1), new T.MeshStandardMaterial({ color: 0xc5b477, emissive: 0x433418, emissiveIntensity: 0.6, metalness: 0.35, roughness: 0.35 }));
  n13TokenCore.position.y = 0.68;
  n13Token.add(n13TokenCore);
  const n13TokenHalo = new T.Mesh(new T.TorusGeometry(0.36, 0.018, 6, 24), new T.MeshBasicMaterial({ color: 0xd8bf7a, transparent: true, opacity: 0.64 }));
  n13TokenHalo.rotation.x = Math.PI / 2;
  n13TokenHalo.position.y = 0.62;
  n13Token.add(n13TokenHalo);
  scene.add(n13Token);
  const n13TokenLight = new T.PointLight(0xc7ae69, 0.55, 5, 1.8);
  n13TokenLight.position.set(55.8, 1.25, 94);
  scene.add(n13TokenLight);
  ints.push({ x: 55.8, z: 94, r: 1.7, on: () => !n13ParkourReward, label: () => "[E] recolher a relíquia de manutenção", use: n13CollectParkourReward });

  function n13IsPit(x, z) { return x > n13Pit.minX && x < n13Pit.maxX && z > n13Pit.minZ && z < n13Pit.maxZ; }
  function n13PlatformAt(x, z) {
    let found = null;
    for (const platform of n13Parkour) {
      const px = platform.x, pz = platform.moving ? platform.group.position.z : platform.z;
      if (Math.abs(x - px) <= platform.hx && Math.abs(z - pz) <= platform.hz && (!found || platform.top > found.top)) found = platform;
    }
    return found;
  }
  function n13SupportAt(x, z) {
    const platform = n13PlatformAt(x, z);
    if (platform) return platform.top;
    return n13IsPit(x, z) ? -4 : 0;
  }
  function n13CollectParkourReward() {
    if (n13ParkourReward) return;
    n13ParkourReward = true;
    bat = Math.min(100, bat + 45);
    reserve = Math.min(18, reserve + 3);
    stam = 100;
    n13Token.visible = false;
    n13TokenLight.intensity = 0;
    n13CameraKick = Math.max(n13CameraKick, 0.035);
    tone(740, 0.16, "sine", 0.09, 1180);
    note("Relíquia recuperada: bateria, fôlego e três cartuchos.");
  }
  function n13Respawn() {
    p.x = n13ParkourCheckpoint.x;
    p.z = n13ParkourCheckpoint.z;
    jumpY = n13ParkourCheckpoint.y;
    jumpV = 0;
    stam = Math.max(stam, 38);
    n13FallCooldown = 1.1;
    n13CameraKick = Math.max(n13CameraKick, 0.045);
    tone(95, 0.18, "triangle", 0.12, 46);
    note("Você caiu no fosso. O último ponto de apoio foi restaurado.");
  }
  function n13ParkourPhysics(dt) {
    const before = jumpY;
    const support = n13SupportAt(p.x, p.z);
    if (jumpV > 0 || jumpY > support + 0.025) {
      jumpY += jumpV * dt;
      jumpV -= 17 * dt;
      const landing = n13SupportAt(p.x, p.z);
      if (jumpV <= 0 && before >= landing && jumpY <= landing) {
        jumpY = landing;
        jumpV = 0;
        if (before > landing + 0.25) {
          const impact = Math.min(0.11, (before - landing) * 0.035);
          n13CameraKick = Math.max(n13CameraKick, impact);
          tone(86, 0.055, "sine", 0.025, 55);
        }
      }
    } else {
      jumpY = support;
      jumpV = 0;
    }
    if (n13IsPit(p.x, p.z) && jumpY < -1.8 && n13FallCooldown <= 0) n13Respawn();
    if (n13FallCooldown > 0) n13FallCooldown -= dt;
    const standing = jumpV === 0 && Math.abs(jumpY - n13SupportAt(p.x, p.z)) < 0.04;
    if (standing) {
      const platform = n13PlatformAt(p.x, p.z);
      if (platform && platform.index > n13ParkourProgress) {
        n13ParkourProgress = platform.index;
        if (!platform.moving) n13ParkourCheckpoint = { x: platform.x, z: platform.z, y: platform.top };
        note(platform.index === 5 ? "Última plataforma. O outro lado do fosso está logo adiante." : `Ponto de apoio ${platform.index + 1}/6 alcançado.`);
      }
    }
  }
  window.N13Parkour = { step: n13ParkourPhysics };

  function n13BuildRadio() {
    const x = 86, z = 89.3;
    const root = new T.Group();
    root.position.set(x, 0, z);
    const housing = new T.Mesh(new T.BoxGeometry(1.2, 0.9, 0.55), new T.MeshStandardMaterial({ color: 0x303833, metalness: 0.6, roughness: 0.62 }));
    housing.position.y = 0.52;
    housing.castShadow = true;
    root.add(housing);
    const face = new T.Mesh(new T.BoxGeometry(0.84, 0.36, 0.045), new T.MeshStandardMaterial({ color: 0x07100c, emissive: 0x10221a, emissiveIntensity: 0.8, metalness: 0.15, roughness: 0.7 }));
    face.position.set(0, 0.65, 0.3);
    root.add(face);
    for (let i = 0; i < 3; i++) {
      const lamp = new T.Mesh(new T.SphereGeometry(0.055, 8, 6), new T.MeshBasicMaterial({ color: n13ToneColors[i] }));
      lamp.position.set(-0.25 + i * 0.25, 0.64, 0.34);
      root.add(lamp);
    }
    const dial = new T.Mesh(new T.CylinderGeometry(0.105, 0.105, 0.07, 12), new T.MeshStandardMaterial({ color: 0x9b8c6d, metalness: 0.7, roughness: 0.42 }));
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.38, 0.29, 0.31);
    root.add(dial);
    const antenna = new T.Mesh(new T.CylinderGeometry(0.015, 0.028, 0.8, 7), new T.MeshStandardMaterial({ color: 0x7b796d, metalness: 0.75, roughness: 0.38 }));
    antenna.position.set(-0.44, 1.17, -0.04);
    antenna.rotation.z = -0.15;
    root.add(antenna);
    const antennaTip = new T.Mesh(new T.SphereGeometry(0.045, 7, 5), new T.MeshBasicMaterial({ color: 0xb7463e }));
    antennaTip.position.set(-0.5, 1.56, -0.04);
    root.add(antennaTip);
    scene.add(root);
    const bulb = new T.PointLight(0x6ac18b, 0.42, 4, 1.8);
    bulb.position.set(x, 1.4, z + 0.4);
    scene.add(bulb);
    const noteMesh = new T.Mesh(new T.BoxGeometry(0.38, 0.018, 0.28), new T.MeshStandardMaterial({ color: 0xc8bea1, roughness: 0.9 }));
    noteMesh.position.set(81.7, 0.88, 90.4);
    scene.add(noteMesh);
    const radioNote = {
      n: "Transmissão de emergência",
      text: "Mensagem gravada no rádio: \"Quatro pulsos. Repita o padrão de luzes. A frequência correta destrava o compartimento da bateria.\"\nO som foi repetido, não escrito. Os sinais luminosos contam como pista visual.",
      at: [20, 22],
      read: 0,
    };
    NOTES.push(radioNote);
    ints.push({ x: 81.7, z: 90.4, r: 1.9, on: () => !radioNote.read, label: () => "[E] ler o bilhete do rádio", use: () => readNote(radioNote) });
    ints.push({ x, z, r: 2.5, on: () => !n13SignalSolved, label: () => n13SignalSolved ? "Sinal calibrado" : "[E] sintonizar o rádio de emergência", use: () => n13OpenSignal() });
    n13RadioLight = bulb;
    return { root, face, dial, lamps: [...root.children].filter((o) => o.isMesh && o.geometry.type === "SphereGeometry").slice(0, 3) };
  }
  let n13RadioLight = null;
  const n13Radio = n13BuildRadio();

  function n13GenerateSignal(seed) {
    const r = rng32((seed ^ 0x13a71) >>> 0);
    n13SignalPattern = Array.from({ length: 4 }, () => (r() * 3) | 0);
    n13SignalIndex = 0;
    n13SignalSolved = false;
    n13SignalPlayback = false;
  }
  initPuzzle = function (seed) {
    const puzzleSeed = coop && Number.isSafeInteger(n13RoomState?.seed) ? n13RoomState.seed : seed >>> 0;
    n13LegacyInitPuzzle(puzzleSeed);
    n13GenerateSignal(puzzleSeed >>> 0);
    n13ParkourReward = false;
    n13ParkourProgress = -1;
    n13ParkourCheckpoint = { x: 85.5, z: 94, y: 0 };
    n13RunClock = 0;
    n13ScareTimer = 28;
    n13ScareCount = 0;
    n13Ghost && (n13Ghost.root.visible = false);
    n13Token.visible = true;
    n13TokenLight.intensity = 0.55;
  };

  function n13Tone(index, duration = 0.18) {
    const frequency = n13ToneFreqs[index] || 440;
    tone(frequency, duration, "sine", 0.11, frequency * 0.72);
    if (n13RadioLight) n13RadioLight.color.setHex(n13ToneColors[index] || 0xffffff);
  }
  function n13FlashButton(index, time = 230) {
    const button = n13SignalButtons[index];
    if (!button) return;
    button.classList.add("lit");
    setTimeout(() => button.classList.remove("lit"), time);
  }
  function n13PlaySignalPattern() {
    if (!n13SignalOpen || n13SignalSolved) return;
    n13SignalPlayback = true;
    n13SignalSequence.textContent = "SINAL ENTRANTE · OBSERVE AS LUZES";
    n13SignalStatus.textContent = "NÃO TOQUE ENQUANTO O RÁDIO TRANSMITE";
    let i = 0;
    const playNext = () => {
      if (!n13SignalOpen) { n13SignalPlayback = false; return; }
      if (i >= n13SignalPattern.length) {
        n13SignalPlayback = false;
        n13SignalIndex = 0;
        n13SignalSequence.textContent = "AGORA REPITA OS QUATRO PULSOS";
        n13SignalStatus.textContent = "TECLAS 1–3 OU OS BOTÕES COLORIDOS";
        return;
      }
      const value = n13SignalPattern[i];
      n13SignalStatus.textContent = `PULSO ${i + 1} / ${n13SignalPattern.length}`;
      n13FlashButton(value, 310);
      n13Tone(value, 0.23);
      i++;
      n13SignalTimer = setTimeout(playNext, 540);
    };
    clearTimeout(n13SignalTimer);
    n13SignalTimer = setTimeout(playNext, 300);
  }
  function n13OpenSignal() {
    if (n13SignalSolved) return note("O rádio já está calibrado. O compartimento foi aberto.");
    n13SignalOpen = true;
    n13SignalPanel.classList.add("open");
    n13SignalSequence.textContent = "A frequência está muda.";
    n13SignalStatus.textContent = "OUÇA A TRANSMISSÃO";
    try { document.exitPointerLock?.(); } catch {}
    setTimeout(n13PlaySignalPattern, 280);
  }
  function n13CloseSignal() {
    n13SignalOpen = false;
    n13SignalPlayback = false;
    clearTimeout(n13SignalTimer);
    n13SignalPanel.classList.remove("open");
  }
  function n13SignalPress(value) {
    if (!n13SignalOpen || n13SignalPlayback || n13SignalSolved) return;
    n13FlashButton(value, 140);
    n13Tone(value, 0.13);
    if (n13SignalPattern[n13SignalIndex] !== value) {
      n13SignalIndex = 0;
      n13SignalStatus.textContent = "SINAL INCORRETO · TENTE NOVAMENTE";
      tone(120, 0.25, "sawtooth", 0.14, 55);
      setTimeout(n13PlaySignalPattern, 700);
      return;
    }
    n13SignalIndex++;
    n13SignalStatus.textContent = `CORRETO · ${n13SignalIndex} / ${n13SignalPattern.length}`;
    if (n13SignalIndex >= n13SignalPattern.length) n13CompleteSignal(true);
  }
  function n13CompleteSignal(synchronize) {
    if (n13SignalSolved) return;
    n13SignalSolved = true;
    bat = Math.min(100, bat + 38);
    reserve = Math.min(18, reserve + 3);
    stam = 100;
    n13Radio.face.material.emissive.setHex(0x35754c);
    n13Radio.face.material.emissiveIntensity = 1.15;
    note("O rádio abriu o compartimento: bateria e munição recuperadas. A transmissão chamou algo próximo.");
    if (AUTH || !coop) setSt("investigate", 5);
    if (synchronize && coop) n13Action("signal-solved", { pattern: n13SignalPattern.join("") });
    if (n13SignalOpen) {
      n13SignalSequence.textContent = "FREQUÊNCIA RESTAURADA";
      n13SignalStatus.textContent = "COMPARTIMENTO DE MANUTENÇÃO DESTRANCADO";
      setTimeout(n13CloseSignal, 1500);
    }
  }
  n13SignalButtons.forEach((button) => button.addEventListener("click", () => n13SignalPress(+button.dataset.tone)));
  $("signalClose").addEventListener("click", n13CloseSignal);
  $("shareRoom").addEventListener("click", async () => {
    if (!n13RoomCode) return;
    try {
      const url = new URL(location.href);
      url.searchParams.set("sala", n13RoomCode);
      await navigator.clipboard.writeText(url.toString());
      n13RoomStatus.textContent = `Convite da sala ${n13RoomCode.toUpperCase()} copiado.`;
    } catch {
      try { await navigator.clipboard.writeText(n13RoomCode.toUpperCase()); n13RoomStatus.textContent = `Código ${n13RoomCode.toUpperCase()} copiado.`; }
      catch { n13RoomStatus.textContent = `Envie este código aos amigos: ${n13RoomCode.toUpperCase()}`; }
    }
  });
  const n13QueryRoom = new URLSearchParams(location.search).get("sala");
  if (n13QueryRoom) $("rc").value = n13QueryRoom.slice(0, 16);

  interact = function () {
    if (coop && n13RoomPaused) return;
    if (n13SignalOpen) { n13CloseSignal(); return; }
    if (!hidden && !docOpen && Math.hypot(p.x - 86, p.z - 89.3) < 2.5 && !n13SignalSolved) { n13OpenSignal(); return; }
    const beforeMask = myMask;
    n13LegacyInteract();
    if (coop && n13RoomClient?.connected) {
      const added = myMask & ~beforeMask;
      for (let i = 0; i < fuses.length; i++) if (added & (1 << i)) n13Action(n13WorldActions.fuse, { index: i });
    }
  };
  jump = function () {
    if (!running || hidden || dead || docOpen || kpOpen || n13SignalOpen || n13RoomPaused) return;
    const ground = n13SupportAt(p.x, p.z);
    if (jumpV > 0.05 || jumpY > ground + 0.07) return;
    if (stam < 5) { note("Espere o fôlego voltar antes de saltar."); return; }
    stam = Math.max(0, stam - 4.5);
    jumpV = 7.2;
    jumpCount++;
    tone(190, 0.09, "sine", 0.06, 300);
  };
  openDoor = function (door, silent) {
    const wasOpen = door.open;
    n13LegacyOpenDoor(door, silent);
    if (!silent && !wasOpen && coop) {
      if (door.ch === "K") n13Action(n13WorldActions.key, { code: code.join("") });
      if (door.ch === "V") n13Action(n13WorldActions.vault);
    }
  };
  pull = function (index) {
    if (coop) n13Action(n13WorldActions.lever, { index });
    n13LegacyPull(index);
  };
  shoot = function () {
    if (coop && n13RoomPaused) return;
    const before = hitN, beforeAmmo = ammo;
    n13LegacyShoot();
    if (coop && !AUTH && ammo < beforeAmmo) n13Action(hitN > before ? "shot" : "gunshot");
  };
  repel = function () {
    if (coop && n13RoomPaused) return;
    if (coop && !AUTH) n13Action("repel");
    else n13LegacyRepel();
  };
  end = function (win) {
    if (win && coop) { n13Action(n13WorldActions.exit); return; }
    n13LegacyEnd(win);
  };
  startCoop = n13StartCoop;

  function n13MakeScareGhost() {
    const root = new T.Group();
    const shadow = new T.MeshStandardMaterial({ color: 0x020403, roughness: 1, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
    const skin = new T.MeshStandardMaterial({ color: 0x111713, roughness: 0.9, transparent: true, opacity: 0, depthWrite: false });
    const eyesMat = new T.MeshBasicMaterial({ color: 0x9f2527, transparent: true, opacity: 0, depthWrite: false });
    const add = (geo, mat, x, y, z, parent = root) => {
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = false;
      parent.add(mesh);
      return mesh;
    };
    add(new T.ConeGeometry(0.52, 1.5, 8), shadow, 0, 1.08, 0).rotation.x = 0.08;
    const headGroup = new T.Group();
    headGroup.position.set(0, 1.8, 0.05);
    root.add(headGroup);
    add(new T.SphereGeometry(0.28, 9, 7), skin, 0, 0, 0, headGroup).scale.set(0.72, 1.1, 0.8);
    add(new T.BoxGeometry(0.28, 0.34, 0.18), shadow, 0, -0.18, 0.1, headGroup);
    for (const side of [-1, 1]) {
      add(new T.SphereGeometry(0.043, 6, 5), eyesMat, side * 0.1, 0.03, 0.19, headGroup);
      const arm = add(new T.CylinderGeometry(0.045, 0.075, 1.5, 6), shadow, side * 0.42, 0.65, 0.06);
      arm.rotation.z = side * -0.22;
      add(new T.ConeGeometry(0.055, 0.3, 5), shadow, side * 0.45, -0.25, 0.14);
    }
    root.visible = false;
    scene.add(root);
    return { root, materials: [shadow, skin, eyesMat], head: headGroup };
  }
  n13Ghost = n13MakeScareGhost();

  function n13SpatialTone(freq, duration, volume, x, z) {
    if (!ac) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    const angle = Math.atan2(x - p.x, z - p.z) - yaw;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.62), t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    if (pan) { pan.pan.value = Math.sin(angle); gain.connect(pan); pan.connect(mg); }
    else gain.connect(mg);
    osc.start(t);
    osc.stop(t + duration);
  }

  function n13TriggerScare(variant, seed = 0, replicate = true) {
    if (!running || reducedMotion && variant === "rush") variant = "shadow";
    n13ScareCount++;
    n13ScareCooldown = 28 + Math.random() * 9;
    n13ScareTimer = 0;
    const directionX = -Math.sin(yaw), directionZ = -Math.cos(yaw);
    const near = variant === "rush" ? 3.2 : 8.5;
    let gx = p.x + directionX * near;
    let gz = p.z + directionZ * near;
    if (solid(Math.floor(gx / C), Math.floor(gz / C))) {
      gx = p.x + Math.cos(yaw) * 4.6;
      gz = p.z - Math.sin(yaw) * 4.6;
    }
    n13Ghost.root.position.set(gx, 0, gz);
    n13Ghost.root.rotation.y = Math.atan2(p.x - gx, p.z - gz);
    n13GhostBaseScale = variant === "rush" ? 1.18 : 0.9 + ((seed >>> 4) % 20) / 100;
    n13Ghost.root.scale.setScalar(n13GhostBaseScale);
    n13Ghost.root.visible = true;
    n13GhostT = 0;
    n13GhostLife = variant === "rush" ? 0.82 : variant === "blackout" ? 1.8 : 1.35;
    n13CameraKick = Math.max(n13CameraKick, variant === "rush" ? 0.11 : 0.035);
    if (n13ScareOverlay) {
      n13ScareOverlay.classList.add("active");
      setTimeout(() => n13ScareOverlay.classList.remove("active"), variant === "rush" ? 250 : 180);
    }
    if (variant === "blackout") {
      n13BlackoutT = 0.7;
      n13OldFlicker = spot.intensity;
      n13SpatialTone(73, 0.9, 0.18, gx, gz);
      note("A iluminação apagou. Algo passou pelo saguão.");
    } else if (variant === "whisper") {
      n13SpatialTone(180, 0.85, 0.08, gx, gz);
      note("Um sussurro veio de um corredor vazio.");
    } else {
      n13SpatialTone(variant === "rush" ? 95 : 125, variant === "rush" ? 0.72 : 0.56, variant === "rush" ? 0.28 : 0.16, gx, gz);
      if (variant === "rush") note("O Paciente 13 surgiu perto demais.");
    }
    for (const material of n13Ghost.materials) material.opacity = 0;
    setTimeout(() => { if (n13GhostT >= n13GhostLife) n13Ghost.root.visible = false; }, n13GhostLife * 1000 + 120);
    if (replicate && coop && AUTH) n13Action("scare", { variant, seed: (seed || Math.random() * 0xffffffff) >>> 0 });
  }

  function n13ScareTick(dt) {
    if (running && !n13SignalOpen && !dead && !hidden) {
      n13ScareTimer -= dt;
      if (n13ScareCooldown > 0) n13ScareCooldown -= dt;
      if (n13ScareTimer <= 0 && n13ScareCooldown <= 0 && n13ScareCount < 9) {
        n13ScareTimer = 34 + Math.random() * 18;
        const dist = Math.hypot(m.x - p.x, m.z - p.z);
        const variants = dist < 6 || st === "chase" ? ["rush", "whisper"] : ["shadow", "whisper", "blackout"];
        if (!coop || AUTH) n13TriggerScare(variants[(Math.random() * variants.length) | 0], Math.random() * 0xffffffff >>> 0, true);
      }
    }
    if (n13Ghost?.root.visible) {
      n13GhostT += dt;
      const progress = Math.min(1, n13GhostT / n13GhostLife);
      const envelope = Math.max(0, Math.min(1, progress * 6, (1 - progress) * 5));
      n13Ghost.materials[0].opacity = envelope * 0.88;
      n13Ghost.materials[1].opacity = envelope * 0.72;
      n13Ghost.materials[2].opacity = envelope * (progress < 0.7 ? 0.96 : 0.35);
      n13Ghost.root.position.y = Math.sin(n13GhostT * 8) * 0.06;
      n13Ghost.head.rotation.x = Math.sin(n13GhostT * 6) * 0.11;
      n13Ghost.root.scale.setScalar(n13GhostBaseScale * (1 + Math.sin(n13GhostT * 17) * 0.012));
      if (progress >= 1) n13Ghost.root.visible = false;
    }
    if (n13BlackoutT > 0) {
      n13BlackoutT = Math.max(0, n13BlackoutT - dt);
      spot.intensity = 0;
    }
  }

  function n13EnvironmentTick(dt) {
    for (const platform of n13Parkour) {
      if (!platform.moving) continue;
      const oldZ = platform.group.position.z;
      const newZ = platform.baseZ + Math.sin(n13RunClock * 0.72 + platform.phase) * 0.92;
      const riding = jumpV <= 0.05 && Math.abs(jumpY - platform.top) < 0.08 &&
        Math.abs(p.x - platform.x) <= platform.hx && Math.abs(p.z - oldZ) <= platform.hz;
      platform.group.position.z = newZ;
      if (riding) p.z += newZ - oldZ;
    }
    n13Token.rotation.y += dt * 0.62;
    n13TokenCore.rotation.x += dt * 0.8;
    n13TokenCore.rotation.z += dt * 0.52;
    n13TokenCore.position.y = 0.68 + Math.sin(n13RunClock * 2.2) * 0.045;
    n13TokenHalo.rotation.z += dt * 0.38;
    n13TokenLight.intensity = n13ParkourReward ? 0 : 0.42 + Math.sin(n13RunClock * 3) * 0.12;
    n13Radio.dial.rotation.z = Math.sin(n13RunClock * 1.4) * 0.06;
    if (n13AlarmLight) n13AlarmLight.intensity = 0.28 + (Math.sin(n13RunClock * 5.5) > 0.84 ? 0.22 : 0);
    const courseNear = p.x > 56 && p.x < 86 && p.z > 88 && p.z < 101;
    const stage = n13ParkourProgress < 0 ? "INÍCIO" : `${Math.min(6, n13ParkourProgress + 1)}/6 APOIOS`;
    $("parkourHud").textContent = n13ParkourReward ? "PARKOUR · RELÍQUIA RECUPERADA" : `PARKOUR · ${stage}${courseNear ? " · SALTO" : ""}`;
  }

  function n13RemoteTick(dt) {
    for (const a of Object.values(remotes)) {
      const g = a.g;
      const k = 1 - Math.exp(-dt * 13);
      const dx = a.tx - g.position.x, dz = a.tz - g.position.z;
      const distance = Math.hypot(dx, dz);
      g.position.x += dx * k;
      g.position.z += dz * k;
      g.position.y += ((a.height || 0) - g.position.y) * k;
      g.rotation.y += Math.atan2(Math.sin(a.ty - g.rotation.y), Math.cos(a.ty - g.rotation.y)) * k;
      const movingRemote = distance > 0.025;
      a.walk += dt * (movingRemote ? (a.nz > 0.6 ? 11 : 7) : 1.5);
      const stride = movingRemote ? Math.sin(a.walk) : Math.sin(a.walk) * 0.08;
      a.torso.position.y = 0.92 + (movingRemote ? Math.abs(stride) * 0.018 : 0);
      a.torso.rotation.z = movingRemote ? Math.sin(a.walk * 0.5) * 0.025 : 0;
      a.head.rotation.z = Math.sin(a.walk * 0.35) * 0.025;
      a.arms[0].arm.rotation.x = stride * 0.62;
      a.arms[1].arm.rotation.x = -stride * 0.62;
      a.arms[0].elbow.rotation.x = Math.max(0, stride) * 0.24;
      a.arms[1].elbow.rotation.x = Math.max(0, -stride) * 0.24;
      a.legs[0].leg.rotation.x = -stride * 0.48;
      a.legs[1].leg.rotation.x = stride * 0.48;
      a.legs[0].knee.rotation.x = Math.max(0, stride) * 0.4;
      a.legs[1].knee.rotation.x = Math.max(0, -stride) * 0.4;
      a.lan.visible = !!a.fl && !a.dead;
      g.visible = !a.dead && !a.hid;
    }
  }

  function n13PresentationTick(dt) {
    const chase = st === "chase" ? 1 : 0;
    if (st !== n13LastStateName && chase) n13MonsterLunge = 0.28;
    n13LastStateName = st;
    n13MonsterBlend += (chase - n13MonsterBlend) * Math.min(1, dt * 2.5);
    n13MonsterLunge = Math.max(0, n13MonsterLunge - dt);
    const pulse = 1 + n13MonsterBlend * 0.035 + n13MonsterLunge * 0.12;
    mon.scale.set(pulse, 1 + n13MonsterBlend * 0.055 + n13MonsterLunge * 0.08, pulse);
    if (n13MonsterTag) n13MonsterTag.rotation.z = -0.12 + Math.sin(n13RunClock * 6) * 0.045;
    const handsOn = running && !hidden && !dead;
    n13FPArms.rig.visible = handsOn;
    if (handsOn) {
      const stride = moving ? Math.sin(bobT) : Math.sin(n13RunClock * 1.5) * 0.08;
      n13FPArms.rig.position.set(Math.sin(n13RunClock * (keys.ShiftLeft ? 10 : 7)) * 0.012, -0.03 + Math.abs(stride) * 0.012, -0.04 - Math.max(0, recoil || 0) * 0.035);
      n13FPArms.hands[0].rotation.x = stride * 0.035;
      n13FPArms.hands[1].rotation.x = -stride * 0.035;
    }
    if (n13CameraKick > 0) {
      const kick = n13CameraKick;
      cam.rotation.z += kick * (reducedMotion ? 0.035 : 0.14);
      cam.rotation.x += Math.sin(n13RunClock * 73) * kick * (reducedMotion ? 0.025 : 0.11);
      n13CameraKick = Math.max(0, kick - dt * 0.52);
    }
  }

  update = function (dt) {
    n13RunClock += dt;
    n13EnvironmentTick(dt);
    if (coop && n13RoomPaused) {
      keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.ShiftLeft = 0;
      joy.x = joy.y = 0;
    }
    n13LegacyUpdate(dt);
    n13ScareTick(dt);
    n13RemoteTick(dt);
    n13PresentationTick(dt);
  };
  netTick = n13NetTick;
  $("bc").onclick = n13StartCoop;
  addEventListener("keydown", (event) => {
    if (!n13SignalOpen) return;
    if (/^Digit[1-3]$/.test(event.code)) {
      event.preventDefault();
      event.stopPropagation();
      n13SignalPress(+event.code.slice(-1) - 1);
    } else if (event.code === "Escape") {
      event.preventDefault();
      n13CloseSignal();
    }
  });
})();
