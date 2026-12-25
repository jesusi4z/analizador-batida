// «Mis saltos»: historial guardado en este navegador. Solo cifras; el vídeo no se guarda ni se envía.
import { postura } from './figura.js';

const CLAVE = 'batida-saltos', MAX = 500;
const $ = i => document.getElementById(i);
const el = (t, txt, c) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; if (c) e.className = c; return e; };
const coma = (n, d = 0) => n.toFixed(d).replace('.', ',');
const fecha = (f, largo) => new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: largo ? 'long' : 'short', year: 'numeric' });
const grupo = s => s.tipo + '|' + s.sup;
const nombre = g => { const [t, s] = g.split('|'); return (t === 'bloqueo' ? 'Bloqueo' : 'Remate o saque') + ' en ' + s; };

/* ---------- Datos ---------- */
const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
const limpio = s => s && typeof s === 'object' && typeof s.id === 'string' && s.id.length < 200 && num(Date.parse(s.f), 0, 9e15) && ['remate', 'bloqueo'].includes(s.tipo) && ['arena', 'pista'].includes(s.sup) && num(s.cm, 0, 200) ? {
  id: s.id, f: s.f, tipo: s.tipo, sup: s.sup, cm: Math.round(s.cm), batida: num(s.batida, 0, 5) ? s.batida : null, vuelo: num(s.vuelo, 0, 3) ? s.vuelo : null,
  alt: num(s.alt, 90, 230) ? s.alt : null, fiable: s.fiable !== false, fallos: (Array.isArray(s.fallos) ? s.fallos : []).filter(x => Array.isArray(x) && x.every(y => typeof y === 'string')).slice(0, 15).map(x => [x[0].slice(0, 30), (x[1] || '').slice(0, 80)])
} : null;
let L = [], sinSitio = false;
const orden = () => L.sort((a, b) => Date.parse(a.f) - Date.parse(b.f));
function cargar() { try { const a = JSON.parse(localStorage.getItem(CLAVE) || '[]'); L = (Array.isArray(a) ? a : []).map(limpio).filter(Boolean); orden(); } catch { L = []; } }
function escribir() { try { localStorage.setItem(CLAVE, JSON.stringify(L)); sinSitio = false; } catch { sinSitio = true; } return !sinSitio; }
const mejor = a => a.reduce((m, s) => s.fiable && (!m || s.cm > m.cm) ? s : m, null);

/* ---------- Guardar un análisis ---------- */
let ultimo = null;
// firma: identifica el vídeo, para que repetir el análisis del mismo salto no lo duplique
export function guardarSalto(r, op, firma) {
  cargar(); const td = r.eventos.find(e => e.n === 'Despegue').t, id = `${firma}|${op.tipo}|${Math.round(td / r.factor * 2) / 2}`;
  const viejo = L.find(s => s.id === id), s = limpio({ id, f: viejo ? viejo.f : new Date().toISOString(), tipo: op.tipo, sup: op.sup, cm: r.salto * 100, batida: r.batida, vuelo: r.vuelo, alt: Math.round(op.altura * 100), fiable: r.fiable, fallos: r.fallos.map(m => [m.id, m.texto.t]) });
  if (!s) return ocultarAviso();
  L = L.filter(x => x.id !== id); const antes = mejor(L.filter(x => grupo(x) === grupo(s))); L.push(s); orden(); if (L.length > MAX) L.splice(0, L.length - MAX);
  const ok = escribir(); navigator.storage?.persist?.().catch(() => { }); ultimo = s; elegido = grupo(s);
  const d = antes && s.cm - antes.cm, g = nombre(grupo(s)).toLowerCase();
  $('cmp').hidden = false; $('cmp').dataset.rec = String(s.fiable && antes && d > 0);
  $('cmp-t').textContent = !s.fiable ? 'Este salto no cuenta para tu récord: la altura es poco fiable en este vídeo.' : !antes ? `Primer salto en ${g}. Los próximos se comparan con este.` : d > 0 ? `Nuevo récord en ${g}: ${d} cm más que el anterior.` : d === 0 ? `Igualas tu récord en ${g}.` : `A ${-d} cm de tu récord en ${g} (${antes.cm} cm).`;
  $('cmp-n').textContent = ok ? 'Guardado en «Mis saltos». Si es de otra persona, quítalo.' : 'No se ha podido guardar: este navegador no lo permite, por ejemplo en modo privado.';
  $('cmp-q').hidden = $('cmp-v').hidden = !ok; pintar();
}
export const ocultarAviso = () => { $('cmp').hidden = true; ultimo = null; };

/* ---------- Pantalla ---------- */
let elegido = null, punto = null;
export function pintar() {
  const gs = [...new Set(L.map(grupo))].sort(); if (!gs.includes(elegido)) elegido = L.length ? grupo(L[L.length - 1]) : null;
  $('ms-vacio').hidden = !!L.length; $('ms-lleno').hidden = !L.length; $('ir-ms').hidden = !L.length; $('ms-copia').hidden = !L.length; limpiaTarjeta(); if (!L.length) return;
  $('ms-g').hidden = gs.length < 2;
  $('ms-g').replaceChildren(...gs.map(g => { const b = el('button', nombre(g)); b.setAttribute('aria-pressed', g === elegido); b.onclick = () => { elegido = g; punto = null; pintar(); }; return b; }));
  const S = L.filter(s => grupo(s) === elegido), V = S.filter(s => s.fiable), rec = mejor(S), u = S[S.length - 1];
  const cifra = (v, uu, n) => { const d = el('div'), s = el('span', v, 'num'); if (uu) s.append(el('small', ' ' + uu)); d.append(s, el('span', n, 'nota')); return d; };
  $('ms-cifras').replaceChildren(cifra(rec ? rec.cm : '–', rec ? 'cm' : '', rec ? 'Récord, ' + fecha(rec.f) : 'Sin récord todavía'), cifra(u.cm, 'cm', 'Último salto'), cifra(S.length, '', S.length === 1 ? 'Salto guardado' : 'Saltos guardados'));
  $('ms-tj').hidden = !rec;
  const med = a => a.reduce((z, s) => z + s.cm, 0) / a.length;
  let t = '';
  if (V.length >= 6) { const d = Math.round(med(V.slice(-3)) - med(V.slice(0, 3))); t = d > 0 ? `La media de tus 3 últimos saltos es ${d} cm mayor que la de los 3 primeros.` : d < 0 ? `La media de tus 3 últimos saltos es ${-d} cm menor que la de los 3 primeros.` : 'La media de tus 3 últimos saltos es igual que la de los 3 primeros.'; }
  $('ms-tend').textContent = t; $('ms-tend').hidden = !t; $('ms-graf').hidden = V.length < 2; grafica(V, rec);
  // fallos que se repiten
  const D = S.slice(-10), n = new Map(); for (const s of D) for (const [i, x] of new Map(s.fallos)) n.set(i, { c: (n.get(i)?.c || 0) + 1, x });
  const F = [...n.values()].filter(q => q.c > 1).sort((a, b) => b.c - a.c).slice(0, 4); $('ms-rep').hidden = D.length < 3 || !F.length;
  $('ms-rep-n').textContent = D.length < S.length ? 'En tus 10 últimos saltos.' : `En tus ${D.length} saltos.`;
  $('ms-fallos').replaceChildren(...F.map(q => { const l = el('li'), a = el('b', q.x), k = el('span', `${q.c} de ${D.length}`), b = el('div', null, 'barra'), i = el('i'); a.append(k); i.style.width = 100 * q.c / D.length + '%'; b.append(i); l.append(a, b); return l; }));
  // lista completa
  $('ms-n').textContent = S.length === 1 ? 'Ver el salto guardado' : `Ver los ${S.length} saltos`;
  $('ms-lista').replaceChildren(...[...S].reverse().map(s => {
    const l = el('li'), d = el('div'), a = el('b', `${s.cm} cm`); if (s === rec) a.append(el('em', ' Récord'));
    d.append(a, el('span', [fecha(s.f), s.vuelo && coma(s.vuelo, 2) + ' s en el aire', s.fallos[0] && s.fallos[0][1], !s.fiable && 'altura poco fiable, no cuenta'].filter(Boolean).join(' · '), 'nota'));
    const b = el('button', 'Borrar', 'sec'); b.setAttribute('aria-label', `Borrar el salto de ${s.cm} cm del ${fecha(s.f)}`); b.onclick = () => { if (confirm(`¿Borrar el salto de ${s.cm} cm del ${fecha(s.f)}?`)) quitar(s.id); }; l.append(d, b); return l;
  }));
}
function quitar(id) { cargar(); L = L.filter(s => s.id !== id); escribir(); if (ultimo?.id === id) ocultarAviso(); punto = null; pintar(); }

function grafica(V, rec) {
  const s = $('ms-curva'), w = s.clientWidth || 340, h = 210; if (V.length < 2) return; s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const c = V.map(q => q.cm), paso = Math.max(...c) - Math.min(...c) > 24 ? 10 : 5, y0 = Math.floor((Math.min(...c) - 2) / paso) * paso, y1 = Math.ceil((Math.max(...c) + 3) / paso) * paso;
  const X = i => 40 + (w - 60) * i / (V.length - 1), Y = v => 172 - 140 * (v - y0) / (y1 - y0), T = (x, y, t, a = 'middle', k = 'var(--sub)', p = 400) => `<text x="${x}" y="${y}" text-anchor="${a}" fill="${k}" font-size="14" font-weight="${p}">${t}</text>`; let g = '';
  for (let v = y0; v <= y1; v += paso) g += `<path d="M40 ${Y(v)}H${w - 12}" stroke="var(--ln)"/>` + T(32, Y(v) + 5, v, 'end');
  g += `<path d="M${V.map((q, i) => X(i).toFixed(1) + ' ' + Y(q.cm).toFixed(1)).join('L')}" fill="none" stroke="var(--azul)" stroke-width="2" stroke-linejoin="round"/>`;
  const p = punto != null && V[punto] ? punto : V.indexOf(rec), pocos = V.length <= 40;
  V.forEach((q, i) => { if (pocos || i === p) g += `<circle cx="${X(i)}" cy="${Y(q.cm)}" r="${i === p ? 7 : 4.5}" fill="${i === p ? 'var(--mal)' : 'var(--azul)'}" stroke="var(--bg)" stroke-width="2"/>`; });
  const xe = X(p), an = xe < 70 ? 'start' : xe > w - 60 ? 'end' : 'middle'; g += T(an === 'start' ? xe - 6 : an === 'end' ? xe + 6 : xe, Y(V[p].cm) - 13, `${V[p].cm} cm`, an, 'var(--ink)', 700);
  g += T(40, 198, fecha(V[0].f), 'start') + T(w - 12, 198, fecha(V[V.length - 1].f), 'end'); s.innerHTML = g; s._n = V.length;
  s.setAttribute('aria-label', `Altura de ${V.length} saltos, de ${Math.min(...c)} a ${Math.max(...c)} cm. La lista completa está más abajo.`);
  $('ms-pt').textContent = `${V[p] === rec ? 'Récord' : 'Salto'} del ${fecha(V[p].f)}: ${V[p].cm} cm. Toca la gráfica para ver otros.`;
}

/* ---------- Tarjeta para compartir ---------- */
let urlT = null, arch = null;
function limpiaTarjeta() { if (urlT) URL.revokeObjectURL(urlT); urlT = arch = null; $('tj-listo').hidden = true; $('ms-tj').disabled = false; }
async function tarjeta() {
  const S = L.filter(s => grupo(s) === elegido), V = S.filter(s => s.fiable), rec = mejor(S); if (!rec) return;
  await Promise.all(['700 40px "Barlow Condensed"', '600 28px Barlow', '700 28px Barlow'].map(f => document.fonts.load(f).catch(() => { })));
  const W = 1080, H = 1350, cv = document.createElement('canvas'), c = cv.getContext('2d'), M = '#0c2a7a'; cv.width = W; cv.height = H; c.fillStyle = '#ffcf1f'; c.fillRect(0, 0, W, H);
  const t = (x, y, s, z, f = 'Barlow,sans-serif', p = 600, a = 'left', col = M) => { c.font = `${p} ${z}px ${f}`; c.textAlign = a; c.fillStyle = col; c.fillText(s, x, y); return c.measureText(s).width; }, B = '"Barlow Condensed",sans-serif';
  // figura golpeando sobre la arena
  c.fillStyle = M; c.beginPath(); c.moveTo(0, 962); c.quadraticCurveTo(300, 938, 600, 956); c.quadraticCurveTo(850, 970, W, 948); c.lineTo(W, H); c.lineTo(0, H); c.fill();
  const P = postura(1.56, { bajo: .68 }), E = 320, q = a => [760 + (a[0] - P.caderaR[0]) * E, 600 - (a[1] - P.caderaR[1]) * E], li = (w, col, ...a) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); a.forEach(z => c.lineTo(...q(z))); c.stroke(); }, g = '#5a6a8c';
  li(40, g, P.caderaL, P.rodillaL, P.tobilloL); li(24, g, P.talonL, P.puntaL); li(27, g, P.hombroL, P.codoL, P.munecaL); li(70, '#f0432c', P.hombroR, P.caderaR); li(44, M, P.caderaR, P.rodillaR, P.tobilloR); li(26, M, P.talonR, P.puntaR); li(30, M, P.hombroR, P.codoR, P.munecaR);
  c.fillStyle = M; c.beginPath(); c.arc(...q(P.cabeza), 41, 0, 7); c.fill();
  t(64, 150, 'Mi récord', 92, B, 700); const n = t(56, 480, String(rec.cm), 380, B, 700); t(56 + n + 14, 480, 'cm', 96, B, 700); t(64, 562, nombre(elegido), 42, undefined, 700); t(64, 616, fecha(rec.f, true), 36);
  const D = [rec.vuelo && [coma(rec.vuelo, 2) + ' s', 'en el aire'], rec.batida && [coma(rec.batida, 2) + ' s', 'de apoyo a despegue']].filter(Boolean); D.forEach(([v, x], i) => { t(64, 730 + i * 116, v, 66, B, 700); t(64, 768 + i * 116, x, 32); });
  if (V.length > 1) {
    const U = V.slice(-20), m0 = Math.min(...U.map(s => s.cm)), m1 = Math.max(...U.map(s => s.cm)), X = i => 84 + (W - 168) * i / (U.length - 1), Y = v => 1196 - 110 * (v - m0) / (m1 - m0 || 1);
    t(64, 1036, `Mis ${V.length > 20 ? '20 últimos' : V.length} saltos`, 38, undefined, 700, 'left', '#fff'); c.strokeStyle = '#ffcf1f'; c.lineWidth = 6; c.beginPath(); U.forEach((s, i) => c.lineTo(X(i), Y(s.cm))); c.stroke();
    U.forEach((s, i) => { c.fillStyle = s === rec ? '#ff7a66' : '#ffcf1f'; c.beginPath(); c.arc(X(i), Y(s.cm), s === rec ? 16 : 10, 0, 7); c.fill(); });
  } else { t(64, 1070, '¿Cuánto saltas tú?', 72, B, 700, 'left', '#fff'); t(64, 1130, 'Sube un vídeo de tu salto y mídelo.', 38, undefined, 600, 'left', '#d6def7'); }
  t(W / 2, 1296, 'jesusi4z.github.io/analizador-batida', 34, undefined, 600, 'center', '#fff');
  return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('png')), 'image/png'));
}

/* ---------- Arranque ---------- */
export function iniciar() {
  cargar(); pintar();
  const ir = () => $('ms').scrollIntoView({ behavior: 'smooth' }); $('ir-ms').onclick = $('cmp-v').onclick = ir;
  $('cmp-q').onclick = () => ultimo && quitar(ultimo.id);
  $('ms-curva').addEventListener('click', e => { const s = $('ms-curva'), r = s.getBoundingClientRect(), V = L.filter(x => grupo(x) === elegido && x.fiable); punto = Math.max(0, Math.min(V.length - 1, Math.round((e.clientX - r.left - 40) / (r.width - 60) * (V.length - 1)))); grafica(V, mejor(V)); });
  const ro = new ResizeObserver(() => { const V = L.filter(x => grupo(x) === elegido && x.fiable); if (V.length > 1 && !$('ms-graf').hidden) grafica(V, mejor(V)); }); ro.observe($('ms-curva'));
  $('ms-tj').onclick = async () => {
    $('ms-tj').disabled = true; $('ms-mal').hidden = true;
    try { const b = await tarjeta(); if (!b) return; if (urlT) URL.revokeObjectURL(urlT); arch = new File([b], 'mi-record-de-salto.png', { type: 'image/png' }); urlT = URL.createObjectURL(b); $('tj-img').src = $('tj-baja').href = urlT; $('tj-baja').download = arch.name; let k = false; try { k = !!navigator.canShare?.({ files: [arch] }); } catch { } $('tj-com').hidden = !k; $('tj-listo').hidden = false; }
    catch (e) { console.error(e); mal('No he podido crear la tarjeta. Vuelve a intentarlo.'); } finally { $('ms-tj').disabled = false; }
  };
  $('tj-com').onclick = () => navigator.share({ files: [arch], title: 'Mi récord de salto' }).catch(e => e.name !== 'AbortError' && mal('No se ha podido compartir. Usa Descargar.'));
  $('ms-exp').onclick = () => { const a = el('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'analizador-batida', v: 1, saltos: L }, null, 1)], { type: 'application/json' })); a.href = u; a.download = 'mis-saltos.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); };
  $('ms-imp').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('ms-mal').hidden = true;
    try { const j = JSON.parse(await f.text()), N = (Array.isArray(j) ? j : j.saltos).map(limpio).filter(Boolean); if (!N.length) throw 0; cargar(); const ya = new Set(L.map(s => s.id)), nue = N.filter(s => !ya.has(s.id) && ya.add(s.id)); L.push(...nue); orden(); if (L.length > MAX) L.splice(0, L.length - MAX); if (!escribir()) return mal('Este navegador no permite guardar los saltos.'); pintar(); mal(nue.length === 1 ? 'He recuperado 1 salto.' : `He recuperado ${nue.length} saltos.`, true); }
    catch { mal('Ese archivo no es una copia de «Mis saltos».'); }
  });
  $('ms-todo').onclick = () => { if (confirm('¿Borrar todos los saltos guardados? No se puede deshacer.')) { L = []; escribir(); ocultarAviso(); pintar(); } };
  addEventListener('storage', e => { if (e.key === CLAVE) { cargar(); pintar(); } });
}
function mal(t, bien) { $('ms-mal').textContent = t; $('ms-mal').hidden = false; $('ms-mal').style.color = bien ? 'var(--bien)' : 'var(--mal)'; }
