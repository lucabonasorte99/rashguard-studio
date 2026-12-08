// Copia tra pannelli e specchiatura (di tutto il pannello o del solo elemento selezionato).
function mirrorShape(s) {
  const out = { ...s, pts: s.pts.map(p => ({ ...p, x: -p.x })) };
  if (s.type) out.rot = -s.rot; // scritte e loghi si spostano ma non si leggono al contrario
  else out.flip = !s.flip;
  if (s.grad) out.grad = { ...s.grad, angle: 180 - s.grad.angle };
  return out;
}
const clone = s => JSON.parse(JSON.stringify(s));
const isSleeve = k => k.startsWith('sleeve');

// porta un elemento da un pannello all'altro, adattandolo se cambia la forma (corpo ↔ manica)
function moved(s, from, to, mirror) {
  let out = clone(s);
  if (isSleeve(from) !== isSleeve(to)) {
    const a = inSize(BASE, () => boxOf(from)), b = inSize(BASE, () => boxOf(to));
    out = scaled({ ...out, fixed: false }, b[2] / a[2], b[3] / a[3]);
    out.fixed = s.fixed;
  }
  return mirror ? mirrorShape(out) : out;
}

function openCopy() {
  if (draft) commit();
  $('copyWhat').textContent = sel ? 'Elemento selezionato' : `Tutto il pannello "${PANELS[panel]}"`;
  const box = $('copyTargets'); box.innerHTML = '';
  const usual = { front: 'back', back: 'front', sleeveR: 'sleeveL', sleeveL: 'sleeveR' }[panel];
  for (const [k, name] of Object.entries(PANELS)) {
    if (k === panel) continue;
    const label = el('label', null, box), check = el('input', null, label);
    check.type = 'checkbox'; check.value = k; check.checked = k === usual;
    label.append(name);
  }
  $('copyMirror').checked = isSleeve(panel);
  $('copyReplace').checked = false; $('copyFabric').checked = !sel;
  $('copyReplace').closest('label').hidden = $('copyFabric').closest('label').hidden = !!sel;
  $('copyBox').hidden = false;
}

$('copyDo').onclick = () => {
  const targets = [...$('copyTargets').querySelectorAll('input:checked')].map(i => i.value);
  if (!targets.length) return alert('Scegli almeno un pannello.');
  const source = sel ? [sel] : doc.shapes[panel], mirror = $('copyMirror').checked;
  const copies = targets.map(k => [k, source.map(s => moved(s, panel, k, mirror))]);
  snapshot();
  for (const [k, list] of copies) {
    doc.shapes[k] = !sel && $('copyReplace').checked ? list : doc.shapes[k].concat(list);
    if (!sel && $('copyFabric').checked) {
      doc.base[k] = doc.base[panel];
      doc.grad = doc.grad || {};
      const g = doc.grad[panel];
      if (g) doc.grad[k] = { ...clone(g), angle: mirror ? 180 - g.angle : g.angle };
      else delete doc.grad[k];
    }
  }
  store(); $('copyBox').hidden = true; refresh(true);
};

// specchia qui: l'elemento selezionato, oppure tutto il pannello
$('mirrorHere').onclick = () => {
  const index = sel ? doc.shapes[panel].indexOf(sel) : -1;
  snapshot();
  if (index >= 0) { sel = mirrorShape(doc.shapes[panel][index]); doc.shapes[panel][index] = sel; }
  else {
    doc.shapes[panel] = doc.shapes[panel].map(mirrorShape);
    if (doc.grad?.[panel]) doc.grad[panel].angle = 180 - doc.grad[panel].angle;
  }
  store(); $('copyBox').hidden = true; refresh(true);
};
$('copyBtn').onclick = openCopy;
$('closeCopy').onclick = () => $('copyBox').hidden = true;
