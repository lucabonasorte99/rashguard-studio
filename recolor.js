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

function recolorList() {
  const count = {};
  for (const [o, key] of colorSlots()) { const c = o[key].toLowerCase(); count[c] = (count[c] || 0) + 1; }
  const box = $('recolorList'); box.innerHTML = '';
  for (const old of Object.keys(count).sort((a, b) => count[b] - count[a])) {
    const label = el('label', null, box), input = el('input', null, label);
    input.type = 'color'; input.value = old;
    label.append(count[old] === 1 ? '1 elemento' : count[old] + ' elementi');
    input.onchange = () => {
      snapshot(); // dopo, per non toccare la copia usata da "annulla"
      // gradienti condivisi tra più elementi: si leggono tutti prima di scrivere
      colorSlots().filter(([o, key]) => o[key].toLowerCase() === old).forEach(([o, key]) => o[key] = input.value);
      sel = null; store(); refresh(true); recolorList();
    };
  }
}
$('recolorBtn').onclick = () => { if (draft) commit(); recolorList(); $('recolorBox').hidden = false; };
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
