// Fase 4: scheda tecnica (stampabile in PDF) e file di stampa in ZIP.
const info = () => doc.info || (doc.info = { name: '', client: '', notes: 'Tessuto: 85% poliestere, 15% elastan. Stampa sublimatica. Cuciture piatte.', qty: {} });
const slug = t => t.normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'rashguard';

// esegue fn con la sagoma di un'altra taglia, poi ripristina
function inSize(name, fn) {
  const old = doc.size;
  doc.size = name; useSize();
  try { return fn(); } finally { doc.size = old; useSize(); }
}
const ordered = () => Object.keys(sizeTable()).filter(n => info().qty[n] > 0);

function cmyk(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const k = 1 - Math.max(r, g, b);
  return [...[r, g, b].map(v => k === 1 ? 0 : (1 - v - k) / (1 - k)), k].map(v => Math.round(v * 100)).join(' / ');
}
function colours() {
  const set = new Set();
  for (const k of Object.keys(PANELS)) {
    (doc.grad?.[k]?.stops || [doc.base[k]]).forEach(c => set.add(c.toLowerCase()));
    for (const s of doc.shapes[k]) {
      if (s.hidden || s.type === 'image') continue;
      (s.grad?.stops || [s.color]).forEach(c => set.add(c.toLowerCase()));
    }
  }
  return [...set].filter(c => /^#[0-9a-f]{6}$/.test(c));
}
// scritte e loghi della taglia M, con posizione e controllo qualità
function placements() {
  const rows = [];
  for (const [k, panelName] of Object.entries(PANELS)) for (const s of doc.shapes[k]) {
    if (!s.type || s.hidden) continue;
    const [w, h] = boxSize(s), x = s.pts[0].x;
    let note = s.fixed ? 'misura fissa. ' : 'scala con la taglia. ';
    if (s.type === 'text') note += `Carattere ${s.font}, colore ${s.color}: convertire in tracciati.`;
    else if (!s.src.startsWith('data:image/svg')) {
      const dpi = Math.round(image(s.src).naturalWidth / (w / 2.54));
      note += dpi < 150 ? `ATTENZIONE: solo ${dpi} dpi, serve un file più grande o in SVG.` : `${dpi} dpi.`;
    } else note += 'File SVG.';
    rows.push([panelName, s.type === 'text' ? `"${s.text}"` : 'Logo', `${w.toFixed(1)} × ${h.toFixed(1)}`,
      Math.abs(x) < .3 ? 'centrato' : `${Math.abs(x).toFixed(1)} a ${x > 0 ? 'destra' : 'sinistra'}`, s.pts[0].y.toFixed(1), `${s.rot}°`, note]);
  }
  return rows;
}

function el(tag, text, parent) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
}
function table(parent, head, rows) {
  const t = el('table', null, parent);
  const tr = el('tr', null, t); head.forEach(h => el('th', h, tr));
  rows.forEach(r => { const row = el('tr', null, t); r.forEach(c => el('td', c, row)); });
}

function buildSheet() {
  const page = $('techPage'); page.innerHTML = '';
  const i = info();
  el('h1', i.name || 'Rashguard', page);
  el('p', [i.client && 'Cliente: ' + i.client, doc.sleeve === 'short' ? 'Maniche corte' : 'Maniche lunghe', 'Data: ' + new Date().toLocaleDateString('it-IT')].filter(Boolean).join(' · '), page);
  el('p', 'BOZZA: sagome e misure provvisorie. Da verificare sul cartamodello del produttore e con un campione stampato.', page).className = 'warn';

  inSize(BASE, () => {
    Object.keys(PANELS).forEach(texture);
    el('h2', 'Viste', page);
    el('img', null, page).src = viewsCanvas().toDataURL('image/jpeg', .9);
    Object.keys(PANELS).forEach(texture);
    el('h2', 'Pannelli in taglia M (cm)', page);
    const flats = el('div', null, page); flats.className = 'flats';
    for (const [k, name] of Object.entries(PANELS)) {
      const fig = el('figure', null, flats), b = boxOf(k);
      el('img', null, fig).src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(toSVG(k));
      el('figcaption', `${name}: ${b[2].toFixed(1)} × ${b[3].toFixed(1)} cm`, fig);
    }
    el('h2', 'Scritte e loghi (taglia M)', page);
    const rows = placements();
    if (rows.length) table(page, ['Pannello', 'Elemento', 'Misura cm', 'Dal centro cm', 'Dall\'alto cm', 'Rotazione', 'Note'], rows);
    else el('p', 'Nessuna scritta e nessun logo.', page);
  });
  view.draw();

  el('h2', 'Colori', page);
  const list = el('div', null, page); list.className = 'colours';
  for (const c of colours()) {
    const item = el('div', null, list);
    el('span', null, item).style.background = c;
    el('b', c.toUpperCase(), item);
    el('small', 'CMYK ' + cmyk(c), item);
  }
  el('p', 'CMYK indicativo, calcolato senza profilo colore: confermare con la cartella colori del produttore.', page);

  el('h2', 'Ordine', page);
  const names = ordered();
  if (names.length) table(page, ['Taglia', ...names, 'Totale'], [['Pezzi', ...names.map(n => i.qty[n]), names.reduce((a, n) => a + i.qty[n], 0)]]);
  else el('p', 'Quantità non indicate.', page);
  el('h2', 'Tabella taglie (cm)', page);
  table(page, ['Taglia', ...COLUMNS.map(c => c[1])], Object.entries(sizeTable()).map(([n, v]) => [n, ...COLUMNS.map(([k]) => v[k])]));
  el('h2', 'Note di produzione', page);
  el('p', i.notes, page).style.whiteSpace = 'pre-wrap';
}

// ---------- ZIP senza compressione ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = d => { let c = -1; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(files) {
  const parts = [], central = [], enc = new TextEncoder();
  let offset = 0;
  const record = fields => {
    const out = [];
    for (const [value, bytes] of fields) for (let i = 0; i < bytes; i++) out.push((value >>> (8 * i)) & 255);
    return new Uint8Array(out);
  };
  for (const [path, text] of files) {
    const name = enc.encode(path), data = enc.encode(text);
    const common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = record([[0x04034b50, 4], ...common]);
    central.push(record([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), name);
    parts.push(local, name, data);
    offset += local.length + name.length + data.length;
  }
  const size = central.reduce((a, c) => a + c.length, 0);
  const end = record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
const BLEED = 1.5;
function printFiles() {
  const names = ordered().length ? ordered() : Object.keys(sizeTable());
  const files = [];
  for (const size of names) inSize(size, () => {
    for (const [k, panelName] of Object.entries(PANELS)) files.push([`${slug(size)}/${slug(panelName)}-${slug(size)}.svg`, toSVG(k, BLEED)]);
  });
  files.push(['LEGGIMI.txt', [
    'File di stampa: un SVG per pannello e per taglia, in scala 1:1 (cm).',
    `Abbondanza: ${BLEED} cm oltre la linea di taglio.`,
    'La linea magenta è il livello "taglio": nasconderla prima di stampare.',
    'Le scritte sono ancora testo: convertirle in tracciati con il carattere indicato nella scheda tecnica.',
    'BOZZA: verificare sagome e misure sul cartamodello del produttore.'
  ].join('\r\n')]);
  return files;
}

// ---------- interfaccia ----------
function fillOrder() {
  const i = info();
  $('pName').value = i.name; $('pClient').value = i.client; $('pNotes').value = i.notes;
  const box = $('qty'); box.innerHTML = '';
  for (const n of Object.keys(sizeTable())) {
    const label = el('label', n, box), input = el('input', null, label);
    input.type = 'number'; input.min = 0; input.value = i.qty[n] || '';
    input.onchange = () => { i.qty[n] = Math.max(0, parseInt(input.value, 10) || 0); store(); };
  }
}
for (const [id, key] of [['pName', 'name'], ['pClient', 'client'], ['pNotes', 'notes']]) $(id).onchange = () => { info()[key] = $(id).value; store(); };
$('produceBtn').onclick = () => { if (draft) commit(); fillOrder(); $('produce').hidden = false; };
$('closeProduce').onclick = () => $('produce').hidden = true;
$('techBtn').onclick = () => { buildSheet(); $('produce').hidden = true; $('tech').hidden = false; };
$('closeTech').onclick = () => $('tech').hidden = true;
$('printTech').onclick = () => print();
$('zipBtn').onclick = () => download(`${slug(info().name || 'rashguard')}-stampa.zip`, zip(printFiles()), 'application/zip');
