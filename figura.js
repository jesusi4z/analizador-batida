// Figura simulada: genera un salto de voleibol con medidas conocidas.
// Sirve para el dibujo de portada, para el ejemplo y para comprobar el motor de análisis.
// Unidades: metros, x hacia delante, y hacia arriba, z hacia la cámara.

const G = 9.81;

// Interpolación de Hermite. Nudos: [t, valor, derivada]
function hermite(k, t) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) {
      const [t0, y0, d0] = k[i - 1], [t1, y1, d1] = k[i], h = t1 - t0, s = (t - t0) / h;
      const s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * y0 + (s3 - 2 * s2 + s) * h * d0 + (-2 * s3 + 3 * s2) * y1 + (s3 - s2) * h * d1;
    }
  }
  return k[k.length - 1][1];
}
// Interpolación suave entre nudos [t, valor]
function suave(k, t) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) {
    const s = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]), e = s * s * (3 - 2 * s);
    return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * e;
  }
  return k[k.length - 1][1];
}

export const DEF = {
  tipo: 'remate', H: 1.8, salto: 0.45, bajo: 0.70, atras: 95, tronco: 35, vuelo: 1.0,
  adelanto: 0.36, brazoIzq: 125, brazoDer: 130, carrera: 3.2, fps: 60, dur: 1.95
};

// Devuelve la postura en el instante t: { nombre: [x, y, z] }
export function postura(t, op = {}) {
  const o = { ...DEF, ...op }, k = o.H / 1.8, bloqueo = o.tipo === 'bloqueo';
  const T1 = .86, T2 = .98, TB = 1.04, TD = 1.22;           // apoyos, punto bajo, despegue
  const v = Math.sqrt(2 * G * o.salto), yd = 1.075 * k;
  const muslo = .245 * o.H, pierna = .246 * o.H;
  let hx, hy;
  if (bloqueo) {
    hx = 1; hy = hermite([[0, .94 * k, 0], [.6, .94 * k, 0], [TB, o.bajo * k, 0], [TD, yd, v]], t);
  } else {
    hy = hermite([[0, .92 * k, 0], [.3, .93 * k, 0], [.58, .92 * k, -.1], [T1, .84 * k, -.8], [TB, o.bajo * k, 0], [TD, yd, v]], t);
    const x1 = .86 * o.carrera;
    hx = hermite([[0, 0, o.carrera], [T1, x1, o.carrera * .97], [TB, x1 + .40, 1.5], [TD, x1 + .62, o.vuelo]], t);
  }
  const suelo = .92 * k, ta = t - TD;
  let caida = 0;
  if (ta > 0) {
    hy = yd + v * ta - G * ta * ta / 2; hx += (bloqueo ? 0 : o.vuelo) * ta;
    const tv = (v + Math.sqrt(v * v + 2 * G * (yd - suelo))) / G;
    if (ta > tv) { caida = ta - tv; hy = suelo - .22 * k * Math.sin(Math.min(1, caida / .22) * Math.PI / 2); hx -= (bloqueo ? 0 : o.vuelo) * caida * .8; }
  }
  const x1 = .86 * o.carrera, P = {};
  const pie = (lado) => {
    const der = lado === 'R', z = (der ? .1 : -.1) * k;
    let ax, ay, fi = 0;
    const fijo = bloqueo ? 1.02 : der ? x1 + o.adelanto : x1 + o.adelanto + .34;
    const alza = suave([[TD - .09, 0], [TD, 1]], t);
    if (bloqueo) { ax = fijo; ay = .08 * k; }
    else {
      const [a, b, c, x0] = der ? [0, .18, T1, x1 * .13] : [.40, .66, T2, x1 * .64];
      if (t < a) { const s = 1 - (a - t) / a; ax = x0 - 1.5 * (1 - s); ay = .08 * k + .28 * k * Math.sin(Math.PI * Math.max(0, s)); }
      else if (t <= b) { ax = x0; ay = .08 * k; }
      else if (t < c) { const s = (t - b) / (c - b), e = s * s * (3 - 2 * s); ax = x0 + (fijo - x0) * e; ay = .08 * k + .30 * k * Math.sin(Math.PI * s); }
      else { ax = fijo; ay = .08 * k; }
    }
    ay += .12 * k * alza; ax += .04 * k * alza; fi = -.8 * alza;
    if (ta > 0) {
      const e = Math.min(1, ta / .22), s = e * e * (3 - 2 * e);
      const hx0 = bloqueo ? 1 : x1 + .62, rx = ax - hx0, ry = ay - yd;
      ax = hx + rx * (1 - s) + (-.16 * k) * s; ay = hy + ry * (1 - s) + (-.80 * k) * s;
      if (caida > 0) { ay = .08 * k; ax = hx + .05; fi = 0; }
    }
    // cinemática inversa: rodilla siempre hacia delante
    const dx = ax - hx, dy = ay - hy; let d = Math.hypot(dx, dy); const mx = (muslo + pierna) * .9985;
    if (d > mx) { ax = hx + dx * mx / d; ay = hy + dy * mx / d; d = mx; }
    const ca = (muslo * muslo + d * d - pierna * pierna) / (2 * muslo * d), al = Math.acos(Math.max(-1, Math.min(1, ca)));
    const base = Math.atan2(ay - hy, ax - hx) + al;
    P['cadera' + lado] = [hx, hy, z];
    P['rodilla' + lado] = [hx + muslo * Math.cos(base), hy + muslo * Math.sin(base), z];
    P['tobillo' + lado] = [ax, ay, z];
    const c = Math.cos(fi), s = Math.sin(fi), q = (u, w) => [ax + (u * c - w * s) * k, ay + (u * s + w * c) * k, z];
    P['punta' + lado] = q(.17, -.06); P['talon' + lado] = q(-.05, -.055);
  };
  pie('R'); pie('L');
  const R = Math.PI / 180;
  const inc = (bloqueo ? suave([[.6, 3], [TB, o.tronco], [TD, 5], [1.6, 0]], t)
    : suave([[0, 12], [.6, 14], [1.0, o.tronco], [TB + .02, o.tronco], [TD, 9], [1.45, -6], [1.75, 12]], t)) * R;
  const tor = .288 * o.H, sx = hx + tor * Math.sin(inc), sy = hy + tor * Math.cos(inc);
  const brazo = (lado, fin) => {
    const der = lado === 'R', z = (der ? .19 : -.19) * k;
    // ángulo del brazo respecto a la vertical, positivo hacia delante
    const a = (bloqueo ? suave([[.5, 25], [TB - .06, 25 - o.atras * .5], [TD, fin], [TD + .2, 176]], t)
      : der ? suave([[0, 25], [.3, -35], [.62, 30], [.95, -o.atras - o.tronco], [TB + .02, -45], [TD, fin], [1.36, 168], [1.5, 185], [1.62, 150], [1.8, 60]], t)
        : suave([[0, -35], [.3, 30], [.62, 30], [.95, -o.atras - o.tronco], [TB + .02, -45], [TD, fin], [1.36, 160], [1.55, 95], [1.8, 40]], t)) * R;
    const cod = (bloqueo ? suave([[.5, 60], [TB, 30], [TD, 45], [TD + .2, 6]], t)
      : der ? suave([[0, 70], [.62, 35], [.95, 12], [TB, 15], [TD, 40], [1.36, 95], [1.48, 75], [1.56, 8], [1.8, 30]], t)
        : suave([[0, 70], [.62, 35], [.95, 12], [TB, 15], [TD, 35], [1.36, 15], [1.6, 60]], t)) * R;
    const b = .172 * o.H, an = .157 * o.H;
    const ex = sx + b * Math.sin(a), ey = sy - b * Math.cos(a);
    P['hombro' + lado] = [sx, sy, z]; P['codo' + lado] = [ex, ey, z * 1.1];
    P['muneca' + lado] = [ex + an * Math.sin(a + cod), ey - an * Math.cos(a + cod), z * 1.1];
  };
  brazo('R', o.brazoDer); brazo('L', o.brazoIzq);
  P.cabeza = [sx + .155 * o.H * Math.sin(inc * .5) + .02, sy + .125 * o.H * Math.cos(inc * .5), 0];
  P.nariz = [P.cabeza[0] + .1 * k, P.cabeza[1], 0];
  return P;
}

const IDX = { nariz: 0, hombroL: 11, hombroR: 12, codoL: 13, codoR: 14, munecaL: 15, munecaR: 16, caderaL: 23, caderaR: 24,
  rodillaL: 25, rodillaR: 26, tobilloL: 27, tobilloR: 28, talonL: 29, talonR: 30, puntaL: 31, puntaR: 32 };

// Convierte la simulación al mismo formato que da el detector de postura
export function simular(op = {}, cam = {}) {
  const o = { ...DEF, ...op }, c = { esc: 190, x0: 90, suelo: 640, giro: 0, ruido: 0, lento: 1, ...cam };
  let sem = 7; const az = () => { sem = (sem * 16807) % 2147483647; return (sem / 2147483647 - .5) * 2; };
  const n = Math.round(o.dur * o.fps), F = [], cg = Math.cos(c.giro), sg = Math.sin(c.giro);
  for (let i = 0; i <= n; i++) {
    const t = i / o.fps, P = postura(t, o), p = Array.from({ length: 33 }, () => [0, 0, 0]), w = Array.from({ length: 33 }, () => [0, 0, 0]);
    const hm = [(P.caderaL[0] + P.caderaR[0]) / 2, (P.caderaL[1] + P.caderaR[1]) / 2, 0];
    for (const [nom, j] of Object.entries(IDX)) {
      const [x, y, z] = P[nom], X = x * cg - z * sg, Z = x * sg + z * cg;
      p[j] = [c.x0 + X * c.esc + az() * c.ruido, c.suelo - y * c.esc + az() * c.ruido, 1];
      const hX = hm[0] * cg, hZ = hm[0] * sg;
      w[j] = [X - hX, hm[1] - y, -(Z - hZ)];
    }
    p[7] = p[8] = p[0]; w[7] = w[8] = w[0];
    F.push({ t: t * c.lento, p, w, fig: P });
  }
  return F;
}
