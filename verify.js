// Verifica "ranked" IBJJF no-gi 2027, regola 8.1.16 (ibjjf.com/rule-changes-2027/no-gi-uniform, letta l'11/12/2026).
// Misura i colori della maglia sui pannelli, escludendo l'area di loghi e scritte (i loghi di squadra o marchio sono ammessi).
const BELTS = {
  white: ['Bianca', '#ffffff'], grey: ['Grigia', '#8c8c92'], yellow: ['Gialla', '#f2c200'], orange: ['Arancione', '#f26a00'],
  green: ['Verde', '#15803d'], blue: ['Blu', '#1d4ed8'], purple: ['Viola', '#6b21a8'], brown: ['Marrone', '#5a3822'], black: ['Nera', '#000000']
};
const RED = '#c8102e', MATCH = 34; // distanza colore (Lab) entro cui un pixel conta come quel colore

function toLab(r, g, b) {
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((R * .4124 + G * .3576 + B * .1805) / .95047), y = f(R * .2126 + G * .7152 + B * .0722), z = f((R * .0193 + G * .1192 + B * .9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const labOf = hex => toLab(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
const delta = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// percentuali di un pannello (senza l'area di loghi e scritte); px = area in unità comuni a tutti i pannelli
function measurePanel(k, belt) {
  const b = boxOf(k), scale = 4, c = document.createElement('canvas');
  c.width = Math.ceil(b[2] * scale); c.height = Math.ceil(b[3] * scale);
  const t = c.getContext('2d', { willReadFrequently: true });
  t.setTransform(scale, 0, 0, scale, -b[0] * scale, -b[1] * scale);
  t.save(); t.clip(outlinePath(k));
  t.fillStyle = fabric(t, k); t.fillRect(b[0], b[1], b[2], b[3]);
  doc.shapes[k].filter(s => !s.type).forEach(s => paint(t, adapted(s, k)));
  t.restore();
  const data = t.getImageData(0, 0, c.width, c.height).data;
  // loghi e scritte: la loro area non entra nel conteggio (né il loro colore né il tessuto sotto)
  const m = document.createElement('canvas'); m.width = c.width; m.height = c.height;
  const mt = m.getContext('2d', { willReadFrequently: true });
  mt.setTransform(scale, 0, 0, scale, -b[0] * scale, -b[1] * scale);
  doc.shapes[k].filter(s => s.type).forEach(s => paint(mt, adapted(s, k)));
  const logo = mt.getImageData(0, 0, c.width, c.height).data;
  const refs = { black: labOf('#000000'), white: labOf('#ffffff'), belt: labOf(BELTS[belt][1]), red: labOf(RED) };
  const n = { px: 0, black: 0, white: 0, belt: 0, red: 0, other: 0 };
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128 || logo[i + 3] > 20) continue;
    const lab = toLab(data[i], data[i + 1], data[i + 2]);
    let best = 'other', bd = MATCH;
    // il colore della cintura vince sui vicini (es. grigio medio vicino al nero)
    for (const name of belt === 'black' ? ['black', 'white', 'red'] : belt === 'white' ? ['white', 'black'] : ['belt', 'black', 'white']) {
      const d = delta(lab, refs[name]); if (d < bd) { bd = d; best = name; }
    }
    n.px++; n[best]++;
  }
  return n;
}

function measureShirt(belt) {
  const part = {}; for (const k of Object.keys(PANELS)) part[k] = measurePanel(k, belt);
  // le maniche si vedono per metà da davanti e per metà da dietro
  const mix = (list) => {
    const s = { px: 0, black: 0, white: 0, belt: 0, red: 0, other: 0 };
    for (const [k, w] of list) for (const key in s) s[key] += part[k][key] * w;
    for (const key in s) if (key !== 'px') s[key] = s.px ? s[key] / s.px * 100 : 0;
    return s;
  };
  return {
    front: mix([['front', 1], ['sleeveR', .5], ['sleeveL', .5]]),
    back: mix([['back', 1], ['sleeveR', .5], ['sleeveL', .5]]),
    all: mix(Object.keys(PANELS).map(k => [k, 1])),
    sleeves: ['sleeveR', 'sleeveL'].map(k => part[k].px ? part[k].red / part[k].px * 100 : 0)
  };
}

function rules(belt, m) {
  const pc = v => v.toFixed(0) + '%', out = [], LIMIT = 1; // anche l'1% di un altro colore fa fallire
  const views = [['Davanti', m.front], ['Dietro', m.back]];
  const line = (ok, text) => out.push({ ok, text });
  const other = Math.max(m.all.other, m.front.other, m.back.other);
  const noOther = (list, allowed) => line(other < LIMIT, `Nessun altro colore oltre a ${allowed} (altri colori: ${other.toFixed(1)}%, il limite è sotto l'1%)`);
  if (belt === 'white') {
    for (const [name, v] of views) line(v.white > 50, `${name}: bianco oltre il 50% (ora ${pc(v.white)})`);
    for (const [name, v] of views) line(v.black < 50, `${name}: nero sotto il 50% (ora ${pc(v.black)})`);
    noOther(0, 'bianco e nero');
  } else if (belt === 'black') {
    for (const [name, v] of views) line(v.black > 50, `${name}: nero oltre il 50% (ora ${pc(v.black)})`);
    line(m.all.red < 25, `Rosso solo in piccola area (ora ${pc(m.all.red)}; la regola non dà una percentuale)`);
    line(m.sleeves.every(r => r < 85), `Nessuna manica tutta rossa (maniche: ${m.sleeves.map(pc).join(' e ')} di rosso)`);
    noOther(0, "nero, bianco e un po' di rosso");
  } else if (m.all.belt >= 97) {
    line(true, `Maglia tutta del colore della cintura (${pc(m.all.belt)}): ammesso`);
  } else {
    for (const [name, v] of views) line(v.belt >= 10, `${name}: almeno 10% del colore della cintura (ora ${pc(v.belt)})`);
    noOther(0, 'nero, bianco e colore della cintura');
  }
  return out;
}

function showVerify() {
  const belt = $('verifyBelt').value; localStorage.setItem('rashguard-belt', belt);
  const m = measureShirt(belt), list = rules(belt, m), ok = list.every(r => r.ok);
  const head = $('verifyResult'); head.className = ok ? 'pass' : 'fail';
  head.textContent = ok ? '✓ In regola: ranked IBJJF 2027' : '✗ Non in regola per il ranked IBJJF 2027';
  const box = $('verifyLines'); box.innerHTML = '';
  for (const r of list) el('p', null, box).textContent = (r.ok ? '✓ ' : '✗ ') + r.text;
  const table = $('verifyTable'); table.innerHTML = '';
  const cols = belt === 'black' ? [['black', 'Nero'], ['white', 'Bianco'], ['red', 'Rosso'], ['other', 'Altri']]
    : belt === 'white' ? [['white', 'Bianco'], ['black', 'Nero'], ['other', 'Altri']]
    : [['black', 'Nero'], ['white', 'Bianco'], ['belt', 'Colore cintura'], ['other', 'Altri']];
  const row = (cells, tag = 'td') => { const r = el('tr', null, table); cells.forEach(t => el(tag, null, r).textContent = t); };
  row(['', ...cols.map(c => c[1])], 'th');
  for (const [name, v] of [['Davanti', m.front], ['Dietro', m.back], ['Totale', m.all]]) row([name, ...cols.map(c => (c[0] === 'other' ? v[c[0]].toFixed(1) : v[c[0]].toFixed(0)) + '%')]);
}

$('verifyBtn').onclick = () => {
  if (draft) commit();
  $('verifyBelt').value = localStorage.getItem('rashguard-belt') || 'white';
  $('menu').hidden = true; $('verifyBox').hidden = false; showVerify();
};
$('verifyBelt').onchange = showVerify;
$('closeVerify').onclick = () => $('verifyBox').hidden = true;
