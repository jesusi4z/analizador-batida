// Crea un vídeo vertical (720 × 1280) con el análisis: salto a cámara lenta con el esqueleto,
// una pausa en cada fallo principal y una ficha final con los datos.
// Con WebCodecs sale un MP4 más rápido que en tiempo real; si no existe, se graba con MediaRecorder.

const W = 720, H = 1280, FPS = 30, LENTO = 4, PAUSA = 3.2, FICHA = 6, CAB = 104, IMG = 720;
const AZUL = '#0c2a7a', SOL = '#ffcf1f', ROJO = '#ff4a33', VERDE = '#1fa56b', TIT = '"Barlow Condensed","Arial Narrow",sans-serif', TXT = 'Barlow,system-ui,sans-serif';
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

function texto(c, t, x, y, { f = TXT, p = 500, s = 28, col = '#fff', al = 'left', max } = {}) {
  c.font = `${p} ${s}px ${f}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'alphabetic';
  if (max) while (s > 14 && c.measureText(t).width > max) c.font = `${p} ${--s}px ${f}`;
  c.fillText(t, x, y);
}
// Texto en varias líneas. Devuelve la y de la línea siguiente
function parrafo(c, t, x, y, ancho, { f = TXT, p = 500, s = 28, col = '#fff', alto = 1.28, max = 9 } = {}) {
  c.font = `${p} ${s}px ${f}`; const L = []; let l = '';
  for (const w of t.split(' ')) { const q = l ? l + ' ' + w : w; if (l && c.measureText(q).width > ancho) { L.push(l); l = w; } else l = q; }
  L.push(l); if (L.length > max) { L.length = max; L[max - 1] += '…'; }
  c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  for (const q of L) { c.fillText(q, x, y); y += s * alto; } return y;
}
const caja = (c, x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

// Lista de fotogramas del vídeo: { i: postura, foc: huesos en rojo, m: fallo en pausa, ficha }
export function guion(r) {
  const P = r.puntos, td = r.eventos.find(e => e.n === 'Despegue').t, t0 = Math.max(P[0].t, r.eventos[0].t - .45 * r.factor), t1 = P[P.length - 1].t, G = [];
  const pausas = r.fallos.slice(0, 3).map(m => ({ m, i: m.i })).sort((a, b) => a.i - b.i); let k = 0, i = 0;
  while (i < P.length - 1 && P[i].t < t0) i++;
  const parar = hasta => { while (k < pausas.length && pausas[k].i <= hasta) { for (let n = 0; n < PAUSA * FPS; n++) G.push({ i: pausas[k].i, foc: pausas[k].m.marca, m: pausas[k].m }); k++; } };
  for (let n = 0; ; n++) {
    const t = t0 + n / FPS / LENTO * r.factor; if (t > t1) break;
    while (i < P.length - 1 && Math.abs(P[i + 1].t - t) <= Math.abs(P[i].t - t)) i++;
    parar(i); G.push({ i, foc: [] });
  }
  parar(P.length); for (let n = 0; n < FICHA * FPS; n++) G.push({ ficha: 1 });
  return { G, td };
}

function pintor(d) {
  const { r, escena, valor, titulo } = d, { G, td } = guion(r), cv = document.createElement('canvas'), tmp = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { alpha: false }), ys = r.curva.map(q => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), a = G[0].i, b = r.puntos.length - 1;
  const cifras = [['Altura del salto', Math.round(r.salto * 100) + ' cm'], r.batida && ['Apoyo a despegue', r.batida.toFixed(2).replace('.', ',') + ' s'], r.vuelo && ['Tiempo en el aire', r.vuelo.toFixed(2).replace('.', ',') + ' s']].filter(Boolean);
  let hecha = -1, foco = null;

  const curva = (i, y, h) => {
    const X = j => 40 + (W - 80) * (r.puntos[j].t - r.puntos[a].t) / (r.puntos[b].t - r.puntos[a].t), Y = v => y + h - h * (v - y0) / (y1 - y0);
    c.beginPath(); for (let j = a; j <= b; j++) c.lineTo(X(j), Y(ys[j])); c.lineTo(X(b), y + h + 14); c.lineTo(X(a), y + h + 14); c.fillStyle = 'rgba(255,207,31,.18)'; c.fill();
    c.beginPath(); for (let j = a; j <= b; j++) c.lineTo(X(j), Y(ys[j])); c.strokeStyle = SOL; c.lineWidth = 5; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(X(i), Y(ys[i]), 12, 0, 7); c.fill();
  };
  const cabecera = () => { c.fillStyle = SOL; c.fillRect(0, 0, W, CAB); texto(c, 'Analizador de batida', 32, 50, { f: TIT, p: 700, s: 42, col: AZUL }); texto(c, titulo, 32, 84, { p: 600, s: 24, col: AZUL, max: W - 64 }); };

  const marco = g => {
    c.fillStyle = AZUL; c.fillRect(0, 0, W, H); cabecera();
    escena(tmp, g.i, g.foc); c.fillStyle = '#0b1020'; c.fillRect(0, CAB, W, IMG);
    const k = Math.min(W / tmp.width, IMG / tmp.height), w = tmp.width * k, h = tmp.height * k; c.imageSmoothingQuality = 'high'; c.drawImage(tmp, (W - w) / 2, CAB + (IMG - h) / 2, w, h);
    const t = r.puntos[g.i].t, ev = r.eventos.filter(e => e.t <= t + .008 * r.factor).pop(), y = CAB + IMG;
    if (g.m) {
      const m = g.m, malo = m.estado === 'fallo';
      caja(c, 24, CAB + 24, malo ? 118 : 176, 50, 25, malo ? ROJO : SOL); texto(c, malo ? 'Fallo' : 'Mejorable', 24 + (malo ? 59 : 88), CAB + 59, { p: 700, s: 28, col: malo ? '#3a0500' : AZUL, al: 'center' });
      texto(c, m.texto.t, 32, y + 64, { f: TIT, p: 700, s: 52, max: W - 64 });
      let z = y + 100;
      if (m.esc) {
        const x = v => 32 + (W - 64) * lim((v - m.esc[0]) / (m.esc[1] - m.esc[0]), 0, 1), px = x(m.valor);
        texto(c, valor(m), lim(px, 90, W - 90), z + 28, { f: TIT, p: 700, s: 40, al: 'center' });
        caja(c, 32, z + 46, W - 64, 20, 10, 'rgba(255,255,255,.18)'); caja(c, x(m.ok[0]), z + 46, x(m.ok[1]) - x(m.ok[0]), 20, 6, VERDE); caja(c, lim(px, 36, W - 36) - 5, z + 38, 10, 36, 5, '#fff'); z += 106;
      } else z += 10;
      z = parrafo(c, 'Objetivo: ' + m.ref, 32, z, W - 64, { s: 25, col: '#c5d0f2', max: 2 }) + 22;
      parrafo(c, m.texto.c, 32, z, W - 64, { s: 31, p: 600, max: 4 });
    } else {
      const alto = r.eventos.at(-1).t, n = t > alto + .12 * r.factor ? 'Caída' : ev ? ev.n : r.eventos[0].n === 'Apoyo' ? 'Carrera' : 'Preparación'; c.font = `700 30px ${TXT}`; const an = c.measureText(n).width + 44;
      caja(c, 24, CAB + 24, an, 54, 27, 'rgba(12,42,122,.9)'); texto(c, n, 24 + an / 2, CAB + 61, { p: 700, s: 30, al: 'center' });
      const dt = (t - td) / r.factor, cm = Math.round((ys[g.i]) * 100), aire = r.eventos.at(-1).t >= t && t >= td || t > td && r.vuelo && t < td + r.vuelo * r.factor;
      texto(c, `${Math.abs(dt).toFixed(2).replace('.', ',')} s`, 32, y + 74, { f: TIT, p: 700, s: 62 }); texto(c, dt < -.005 ? 'antes del despegue' : dt > .005 ? 'después del despegue' : 'despegue', 32, y + 108, { s: 25, col: '#c5d0f2' });
      if (aire) { texto(c, `${Math.max(0, cm)} cm`, W - 32, y + 74, { f: TIT, p: 700, s: 62, col: SOL, al: 'right' }); texto(c, 'de elevación', W - 32, y + 108, { s: 25, col: '#c5d0f2', al: 'right' }); }
      curva(g.i, y + 150, 130);
      const an3 = (W - 64) / cifras.length; cifras.forEach(([e, v], j) => { texto(c, v, 32 + j * an3, y + 372, { f: TIT, p: 700, s: 48 }); texto(c, e, 32 + j * an3, y + 406, { s: 23, col: '#c5d0f2', max: an3 - 12 }); });
    }
  };
  const ficha = () => {
    c.fillStyle = SOL; c.fillRect(0, 0, W, H); texto(c, 'Tu batida', 40, 104, { f: TIT, p: 700, s: 84, col: AZUL }); texto(c, titulo, 40, 146, { p: 600, s: 27, col: AZUL, max: W - 80 });
    const an = (W - 80) / cifras.length; cifras.forEach(([e, v], j) => { texto(c, v, 40 + j * an, 236, { f: TIT, p: 700, s: 64, col: AZUL }); texto(c, e, 40 + j * an, 270, { p: 600, s: 23, col: AZUL, max: an - 14 }); });
    let y = 312; const F = r.fallos.slice(0, 4), pie = 1196;
    if (F.length) {
      const alto = lim(74 + F.length * 146, 0, 680); caja(c, 24, y, W - 48, alto, 22, AZUL); texto(c, 'A corregir', 48, y + 54, { f: TIT, p: 700, s: 44, col: SOL }); let z = y + 104;
      for (const m of F) { texto(c, m.texto.t, 48, z, { p: 700, s: 31, max: W - 250 }); texto(c, m.esc ? valor(m) : '', W - 48, z, { f: TIT, p: 700, s: 38, col: m.estado === 'fallo' ? '#ff9a8a' : SOL, al: 'right' }); parrafo(c, m.texto.c, 48, z + 36, W - 96, { s: 24, col: '#d6def7', max: 3, alto: 1.25 }); z += 146; }
      y += alto + 52;
      if (F.length < 4 && F[0].texto.e) { texto(c, 'Empieza por este ejercicio', 40, y, { f: TIT, p: 700, s: 38, col: AZUL }); y = parrafo(c, F[0].texto.e, 40, y + 38, W - 80, { s: 25, p: 600, col: AZUL, max: 3 }) + 34; }
    } else { y += 40; texto(c, 'No veo fallos claros', 40, y, { f: TIT, p: 700, s: 52, col: AZUL }); y += 60; }
    if (r.bien.length && y < pie - 70) { texto(c, 'Lo que haces bien', 40, y, { f: TIT, p: 700, s: 38, col: AZUL }); parrafo(c, r.bien.map(m => m.nombre).join(', ') + '.', 40, y + 38, W - 80, { s: 25, p: 600, col: AZUL, max: Math.max(1, Math.floor((pie - y - 40) / 32)) }); }
    texto(c, 'jesusi4z.github.io/analizador-batida', W / 2, 1246, { p: 600, s: 24, col: AZUL, al: 'center' });
  };
  return { cv, n: G.length, pintar(k, siempre) { const g = G[Math.min(k, G.length - 1)], id = g.ficha ? 'f' : g.i; if (!siempre && id === hecha && g.m === foco) return; hecha = id; foco = g.m; g.ficha ? ficha() : marco(g); } };
}

export async function crearVideo(d, avance = () => { }, cancelado = () => false) {
  await Promise.all([`700 40px "Barlow Condensed"`, `500 28px Barlow`, `600 28px Barlow`, `700 28px Barlow`].map(f => document.fonts.load(f).catch(() => { })));
  const p = pintor(d), seguir = () => { if (cancelado()) throw new Error('cancelado'); };
  if (self.VideoEncoder) for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42002a', 'avc1.42e01f']) {
    const conf = { codec, width: W, height: H, bitrate: 5e6, framerate: FPS, avc: { format: 'avc' } };
    try { if (!(await VideoEncoder.isConfigSupported(conf)).supported) continue; } catch { continue; }
    try { return await conWebCodecs(p, conf, avance, seguir); } catch (e) { if (e.message === 'cancelado') throw e; console.warn('WebCodecs', codec, e); }
  }
  return grabar(p, avance, seguir);
}

async function conWebCodecs(p, conf, avance, seguir) {
  const { Muxer, ArrayBufferTarget } = await import('./librerias/mp4-muxer.js');
  const mx = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' }); let mal = null;
  const enc = new VideoEncoder({ output: (t, m) => mx.addVideoChunk(t, m), error: e => mal = e }); enc.configure(conf);
  try {
    for (let k = 0; k < p.n; k++) {
      seguir(); if (mal) throw mal; p.pintar(k);
      const f = new VideoFrame(p.cv, { timestamp: Math.round(k * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: k % (FPS * 2) === 0 }); f.close();
      if (k % 5 === 0) { avance(k / p.n); await new Promise(r => setTimeout(r)); }
      while (enc.encodeQueueSize > 6 && !mal) await new Promise(r => setTimeout(r, 4));
    }
    await enc.flush(); if (mal) throw mal;
  } finally { if (enc.state !== 'closed') enc.close(); }
  mx.finalize(); avance(1); return new Blob([mx.target.buffer], { type: 'video/mp4' });
}

async function grabar(p, avance, seguir) {
  if (!self.MediaRecorder || !p.cv.captureStream) throw new Error('sin-soporte');
  const mt = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!mt) throw new Error('sin-soporte');
  p.pintar(0); const st = p.cv.captureStream(FPS), mr = new MediaRecorder(st, { mimeType: mt, videoBitsPerSecond: 5e6 }), tr = []; mr.ondataavailable = e => e.data.size && tr.push(e.data);
  const fin = new Promise((ok, no) => { mr.onstop = ok; mr.onerror = e => no(e.error || new Error('grabar')); }); mr.start(500); const t0 = performance.now();
  try { for (let k = 0; k < p.n; k = Math.floor((performance.now() - t0) / 1000 * FPS)) { seguir(); p.pintar(k, true); avance(k / p.n); await new Promise(r => setTimeout(r, 1000 / FPS)); } }
  finally { if (mr.state !== 'inactive') mr.stop(); await fin; st.getTracks().forEach(t => t.stop()); }
  avance(1); return new Blob(tr, { type: mt.split(';')[0] });
}
