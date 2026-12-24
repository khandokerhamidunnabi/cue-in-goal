// Cue in goal: scene, players, cameras, input, sound and match flow. Physics lives in sim.js.
{
const T = THREE, S = SIM, { R, GX, GY, KZ, clamp, lerp, ease } = S, PI = Math.PI;
const $ = i => document.getElementById(i);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
T.ColorManagement.legacyMode = false;

/* ---------- remembered on this device ---------- */
const keep = { coat: 0, sound: true, cups: 0, level: 0, form: null, kicks: 0 }; // form: how good the keepers have had to become for you
try { Object.assign(keep, JSON.parse(localStorage.getItem('cue-in-goal')) || {}); } catch { }
if (keep.form == null) keep.form = keep.cups ? 0.45 : 0.2;
const save = () => { try { localStorage.setItem('cue-in-goal', JSON.stringify(keep)); } catch { } };

/* ---------- renderer ---------- */
const view = $('view'), scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.1, 320);
let gl;
try { gl = new T.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('txt').textContent = 'This browser can’t draw 3D right now. Try Chrome with hardware acceleration switched on.'; $('go').textContent = 'Not available here'; throw e; }
gl.outputEncoding = T.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
scene.fog = new T.Fog('#07343a', 20, 96);
let W = 1, H = 1, ratio = Math.min(devicePixelRatio || 1, 2);
function size() { W = innerWidth; H = innerHeight; cam.aspect = W / H; gl.setPixelRatio(ratio); gl.setSize(W, H, false); cam.updateProjectionMatrix(); frameNow = true; }

const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.78, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, p = scene, shadow = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; p.add(o); return o; };
const ball3 = (r, w = 20, h = 14) => new T.SphereGeometry(r, w, h), pill = (r, l) => new T.CapsuleGeometry(r, l, 5, 14);
function paint(w, h, draw, o) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h); const t = new T.CanvasTexture(c); t.again = () => { draw(x, w, h); t.needsUpdate = true; }; t.encoding = T.sRGBEncoding; t.anisotropy = 8; return Object.assign(t, o); }
const soft = (m, k) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <output_fragment>', `outgoingLight = mix(outgoingLight, diffuseColor.rgb, ${k});\n#include <output_fragment>`); }; return m; };
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ---------- light and sky ---------- */
scene.add(new T.HemisphereLight('#cfeeff', '#3f7a5a', 0.5));
const key = new T.DirectionalLight('#fff3da', 1.12); key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 }); scene.add(key, key.target);
const rim = new T.DirectionalLight('#a9e6ff', 0.55); rim.position.set(-14, 16, -20); scene.add(rim);
mesh(ball3(200, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, map: paint(4, 256, (g, w, h) => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#02141a'); k.addColorStop(0.34, '#052a31'); k.addColorStop(0.5, '#12555a'); k.addColorStop(1, '#07343a'); g.fillStyle = k; g.fillRect(0, 0, w, h); }) }), 0, -4, 20, scene, false);
const glowMap = paint(128, 128, (g, w) => { const k = g.createRadialGradient(64, 64, 0, 64, 64, 64); k.addColorStop(0, '#fffdf0'); k.addColorStop(0.14, '#fff6d8cc'); k.addColorStop(0.42, '#bff3df33'); k.addColorStop(1, '#bff3df00'); g.fillStyle = k; g.fillRect(0, 0, w, w); });
const glow = (x, y, z, s, op = 1) => { const p = new T.Sprite(new T.SpriteMaterial({ map: glowMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false })); p.position.set(x, y, z); p.scale.setScalar(s); scene.add(p); return p; };
for (const [x, z] of [[-25, -21], [25, -21], [-25, 74], [25, 74]]) {
  mesh(new T.CylinderGeometry(0.35, 0.5, 20, 8), mat('#0d3a3c'), x, 9, z, scene, false);
  const f = new T.Group(); f.position.set(x, 19.5, z); f.lookAt(0, 2, 20); scene.add(f);
  mesh(new T.BoxGeometry(8, 4.6, 0.5), mat('#0c3133'), 0, 0, 0, f, false);
  const lamp = new T.MeshBasicMaterial({ color: '#fffbe6', fog: false });
  for (let i = 0; i < 15; i++) mesh(new T.CircleGeometry(0.62, 16), lamp, (i % 5 - 2) * 1.5, (Math.floor(i / 5) - 1) * 1.4, 0.3, f, false);
  glow(x * 0.985, 19.5, z + (z < 0 ? 0.8 : -0.8), 34, 0.95);
}

/* ---------- pitch ---------- */
const PX = 26, PW = 66, PD = 78, Z0 = -9;
const turf = paint(PW * PX, PD * PX, (g, w, h) => {
  const X = x => (x + PW / 2) * PX, Z = z => (z - Z0) * PX;
  for (let i = 0; i * 5.5 < PD; i++) { g.fillStyle = i % 2 ? '#1d8449' : '#2a9d5b'; g.fillRect(0, i * 5.5 * PX, w, 5.5 * PX + 1); }
  for (let i = 0; i < 34000; i++) { g.fillStyle = pick(['#ffffff0d', '#00000012', '#d8ff9a12', '#003a2014']); g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 2 + Math.random() * 5); }
  const wear = g.createRadialGradient(X(0), Z(0.6), 4, X(0), Z(0.6), 3.4 * PX); wear.addColorStop(0, '#b99a5a55'); wear.addColorStop(1, '#b99a5a00'); g.fillStyle = wear; g.fillRect(0, 0, w, Z(5));
  g.strokeStyle = '#f3faea'; g.fillStyle = '#f3faea'; g.lineWidth = 0.13 * PX; g.lineCap = 'square';
  const box = (hw, d) => g.strokeRect(X(-hw), Z(0), hw * 2 * PX, d * PX);
  g.beginPath(); g.moveTo(0, Z(0)); g.lineTo(w, Z(0)); g.stroke(); box(9.16, 5.5); box(20.16, 16.5);
  g.beginPath(); g.arc(X(0), Z(11), 3.4, 0, 7); g.fill();
  g.beginPath(); g.arc(X(0), Z(11), 9.15 * PX, Math.acos(-0) - 0.925, Math.acos(-0) + 0.925); g.stroke();
  g.beginPath(); g.moveTo(0, Z(52.5)); g.lineTo(w, Z(52.5)); g.stroke(); g.beginPath(); g.arc(X(0), Z(52.5), 9.15 * PX, 0, 7); g.stroke();
});
const ground = mesh(new T.PlaneGeometry(PW, PD), mat('#ffffff', { map: turf, roughness: 0.95 }), 0, 0, Z0 + PD / 2, scene, false); ground.rotation.x = -PI / 2; ground.receiveShadow = true;
const nap = paint(256, 256, (g, w) => { for (let i = 0; i < 5200; i++) { g.strokeStyle = i % 2 ? '#003d1f4d' : '#c9ff9a33'; g.beginPath(); const x = Math.random() * w, y = Math.random() * w; g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 5, y - 4 - Math.random() * 8); g.stroke(); } }, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
nap.repeat.set(PW / 1.7, PD / 1.7);
{ const n = mesh(new T.PlaneGeometry(PW, PD), new T.MeshBasicMaterial({ map: nap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 0, 0.004, Z0 + PD / 2, scene, false); n.rotation.x = -PI / 2; }
mesh(new T.PlaneGeometry(260, 260), mat('#0f4d38'), 0, -0.05, 30, scene, false).rotation.x = -PI / 2;

const tmp = new T.Object3D(), col = new T.Color();
const blades = (() => { // real blades of grass around the ball
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-0.007, 0, 0, 0.007, 0, 0, 0.003, 0.062, 0.01], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const n = 6500, m = new T.InstancedMesh(g, soft(new T.MeshLambertMaterial({ side: T.DoubleSide }), '0.75'), n);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * 5.2; tmp.position.set(Math.cos(a) * d, 0, Math.sin(a) * d + 1.6); tmp.rotation.set((Math.random() - 0.5) * 0.7, Math.random() * 6.3, 0); tmp.scale.setScalar(0.55 + Math.random() * 0.7); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); m.setColorAt(i, col.set(pick(['#2fa05c', '#258c4e', '#3fae63', '#1f7f47']))); }
  m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
})();

/* ---------- goal and net ---------- */
const white = mat('#fbfbf4', { roughness: 0.4, emissive: '#50605a', emissiveIntensity: 0.35 });
for (const s of [-1, 1]) mesh(new T.CylinderGeometry(S.POST, S.POST, GY + S.POST, 16), white, s * (GX + S.POST), (GY + S.POST) / 2, 0);
mesh(new T.CylinderGeometry(S.POST, S.POST, GX * 2 + S.POST * 4, 16), white, 0, GY + S.POST, 0).rotation.z = PI / 2;
const net = (() => {
  const nodes = [], seg = [], back = y => -(0.95 + 1.0 * (1 - y / GY));
  const sheet = (nu, nv, f) => { const b = nodes.length; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { nodes.push(f(i / nu, j / nv)); const a = b + j * (nu + 1) + i; if (i < nu) seg.push(a, a + 1); if (j < nv) seg.push(a, a + nu + 1); } };
  sheet(36, 12, (u, v) => [lerp(-GX, GX, u), GY * v, back(GY * v)]); sheet(36, 5, (u, v) => [lerp(-GX, GX, u), GY, -0.95 * v]);
  for (const s of [-1, 1]) sheet(8, 12, (u, v) => [s * GX, GY * v, back(GY * v) * u]);
  const g = new T.BufferGeometry(), pos = new T.Float32BufferAttribute(nodes.flat(), 3); g.setAttribute('position', pos); g.setIndex(seg);
  const m = new T.LineBasicMaterial({ color: '#f4fff8', transparent: true, opacity: 0.5 }), l = new T.LineSegments(g, m); l.frustumCulled = false; scene.add(l);
  let live = false;
  return { m, shape(p, dt) { // p: where the ball struck, dt: seconds since
    const on = p && dt > 0 && dt < 1.5; if (!on && !live) return; live = on;
    const A = on ? 0.62 * (1 - Math.exp(-34 * dt)) * Math.exp(-3.4 * dt) * Math.cos(7.5 * dt) : 0;
    nodes.forEach((n, i) => { const e = on ? A * Math.exp(-((n[0] - p[0]) ** 2 + (n[1] - p[1]) ** 2 + (n[2] - p[2]) ** 2) / 0.75) : 0; pos.setXYZ(i, n[0] + (on ? e * p[0] / GX * 0.6 : 0), n[1] + e * 0.12, n[2] - e); }); pos.needsUpdate = true;
  } };
})();

/* ---------- stands ---------- */
const fans = [], boards = [], beat = { uT: { value: 0 }, uE: { value: 0.12 } };
function fuse(...gs) { const o = new T.BufferGeometry(); for (const k of ['position', 'normal']) { const a = []; for (const g of gs) a.push(...(g.index ? g.toNonIndexed() : g).attributes[k].array); o.setAttribute(k, new T.Float32BufferAttribute(a, 3)); } return o; }
const fanShape = fuse(new T.CylinderGeometry(0.15, 0.25, 0.6, 6, 1, true).translate(0, 0.3, 0), new T.SphereGeometry(0.145, 6, 4).translate(0, 0.74, 0));
const fanMat = new T.MeshLambertMaterial();
fanMat.onBeforeCompile = s => { Object.assign(s.uniforms, beat); s.vertexShader = 'uniform float uT,uE;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nfloat ph=instanceMatrix[3].x*2.7+instanceMatrix[3].z*4.1; if(position.y>.6) vColor=mix(vec3(.62,.33,.19),vec3(.11,.05,.03),fract(ph*3.7)); vColor*=mix(.92,.34,clamp(instanceMatrix[3].y/7.,0.,1.));').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=uE*.5*abs(sin(uT*(5.+fract(ph)*2.)+ph));'); };
const ADS = ['Nine Lives Insurance', 'Tuna & Sons', 'Big Nap Mattresses', 'Catnip Cola', 'Knock It Off Shelves'];
const adMap = paint(2048, 64, (g, w, h) => { const c = [['#ff6a4d', '#0d1f1c'], ['#fff3dc', '#0a3a38'], ['#0f6b60', '#fff3dc'], ['#ffe768', '#0d1f1c'], ['#fff3dc', '#c43c22']]; ADS.forEach((t, i) => { const x = i * w / 5; g.fillStyle = c[i][0]; g.fillRect(x, 0, w / 5 + 1, h); g.fillStyle = c[i][1]; g.font = '800 34px Figtree, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + w / 10, h / 2 + 2, w / 5 - 20); }); }, { wrapS: T.RepeatWrapping });
function stand(x, z, turn, w, rows, ads) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turn; scene.add(g);
  const slab = mesh(new T.BoxGeometry(w, 0.4, rows * 1.06), mat('#0b3f3d'), 0, 1.1 + rows * 0.29 - 0.35, -rows * 0.44, g, false); slab.rotation.x = 0.575;
  mesh(new T.BoxGeometry(w, 1.5, 0.3), mat('#0a3432'), 0, 0.75, 0.6, g, false);
  mesh(new T.BoxGeometry(w + 2, 0.5, rows * 0.9), mat('#0a3230'), 0, rows * 0.58 + 2.9, -rows * 0.62 + 0.6, g, false);
  mesh(new T.BoxGeometry(w + 2, 0.16, 0.12), new T.MeshBasicMaterial({ color: '#d8fff0', fog: false }), 0, rows * 0.58 + 2.72, -rows * 0.17 + 0.62, g, false);
  for (let i = 0; i < 7; i++) { const lx = (i - 3) * w / 7.4, ly = rows * 0.58 + 3.7, lz = -rows * 0.2; mesh(new T.BoxGeometry(2.6, 0.7, 0.2), new T.MeshBasicMaterial({ color: '#fffbe6', fog: false }), lx, ly, lz, g, false); const p = new T.Sprite(new T.SpriteMaterial({ map: glowMap, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8, fog: false })); p.position.set(lx, ly, lz + 0.3); p.scale.set(9, 6.5, 1); g.add(p); }
  mesh(new T.BoxGeometry(w, rows * 0.58 + 3, 0.4), mat('#061f22'), 0, (rows * 0.58 + 3) / 2, -rows * 0.92, g, false);
  const n = Math.floor(w / 0.62), spots = [];
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) if (Math.random() < 0.9 && i % 24 > 1) spots.push([(i - n / 2) * 0.62 + (Math.random() - 0.5) * 0.12, 1.1 + r * 0.58, -r * 0.88]);
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  const f = new T.InstancedMesh(fanShape, fanMat, spots.length); fans.push(f);
  spots.forEach((p, i) => { tmp.position.set(...p); tmp.rotation.set(0, (Math.random() - 0.5) * 0.7, 0); tmp.scale.setScalar(0.88 + Math.random() * 0.28); tmp.updateMatrix(); f.setMatrixAt(i, tmp.matrix); f.setColorAt(i, col.set(pick(['#e4553b', '#e4553b', '#c9432c', '#f0e2c6', '#d9c8a6', '#e8cf55', '#1f7a70', '#155a55', '#2b3f4a', '#8fa79c', '#12474a']))); });
  f.frustumCulled = false; g.add(f);
  const b = mesh(new T.PlaneGeometry(ads, 1.0), new T.MeshBasicMaterial({ map: adMap.clone() }), 0, 0.5, 4.4, g, false); b.material.map.needsUpdate = true; boards.push(b.material.map); b.material.map.repeat.x = ads / 34;
  mesh(new T.BoxGeometry(ads, 1.02, 0.1), mat('#0a2c2b'), 0, 0.5, 4.33, g, false);
  return g;
}
const nearEnd = stand(0, -10, 0, 58, 10, 44); stand(-29.5, 24, PI / 2, 66, 10, 58); stand(29.5, 24, -PI / 2, 66, 10, 58);
const farEnd = stand(0, 62, PI, 58, 12, 44);

/* ---------- people ---------- */
const boots = mat('#14181c', { roughness: 0.45 });
function limb(p, x, y, r1, l1, m1, r2, l2, m2) {
  const a = new T.Group(); a.position.set(x, y, 0); p.add(a); mesh(pill(r1, l1), m1, 0, -l1 / 2 - r1 * 0.3, 0, a);
  const b = new T.Group(); b.position.y = -(l1 + r1 * 0.8); a.add(b); mesh(pill(r2, l2), m2, 0, -l2 / 2 - r2 * 0.2, 0, b); return { a, b, end: -(l2 + r2 * 0.9) };
}
function person(k) {
  const g = new T.Group(), sh = mat(k.shirt), tr = mat(k.trim), so = mat(k.shorts), sk = mat(k.skin), ha = mat(k.hair), body = new T.Group(); g.add(body); scene.add(g);
  mesh(pill(0.2, 0.3), sh, 0, 0.31, 0, body).scale.set(1.18, 1, 0.8);
  mesh(new T.CylinderGeometry(0.2, 0.2, 0.075, 22), tr, 0, 0.37, 0, body).scale.set(1.19, 1, 0.815);
  mesh(pill(0.195, 0.05), so, 0, -0.03, 0, g).scale.set(1.1, 1, 0.88);
  mesh(new T.CylinderGeometry(0.06, 0.075, 0.12, 12), sk, 0, 0.62, 0, body);
  const head = new T.Group(); head.position.y = 0.78; body.add(head); mesh(ball3(0.152), sk, 0, 0, 0, head);
  const h = mesh(new T.SphereGeometry(0.166, 20, 12, 0, 6.3, 0, k.cut || 1.6), ha, 0, 0.012, -0.012, head); h.rotation.x = -0.34;
  for (const s of [-1, 1]) { mesh(ball3(0.02, 8, 8), boots, s * 0.054, 0.006, 0.139, head, false); mesh(ball3(0.03, 8, 8), sk, s * 0.15, -0.01, 0, head, false); }
  mesh(ball3(0.024, 8, 8), sk, 0, -0.028, 0.152, head, false);
  const arm = s => { const l = limb(body, s * 0.275, 0.5, 0.074, 0.15, sh, 0.057, 0.2, k.glove ? sh : sk); mesh(ball3(k.glove ? 0.1 : 0.066, 12, 10), k.glove ? mat(k.glove) : sk, 0, l.end - 0.03, 0, l.b).scale.set(1, 1.2, 0.75); return l; };
  const leg = s => { const l = limb(g, s * 0.112, -0.07, 0.098, 0.27, so, 0.074, 0.29, tr); mesh(ball3(0.082, 10, 8), sk, 0, 0, 0.004, l.b); const f = mesh(pill(0.062, 0.13), boots, 0, l.end - 0.05, 0.055, l.b); f.rotation.x = PI / 2; return l; };
  return { g, body, head, L: arm(-1), R: arm(1), l: leg(-1), r: leg(1), stand: 0.865 };
}
const SKIN = ['#f0c19c', '#d79a6b', '#a86a42', '#7a4a2e', '#e2ad82'], HAIR = ['#1b1411', '#3a2416', '#6b4423', '#0f0d0d', '#c98f45'];
// arms: [forward, out, elbow]; legs: [forward, out, knee]
function set(m, o) {
  const f = (l, v, s) => { if (v) { l.a.rotation.set(-v[0], 0, s * v[1]); l.b.rotation.x = v[2]; } };
  f(m.L, o.L && [o.L[0], o.L[1], -o.L[2]], -1); f(m.R, o.R && [o.R[0], o.R[1], -o.R[2]], 1); f(m.l, o.l, -1); f(m.r, o.r, 1);
  if (o.lean != null) m.body.rotation.x = o.lean; if (o.turn != null) m.body.rotation.y = o.turn;
}

/* ---------- Cue ---------- */
const COATS = [
  { n: 'White', c: '#f6efe2', a: '#ffffff', b: '#ddcfb8', e: '#ef9a2c' }, { n: 'Cream', c: '#edcd9d', a: '#fbe9cb', b: '#d3a76f', e: '#ef9a2c' },
  { n: 'Ginger', c: '#dd8238', a: '#f7b775', b: '#b0581b', e: '#f0b02e' }, { n: 'Grey', c: '#8b98a6', a: '#b8c3cd', b: '#637180', e: '#f0a02e' },
  { n: 'Black', c: '#2b2930', a: '#57525f', b: '#17151a', e: '#ffc02e' }, { n: 'Brown tabby', c: '#8d6a47', a: '#c39d6f', b: '#4a3422', e: '#9cc94a' }];
const cue = (() => {
  const v0 = new T.Vector3();
  const g = new T.Group(), body = new T.Group(); g.add(body); scene.add(g);
  const fur = soft(mat('#fff', { roughness: 1 }), '0.4'), pale = soft(mat('#fff', { roughness: 1 }), '0.4'), kit = mat('#ff6a4d'), cuff = mat('#fff3dc'), glove = mat('#ffe768', { roughness: 0.6 }), dark = mat('#0b0d0e', { roughness: 0.2 }), pink = mat('#e98f86', { roughness: 0.55 }), iris = mat('#ef9a2c', { roughness: 0.25, emissive: '#7a3d00', emissiveIntensity: 0.5 });
  const lock = new T.LatheGeometry([[0.016, -0.04], [0.034, 0.02], [0.034, 0.075], [0.02, 0.13], [0.001, 0.175]].map(p => new T.Vector2(...p)), 5); { const n = lock.attributes.normal; for (let i = 0; i < n.count; i++) { v0.set(n.getX(i) * 0.35, 1, n.getZ(i) * 0.35).normalize(); n.setXYZ(i, v0.x, v0.y, v0.z); } }
  const furMat = soft(new T.MeshLambertMaterial(), '0.5'), coats = [], up = new T.Vector3(0, 1, 0), d = new T.Vector3(), dir = new T.Vector3();
  function fluff(p, c, r, n, len, ok = () => true, flow = [0, -0.7, 0]) {
    const at = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996; d.set(Math.cos(a) * q, y, Math.sin(a) * q); if (ok(d)) at.push(d.clone()); }
    const m = new T.InstancedMesh(lock, furMat, at.length), tone = at.map(() => Math.random());
    at.forEach((v, i) => { dir.set(v.x / r[0], v.y / r[1], v.z / r[2]).normalize().add(new T.Vector3(flow[0], flow[1], flow[2])).add(new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.34)).normalize(); tmp.position.set(c[0] + v.x * r[0], c[1] + v.y * r[1], c[2] + v.z * r[2]); tmp.quaternion.setFromUnitVectors(up, dir); const s = len * (0.75 + Math.random() * 0.6); tmp.scale.set(s, s, s); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
    m.frustumCulled = false; p.add(m); coats.push([m, tone]); return m;
  }
  // shirt, with name and number on the back
  const shirtMap = paint(1024, 512, (x, w, h) => {
    x.fillStyle = '#ff6a4d'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff3dc'; for (const u of [0.0, 0.5]) x.fillRect((u + 0.0) * w - 16, 0, 32, h); x.fillRect(w - 16, 0, 16, h);
    x.textAlign = 'center'; x.font = '900 62px Anybody, Figtree, sans-serif'; x.fillText('CUE', w * 0.75, h * 0.375); x.font = '900 168px Anybody, Figtree, sans-serif'; x.fillText('1', w * 0.75, h * 0.72);
    x.font = '900 74px Anybody, Figtree, sans-serif'; x.fillText('1', w * 0.29, h * 0.5);
  });
  const torso = mesh(ball3(1, 32, 24), mat('#fff', { map: shirtMap }), 0, 0, 0, body); torso.scale.set(0.4, 0.45, 0.35);
  mesh(ball3(1, 24, 16), mat('#0a3a38'), 0, -0.21, 0, body).scale.set(0.385, 0.27, 0.345);
  fluff(body, [0, 0.33, 0.02], [0.25, 0.1, 0.23], 330, 1.0, v => v.y > -0.6, [0, -0.55, 0]);
  // head
  const head = new T.Group(); head.position.set(0, 0.64, 0.03); body.add(head);
  const skull = mesh(ball3(0.3, 28, 20), fur, 0, 0, 0, head); skull.scale.set(1.16, 0.96, 0.96);
  fluff(head, [0, 0, 0], [0.335, 0.275, 0.275], 1250, 0.82, v => !(v.z > 0.42 && Math.abs(v.x) < 0.66 && v.y > -0.62 && v.y < 0.5));
  fluff(head, [0, -0.1, 0.05], [0.34, 0.16, 0.2], 460, 1.0, v => Math.abs(v.x) > 0.5 && v.y < 0.4, [0, -0.75, 0]);
  const eyes = [], ears = [];
  for (const s of [-1, 1]) {
    const e = new T.Group(); e.position.set(s * 0.128, 0.02, 0.232); e.rotation.y = s * 0.24; head.add(e);
    mesh(ball3(0.092, 20, 16), dark, 0, 0, -0.006, e, false).scale.z = 0.62; mesh(ball3(0.082, 20, 16), iris, 0, 0, 0.006, e, false).scale.z = 0.66;
    const p = new T.Group(); e.add(p); mesh(ball3(0.047, 16, 12), dark, 0, 0, 0.043, p, false).scale.z = 0.5; mesh(ball3(0.016, 8, 8), new T.MeshBasicMaterial({ color: '#fff' }), 0.022, 0.024, 0.066, p, false); eyes.push(p);
    const lid = mesh(new T.SphereGeometry(0.1, 20, 8, 0, 6.3, 0, 1.12), fur, 0, 0.004, -0.004, e, false); lid.scale.z = 0.8; lid.rotation.set(0.12, 0, s * -0.3);
    mesh(ball3(0.082, 16, 12), pale, s * 0.052, -0.105, 0.236, head, false).scale.set(1, 0.8, 0.72);
    const m = mesh(new T.TorusGeometry(0.036, 0.0065, 6, 14, PI), dark, s * 0.036, -0.158, 0.286, head, false); m.rotation.x = -0.2;
    const ear = new T.Group(); ear.position.set(s * 0.225, 0.285, 0.01); ear.rotation.z = s * -0.5; head.add(ear);
    mesh(new T.ConeGeometry(0.105, 0.23, 16), fur, 0, 0.07, 0, ear).scale.z = 0.5; mesh(new T.ConeGeometry(0.066, 0.165, 14), pink, 0, 0.062, 0.03, ear, false).scale.z = 0.4; ears.push(ear);
    const w = new T.BufferGeometry().setFromPoints([0, 1, 2].flatMap(i => [new T.Vector3(s * 0.1, -0.1 - i * 0.018, 0.275), new T.Vector3(s * 0.44, -0.05 - i * 0.055, 0.23)])); head.add(new T.LineSegments(w, new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 })));
  }
  mesh(ball3(0.034, 14, 10), pink, 0, -0.052, 0.288, head, false).scale.set(1.15, 0.72, 0.7); mesh(ball3(0.05, 14, 10), pale, 0, -0.178, 0.226, head, false);
  // arms with keeper gloves, short furry legs
  const arm = s => { const l = limb(body, s * 0.35, 0.22, 0.105, 0.2, kit, 0.09, 0.18, kit); mesh(new T.CylinderGeometry(0.1, 0.1, 0.06, 16), cuff, 0, l.end + 0.02, 0, l.b); mesh(ball3(0.135, 18, 14), glove, 0, l.end - 0.07, 0.01, l.b).scale.set(1, 1, 0.66); for (const i of [-1, 0, 1]) { const q = mesh(pill(0.046, 0.075), glove, i * 0.078, l.end - 0.195 + Math.abs(i) * 0.018, 0.012, l.b); q.rotation.z = i * 0.16; } { const q = mesh(pill(0.044, 0.06), glove, s * -0.14, l.end - 0.07, 0.03, l.b); q.rotation.z = s * -0.75; } return l; };
  const leg = s => { const l = limb(body, s * 0.19, -0.33, 0.13, 0.07, fur, 0.115, 0.06, fur); fluff(l.b, [0, -0.06, 0], [0.12, 0.13, 0.12], 170, 0.72, undefined, [0, -0.9, 0]); mesh(ball3(0.13, 16, 12), fur, 0, l.end - 0.04, 0.05, l.b).scale.set(1, 0.68, 1.35); return l; };
  const o = { shirt: shirtMap, g, body, head, eyes, ears, L: arm(-1), R: arm(1), l: leg(-1), r: leg(1), stand: 0.72, tail: [] };
  for (let i = 0; i < 8; i++) { const t = new T.Group(); body.add(t); const r = [0.09, 0.11, 0.13, 0.145, 0.15, 0.145, 0.12, 0.08][i]; mesh(ball3(r, 14, 10), fur, 0, 0, 0, t); fluff(t, [0, 0, 0], [r, r, r], 110, 0.85 + r, undefined, [0, 0.35, -0.2]); o.tail.push(t); }
  o.coat = i => { const k = COATS[i] || COATS[0]; fur.color.set(k.c); pale.color.set(k.a); iris.color.set(k.e); for (const [m, tone] of coats) { tone.forEach((t, j) => m.setColorAt(j, col.set(t < 0.52 ? k.c : t < 0.84 ? k.a : k.b))); m.instanceColor.needsUpdate = true; } };
  o.idle = (t, mood = 1) => { // tail, ears, breathing
    o.tail.forEach((q, i) => { const a = i / 7, w = Math.sin(t * 2.4 - i * 0.55) * 0.14 * i * 0.4 * mood; q.position.set(0.12 + Math.sin(a * 1.7) * 0.52 + w, -0.27 + a * a * 0.62, -0.3 - Math.sin(a * 2.9) * 0.16); });
    ears.forEach((e, i) => { e.rotation.z = (i ? -0.5 : 0.5) + (mood < 0.5 ? (i ? -0.55 : 0.55) : 0) + (Math.sin(t * 1.3 + i * 2) > 0.985 ? 0.25 : 0); });
    torso.scale.y = 0.45 + Math.sin(t * 2.2) * 0.006;
  };
  o.look = (x, y) => eyes.forEach(p => p.position.set(clamp(x, -1, 1) * 0.024, clamp(y, -1, 1) * 0.02, 0));
  return o;
})();

/* ---------- ball, trail, markers ---------- */
const ball = mesh(ball3(R + 0.006, 32, 24), mat('#fff', { roughness: 0.42, map: paint(512, 256, (g, w, h) => {
  const f = (1 + Math.sqrt(5)) / 2, V = [], C = [], n = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  for (const a of [-1, 1]) for (const b of [-f, f]) V.push(n([0, a, b]), n([a, b, 0]), n([b, 0, a])); for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) C.push(n([a, b, c])); C.push(n([0, a / f, b * f]), n([a / f, b * f, 0]), n([a * f, 0, b / f])); }
  const im = g.createImageData(w, h), dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const th = (j + 0.5) / h * PI, ph = i / w * 2 * PI, x = Math.cos(ph) * Math.sin(th), y = Math.cos(th), z = Math.sin(ph) * Math.sin(th); let a = -2; for (const v of V) a = Math.max(a, dot(v, x, y, z)); let p = -2, q = -2; for (const v of C) { const e = dot(v, x, y, z); if (e > p) { q = p; p = e; } else if (e > q) q = e; } const pent = a > 0.935 || Math.acos(p) - (Math.acos(a) - 0.02) > 0.2, line = p - q < 0.012, c = pent ? [16, 58, 56] : line ? [150, 168, 160] : [252, 250, 244], k = (j * w + i) * 4; im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0);
}) }));
const blot = mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: paint(64, 64, (g, w) => { const k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#001a0ee0'); k.addColorStop(0.45, '#001a0e88'); k.addColorStop(1, '#001a0e00'); g.fillStyle = k; g.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 0, 0.012, 0, scene, false); blot.rotation.x = -PI / 2;
const TN = 26, trail = (() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(TN * 6), 3)); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(TN * 6), 3)); const ix = []; for (let i = 0; i < TN - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.frustumCulled = false; scene.add(m); return m; })();
const ring = (r, w, c) => { const m = mesh(new T.RingGeometry(r - w, r, 48), new T.MeshBasicMaterial({ color: c, transparent: true, side: T.DoubleSide, depthTest: false, fog: false }), 0, 0, 0, scene, false); m.renderOrder = 5; m.visible = false; return m; };
const aimRing = ring(0.3, 0.06, '#ffe768'), spotRing = ring(0.42, 0.075, '#ffe768'), closeRing = ring(1, 0.055, '#fff3dc'), dotMark = ring(0.1, 0.1, '#ffe768');

/* ---------- confetti and cup ---------- */
const CN = 280, conf = new T.InstancedMesh(new T.PlaneGeometry(0.1, 0.16), new T.MeshBasicMaterial({ side: T.DoubleSide }), CN), bits = [];
for (let i = 0; i < CN; i++) { conf.setColorAt(i, col.set(pick(['#ff6a4d', '#fff3dc', '#ffe768', '#2fb39f']))); bits.push({ p: [0, -9, 0], v: [0, 0, 0], r: Math.random() * 9, s: 2 + Math.random() * 6 }); }
conf.frustumCulled = false; conf.visible = false; scene.add(conf);
function party(x, y, z, wide = 3) { if (calm) return; conf.visible = true; bits.forEach(b => { b.p = [x + (Math.random() - 0.5) * wide, y + Math.random() * 1.4, z + (Math.random() - 0.5) * wide]; b.v = [(Math.random() - 0.5) * 5, 2 + Math.random() * 5, (Math.random() - 0.5) * 4]; }); }
const cup = new T.Group(); { const gold = mat('#ffc83a', { roughness: 0.28, metalness: 0.35, emissive: '#7a4a00', emissiveIntensity: 0.45 }); mesh(new T.LatheGeometry([[0.001, 0], [0.17, 0], [0.17, 0.05], [0.06, 0.09], [0.04, 0.2], [0.07, 0.25], [0.19, 0.36], [0.23, 0.56], [0.24, 0.62], [0.2, 0.62], [0.17, 0.42], [0.001, 0.34]].map(p => new T.Vector2(...p)), 32), gold, 0, 0, 0, cup); for (const s of [-1, 1]) mesh(new T.TorusGeometry(0.115, 0.022, 10, 26), gold, s * 0.215, 0.47, 0, cup).scale.y = 1.15; cup.visible = false; scene.add(cup); }

/* ---------- sound, all made here ---------- */
const snd = (() => {
  let c, out, crowd, noise;
  const env = (n, a, d, v) => { const g = c.createGain(), t = c.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); n.connect(g); g.connect(out); return g; };
  const hiss = (f, q, a, d, v, type = 'bandpass') => { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); env(b, a, d, v); s.start(c.currentTime, Math.random()); s.stop(c.currentTime + a + d + 0.05); return b; };
  const tone = (type, f0, f1, a, d, v) => { const s = c.createOscillator(), t = c.currentTime; s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(s, a, d, v); s.start(); s.stop(t + a + d + 0.05); return s; };
  const S1 = {
    kick() { tone('sine', 170, 46, 0.003, 0.16, 0.9); hiss(1500, 0.8, 0.002, 0.05, 0.4); },
    thud() { tone('sine', 120, 50, 0.003, 0.14, 0.6); hiss(700, 0.7, 0.002, 0.08, 0.35); },
    post() { for (const f of [623, 1420, 2210, 3170]) tone('sine', f, f * 0.995, 0.002, 0.7, 0.16); tone('triangle', 240, 200, 0.002, 0.12, 0.4); },
    net() { hiss(3200, 0.6, 0.01, 0.28, 0.28); }, bounce() { tone('sine', 110, 60, 0.003, 0.07, 0.25); },
    whistle() { for (const f of [2350, 2480]) { const o = tone('square', f, f, 0.01, 0.34, 0.05), l = c.createOscillator(), g = c.createGain(); l.frequency.value = 32; g.gain.value = 60; l.connect(g); g.connect(o.frequency); l.start(); l.stop(c.currentTime + 0.4); } },
    roar(v = 1) { hiss(620, 0.5, 0.12, 2.6, 0.55 * v); hiss(1250, 0.7, 0.2, 2.0, 0.3 * v); }, groan() { hiss(330, 0.9, 0.15, 1.3, 0.4); },
    meow(up = 1) { const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), h = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(430 * up, t); o.frequency.linearRampToValueAtTime(760 * up, t + 0.13); o.frequency.linearRampToValueAtTime(520 * up, t + 0.5); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1900, t + 0.16); f.frequency.linearRampToValueAtTime(800, t + 0.5); h.type = 'lowpass'; h.frequency.value = 3200; o.connect(f); f.connect(h); env(h, 0.05, 0.46, 0.5); o.start(); o.stop(t + 0.6); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => c.state === 'running' && (tone('triangle', f, f, 0.01, i === 3 ? 0.9 : 0.22, 0.34), tone('sawtooth', f, f, 0.01, i === 3 ? 0.7 : 0.18, 0.06)), i * 150)); }
  };
  return {
    start() { if (c) { c.resume(); return; } try { c = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } out = c.createGain(); out.gain.value = keep.sound ? 0.5 : 0; out.connect(c.destination); noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = 480; b.Q.value = 0.45; crowd = c.createGain(); crowd.gain.value = 0.0001; s.connect(b); b.connect(crowd); crowd.connect(out); s.start(); },
    play(n, ...a) { if (c && keep.sound) try { S1[n](...a); } catch { } }, mood(v) { if (c) crowd.gain.setTargetAtTime(v, c.currentTime, 0.4); }, pause(h) { if (c) h ? c.suspend() : c.resume(); }, apply() { if (c) out.gain.setTargetAtTime(keep.sound ? 0.5 : 0, c.currentTime, 0.05); }
  };
})();

/* ---------- state ---------- */
let frameNow = true, mode = 'title', clock = 0, M = null, P = null, hype = 0.12, shake = 0, side = null, taught = { shoot: false, save: false };
let rival = null, wallMen = [], striker = null; const bp = [0, 0, 0], at = [0, 0, 0], BENCH = [-8.2, 5.2];
const team = () => S.TEAMS[M ? M.level : keep.level], skill = () => S.skillFor(team(), keep.form);
let sayEnd = 0; const say = (a, b = '', ms = 1500, quiet) => { $('say').classList.toggle('quiet', !!quiet); $('big').textContent = a; $('sub').textContent = b; $('say').classList.add('on'); sayEnd = clock + ms / 1000; }, hush = () => { sayEnd = 0; $('say').classList.remove('on'); };
const hint = t => { $('hint').hidden = !t; if (t) $('hint').textContent = t; };
const count = a => a.filter(Boolean).length;
function board() {
  $('score').hidden = !M; $('quit').hidden = !M; if (!M) return; $('nb').textContent = team().name;
  const told = P?.told, n = M[side]?.length || 0, from = Math.max(0, Math.floor((told ? n - 1 : n) / 5) * 5), pips = (a, now) => { return Array.from({ length: 5 }, (_, i) => { const v = a[from + i]; return `<i class="pip ${v === true ? 'g' : v === false ? 'x' : now && !told && a.length === from + i ? 'now' : ''}"></i>`; }).join(''); };
  $('pa').innerHTML = pips(M.you, side === 'you'); $('pb').innerHTML = pips(M.them, side === 'them'); $('sa').textContent = count(M.you); $('sb').textContent = count(M.them);
}
function dress() { // kit out the other team
  for (const m of [rival, striker, ...wallMen]) if (m) scene.remove(m.g);
  const t = team(), look = i => ({ shirt: t.shirt, trim: t.trim, shorts: t.shorts, skin: SKIN[i % 5], hair: HAIR[(i * 2 + 1) % 5], cut: 1.35 + (i % 3) * 0.2 });
  rival = person({ shirt: t.gk, trim: t.gk2, shorts: t.gk2, skin: SKIN[1], hair: HAIR[0], glove: '#f4f6ee' }); striker = person(look(2)); wallMen = [0, 1, 3, 4].map(i => person(look(i)));
}

/* ---------- cameras ---------- */
const C = { p: [0, 1.6, 8], l: [0, 1, 0], f: 40 }, G = { p: [0, 1.6, 8], l: [0, 1, 0], f: 40, k: 4 };
const fovFor = (half, dist, min, max = 74) => clamp(2 * Math.atan(half / dist / cam.aspect) * 180 / PI, min, max);
function aimCam(o, snap, k = 4) { Object.assign(G, o, { k }); if (snap) { C.p = [...G.p]; C.l = [...G.l]; C.f = G.f; moveCam(0); } }
function moveCam(dt) {
  const s = 1 - Math.exp(-G.k * dt); for (let i = 0; i < 3; i++) { C.p[i] = lerp(C.p[i], G.p[i], s); C.l[i] = lerp(C.l[i], G.l[i], s); } C.f = lerp(C.f, G.f, s);
  const j = calm ? 0 : shake * 0.09; cam.position.set(C.p[0] + Math.sin(clock * 71) * j, C.p[1] + Math.sin(clock * 57) * j, C.p[2]); cam.lookAt(...C.l); if (Math.abs(cam.fov - C.f) > 0.01) { cam.fov = C.f; cam.updateProjectionMatrix(); }
  shake *= Math.exp(-6 * dt);
}
const kickCam = s => { const d = Math.hypot(s.x, s.z), u = [s.x / d, s.z / d], b = 7.4; return { p: [s.x + u[0] * b, 1.95, s.z + u[1] * b], l: [s.x * 0.06, 0.55, 0], f: fovFor(GX + (cam.aspect < 1 ? 0.75 : 2), d + b, 30) }; };
const saveCam = () => { if (cam.aspect < 1) { const f = 62, D = (GX + 0.6) / (Math.tan(f * PI / 360) * cam.aspect), h = Math.min(D * 0.5, 8.5), b = Math.sqrt(D * D - h * h); return { p: [0, h, -b], l: [0, h - Math.tan(0.3) * b, 0], f }; } const f = 34, half = Math.atan(Math.tan(f * PI / 360) * cam.aspect), d = Math.max(7.6, (GX + 0.65) / Math.tan(half)); return { p: [0, 1.75 + d * 0.035, -d], l: [0, 1.15, 3], f }; };
const cueCam = (x, z, near = 1) => ({ p: [x + 0.9, 1.25, z + 4.3 * near * (cam.aspect < 0.8 ? 1.25 : 1)], l: [x, 0.95, z], f: 34 });
const titleCam = () => cam.aspect > 1.05 ? cup.visible ? { p: [-0.95, 0.95, 7.5], l: [-1.5, 1.42, 0], f: 31 } : { p: [-0.75, 0.72, 5.6], l: [-1.12, 1.12, 0], f: 31 } : cup.visible ? { p: [0.25, 1.1, 9.4], l: [0, 1.72, 0], f: fovFor(1.15, 7, 30, 46) } : { p: [0.25, 0.8, 7.4], l: [0, 1.12, 0], f: fovFor(1.15, 7, 30, 46) };

/* ---------- poses ---------- */
const wave = (a, b, t) => a + (b - a) * (0.5 + 0.5 * Math.sin(t));
function keeperPose(m, k, t, cat) {
  const q = S.keeperAt(k, t), s = q.s; let [hx, hy] = q.hip; const phi = Math.atan2(q.hand[0] - hx, q.hand[1] - hy), travel = k.hipE ? Math.hypot(k.hipE[0] - k.x, k.hipE[1] - k.hipY) : 0, full = clamp(travel / 0.55, 0, 1);
  let rot = phi * s * lerp(0.3, 1, full); const te = k.t0 == null ? 99 : k.t0 + k.dur + 0.12, f = clamp((t - te) / 0.42, 0, 1), down = full > 0.25;
  if (f) { hy = lerp(hy, down ? k.low - 0.03 : k.hipY, f * f); if (down) rot = lerp(rot, Math.sign(phi || 1) * 1.5, f); }
  m.g.position.set(hx, hy, KZ); m.g.rotation.set(0, 0, -rot); const psi = phi - rot, b = s ? 0 : Math.sin(clock * (cat ? 5.2 : 8)) * 0.05, set0 = cat || k.t0 == null || t <= 0 ? 0 : Math.sin(PI * clamp(t / (k.t0 + 0.06), 0, 1)); m.g.position.y += b * (cat ? 0.35 : 0.7) - set0 * 0.1;
  const u = clamp(s * 1.6, 0, 1), w = cat ? 0.95 : 0.8;
  set(m, { L: [lerp(0.35, 0.12, u), lerp(w + b, PI + psi - 0.12, u), lerp(0.55, 0.06, u)], R: [lerp(0.35, 0.12, u), lerp(w + b, PI - psi - 0.12, u), lerp(0.55, 0.06, u)], l: cat ? [lerp(0, -0.5, u), 0.18, 0.1] : [lerp(0.55 + set0 * 0.3, phi > 0 ? 0.1 : 0.9, u), lerp(0.2, 0.1, u), lerp(0.95 + set0 * 0.55, phi > 0 ? 0.3 : 1.5, u)], r: cat ? [lerp(0, 0.3, u), 0.18, 0.1] : [lerp(0.55 + set0 * 0.3, phi > 0 ? 0.9 : 0.1, u), lerp(0.2, 0.1, u), lerp(0.95 + set0 * 0.55, phi > 0 ? 1.5 : 0.3, u)], lean: cat ? 0 : lerp(0.28, 0, u), turn: 0 });
  if (cat) { m.body.scale.set(1 - 0.05 * u, 1 + 0.13 * u * (1 - f), 1); m.head.rotation.set(0, 0, rot * 0.55); }
}
function cueFront(t, mood) { // facing us: glad, plain or sad
  const h = mood > 1 ? Math.abs(Math.sin(t * (mood > 2 ? 4 : 7))) * (mood > 2 ? 0.1 : 0.32) : 0; cue.g.rotation.set(0, mood > 2 ? Math.sin(t * 1.1) * 0.15 : mood > 1 ? Math.sin(t * 3.5) * 0.35 : 0.12, 0); cue.body.scale.set(1, 1, 1); cue.g.position.y = 0.72 + h; cue.head.rotation.set(mood < 0.5 ? 0.35 : 0, 0, mood > 1 ? Math.sin(t * 7) * 0.12 : Math.sin(t * 0.9) * 0.06);
  if (mood > 2) set(cue, { L: [0.12, 2.74, 0.1], R: [0.12, 2.74, 0.1], l: [0, 0.18, h], r: [0, 0.18, h], lean: 0, turn: 0 });
  else if (mood > 1) set(cue, { L: [0.1, 2.5 + Math.sin(t * 14) * 0.3, 0.3], R: [0.1, 2.5 - Math.sin(t * 14) * 0.3, 0.3], l: [0, 0.16, h], r: [0, 0.16, h], lean: 0, turn: 0 });
  else if (mood < 0.5) set(cue, { L: [0.12, 0.14, 0.1], R: [0.12, 0.14, 0.1], l: [0, 0.14, 0], r: [0, 0.14, 0], lean: 0.12, turn: 0 });
  else set(cue, { L: [0.35, wave(0.75, 0.95, t * 2), 0.6], R: [0.35, wave(0.75, 0.95, t * 2 + 1), 0.6], l: [0, 0.18, 0], r: [0, 0.18, 0], lean: 0, turn: 0 });
}
function wallPose(sim, t) { (P?.wall || []).forEach((w, i) => { const m = wallMen[i], up = S.jumpAt(P.jump, t + (w.lag || 0)); m.g.position.set(w.x, m.stand + up, w.z); const s = P.spot; m.g.rotation.set(0, Math.atan2(s.x - w.x, s.z - w.z), 0); set(m, { L: [0.45, -0.3, 0.7], R: [0.45, -0.3, 0.7], l: [up * 0.7, 0.05, up * 1.9], r: [up * 0.7, 0.05, up * 1.9], lean: 0.04, turn: Math.sin(clock * 1.7 + i) * 0.05 }); }); }
function strikerPose(t) {
  const m = striker, s = P.shot, dx = s.target[0] - s.p0[0], dz = -s.p0[2], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, run = clamp((t + 1.2) / 1.12, 0, 1);
  const a = [s.p0[0] - ux * 3.6 - uz * 1.3, s.p0[2] - uz * 3.6 + ux * 1.3], b = [s.p0[0] - ux * 0.32 - uz * 0.24, s.p0[2] - uz * 0.32 + ux * 0.24], after = clamp((t - 0.05) / 0.5, 0, 1);
  m.g.position.set(lerp(a[0], b[0], run) + ux * after * 0.6, m.stand, lerp(a[1], b[1], run) + uz * after * 0.6); m.g.rotation.set(0, Math.atan2(ux, uz), 0);
  const ph = run * 13, r = run > 0 && run < 1 ? 1 : 0, sw = t < -0.2 ? 0 : t < -0.04 ? (t + 0.2) / 0.16 : t < 0.12 ? 1 - (t + 0.04) / 0.16 * 2.4 : lerp(-1.4, 0, clamp((t - 0.12) / 0.4, 0, 1)); m.g.position.y += r * Math.abs(Math.sin(ph)) * 0.05;
  const done = P.sim && t > P.sim.tRes + 0.15, glad = done && P.sim.res === 'goal';
  if (glad) { m.g.position.y += Math.abs(Math.sin(clock * 8)) * 0.25; set(m, { L: [0, 2.7, 0.2], R: [0, 2.7, 0.2], l: [0, 0.1, 0.2], r: [0, 0.1, 0.2], lean: -0.1 }); }
  else if (done) set(m, { L: [2.3, 0.35, 2.1], R: [2.3, 0.35, 2.1], l: [0, 0.08, 0], r: [0, 0.08, 0], lean: 0.18 });
  else set(m, { L: [Math.sin(ph) * 0.9 * r + (sw ? 0.7 : 0.1), 0.25, 0.7], R: [-Math.sin(ph) * 0.9 * r - (sw ? 0.5 : -0.1), sw ? 0.7 : 0.25, 0.7], l: [-Math.sin(ph) * 0.95 * r + (sw ? 0.15 : 0), 0.04, r * (0.5 + 0.5 * Math.cos(ph)) + (sw ? 0.25 : 0)], r: sw ? [-sw * 1.0, 0.06, clamp(sw, 0, 1) * 1.5] : [Math.sin(ph) * 0.95 * r, 0.04, r * (0.5 - 0.5 * Math.cos(ph))], lean: 0.14 * r + (sw < 0 ? -0.12 : 0) });
}

/* ---------- showing a shot at time t ---------- */
const hits = ['kick', 'wall', 'post', 'save', 'catch', 'net', 'bounce', 'goal', 'miss'];
let lastBall = [0, 0, 0];
function show(t) {
  if (P.sim && t >= 0) S.ballAt(P.sim, t, bp); else { bp[0] = P.shot?.p0[0] ?? P.spot.x; bp[1] = R; bp[2] = P.shot?.p0[2] ?? P.spot.z; }
  const d = [bp[0] - lastBall[0], bp[1] - lastBall[1], bp[2] - lastBall[2]], L = Math.hypot(...d); if (L > 0.0005 && L < 3) { const ax = new T.Vector3(d[2], 0, -d[0]); if (ax.lengthSq() > 1e-8) ball.rotateOnWorldAxis(ax.normalize(), L / R * 0.8); if (P.shot) ball.rotateOnWorldAxis(new T.Vector3(0, 1, 0), P.shot.side * L * 0.5); } lastBall = [...bp];
  ball.position.set(...bp); const e = P.sim?.ev.find(x => x.k === 'net'); net.shape(e?.p, e ? t - e.t : -1);
  if (P.side === 'you') { keeperPose(rival, P.keep, t); wallPose(P.sim, t); } else { keeperPose(cue, P.keep, t, true); strikerPose(t); if (t < 0 && t > -1.1) cue.g.rotation.z = Math.sin(clock * 22) * 0.05 * clamp(t + 1.1, 0, 1); }
  // glowing trail behind the ball
  const pos = trail.geometry.attributes.position, c = trail.geometry.attributes.color, q = [0, 0, 0], q2 = [0, 0, 0], n = new T.Vector3(), v = new T.Vector3(), on = P.sim && t > 0 && t < P.sim.tRes + 0.35; trail.visible = !!on;
  if (on) { for (let i = 0; i < TN; i++) { const s = Math.min(t, P.sim.tRes + 0.02) - i * 0.0125; S.ballAt(P.sim, Math.max(0, s), q); S.ballAt(P.sim, Math.max(0, s - 0.01), q2); v.set(q[0] - q2[0], q[1] - q2[1], q[2] - q2[2]); n.set(cam.position.x - q[0], cam.position.y - q[1], cam.position.z - q[2]).cross(v).normalize().multiplyScalar(R * 0.95 * (1 - i / TN)); if (!isFinite(n.x)) n.set(0, 0, 0); pos.setXYZ(i * 2, q[0] + n.x, q[1] + n.y, q[2] + n.z); pos.setXYZ(i * 2 + 1, q[0] - n.x, q[1] - n.y, q[2] - n.z); const k = (1 - i / TN) ** 2 * 0.55 * clamp(1 - (t - P.sim.tRes) * 3, 0, 1) * clamp((Math.hypot(cam.position.x - q[0], cam.position.y - q[1], cam.position.z - q[2]) - 2.6) / 2.5, 0, 1); for (const o of [0, 1]) c.setXYZ(i * 2 + o, k, k * 0.86, k * 0.42); } pos.needsUpdate = c.needsUpdate = true; }
}
function noises(a, b) { for (const e of P.sim.ev) if (e.t > a && e.t <= b) { if (e.k === 'kick') snd.play('kick'); if (e.k === 'wall' || e.k === 'save') snd.play('thud'); if (e.k === 'catch') snd.play('thud'); if (e.k === 'post') { snd.play('post'); shake = 1; } if (e.k === 'net') snd.play('net'); if (e.k === 'bounce' && e.v > 3) snd.play('bounce'); } }

/* ---------- match flow ---------- */
const hide = (...a) => a.forEach(m => { if (m) m.g.visible = false; });
function clean() { $('swipe').setAttribute('d', ''); $('demo').setAttribute('d', ''); $('finger').setAttribute('visibility', 'hidden'); $('replay').hidden = true; aimRing.visible = spotRing.visible = closeRing.visible = dotMark.visible = false; conf.visible = false; cup.visible = false; trail.visible = false; net.shape(null); drag = null; keys = null; }
function next() {
  clean(); const v = S.verdict(M.you, M.them); if (v) return over(v);
  side = M.you.length === M.them.length ? 'you' : 'them'; hide(rival, striker, ...wallMen); hint(null); side === 'you' ? yourKick() : theirKick(); board();
}
function yourKick() {
  const n = M.you.length, b = S.SPOTS[n < 5 ? n : 1 + n % 4], f = (M.level % 2 ? -1 : 1) * (n > 4 ? -1 : 1), spot = { ...b, x: b.x * f };
  P = { side: 'you', spot, wall: S.wallFor(spot), jump: { t: 0.1, h: 0.3 + 0.05 * M.level, d: 0.62 }, t: 0 };
  { const k = skill(); P.keep = { ...S.HUMAN, speed: k.speed, reach: k.reach, x: spot.wall ? -Math.sign(spot.x) * k.start : 0 }; } mode = 'aim';
  rival.g.visible = true; P.wall.forEach((w, i) => { wallMen[i].g.visible = true; }); cue.g.position.set(BENCH[0], 0.72, BENCH[1]); nearEnd.visible = true; farEnd.visible = false; net.m.opacity = 0.5;
  blades.visible = true; blades.position.set(spot.x, 0, spot.z); aimCam(kickCam(spot), true); show(0); wallPose(null, 0);
  hint(n === 0 && !taught.shoot ? 'Draw the shot: start at the ball, finish where you want it to go' : spot.wall && n < 3 && !taught.bend ? 'Draw a curve to bend it round the wall. Draw faster to hit it harder' : n === 1 && M.level === 2 ? 'This keeper remembers your last two corners. Keep switching' : null);
  say(n > 4 ? 'Sudden death' : spot.wall ? 'Free kick' : 'Penalty', `${Math.round(Math.hypot(spot.x, spot.z))} metres`, 1200, true);
}
function shotFrom(pts) { // turn the drawn line into a shot
  const a = pts[0], b = pts[pts.length - 1], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < H * 0.1 || a.y - b.y < H * 0.06) return null;
  const end = onGoal(b.x, b.y, 0); if (!end) return null; const s = P.spot, p0 = [s.x, R, s.z], sc = dot3(...p0), tgt = [clamp(end[0], -9, 9), clamp(end[1], R + 0.03, 7)];
  const secs = Math.max(0.05, (b.t - a.t) / 1000), power = clamp(len / H / secs / 2.1, 0.28, 1.2), dist = Math.hypot(s.x - tgt[0], s.z), tf = Math.max(s.z < 13 ? 0.5 : 0.56, dist / (17.5 + 13.5 * Math.min(power, 1.05)));
  if (power > 1.08) { tgt[1] += (power - 1.08) * 5 * Math.random(); tgt[0] += (Math.random() - 0.5) * 0.9; }
  const mid = [(p0[0] + tgt[0]) / 2, (p0[1] + tgt[1]) / 2, p0[2] / 2], m = dot3(...mid), ex = dot3(tgt[0], Math.min(tgt[1], 6), 0), cx = ex.x - sc.x, cy = ex.y - sc.y, L2 = cx * cx + cy * cy || 1, f = clamp(((m.x - sc.x) * cx + (m.y - sc.y) * cy) / L2, 0.05, 0.95);
  const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy; let q = pts[1] || b; for (const p of pts) { q = p; if (((p.x - a.x) * vx + (p.y - a.y) * vy) / l2 >= f) break; } // how far the line strays from straight there
  const g = clamp(((q.x - a.x) * vx + (q.y - a.y) * vy) / l2, 0, 1), ox = q.x - a.x - vx * g, oy = q.y - a.y - vy * g, dep = new T.Vector3(...mid).applyMatrix4(cam.matrixWorldInverse).z * -1, mpp = 2 * dep * Math.tan(cam.fov * PI / 360) / H;
  return { p0, target: tgt, tf, side: clamp(ox * mpp * 1.12, -2.4, 2.4), lift: clamp(-oy * mpp, 0.95 * tf * tf, 2.9), wall: P.wall, jump: P.jump, seed: 1 + Math.floor(Math.random() * 1e9) };
}
function shoot(shot) {
  const g = S.guess(shot, skill(), Math.random, M.aims); (M.aims = M.aims || []).push(shot.target); P.known = g.known; P.keep = S.leap(P.keep, [g.x, g.y], g.t0); P.shot = shot; P.sim = S.simulate({ ...shot, keep: P.keep }); P.t = -0.001; P.told = false; mode = 'shot'; hush(); taught.shoot = true; if (P.wall.length) taught.bend = true; hint(null); hype = 0.35; $('demo').setAttribute('d', ''); $('finger').setAttribute('visibility', 'hidden');
}
function theirKick() {
  const n = M.them.length, shot = S.theirShot(team(), n, Math.random); if (M.level % 2) shot.p0[0] *= -1;
  P = { side: 'them', shot, spot: { x: shot.p0[0], z: shot.p0[2] }, t: -2.1, keep: { ...S.CUE }, told: false, whistle: false }; P.sim = S.simulate({ ...shot, keep: P.keep }); mode = 'shot';
  striker.g.visible = true; nearEnd.visible = false; farEnd.visible = true; blades.visible = false; net.m.opacity = 0.2; aimCam(saveCam(), true); show(P.t);
  hint(n < 2 && !taught.save ? 'Tap where the ball is heading and Cue will leap there' : null); say('Cue’s turn', team().name + ' to shoot', 1300, true);
}
function tapSave(x, y) {
  if (P.keep.t0 != null || P.t < -0.7 || P.t > P.sim.tRes - 0.03) return; const g = onGoal(x, y, KZ); if (!g) return; const to = [clamp(g[0], -4.1, 4.1), clamp(g[1], 0.2, 2.9)];
  P.keep = S.leap(P.keep, to, P.t + 0.015); P.sim = S.simulate({ ...P.shot, keep: P.keep }); taught.save = true; hint(null); spotRing.position.set(to[0], to[1], KZ); spotRing.material.color.set('#ff6a4d'); spotRing.material.opacity = 1; P.tap = clock; snd.play('meow', 1.25);
}
function verdictText() {
  const s = P.sim, bend = Math.abs(P.shot.side), fast = `${Math.round(s.speed)} km/h`, y = s.ev.find(e => e.k === 'goal')?.p || [0, 0];
  if (P.side === 'you') {
    M.you.push(s.res === 'goal'); keep.form = S.formAfter(team(), keep.form, s.res === 'goal', keep.kicks++); save(); const curl = bend > 0.5 ? `, ${bend.toFixed(1)} m of bend` : '';
    if (s.res === 'goal') { say(s.frame ? 'In off the ' + s.frame + '!' : Math.abs(y[0]) > 2.7 && y[1] > 1.7 ? 'Top corner!' : bend > 1.1 && P.wall.length ? 'Round the wall!' : pick(['Goal!', 'Goal!', 'What a strike!']), fast + curl, 1900); hype = 1; snd.play('roar'); party(bp[0], 2.6, 1, 6); }
    else { say({ saved: s.caught ? 'Caught' : 'Saved', blocked: 'Hits the wall', post: 'Off the post', bar: 'Off the bar', over: 'Over the bar', wide: 'Wide', short: 'Too soft' }[s.res], { blocked: 'Bend it round them, or lift it over', over: 'Finish your line a little lower' }[s.res] || (s.res === 'saved' && P.known ? 'He remembered that corner' : fast), 1500); snd.play('groan'); hype = 0.3; }
  } else {
    M.them.push(s.res === 'goal');
    if (s.res === 'goal') { say(s.frame ? 'In off the ' + s.frame : team().name + ' score', P.keep.t0 == null ? 'Tap while the ball is in the air' : fast, 1700); snd.play('groan'); hype = 0.35; }
    else if (s.res === 'saved') { say(s.caught ? 'Cue catches it!' : pick(['Cue saves it!', 'What a paw!', 'Not past Cue!']), fast, 1900); hype = 1; snd.play('roar', 0.9); shake = 0.6; }
    else { say({ post: 'Off the post!', bar: 'Off the bar!', wide: 'Wide', over: 'Over the bar' }[s.res] || 'Missed', 'Cue wasn’t worried', 1500); hype = 0.6; snd.play('roar', 0.5); }
  }
  board();
}
function afterKick() {
  const s = P.sim, great = P.side === 'you' ? s.res === 'goal' && (Math.abs(P.shot.side) > 0.8 || s.frame || Math.random() < 0.4) : s.res === 'saved';
  if (calm) return next(); if (great) return replay(); if (P.side === 'you' && s.res === 'goal') return dance(); next();
}
function replay() {
  mode = 'replay'; hush(); clean(); P.rt = Math.max(-0.02, P.sim.tRes - 0.62); $('replay').hidden = false; hint(null); const x = P.side === 'you' ? P.sim.ev.find(e => e.k === 'goal').p[0] : P.keep.hipE ? P.keep.hipE[0] : 0, far = cam.aspect < 0.9 ? 1.45 : 1;
  if (P.side === 'you') { net.m.opacity = 0.32; nearEnd.visible = false; farEnd.visible = true; blades.visible = false; aimCam({ p: [x * 0.3, 0.75, -3.6 * far], l: [x * 0.75, 1.25, 2], f: far > 1 ? 66 : 52 }, true); }
  else { nearEnd.visible = true; farEnd.visible = false; net.m.opacity = 0.5; aimCam({ p: [x * 0.45 + (x < 0 ? 1.5 : -1.5), 0.8, 6.4 * far], l: [x * 0.85, 1.1, 0], f: far > 1 ? 56 : 38 }, true); }
}
function dance() { mode = 'dance'; hush(); clean(); P.rt = 0; nearEnd.visible = true; farEnd.visible = true; cue.g.position.set(BENCH[0], 0.72, BENCH[1]); aimCam(cueCam(...BENCH, 0.92), true); party(BENCH[0], 2.6, BENCH[1], 3); snd.play('meow'); }
function over(v) {
  const won = v === 'you', last = M.level === 2, a = count(M.you), b = count(M.them), t = team(), lv = M.level; mode = 'over'; side = null; P = null; hint(null); hide(rival, striker, ...wallMen); board(); hush(); ball.position.set(1.1, R, 1.2); blades.visible = false; nearEnd.visible = true; farEnd.visible = false; net.m.opacity = 0.5;
  cue.g.position.set(0, 0.72, 0.9); mood = won ? (last ? 3 : 2) : 0; cup.visible = won && last; aimCam(titleCam(), true); hype = won ? 1 : 0.15;
  if (won) { party(0, 3, 1, 6); snd.play(last ? 'fanfare' : 'roar'); snd.play('meow'); keep.level = last ? 0 : lv + 1; if (last) { keep.cups++; } } else { keep.level = lv; snd.play('groan'); snd.play('meow', 0.7); }
  save(); $('ttl').textContent = won ? (last ? 'You won the cup' : `${a}–${b}, you’re through`) : b - a > 1 ? `Beaten ${b}–${a}` : `${b}–${a}, so close`;
  $('txt').textContent = won ? (last ? `Cue FC beat ${t.name} ${a}–${b} in the final. ${keep.cups > 1 ? 'That makes ' + keep.cups + ' cups.' : 'Your first cup, and Cue’s.'} The more you score, the sharper the keepers get.` : `Next is the ${S.TEAMS[lv + 1].stage.toLowerCase()} against ${S.TEAMS[lv + 1].name}. ${S.TEAMS[lv + 1].tip}`) : `${t.name} win the ${t.stage.toLowerCase()}. Cue wants another go.`;
  $('go').textContent = won ? (last ? 'Play a new cup' : `Play the ${S.TEAMS[lv + 1].stage.toLowerCase()}`) : 'Try again'; $('coats').hidden = $('fin').hidden = true; $('card').hidden = false; M = null; $('score').hidden = $('quit').hidden = true; if (typed) $('go').focus({ preventScroll: true });
}
let mood = 1;
function title() {
  mode = 'title'; M = null; P = null; side = null; mood = 1; clean(); dress(); hide(rival, striker, ...wallMen); board(); hint(null); hush(); ball.position.set(cam.aspect > 1.05 ? 1.15 : 0.95, R, 1.3); blades.visible = false; nearEnd.visible = true; farEnd.visible = false; net.m.opacity = 0.5; hype = 0.14; cue.g.position.set(0, 0.72, 0.5);
  $('ttl').textContent = 'Cue in goal'; $('txt').textContent = keep.level ? `You’re through to the ${S.TEAMS[keep.level].stage.toLowerCase()} against ${S.TEAMS[keep.level].name}. ${S.TEAMS[keep.level].tip}` : 'Five free kicks each. You bend them in, Cue keeps them out. Win three matches to lift the cup.';
  $('go').textContent = keep.level ? `Play the ${S.TEAMS[keep.level].stage.toLowerCase()}` : 'Kick off'; $('go').disabled = false; $('fin').hidden = !keep.cups || keep.level > 0; $('coats').hidden = false; $('card').hidden = false; aimCam(titleCam(), true);
}
function kickOff(m) { M = m || { level: keep.level, you: [], them: [] }; $('card').hidden = true; dress(); snd.start(); snd.play('whistle'); snd.mood(0.16); next(); }

/* ---------- input ---------- */
const ray = new T.Raycaster(), v2 = new T.Vector2(), v3 = new T.Vector3(); let drag = null, keys = null, held = {}, typed = false;
function onGoal(x, y, z) { v2.set(x / W * 2 - 1, 1 - y / H * 2); cam.updateMatrixWorld(); ray.setFromCamera(v2, cam); const o = ray.ray.origin, d = ray.ray.direction, k = (z - o.z) / d.z; return k > 0 ? [o.x + d.x * k, o.y + d.y * k] : null; }
function dot3(x, y, z) { cam.updateMatrixWorld(); v3.set(x, y, z).project(cam); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }
const line = pts => pts.reduce((d, p, i) => { if (!i) return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`; const q = pts[i - 1]; return d + `Q${q.x.toFixed(1)} ${q.y.toFixed(1)} ${((q.x + p.x) / 2).toFixed(1)} ${((q.y + p.y) / 2).toFixed(1)}`; }, '');
const showAim = (x, y) => { const g = onGoal(x, y, 0); aimRing.visible = !!g && g[1] > 0 && g[1] < 5 && Math.abs(g[0]) < 8; if (g) aimRing.position.set(g[0], Math.max(R, g[1]), 0.02); };
view.addEventListener('pointerdown', e => {
  if (e.button) return; e.preventDefault(); snd.start(); typed = false;
  if (mode === 'aim') { drag = { id: e.pointerId, pts: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] }; keys = null; try { view.setPointerCapture(e.pointerId); } catch { } }
  else if (mode === 'shot' && P.side === 'them') tapSave(e.clientX, e.clientY); else if (mode === 'replay' || mode === 'dance') next();
});
view.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; for (const c of e.getCoalescedEvents?.() || [e]) { const l = drag.pts[drag.pts.length - 1]; if (Math.hypot(c.clientX - l.x, c.clientY - l.y) > 3) drag.pts.push({ x: c.clientX, y: c.clientY, t: c.timeStamp || e.timeStamp }); } $('swipe').setAttribute('d', line(drag.pts)); $('swipe').style.opacity = 1; showAim(e.clientX, e.clientY); });
const lift = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; aimRing.visible = false; if (e.type === 'pointercancel' || mode !== 'aim') { $('swipe').setAttribute('d', ''); return; } const l = d.pts[d.pts.length - 1]; if (l.t < e.timeStamp && e.timeStamp - l.t < 120) l.t = e.timeStamp; const s = shotFrom(d.pts); if (s) shoot(s); else { $('swipe').setAttribute('d', ''); hint('Draw a longer line, from the ball up to the goal'); } };
view.addEventListener('pointerup', lift); view.addEventListener('pointercancel', lift); view.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { // keyboard: arrows aim, Z and X bend, space shoots or leaps
  if (/INPUT|BUTTON/.test(document.activeElement?.tagName) && !$('card').hidden) return; const k = e.key.toLowerCase(); held[k] = typed = true; const arrow = k.startsWith('arrow');
  if (arrow || k === ' ') e.preventDefault(); if (k === 'm') $('snd').click(); if (e.repeat && k === ' ') return;
  if (mode === 'aim') { if (arrow || k === 'z' || k === 'x') { keys = keys || { x: 0, y: 1.2, c: 0 }; $('demo').setAttribute('d', ''); $('finger').setAttribute('visibility', 'hidden'); } if (k === ' ' && keys) { const s = P.spot, d = Math.hypot(s.x - keys.x, s.z), tf = Math.max(0.52, d / 27); shoot({ p0: [s.x, R, s.z], target: [keys.x, keys.y], tf, side: keys.c, lift: 0.95 * tf * tf + (s.wall ? 0.55 : 0), wall: P.wall, jump: P.jump, seed: 1 + Math.floor(Math.random() * 1e9) }); aimRing.visible = false; } }
  else if (mode === 'shot' && P.side === 'them' && k === ' ') { const x = (held.arrowleft ? 1 : 0) - (held.arrowright ? 1 : 0), y = held.arrowup ? 2 : held.arrowdown ? 0.4 : 1.1, p = dot3(x * 2.5, y, KZ); tapSave(p.x, p.y); }
  else if ((mode === 'replay' || mode === 'dance') && k === ' ') next();
});
addEventListener('keyup', e => { held[e.key.toLowerCase()] = false; }); addEventListener('blur', () => { held = {}; });
$('go').onclick = () => { $('go').blur(); kickOff(); }; $('fin').onclick = () => { $('fin').blur(); kickOff({ level: 2, you: [], them: [] }); }; $('quit').onclick = title;
const sndIcon = () => { $('waves').setAttribute('visibility', keep.sound ? 'visible' : 'hidden'); $('mute').setAttribute('visibility', keep.sound ? 'hidden' : 'visible'); $('snd').setAttribute('aria-pressed', keep.sound); $('snd').setAttribute('aria-label', keep.sound ? 'Turn sound off' : 'Turn sound on'); };
$('snd').onclick = () => { keep.sound = !keep.sound; save(); snd.start(); snd.apply(); sndIcon(); }; sndIcon();
$('coats').insertAdjacentHTML('beforeend', COATS.map((c, i) => `<label title="${c.n}"><input type="radio" name="coat" id="coat${i}" value="${i}" aria-label="${c.n}" ${i === keep.coat ? 'checked' : ''}><i style="background:linear-gradient(135deg,${c.a},${c.c} 45%,${c.b})"></i></label>`).join(''));
$('coats').onchange = e => { keep.coat = +e.target.value; cue.coat(keep.coat); save(); if (mode === 'title') { mood = 2; setTimeout(() => { if (mode === 'title') mood = 1; }, 900); } }; cue.coat(keep.coat);

/* ---------- the loop ---------- */
function step(dt) {
  const still = mode === 'title' || mode === 'over' || mode === 'dance'; scene.fog.near = still ? 6 : 20; scene.fog.far = still ? 38 : 96;
  clock += dt; if (sayEnd && clock > sayEnd) hush(); beat.uT.value = clock; hype = lerp(hype, mode === 'shot' ? 0.3 : 0.14, 1 - Math.exp(-0.7 * dt)); beat.uE.value = calm ? 0.05 : hype; snd.mood(0.1 + hype * 0.35);
  $('swipe').style.opacity = drag ? 1 : Math.max(0, ($('swipe').style.opacity || 0) - dt * 2.2);
  cue.idle(clock, mode === 'over' && mood < 0.5 ? 0.3 : 1);
  if (mode === 'title' || mode === 'over') { cueFront(clock, mood); cue.look(Math.sin(clock * 0.7) * 0.8, 0.1); if (!calm) { const c = titleCam(); G.p = [c.p[0] + Math.sin(clock * 0.25) * 0.22, c.p[1] + Math.sin(clock * 0.31) * 0.05, c.p[2]]; G.l = c.l; G.f = c.f; } if (cup.visible) { cup.position.set(cue.g.position.x, cue.g.position.y + 0.95, cue.g.position.z + 0.1); cup.rotation.set(0, Math.sin(clock * 0.9) * 0.3, 0); } }
  else if (mode === 'aim') {
    show(0); cueFront(clock, 1); cue.g.rotation.y = 1.9; const s = P.spot; const c = kickCam(s); if (!calm) c.p[0] += Math.sin(clock * 0.4) * 0.1; aimCam(c, false, 3);
    if (keys) { const v = dt * 3.2; keys.x = clamp(keys.x + ((held.arrowright ? 1 : 0) - (held.arrowleft ? 1 : 0)) * v, -5, 5); keys.y = clamp(keys.y + ((held.arrowup ? 1 : 0) - (held.arrowdown ? 1 : 0)) * v, R, 4); keys.c = clamp(keys.c + ((held.x ? 1 : 0) - (held.z ? 1 : 0)) * dt * 2.4, -2, 2); aimRing.visible = true; aimRing.position.set(keys.x, keys.y, 0.02); hint(`Bend ${Math.abs(keys.c).toFixed(1)} m ${keys.c > 0.05 ? 'right' : keys.c < -0.05 ? 'left' : ''}. Z and X to bend, space to shoot`); }
    else if (!taught.shoot && !drag) { const a = dot3(s.x, R, s.z), b = dot3(2.7, 1.9, 0), m = { x: lerp(a.x, b.x, 0.5) + W * 0.05, y: lerp(a.y, b.y, 0.55) }, u = calm ? 1 : clamp((clock % 2.6) / 1.5, 0, 1), k = t => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * m.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * m.y + t * t * b.y }), pts = Array.from({ length: 16 }, (_, i) => k(u * i / 15)); $('demo').setAttribute('d', line(pts)); const f = k(u); $('finger').setAttribute('cx', f.x); $('finger').setAttribute('cy', f.y); $('finger').setAttribute('visibility', 'visible'); }
  } else if (mode === 'shot') {
    const you = P.side === 'you', t0 = P.t, sim = P.sim, live = t0 >= 0 && t0 < sim.tRes; P.t += dt * (you ? (live ? 0.9 : 1) : live ? team().cpu.slow : 1); noises(t0, P.t); show(P.t); const t = P.t;
    if (you) { const s = P.spot, a = kickCam(s), k = ease(clamp(t / sim.tf, 0, 1)) * 0.5; aimCam({ p: [lerp(a.p[0], a.p[0] * 0.55, k), lerp(a.p[1], 2.1, k), lerp(a.p[2], Math.max(8.5, a.p[2] * 0.55), k)], l: [lerp(a.l[0], clamp(bp[0], -4, 4) * 0.55, k * 1.6), lerp(a.l[1], 1.1, k * 1.6), 0], f: a.f * lerp(1, 0.94, k) }, false, 7); cueFront(clock, P.told && sim.res === 'goal' ? 2 : 1); cue.g.rotation.y = 1.9; cue.g.position.x = BENCH[0]; }
    else {
      if (!P.whistle && t > -1.75) { P.whistle = true; snd.play('whistle'); } aimCam(saveCam(), false, 5); cue.look(clamp(-bp[0] / 4, -1, 1), 0);
      const f = S.flight(P.shot), c = team().cpu, left = P.shot.tf - t; closeRing.visible = t > c.mark && t < sim.tRes && P.keep.t0 == null; dotMark.visible = closeRing.visible; if (closeRing.visible) { closeRing.position.set(P.shot.p0[0] + f.v[0] * t + f.a[0] * t * t / 2 + (f.v[0] + f.a[0] * t) * left, P.shot.target[1], KZ); closeRing.scale.setScalar(0.3 + 0.85 * left / P.shot.tf); dotMark.position.copy(closeRing.position); dotMark.material.opacity = clamp((t - c.mark) * 7, 0, 1); closeRing.material.opacity = clamp((t - c.mark) * 7, 0, 0.95); }
      if (P.tap) { const u = clock - P.tap; spotRing.visible = u < 0.7; spotRing.scale.setScalar(1 + ease(u / 0.5) * 0.5); spotRing.material.opacity = 1 - u / 0.7; }
    }
    if (!P.told && t >= sim.tRes + 0.02) { P.told = true; verdictText(); } if (t > sim.tRes + (sim.res === 'goal' ? 1.15 : 1.3)) afterKick();
  } else if (mode === 'replay') { P.rt += dt * 0.34; noises(P.rt - dt * 0.34, P.rt); show(P.rt); G.l = [lerp(G.l[0], bp[0], 0.05), lerp(G.l[1], clamp(bp[1], 0.6, 1.9), 0.05), G.l[2]]; G.k = 5; if (P.rt > P.sim.tRes + 0.42) next(); }
  else if (mode === 'dance') { P.rt += dt; cueFront(clock, 2); cue.look(0, 0.3); if (P.rt > 1.7) next(); }
  if (conf.visible) { bits.forEach((b, i) => { b.v[1] = Math.max(-1.5, b.v[1] - 9 * dt); b.v[0] *= 1 - 1.4 * dt; b.v[2] *= 1 - 1.4 * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; if (b.p[1] < 0.02) b.p[1] = 0.02; tmp.position.set(b.p[0] + Math.sin(clock * 3 + b.r) * 0.06, b.p[1], b.p[2]); tmp.rotation.set(clock * b.s, b.r, clock * b.s * 0.6); tmp.scale.setScalar(1); tmp.updateMatrix(); conf.setMatrixAt(i, tmp.matrix); }); conf.instanceMatrix.needsUpdate = true; }
  const fx = mode === 'aim' || mode === 'shot' || mode === 'replay' ? [clamp(bp[0], -9, 9) * 0.5, P.side === 'you' && mode !== 'replay' ? Math.max(6, bp[2] * 0.62) : 3] : mode === 'dance' ? BENCH : [0, 1]; key.target.position.set(fx[0], 0, fx[1]); key.position.set(fx[0] + 10, 24, fx[1] + 15);
  blot.position.set(ball.position.x, 0.012, ball.position.z); blot.scale.setScalar(0.42 + ball.position.y * 0.16); blot.material.opacity = clamp(1 - (ball.position.y - R) / 3.4, 0.16, 1); blot.visible = ball.position.z > -6;
  moveCam(dt);
}
const draw = () => gl.render(scene, cam);
let last = 0, slowFor = 0, seen = 0;
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (raw <= 0) return; if (frameNow) { frameNow = false; if (mode === 'title' || mode === 'over') aimCam(titleCam(), true); }
  step(Math.min(raw, 1 / 20)); draw(); // if the phone struggles, draw fewer pixels
  if (raw < 0.5 && ++seen > 40) { slowFor = raw > 1 / 38 ? slowFor + 1 : Math.max(0, slowFor - 0.5); if (slowFor > 45 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.78); slowFor = 0; seen = 0; if (ratio < 1.3) for (const f of fans) f.count = Math.floor(f.count * 0.7); if (ratio < 1.1) { key.shadow.mapSize.set(1024, 1024); key.shadow.map?.dispose(); key.shadow.map = null; } size(); } }
}
addEventListener('resize', size); document.addEventListener('visibilitychange', () => snd.pause(document.hidden));
// lettering on the shirt and boards is repainted once the fonts have arrived
if (document.fonts) Promise.all(['900 62px Anybody', '700 34px Figtree'].map(f => document.fonts.load(f))).then(() => { cue.shirt.again(); adMap.again(); for (const m of boards) m.needsUpdate = true; }).catch(() => { });
size(); title(); requestAnimationFrame(loop);
}
