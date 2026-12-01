const T = THREE,
  $ = (id) => document.getElementById(id);
const W = 43,
  R = 25,
  C = 4,
  H = 3.2,
  NF = 5,
  VW = [6, 12, 19, 23, 30, 36],
  DR = [3, 8, 13, 18];
const RX = [1, 7, 13, 24, 31, 37],
  RW = [5, 5, 6, 6, 5, 5],
  RZ = [1, 6, 11, 16];
const at = (c, b, dx, dz) => [RX[c] + dx, RZ[b] + dz];
const NM = [
  ["ISOLAMENTO", "CELAS", "ENFERMARIA", "NECROTÉRIO", "CÂMARA FRIA", "COFRE"],
  ["DEPÓSITO", "ALA B", "LABORATÓRIO", "AUTÓPSIA", "ARQUIVOS", "CAPELA"],
  [
    "SALA ELÉTRICA",
    "FARMÁCIA",
    "SALA MÉDICA",
    "SEGURANÇA",
    "COZINHA",
    "LAVANDERIA",
  ],
  ["PORÃO", "CALDEIRA", "VESTIÁRIO", "BANHEIROS", "MORGUE B", "GARAGEM"],
];
const TM = [
  ["iso", "ward", "ward", "morg", "cold", "vault"],
  ["stor", "ward", "lab", "auto", "arch", "chap"],
  ["elec", "phar", "med", "sec", "kit", "lau"],
  ["base", "boil", "vest", "bath", "morg", "gar"],
];
const G = Array.from({ length: R }, () => Array(W).fill("."));
const SET = (x, z, c) => {
  G[z][x] = c;
};
for (let x = 0; x < W; x++) {
  SET(x, 0, "#");
  SET(x, R - 1, "#");
}
for (let z = 0; z < R; z++) {
  SET(0, z, "#");
  SET(W - 1, z, "#");
}
for (const x of VW) for (let z = 1; z <= 20; z++) SET(x, z, "#");
for (const z of [5, 10, 15, 20])
  for (let x = 1; x < W - 1; x++) if (x < 20 || x > 22) SET(x, z, "#");
for (const x of VW) for (const z of DR) SET(x, z, ".");
[
  [5, 3],
  [10, 9],
  [5, 9],
  [5, 15],
  [10, 16],
  [15, 15],
  [5, 26],
  [10, 27],
  [15, 26],
  [10, 33],
  [15, 39],
  [10, 39],
].forEach(([z, x]) => SET(x, z, "."));
SET(21, 0, "D");
SET(6, 13, "K");
SET(36, 3, "V");
const PUT = (ch, l) =>
  l.forEach(([c, b, dx, dz]) => {
    const q = at(c, b, dx, dz);
    SET(q[0], q[1], ch);
  });
PUT("F", [
  [0, 2, 2, 1],
  [5, 0, 2, 1],
  [1, 3, 3, 0],
  [1, 0, 4, 3],
  [4, 3, 4, 1],
]);
PUT("B", [
  [2, 0, 5, 2],
  [3, 2, 5, 3],
  [4, 1, 0, 3],
  [1, 2, 3, 3],
]);
PUT("A", [
  [2, 1, 5, 3],
  [4, 0, 0, 2],
  [0, 1, 4, 2],
  [3, 3, 5, 3],
  [5, 2, 2, 1],
  [3, 2, 0, 2],
  [2, 3, 5, 1],
]);
[
  [1, 0],
  [2, 0],
  [4, 0],
  [0, 1],
  [3, 1],
  [5, 1],
  [2, 2],
  [3, 2],
  [4, 2],
  [1, 3],
  [3, 3],
  [5, 3],
].forEach(([c, b]) => SET(RX[c] + RW[c] - 1, RZ[b] + 1, "L"));
const MAP = G;
const cell = (x, z) => {
  const r = MAP[z];
  return r && r[x] !== undefined ? r[x] : "#";
};
const solid = (x, z) => {
  const c = cell(x, z);
  return c === "#" || c === "D" || c === "K" || c === "V";
};
const cc = (x, z) => [Math.floor(x / C), Math.floor(z / C)];
const ctr = (v) => v * C + C / 2;
const scene = new T.Scene();
scene.background = new T.Color(0x010302);
scene.fog = new T.FogExp2(0x010302, 0.05);
const cam = new T.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 60);
cam.rotation.order = "YXZ";
scene.add(cam);
const COARSE = matchMedia("(pointer:coarse)").matches;
const ren = new T.WebGLRenderer({ antialias: !COARSE });
ren.setSize(innerWidth, innerHeight);
ren.setPixelRatio(COARSE ? 1 : Math.min(devicePixelRatio, 1.5));
document.body.prepend(ren.domElement);
addEventListener("resize", () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  ren.setSize(innerWidth, innerHeight);
});
// ---------- Qualidade gráfica (Baixo / Alto / Ultra) ----------
let Q = COARSE ? 0 : 2,
  rt = null;
ren.shadowMap.enabled = true;
ren.shadowMap.type = T.PCFSoftShadowMap;
const pmat = new T.ShaderMaterial({
  uniforms: {
    t: { value: null },
    res: { value: new T.Vector2(1, 1) },
    time: { value: 0 },
    fear: { value: 0 },
    bloom: { value: 1 },
  },
  depthTest: false,
  depthWrite: false,
  vertexShader:
    "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.0);}",
  fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 res;uniform float time;uniform float fear;uniform float bloom;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 c=vUv-.5;float r=dot(c,c);float ca=(.0012+fear*.006)*(r*4.+.2);
 vec3 col=vec3(texture2D(t,vUv+c*ca).r,texture2D(t,vUv).g,texture2D(t,vUv-c*ca).b);
 if(bloom>.5){vec3 b=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 o=vec2(cos(a),sin(a));b+=max(texture2D(t,vUv+o*3./res).rgb-.55,0.)+max(texture2D(t,vUv+o*10./res).rgb-.55,0.)*.8;}col+=b/8.*1.1;}
 col=col/(col+vec3(.6))*1.6;col=mix(col,col*col*(3.-2.*col),.4);
 float l=dot(col,vec3(.299,.587,.114));col=mix(col,vec3(l),fear*.35);col+=vec3(fear*.06,0.,0.);
 col*=1.-smoothstep(.3,.95,length(c)*1.25)*(.5+fear*.3);
 col+=(hs(vUv*res+time)-.5)*.06;gl_FragColor=vec4(col,1.);}`,
});
const pscene = new T.Scene(),
  pcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
pscene.add(new T.Mesh(new T.PlaneGeometry(2, 2), pmat));
function mkRT() {
  if (rt) rt.dispose();
  const pr = ren.getPixelRatio(),
    w = Math.max(2, (innerWidth * pr) | 0),
    h = Math.max(2, (innerHeight * pr) | 0),
    o = {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
    };
  rt =
    Q === 2 && ren.capabilities.isWebGL2 && T.WebGLMultisampleRenderTarget
      ? new T.WebGLMultisampleRenderTarget(w, h, o)
      : new T.WebGLRenderTarget(w, h, o);
  if (Q === 2 && rt.samples !== undefined) rt.samples = 4;
  pmat.uniforms.t.value = rt.texture;
  pmat.uniforms.res.value.set(w, h);
}
function applyQ() {
  const v = $("ql").value;
  Q = v === "auto" ? (COARSE ? 0 : 2) : +v;
  ren.setPixelRatio(
    Q === 0 ? 1 : Math.min(devicePixelRatio, Q === 2 ? 1.75 : 1.5),
  );
  ren.setSize(innerWidth, innerHeight);
  if (Q >= 1) mkRT();
  spot.castShadow = Q === 2;
}
addEventListener("resize", () => {
  if (Q >= 1 && rt) mkRT();
});
function render() {
  if (Q >= 1 && rt) {
    ren.setRenderTarget(rt);
    ren.render(scene, cam);
    ren.setRenderTarget(null);
    const u = pmat.uniforms;
    u.time.value = (performance.now() / 1000) % 100;
    u.fear.value = fearV;
    u.bloom.value = Q === 2 ? 1 : 0;
    ren.render(pscene, pcam);
  } else ren.render(scene, cam);
}
const glowT = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"),
    q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, "rgba(255,255,255,1)");
  q.addColorStop(0.35, "rgba(255,255,255,.35)");
  q.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = q;
  g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
})();
const cone = new T.Mesh(
  new T.CylinderGeometry(6, 0.02, 14, 24, 1, true),
  new T.MeshBasicMaterial({
    color: 0xbfffe0,
    transparent: true,
    opacity: 0.045,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  }),
);
cone.rotation.x = -Math.PI / 2;
cone.position.set(0, -0.1, -7);
cone.visible = false;
cam.add(cone);
function setupShadows() {
  scene.traverse((o) => {
    if (o.isMesh) {
      const tr = o.material && o.material.transparent;
      o.castShadow = !tr;
      o.receiveShadow = true;
    }
  });
  ce.castShadow = false;
  gun.traverse((o) => {
    o.castShadow = false;
  });
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004;
  spot.shadow.camera.near = 0.2;
  spot.shadow.camera.far = 30;
}
scene.add(new T.AmbientLight(0x1f322b, 1.1));
// ---------- Texturas procedurais ----------
const rnd = Math.random;
function mkTex(s, fn, rx, ry) {
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d");
  fn(g, s);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
function stain(g, x, y, r, col, a) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, "rgba(" + col + "," + a + ")");
  q.addColorStop(1, "rgba(" + col + ",0)");
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
const floorTex = mkTex(
  256,
  (g, s) => {
    g.fillStyle = "#2b3330";
    g.fillRect(0, 0, s, s);
    const n = 4,
      t = s / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = (rnd() * 14) | 0;
        g.fillStyle = "rgb(" + (38 + v) + "," + (48 + v) + "," + (44 + v) + ")";
        g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
      }
    for (let i = 0; i < 14; i++)
      stain(g, rnd() * s, rnd() * s, 12 + rnd() * 40, "0,0,0", 0.25);
    for (let i = 0; i < 3; i++)
      stain(g, rnd() * s, rnd() * s, 8 + rnd() * 18, "80,10,10", 0.35);
    g.strokeStyle = "rgba(0,0,0,.5)";
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      let x = rnd() * s,
        y = rnd() * s;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += rnd() * 24 - 12;
        y += rnd() * 24 - 12;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = "rgba(0,0,0,.7)";
    g.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      g.beginPath();
      g.moveTo(i * t, 0);
      g.lineTo(i * t, s);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i * t);
      g.lineTo(s, i * t);
      g.stroke();
    }
  },
  W,
  R,
);
const wallTex = mkTex(
  256,
  (g, s) => {
    g.fillStyle = "#5a655f";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = "rgba(0,0,0," + rnd() * 0.08 + ")";
      g.fillRect(rnd() * s, rnd() * s, rnd() * 20, rnd() * 6);
    }
    for (let i = 0; i < 10; i++) {
      const x = rnd() * s,
        w = 2 + rnd() * 6,
        q = g.createLinearGradient(0, 0, 0, s * 0.7);
      q.addColorStop(0, "rgba(20,30,20,.35)");
      q.addColorStop(1, "rgba(20,30,20,0)");
      g.fillStyle = q;
      g.fillRect(x, 0, w, s * 0.7);
    }
    const y0 = s * 0.58;
    g.fillStyle = "#24403e";
    g.fillRect(0, y0, s, s - y0);
    g.strokeStyle = "rgba(0,0,0,.55)";
    for (let i = 0; i <= 8; i++) {
      g.beginPath();
      g.moveTo((i * s) / 8, y0);
      g.lineTo((i * s) / 8, s);
      g.stroke();
    }
    for (let j = 0; j <= 4; j++) {
      const y = y0 + (j * (s - y0)) / 4;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(s, y);
      g.stroke();
    }
    g.fillStyle = "#16201f";
    g.fillRect(0, y0 - 4, s, 5);
    for (let i = 0; i < 8; i++)
      stain(g, rnd() * s, rnd() * s, 10 + rnd() * 30, "0,0,0", 0.3);
    stain(g, rnd() * s, s, 40, "10,30,10", 0.5);
    for (let i = 0; i < 3; i++)
      stain(
        g,
        rnd() * s,
        y0 - 30 + rnd() * 60,
        10 + rnd() * 14,
        "90,15,15",
        0.3,
      );
  },
  1,
  1,
);
const ceilTex = mkTex(
  128,
  (g, s) => {
    g.fillStyle = "#202726";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(0,0,0,.6)";
    g.strokeRect(1, 1, s - 2, s - 2);
    for (let i = 0; i < 5; i++)
      stain(g, rnd() * s, rnd() * s, 10 + rnd() * 30, "0,0,0", 0.35);
  },
  W,
  R,
);
const PM = (c) => new T.MeshLambertMaterial({ color: c });
const fl = new T.Mesh(
  new T.PlaneGeometry(W * C, R * C),
  COARSE
    ? new T.MeshLambertMaterial({ map: floorTex })
    : new T.MeshPhongMaterial({
        map: floorTex,
        bumpMap: floorTex,
        bumpScale: 1.5,
        specular: 0x2a3a35,
        shininess: 22,
      }),
);
fl.rotation.x = -Math.PI / 2;
fl.position.set((W * C) / 2, 0, (R * C) / 2);
scene.add(fl);
const ce = new T.Mesh(
  new T.PlaneGeometry(W * C, R * C),
  new T.MeshLambertMaterial({ map: ceilTex }),
);
ce.rotation.x = Math.PI / 2;
ce.position.set((W * C) / 2, H, (R * C) / 2);
scene.add(ce);
const doorM = new T.MeshLambertMaterial({
    color: 0x330808,
    emissive: 0x330000,
  }),
  steelM = new T.MeshLambertMaterial({ color: 0x3a3f42 }),
  keyM = new T.MeshLambertMaterial({ color: 0x2b1010 }),
  lockM = PM(0x2c3d37);
const fuseM = new T.MeshBasicMaterial({ color: 0xffd34a }),
  batM = new T.MeshBasicMaterial({ color: 0x55ff88 });
const lockers = [],
  fuses = [],
  bats = [],
  open = [],
  ammos = [],
  props = [],
  doors = [],
  anim = [],
  ints = [],
  levers = [],
  culls = [];
let doorPos;
function plane(w, h, map, x, y, z, ry, tr) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      transparent: !!tr,
      depthWrite: false,
      color: 0xb0b0b0,
    }),
  );
  m.position.set(x, y, z);
  m.rotation.y = ry;
  scene.add(m);
  culls.push(m);
  return m;
}
// ---------- Construção do mapa ----------
let nw = 0;
for (let z = 0; z < R; z++)
  for (let x = 0; x < W; x++) if (MAP[z][x] === "#") nw++;
const walls = new T.InstancedMesh(
  new T.BoxGeometry(C, H, C),
  COARSE
    ? new T.MeshLambertMaterial({ map: wallTex })
    : new T.MeshPhongMaterial({
        map: wallTex,
        bumpMap: wallTex,
        bumpScale: 1.2,
        specular: 0x15201c,
        shininess: 10,
      }),
  nw,
);
walls.frustumCulled = false;
scene.add(walls);
let wi = 0;
const M4 = new T.Matrix4();
const ind = new T.MeshBasicMaterial({ color: 0xff2010 });
for (let z = 0; z < R; z++)
  for (let x = 0; x < W; x++) {
    const ch = cell(x, z),
      X = ctr(x),
      Z = ctr(z);
    if (ch === "#") {
      M4.makeTranslation(X, H / 2, Z);
      walls.setMatrixAt(wi++, M4);
    } else if (ch === "D" || ch === "K" || ch === "V") {
      const m = new T.Mesh(
        new T.BoxGeometry(C, H, C),
        ch === "D" ? doorM : ch === "K" ? keyM : steelM,
      );
      m.position.set(X, H / 2, Z);
      scene.add(m);
      for (const s of [-1, 1]) {
        const i = new T.Mesh(
          new T.BoxGeometry(
            ch === "D" ? 0.5 : 0.05,
            0.5,
            ch === "D" ? 0.05 : 0.5,
          ),
          ind,
        );
        i.position.set(
          ch === "D" ? 0 : s * (C / 2 + 0.03),
          0.3,
          ch === "D" ? s * (C / 2 + 0.03) : 0,
        );
        m.add(i);
      }
      doors.push({ ch, x, z, m, open: 0 });
      if (ch === "D") doorPos = { x: X, z: Z };
    } else {
      open.push([x, z]);
      if (ch === "F") {
        const g = new T.Group();
        g.position.set(X, 0.95, Z);
        const c = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 0.45, 8), fuseM);
        c.rotation.z = 1.2;
        g.add(c);
        const r = new T.Mesh(
          new T.TorusGeometry(0.26, 0.014, 6, 18),
          new T.MeshBasicMaterial({
            color: 0xffd34a,
            transparent: true,
            opacity: 0.6,
          }),
        );
        r.rotation.x = Math.PI / 2;
        g.add(r);
        scene.add(g);
        fuses.push({ x: X, z: Z, m: g, got: 0 });
        anim.push({ m: g, y: 0.95 });
      }
      if (ch === "B") {
        const g = new T.Group();
        g.position.set(X, 0.7, Z);
        g.add(new T.Mesh(new T.BoxGeometry(0.18, 0.4, 0.12), batM));
        scene.add(g);
        bats.push({ x: X, z: Z, m: g, got: 0 });
        anim.push({ m: g, y: 0.7 });
      }
      if (ch === "A") {
        const g = new T.Group();
        g.position.set(X, 0.5, Z);
        g.add(new T.Mesh(new T.BoxGeometry(0.3, 0.16, 0.22), PM(0xc29a35)));
        scene.add(g);
        ammos.push({ x: X, z: Z, m: g, got: 0 });
        anim.push({ m: g, y: 0.5 });
      }
      if (ch === "L") {
        const g = new T.Group();
        g.position.set(X, 0, Z);
        scene.add(g);
        const b = new T.Mesh(new T.BoxGeometry(1.2, 2.2, 1.2), lockM);
        b.position.y = 1.1;
        g.add(b);
        const hg = new T.Group();
        hg.position.set(-0.55, 1.1, 0.62);
        g.add(hg);
        const dm = new T.Mesh(new T.BoxGeometry(1.1, 2.1, 0.06), PM(0x1e2a2a));
        dm.position.x = 0.55;
        hg.add(dm);
        for (let i = 0; i < 3; i++) {
          const s = new T.Mesh(
            new T.BoxGeometry(0.7, 0.03, 0.02),
            PM(0x020303),
          );
          s.position.set(0.55, 0.6 - i * 0.12, 0.04);
          hg.add(s);
        }
        const h = new T.Mesh(new T.BoxGeometry(0.05, 0.3, 0.05), PM(0x778));
        h.position.set(0.95, 0, 0.06);
        hg.add(h);
        lockers.push({ x: X, z: Z, hg });
      }
    }
  }
const DK = doors.find((d) => d.ch === "K"),
  DV = doors.find((d) => d.ch === "V");
doors.K = DK;
doors.V = DV;
// vergas e placas das portas
const sgC = {};
function signTex(t) {
  if (sgC[t]) return sgC[t];
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#1d2523";
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = "#8fa89c";
  g.lineWidth = 3;
  g.strokeRect(3, 3, 250, 58);
  g.fillStyle = "#cfe5d8";
  g.font = "bold 24px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(t, 128, 34);
  return (sgC[t] = new T.CanvasTexture(c));
}
const LR = [
  [0, 1],
  [1, 2],
  [2, -1],
  [-1, 3],
  [3, 4],
  [4, 5],
];
VW.forEach((vx, k) =>
  DR.forEach((dr, b) => {
    const ch = cell(vx, dr);
    if (ch === "K" || ch === "V") return;
    const nm = (c) => (c < 0 ? "CORREDOR" : NM[b][c]);
    const l = new T.Mesh(new T.BoxGeometry(C, 0.6, C), PM(0x1a2220));
    l.position.set(ctr(vx), H - 0.3, ctr(dr));
    scene.add(l);
    culls.push(l);
    plane(
      2.6,
      0.5,
      signTex(nm(LR[k][1])),
      vx * C - 0.03,
      H - 0.35,
      ctr(dr),
      -Math.PI / 2,
    );
    plane(
      2.6,
      0.5,
      signTex(nm(LR[k][0])),
      vx * C + C + 0.03,
      H - 0.35,
      ctr(dr),
      Math.PI / 2,
    );
  }),
);
plane(3, 0.6, signTex("RECEPÇÃO"), ctr(21), H - 0.5, R * C - C - 0.03, 0);
// ---------- Props por tema ----------
function prop(cx, cz, type, rot = 0) {
  const D = {
    bed: [2, 0.5, 0.9, 0x3b3d3a],
    tab: [2.2, 0.95, 0.9, 0x8a8e8c],
    gur: [2, 0.9, 0.7, 0x5a5d5e],
    crate: [1, 1, 1, 0x4a3622],
    wheel: [0.6, 0.9, 0.7, 0x151516],
    barrel: [0.7, 0.9, 0.7, 0x2e2418],
    cab: [3.2, 1.6, 0.6, 0x3d4540],
    chair: [0.8, 1.1, 0.8, 0x241f18],
    boil: [2.4, 2.6, 2.4, 0x3a2018],
    gen: [3, 1.6, 1.4, 0x1f3a2a],
    bench: [2.4, 0.5, 0.6, 0x3a2a1a],
  }[type];
  const g = new T.Group();
  g.position.set(ctr(cx), 0, ctr(cz));
  g.rotation.y = rot;
  const b = new T.Mesh(new T.BoxGeometry(D[0], D[1], D[2]), PM(D[3]));
  b.position.y = D[1] / 2;
  g.add(b);
  if (type === "bed") {
    const t = new T.Mesh(new T.BoxGeometry(1.9, 0.14, 0.85), PM(0x6b6858));
    t.position.y = D[1] + 0.05;
    g.add(t);
  }
  if (type === "gur") {
    const t = new T.Mesh(new T.BoxGeometry(1.7, 0.28, 0.5), PM(0xb5b3a6));
    t.position.y = D[1] + 0.12;
    g.add(t);
    const h = new T.Mesh(new T.SphereGeometry(0.14, 8, 6), PM(0xa8a595));
    h.position.set(0.75, D[1] + 0.3, 0);
    g.add(h);
  }
  if (type === "gen")
    for (let i = 0; i < 3; i++) {
      const l = new T.Mesh(
        new T.BoxGeometry(0.2, 0.1, 0.05),
        new T.MeshBasicMaterial({ color: [0x30ff60, 0xff3020, 0xffb030][i] }),
      );
      l.position.set(-0.6 + i * 0.6, 1.2, 0.72);
      g.add(l);
    }
  if (type === "cab")
    for (let i = 0; i < 4; i++) {
      const l = new T.Mesh(new T.BoxGeometry(0.02, 1.4, 0.02), PM(0x050606));
      l.position.set(-1.2 + i * 0.8, 0.8, 0.31);
      g.add(l);
    }
  if (type === "boil") {
    const c = new T.Mesh(
      new T.CylinderGeometry(1.3, 1.3, 2.7, 12),
      PM(0x4a2a1a),
    );
    c.position.y = 1.35;
    g.add(c);
  }
  scene.add(g);
  culls.push(g);
  const sw = !!(rot % Math.PI);
  props.push({
    x: ctr(cx),
    z: ctr(cz),
    hx: (sw ? D[2] : D[0]) / 2,
    hz: (sw ? D[0] : D[2]) / 2,
  });
}
const TH = {
  ward: [
    ["bed", 1, 0],
    ["bed", 3, 0],
    ["bed", 1, 3],
    ["bed", 3, 3],
  ],
  iso: [
    ["chair", 2, 1],
    ["crate", 0, 0],
  ],
  morg: [
    ["gur", 1, 0],
    ["gur", 3, 0],
    ["gur", 1, 3],
    ["gur", 4, 3],
  ],
  cold: [
    ["gur", 1, 1],
    ["gur", 3, 1],
    ["gur", 1, 3],
    ["gur", 3, 3],
  ],
  vault: [
    ["crate", 0, 0],
    ["crate", 4, 0],
    ["crate", 0, 3],
  ],
  stor: [
    ["crate", 0, 0],
    ["crate", 1, 0],
    ["crate", 0, 1],
    ["barrel", 4, 0],
    ["barrel", 4, 3],
    ["crate", 3, 3],
  ],
  lab: [
    ["tab", 1, 0],
    ["tab", 3, 0],
    ["tab", 2, 3],
    ["cab", 4, 3],
  ],
  auto: [
    ["tab", 1, 1],
    ["tab", 3, 1],
    ["bench", 3, 3],
  ],
  arch: [
    ["cab", 1, 0],
    ["cab", 3, 0],
    ["cab", 1, 3],
    ["cab", 3, 3],
  ],
  elec: [
    ["gen", 3, 3],
    ["cab", 0, 0],
    ["cab", 2, 0],
  ],
  phar: [
    ["cab", 0, 0],
    ["cab", 2, 0],
    ["cab", 4, 0],
    ["tab", 2, 3],
  ],
  med: [
    ["bed", 1, 0],
    ["bed", 3, 0],
    ["tab", 2, 3],
  ],
  sec: [
    ["tab", 2, 0],
    ["cab", 0, 3],
    ["cab", 3, 3],
  ],
  kit: [
    ["tab", 1, 1],
    ["tab", 3, 1],
    ["barrel", 0, 0],
    ["barrel", 4, 3],
  ],
  lau: [
    ["crate", 0, 0],
    ["crate", 4, 0],
    ["barrel", 0, 3],
    ["barrel", 1, 3],
    ["crate", 3, 3],
  ],
  base: [
    ["barrel", 0, 0],
    ["barrel", 1, 0],
    ["barrel", 4, 3],
    ["crate", 4, 0],
    ["crate", 0, 3],
  ],
  boil: [
    ["boil", 2, 1],
    ["barrel", 0, 3],
    ["barrel", 4, 3],
  ],
  vest: [
    ["bench", 1, 0],
    ["bench", 3, 0],
    ["bench", 1, 3],
    ["bench", 3, 3],
  ],
  bath: [
    ["bench", 1, 0],
    ["bench", 3, 0],
    ["tab", 2, 3],
  ],
  gar: [
    ["crate", 0, 0],
    ["crate", 1, 0],
    ["crate", 4, 3],
    ["barrel", 4, 0],
    ["barrel", 0, 3],
  ],
  chap: [
    ["bench", 1, 0],
    ["bench", 3, 0],
    ["bench", 1, 3],
    ["bench", 3, 3],
    ["tab", 2, 1],
  ],
};
for (let b = 0; b < 4; b++)
  for (let c = 0; c < 6; c++)
    (TH[TM[b][c]] || []).forEach(([t, dx, dz]) => {
      const q = at(c, b, dx, dz);
      prop(q[0], q[1], t, (dx + dz) % 2 ? 0 : (Math.PI / 2) * ((c + b) % 2));
    });
[
  ["tab", 12, 22],
  ["tab", 30, 22],
  ["wheel", 16, 22],
  ["wheel", 26, 22],
  ["bench", 5, 22],
  ["bench", 37, 22],
  ["wheel", 3, 21],
  ["crate", 39, 21],
].forEach(([t, x, z], i) => prop(x, z, t, i * 0.7));
[
  ["gur", 20, 6, Math.PI / 2],
  ["barrel", 20, 1],
  ["barrel", 22, 1],
  ["wheel", 22, 10],
  ["gur", 22, 15, Math.PI / 2],
  ["barrel", 20, 16],
].forEach(([t, x, z, r]) => prop(x, z, t, r || 0));
{
  const pp = new T.Mesh(
    new T.CylinderGeometry(0.12, 0.12, 80, 8),
    PM(0x262b2b),
  );
  pp.rotation.x = Math.PI / 2;
  pp.position.set(ctr(20) - 1.5, 2.8, ctr(10));
  scene.add(pp);
}
// ---------- Puzzles estilo ARG: luz negra, Morse, César, velas e alavancas ----------
const LN = ["VERMELHA", "VERDE", "AZUL"],
  LC = [0xff3030, 0x30ff60, 0x3080ff],
  LR2 = ["o que sangra", "o que cura", "o que afoga"];
let hasUV = false,
  uvOn = false,
  order = [],
  seq = [0, 1, 2],
  code = [0, 0, 0, 0],
  journal = [],
  docOpen = false,
  kpOpen = false,
  kpBuf = "",
  hidL = null,
  dyingT = 0,
  runT = 0,
  DIF = 1,
  fearV = 0;
const MORSE = [
    "-----",
    ".----",
    "..---",
    "...--",
    "....-",
    ".....",
    "-....",
    "--...",
    "---..",
    "----.",
  ],
  WORDS = [
    "ZERO",
    "UM",
    "DOIS",
    "TRES",
    "QUATRO",
    "CINCO",
    "SEIS",
    "SETE",
    "OITO",
    "NOVE",
  ];
const mz = (s) => s.replace(/\./g, "·").replace(/-/g, "–"),
  cae = (w, k) =>
    [...w]
      .map((c) => String.fromCharCode(((c.charCodeAt(0) - 65 + k) % 26) + 65))
      .join("");
const NOTES = [
  {
    n: "Ordem de evacuação",
    text: "A energia só volta com os 5 fusíveis no painel da porta norte.\nA sala elétrica (fundo da ala oeste) está trancada com um cadeado de 4 números. A luz negra do perito ficou no LABORATÓRIO.\nSe ele aparecer, mire a lanterna no rosto: a luz o queima. Tiros também o afastam, mas fazem barulho.",
    at: [8, 22],
  },
  { n: "Anotação do Dr. Voss", text: "", at: at(2, 1, 5, 1) },
  {
    n: "Quadro de sinais do plantão",
    text: "Tabela de sinais (enfermagem):\n0  –––––\n1  ·––––\n2  ··–––\n3  ···––\n4  ····–\n5  ·····\n6  –····\n7  ––···\n8  –––··\n9  ––––·",
    at: at(2, 2, 3, 1),
  },
  { n: "Recado do plantão noturno", text: "", at: at(3, 2, 2, 1) },
  { n: "Nota cifrada do arquivo", text: "", at: at(4, 1, 2, 2) },
  { n: "Livro de orações", text: "", at: at(5, 1, 0, 2) },
  {
    n: "Diário do Paciente 13",
    text: "Apagaram as luzes para me proteger… ou para me alimentar? Eu ouço cada passo.\nEscrevi o PRIMEIRO número do cadeado onde só a luz negra enxerga: na minha cela de isolamento (ala oeste, norte).\nFique quieto num armário e eu passo.",
    at: at(1, 0, 0, 1),
  },
];
NOTES.forEach((n, i) => {
  const X = ctr(n.at[0]),
    Z = ctr(n.at[1]),
    m = new T.Mesh(new T.BoxGeometry(0.32, 0.02, 0.42), PM(0xe8e2c8));
  m.position.set(X, 0.9, Z);
  scene.add(m);
  anim.push({ m, y: 0.9 });
  n.read = 0;
  ints.push({
    x: X,
    z: Z,
    r: 2,
    on: () => true,
    label: () => "[E] ler: " + n.n,
    use: () => readNote(n),
  });
});
const UVI = { got: 0, x: ctr(at(2, 1, 1, 2)[0]), z: ctr(at(2, 1, 1, 2)[1]) };
UVI.m = new T.Mesh(
  new T.CylinderGeometry(0.05, 0.05, 0.3, 8),
  new T.MeshBasicMaterial({ color: 0x9a6bff }),
);
UVI.m.rotation.z = 1.2;
UVI.m.position.set(UVI.x, 0.95, UVI.z);
scene.add(UVI.m);
anim.push({ m: UVI.m, y: 0.95 });
ints.push({
  x: UVI.x,
  z: UVI.z,
  r: 2,
  on: () => !UVI.got,
  label: () => "[E] pegar a luz negra",
  use: () => {
    UVI.got = 1;
    hasUV = true;
    UVI.m.visible = false;
    tone(800, 0.1, "square", 0.1, 1200);
    note("Luz negra obtida. Tecla U (ou botão UV) liga e desliga.");
  },
});
ints.push({
  x: ctr(DK.x),
  z: ctr(DK.z),
  r: 4.6,
  on: () => !DK.open,
  label: () => "[E] digitar o código do cadeado (4 dígitos)",
  use: () => openKeypad(),
});
[
  [4, 0, 2, 0],
  [1, 3, 0, 1],
  [3, 0, 5, 2],
].forEach(([c, b, dx, dz], i) => {
  const q = at(c, b, dx, dz),
    X = ctr(q[0]),
    Z = ctr(q[1]);
  const base = new T.Mesh(new T.BoxGeometry(0.5, 1.1, 0.2), PM(0x2a2e30));
  base.position.set(X, 0.55, Z);
  scene.add(base);
  const g = new T.Group();
  g.position.set(X, 0.9, Z + 0.12);
  const s = new T.Mesh(
    new T.CylinderGeometry(0.03, 0.03, 0.5, 6),
    PM(0x888888),
  );
  s.position.y = 0.25;
  g.add(s);
  const kb = new T.Mesh(
    new T.SphereGeometry(0.07, 8, 6),
    new T.MeshBasicMaterial({ color: LC[i] }),
  );
  kb.position.y = 0.5;
  g.add(kb);
  scene.add(g);
  levers.push({ g, pulled: 0, x: X, z: Z });
  props.push({ x: X, z: Z, hx: 0.3, hz: 0.2 });
  ints.push({
    x: X,
    z: Z,
    r: 2,
    on: () => !DV.open,
    label: () => "[E] puxar uma alavanca",
    use: () => pull(i),
  });
});
// velas no altar da capela (quantidade = 4º dígito)
const candles = [];
{
  const q = at(5, 1, 2, 1),
    cx = ctr(q[0]),
    cz = ctr(q[1]);
  for (let i = 0; i < 9; i++) {
    const g = new T.Group();
    g.position.set(
      cx + ((i % 3) - 1) * 0.4,
      0.98,
      cz + (((i / 3) | 0) - 1) * 0.25,
    );
    g.add(
      new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.2, 8), PM(0xe8dcc0)),
    );
    const f = new T.Mesh(
      new T.SphereGeometry(0.035, 6, 6),
      new T.MeshBasicMaterial({ color: 0xffa030 }),
    );
    f.scale.set(1, 1.8, 1);
    f.position.y = 0.15;
    g.add(f);
    scene.add(g);
    candles.push({ g, f });
  }
}
// escrita só visível com luz negra
const uvps = [];
function uvTex(t) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.shadowColor = "#b48cff";
  g.shadowBlur = 10;
  g.fillStyle = "#c9a8ff";
  g.font = "bold 26px Georgia,serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(t, 128, 32);
  return new T.CanvasTexture(c);
}
function uvAt(c, b, t) {
  const r = RX[c],
    z0 = RZ[b];
  for (let z = z0; z < z0 + 4; z++)
    for (let x = r; x < r + RW[c]; x++) {
      if (cell(x, z) !== ".") continue;
      for (const d of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (cell(x + d[0], z + d[1]) === "#") {
          const u = plane(
            2.8,
            0.7,
            uvTex(t),
            ctr(x) + d[0] * (C / 2 - 0.03),
            1.6,
            ctr(z) + d[1] * (C / 2 - 0.03),
            d[0]
              ? d[0] > 0
                ? -Math.PI / 2
                : Math.PI / 2
              : d[1] > 0
                ? Math.PI
                : 0,
            true,
          );
          culls.splice(culls.indexOf(u), 1);
          u.visible = false;
          uvps.push(u);
          return u;
        }
    }
}
const uvMain = uvAt(0, 0, "PRIMEIRO NÚMERO: ?");
[
  [1, 3, "ELE VÊ NO ESCURO"],
  [3, 2, "NÃO CONFIE NA LUZ"],
  [4, 3, "13 13 13"],
  [2, 0, "SAIA ENQUANTO PODE"],
  [5, 2, "ELES ESTÃO AQUI"],
].forEach(([c, b, t]) => uvAt(c, b, t));
function pull(i) {
  const l = levers[i];
  if (l.pulled) return;
  l.pulled = 1;
  order.push(i);
  tone(200, 0.25, "square", 0.15, 100);
  nz(0.15, 0.3, 400);
  if (order[order.length - 1] !== seq[order.length - 1]) {
    setTimeout(() => {
      levers.forEach((q) => (q.pulled = 0));
      order = [];
      tone(90, 0.5, "sawtooth", 0.25, 50);
      note("Errado. As alavancas voltaram.");
    }, 500);
    return;
  }
  if (order.length === 3) {
    openDoor(DV);
    note("Um estrondo ecoa: o cofre da ala leste se abriu.");
  }
}
function openDoor(d, silent) {
  if (d.open) return;
  d.open = 1;
  MAP[d.z][d.x] = ".";
  myMask |= d.ch === "K" ? 32 : 64;
  if (!silent) {
    tone(70, 1.2, "sawtooth", 0.25, 40);
    nz(0.8, 0.3, 300);
  }
}
function readNote(n) {
  if (!n.read) {
    n.read = 1;
    journal.push(n);
  }
  showDoc(n.n, n.text);
}
function showDoc(t, x) {
  $("dt").textContent = t;
  $("dx").textContent = x;
  $("doc").style.display = "block";
  docOpen = true;
}
function closeDoc() {
  $("doc").style.display = "none";
  docOpen = false;
}
$("doc").onclick = closeDoc;
// cadeado numérico
function kpDraw() {
  $("kd").textContent = (kpBuf + "----").slice(0, 4).split("").join(" ");
}
function openKeypad() {
  kpOpen = true;
  kpBuf = "";
  kpDraw();
  $("kp").style.display = "block";
  document.exitPointerLock && document.exitPointerLock();
}
function closeKp() {
  kpOpen = false;
  $("kp").style.display = "none";
}
function kpPress(k) {
  if (k === "OK") {
    if (kpBuf === code.join("")) {
      closeKp();
      openDoor(DK);
      note("Clique! O cadeado se abriu.");
    } else {
      tone(110, 0.4, "sawtooth", 0.2, 60);
      kpBuf = "";
      kpDraw();
      $("kd").style.color = "#e55";
      setTimeout(() => ($("kd").style.color = ""), 300);
    }
    return;
  }
  if (k === "⌫") kpBuf = kpBuf.slice(0, -1);
  else if (kpBuf.length < 4) kpBuf += k;
  tone(600 + (+k || 0) * 40, 0.05, "square", 0.05);
  kpDraw();
}
["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"].forEach((k) => {
  const b = document.createElement("button");
  b.textContent = k;
  b.onclick = () => kpPress(k);
  $("kg").appendChild(b);
});
$("kx").onclick = closeKp;
addEventListener("keydown", (e) => {
  if (!kpOpen) return;
  if (/^Digit\d$/.test(e.code)) kpPress(e.code.slice(5));
  else if (e.code === "Backspace") kpPress("⌫");
  else if (e.code === "Enter") kpPress("OK");
  else if (e.code === "Escape" || e.code === "KeyE") closeKp();
});
function rng32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashS(s) {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function initPuzzle(seed) {
  const r = rng32(seed);
  seq = [0, 1, 2];
  for (let i = 2; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [seq[i], seq[j]] = [seq[j], seq[i]];
  }
  order = [];
  hasUV = false;
  uvOn = false;
  levers.forEach((l) => (l.pulled = 0));
  code = [(r() * 10) | 0, (r() * 10) | 0, (r() * 10) | 0, 1 + ((r() * 9) | 0)];
  NOTES[1].text =
    'Dr. Voss: "O cofre só cede a quem conhece os humores. Primeiro ' +
    LR2[seq[0]] +
    ", depois " +
    LR2[seq[1]] +
    ", por fim " +
    LR2[seq[2]] +
    '. Errou? Tudo recomeça."\n(As alavancas estão na câmara fria, no necrotério e na caldeira.)';
  NOTES[3].text =
    "O plantão da noite anotou o SEGUNDO número do cadeado em sinais:\n\n" +
    mz(MORSE[code[1]]).split("").join(" ") +
    "\n\n(a tabela de sinais está na sala médica)";
  NOTES[4].text =
    "Anotação cifrada. Cada letra avançou 1 casa no alfabeto.\nTERCEIRO número do cadeado, por extenso:\n\n" +
    cae(WORDS[code[2]], 1);
  NOTES[5].text =
    'Livro de orações: "O QUARTO e último número do cadeado é a quantidade de velas acesas no altar desta capela."';
  uvMain.material.map = uvTex("PRIMEIRO NÚMERO: " + code[0]);
  uvMain.material.needsUpdate = true;
  candles.forEach((c, i) => (c.g.visible = i < code[3]));
}
function resetWorld() {
  doors.forEach((d) => {
    if (d.open) {
      d.open = 0;
      MAP[d.z][d.x] = d.ch;
      d.m.position.y = H / 2;
    }
  });
  NOTES.forEach((n) => (n.read = 0));
  UVI.got = 0;
  UVI.m.visible = true;
  hidL = null;
  journal = [];
  seenC.fill(0);
  runT = 0;
  dyingT = 0;
  closeDoc();
  closeKp();
  initPuzzle(coop && roomCode ? hashS(roomCode) : (Math.random() * 1e9) | 0);
}
const fmt = (t) => ((t / 60) | 0) + ":" + ("0" + (t % 60 | 0)).slice(-2);
function obj() {
  if (have >= NF) return "Objetivo: porta norte, no fim do corredor.";
  const a = [];
  if (!DK.open)
    a.push(
      hasUV
        ? "decifre o cadeado da sala elétrica (notas, luz negra, velas)"
        : "ache a luz negra no laboratório",
    );
  if (!DV.open) a.push("abra o cofre (enigma das alavancas)");
  return (
    "Objetivo: " + (a.length ? a.join("; ") + "; " : "") + "ache os fusíveis"
  );
}
// ---------- Decoração: pichações, sangue, poeira ----------
const GT = [
  "NÃO OLHE PARA TRÁS",
  "ELE OUVE TUDO",
  "A LUZ O QUEIMA",
  "SAIA DAQUI",
  "13",
  "CALEM-SE",
  "NÃO CORRA",
  "TODOS MORRERAM",
];
function grTex(t) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(120,10,10,.92)";
  g.font = "bold 28px Georgia,serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.save();
  g.translate(128, 30);
  g.rotate((rnd() - 0.5) * 0.12);
  g.fillText(t, 0, 0);
  g.restore();
  for (let i = 0; i < 5; i++) g.fillRect(rnd() * 256, 40, 2, 8 + rnd() * 14);
  return new T.CanvasTexture(c);
}
for (let i = 0, n = 0; n < 26 && i < 800; i++) {
  const q = open[(rnd() * open.length) | 0],
    x = q[0],
    z = q[1];
  const ds = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].filter((d) => cell(x + d[0], z + d[1]) === "#");
  if (!ds.length || z > 20) continue;
  const d = ds[(rnd() * ds.length) | 0];
  plane(
    2.6,
    0.65,
    grTex(GT[n % GT.length]),
    ctr(x) + d[0] * (C / 2 - 0.03),
    1.7,
    ctr(z) + d[1] * (C / 2 - 0.03),
    d[0] ? (d[0] > 0 ? -Math.PI / 2 : Math.PI / 2) : d[1] > 0 ? Math.PI : 0,
    true,
  );
  n++;
}
const bdT = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  stain(g, 64, 64, 60, "90,8,8", 0.85);
  for (let i = 0; i < 6; i++)
    stain(g, 30 + rnd() * 70, 30 + rnd() * 70, 6 + rnd() * 16, "70,5,5", 0.8);
  return new T.CanvasTexture(c);
})();
for (let i = 0; i < 40; i++) {
  const q = open[(rnd() * open.length) | 0],
    s = 1 + rnd() * 1.4,
    m = new T.Mesh(
      new T.PlaneGeometry(s, s),
      new T.MeshBasicMaterial({
        map: bdT,
        transparent: true,
        depthWrite: false,
        color: 0x888888,
      }),
    );
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rnd() * 6;
  m.position.set(
    ctr(q[0]) + rnd() * 3 - 1.5,
    0.015,
    ctr(q[1]) + rnd() * 3 - 1.5,
  );
  scene.add(m);
  culls.push(m);
}
const DN = COARSE ? 120 : 260,
  dg = new T.BufferGeometry(),
  dp = new Float32Array(DN * 3);
for (let i = 0; i < DN; i++) {
  dp[i * 3] = rnd() * 16 - 8;
  dp[i * 3 + 1] = rnd() * 3;
  dp[i * 3 + 2] = rnd() * 16 - 8;
}
dg.setAttribute("position", new T.BufferAttribute(dp, 3));
const dust = new T.Points(
  dg,
  new T.PointsMaterial({
    color: 0xaabbb0,
    size: 0.04,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  }),
);
dust.frustumCulled = false;
scene.add(dust);
function dustTick(dt) {
  dust.position.set(p.x, 0, p.z);
  const t = performance.now() / 3000;
  for (let i = 0; i < DN; i++) {
    dp[i * 3 + 1] += dt * 0.05;
    dp[i * 3] += Math.sin(i + t) * dt * 0.05;
    if (dp[i * 3 + 1] > 3) dp[i * 3 + 1] = 0;
  }
  dg.attributes.position.needsUpdate = true;
}
// ---------- Luzes (8 reais seguem o jogador entre 31 lâmpadas) ----------
const lamps = [],
  pool = [];
const LT = {
  cold: 0x6a9ae0,
  boil: 0xd8742a,
  elec: 0xd8b040,
  vault: 0xb04040,
  iso: 0x9a7ad0,
  morg: 0x7fc0e0,
  auto: 0xe8f0e8,
};
function addLamp(x, z, col, base, fl) {
  lamps.push({ x, z, col, base, fl, ft: 0 });
  const hl = new T.Sprite(
    new T.SpriteMaterial({
      map: glowT,
      color: col,
      transparent: true,
      opacity: 0.5,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  hl.scale.set(3.2, 3.2, 1);
  hl.position.set(x, H - 0.25, z);
  scene.add(hl);
  culls.push(hl);
  const f = new T.Mesh(
    new T.BoxGeometry(1, 0.06, 0.25),
    new T.MeshBasicMaterial({ color: col }),
  );
  f.position.set(x, H - 0.05, z);
  scene.add(f);
  culls.push(f);
}
for (let b = 0; b < 4; b++)
  for (let c = 0; c < 6; c++) {
    const r = at(c, b, 0, 0),
      k = TM[b][c];
    addLamp(
      ctr(r[0]) + ((RW[c] - 1) * C) / 2,
      ctr(r[1]) + 1.5 * C,
      LT[k] || 0x7fd0b0,
      k === "vault" || k === "cold" ? 1.4 : 1.9,
      (b + c) % 3 === 0,
    );
  }
for (const z of DR)
  addLamp(ctr(21), ctr(z), 0x7fd0b0, 2.1, z === 8 || z === 18);
for (const x of [8, 21, 34]) addLamp(ctr(x), ctr(22), 0x7fd0b0, 2, x === 21);
for (let i = 0; i < 8; i++) {
  const l = new T.PointLight(0xffffff, 1, 14, 1.4);
  scene.add(l);
  pool.push(l);
}
let lampT = 0;
function lampTick(dt) {
  lampT -= dt;
  if (lampT <= 0) {
    lampT = 0.4;
    const s = lamps
      .map((l) => [Math.hypot(l.x - p.x, l.z - p.z), l])
      .sort((a, b) => a[0] - b[0]);
    pool.forEach((pl, i) => {
      pl.userData.lamp = s[i][1];
    });
    for (const o of culls)
      o.visible = Math.hypot(o.position.x - p.x, o.position.z - p.z) < 40;
  }
  for (const l of lamps) {
    if (l.ft > 0) l.ft -= dt;
    else if (l.fl && Math.random() < 0.004) {
      l.ft = 0.3 + Math.random() * 0.4;
      if (Math.hypot(l.x - p.x, l.z - p.z) < 14) nz(0.05, 0.2, 3000);
    }
  }
  for (const pl of pool) {
    const l = pl.userData.lamp;
    if (!l) continue;
    pl.position.set(l.x, 2.8, l.z);
    pl.color.setHex(l.col);
    pl.intensity = l.base * (l.ft > 0 && Math.random() < 0.5 ? 0.08 : 1);
  }
}
// ---------- Animações, minimapa e ambiente ----------
function animTick(dt, t) {
  for (const a of anim) {
    a.m.position.y = a.y + Math.sin(t * 2 + a.m.id) * 0.05;
    a.m.rotation.y += dt * 1.2;
  }
  for (const l of lockers)
    l.hg.rotation.y +=
      ((hidL === l ? -1.7 : 0) - l.hg.rotation.y) * Math.min(1, dt * 6);
  for (const d of doors) {
    const ty = H / 2 + (d.open ? H + 0.2 : 0);
    d.m.position.y += (ty - d.m.position.y) * Math.min(1, dt * 1.6);
  }
  for (const l of levers)
    l.g.rotation.z +=
      ((l.pulled ? -0.9 : 0.9) - l.g.rotation.z) * Math.min(1, dt * 8);
  for (const u of uvps) u.visible = uvOn;
  for (const c of candles) c.f.scale.y = 1.8 + 0.4 * Math.sin(t * 9 + c.g.id);
}
const mmc = $("mm").getContext("2d"),
  seenC = new Uint8Array(W * R);
let mmT = 0,
  mmOn = true;
function toggleMap() {
  mmOn = !mmOn;
  $("mm").style.display = mmOn ? "block" : "none";
}
function toggleJournal() {
  if (docOpen) {
    closeDoc();
    return;
  }
  showDoc(
    "DIÁRIO",
    (journal.length
      ? journal.map((n) => "• " + n.n + ":\n" + n.text).join("\n\n")
      : "Nenhuma anotação lida ainda.") +
      "\n\n" +
      obj(),
  );
}
function mapTick(dt) {
  const q = cc(p.x, p.z);
  for (let dz = -3; dz <= 3; dz++)
    for (let dx = -3; dx <= 3; dx++) {
      const x = q[0] + dx,
        z = q[1] + dz;
      if (x >= 0 && z >= 0 && x < W && z < R && dx * dx + dz * dz <= 10)
        seenC[z * W + x] = 1;
    }
  mmT -= dt;
  if (mmT > 0 || !mmOn) return;
  mmT = 0.2;
  const s = 4;
  mmc.clearRect(0, 0, 172, 100);
  for (let z = 0; z < R; z++)
    for (let x = 0; x < W; x++) {
      if (!seenC[z * W + x]) continue;
      const c = cell(x, z);
      mmc.fillStyle =
        c === "#"
          ? "#35423d"
          : c === "K"
            ? "#c33"
            : c === "V"
              ? "#c82"
              : c === "D"
                ? "#3c6"
                : "#111a17";
      mmc.fillRect(x * s, z * s, s, s);
    }
  for (const f of fuses) {
    const k = cc(f.x, f.z);
    if (!f.got && seenC[k[1] * W + k[0]]) {
      mmc.fillStyle = "#fd4";
      mmc.fillRect((f.x / C) * s - 2, (f.z / C) * s - 2, 4, 4);
    }
  }
  for (const id in remotes) {
    const a = remotes[id];
    mmc.fillStyle = "#6cf";
    mmc.fillRect((a.tx / C) * s - 2, (a.tz / C) * s - 2, 4, 4);
  }
  mmc.save();
  mmc.translate((p.x / C) * s, (p.z / C) * s);
  mmc.rotate(-yaw);
  mmc.fillStyle = "#fff";
  mmc.beginPath();
  mmc.moveTo(0, -5);
  mmc.lineTo(3, 3);
  mmc.lineTo(-3, 3);
  mmc.fill();
  mmc.restore();
}
let ambT = 6;
function ambTick(dt) {
  if (!ac) return;
  ambT -= dt;
  if (ambT > 0) return;
  ambT = 5 + Math.random() * 10;
  const r = Math.random();
  if (r < 0.3) {
    const f = 200 + Math.random() * 500;
    tone(f, 0.7, "sine", 0.05, f * 0.7);
    nz(0.25, 0.07, 2500);
  } else if (r < 0.55) {
    tone(1700, 0.06, "sine", 0.05, 800);
    setTimeout(() => tone(1500, 0.05, "sine", 0.03, 700), 180);
  } else if (r < 0.8) {
    tone(110 + Math.random() * 50, 2.5, "sawtooth", 0.025, 70);
  } else {
    nz(1, 0.05, 400);
    tone(300, 0.9, "triangle", 0.02, 160);
  }
}
function deathCam(dt) {
  const tx = m.x - p.x,
    tz = m.z - p.z;
  let dy = Math.atan2(-tx, -tz) - yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  yaw += dy * Math.min(1, dt * 8);
  pitch += (0.5 - pitch) * Math.min(1, dt * 3);
  cam.position.y += (0.55 - cam.position.y) * Math.min(1, dt * 3);
  cam.rotation.set(pitch, yaw, 0);
}
// Arma
let ammo = 6,
  reserve = 6,
  gcd = 0,
  reloadT = 0,
  flashT = 0,
  mhp = 3,
  banT = 0,
  recoil = 0,
  bonus = 0;
const gun = new T.Group(),
  GM = PM(0x1c1c20);
{
  const br = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.3, 8), GM);
  br.rotation.x = Math.PI / 2;
  br.position.set(0, 0.03, -0.2);
  gun.add(br);
  const fr = new T.Mesh(new T.BoxGeometry(0.05, 0.08, 0.2), GM);
  fr.position.set(0, 0, -0.05);
  gun.add(fr);
  const dr = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.09, 10), GM);
  dr.rotation.x = Math.PI / 2;
  dr.position.set(0, 0.01, -0.06);
  gun.add(dr);
  const gr = new T.Mesh(new T.BoxGeometry(0.04, 0.14, 0.06), PM(0x4a2a14));
  gr.position.set(0, -0.1, 0.06);
  gr.rotation.x = 0.35;
  gun.add(gr);
}
const gflash = new T.Mesh(
  new T.SphereGeometry(0.06, 6, 6),
  new T.MeshBasicMaterial({ color: 0xffcc77 }),
);
gflash.position.set(0, 0.03, -0.4);
gflash.visible = false;
gun.add(gflash);
gun.position.set(0.24, -0.22, -0.45);
cam.add(gun);
function farCell() {
  let b = open[0],
    bd = 0;
  for (const c of open) {
    const d = Math.hypot(ctr(c[0]) - p.x, ctr(c[1]) - p.z);
    if (d > bd) {
      bd = d;
      b = c;
    }
  }
  return b;
}
function hurt() {
  mhp--;
  tone(300, 0.2, "sawtooth", 0.2, 120);
  if (mhp <= 0) {
    st = "banished";
    banT = 25;
    mon.visible = false;
    const c = farCell();
    m.x = ctr(c[0]);
    m.z = ctr(c[1]);
    note("A criatura sumiu nas sombras… por enquanto.");
    return;
  }
  setSt("flee", 5);
}
function shoot() {
  if (!running || hidden || reloadT > 0 || gcd > 0) return;
  if (ammo <= 0) {
    tone(1200, 0.04, "square", 0.08);
    gcd = 0.3;
    if (reserve > 0) reload();
    return;
  }
  ammo--;
  gcd = 0.55;
  flashT = 0.07;
  gflash.visible = true;
  recoil = 1;
  tone(110, 0.35, "sawtooth", 0.4, 35);
  nz(0.25, 0.7, 900);
  nz(0.12, 0.4, 200);
  let hit = false;
  if (banT <= 0) {
    const dir = new T.Vector3();
    cam.getWorldDirection(dir);
    const hv = new T.Vector3(m.x - p.x, 1.1 - 1.6, m.z - p.z),
      hd = hv.length();
    hv.normalize();
    const dt0 = hv.dot(dir);
    if (
      hd < 30 &&
      dt0 > 0 &&
      hd * Math.sin(Math.acos(Math.min(1, dt0))) < 0.7 &&
      LOS(p.x, p.z, m.x, m.z)
    ) {
      hit = true;
      if (AUTH) hurt();
      else hitN++;
    } else if (AUTH) {
      if (
        st !== "chase" &&
        st !== "flee" &&
        Math.hypot(m.x - p.x, m.z - p.z) < 40
      ) {
        tgt = cc(p.x, p.z);
        setSt("investigate");
      }
    } else shN++;
  }
}
function reload() {
  if (reloadT > 0 || ammo >= 6 || reserve <= 0) return;
  reloadT = 1.6;
  nz(0.1, 0.3, 1800);
}
function gunUpdate(dt) {
  netTick(dt);
  breathUpdate(dt);
  gcd = Math.max(0, gcd - dt);
  recoil = Math.max(0, recoil - dt * 6);
  if (reloadT > 0) {
    reloadT -= dt;
    if (reloadT <= 0) {
      const n = Math.min(6 - ammo, reserve);
      ammo += n;
      reserve -= n;
    }
  }
  gun.position.set(
    0.24,
    -0.22 + (reloadT > 0 ? -0.12 : 0),
    -0.45 + recoil * 0.07,
  );
  gun.rotation.x = recoil * 0.25 + (reloadT > 0 ? -0.5 : 0);
  gun.visible = !hidden;
  if (flashT > 0) {
    flashT -= dt;
    if (flashT <= 0) gflash.visible = false;
  }
  if (banT > 0) {
    banT -= dt;
    if (banT <= 0) {
      const c = farCell();
      m.x = ctr(c[0]);
      m.z = ctr(c[1]);
      mon.visible = true;
      mhp = 3;
      bonus += 0.3;
      st = "patrol";
      tgt = null;
      note("Algo voltou a respirar nos corredores…");
    }
  }
}
addEventListener("mousedown", (e) => {
  if (e.button === 0 && document.pointerLockElement) shoot();
});

const dl = new T.PointLight(0xff2010, 1.2, 9, 1.6);
dl.position.set(doorPos.x, 2, doorPos.z + 3);
scene.add(dl);
const spot = new T.SpotLight(0xdfffee, 3.6, 32, 0.42, 0.35, 1);
spot.position.set(0, -0.1, 0);
cam.add(spot);
const tg = new T.Object3D();
tg.position.set(0, 0, -5);
cam.add(tg);
spot.target = tg;
// Criatura v3: Paciente 13 (pele texturizada, caixa torácica exposta, boca costurada, dedos articulados)
const skT = mkTex(
  256,
  (g, s) => {
    g.fillStyle = "#8f8b7e";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++)
      stain(
        g,
        rnd() * s,
        rnd() * s,
        8 + rnd() * 26,
        rnd() < 0.5 ? "60,70,80" : "110,90,80",
        0.22,
      );
    g.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      g.strokeStyle =
        rnd() < 0.6 ? "rgba(90,60,110,.55)" : "rgba(120,30,30,.5)";
      g.beginPath();
      let x = rnd() * s,
        y = rnd() * s;
      g.moveTo(x, y);
      for (let k = 0; k < 7; k++) {
        x += rnd() * 22 - 11;
        y += rnd() * 22 - 11;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 10; i++)
      stain(g, rnd() * s, rnd() * s, 4 + rnd() * 8, "60,10,10", 0.6);
  },
  1,
  1,
);
const mon = new T.Group(),
  sk = COARSE
    ? new T.MeshLambertMaterial({ map: skT })
    : new T.MeshPhongMaterial({ map: skT, specular: 0x554a4a, shininess: 40 }),
  bone = new T.MeshPhongMaterial({ color: 0xcdc7ac, shininess: 20 }),
  dark = new T.MeshBasicMaterial({ color: 0x000000 }),
  rag = new T.MeshLambertMaterial({ color: 0x56604f, side: T.DoubleSide }),
  eyeM = new T.MeshBasicMaterial({ color: 0xff2200 }),
  bl = new T.MeshLambertMaterial({ color: 0x3a0606 }),
  flesh = new T.MeshLambertMaterial({ color: 0x5a1414 });
const part = (g, mt, x, y, z, p = mon) => {
  const o = new T.Mesh(g, mt);
  o.position.set(x, y, z);
  p.add(o);
  return o;
};
const jag = (g, a) => {
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++)
    P.setXYZ(
      i,
      P.getX(i) + (Math.random() - 0.5) * a,
      P.getY(i) + (Math.random() - 0.5) * a,
      P.getZ(i) + (Math.random() - 0.5) * a,
    );
  g.computeVertexNormals();
  return g;
};
const rags = [],
  hair = [],
  fing = [];
const body = new T.Group();
body.position.set(0, 1.15, 0);
body.rotation.x = 0.4;
mon.add(body);
part(jag(new T.SphereGeometry(0.16, 10, 8), 0.02), sk, 0, 0, 0, body).scale.set(
  1,
  0.85,
  0.8,
);
part(new T.CylinderGeometry(0.075, 0.1, 0.5, 8), sk, 0, 0.28, 0, body);
part(
  jag(new T.SphereGeometry(0.23, 12, 10), 0.03),
  sk,
  0,
  0.75,
  0,
  body,
).scale.set(0.75, 1.05, 0.55);
part(new T.BoxGeometry(0.16, 0.34, 0.05), flesh, 0, 0.66, 0.11, body);
for (let i = 0; i < 7; i++) {
  const r = part(
    new T.TorusGeometry(0.18 - i * 0.004, 0.011, 5, 14, Math.PI * 1.55),
    bone,
    0,
    0.5 + i * 0.07,
    0,
    body,
  );
  r.rotation.x = Math.PI / 2;
  r.rotation.z = 2.27;
  r.scale.set(1, 0.8, 1);
}
for (let i = 0; i < 11; i++)
  part(
    new T.SphereGeometry(0.026, 6, 5),
    bone,
    0,
    0.02 + i * 0.09,
    -0.12 - Math.sin((i / 10) * Math.PI) * 0.05,
    body,
  );
for (let i = 0; i < 7; i++) {
  const sp = part(
    new T.ConeGeometry(0.03, 0.13, 5),
    bone,
    0,
    0.15 + i * 0.12,
    -0.19,
    body,
  );
  sp.rotation.x = -Math.PI / 2;
}
for (let i = 0; i < 9; i++) {
  const a = (i * Math.PI * 2) / 9,
    pv = new T.Group();
  pv.position.set(Math.sin(a) * 0.17, 0.1, Math.cos(a) * 0.17);
  pv.rotation.y = a;
  body.add(pv);
  const h = 0.5 + rnd() * 0.4;
  part(jag(new T.PlaneGeometry(0.13, h, 1, 3), 0.04), rag, 0, -h / 2, 0, pv);
  rags.push(pv);
}
let nk = body;
for (let i = 0; i < 3; i++) {
  const g = new T.Group();
  g.position.set(0, i ? 0.2 : 0.98, i ? 0.05 : 0);
  nk.add(g);
  part(new T.CylinderGeometry(0.045, 0.055, 0.22, 7), sk, 0, 0.1, 0, g);
  g.rotation.x = 0.25;
  nk = g;
}
const head = new T.Group();
head.position.set(0, 0.22, 0.03);
nk.add(head);
part(
  jag(new T.SphereGeometry(0.17, 12, 10), 0.02),
  sk,
  0,
  0.1,
  0,
  head,
).scale.set(0.75, 1.5, 0.95);
part(new T.BoxGeometry(0.2, 0.04, 0.06), sk, 0, 0.17, 0.14, head);
for (const s of [-1, 1]) {
  part(new T.SphereGeometry(0.055, 8, 6), dark, s * 0.065, 0.12, 0.13, head);
  part(new T.SphereGeometry(0.028, 8, 6), eyeM, s * 0.065, 0.12, 0.165, head);
  part(
    new T.SphereGeometry(0.035, 6, 6),
    flesh,
    s * 0.08,
    -0.02,
    0.12,
    head,
  ).scale.set(0.6, 1.3, 0.5);
}
const jaw = new T.Group();
jaw.position.set(0, -0.12, 0.02);
head.add(jaw);
part(new T.BoxGeometry(0.12, 0.04, 0.16), sk, 0, -0.06, 0.07, jaw);
for (let i = 0; i < 7; i++) {
  part(
    new T.ConeGeometry(0.01, 0.06, 4),
    bone,
    -0.05 + i * 0.0167,
    -0.02,
    0.14,
    jaw,
  );
  part(
    new T.ConeGeometry(0.01, 0.07, 4),
    bone,
    -0.05 + i * 0.0167,
    -0.07,
    0.155,
    head,
  ).rotation.x = Math.PI;
}
for (let i = 0; i < 6; i++)
  part(
    new T.CylinderGeometry(0.003, 0.003, 0.09, 4),
    dark,
    -0.05 + i * 0.02,
    -0.1,
    0.165,
    head,
  );
for (const s of [-1, 1])
  part(
    new T.CylinderGeometry(0.009, 0.004, 0.5, 5),
    bl,
    s * 0.03,
    -0.3,
    0.1,
    jaw,
  );
for (let i = 0; i < 8; i++) {
  const h = new T.Group();
  h.position.set((i - 3.5) * 0.03, 0.25, -0.1);
  head.add(h);
  part(new T.CylinderGeometry(0.004, 0.002, 0.5, 4), dark, 0, -0.25, 0, h);
  hair.push(h);
}
const arms = [-1, 1].map((s) => {
  const g = new T.Group();
  g.position.set(s * 0.27, 0.9, 0.02);
  body.add(g);
  part(new T.SphereGeometry(0.05, 8, 6), bone, 0, 0, 0, g);
  part(new T.CylinderGeometry(0.04, 0.032, 0.8, 7), sk, 0, -0.4, 0, g);
  const el = new T.Group();
  el.position.set(0, -0.8, 0);
  el.rotation.x = -0.25;
  g.add(el);
  part(new T.SphereGeometry(0.04, 8, 6), bone, 0, 0, 0, el);
  part(new T.CylinderGeometry(0.032, 0.022, 0.85, 7), sk, 0, -0.42, 0, el);
  const wr = new T.Group();
  wr.position.set(0, -0.85, 0);
  el.add(wr);
  part(new T.BoxGeometry(0.07, 0.12, 0.03), sk, 0, -0.06, 0, wr);
  for (let i = 0; i < 4; i++) {
    const f1 = new T.Group();
    f1.position.set(-0.03 + i * 0.02, -0.12, 0);
    wr.add(f1);
    part(new T.CylinderGeometry(0.009, 0.007, 0.16, 5), sk, 0, -0.08, 0, f1);
    const f2 = new T.Group();
    f2.position.set(0, -0.16, 0);
    f1.add(f2);
    part(new T.CylinderGeometry(0.007, 0.004, 0.16, 5), sk, 0, -0.08, 0, f2);
    part(new T.ConeGeometry(0.006, 0.07, 4), bone, 0, -0.19, 0, f2).rotation.x =
      Math.PI;
    fing.push(f1, f2);
  }
  part(new T.PlaneGeometry(0.06, 0.6), rag, 0, -0.3, 0.04, wr);
  return g;
});
{
  const iv = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        new T.Vector3(0, 0, 0),
        new T.Vector3(0.1, -0.4, 0.1),
        new T.Vector3(0.05, -0.9, 0.3),
        new T.Vector3(0.1, -1.3, 0.5),
      ]),
      12,
      0.008,
      5,
    ),
    new T.MeshLambertMaterial({ color: 0xaa4444 }),
  );
  iv.position.set(0.03, -0.5, 0);
  arms[0].add(iv);
}
const legs = [-1, 1].map((s) => {
  const g = new T.Group();
  g.position.set(s * 0.11, 1.0, 0);
  mon.add(g);
  part(new T.SphereGeometry(0.06, 8, 6), bone, 0, 0, 0, g);
  part(
    new T.CylinderGeometry(0.065, 0.045, 0.55, 7),
    sk,
    0,
    -0.25,
    0.05,
    g,
  ).rotation.x = -0.25;
  const kn = new T.Group();
  kn.position.set(0, -0.5, 0.12);
  g.add(kn);
  part(new T.SphereGeometry(0.05, 8, 6), bone, 0, 0, 0, kn);
  part(
    new T.CylinderGeometry(0.045, 0.025, 0.5, 7),
    sk,
    0,
    -0.26,
    -0.08,
    kn,
  ).rotation.x = 0.35;
  for (let i = -1; i <= 1; i++)
    part(
      new T.ConeGeometry(0.012, 0.12, 4),
      bone,
      i * 0.03,
      -0.5,
      0.03,
      kn,
    ).rotation.x = Math.PI / 2;
  part(new T.TorusGeometry(0.04, 0.012, 5, 8), dark, 0, -0.2, -0.06, kn);
  return g;
});
mon.scale.setScalar(1.15);
const mlight = new T.PointLight(0xff2200, 0.5, 4);
mlight.position.set(0, 2, 0.3);
mon.add(mlight);
scene.add(mon);
// Estado
let p,
  yaw,
  pitch,
  bat,
  stam,
  have,
  flash,
  hidden,
  running = false,
  over = false,
  bobT,
  moving,
  noiseL,
  m,
  st,
  stT,
  tgt,
  tgt2,
  lastSeen,
  lost,
  cd,
  expose,
  hbT,
  stepT,
  rolled,
  noteT = 0;
let jumpY = 0,
  jumpV = 0,
  jumpCount = 0;
const JUMP_POWER = 6.2,
  GRAVITY = 17;
const keys = {};
function reset() {
  p = { x: ctr(21), z: ctr(23) };
  yaw = 0;
  pitch = 0;
  jumpY = 0;
  jumpV = 0;
  jumpCount = 0;
  bat = 100;
  stam = 100;
  have = 0;
  ammo = 6;
  reserve = 6;
  mhp = 3;
  banT = 0;
  reloadT = 0;
  gcd = 0;
  bonus = 0;
  mon.visible = true;
  myMask = 0;
  dead = false;
  flash = true;
  hidden = false;
  bobT = 0;
  moving = false;
  noiseL = 0;
  m = { x: ctr(21), z: ctr(9) };
  st = "patrol";
  stT = 0;
  tgt = null;
  tgt2 = null;
  lost = 0;
  cd = 0;
  expose = 0;
  hbT = 0;
  stepT = 0;
  rolled = 0;
  fuses.forEach((f) => {
    f.got = 0;
    f.m.visible = true;
  });
  bats.forEach((b) => {
    b.got = 0;
    b.m.visible = true;
  });
  ammos.forEach((a) => {
    a.got = 0;
    a.m.visible = true;
  });
  doorM.emissive.setHex(0x330000);
  dl.color.setHex(0xff2010);
  resetWorld();
}
// Áudio procedural
let ac, mg;
function initAudio() {
  if (ac) return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  mg = ac.createGain();
  mg.gain.value = $("vol").value / 100;
  mg.connect(ac.destination);
  [48, 50.3, 96.5].forEach((f) => {
    const o = ac.createOscillator(),
      g = ac.createGain(),
      lp = ac.createBiquadFilter();
    o.type = "sawtooth";
    o.frequency.value = f;
    lp.frequency.value = 150;
    g.gain.value = 0.022;
    o.connect(lp);
    lp.connect(g);
    g.connect(mg);
    o.start();
  });
}
function tone(f, d, ty, v, f2) {
  if (!ac) return;
  const t = ac.currentTime,
    o = ac.createOscillator(),
    g = ac.createGain();
  o.type = ty;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g);
  g.connect(mg);
  o.start(t);
  o.stop(t + d);
}
function nz(d, v, fr) {
  if (!ac) return;
  const n = (ac.sampleRate * d) | 0,
    b = ac.createBuffer(1, n, ac.sampleRate),
    a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = b;
  f.type = "bandpass";
  f.frequency.value = fr;
  g.gain.value = v;
  s.connect(f);
  f.connect(g);
  g.connect(mg);
  s.start();
}
const growl = () => {
    tone(90, 1.3, "sawtooth", 0.25, 38);
    tone(140, 1, "square", 0.07, 55);
  },
  screech = () => tone(1500, 0.9, "sawtooth", 0.18, 260);
// Utilidades
function LOS(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az),
    n = Math.ceil(d / 0.6);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (
      solid(
        Math.floor((ax + (bx - ax) * t) / C),
        Math.floor((az + (bz - az) * t) / C),
      )
    )
      return false;
  }
  return true;
}
function hit(x, z) {
  const r = 0.35;
  for (let cx = Math.floor((x - r) / C); cx <= Math.floor((x + r) / C); cx++)
    for (let cz = Math.floor((z - r) / C); cz <= Math.floor((z + r) / C); cz++)
      if (solid(cx, cz)) return true;
  for (const l of lockers)
    if (Math.abs(x - l.x) < 0.6 + r && Math.abs(z - l.z) < 0.6 + r) return true;
  for (const q of props)
    if (Math.abs(x - q.x) < q.hx + r && Math.abs(z - q.z) < q.hz + r)
      return true;
  return false;
}
function bfs(a, b) {
  if (a[0] == b[0] && a[1] == b[1]) return null;
  const k = (c) => c[1] * W + c[0],
    prev = new Map([[k(a), null]]),
    q = [a];
  while (q.length) {
    const c = q.shift();
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = [c[0] + dx, c[1] + dz];
      if (prev.has(k(n)) || solid(n[0], n[1])) continue;
      prev.set(k(n), c);
      if (n[0] == b[0] && n[1] == b[1]) {
        let cur = n,
          pr = c;
        while (pr && !(pr[0] == a[0] && pr[1] == a[1])) {
          cur = pr;
          pr = prev.get(k(pr));
        }
        return cur;
      }
      q.push(n);
    }
  }
  return null;
}
function mv(tx, tz, sp, dt) {
  const dx = tx - m.x,
    dz = tz - m.z,
    d = Math.hypot(dx, dz);
  if (d < 0.05) return;
  const s = Math.min(d, sp * dt);
  m.x += (dx / d) * s;
  m.z += (dz / d) * s;
  mon.rotation.y = Math.atan2(dx, dz);
}
function go(c, sp, dt) {
  const nx = bfs(cc(m.x, m.z), c);
  if (!nx) {
    return true;
  }
  mv(ctr(nx[0]), ctr(nx[1]), sp, dt);
  return false;
}
const pick = () => open[(Math.random() * open.length) | 0];
function near() {
  const mc = cc(m.x, m.z),
    o = open.filter(
      (c) => Math.abs(c[0] - mc[0]) + Math.abs(c[1] - mc[1]) <= 5,
    );
  return o[(Math.random() * o.length) | 0] || pick();
}
function setSt(s, t = 0) {
  st = s;
  stT = t;
  if (s === "chase") growl();
  if (s === "flee") {
    screech();
    let b = null,
      bd = 0;
    for (let i = 0; i < 12; i++) {
      const c = pick(),
        d = Math.hypot(ctr(c[0]) - p.x, ctr(c[1]) - p.z);
      if (d > bd) {
        bd = d;
        b = c;
      }
    }
    tgt = b;
  }
}
function note(t) {
  $("note").textContent = t;
  noteT = 4;
}
function end(win) {
  if (coop && !win) {
    if (dead) return;
    dead = true;
    note("Você foi pego! Espere seus colegas…");
    tone(60, 1.2, "sawtooth", 0.4, 25);
    return;
  }
  running = false;
  over = true;
  document.exitPointerLock && document.exitPointerLock();
  const show = () => {
    $("t").textContent = win ? "VOCÊ ESCAPOU" : "FIM";
    let ex = "";
    if (win) {
      let b = 0;
      try {
        b = +localStorage.getItem("n13best") || 0;
        if (!b || runT < b) {
          localStorage.setItem("n13best", "" + (runT | 0));
          b = runT | 0;
        }
      } catch (e) {}
      ex = "<br>Tempo: " + fmt(runT) + (b ? " · Melhor: " + fmt(b) : "");
    }
    $("d").innerHTML =
      (win
        ? "A porta se abre para a noite. Atrás de você, algo ainda respira no escuro."
        : "A criatura te alcançou. A gaveta 13 estava esperando.") + ex;
    $("b").textContent = "TENTAR DE NOVO";
    $("ov").style.display = "flex";
  };
  if (win) show();
  else {
    dyingT = 1.5;
    tone(60, 1.4, "sawtooth", 0.5, 25);
    setTimeout(show, 1500);
  }
}
function jump() {
  if (!running || hidden || dead || docOpen || kpOpen || jumpY > 0.02) return;
  jumpV = JUMP_POWER;
  jumpCount++;
  tone(190, 0.09, "sine", 0.06, 300);
}
function interact() {
  if (kpOpen) return;
  if (docOpen) {
    closeDoc();
    return;
  }
  if (hidden) {
    hidden = false;
    hidL = null;
    $("vig").className = "";
    return;
  }
  for (const l of lockers)
    if (Math.hypot(p.x - l.x, p.z - l.z) < 2.4) {
      hidden = true;
      hidL = l;
      $("vig").className = "h";
      return;
    }
  for (const f of fuses)
    if (!f.got && Math.hypot(p.x - f.x, p.z - f.z) < 2.2) {
      f.got = 1;
      f.m.visible = false;
      have++;
      myMask |= 1 << fuses.indexOf(f);
      tone(900, 0.12, "square", 0.1, 500);
      nz(0.25, 0.3, 1500);
      note(
        "Fusível " + have + "/" + NF + " — o estalo ecoou pelos corredores…",
      );
      if (Math.hypot(m.x - p.x, m.z - p.z) < 24 && st !== "chase") {
        tgt = cc(p.x, p.z);
        setSt("investigate");
      }
      if (have >= NF) {
        doorM.emissive.setHex(0x0a4020);
        dl.color.setHex(0x30ff80);
        note(
          "Os " +
            NF +
            " fusíveis estão com você. Vá até a porta norte, no fim do corredor.",
        );
      }
      return;
    }
  for (const it of ints)
    if (it.on() && Math.hypot(p.x - it.x, p.z - it.z) < it.r) {
      it.use();
      return;
    }
  if (Math.hypot(p.x - doorPos.x, p.z - doorPos.z) < 3.8) {
    if (have >= NF) {
      tone(60, 1.5, "sawtooth", 0.3, 30);
      winN++;
      doors.find((d) => d.ch === "D").open = 1;
      end(true);
    } else note("O painel está morto. Fusíveis: " + have + "/" + NF);
  }
}
addEventListener("keydown", (e) => {
  keys[e.code] = 1;
  if (!running) return;
  if (e.code === "KeyF" && bat > 0) {
    flash = !flash;
    if (flash) uvOn = false;
  }
  if (e.code === "KeyU" && hasUV) {
    uvOn = !uvOn;
    if (uvOn) flash = false;
  }
  if (e.code === "KeyE" && !dead) interact();
  if (e.code === "KeyR") reload();
  if (e.code === "Space") {
    e.preventDefault();
    jump();
  }
  if (e.code === "KeyM") toggleMap();
  if (e.code === "KeyJ") toggleJournal();
});
addEventListener("keyup", (e) => (keys[e.code] = 0));
addEventListener("mousemove", (e) => {
  if (document.pointerLockElement) {
    yaw -= e.movementX * 0.0022;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * 0.0022));
  }
});
function start() {
  DIF = +$("df").value || 1;
  applyQ();
  reset();
  initAudio();
  running = true;
  over = false;
  $("ov").style.display = "none";
  $("vig").className = "";
  try {
    ren.domElement.requestPointerLock();
  } catch (e) {}
}
$("b").onclick = () => {
  coop = false;
  AUTH = true;
  if (mp) {
    mp.leave();
    mp = null;
    clearRemotes();
  }
  start();
};
$("vol").oninput = () => {
  if (mg) mg.gain.value = $("vol").value / 100;
};
function update(dt) {
  runT += dt;
  animTick(dt, performance.now() / 1000);
  if (window.N13Parkour?.step) {
    window.N13Parkour.step(dt);
  } else if (jumpY > 0 || jumpV > 0) {
    jumpY += jumpV * dt;
    jumpV -= GRAVITY * dt;
    if (jumpY <= 0) {
      jumpY = 0;
      jumpV = 0;
      tone(100, 0.04, "sine", 0.025, 70);
    }
  }
  dustTick(dt);
  mapTick(dt);
  ambTick(dt);
  gunUpdate(dt);
  if (keys.ArrowLeft) yaw += dt * 1.8;
  if (keys.ArrowRight) yaw -= dt * 1.8;
  if (keys.ArrowUp) pitch = Math.min(1.4, pitch + dt * 1.4);
  if (keys.ArrowDown) pitch = Math.max(-1.4, pitch - dt * 1.4);
  moving = false;
  noiseL = 0;
  if (!hidden && !dead && !docOpen && !kpOpen) {
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - joy.y,
      s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x;
    if (f || s) {
      const run = keys.ShiftLeft && stam > 0,
        sp = run ? 5 : 2.8;
      if (run) stam -= dt * 22;
      moving = true;
      noiseL = run ? 1 : 0.35;
      let dx = -Math.sin(yaw) * f + Math.cos(yaw) * s,
        dz = -Math.cos(yaw) * f - Math.sin(yaw) * s;
      const L = Math.hypot(dx, dz);
      dx /= L;
      dz /= L;
      const nx = p.x + dx * sp * dt;
      if (!hit(nx, p.z)) p.x = nx;
      const nz2 = p.z + dz * sp * dt;
      if (!hit(p.x, nz2)) p.z = nz2;
      bobT += dt * (run ? 11 : 7);
      stepT -= dt;
      if (stepT <= 0) {
        nz(0.07, run ? 0.14 : 0.07, 350);
        stepT = run ? 0.32 : 0.55;
      }
    } else stam = Math.min(100, stam + dt * 14);
    if (!(f || s) || !keys.ShiftLeft)
      stam = Math.min(100, stam + dt * (f || s ? 6 : 0));
  }
  for (const b of bats)
    if (!b.got && Math.hypot(p.x - b.x, p.z - b.z) < 1.6) {
      b.got = 1;
      b.m.visible = false;
      bat = Math.min(100, bat + 45);
      note("Bateria encontrada.");
    }
  for (const a of ammos)
    if (!a.got && Math.hypot(p.x - a.x, p.z - a.z) < 1.6) {
      a.got = 1;
      a.m.visible = false;
      reserve += 3;
      tone(700, 0.08, "square", 0.1, 500);
      note("Munição +3");
    }
  if (flash || uvOn) {
    bat -= dt * (0.5 + (expose > 0 ? 2.5 : 0));
    if (bat <= 0) {
      bat = 0;
      flash = false;
      uvOn = false;
      note("A lanterna morreu.");
    }
  }
  spot.color.setHex(uvOn ? 0x9a6bff : 0xdfffee);
  spot.intensity =
    flashT > 0
      ? 9
      : uvOn
        ? 2.8
        : flash
          ? bat < 15 && Math.random() < 0.15
            ? 0.3
            : 3.6
          : 0;
  const jit =
    st === "chase"
      ? Math.max(0, 1 - Math.hypot(m.x - p.x, m.z - p.z) / 6) * 0.04
      : 0;
  cam.position.set(
    p.x + (Math.random() - 0.5) * jit,
    1.6 + jumpY + Math.sin(bobT) * 0.035,
    p.z + (Math.random() - 0.5) * jit,
  );
  cam.rotation.set(pitch, yaw, 0);
  cam.fov +=
    ((keys.ShiftLeft && moving ? 82 : 75) - cam.fov) * Math.min(1, dt * 6);
  cam.updateProjectionMatrix();
  const fr =
    st === "banished"
      ? 0
      : Math.max(0, 1 - Math.hypot(m.x - p.x, m.z - p.z) / 12);
  $("vig").style.boxShadow = hidden
    ? ""
    : "inset 0 0 " +
      ((150 + fr * 90) | 0) +
      "px " +
      ((50 + fr * 50) | 0) +
      "px rgba(" +
      ((fr * 110) | 0) +
      ",0,0," +
      (0.55 + fr * 0.3).toFixed(2) +
      ")";
  fearV = fr;
  cone.visible = Q >= 1 && (flash || uvOn);
  cone.material.color.setHex(uvOn ? 0x9a6bff : 0xbfffe0);
  // IA
  const TP = target(),
    dl = Math.hypot(m.x - p.x, m.z - p.z),
    d = Math.hypot(m.x - TP.x, m.z - TP.z),
    los = LOS(m.x, m.z, TP.x, TP.z),
    lit = lamps.some((l) => Math.hypot(l.x - m.x, l.z - m.z) < 6);
  const pc = cc(TP.x, TP.z),
    see = !TP.hid && los && d < (TP.fl ? 20 : 9) * DIF,
    hear = !TP.hid && TP.nz > 0.7 && d < 14;
  if (cd > 0) cd -= dt;
  const dir = new T.Vector3();
  cam.getWorldDirection(dir);
  const hv = new T.Vector3(m.x - p.x, 2 - 1.6, m.z - p.z),
    hd = hv.length();
  hv.normalize();
  if (
    flash &&
    LOS(m.x, m.z, p.x, p.z) &&
    hd < 14 &&
    hv.dot(dir) > 0.985 &&
    cd <= 0 &&
    st !== "flee" &&
    st !== "banished"
  )
    expose += dt;
  else expose = Math.max(0, expose - dt * 1.5);
  if (expose > 0.45) {
    expose = 0;
    repel();
  }
  const lc = cc(m.x, m.z);
  if (!AUTH) {
  } else if (st === "patrol") {
    if (!tgt || go(tgt, 1.6, dt)) tgt = pick();
    if (see) setSt("chase");
    else if (hear) {
      tgt = pc;
      setSt("investigate");
    }
  } else if (st === "investigate") {
    if (go(tgt, 2.4, dt)) setSt("search", 7);
    if (see) setSt("chase");
  } else if (st === "chase") {
    const sp =
      (3.7 + 0.2 * have + bonus) *
      (lit ? 0.85 : 1.2) *
      (d < 3.2 ? 1.35 : 1) *
      DIF;
    if (see) {
      lastSeen = pc;
      lost = 0;
      if (d < 7 && los) mv(TP.x, TP.z, sp, dt);
      else go(pc, sp, dt);
    } else {
      lost += dt;
      if ((go(lastSeen, sp, dt) && lost > 1.5) || lost > 6) setSt("search", 8);
    }
    if (d < 1.3 && !TP.hid) caught(TP);
  } else if (st === "search") {
    stT -= dt;
    if (!tgt2 || go(tgt2, 2.2, dt)) tgt2 = near();
    if (see) setSt("chase");
    else if (hear && TP.nz > 0.9) {
      lastSeen = pc;
      setSt("chase");
    } else if (stT <= 0) {
      tgt = null;
      st = "patrol";
    }
    if (TP.hid && d < 2.6 && !rolled) {
      rolled = 1;
      if (Math.random() < 0.5) caught(TP);
    }
    if (d > 5) rolled = 0;
  } else if (st === "flee") {
    stT -= dt;
    go(tgt, 5.5, dt);
    if (stT <= 0) {
      cd = 6;
      setSt("search", 6);
    }
  }
  // visual da criatura
  mon.position.set(
    m.x,
    Math.abs(Math.sin(performance.now() / 260)) * 0.04,
    m.z,
  );
  const sw =
    Math.sin(performance.now() / (st === "chase" ? 120 : 260)) *
    (st === "chase" ? 0.9 : 0.35);
  arms[0].rotation.x = sw;
  arms[1].rotation.x = -sw;
  legs[0].rotation.x = -sw * 0.7;
  legs[1].rotation.x = sw * 0.7;
  body.rotation.x = st === "chase" ? 0.7 : 0.4;
  body.rotation.z = Math.sin(performance.now() / 300) * 0.05;
  head.rotation.z =
    Math.sin(performance.now() / 90) * (expose > 0 ? 0.6 : 0.08);
  mlight.intensity = 0.4 + (st === "chase" ? 0.5 : 0);
  const tt = performance.now() / 1000;
  jaw.rotation.x = 0.45 + Math.sin(tt * (st === "chase" ? 25 : 3)) * 0.15;
  eyeM.color.setHSL(
    0,
    1,
    0.35 + 0.15 * Math.sin(tt * (st === "chase" ? 14 : 3)),
  );
  body.scale.y = 1 + Math.sin(tt * 2.4) * 0.02;
  rags.forEach((r, i) => {
    r.rotation.x = Math.sin(tt * 2 + i) * 0.1 + (st === "chase" ? 0.35 : 0);
  });
  hair.forEach((h, i) => {
    h.rotation.x = Math.sin(tt * 2.2 + i) * 0.12;
  });
  fing.forEach((f, i) => {
    f.rotation.x = -0.3 - 0.15 * Math.sin(tt * 3 + i);
  });
  // lâmpadas
  lampTick(dt);
  // som
  const prox =
    st === "chase" && dl < 20
      ? Math.max(0.7, 1 - dl / 18)
      : Math.max(0, 1 - dl / 18);
  if (prox > 0.15) {
    hbT += dt;
    if (hbT > 1.15 - prox * 0.7) {
      hbT = 0;
      tone(55, 0.18, "sine", 0.5, 34);
      setTimeout(() => tone(48, 0.15, "sine", 0.35, 30), 170);
    }
  }
  // HUD
  if (noteT > 0) {
    noteT -= dt;
    if (noteT <= 0) $("note").textContent = "";
  }
  $("parkourHud").textContent = "PARKOUR · SALTOS " + jumpCount;
  $("hud").innerHTML =
    "<b>Fusíveis " +
    have +
    "/" +
    NF +
    "</b> · " +
    fmt(runT) +
    '<br>Bateria <i class="bar"><u style="width:' +
    (bat | 0) +
    '%"></u></i>' +
    (flash ? " ◉" : "") +
    '<br>Fôlego <i class="bar"><u style="width:' +
    (stam | 0) +
    '%"></u></i><br>Revólver ' +
    ammo +
    " / " +
    reserve +
    (reloadT > 0 ? " ↻" : "") +
    (hasUV ? "<br>Luz negra [U]" + (uvOn ? " ◉" : "") : "") +
    (coop
      ? "<br>Sala " +
        roomCode +
        " · " +
        (Object.keys(remotes).length + 1) +
        " jogadores" +
        (AUTH ? " · host" : "")
      : "") +
    (hidden ? "<br><i>Escondido… prenda a respiração.</i>" : "") +
    "<br><small>" +
    obj() +
    "</small>";
  let pr = "";
  if (docOpen) pr = "[E] fechar";
  else if (hidden) pr = "[E] sair do esconderijo";
  else {
    if (lockers.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < 2.4))
      pr = "[E] esconder-se";
    if (fuses.some((f) => !f.got && Math.hypot(p.x - f.x, p.z - f.z) < 2.2))
      pr = "[E] pegar fusível";
    for (const it of ints)
      if (it.on() && Math.hypot(p.x - it.x, p.z - it.z) < it.r) {
        pr = it.label();
        break;
      }
    if (Math.hypot(p.x - doorPos.x, p.z - doorPos.z) < 3.8)
      pr =
        have >= NF
          ? "[E] energizar a porta e escapar"
          : "[E] inspecionar painel";
  }
  $("pr").textContent = pr;
}
// ===== Som: respiração (inspira e expira) =====
let pbT = 2,
  cbT = 1;
function breath(v, fc, inh, exh) {
  if (!ac) return;
  const d = inh + exh,
    n = (ac.sampleRate * d) | 0,
    b = ac.createBuffer(1, n, ac.sampleRate),
    a = b.getChannelData(0),
    k = inh / d;
  for (let i = 0; i < n; i++) {
    const t = i / n,
      e = t < k ? Math.pow(t / k, 1.5) : Math.pow(1 - (t - k) / (1 - k), 2);
    a[i] = (Math.random() * 2 - 1) * e;
  }
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = b;
  f.type = "bandpass";
  f.frequency.value = fc;
  f.Q.value = 0.8;
  g.gain.value = v;
  s.connect(f);
  f.connect(g);
  g.connect(mg);
  s.start();
}
function breathUpdate(dt) {
  if (!ac) return;
  const dl = Math.hypot(m.x - p.x, m.z - p.z),
    fear = st === "banished" ? 0 : Math.max(0, 1 - dl / 16),
    tired = 1 - stam / 100,
    k = Math.max(fear, tired);
  pbT -= dt;
  if (pbT <= 0) {
    pbT = hidden ? 4 : 3.4 - 2.3 * k;
    if (!hidden || fear > 0.3)
      breath(
        hidden ? 0.03 : 0.05 + 0.07 * k,
        hidden ? 500 : 900 + 500 * k,
        0.6,
        0.9,
      );
  }
  if (st !== "banished" && dl < 14) {
    cbT -= dt;
    if (cbT <= 0) {
      cbT = st === "chase" ? 1.3 : 2.6;
      breath(0.04 + 0.32 * (1 - dl / 14), st === "chase" ? 420 : 260, 0.8, 1.2);
    }
  }
}
// ===== Co-op online (sala = pessoas com o link aberto agora) =====
const ST = ["patrol", "investigate", "chase", "flee", "search", "banished"];
let AUTH = true,
  coop = false,
  mp = null,
  myPeer = null,
  hostPeer = null,
  roomCode = "",
  shN = 0,
  hitN = 0,
  rpN = 0,
  klN = 0,
  klId = null,
  winN = 0,
  myMask = 0,
  dead = false,
  netT = 0,
  lastKn = -1;
const remotes = {};
function target() {
  const me = { x: p.x, z: p.z, hid: hidden, fl: flash, nz: noiseL, id: "me" };
  if (!coop) return me;
  let b = dead ? null : me,
    bd = dead ? 1e9 : Math.hypot(m.x - p.x, m.z - p.z);
  for (const id in remotes) {
    const a = remotes[id];
    if (a.dead) continue;
    const d = Math.hypot(m.x - a.tx, m.z - a.tz);
    if (d < bd) {
      bd = d;
      b = { x: a.tx, z: a.tz, hid: !!a.hid, fl: !!a.fl, nz: a.nz || 0, id };
    }
  }
  return b || { x: p.x, z: p.z, hid: true, fl: false, nz: 0, id: "me" };
}
function caught(t) {
  if (t.id === "me") end(false);
  else {
    klId = t.id;
    klN++;
  }
}
function repel() {
  if (AUTH) setSt("flee", 4);
  else rpN++;
}
function mkAvatar(id) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  const col = new T.Color().setHSL(h / 360, 0.6, 0.5),
    g = new T.Group(),
    mt = new T.MeshLambertMaterial({
      color: col,
      emissive: col.clone().multiplyScalar(0.35),
    });
  const b = new T.Mesh(new T.CylinderGeometry(0.22, 0.26, 1.2, 8), mt);
  b.position.y = 0.8;
  g.add(b);
  const hd = new T.Mesh(new T.SphereGeometry(0.16, 8, 8), mt);
  hd.position.y = 1.55;
  g.add(hd);
  const lan = new T.Mesh(
    new T.SphereGeometry(0.08, 6, 6),
    new T.MeshBasicMaterial({ color: 0xfff2b0 }),
  );
  lan.position.set(0.2, 1.3, -0.3);
  g.add(lan);
  scene.add(g);
  return { g, lan, tx: 0, tz: 0, ty: 0 };
}
function clearRemotes() {
  for (const id in remotes) {
    scene.remove(remotes[id].g);
    delete remotes[id];
  }
}
function netTick(dt) {
  if (!mp || !coop) return;
  const ps = mp.peers(),
    me = ps.find((q) => q.isMe && q.sameTab);
  if (me) myPeer = me.peer;
  const vs = ps.filter(
    (q) => q.kind === "viewer" && q.presence && q.presence.v === 1,
  );
  hostPeer = vs.length ? vs.map((q) => q.peer).sort()[0] : myPeer;
  AUTH = hostPeer === myPeer;
  netT -= dt;
  if (netT <= 0) {
    netT = 0.05;
    mp.presence({
      v: 1,
      x: +p.x.toFixed(2),
      z: +p.z.toFixed(2),
      y: +yaw.toFixed(2),
      f: flash ? 1 : 0,
      h: hidden ? 1 : 0,
      n: +noiseL.toFixed(1),
      mk: myMask,
      sh: shN,
      hit: hitN,
      rp: rpN,
      w: winN,
      d: dead ? 1 : 0,
      kl: AUTH ? klId : null,
      kn: AUTH ? klN : null,
      mon: AUTH
        ? [
            +m.x.toFixed(1),
            +m.z.toFixed(1),
            +mon.rotation.y.toFixed(2),
            ST.indexOf(st),
            mhp,
          ]
        : null,
    }).catch(() => {});
  }
  let U = myMask;
  const seen = {};
  for (const q of vs) {
    if (q.isMe) continue;
    const r = q.presence;
    seen[q.peer] = 1;
    let a = remotes[q.peer];
    if (!a) {
      a = remotes[q.peer] = mkAvatar(q.peer);
      a.hit = r.hit | 0;
      a.rp = r.rp | 0;
      a.sh = r.sh | 0;
      a.w = r.w | 0;
      a.g.position.set(r.x || 0, 0, r.z || 0);
    }
    a.tx = r.x || 0;
    a.tz = r.z || 0;
    a.ty = r.y || 0;
    a.fl = r.f;
    a.hid = r.h;
    a.nz = r.n || 0;
    a.dead = r.d;
    U |= r.mk | 0;
    if ((r.w | 0) > a.w) {
      a.w = r.w | 0;
      if (running) end(true);
    }
    if (AUTH) {
      if ((r.hit | 0) > a.hit) {
        a.hit = r.hit | 0;
        if (banT <= 0 && st !== "banished") hurt();
      }
      if ((r.rp | 0) > a.rp) {
        a.rp = r.rp | 0;
        if (cd <= 0 && st !== "flee" && st !== "banished") setSt("flee", 4);
      }
      if ((r.sh | 0) > a.sh) {
        a.sh = r.sh | 0;
        if (st !== "chase" && st !== "flee" && st !== "banished") {
          tgt = cc(a.tx, a.tz);
          setSt("investigate");
        }
      }
    }
  }
  for (const id in remotes) {
    const a = remotes[id];
    if (!seen[id]) {
      scene.remove(a.g);
      delete remotes[id];
      continue;
    }
    const k = Math.min(1, dt * 12);
    a.g.position.x += (a.tx - a.g.position.x) * k;
    a.g.position.z += (a.tz - a.g.position.z) * k;
    a.g.rotation.y = a.ty;
    a.lan.visible = !!a.fl;
    a.g.visible = !a.dead && !a.hid;
  }
  const hp = vs.find((q) => q.peer === hostPeer);
  if (hp && !AUTH) {
    const r = hp.presence;
    if (r.mon) {
      const k = Math.min(1, dt * 10);
      m.x += (r.mon[0] - m.x) * k;
      m.z += (r.mon[1] - m.z) * k;
      mon.rotation.y = r.mon[2];
      st = ST[r.mon[3]] || "patrol";
      mhp = r.mon[4];
      mon.visible = st !== "banished";
    }
    if (r.kl && r.kl === myPeer && r.kn !== lastKn) {
      lastKn = r.kn;
      if (running) end(false);
    }
  }
  for (let i = 0; i < fuses.length; i++)
    if ((U >> i) & 1 && !fuses[i].got) {
      fuses[i].got = 1;
      fuses[i].m.visible = false;
    }
  if (U & 32 && !doors.K.open) openDoor(doors.K, true);
  if (U & 64 && !doors.V.open) openDoor(doors.V, true);
  have = 0;
  for (let i = 0; i < fuses.length; i++) if ((U >> i) & 1) have++;
  if (dead && running && Object.values(remotes).every((a) => a.dead)) {
    coop = false;
    end(false);
  }
}
async function startCoop() {
  const code =
    ($("rc").value || "ala1")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 16) || "ala1";
  $("cs").textContent = "Conectando ao servidor…";
  try {
    if (mp) mp.leave();
    clearRemotes();
    const configuredSocket = String(window.N13_WS_URL || "").trim();
    const socketUrl = configuredSocket
      ? `${configuredSocket.replace(/\/$/, "")}${configuredSocket.endsWith("/ws") ? "" : "/ws"}`
      : `${location.protocol === "https:" ? "wss://" : "ws://"}${location.host}/ws`;
    const socket = new WebSocket(socketUrl);
    let myId = null,
      peers = {};
    const adapter = {
      peers() {
        return [
          {
            peer: myId,
            isMe: true,
            sameTab: true,
            kind: "viewer",
            presence: { v: 1 },
          },
          ...Object.entries(peers).map(([peer, presence]) => ({
            peer,
            kind: "viewer",
            presence,
          })),
        ];
      },
      presence(presence) {
        if (socket.readyState !== WebSocket.OPEN) return Promise.resolve();
        socket.send(JSON.stringify({ type: "presence", presence }));
        return Promise.resolve();
      },
      leave() {
        if (socket.readyState === WebSocket.OPEN) socket.close();
        peers = {};
      },
    };
    socket.addEventListener("open", () =>
      socket.send(JSON.stringify({ type: "join", room: code })),
    );
    socket.addEventListener("message", (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === "welcome") {
        myId = msg.id;
        for (const p of msg.players || []) peers[p.id] = p.presence || {};
        mp = adapter;
        coop = true;
        roomCode = code.toUpperCase();
        $("cs").textContent =
          "Sala " + roomCode + " conectada · MULTIPLAYER 3+";
        start();
        note("Sala " + roomCode + " — convide seus amigos pelo mesmo link!");
      }
      if (msg.type === "presence" && msg.id !== myId)
        peers[msg.id] = msg.presence || {};
      if (msg.type === "player-left") delete peers[msg.id];
      if (msg.type === "player-joined" && msg.id !== myId)
        peers[msg.id] = peers[msg.id] || {};
    });
    socket.addEventListener("error", () => {
      $("cs").textContent =
        "Falha na conexão. Verifique se o servidor está online.";
    });
    socket.addEventListener("close", () => {
      if (mp === adapter) {
        mp = null;
        coop = false;
        clearRemotes();
        if (running) note("Conexão multiplayer encerrada.");
      }
    });
    adapter.socket = socket;
    mp = adapter;
  } catch (e) {
    $("cs").textContent = "Não foi possível entrar na sala.";
    mp = null;
    coop = false;
  }
}
$("bc").onclick = startCoop;
$("tjmp").addEventListener("click", () => {
  if (running) jump();
});
// ===== Mobile: joystick, olhar por arrasto e botões =====
const joy = { x: 0, y: 0 };
if (COARSE) {
  $("tc").style.display = "block";
  $("hud").style.cssText += ";top:10px;bottom:auto;font-size:13px";
  const J = $("joy"),
    K = $("knob");
  let jid = null,
    lid = null,
    lx = 0,
    ly = 0;
  const jm = (t) => {
    const r = J.getBoundingClientRect();
    let dx = (t.clientX - r.left - r.width / 2) / (r.width / 2),
      dy = (t.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    joy.x = Math.abs(dx) < 0.12 ? 0 : dx;
    joy.y = Math.abs(dy) < 0.12 ? 0 : dy;
    K.style.transform = "translate(" + dx * 40 + "px," + dy * 40 + "px)";
    keys.ShiftLeft = l > 0.92 ? 1 : 0;
  };
  J.addEventListener(
    "touchstart",
    (e) => {
      e.preventDefault();
      jid = e.changedTouches[0].identifier;
      jm(e.changedTouches[0]);
    },
    { passive: false },
  );
  J.addEventListener(
    "touchmove",
    (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === jid) jm(t);
    },
    { passive: false },
  );
  const je = (e) => {
    for (const t of e.changedTouches)
      if (t.identifier === jid) {
        jid = null;
        joy.x = joy.y = 0;
        K.style.transform = "";
        keys.ShiftLeft = 0;
      }
  };
  J.addEventListener("touchend", je);
  J.addEventListener("touchcancel", je);
  const cv = ren.domElement;
  cv.addEventListener(
    "touchstart",
    (e) => {
      for (const t of e.changedTouches)
        if (lid === null) {
          lid = t.identifier;
          lx = t.clientX;
          ly = t.clientY;
        }
    },
    { passive: false },
  );
  cv.addEventListener(
    "touchmove",
    (e) => {
      e.preventDefault();
      for (const t of e.changedTouches)
        if (t.identifier === lid) {
          yaw -= (t.clientX - lx) * 0.005;
          pitch = Math.max(
            -1.4,
            Math.min(1.4, pitch - (t.clientY - ly) * 0.005),
          );
          lx = t.clientX;
          ly = t.clientY;
        }
    },
    { passive: false },
  );
  const le = (e) => {
    for (const t of e.changedTouches) if (t.identifier === lid) lid = null;
  };
  cv.addEventListener("touchend", le);
  cv.addEventListener("touchcancel", le);
  const B = (id, fn) =>
    $(id).addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        if (running) fn();
      },
      { passive: false },
    );
  B("tjmp", jump);
  B("tf", () => {
    if (bat > 0) {
      flash = !flash;
      if (flash) uvOn = false;
    }
  });
  B("tu", () => {
    if (hasUV) {
      uvOn = !uvOn;
      if (uvOn) flash = false;
    }
  });
  B("te", () => {
    if (!dead) interact();
  });
  B("ts", shoot);
  B("tr", reload);
  B("tm", toggleMap);
  B("tj", toggleJournal);
}
let last = performance.now();
(function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (running) update(dt);
  else if (dyingT > 0) {
    dyingT -= dt;
    deathCam(dt);
  }
  render();
})(last);
setupShadows();
applyQ();
ren.domElement.addEventListener("click", () => {
  if (running && !kpOpen && !docOpen && !COARSE)
    try {
      ren.domElement.requestPointerLock();
    } catch (e) {}
});
reset();
cam.position.set(p.x, 1.6, p.z);
cam.rotation.set(0, yaw, 0);
