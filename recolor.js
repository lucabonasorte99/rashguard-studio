// Ricolora: cambia un colore in tutto il disegno. Più: colore dei loghi e ordine avanti/dietro.

// tutti i punti del progetto in cui è scritto un colore: [oggetto, chiave]
function colorSlots() {
  const out = [];
  for (const k of Object.keys(PANELS)) {
    out.push([doc.base, k]);
    doc.grad?.[k]?.stops.forEach((_, i) => out.push([doc.grad[k].stops, i]));
    for (const s of doc.shapes[k]) {
      if (s.type !== 'image') out.push([s, 'color']);
      s.grad?.stops.forEach((_, i) => out.push([s.grad.stops, i]));
    }
  }
  return out;
}

let chosenOld = null;
function replaceColor(old, value) {
  snapshot(); // dopo, perché snapshot può sostituire il documento
  colorSlots().filter(([o, key]) => o[key].toLowerCase() === old).forEach(([o, key]) => o[key] = value);
  chosenOld = value.toLowerCase(); sel = null; store(); refresh(true); recolorSelected(); recolorList();
}
// palette pronta: gli stessi colori della barra in alto, più uno a scelta
function paletteInto(box, pick) {
  for (const swatch of $('swatches').querySelectorAll('button')) {
    const b = swatch.cloneNode(); b.onclick = () => pick(swatch.style.background ? rgbHex(swatch.style.background) : $('color').value); box.append(b);
  }
  const custom = el('input', null, box);
  custom.type = 'color'; custom.value = $('color').value; custom.setAttribute('aria-label', 'Altro colore');
  custom.onchange = () => pick(custom.value);
}
const rgbHex = c => { const m = c.match(/\d+/g); return m ? '#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('') : c; };

function recolorList() {
  const count = {};
  for (const [o, key] of colorSlots()) { const c = o[key].toLowerCase(); count[c] = (count[c] || 0) + 1; }
  const colors = Object.keys(count).sort((a, b) => count[b] - count[a]);
  if (!colors.includes(chosenOld)) chosenOld = colors[0];
  const box = $('recolorList'); box.innerHTML = '';
  for (const old of colors) {
    const b = el('button', null, box);
    b.className = 'used' + (old === chosenOld ? ' on' : ''); b.style.background = old;
    b.title = count[old] === 1 ? '1 elemento' : count[old] + ' elementi';
    b.onclick = () => { chosenOld = old; recolorList(); };
  }
  const palette = $('recolorPalette'); palette.innerHTML = '';
  paletteInto(palette, value => replaceColor(chosenOld, value));
}
// per l'elemento selezionato: gli stessi colori della barra in alto, più uno a scelta
function recolorSelected() {
  $('recolorSel').hidden = !sel;
  const box = $('recolorSelColors'); box.innerHTML = '';
  if (!sel) return;
  paletteInto(box, value => { $('color').value = value; applyColor(value); $('recolorBox').hidden = true; });
}
$('recolorBtn').onclick = $('colorBtn').onclick = () => {
  if (draft) commit();
  recolorSelected(); recolorList(); $('recolorBox').hidden = false;
};
$('closeRecolor').onclick = () => $('recolorBox').hidden = true;

// un colore scelto in alto vale anche per il logo selezionato
function applyColor(c) {
  if (sel?.type === 'image') {
    $('logoTint').value = c;
    if ($('logoMode').value !== 'solid') $('logoMode').value = 'detail';
    return changeLogo();
  }
  edit(s => { s.color = c; delete s.grad; });
}

// un livello avanti (+1) o dietro (-1); una grafica pronta si muove tutta insieme
function moveLayer(step) {
  if (!sel) return;
  const index = doc.shapes[panel].indexOf(sel);
  snapshot();
  const all = groups(), flat = doc.shapes[panel], target = flat[index];
  const i = all.findIndex(g => g.includes(target)), j = i + step;
  if (j >= 0 && j < all.length) [all[i], all[j]] = [all[j], all[i]];
  doc.shapes[panel] = all.flat(); sel = target; store(); refresh(true);
}
$('layerUp').onclick = () => moveLayer(1);
$('layerDown').onclick = () => moveLayer(-1);
