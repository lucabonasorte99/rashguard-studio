// Se il dispositivo ha aperto una pagina vecchia con il codice nuovo, scarica la pagina aggiornata (una volta sola).
if (!document.getElementById('side') || !document.getElementById('kind')) {
  let done = false;
  try { done = sessionStorage.getItem('rs-update'); sessionStorage.setItem('rs-update', '1'); } catch (e) { done = true; }
  if (!done) location.replace(location.pathname + '?aggiorna=' + Date.now());
}
// Disegno vettoriale sui pannelli. Tutte le coordinate sono in cm.
const $ = id => document.getElementById(id);
const PANELS = { front: 'Davanti', back: 'Dietro', sleeveR: 'Manica destra', sleeveL: 'Manica sinistra' };
const TOOLS = { pen: 'Matita', brush: 'Pennellata', speed: 'Scia', stripes: 'Strisce', cut: 'Taglio 45°', fade: 'Dissolvenza', line: 'Linea', poly: 'Poligono', rect: 'Rettangolo', ellipse: 'Ellisse', select: 'Seleziona', erase: 'Gomma' };
const KEY = 'rashguard-studio-v1';
const ICONS = {
  cut: '<path d="M3 15l5-6h13l-5 6z"/>',
  fade: '<path d="M3 8h5M3 12h5M3 16h5M10 8h4M10 12h4M10 16h4M17 8h1M17 12h1M17 16h1M21 12h0"/>',
  brush: '<path d="M20 4l-9 9M11 13c-3-1-5 1-5 3s-1 3-3 4c4 1 10 0 8-7z"/>',
  stripes: '<path d="M3 17 15 5M7 20 21 6M4 11l6-6M14 20l6-6"/>',
  speed: '<path d="M3 7h14M6 12h15M3 17h11"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
  line: '<path d="M5 19L19 5"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/>',
  poly: '<path d="M12 3l9 7-4 11H7L3 10z"/>',
  rect: '<rect x="3" y="6" width="18" height="12"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="7"/>',
  select: '<path d="M5 3l14 8-6 2-3 6z"/>',
  erase: '<path d="M4 15l9-10 7 7-7 8H9zM9 10l7 7M13 20h8"/>'
};

const fresh = () => ({ version: 1, sleeve: 'short', base: { front: '#222326', back: '#222326', sleeveR: '#222326', sleeveL: '#222326' }, shapes: { front: [], back: [], sleeveR: [], sleeveL: [] } });
const valid = d => d && d.version === 1 && Object.keys(PANELS).every(k => d.shapes && Array.isArray(d.shapes[k]));
let doc = fresh();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (valid(s)) doc = s; } catch (e) {}

let panel = 'front', tool = 'pen', sel = null, draft = null, history = [], future = [];
const cv = $('c2'), cx = cv.getContext('2d');
const view = new View3D($('c3'));
let cam = { s: 8, x: 0, y: 0 };

// ---------- geometria vettoriale ----------
// Curve di Bézier tra i nodi (Catmull-Rom); i nodi "c" sono spigoli vivi.
function segments(pts, closed) {
  const n = pts.length, out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const g = k => closed ? pts[(k + n) % n] : pts[Math.max(0, Math.min(n - 1, k))];
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    out.push([p1,
      p1.c ? p1 : { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      p2.c ? p2 : { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2]);
  }
  return out;
}
const f = v => +v.toFixed(3);
function pathD(pts, closed) {
  if (pts.length < 2) return '';
  return `M${f(pts[0].x)} ${f(pts[0].y)}` + segments(pts, closed).map(([, a, b, p]) => `C${f(a.x)} ${f(a.y)} ${f(b.x)} ${f(b.y)} ${f(p.x)} ${f(p.y)}`).join('') + (closed ? 'Z' : '');
}
function sample(pts, closed, steps = 12) {
  const out = [];
  for (const [p0, p1, p2, p3] of segments(pts, closed))
    for (let i = 0; i < steps; i++) {
      const t = i / steps, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      const mix = k => w[0] * p0[k] + w[1] * p1[k] + w[2] * p2[k] + w[3] * p3[k];
      out.push({ x: mix('x'), y: mix('y'), p: lerp(p0.p ?? 1, p3.p ?? 1, t) });
    }
  if (!closed) out.push({ ...pts[pts.length - 1] });
  return out;
}
// riduce i punti a mano libera a pochi nodi
function simplify(p, tol) {
  if (p.length < 3) return p;
  const a = p[0], b = p[p.length - 1], dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy);
  let max = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = m ? Math.abs(dy * (p[i].x - a.x) - dx * (p[i].y - a.y)) / m : Math.hypot(p[i].x - a.x, p[i].y - a.y);
    if (d > max) { max = d; k = i; }
  }
  return max > tol ? simplify(p.slice(0, k + 1), tol).slice(0, -1).concat(simplify(p.slice(k), tol)) : [a, b];
}
const style = sh => {
  const closed = sh.closed;
  if (!closed && strokeKind(sh) === 'stripes') return strokeOutline(sh).map(l => ({ d: l.d, fill: l.color, color: l.color, stroke: null }));
  if (!closed && strokeKind(sh) !== 'plain') return { d: strokeOutline(sh), fill: sh.color, stroke: null };
  return { d: pathD(sh.pts, closed), fill: closed && sh.fill ? sh.color : null, stroke: closed && sh.fill ? null : sh.color, width: sh.width };
};
function paint(ctx, sh) {
  if (sh.hidden) return;
  if (sh.type) return paintObject(ctx, sh);
  if (sh.pts.length < 2) return;
  for (const s of [style(sh)].flat()) {
    const p = new Path2D(s.d);
    if (sh.grad) { const g = canvasGrad(ctx, sh.grad, bounds(sh.pts)); if (s.fill) s.fill = g; if (s.stroke) s.stroke = g; }
    if (sh.fade && !sh.closed) {
      const g = ctx.createLinearGradient(...fadeLine(sh));
      FADE.forEach(([at, alpha]) => g.addColorStop(at, (s.color || sh.color) + Math.round(alpha * 255).toString(16).padStart(2, '0')));
      if (s.fill) s.fill = g; if (s.stroke) s.stroke = g;
    }
    if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(p); }
    if (s.stroke) { ctx.strokeStyle = s.stroke; ctx.lineWidth = s.width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(p); }
  }
}

// ---------- pannelli ----------
const boxOf = k => {
  const o = outline(k.startsWith('sleeve') ? 'sleeve' : k, doc.sleeve);
  const xs = o.map(p => p[0]), ys = o.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
  return k.startsWith('sleeve') ? [x, 0, Math.max(...xs) - x, Math.max(...ys)] : [x, 0, Math.max(...xs) - x, M.len];
};
const outlinePath = k => {
  const p = new Path2D();
  outline(k.startsWith('sleeve') ? 'sleeve' : k, doc.sleeve).forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y));
  p.closePath(); return p;
};

const fabric = (ctx, k) => doc.grad?.[k] ? canvasGrad(ctx, doc.grad[k], boxOf(k)) : doc.base[k];
const texCanvas = {};
function texture(k) {
  const c = texCanvas[k] || (texCanvas[k] = document.createElement('canvas'));
  const b = boxOf(k);
  c.width = c.height = 2048;
  const t = c.getContext('2d');
  t.setTransform(2048 / b[2], 0, 0, 2048 / b[3], -b[0] * 2048 / b[2], -b[1] * 2048 / b[3]);
  t.fillStyle = fabric(t, k); t.fillRect(b[0], b[1], b[2], b[3]);
  doc.shapes[k].forEach(s => paint(t, adapted(s, k)));
  if (draft && k === panel) drafts().forEach(s => paint(t, s));
  stitches(t, k);
  view.setTexture(k, c);
  if (k === 'front') collarTexture();
}
// cuciture piatte sui bordi e doppia impuntura su fondo e polsi
function stitches(t, k) {
  const o = outlinePath(k), line = (path, w, color, dash = []) => { t.lineWidth = w; t.strokeStyle = color; t.setLineDash(dash); t.stroke(path); t.setLineDash([]); };
  line(o, .9, 'rgba(0,0,0,.35)');
  line(o, .45, 'rgba(150,150,155,.22)', [.18, .2]);
  const sl = k.startsWith('sleeve'), s = M.sleeve[doc.sleeve], y = sl ? s.len : M.len, w = sl ? s.cuff : bodyW(M.len);
  t.fillStyle = 'rgba(0,0,0,.22)'; t.fillRect(-w - 2, y - 2.6, 2 * w + 4, 2.6);
  for (const [dy, a] of [[2.6, .6], [2.25, .4]]) {
    const p = new Path2D(); p.moveTo(-w - 1, y - dy); p.lineTo(w + 1, y - dy);
    line(p, .22, `rgba(0,0,0,${a})`);
    line(p, .1, 'rgba(190,190,195,.35)', [.45, .2]);
  }
}
function collarTexture() {
  const c = texCanvas.collar || (texCanvas.collar = document.createElement('canvas'));
  c.width = 512; c.height = 64;
  const t = c.getContext('2d');
  t.fillStyle = doc.base.front; t.fillRect(0, 0, 512, 64);
  t.fillStyle = 'rgba(0,0,0,.28)';
  for (let x = 0; x < 512; x += 4) t.fillRect(x, 0, 1.6, 64);
  view.setTexture('collar', c);
}
function meshes() {
  view.setMeshes([
    { mesh: bodyMesh(true), key: 'front', box: boxOf('front') },
    { mesh: bodyMesh(false), key: 'back', box: boxOf('back') },
    { mesh: sleeveMesh(-1, doc.sleeve), key: 'sleeveR', box: boxOf('sleeveR') },
    { mesh: sleeveMesh(1, doc.sleeve), key: 'sleeveL', box: boxOf('sleeveL') },
    { mesh: collarMesh(), key: 'collar', box: [0, 0, 1, 1] }
  ]);
}

// ---------- disegno a schermo ----------
function render() {
  const d = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
  if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#3a3c42'; cx.fillRect(0, 0, cv.width, cv.height);
  cx.setTransform(cam.s * d, 0, 0, cam.s * d, cam.x * d, cam.y * d);
  const o = outlinePath(panel);
  cx.save(); cx.clip(o);
  cx.fillStyle = fabric(cx, panel); cx.fill(o);
  doc.shapes[panel].forEach(s => paint(cx, adapted(s, panel)));
  if (draft) drafts().forEach(s => paint(cx, s));
  cx.restore();
  cx.strokeStyle = '#fff'; cx.lineWidth = 1.2 / cam.s; cx.stroke(o);
  cx.setLineDash([6 / cam.s, 6 / cam.s]); cx.strokeStyle = 'rgba(255,255,255,.3)';
  const b = boxOf(panel); cx.beginPath(); cx.moveTo(0, b[1]); cx.lineTo(0, b[3]); cx.stroke(); cx.setLineDash([]);
  if (sel && sel.type) {
    const [w, h] = boxSize(sel);
    cx.save(); cx.translate(sel.pts[0].x, sel.pts[0].y); cx.rotate(sel.rot * Math.PI / 180);
    cx.strokeStyle = '#36c5ff'; cx.lineWidth = 1.5 / cam.s; cx.strokeRect(-w / 2, -h / 2, w, h); cx.restore();
  } else if (sel) {
    cx.strokeStyle = '#36c5ff'; cx.lineWidth = 1.5 / cam.s; cx.stroke(new Path2D(pathD(sel.pts, sel.closed)));
    for (const p of sel.pts) { cx.beginPath(); cx.arc(p.x, p.y, 6 / cam.s, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.stroke(); }
  }
  cx.setTransform(d, 0, 0, d, 0, 0); cx.fillStyle = '#ccc'; cx.font = '13px system-ui';
  cx.fillText(`${PANELS[panel]} · ${f(boxOf(panel)[2]).toFixed(0)} × ${boxOf(panel)[3].toFixed(0)} cm · taglia ${currentSize()} provvisoria${currentSize() === BASE ? '' : ' · solo anteprima: torna alla M per disegnare'}`, 10, 20);
}
let queued = false;
function refresh(all) {
  if (queued && !all) return;
  queued = true;
  const run = () => {
    // al primo avvio aspetta che tutti gli script siano caricati
    if (document.readyState === 'loading') return requestAnimationFrame(run);
    queued = false; render(); (all ? Object.keys(PANELS) : [panel]).forEach(texture); view.draw(); props(); layers();
  };
  requestAnimationFrame(run);
}
function fit() {
  const r = cv.getBoundingClientRect(), b = boxOf(panel);
  if (r.width < 40 || r.height < 70) return; // area di disegno nascosta
  cam.s = Math.min((r.width - 30) / b[2], (r.height - 60) / b[3]);
  cam.x = r.width / 2 - (b[0] + b[2] / 2) * cam.s;
  cam.y = r.height / 2 - (b[1] + b[3] / 2) * cam.s + 12;
}

// ---------- storia e salvataggio ----------
let warned = false;
const store = () => {
  if (typeof autosaveProject === 'function') autosaveProject();
  try { localStorage.setItem(KEY, JSON.stringify(doc)); }
  catch (e) { if (!warned) { warned = true; alert('Memoria del browser piena: il salvataggio automatico è fermo. Usa "Esporta file" dal menu.'); } }
};
function snapshot() { history.push(JSON.stringify(doc)); if (history.length > 40) history.shift(); future = []; }
function restore(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(doc)); doc = JSON.parse(from.pop()); sel = null; sync(); store();
}

// ---------- forme in corso ----------
const base = (pts, extra) => ({ pts, color: $('color').value, width: +$('width').value, closed: false, fill: $('fill').checked, taper: false, ...extra });
const brushed = () => ({ kind: $('kind').value, fade: $('fade').checked, seed: 1 + Math.floor(Math.random() * 1e6) });
const drafts = () => draft.pts.length < 2 ? [] : $('mirror').checked ? [draft, mirrorShape(draft)] : [draft];
function commit() {
  if (draft && draft.pts.length > 1) { snapshot(); doc.shapes[panel].push(...drafts()); store(); }
  draft = null; refresh();
}
function shapePoints(a, b) {
  const x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
  if (tool === 'line') return [{ ...a, c: 1 }, { ...b, c: 1 }];
  if (tool === 'rect') return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x, y, c: 1 }));
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
  return Array.from({ length: 8 }, (_, i) => ({ x: mx + rx * Math.cos(i * Math.PI / 4), y: my + ry * Math.sin(i * Math.PI / 4) }));
}
function distance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
function hit(p) {
  const list = doc.shapes[panel], tol = 10 / cam.s;
  const t = document.createElement('canvas').getContext('2d');
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    if (s.hidden) continue;
    if (s.type) { if (insideObject(s, p)) return s; continue; }
    if (s.closed && s.fill && t.isPointInPath(new Path2D(pathD(s.pts, true)), p.x, p.y)) return s;
    const q = sample(s.pts, s.closed);
    if (s.closed) q.push(q[0]);
    if (q.some((a, i) => distance(p, a, q[i + 1] || a) < tol + s.width / 2)) return s;
  }
  return null;
}

// ---------- puntatore: penna/dito disegnano, due dita spostano e zoomano ----------
const touches = new Map();
let penSeen = false, drag = null, activeId = null, penId = null;
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const world = e => {
  const [x, y] = local(e);
  const p = { x: (x - cam.x) / cam.s, y: (y - cam.y) / cam.s };
  if (e.pointerType === 'pen' && e.pressure) p.p = f(.35 + e.pressure * .9);
  return p;
};

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  // mentre la penna tocca lo schermo, il palmo e le dita vengono ignorati
  if (e.pointerType === 'pen') {
    penSeen = true; penId = e.pointerId;
    // un tocco del palmo arrivato prima non deve lasciare segni
    if (activeId !== null && touches.has(activeId)) { if (tool !== 'poly') draft = null; drag = null; activeId = null; }
    touches.clear();
  } else if (e.pointerType === 'touch' && penId !== null) return;
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, local(e));
    if (touches.size > 1) { if (tool !== 'poly') draft = null; drag = null; activeId = null; refresh(); return; }
    if (penSeen && !(tool === 'select' && hit(world(e)))) return; // con la penna, il dito sposta soltanto
  }
  if (e.button === 1 || currentSize() !== BASE) return;
  activeId = e.pointerId;
  const p = world(e);
  if (tool === 'pen') draft = base([p], { ...brushed(), raw: true });
  else if (tool === 'poly') {
    if (draft && draft.pts.length > 2 && Math.hypot(p.x - draft.pts[0].x, p.y - draft.pts[0].y) < 14 / cam.s) { draft.closed = true; commit(); }
    else if (draft) draft.pts.push({ ...p, c: 1 }); else draft = base([{ ...p, c: 1 }]);
  } else if (tool === 'erase') drag = { erase: true, saved: false };
  else if (tool === 'select') {
    const node = sel && sel.pts.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 14 / cam.s);
    if (sel && node >= 0) drag = { node, last: p, saved: false };
    else { sel = hit(p); drag = sel && { node: -1, last: p, saved: false }; if (sel) { $('color').value = sel.color; $('width').value = sel.width; $('fill').checked = sel.fill; if (!sel.type && !sel.closed) { $('kind').value = strokeKind(sel); $('fade').checked = !!sel.fade; } label(); } }
  } else drag = { start: p };
  if (drag?.erase) erase(p);
  refresh();
});
function erase(p) {
  const s = hit(p); if (!s) return;
  if (!drag.saved) { snapshot(); drag.saved = true; }
  doc.shapes[panel].splice(doc.shapes[panel].indexOf(s), 1); store();
}
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    const old = touches.get(e.pointerId), now = local(e);
    if (touches.size === 2) {
      const o = [...touches].find(([id]) => id !== e.pointerId)[1];
      const k = Math.hypot(now[0] - o[0], now[1] - o[1]) / (Math.hypot(old[0] - o[0], old[1] - o[1]) || 1);
      const mx = (now[0] + o[0]) / 2, my = (now[1] + o[1]) / 2;
      cam.x = mx - (mx - cam.x) * k + (now[0] - old[0]) / 2; cam.y = my - (my - cam.y) * k + (now[1] - old[1]) / 2; cam.s *= k;
    } else if (penSeen && activeId === null) { cam.x += now[0] - old[0]; cam.y += now[1] - old[1]; }
    touches.set(e.pointerId, now);
    if (activeId !== e.pointerId) { refresh(); return; }
  }
  if (e.pointerId !== activeId) return;
  const p = world(e);
  if (draft && tool === 'pen') draft.pts.push(p);
  else if (drag?.start) {
    draft = base(shapePoints(drag.start, p), { closed: tool !== 'line', ...(tool === 'line' ? { ...brushed(), seed: drag.seed || (drag.seed = 1 + Math.floor(Math.random() * 1e6)) } : {}) });
    if (tool === 'line' && (draft.kind !== 'plain' || draft.fade)) draft.pts = [drag.start, { x: (drag.start.x + p.x) / 2, y: (drag.start.y + p.y) / 2 }, p];
  } else if (drag?.erase) erase(p);
  else if (drag && sel) {
    if (!drag.saved && Math.hypot(p.x - drag.last.x, p.y - drag.last.y) * cam.s < 6) return;
    if (!drag.saved) {
      const i = doc.shapes[panel].indexOf(sel); snapshot(); sel = doc.shapes[panel][i]; drag.saved = true;
    }
    const dx = p.x - drag.last.x, dy = p.y - drag.last.y;
    (drag.node >= 0 ? [sel.pts[drag.node]] : sel.pts).forEach(q => { q.x += dx; q.y += dy; });
    drag.last = p;
  }
  refresh();
});
function up(e) {
  if (e.pointerId === penId) penId = null;
  touches.delete(e.pointerId);
  if (e.pointerId !== activeId) return;
  activeId = null;
  if (draft && tool !== 'poly') {
    if (draft.raw) { draft.pts = simplify(draft.pts, 1.5 / cam.s); delete draft.raw; }
    // linea a punta con tre nodi, forme chiuse e tratti
    commit();
  }
  if (drag?.saved) store();
  drag = null; refresh();
}
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const k = e.deltaY < 0 ? 1.15 : 1 / 1.15, [x, y] = local(e);
  cam.x = x - (x - cam.x) * k; cam.y = y - (y - cam.y) * k; cam.s *= k; refresh();
}, { passive: false });
cv.addEventListener('dblclick', () => { if (tool === 'poly' && draft) { draft.pts.pop(); commit(); } else { fit(); refresh(); } });

// ---------- comandi ----------
function buttons(box, entries, current, pick) {
  box.innerHTML = '';
  for (const [k, name] of Object.entries(entries)) {
    const b = document.createElement('button');
    if (ICONS[k]) b.innerHTML = `<svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg><span>${name}</span>`;
    else b.textContent = name;
    b.className = k === current ? 'on' : '';
    b.onclick = () => pick(k); box.append(b, ' ');
  }
}
function sync() {
  buttons($('panels'), PANELS, panel, k => { if (draft) commit(); panel = k; sel = null; sync(); fit(); });
  // "Pennellata" e "Scia" sono la matita con il tratto già impostato
  const shown = tool === 'line' && $('kind').value === 'stripes' ? 'stripes'
    : tool === 'pen' && TOOLS[$('kind').value] ? $('kind').value : tool;
  buttons($('tools'), TOOLS, shown, k => {
    if (k === 'fade') { $('fade').checked = !$('fade').checked; $('fade').onchange(); return sync(); }
    if (draft) commit();
    sel = null;
    if (k === 'brush' || k === 'speed' || k === 'cut') { $('kind').value = k; $('fade').checked = true; $('width').value = 5; tool = 'pen'; }
    else if (k === 'stripes') { $('kind').value = k; $('fade').checked = false; $('width').value = 12; tool = 'line'; }
    else { if (k === 'line' && $('kind').value === 'stripes') { $('kind').value = 'both'; $('width').value = 1.2; } if (k === 'pen') { $('kind').value = 'both'; $('fade').checked = false; $('width').value = 1.2; } tool = k; }
    label(); sync();
  });
  $('tools').querySelectorAll('button')[Object.keys(TOOLS).indexOf('fade')].className = $('fade').checked ? 'on' : '';
  $('sleeve').value = doc.sleeve; $('base').value = doc.base[panel];
  useSize(); syncSizes();
  $('backM').hidden = currentSize() === BASE;
  meshes(); refresh(true);
}
const label = () => $('wv').textContent = (+$('width').value).toFixed(1) + ' cm';
function edit(fn) {
  if (!sel) return;
  const i = doc.shapes[panel].indexOf(sel); snapshot(); sel = doc.shapes[panel][i]; fn(sel, doc.shapes[panel], i); store(); refresh();
}
$('width').oninput = label;
$('width').onchange = () => edit(s => s.width = +$('width').value);
$('color').onchange = () => applyColor($('color').value);
$('fill').onchange = () => edit(s => s.fill = $('fill').checked);
$('kind').onchange = () => !sel ? sync() : edit(s => { if (!s.closed && !s.type) { s.kind = $('kind').value; s.taper = false; s.seed = s.seed || 7; } });
$('fade').onchange = () => !sel ? sync() : edit(s => { if (!s.closed && !s.type) s.fade = $('fade').checked; });
for (const c of ['#c8102e', '#7a0a1b', '#ffffff', '#000000', '#222326', '#1d4ed8', '#6b21a8', '#5a3822', '#8a8d93', '#92400e', '#f2c200', '#15803d']) {
  const b = document.createElement('button');
  b.className = 'sw'; b.style.background = c; b.setAttribute('aria-label', 'Colore ' + c);
  b.onclick = () => { $('color').value = c; applyColor(c); };
  $('swatches').append(b, ' ');
}
$('allFabric').checked = localStorage.getItem('rashguard-all-fabric') === '1';
$('allFabric').onchange = () => { localStorage.setItem('rashguard-all-fabric', $('allFabric').checked ? '1' : '0'); if ($('allFabric').checked) $('base').onchange(); };
// con la spunta "Tutti i tessuti" il colore vale per davanti, dietro e maniche
$('base').onchange = () => {
  snapshot();
  for (const k of $('allFabric').checked ? Object.keys(PANELS) : [panel]) { doc.base[k] = $('base').value; delete doc.grad?.[k]; }
  store(); refresh(true);
};
$('del').onclick = () => { edit((s, l, i) => l.splice(i, 1)); sel = null; };
$('dup').onclick = () => edit((s, l) => { const c = JSON.parse(JSON.stringify(s)); c.pts.forEach(p => { p.x += 2; p.y += 2; }); l.push(c); sel = c; });
$('front').onclick = () => edit((s, l, i) => { l.splice(i, 1); l.push(s); });
$('sleeve').onchange = () => { snapshot(); doc.sleeve = $('sleeve').value; store(); sync(); fit(); };
$('undo').onclick = () => { draft = null; restore(history, future); };
$('redo').onclick = () => restore(future, history);

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('save').onclick = () => download((doc.name || 'rashguard').replace(/[\/:*?"<>|]/g, '-') + '.json', JSON.stringify(doc), 'application/json');
$('open').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!valid(d)) throw 0;
    snapshot(); doc = d; sel = null; store(); sync(); fit();
  } catch (err) { alert('Questo file non è un progetto Rashguard Studio.'); }
  e.target.value = '';
};
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toSVG(k, bleed = 0) {
  const b = boxOf(k), o = outline(k.startsWith('sleeve') ? 'sleeve' : k, doc.sleeve);
  const od = 'M' + o.map(p => `${f(p[0])} ${f(p[1])}`).join('L') + 'Z';
  const defs = [];
  const gradient = (g, box) => {
    const [x1, y1, x2, y2] = gradLine(box, g.angle), id = 'g' + defs.length;
    defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${g.stops.map((c, i) => `<stop offset="${i / (g.stops.length - 1)}" stop-color="${esc(c)}"/>`).join('')}</linearGradient>`);
    return `url(#${id})`;
  };
  const body = doc.shapes[k].map(s => adapted(s, k)).filter(s => !s.hidden && (s.type || s.pts.length > 1)).map(s => {
    if (s.type) {
      const [w, h] = boxSize(s), t = `transform="translate(${f(s.pts[0].x)} ${f(s.pts[0].y)}) rotate(${+s.rot})${s.flipX ? ' scale(-1 1)' : ''}"`;
      if (s.type === 'image') return `<image ${t} x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}" href="${esc(s.src)}"/>`;
      return `<text ${t} font-family="${esc(s.font)}" font-weight="bold" font-size="${+s.size}" text-anchor="middle" dominant-baseline="central" fill="${esc(s.color)}">${esc(s.text)}</text>`;
    }
    return [style(s)].flat().map(st => {
    if (s.grad) { const u = gradient(s.grad, bounds(s.pts)); if (st.fill) st.fill = u; if (st.stroke) st.stroke = u; }
    if (s.fade && !s.closed) {
      const [x1, y1, x2, y2] = fadeLine(s), id = 'g' + defs.length;
      defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}">${FADE.map(([at, a]) => `<stop offset="${at}" stop-color="${esc(st.color || s.color)}" stop-opacity="${a}"/>`).join('')}</linearGradient>`);
      if (st.fill) st.fill = `url(#${id})`; if (st.stroke) st.stroke = `url(#${id})`;
    }
    return `<path d="${st.d}" fill="${esc(st.fill || 'none')}"${st.stroke ? ` stroke="${esc(st.stroke)}" stroke-width="${+st.width}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`;
    }).join('\n');
  }).join('\n');
  const back = doc.grad?.[k] ? gradient(doc.grad[k], b) : esc(doc.base[k]);
  // per la stampa: disegno oltre il bordo e linea di taglio separata
  if (bleed) {
    const v = [b[0] - bleed, b[1] - bleed, b[2] + 2 * bleed, b[3] + 2 * bleed].map(f);
    const rect = `x="${v[0]}" y="${v[1]}" width="${v[2]}" height="${v[3]}"`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${v[2]}cm" height="${v[3]}cm" viewBox="${v.join(' ')}">
<defs>${defs.join('')}</defs>
<clipPath id="p"><rect ${rect}/></clipPath>
<g id="grafica" clip-path="url(#p)">
<rect ${rect} fill="${back}"/>
${body}
</g>
<path id="taglio" d="${od}" fill="none" stroke="#ff00ff" stroke-width="0.05"/>
</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${b[2]}cm" height="${b[3]}cm" viewBox="${b.join(' ')}">
<defs>${defs.join('')}</defs>
<clipPath id="p"><path d="${od}"/></clipPath>
<g clip-path="url(#p)">
<path d="${od}" fill="${back}"/>
${body}
</g>
</svg>`;
}
$('svg').onclick = () => download(`rashguard-${panel}-${currentSize()}.svg`, toSVG(panel), 'image/svg+xml');

for (const [name, ry, rx] of [['Davanti', 0, 0], ['Dietro', Math.PI, 0], ['Lato dx', Math.PI / 2, 0], ['Lato sx', -Math.PI / 2, 0], ['Assonometria', -.7, .42], ['Assonometria dietro', Math.PI - .7, .42]]) {
  const b = document.createElement('button'); b.textContent = name; b.onclick = () => view.setAngle(ry, rx); $('views').append(b);
}
const shot = document.createElement('button'); shot.textContent = 'Scarica foto'; shot.onclick = () => view.photo(); $('views').append(shot);
// scheda con le viste, come la galleria di un negozio
function sheet() {
  viewsCanvas().toBlob(blob => {
    const url = URL.createObjectURL(blob);
    $('sheet').querySelector('img').src = url;
    $('sheet').querySelector('a').href = url;
    $('sheet').hidden = false;
  });
}
function viewsCanvas() {
  const W = 900, H = 1125, shots = [['Fronte 3/4', -.6], ['Lato', -Math.PI / 2], ['Dietro', Math.PI], ['Dietro 3/4', Math.PI - .6], ['Fronte', 0], ['Altro lato', Math.PI / 2]];
  const c = document.createElement('canvas'); c.width = W * 3; c.height = H * 2;
  const g = c.getContext('2d'), zoom = doc.sleeve === 'short' ? 1.2 : 1;
  shots.forEach(([name, ry], i) => {
    const x = (i % 3) * W, y = Math.floor(i / 3) * H;
    const bg = g.createRadialGradient(x + W / 2, y + H * .4, 50, x + W / 2, y + H * .45, H * .75);
    bg.addColorStop(0, '#989899'); bg.addColorStop(1, '#4c4c4e');
    g.fillStyle = bg; g.fillRect(x, y, W, H);
    view.shot(g, ry, x, y, W, H, zoom);
    g.fillStyle = '#eee'; g.font = '600 30px system-ui'; g.fillText(name, x + 30, y + H - 30);
    g.strokeStyle = '#ddd'; g.lineWidth = 3; g.strokeRect(x, y, W, H);
  });
  view.draw();
  return c;
}
$('sheetBtn').onclick = sheet;
$('closeSheet').onclick = () => $('sheet').hidden = true;
addEventListener('keydown', e => {
  if (e.target.matches('input[type=text]')) return;
  if (e.ctrlKey && e.key === 'z') $('undo').click();
  else if (e.ctrlKey && e.key === 'y') $('redo').click();
  else if (e.key === 'Delete') $('del').click();
  else if (e.key === 'Enter' && draft) commit();
});
new ResizeObserver(() => { fit(); refresh(); }).observe($('draw'));
new ResizeObserver(() => view.draw()).observe($('view'));
label(); sync(); fit();
