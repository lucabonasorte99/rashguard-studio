// Fase 2: gradienti, grafiche pronte, scritte, loghi, livelli.

// ---------- gradienti ----------
const GRADIENTS = [
  ['Rosso fuoco', ['#ff2a3d', '#7a0a1b', '#121214']], ['Nero e rosso', ['#16171a', '#16171a', '#c8102e']],
  ['Brace', ['#ffd000', '#ff5a00', '#8a0010']], ['Oceano', ['#00c2ff', '#1d4ed8', '#0a0f3d']],
  ['Veleno', ['#d4ff00', '#15803d', '#04190d']], ['Viola notte', ['#e04bff', '#6b21a8', '#140524']],
  ['Acciaio', ['#e8eaee', '#868b94', '#2a2d33']], ['Oro', ['#fff1a8', '#d4a017', '#4a3200']],
  ['Cintura bianca', ['#ffffff', '#c9ccd1']], ['Cintura blu', ['#1d4ed8', '#0b1f66']],
  ['Cintura viola', ['#6b21a8', '#2e0b4a']], ['Cintura marrone', ['#92400e', '#3b1a06']],
  ['Cintura nera', ['#2b2c30', '#000000']], ['Tramonto', ['#ff7ab6', '#ff6a3d', '#3a1c71']]
];

// punti di un gradiente lineare che copre il rettangolo, con angolo in gradi
function gradLine(b, angle) {
  const a = angle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
  const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2, h = (Math.abs(dx) * b[2] + Math.abs(dy) * b[3]) / 2;
  return [cx - dx * h, cy - dy * h, cx + dx * h, cy + dy * h];
}
function canvasGrad(ctx, g, b) {
  const out = ctx.createLinearGradient(...gradLine(b, g.angle));
  g.stops.forEach((c, i) => out.addColorStop(i / (g.stops.length - 1), c));
  return out;
}
function bounds(pts) {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x || 1, Math.max(...ys) - y || 1];
}

// ---------- scritte e immagini: pts[0] è il centro ----------
const FONTS = ['Impact', 'Arial Black', 'Verdana', 'Georgia', 'Trebuchet MS', 'Courier New'];
const images = {};
function image(src) {
  if (!images[src]) { images[src] = new Image(); images[src].onload = () => refresh(true); images[src].src = src; }
  return images[src];
}
const measure = document.createElement('canvas').getContext('2d');
const fontOf = s => `bold 100px "${s.font}", sans-serif`;
function boxSize(s) {
  if (s.type === 'image') return [s.size, s.size * s.ratio];
  measure.font = fontOf(s);
  return [measure.measureText(s.text).width * s.size / 100, s.size];
}
function paintObject(ctx, s) {
  const [w, h] = boxSize(s);
  ctx.save(); ctx.translate(s.pts[0].x, s.pts[0].y); ctx.rotate(s.rot * Math.PI / 180);
  if (s.flipX) ctx.scale(-1, 1);
  if (s.type === 'image') { const im = image(s.src); if (im.complete && im.naturalWidth) ctx.drawImage(im, -w / 2, -h / 2, w, h); }
  else {
    ctx.scale(s.size / 100, s.size / 100);
    ctx.font = fontOf(s); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = s.color;
    ctx.fillText(s.text, 0, 4);
  }
  ctx.restore();
}
function insideObject(s, p) {
  const a = -s.rot * Math.PI / 180, dx = p.x - s.pts[0].x, dy = p.y - s.pts[0].y, [w, h] = boxSize(s);
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= h / 2;
}

// ---------- grafiche pronte: forme vettoriali modificabili ----------
function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const poly = (list, color) => ({ pts: list.map(([x, y]) => ({ x, y, c: 1 })), color, width: .1, closed: true, fill: true, taper: false });
const darker = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

const GRAPHICS = {
  'Strisce velocità': (b, c, r) => Array.from({ length: 26 }, () => {
    const x = b[0] + r() * b[2] * 1.2 - b[2] * .2, y = b[1] + b[3] * (.45 + r() * .55), len = 14 + r() * 30, k = .45;
    return { pts: [0, .5, 1].map(t => ({ x: x + len * t, y: y + len * k * (t - .5) })), color: darker(c, [1, 1, .65, .4][Math.floor(r() * 4)]), width: .4 + r() ** 2 * 4, closed: false, fill: false, kind: 'tail', fade: true };
  }),
  'Righe diagonali': (b, c) => Array.from({ length: 12 }, (_, i) => {
    const y = b[1] - b[2] * .6 + i * (b[3] + b[2] * .6) / 11;
    return poly([[b[0] - 2, y], [b[0] + b[2] + 2, y + b[2] * .6], [b[0] + b[2] + 2, y + b[2] * .6 + 3], [b[0] - 2, y + 3]], c);
  }),
  'Fiamme': (b, c, r) => [[1, .42], [.65, .3], [1.45, .17]].map(([shade, high]) => {
    const bottom = b[1] + b[3], list = [[b[0] - 2, bottom + 2]], n = 6;
    for (let i = 0; i <= n; i++) {
      const x = b[0] - 2 + (b[2] + 4) * i / n;
      list.push([x, bottom - b[3] * high * .3], [x + b[2] / n * (.3 + r() * .5), bottom - b[3] * high * (.6 + r() * .6)]);
    }
    list.push([b[0] + b[2] + 2, bottom + 2]);
    const s = poly(list, shade > 1 ? '#ffb000' : darker(c, shade));
    s.pts.forEach((p, i) => { if (i && i < s.pts.length - 1 && i % 2) delete p.c; });
    return s;
  }),
  'Schegge': (b, c, r) => Array.from({ length: 40 }, () => {
    const x = b[0] + r() * b[2], y = b[1] + r() * b[3], s = 2 + r() * 7;
    return poly([[x, y - s], [x + s * .35, y + s * .2], [x - s * .6, y + s * .7]], darker(c, [1, .7, .4][Math.floor(r() * 3)]));
  }),
  'Mimetico': (b, c, r) => Array.from({ length: 34 }, () => {
    const x = b[0] + r() * b[2], y = b[1] + r() * b[3], s = 3 + r() * 6;
    const list = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, d = s * (.45 + r()); return { x: x + d * Math.cos(a) * 1.4, y: y + d * Math.sin(a) }; });
    return { pts: list, color: darker(c, [.8, .5, .28][Math.floor(r() * 3)]), width: .1, closed: true, fill: true, taper: false };
  }),
  'Punti sfumati': (b, c) => {
    const out = [];
    for (let row = 0, y = b[1] + b[3] * .5; y < b[1] + b[3] + 2; row++, y += 2.6)
      for (let x = b[0] + (row % 2) * 1.3; x < b[0] + b[2] + 1; x += 2.6) {
        const d = 1.15 * (y - b[1] - b[3] * .5) / (b[3] * .5);
        if (d > .15) out.push({ pts: Array.from({ length: 8 }, (_, i) => ({ x: x + d * Math.cos(i * Math.PI / 4), y: y + d * Math.sin(i * Math.PI / 4) })), color: c, width: .1, closed: true, fill: true, taper: false });
      }
    return out;
  }
};

// ---------- interfaccia ----------
const targets = () => $('allPanels').checked ? Object.keys(PANELS) : [panel];

function applyGradient(stops) {
  const g = { stops, angle: +$('angle').value };
  if (sel && !sel.type && !$('allPanels').checked) edit(s => { s.grad = g; if (s.closed) s.fill = true; });
  else {
    snapshot(); doc.grad = doc.grad || {};
    for (const k of targets()) doc.grad[k] = { ...g };
    store(); refresh(true);
  }
  $('catalog').hidden = true;
}
function applyGraphic(name) {
  snapshot(); sel = null;
  const group = name + ' ' + Date.now().toString(36);
  targets().forEach((k, i) => {
    const list = GRAPHICS[name](boxOf(k), $('color').value, random(11 + i * 97 + Math.floor(Math.random() * 1000)));
    doc.shapes[k].push(...list.map(s => ({ ...s, group })));
  });
  store(); refresh(true); $('catalog').hidden = true;
}
for (const [name, stops] of GRADIENTS) {
  const b = document.createElement('button');
  b.className = 'card'; b.textContent = name; b.style.background = `linear-gradient(135deg,${stops.join(',')})`;
  b.onclick = () => applyGradient(stops); $('gradients').append(b);
}
for (const name of Object.keys(GRAPHICS)) {
  const b = document.createElement('button');
  b.className = 'card'; b.textContent = name; b.onclick = () => applyGraphic(name); $('graphics').append(b);
}
$('customGrad').onclick = () => applyGradient([$('g1').value, $('g2').value]);
$('noGrad').onclick = () => {
  if (sel && sel.grad) edit(s => delete s.grad);
  else { snapshot(); for (const k of targets()) delete doc.grad?.[k]; store(); refresh(true); }
  $('catalog').hidden = true;
};
$('catalogBtn').onclick = () => $('catalog').hidden = false;
$('closeCatalog').onclick = () => $('catalog').hidden = true;

function place(obj) {
  if (draft) commit();
  snapshot(); doc.shapes[panel].push(obj); sel = obj; tool = 'select'; store(); sync();
}
$('textBtn').onclick = () => place({ type: 'text', text: 'TEAM', font: 'Impact', size: 7, rot: 0, color: $('color').value, pts: [{ x: 0, y: panel.startsWith('sleeve') ? 18 : 28 }] });
$('logo').onchange = e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const im = new Image();
    im.onload = () => place({ type: 'image', src: reader.result, ratio: (im.naturalHeight / im.naturalWidth) || 1, size: 14, rot: 0, color: '#ffffff', pts: [{ x: 0, y: panel.startsWith('sleeve') ? 18 : 28 }] });
    im.onerror = () => alert('Immagine non leggibile. Usa SVG, PNG o JPG.');
    im.src = reader.result;
  };
  reader.readAsDataURL(file);
};

// barra delle proprietà di scritte e loghi
function props() {
  $('fixed').checked = !!sel?.fixed;
  const on = !!(sel && sel.type);
  $('propsBar').hidden = !on;
  if (!on) return;
  $('textProps').hidden = sel.type !== 'text';
  $('logoProps').hidden = sel.type !== 'image';
  if (sel.type === 'image' && !$('logoProps').contains(document.activeElement)) logoControls();
  if (document.activeElement !== $('txt')) $('txt').value = sel.text || '';
  $('font').value = sel.font || FONTS[0];
  $('size').value = sel.size; $('rot').value = sel.rot;
  $('sizeValue').textContent = sel.type === 'image' ? `${boxSize(sel)[0].toFixed(1)} × ${boxSize(sel)[1].toFixed(1)} cm` : `lettere ${(+sel.size).toFixed(1)} cm`;
}
for (const name of FONTS) $('font').add(new Option(name, name));
$('txt').onchange = () => edit(s => s.text = $('txt').value);
$('font').onchange = () => edit(s => s.font = $('font').value);
$('size').onchange = () => edit(s => s.size = +$('size').value);
$('rot').onchange = () => edit(s => s.rot = +$('rot').value);
$('center').onclick = () => edit(s => s.pts[0].x = 0);
$('flipX').onclick = () => edit(s => s.flipX = !s.flipX);

// livelli: il primo in lista è quello sopra; ogni grafica pronta è un livello solo
function groups() {
  const out = [];
  for (const s of doc.shapes[panel]) {
    const last = out[out.length - 1];
    if (last && s.group && last[0].group === s.group) last.push(s); else out.push([s]);
  }
  return out;
}
function layers() {
  if ($('layersPanel').hidden) return;
  const box = $('layerList'); box.innerHTML = '';
  const all = groups();
  const change = fn => { snapshot(); const g = groups(); fn(g); doc.shapes[panel] = g.flat(); sel = null; store(); refresh(); };
  for (let i = all.length - 1; i >= 0; i--) {
    const s = all[i][0], row = document.createElement('div');
    const name = s.group ? s.group.replace(/ \S+$/, '') : s.type === 'text' ? `Scritta "${s.text}"` : s.type === 'image' ? 'Logo' : s.closed ? 'Forma' : 'Tratto';
    const mk = (text, title, fn) => { const b = document.createElement('button'); b.textContent = text; b.title = title; b.onclick = fn; row.append(b); return b; };
    mk(name, 'Seleziona', () => { tool = 'select'; sync(); sel = doc.shapes[panel][all.slice(0, i).flat().length]; refresh(); }).className = 'name';
    mk(s.hidden ? '○' : '●', 'Mostra o nascondi', () => change(g => g[i].forEach(x => x.hidden = !x.hidden)));
    mk('▲', 'Porta su', () => { if (i < all.length - 1) change(g => [g[i], g[i + 1]] = [g[i + 1], g[i]]); });
    mk('▼', 'Porta giù', () => { if (i > 0) change(g => [g[i], g[i - 1]] = [g[i - 1], g[i]]); });
    mk('✕', 'Elimina', () => change(g => g.splice(i, 1)));
    box.append(row);
  }
  if (!all.length) box.textContent = 'Nessun elemento su questo pannello.';
}
$('layersBtn').onclick = () => { $('layersPanel').hidden = !$('layersPanel').hidden; layers(); };
