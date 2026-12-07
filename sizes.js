// Fase 3: tabella taglie. Il disegno è sempre memorizzato in taglia M e adattato alle altre.
// Misure PROVVISORIE in cm: sostituire con la tabella del produttore.
const COLUMNS = [
  ['hw', '½ torace'], ['waist', '½ vita'], ['hem', '½ fondo'], ['len', 'Lunghezza'], ['ya', 'Giromanica'], ['nw', '½ scollo'],
  ['bic', '½ bicipite'], ['short', 'Manica corta'], ['shortCuff', '½ polsino corto'], ['long', 'Manica lunga'], ['longCuff', '½ polso']
];
const DEFAULT_SIZES = Object.fromEntries(Object.entries({
  '8 anni': [18, 16, 17, 50, 18, 7, 12.5, 25, 10.5, 60, 6.5],
  '12 anni': [21, 19, 20, 58, 21, 7.8, 14.5, 29, 12.5, 70, 7.5],
  XS: [22, 18.5, 20.5, 64, 23, 8.5, 15.5, 32, 13.5, 78, 8],
  S: [24, 20, 22, 67, 24, 8.8, 16.5, 34, 14.5, 81, 8.5],
  M: [26, 21.5, 23.5, 70, 25, 9, 18, 36, 15.5, 84, 9],
  L: [28, 23.5, 25.5, 72, 26, 9.3, 19, 37.5, 16.5, 86, 9.5],
  XL: [30, 25.5, 27.5, 74, 27, 9.6, 20, 39, 17.5, 88, 10],
  XXL: [32, 27.5, 29.5, 76, 28, 9.9, 21, 40, 18.5, 89, 10.5]
}).map(([name, v]) => [name, Object.fromEntries(COLUMNS.map(([k], i) => [k, v[i]]))]));
const BASE = 'M';

const sizeTable = () => doc.sizes || DEFAULT_SIZES;
const currentSize = () => sizeTable()[doc.size] ? doc.size : BASE;

// porta le misure della taglia scelta nella sagoma
function useSize() {
  const s = sizeTable()[currentSize()];
  for (const k of ['hw', 'waist', 'hem', 'len', 'ya', 'nw', 'bic']) M[k] = s[k];
  M.sleeve = { short: { len: s.short, cuff: s.shortCuff }, long: { len: s.long, cuff: s.longCuff } };
}

function ratios(k, from, to) {
  if (!k.startsWith('sleeve')) return [to.hw / from.hw, to.len / from.len];
  return [to.bic / from.bic, to[doc.sleeve] / from[doc.sleeve]];
}
// copia di un elemento adattata: posizione sempre proporzionale, dimensione solo se non è "a misura fissa"
function scaled(s, sx, sy) {
  if (sx === 1 && sy === 1) return s;
  if (s.fixed) {
    const b = bounds(s.pts), dx = (b[0] + b[2] / 2) * (sx - 1), dy = (b[1] + b[3] / 2) * (sy - 1);
    return { ...s, pts: s.pts.map(p => ({ ...p, x: p.x + dx, y: p.y + dy })) };
  }
  const out = { ...s, pts: s.pts.map(p => ({ ...p, x: p.x * sx, y: p.y * sy })) };
  if (s.type) out.size = s.size * Math.min(sx, sy);
  else out.width = s.width * (sx + sy) / 2;
  return out;
}
const adapted = (s, k) => currentSize() === BASE ? s : scaled(s, ...ratios(k, sizeTable()[BASE], sizeTable()[currentSize()]));

function sizeProblem(s) {
  if (COLUMNS.some(([k]) => !(s[k] > 0 && s[k] < 200))) return 'Ogni misura deve essere un numero maggiore di zero.';
  if (s.nw >= s.hw) return 'Lo scollo deve essere più stretto del torace.';
  if (s.ya > s.len * .6) return 'Il giromanica è troppo profondo rispetto alla lunghezza.';
  if (s.short < s.ya + 3 || s.long <= s.short) return 'La manica corta deve superare il giromanica di almeno 3 cm, e la lunga la corta.';
  return '';
}

function setMeasure(name, key, value) {
  const next = JSON.parse(JSON.stringify(sizeTable()));
  next[name][key] = value;
  const problem = sizeProblem(next[name]);
  if (problem) { alert(problem); return fillTable(); }
  snapshot();
  // se cambia la M, il disegno segue le nuove misure
  if (name === BASE) for (const k of Object.keys(PANELS)) {
    const r = ratios(k, sizeTable()[BASE], next[BASE]);
    doc.shapes[k] = doc.shapes[k].map(s => scaled(s, ...r));
  }
  doc.sizes = next; sel = null; store(); sync(); fit();
}

function fillTable() {
  const table = document.getElementById('sizeGrid');
  table.innerHTML = '';
  const head = table.insertRow();
  for (const text of ['Taglia', ...COLUMNS.map(c => c[1])]) { const th = document.createElement('th'); th.textContent = text; head.append(th); }
  for (const [name, values] of Object.entries(sizeTable())) {
    const row = table.insertRow(); row.insertCell().textContent = name;
    for (const [key, label] of COLUMNS) {
      const input = document.createElement('input');
      input.type = 'number'; input.step = '0.5'; input.value = values[key]; input.setAttribute('aria-label', `${label} ${name}`);
      input.onchange = () => setMeasure(name, key, parseFloat(input.value));
      row.insertCell().append(input);
    }
  }
}

function syncSizes() {
  const select = document.getElementById('sizeSelect');
  select.innerHTML = '';
  for (const name of Object.keys(sizeTable())) select.add(new Option('Taglia ' + name, name));
  select.value = currentSize();
}

document.getElementById('backM').onclick = () => { doc.size = BASE; store(); sync(); fit(); };
document.getElementById('sizeSelect').onchange = e => {
  if (draft) commit();
  doc.size = e.target.value; sel = null; store(); sync(); fit();
};
document.getElementById('tableBtn').onclick = () => { fillTable(); document.getElementById('sizes').hidden = false; };
document.getElementById('closeSizes').onclick = () => document.getElementById('sizes').hidden = true;
document.getElementById('fixed').onchange = e => edit(s => s.fixed = e.target.checked);
