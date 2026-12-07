// Disegno e 3D: insieme sugli schermi larghi, uno alla volta in verticale o sul telefono.
const narrow = matchMedia('(max-width:900px), (orientation:portrait), (max-height:500px)');
const modeButtons = [...document.querySelectorAll('#modes button')];
let chosen = null;
function applyMode() {
  let mode = chosen || (narrow.matches ? 'draw' : 'split');
  if (mode === 'split' && narrow.matches) mode = 'draw';
  document.body.dataset.mode = mode;
  for (const b of modeButtons) {
    b.className = b.dataset.mode === mode ? 'on' : '';
    if (b.dataset.mode === 'split') b.hidden = narrow.matches;
  }
}
for (const b of modeButtons) b.onclick = () => { chosen = b.dataset.mode; applyMode(); };
narrow.addEventListener('change', applyMode);
applyMode();

// menu dei comandi meno usati
$('menuBtn').onclick = e => { e.stopPropagation(); $('menu').hidden = !$('menu').hidden; };
$('menu').addEventListener('click', e => { if (e.target.closest('button')) $('menu').hidden = true; });
$('open').addEventListener('change', () => $('menu').hidden = true);
addEventListener('pointerdown', e => { if (!e.target.closest('#menu, #menuBtn')) $('menu').hidden = true; }, true);
