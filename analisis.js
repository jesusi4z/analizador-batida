// Motor de análisis de la batida. No toca la página: recibe posturas y devuelve medidas, fallos y correcciones.
// frames: [{ t: segundos de vídeo, p: 33 puntos [x, y, visibilidad] en píxeles, w: 33 puntos [x, y, z] en metros }]

const G = 9.81, DEG = 180 / Math.PI;
const L = { hom: 11, cod: 13, mun: 15, cad: 23, rod: 25, tob: 27, tal: 29, pun: 31 };
const R = { hom: 12, cod: 14, mun: 16, cad: 24, rod: 26, tob: 28, tal: 30, pun: 32 };

const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
const pct = (a, q) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.max(0, Math.round(q * (b.length - 1))))]; };
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

// Suavizado: mediana de 3 y después núcleo gaussiano sobre el tiempo real de cada fotograma
function suavizar(ts, xs, s) {
  const n = xs.length, m = xs.map((x, i) => i && i < n - 1 ? med([xs[i - 1], x, xs[i + 1]]) : x);
  return ts.map((t, i) => {
    let a = 0, b = 0;
    for (let j = i; j >= 0 && t - ts[j] < 3 * s; j--) { const w = Math.exp(-((t - ts[j]) ** 2) / (2 * s * s)); a += w * m[j]; b += w; }
    for (let j = i + 1; j < n && ts[j] - t < 3 * s; j++) { const w = Math.exp(-((t - ts[j]) ** 2) / (2 * s * s)); a += w * m[j]; b += w; }
    return a / b;
  });
}
function alisar(fr, s) {
  const ts = fr.map(f => f.t), out = fr.map(f => ({ t: f.t, p: f.p.map(q => [...q]), w: f.w.map(q => [...q]) }));
  for (let j = 0; j < 33; j++) {
    for (const c of [0, 1]) suavizar(ts, fr.map(f => f.p[j][c]), s).forEach((v, i) => out[i].p[j][c] = v);
    for (const c of [0, 1, 2]) suavizar(ts, fr.map(f => f.w[j][c]), s).forEach((v, i) => out[i].w[j][c] = v);
  }
  return out;
}
const interp = (ts, xs, t) => {
  if (t <= ts[0]) return xs[0];
  for (let i = 1; i < ts.length; i++) if (t <= ts[i]) return xs[i - 1] + (xs[i] - xs[i - 1]) * (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
  return xs[xs.length - 1];
};
const deriv = (ts, xs) => xs.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(xs.length - 1, i + 1); return (xs[b] - xs[a]) / (ts[b] - ts[a] || 1); });
const idxT = (ts, t) => ts.reduce((m, x, i) => Math.abs(x - t) < Math.abs(ts[m] - t) ? i : m, 0);
const medio = (p, a, b) => p[a].map((v, i) => (v + p[b][i]) / 2);
const caderaY = f => -(f.p[23][1] + f.p[24][1]) / 2, caderaX = f => (f.p[23][0] + f.p[24][0]) / 2;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Estatura en píxeles a partir de tronco, muslo y pierna (proporciones de Drillis y Contini)
export function estaturaPx(fr) {
  const m = fr.map(f => Math.max(dist(f.p[23], f.p[25]), dist(f.p[24], f.p[26])));
  const p = fr.map(f => Math.max(dist(f.p[25], f.p[27]), dist(f.p[26], f.p[28])));
  const t = fr.map(f => dist(medio(f.p, 11, 12), medio(f.p, 23, 24)));
  return (pct(m, .85) + pct(p, .85) + pct(t, .85)) / .779;
}

// Curvatura del vuelo: devuelve la gravedad aparente en m/s² de vídeo
function gravedad(ts, hy, ip, base, esc) {
  const top = hy[ip], ok = [];
  for (let i = ip; i >= 0 && hy[i] > top - .55 * (top - base); i--) ok.push(i);
  for (let i = ip + 1; i < hy.length && hy[i] > top - .55 * (top - base); i++) ok.push(i);
  if (ok.length < 3) for (const i of [ip - 1, ip + 1]) if (i >= 0 && i < hy.length && !ok.includes(i)) ok.push(i);
  if (ok.length < 3) return NaN;
  // mínimos cuadrados y = a x² + b x + c
  let S = Array(5).fill(0), Y = [0, 0, 0];
  for (const i of ok) { const x = ts[i] - ts[ip]; for (let k = 0; k < 5; k++) S[k] += x ** k; for (let k = 0; k < 3; k++) Y[k] += hy[i] * x ** k; }
  const M = [[S[4], S[3], S[2], Y[2]], [S[3], S[2], S[1], Y[1]], [S[2], S[1], S[0], Y[0]]];
  for (let c = 0; c < 3; c++) {
    let pv = c; for (let r = c; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[pv][c])) pv = r;
    [M[c], M[pv]] = [M[pv], M[c]]; if (Math.abs(M[c][c]) < 1e-12) return NaN;
    for (let r = 0; r < 3; r++) if (r !== c) { const q = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= q * M[c][k]; }
  }
  return -2 * M[0][3] / M[0][0] * esc;
}
const FACT = [1, 2, 4, 8];
const factorDe = g => { if (!(g > 0)) return 1; const r = Math.log2(Math.sqrt(G / g)); return FACT[lim(Math.round(r), 0, 3)]; };

// Localiza el salto en un barrido rápido. Devuelve { t, factor, salto } o null
export function buscarSalto(fr, altura, cerca = null) {
  if (fr.length < 5) return null;
  const ts = fr.map(f => f.t), hy = fr.map(caderaY), Hpx = estaturaPx(fr); let best = null;
  for (const d of [.35, .7, 1.4, 2.8]) for (let i = 1; i < fr.length - 1; i++) {
    const t = ts[i]; if (t - d < ts[0] - .15 || t + d > ts[ts.length - 1] + .15) continue;
    if (hy[i] < hy[i - 1] || hy[i] < hy[i + 1]) continue;
    // el salto debe destacar por los dos lados
    let pr = Math.min(hy[i] - interp(ts, hy, t - d), hy[i] - interp(ts, hy, t + d)) / Hpx;
    if (cerca != null) pr -= .08 * Math.abs(t - cerca);
    if (!best || pr > best.pr * 1.2) best = { pr, i, d };
  }
  if (!best || best.pr < .07) return null;
  const base = Math.max(interp(ts, hy, ts[best.i] - best.d), interp(ts, hy, ts[best.i] + best.d));
  const g = gravedad(ts, hy, best.i, base, altura / Hpx);
  return { t: ts[best.i], factor: factorDe(g), salto: best.pr };
}

// ---- Criterios -------------------------------------------------------------------------------------------------
// ok: [mínimo, máximo] correcto · av: [mínimo, máximo] aceptable con mejora · fuente: 'e' estudio, 'o' orientativo
const lado = (v, ok) => v < ok[0] ? 'bajo' : v > ok[1] ? 'alto' : 'ok';
export const FUENTES = [
  ['Fuchs et al. (2019), salto de remate en jugadores y jugadoras', 'https://pubmed.ncbi.nlm.nih.gov/31280702/', 'Rodilla, tronco, brazos, ángulo de frenada y velocidad de carrera.'],
  ['Wagner et al. (2009), cinemática del remate', 'https://doi.org/10.1055/s-0029-1224177', 'Qué se asocia con saltar más: carrera, recorrido de rodilla y brazos atrás.'],
  ['Vaverka et al. (2016), balanceo de brazos en voleibol', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5260575', 'Efecto del balanceo de brazos y duración del impulso.'],
  ['Tilp et al. (2008), remate en pista y en arena', 'https://doi.org/10.1080/14763140802233231', 'En arena los movimientos de impulso son más lentos.']
];

function criterios(o) {
  const arena = o.sup === 'arena', rem = o.tipo === 'remate';
  return {
    rodilla: rem ? { n: 'Flexión de rodillas', u: '°', ok: [92, 120], av: [82, 132], esc: [60, 170], f: 'e', peso: 1.2, ref: 'media de ambas piernas entre 92° y 120°' }
      : { n: 'Flexión de rodillas', u: '°', ok: [75, 115], av: [65, 128], esc: [50, 170], f: 'o', peso: 1.2, ref: 'entre 75° y 115°' },
    extension: { n: 'Extensión al despegar', u: '°', ok: [164, 181], av: [154, 181], esc: [120, 180], f: 'e', peso: 1.1, ref: '164° o más (pierna casi recta)' },
    atras: { n: 'Brazos atrás', u: '°', ok: [70, 140], av: [48, 140], esc: [0, 130], f: 'e', peso: 1.15, ref: '70° o más por detrás del tronco' },
    brazos: { n: 'Brazos arriba al despegar', u: '°', ok: [90, 181], av: [65, 181], esc: [0, 180], f: 'o', peso: 1, ref: 'los dos brazos a 90° o más' },
    frenada: { n: 'Ángulo de frenada', u: '°', ok: [62, 79], av: [55, 85], esc: [45, 100], f: 'e', peso: 1, ref: 'entre 62° y 79° con el suelo' },
    tronco: rem ? { n: 'Inclinación del tronco', u: '°', ok: [20, 46], av: [12, 55], esc: [0, 80], f: 'e', peso: .8, ref: 'entre 20° y 46° hacia delante' }
      : { n: 'Inclinación del tronco', u: '°', ok: [5, 45], av: [0, 55], esc: [0, 80], f: 'o', peso: .8, ref: 'menos de 45° hacia delante' },
    vuelo: arena ? { n: 'Dirección del salto', u: '°', ok: [72, 91], av: [62, 91], esc: [30, 90], f: 'o', peso: 1.1, ref: '72° o más (casi vertical)' }
      : { n: 'Dirección del salto', u: '°', ok: [62, 91], av: [52, 91], esc: [30, 90], f: 'o', peso: 1, ref: '62° o más' },
    carrera: { n: 'Velocidad de carrera', u: ' m/s', ok: arena ? [2.3, 9] : [2.7, 9], av: arena ? [1.7, 9] : [2.1, 9], esc: [0, 5], f: arena ? 'o' : 'e', peso: .8, dec: 1, ref: arena ? '2,3 m/s o más' : '2,7 m/s o más' },
    impulso: { n: 'Rapidez del impulso', u: ' s', ok: [0, arena ? .34 : .29], av: [0, arena ? .42 : .36], esc: [0, .6], f: rem ? 'o' : 'e', peso: .85, dec: 2, ref: `${arena ? '0,34' : '0,29'} s o menos desde el punto más bajo` },
    valgo: { n: 'Rodillas alineadas', u: '', ok: [.8, 9], av: [.65, 9], esc: [.3, 1.5], f: 'o', peso: 1.2, dec: 2, ref: 'separación de rodillas al menos 0,8 veces la de los tobillos' },
    bloqueo: { n: 'Brazos en el punto más alto', u: '°', ok: [160, 181], av: [145, 181], esc: [60, 180], f: 'o', peso: 1, ref: 'los dos brazos a 160° o más' },
    deriva: { n: 'Saltar en el sitio', u: ' cm', ok: [0, 25], av: [0, 45], esc: [0, 100], f: 'o', peso: .8, ref: '25 cm o menos de desplazamiento en el aire' }
  };
}

const TXT = {
  rodilla: {
    bien: 'Bajas lo justo para cargar las piernas sin perder velocidad.',
    alto: { t: 'Flexionas poco las rodillas', q: 'Casi no cargas las piernas, así que el impulso es corto.', c: 'En el último apoyo baja la cadera como si fueras a sentarte en una silla alta, con los talones entrando primero.', e: 'Dos pasos y salto parando 1 segundo abajo. 3 series de 5.' },
    bajo: { t: 'Bajas demasiado', q: 'Una sentadilla tan profunda te frena y alarga la batida.', c: 'Piensa en rebotar, no en agacharte. Baja menos y sube antes.', e: 'Saltos seguidos sobre un cajón bajo con contacto corto. 4 series de 5.' }
  },
  extension: {
    bien: 'Terminas el empuje con las piernas estiradas.',
    bajo: { t: 'Despegas sin estirar del todo', q: 'Te vas del suelo con las rodillas aún dobladas y dejas impulso sin usar.', c: 'Empuja el suelo hasta que salga la punta del pie: tobillo, rodilla y cadera en línea.', e: 'Saltos verticales tocando una marca alta, pensando solo en estirar. 3 series de 6.' }
  },
  atras: {
    bien: 'Los brazos van bien atrás antes de subir.',
    bajo: { t: 'Llevas poco los brazos atrás', q: 'Con un balanceo corto los brazos casi no ayudan a subir.', c: 'En el penúltimo apoyo lanza las dos manos atrás, estiradas, hasta la altura de la cadera o más.', e: 'Paso largo y cierre sin saltar, congelando los brazos atrás. 3 series de 8, y luego con salto.' }
  },
  brazos: {
    bien: 'Los dos brazos suben a la vez que empujas.',
    bajo: { t: 'Los brazos llegan tarde', q: 'Al despegar, al menos un brazo sigue bajo y no tira del cuerpo hacia arriba.', c: 'Sube los dos brazos con fuerza por delante, también el que no golpea, y que pasen el hombro antes de dejar el suelo.', e: 'Salto con dos brazos a tocar la red o una cuerda con ambas manos. 3 series de 6.' }
  },
  frenada: {
    bien: 'Plantas el pie delante del cuerpo lo suficiente para convertir la carrera en altura.',
    alto: { t: 'Plantas el pie debajo del cuerpo', q: 'No frenas la carrera, así que la velocidad se va hacia delante y no hacia arriba.', c: 'Alarga el penúltimo paso y clava el talón por delante de la cadera.', e: 'Marca en el suelo dónde cae el paso largo y aléjala un pie. 3 series de 5 batidas.' },
    bajo: { t: 'Frenas en exceso', q: 'El pie cae demasiado lejos y te quedas sentado atrás.', c: 'Acorta un poco el último paso y lleva el pecho hacia delante al plantar.', e: 'Carrera de tres pasos a ritmo lento-rápido-rápido con marcas en el suelo. 3 series de 5.' }
  },
  tronco: {
    bien: 'El tronco acompaña bien la bajada.',
    bajo: { t: 'Tronco demasiado recto', q: 'Sin inclinarte, la cadera y los glúteos casi no participan en el salto.', c: 'Al bajar, lleva la cadera atrás y el pecho un poco adelante, con la espalda recta.', e: 'Bisagra de cadera con salto sin carrera. 3 series de 6.' },
    alto: { t: 'Te inclinas demasiado', q: 'Doblas mucho la espalda y pierdes tiempo en levantar el tronco.', c: 'Mira al frente durante la batida y mantén el pecho abierto.', e: 'Batidas mirando un punto alto fijo, como el borde de la red. 3 series de 5.' }
  },
  vuelo: {
    bien: 'El salto sube, no se te va hacia delante.',
    bajo: { t: 'Saltas hacia delante', q: 'Parte de la carrera se va en longitud: menos altura y riesgo de invadir la red.', c: 'Clava los talones en el último paso y empuja hacia arriba. Busca caer cerca de donde despegas.', e: 'Pon una línea en el punto de batida e intenta caer a menos de un pie de ella. 3 series de 5.' }
  },
  carrera: {
    bien: 'Entras con velocidad suficiente.',
    bajo: { t: 'Entras lento a la batida', q: 'La velocidad de carrera es una de las cosas que más se relaciona con saltar más.', c: 'Empieza despacio y acelera los dos últimos pasos.', e: 'Carrera completa sin balón, marcando el ritmo lento-rápido-rápido. 4 series de 4.' }
  },
  impulso: {
    bien: 'Pasas rápido de bajar a subir.',
    alto: { t: 'Impulso lento', q: 'Tardas mucho en subir desde el punto más bajo y pierdes el rebote del músculo.', c: 'Que el cambio de bajar a subir sea inmediato: toca el suelo y sal.', e: 'Saltos seguidos sobre el sitio con el menor contacto posible. 4 series de 6.' }
  },
  valgo: {
    bien: 'Las rodillas siguen la línea de los pies.',
    bajo: { t: 'Las rodillas se van hacia dentro', q: 'Pierdes fuerza y cargas más la rodilla en cada salto.', c: 'Empuja las rodillas hacia fuera, en la dirección de la punta de los pies.', e: 'Sentadilla con goma por encima de las rodillas y salto suave. 3 series de 8.' }
  },
  bloqueo: {
    bien: 'Llegas arriba con los dos brazos estirados.',
    bajo: { t: 'Brazos cortos en el bloqueo', q: 'En el punto más alto al menos un brazo no está arriba, y pierdes alcance.', c: 'Sube las manos por delante de la cara, sin abrirlas, y estira los hombros arriba.', e: 'Bloqueo contra la pared marcando el alcance con ambas manos. 3 series de 6.' }
  },
  deriva: {
    bien: 'Subes y bajas en el mismo sitio.',
    alto: { t: 'Te desplazas en el aire', q: 'Si te vas de lado abres hueco en el bloqueo y puedes caer sobre el compañero.', c: 'Frena del todo con el pie exterior antes de saltar.', e: 'Paso lateral, parada y salto cayendo sobre una marca. 3 series de 5 por lado.' }
  },
  pies: {
    bien: 'Cierras con el pie correcto para tu mano de golpeo.',
    mal: { t: 'Orden de apoyos cambiado', q: 'El último pie en apoyar es el de tu mano de golpeo, y eso cierra el hombro.', c: '', e: 'Camina los tres apoyos diciéndolos en voz alta y acelera poco a poco. 5 series de 4.' }
  }
};
// En arena cambian algunas correcciones
const ARENA = {
  rodilla: { alto: 'En arena el suelo cede: apoya toda la planta y baja la cadera un poco más que en pista.' },
  frenada: { alto: 'Alarga el penúltimo paso y apoya la planta entera, no solo el talón, para que el pie no se hunda.' },
  vuelo: { bajo: 'En arena frena con toda la planta y salta en vertical: el viento y el pase te obligarán a corregir arriba.' },
  impulso: { alto: 'Pisa firme con toda la planta y empuja hacia abajo, no hacia atrás. La arena siempre alarga algo el impulso.' },
  extension: { bajo: 'La arena se come el final del empuje: aprieta el suelo hasta el dedo gordo antes de salir.' }
};

// ---- Análisis ---------------------------------------------------------------------------------------------------
export function analizar(brutos, op) {
  const o = { tipo: 'remate', sup: 'pista', mano: 'der', altura: 1.75, factor: 'auto', ...op };
  if (brutos.length < 12) return { error: 'No he visto a la persona en suficientes fotogramas.' };
  const pre = buscarSalto(brutos, o.altura) || null;
  let f = o.factor === 'auto' ? (pre ? pre.factor : 1) : +o.factor, res;
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    res = medir(brutos, o, f);
    if (res.error || o.factor !== 'auto' || res.factorVisto === f) break;
    f = res.factorVisto;
  }
  return res;
}

function medir(brutos, o, f) {
  const fr = alisar(brutos, .016 * f), ts = fr.map(x => x.t), hy = fr.map(caderaY), hx = fr.map(caderaX), n = fr.length;
  const mx = med(ts.slice(1).map((t, i) => t - ts[i])), fps = f / mx;
  // punto más alto: el que más destaca
  let ip = -1, pr = -1e9;
  for (let i = 2; i < n - 2; i++) {
    const a = interp(ts, hy, ts[i] - .3 * f), b = interp(ts, hy, ts[i] + .3 * f), q = hy[i] - (a + b) / 2;
    if (hy[i] >= hy[i - 1] && hy[i] >= hy[i + 1] && ts[i] - ts[0] > .35 * f && q > pr) { pr = q; ip = i; }
  }
  if (ip < 0) return { error: 'No encuentro un salto claro en el vídeo.' };
  const tp = ts[ip], cerca = fr.filter(x => Math.abs(x.t - tp) < .55 * f), Hpx = estaturaPx(cerca), esc = o.altura / Hpx;
  // punto más bajo antes del despegue
  let ib = ip; for (let i = ip; i >= 0 && tp - ts[i] < .95 * f; i--) if (hy[i] < hy[ib]) ib = i;
  if ((hy[ip] - hy[ib]) * esc < .18) return { error: 'No encuentro un salto claro en el vídeo.' };
  const v = deriv(ts, hy); let iv = ib; for (let i = ib; i <= ip; i++) if (v[i] > v[iv]) iv = i;
  // pies
  const bajoPie = S => fr.map(x => -Math.max(x.p[S.pun][1], x.p[S.tal][1]));
  const pL = bajoPie(L), pR = bajoPie(R), min = pL.map((a, i) => Math.min(a, pR[i]));
  const zona = min.filter((_, i) => ts[i] >= ts[ib] - .12 * f && i <= iv), suelo = med(zona);
  const um = .03 * Hpx; let td = null;
  for (let i = Math.max(1, ib); i <= ip; i++) if (ts[i] >= ts[iv] - .06 * f && min[i] > suelo + um) {
    const s = lim((suelo + um - min[i - 1]) / (min[i] - min[i - 1] || 1), 0, 1);
    td = ts[i - 1] + s * (ts[i] - ts[i - 1]) - um / Math.max(v[iv], 1); break;
  }
  const dudaDespegue = td == null; if (td == null) td = ts[iv];
  td = lim(td, ts[ib], tp - .04 * f);
  let ta = null;
  for (let i = ip + 1; i < n; i++) if (min[i] < suelo + um) { ta = ts[i]; break; }
  // gravedad y factor de cámara lenta
  const g = gravedad(ts, hy, ip, interp(ts, hy, td), esc), factorVisto = factorDe(g), gr = g * f * f / G;
  const hTd = interp(ts, hy, td), salto = (hy[ip] - hTd) * esc, tUp = (tp - td) / f, saltoT = G * tUp * tUp / 2;

  // apoyos: hacia atrás desde el despegue, mientras el pie está quieto y en el suelo
  const apoyo = (S, bj) => {
    const vx = deriv(ts, fr.map(x => x.p[S.pun][0])), vy = deriv(ts, fr.map(x => x.p[S.pun][1]));
    let i = idxT(ts, Math.max(ts[ib], td - .08 * f)), ult = i, fallos = 0;
    for (; i >= 0; i--) {
      const q = bj[i] < suelo + .06 * Hpx && Math.hypot(vx[i], vy[i]) * esc * f < 1.5;
      if (q) { ult = i; fallos = 0; } else if (++fallos > 1) break;
    }
    return { t: ts[ult], abierto: ult <= 1 };
  };
  const aL = apoyo(L, pL), aR = apoyo(R, pR), pri = aL.t < aR.t ? { ...aL, S: L } : { ...aR, S: R };
  const t1 = Math.min(aL.t, aR.t), t2 = Math.max(aL.t, aR.t), abierto = aL.abierto || aR.abierto, sinApoyo = abierto || t1 > ts[ib] + .03 * f;

  // cámara: ¿se ve la carrera de lado? ¿cuerpo de frente?
  const iD = idxT(ts, td), iB = ib, dx = interp(ts, hx, td) - interp(ts, hx, td - .7 * f);
  const lateral = Math.abs(dx) / Hpx > .32;
  const frente = med(fr.slice(Math.max(0, iB - 4), iD + 1).map(x => {
    const tor = dist(medio(x.p, 11, 12), medio(x.p, 23, 24)); return (Math.abs(x.p[11][0] - x.p[12][0]) + Math.abs(x.p[23][0] - x.p[24][0])) / tor / 1.5;
  }));
  const puntas = med(fr.slice(Math.max(0, iB - 3), iD + 1).map(x => (x.p[31][0] - x.p[29][0] + x.p[32][0] - x.p[30][0]) / 2));
  const dir = lateral ? Math.sign(dx) : Math.sign(puntas) || 1, perfil = frente < .5;

  // ángulos
  const ang = (i, a, b, c) => {
    const q = perfil ? fr[i].p : fr[i].w, k = perfil ? 2 : 3; let d = 0, m = 0, r = 0;
    for (let j = 0; j < k; j++) { const u = q[a][j] - q[b][j], w = q[c][j] - q[b][j]; d += u * w; m += u * u; r += w * w; }
    return Math.acos(lim(d / Math.sqrt(m * r || 1), -1, 1)) * DEG;
  };
  const rod = (i, S) => ang(i, S.cad, S.rod, S.tob);
  const tronco = i => {
    const q = perfil || lateral ? fr[i].p : fr[i].w, a = medio(q, 11, 12), b = medio(q, 23, 24);
    if (perfil || lateral) return Math.atan2((a[0] - b[0]) * dir, b[1] - a[1]) * DEG;
    return Math.atan2(Math.hypot(a[0] - b[0], a[2] - b[2]), b[1] - a[1]) * DEG;
  };
  // brazo respecto al tronco: positivo por detrás
  const detras = (i, S) => {
    const q = perfil ? fr[i].p : fr[i].w;
    if (perfil) {
      const u = [q[S.cad][0] - q[S.hom][0], q[S.cad][1] - q[S.hom][1]], w = [q[S.cod][0] - q[S.hom][0], q[S.cod][1] - q[S.hom][1]];
      return Math.atan2((u[0] * w[1] - u[1] * w[0]) * dir, u[0] * w[0] + u[1] * w[1]) * DEG;
    }
    const s = (a, b) => a.map((x, j) => x - b[j]), dot = (a, b) => a.reduce((z, x, j) => z + x * b[j], 0), nz = a => { const m = Math.sqrt(dot(a, a)) || 1; return a.map(x => x / m); };
    const u = nz(s(medio(q, 23, 24), medio(q, 11, 12))), h = nz(s(q[12], q[11])), w = s(q[S.cod], q[S.hom]);
    const ade = nz([u[1] * h[2] - u[2] * h[1], u[2] * h[0] - u[0] * h[2], u[0] * h[1] - u[1] * h[0]]);
    return Math.atan2(-dot(w, ade), dot(w, u)) * DEG;
  };
  const eleva = (i, S) => {
    const q = perfil ? fr[i].p : fr[i].w, d = q[S.mun].map((x, j) => x - q[S.hom][j]);
    return Math.acos(lim(d[1] / Math.hypot(d[0], d[1], perfil ? 0 : d[2]), -1, 1)) * DEG;
  };
  const rango = (a, b) => ts.map((t, i) => i).filter(i => ts[i] >= a && ts[i] <= b);
  const ext = (ix, fn, mayor) => ix.reduce((m, i) => { const x = fn(i); return m == null || (mayor ? x > m.v : x < m.v) ? { v: x, i } : m; }, null);

  const C = criterios(o), M = [], add = (id, val, i, marca, nd) => {
    const c = C[id]; if (!c) return;
    if (id === 'extension' && fps < 45) { c.ok = [156, 181]; c.av = [146, 181]; c.ref = '156° o más (margen ampliado porque el vídeo tiene pocos fotogramas)'; }
    let est = 'nd', sev = 0, sen = 'ok';
    if (nd || !isFinite(val)) val = null;
    else {
      sen = lado(val, c.ok); est = sen === 'ok' ? 'ok' : lado(val, c.av) === 'ok' ? 'mejora' : 'fallo';
      if (sen !== 'ok') { const b = sen === 'bajo' ? 0 : 1, an = Math.abs(c.ok[b] - c.av[b]) || 1; sev = Math.abs(val - c.ok[b]) / an * c.peso; }
    }
    const tx = TXT[id]; let d = est === 'nd' ? null : sen === 'ok' ? null : tx[sen];
    if (d && o.sup === 'arena' && ARENA[id]?.[sen]) d = { ...d, c: ARENA[id][sen] };
    M.push({ id, nombre: c.n, valor: val, u: c.u, dec: c.dec || 0, ok: c.ok, av: c.av, esc: c.esc, ref: c.ref, estudio: c.f === 'e', estado: est, sev, texto: d, bien: tx.bien, i, t: ts[i], marca, nd: nd || (val == null ? 'No se ve bien en este vídeo.' : null) });
  };
  const LADO = 'Graba de lado, con la carrera cruzando la pantalla.', rem = o.tipo === 'remate';

  const carga = rango(ts[iB] - .035 * f, td), mL = ext(carga, i => rod(i, L)), mR = ext(carga, i => rod(i, R));
  add('rodilla', (mL.v + mR.v) / 2, iB, [[23, 25, 27], [24, 26, 28]]);
  const sal = rango(td - .05 * f, td + .05 * f).concat(iD), eL = ext(sal, i => rod(i, L), 1), eR = ext(sal, i => rod(i, R), 1);
  add('extension', (eL.v + eR.v) / 2, iD, [[23, 25, 27], [24, 26, 28]]);
  add('tronco', tronco(iB), iB, [[11, 23], [12, 24]]);
  add('impulso', (td - ts[iB]) / f, iB, []);
  if (rem) {
    const bk = rango(Math.max(ts[iB] - .45 * f, ts[0]), td - .04 * f), bL = ext(bk, i => detras(i, L), 1), bR = ext(bk, i => detras(i, R), 1);
    add('atras', (bL.v + bR.v) / 2, bR.v > bL.v ? bR.i : bL.i, [[11, 13, 15], [12, 14, 16]]);
    const uL = eleva(iD, L), uR = eleva(iD, R);
    add('brazos', Math.min(uL, uR), iD, [uL < uR ? [11, 13, 15] : [12, 14, 16]]);
    const i1 = idxT(ts, t1), cm = [caderaX(fr[i1]), caderaY(fr[i1]) + .05 * Hpx], tb = fr[i1].p[pri.S.tob];
    add('frenada', Math.atan2(cm[1] + tb[1], (tb[0] - cm[0]) * dir) * DEG, i1, [[pri.S.cad, pri.S.tob]], !lateral ? LADO : abierto ? 'El vídeo empieza demasiado cerca del salto: incluye toda la carrera.' : sinApoyo ? 'No distingo bien cuándo apoya el primer pie.' : null);
    const vx = Math.abs(interp(ts, hx, tp) - interp(ts, hx, td)) * esc / tUp, vy = Math.sqrt(2 * G * salto);
    add('vuelo', Math.atan2(vy, vx) * DEG, iD, [[23, 24]], !lateral ? LADO : null);
    const vh = deriv(ts, hx).map(x => Math.abs(x) * esc * f), ap = rango(t1 - .45 * f, t1);
    add('carrera', ap.length > 2 ? pct(ap.map(i => vh[i]), .8) : NaN, ap[0] ?? 0, [], !lateral ? LADO : abierto ? 'El vídeo empieza demasiado cerca del salto: incluye toda la carrera.' : null);
    // orden de apoyos
    const dt = (t2 - t1) / f, ultimo = aL.t > aR.t ? 'izq' : 'der';
    if (dt > .045 && !sinApoyo) {
      const mal = ultimo === o.mano, d = { ...TXT.pies.mal, c: o.mano === 'der' ? 'Si golpeas con la derecha, cierra derecha-izquierda: el pie izquierdo es el último.' : 'Si golpeas con la izquierda, cierra izquierda-derecha: el pie derecho es el último.' };
      M.push({ id: 'pies', nombre: 'Orden de apoyos', valor: ultimo === 'izq' ? 'Izquierdo el último' : 'Derecho el último', u: '', estado: mal ? 'mejora' : 'ok', sev: mal ? .9 : 0, texto: mal ? d : null, bien: TXT.pies.bien, i: idxT(ts, t2), t: t2, marca: [[ultimo === 'izq' ? 27 : 28, ultimo === 'izq' ? 31 : 32]], ref: o.mano === 'der' ? 'el izquierdo, el último' : 'el derecho, el último' });
    }
  } else {
    const uL = eleva(ip, L), uR = eleva(ip, R);
    add('bloqueo', Math.min(uL, uR), ip, [uL < uR ? [11, 13, 15] : [12, 14, 16]]);
    add('deriva', Math.abs(interp(ts, hx, tp) - interp(ts, hx, td)) * 2 * esc * 100, ip, [[23, 24]]);
  }
  const deFrente = frente > .68 && !lateral, q = fr[iB].p;
  add('valgo', Math.abs(q[25][0] - q[26][0]) / (Math.abs(q[27][0] - q[28][0]) || 1), iB, [[23, 25, 27], [24, 26, 28]], deFrente ? null : 'Graba de frente o de espaldas.');

  const avisos = [];
  if (fps < 45) avisos.push('El vídeo tiene unos ' + Math.round(fps) + ' fotogramas por segundo. A 60 o 120 los tiempos y el despegue salen más finos.');
  if (gr < .55 || gr > 1.7 || dudaDespegue) avisos.push('La altura del salto es poco fiable en este vídeo. Suele pasar si la cámara se mueve o si no se ven los pies.');
  const vis = med(cerca.map(x => Math.min(x.p[25][2], x.p[26][2], x.p[27][2], x.p[28][2])));
  if (vis < .5) avisos.push('Las piernas se ven a medias. Busca que nada tape al jugador.');
  if (!perfil && !deFrente) avisos.push('El cuerpo está en diagonal a la cámara. Los ángulos son una estimación; de lado salen mejor.');

  const orden = M.filter(m => m.estado === 'fallo' || m.estado === 'mejora').sort((a, b) => (b.estado === 'fallo') - (a.estado === 'fallo') || b.sev - a.sev);
  return {
    fiable: gr >= .55 && gr <= 1.7 && !dudaDespegue, factor: f, factorVisto, fps, salto, saltoT, vuelo: ta ? (ta - td) / f : null, batida: rem && !sinApoyo ? (td - t1) / f : null, gr, esc, Hpx, lateral, perfil, frente, dir,
    eventos: [...(rem && !sinApoyo ? [{ n: 'Apoyo', t: t1 }] : []), { n: 'Punto bajo', t: ts[iB] }, { n: 'Despegue', t: td }, { n: 'Más alto', t: tp }],
    curva: ts.map((t, i) => [t, (hy[i] - hTd) * esc]), fallos: orden, bien: M.filter(m => m.estado === 'ok'), sinMedir: M.filter(m => m.estado === 'nd'), avisos, medidas: M, puntos: fr
  };
}
