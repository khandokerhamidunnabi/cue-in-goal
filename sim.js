// Ball physics, goalkeeper reach and shoot-out rules. Nothing here draws.
// Metres and seconds. The goal line is z = 0, the pitch is z > 0, up is y.
(function (root) {
  const R = 0.12;            // ball radius
  const GX = 3.66, GY = 2.44; // half goal width, goal height
  const POST = 0.06, KZ = 0.35; // post radius, how far off the line keepers stand
  const DT = 1 / 480, EVERY = 4;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) * (1 - t);

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A shot is where it crosses the line, how long it takes, and how far it bulges
  // sideways (side) and upwards (lift) from the straight line at half-way.
  function flight(s) {
    const { p0, target, tf, side, lift } = s;
    const ax = -8 * side / (tf * tf), ay = -8 * lift / (tf * tf);
    return {
      v: [(target[0] - p0[0]) / tf - ax * tf / 2, (target[1] - p0[1]) / tf - ay * tf / 2, -p0[2] / tf],
      a: [ax, ay, 0]
    };
  }

  // A keeper leaps so that his hands reach `target`. k holds his body measurements.
  function leap(k, target, t0) {
    const dx = target[0] - k.x, dy = target[1] - k.hipY, L = Math.hypot(dx, dy) || 0.001;
    const ux = dx / L, uy = dy / L;
    let hx = k.x, hy = k.hipY;
    if (L > k.len) { hx = target[0] - ux * k.len; hy = Math.max(k.low, target[1] - uy * k.len); }
    let travel = Math.hypot(hx - k.x, hy - k.hipY), hand = [target[0], target[1]];
    if (k.reach && travel > k.reach) { // as far as he can go, arms still pointing at the ball
      hx = k.x + (hx - k.x) * k.reach / travel; hy = k.hipY + (hy - k.hipY) * k.reach / travel; travel = k.reach;
      const ex = target[0] - hx, ey = target[1] - hy, e = Math.hypot(ex, ey); hand = [hx + ex / e * k.len, hy + ey / e * k.len];
    }
    return { ...k, t0, dur: 0.15 + travel / k.speed, hipE: [hx, hy], handE: hand };
  }
  function keeperAt(k, t) {
    const s = k.t0 == null ? 0 : ease((t - k.t0) / k.dur);
    const a = [k.x, k.hipY], h = [k.x, k.hipY + k.len * 0.3];
    if (!s) return { s: 0, hip: a, hand: h };
    return { s, hip: [lerp(a[0], k.hipE[0], s), lerp(a[1], k.hipE[1], s)], hand: [lerp(h[0], k.handE[0], s), lerp(h[1], k.handE[1], s)] };
  }

  const jumpAt = (j, t) => { if (!j) return 0; const u = (t - j.t) / j.d; return u <= 0 || u >= 1 ? 0 : j.h * 4 * u * (1 - u); };

  // Where a computer keeper thinks the ball will go. He sees part of the bend (read) and is never
  // fooled by more than `fool` metres. A corner he has seen you use lately hardly fools him at all.
  function guess(s, skill, rnd, past) {
    const f = flight(s), t = s.tf, known = (skill.memory ? (past || []).slice(-skill.memory) : []).some(p => Math.hypot(p[0] - s.target[0], p[1] - s.target[1]) < 1.35);
    const wits = known ? 0.3 : 1, fool = clamp((1 - skill.read) * 0.5 * f.a[0] * t * t, -skill.fool, skill.fool) * wits;
    let x = s.target[0] - fool, y = s.target[1], t0 = skill.react * (0.88 + 0.3 * rnd());
    if (s.p0[2] < 13) { // penalty: he goes early, and sometimes the wrong way
      t0 = 0.05 + 0.08 * rnd();
      if (rnd() > skill.pen + (known ? 0.2 : 0)) x = -Math.sign(x || 1) * (1.4 + 1.6 * rnd());
    }
    x += (rnd() - 0.5) * 2 * skill.noise * wits; y += (rnd() - 0.5) * 2 * skill.noise * 0.7 * wits;
    return { x: clamp(x, -3.9, 3.9), y: clamp(y, 0.2, 2.65), t0, known };
  }

  // Runs the whole shot at once. Returns the ball's path (120 points a second) and what happened.
  function simulate(o) {
    const rnd = rng(o.seed || 7), f = flight(o), v = [...f.v], a = [...f.a], p = [...o.p0], q = [0, 0, 0];
    const path = [], ev = [{ t: 0, k: 'kick', p: [...p] }];
    let goal = false, saved = false, caught = false, blocked = false, frame = null, miss = null, tRes = null, netHit = false, free = false, hold = null;
    const loose = () => { free = true; a[0] = 0; a[1] = -9.81; };
    const bounce = (nx, ny, nz, k) => { const d = v[0] * nx + v[1] * ny + v[2] * nz; if (d < 0) { v[0] = (v[0] - 2 * d * nx) * k; v[1] = (v[1] - 2 * d * ny) * k; v[2] = (v[2] - 2 * d * nz) * k; } };
    const add = (t, k) => ev.push({ t, k, p: [...p], v: Math.hypot(...v) });
    const N = Math.ceil((o.tf + 2.2) / DT);

    for (let i = 0; i <= N; i++) {
      const t = i * DT;
      if (i % EVERY === 0) path.push(p[0], p[1], p[2]);
      if (caught) { const h = keeperAt(o.keep, t).hand; const fall = clamp((t - tRes - 0.12) / 0.45, 0, 1); p[0] = h[0]; p[1] = Math.max(0.3, h[1] - fall * fall * 2.2); p[2] = KZ + 0.24; continue; }
      q[2] = p[2];
      for (let c = 0; c < 3; c++) { v[c] += a[c] * DT; p[c] += v[c] * DT; }

      if (p[1] < R) {
        p[1] = R;
        if (v[1] < 0) { if (v[1] < -1.2) add(t, 'bounce'); v[1] *= -0.48; if (Math.abs(v[1]) < 0.35) v[1] = 0; v[0] *= 0.94; v[2] *= 0.94; }
      }
      if (free && p[1] <= R + 0.001) { v[0] *= 0.9975; v[2] *= 0.9975; }

      if (!blocked && !free && o.wall) for (const w of o.wall) {
        const dx = p[0] - w.x, dz = p[2] - w.z, d = Math.hypot(dx, dz), up = jumpAt(o.jump, t + (w.lag || 0));
        if (d < 0.23 + R && p[1] < 1.84 + up && p[1] > up - R) {
          blocked = true; tRes = t; add(t, 'wall'); bounce(dx / d, 0, dz / d, 0.36); v[1] = 1.5 + 2.5 * rnd(); v[0] += (rnd() - 0.5) * 4; loose(); break;
        }
      }
      for (const sx of [-1, 1]) {
        const dx = p[0] - sx * (GX + POST), d = Math.hypot(dx, p[2]);
        if (d < POST + R && p[1] < GY + 0.12) { if (!frame) { frame = 'post'; tRes = tRes ?? t; add(t, 'post'); } bounce(dx / d, 0, p[2] / d, 0.62); loose(); }
      }
      { const dy = p[1] - (GY + POST), d = Math.hypot(dy, p[2]);
        if (d < POST + R && Math.abs(p[0]) < GX + 0.12) { if (!frame) { frame = 'bar'; tRes = tRes ?? t; add(t, 'post'); } bounce(0, dy / d, p[2] / d, 0.62); loose(); } }

      if (o.keep && !goal && !saved && Math.abs(p[2] - KZ) < 0.55) {
        const k = keeperAt(o.keep, t), ex = k.hand[0] - k.hip[0], ey = k.hand[1] - k.hip[1], L2 = ex * ex + ey * ey || 1e-6;
        const u = clamp(((p[0] - k.hip[0]) * ex + (p[1] - k.hip[1]) * ey) / L2, -0.35, 1);
        const cx = p[0] - k.hip[0] - ex * u, cy = p[1] - k.hip[1] - ey * u, cz = p[2] - KZ, d = Math.hypot(cx, cy, cz);
        let foot = 9; if (o.keep.legs) { const g = -o.keep.legs / Math.sqrt(L2), fx = ex * g, fy = ey * g, w = clamp(((p[0] - k.hip[0]) * fx + (p[1] - k.hip[1]) * fy) / (o.keep.legs * o.keep.legs), 0, 1); foot = Math.hypot(p[0] - k.hip[0] - fx * w, p[1] - k.hip[1] - fy * w, cz); }
        if (d < o.keep.r + R || foot < 0.15 + R) {
          saved = true; tRes = t;
          if (u > 0.55 && Math.hypot(cx, cy) < 0.24 && rnd() < 0.7) { caught = true; add(t, 'catch'); hold = 1; }
          else {
            add(t, 'save'); const sp = Math.hypot(...v), side = Math.sign(p[0] - o.keep.x || rnd() - 0.5);
            v[0] = side * sp * (0.12 + 0.16 * rnd()) + cx * 3; v[1] = 1.2 + 3 * rnd(); v[2] = sp * (0.14 + 0.12 * rnd()); loose();
          }
        }
      }

      if (q[2] >= 0 && p[2] < 0 && !goal) {
        if (Math.abs(p[0]) < GX && p[1] < GY) { goal = true; tRes = t; add(t, 'goal'); }
        else if (!miss) { miss = p[1] >= GY && Math.abs(p[0]) < GX + 0.6 ? 'over' : Math.abs(p[0]) > GX ? 'wide' : 'over'; tRes = tRes ?? t; add(t, 'miss'); }
      }
      if (goal) {
        if (!free) { loose(); }
        const back = -(0.95 + 1.0 * (1 - clamp(p[1] / GY, 0, 1))) + R;
        const hit = () => { if (!netHit) { netHit = true; add(t, 'net'); } };
        if (p[2] < back) { p[2] = back; hit(); v[2] *= -0.07; v[0] *= 0.25; v[1] *= 0.3; }
        if (Math.abs(p[0]) > GX - R) { p[0] = Math.sign(p[0]) * (GX - R); hit(); v[0] *= -0.1; v[2] *= 0.3; }
        if (p[1] > GY - R) { p[1] = GY - R; hit(); v[1] *= -0.1; v[2] *= 0.4; }
        if (p[2] > -R && netHit) { p[2] = -R; v[2] = 0; }
      } else if (p[2] < 0) {
        if (p[2] < -5.3 && p[1] < 1.05) { p[2] = -5.3; v[2] *= -0.3; loose(); }
        if (p[2] < -11) { p[2] = -11; v[0] = v[2] = 0; }
      }
    }
    const res = goal ? 'goal' : saved ? 'saved' : blocked ? 'blocked' : frame || miss || 'short';
    return { path: new Float32Array(path), ev, res, frame, tRes: tRes ?? o.tf, tf: o.tf, caught: !!hold, speed: Math.hypot(...f.v) * 3.6 };
  }
  function ballAt(sim, t, out) {
    const f = clamp(t * 120, 0, sim.path.length / 3 - 1.001), i = Math.floor(f) * 3, u = f - Math.floor(f), P = sim.path;
    out[0] = lerp(P[i], P[i + 3], u); out[1] = lerp(P[i + 1], P[i + 4], u); out[2] = lerp(P[i + 2], P[i + 5], u); return out;
  }

  // Shoot-out: best of five each, then sudden death. you/them are arrays of true/false.
  function verdict(you, them) {
    const s = a => a.filter(Boolean).length, a = s(you), b = s(them), n = 5;
    if (you.length <= n && them.length <= n) {
      if (a > b + (n - them.length)) return 'you';
      if (b > a + (n - you.length)) return 'them';
      if (you.length < n || them.length < n) return null;
    }
    return you.length === them.length && a !== b ? (a > b ? 'you' : 'them') : null;
  }

  // The five places kicks are taken from. Later cup rounds flip them left to right.
  const SPOTS = [{ x: 0, z: 11, wall: 0 }, { x: -4.6, z: 17.5, wall: 2 }, { x: 5.6, z: 19, wall: 3 }, { x: -7.6, z: 19.5, wall: 3 }, { x: 1.6, z: 22.5, wall: 4 }];
  const THEIRS = [{ x: 0, z: 11 }, { x: 5, z: 16 }, { x: -6.5, z: 17 }, { x: 2, z: 19 }, { x: -3, z: 15 }];
  function wallFor(spot) {
    if (!spot.wall) return [];
    const near = Math.sign(spot.x || 1) * 1.75, dx = near - spot.x, dz = -spot.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    return Array.from({ length: spot.wall }, (_, i) => { const o = (i - (spot.wall - 1) / 2) * 0.54; return { x: spot.x + ux * 9.15 - uz * o, z: spot.z + uz * 9.15 + ux * o, lag: ((i * 7) % 3) * 0.02 }; });
  }

  const TEAMS = [
    { name: 'Harbour Town', stage: 'Quarter-final', shirt: '#2c6df2', trim: '#f3f6ff', shorts: '#f3f6ff', gk: '#ffd84a', gk2: '#20242c', base: 0, up: 0.03, down: 0.05, memory: 0, cpu: { v: [19, 22], side: 0.45, slow: 0.42, mark: 0.08, off: 0.12 } },
    { name: 'Iron Valley', stage: 'Semi-final', shirt: '#f2f2ee', trim: '#1d2430', shorts: '#1d2430', gk: '#8fe04a', gk2: '#20242c', tip: 'Their keeper remembers your last corner.', base: 0.08, up: 0.04, down: 0.05, memory: 1, cpu: { v: [20.5, 24.5], side: 0.75, slow: 0.48, mark: 0.2, off: 0.1 } },
    { name: 'Royal Comets', stage: 'Final', shirt: '#6a2fc9', trim: '#ffd84a', shorts: '#6a2fc9', gk: '#ff8a2b', gk2: '#20242c', tip: 'Their keeper is quick and remembers your last two corners.', base: 0.16, up: 0.05, down: 0.05, memory: 2, cpu: { v: [22, 27], side: 1.0, slow: 0.5, mark: 0.24, off: 0.08 } }
  ];
  // Every keeper is quick. How good he is runs from 0 to 1: each round starts higher, and `form` follows
  // the player: it goes up when you score and down when you don't, so he stays a match for you.
  const LOW = { react: 0.36, speed: 3.8, reach: 0.85, start: 0.32, read: 0.3, fool: 1.5, noise: 0.75, pen: 0.42 };
  const HIGH = { react: 0.26, speed: 5.6, reach: 2.0, start: 0.08, read: 0.62, fool: 0.4, noise: 0.22, pen: 0.74 };
  function skillFor(team, form) {
    const q = clamp(team.base + form, 0, 1), o = { memory: team.memory, q };
    for (const k in LOW) o[k] = lerp(LOW[k], HIGH[k], q);
    return o;
  }
  const formAfter = (team, form, goal, kicks) => clamp(form + (goal ? team.up : -team.down) * (kicks < 10 ? 2 : 1), 0, 1); // learns faster over your first ten kicks
  const HUMAN = { x: 0, hipY: 0.84, len: 1.22, low: 0.3, speed: 4.4, r: 0.27, legs: 0.76 };
  const CUE = { x: 0, hipY: 0.72, len: 1.12, low: 0.42, speed: 7.2, r: 0.42 };

  function theirShot(team, n, rnd) {
    const s = THEIRS[n % 5], p0 = [s.x * (n > 4 ? -1 : 1), R, s.z], c = team.cpu;
    let x = (rnd() < 0.5 ? -1 : 1) * lerp(1.0, 3.35, Math.sqrt(rnd())), y = lerp(0.2, 2.15, rnd());
    if (rnd() < c.off) { if (rnd() < 0.5) x = Math.sign(x) * lerp(3.9, 5, rnd()); else y = lerp(2.65, 3.6, rnd()); }
    const dist = Math.hypot(p0[0] - x, p0[2]), tf = Math.max(0.52, dist / lerp(c.v[0], c.v[1], rnd()));
    return { p0, target: [x, y], tf, side: (rnd() - 0.5) * 2 * c.side * (s.z > 12 ? 1.4 : 0.4), lift: 0.95 * tf * tf + 0.5 * rnd(), seed: Math.floor(rnd() * 1e9) };
  }

  const api = { R, GX, GY, POST, KZ, clamp, lerp, ease, rng, flight, leap, keeperAt, jumpAt, guess, simulate, ballAt, verdict, SPOTS, THEIRS, wallFor, TEAMS, skillFor, formAfter, HUMAN, CUE, theirShot };
  if (typeof module !== 'undefined') module.exports = api; else root.SIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
