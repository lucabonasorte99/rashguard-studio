// Progetti con nome (IndexedDB: regge anche loghi grandi), schermata iniziale e duplicazione.
const projectDB = new Promise((ok, no) => {
  const r = indexedDB.open('rashguard-projects', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'name' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function projects(mode, action) {
  const db = await projectDB;
  return new Promise((ok, no) => {
    const t = db.transaction('p', mode), request = action(t.objectStore('p'));
    t.oncomplete = () => ok(request.result); t.onerror = t.onabort = () => no(t.error);
  });
}
const putProject = d => projects('readwrite', s => s.put({ name: d.name, date: Date.now(), data: JSON.stringify(d) }));
const hasContent = d => Object.values(d.shapes).some(l => l.length) || Object.values(d.base).some(c => c !== '#222326') || Object.keys(d.grad || {}).length;

// il progetto con nome si salva da solo ad ogni modifica (store() lo chiama)
let autosaveTimer = 0;
function autosaveProject() {
  if (!doc.name) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => putProject(doc).catch(() => {}), 700);
}

// un nome che non esiste ancora: "Nome", "Nome 2", "Nome 3"...
async function freeName(want) {
  const names = new Set((await projects('readonly', s => s.getAllKeys())));
  if (!names.has(want)) return want;
  for (let i = 2; ; i++) if (!names.has(`${want} ${i}`)) return `${want} ${i}`;
}

function openDoc(d) {
  if (!d.name) d.name = null;
  doc = d; sel = null; draft = null; history = []; future = [];
  store(); sync(); fit(); refresh(true);
  for (const id of ['projectsBox', 'homeBox']) $(id).hidden = true;
}

// salva il progetto attuale (anche senza nome: diventa una bozza) prima di cambiarlo
async function keepCurrent() {
  if (draft) commit();
  clearTimeout(autosaveTimer);
  if (!doc.name) {
    if (!hasContent(doc)) return;
    doc.name = await freeName('Bozza ' + new Date().toLocaleDateString('it-IT'));
    store();
  }
  await putProject(doc);
}

// anteprima del davanti di un progetto salvato
function thumbnail(d) {
  const saved = doc, c = document.createElement('canvas');
  try {
    doc = d;
    const b = boxOf('front'), s = 150 / b[2];
    c.width = 150; c.height = Math.ceil(b[3] * s);
    const t = c.getContext('2d');
    t.setTransform(s, 0, 0, s, -b[0] * s, -b[1] * s);
    t.save(); t.clip(outlinePath('front'));
    t.fillStyle = fabric(t, 'front'); t.fillRect(b[0], b[1], b[2], b[3]);
    d.shapes.front.forEach(sh => paint(t, adapted(sh, 'front')));
    t.restore();
  } finally { doc = saved; }
  return c;
}

async function showHome() {
  if (draft) commit();
  $('menu').hidden = true; $('projectsBox').hidden = true; $('homeBox').hidden = false;
  $('homeName').value = '';
  const box = $('homeList'); box.innerHTML = '';
  const all = (await projects('readonly', s => s.getAll())).sort((a, b) => b.date - a.date);
  const current = $('homeContinue');
  current.hidden = !(hasContent(doc) || doc.name);
  current.textContent = `Continua: ${doc.name || 'progetto senza nome'}`;
  if (!all.length) { el('p', null, box).textContent = 'Non hai ancora progetti salvati.'; return; }
  for (const item of all) {
    const d = JSON.parse(item.data), card = el('div', null, box);
    card.className = 'pcard';
    card.append(thumbnail(d));
    el('b', null, card).textContent = item.name;
    el('small', null, card).textContent = `${d.sleeve === 'long' ? 'Maniche lunghe' : 'Maniche corte'} · ${new Date(item.date).toLocaleDateString('it-IT')}`;
    const row = el('div', null, card);
    const add = (text, fn) => { const b = el('button', null, row); b.textContent = text; b.onclick = fn; return b; };
    add('Apri', async () => { await keepCurrent(); openDoc(d); }).className = 'on';
    add('Duplica', async () => {
      const copy = JSON.parse(item.data); copy.name = await freeName(item.name + ' copia');
      await putProject(copy); showHome();
    });
    add('Elimina', async () => {
      if (!confirm(`Eliminare il progetto "${item.name}"?`)) return;
      await projects('readwrite', s => s.delete(item.name));
      if (doc.name === item.name) { clearTimeout(autosaveTimer); doc.name = null; store(); }
      showHome();
    });
  }
}

async function newProject() {
  await keepCurrent();
  const d = fresh(); d.name = await freeName($('homeName').value.trim() || 'Nuovo progetto');
  await putProject(d); openDoc(d);
}

// duplica la rashguard aperta e apre la copia (es. per farne la versione a maniche lunghe)
async function duplicateCurrent() {
  await keepCurrent();
  const copy = JSON.parse(JSON.stringify(doc)); copy.name = await freeName(doc.name + ' copia');
  await putProject(copy); openDoc(copy); $('menu').hidden = true;
  $('copyNote').textContent = `Aperta la copia "${copy.name}". L'originale è salvato.`;
  $('copyNote').hidden = false; setTimeout(() => $('copyNote').hidden = true, 5000);
}

async function saveProject() {
  if (draft) commit();
  const name = $('projectName').value.trim();
  if (!name) return alert('Scrivi un nome per il progetto.');
  try {
    // stesso nome di un altro progetto: si chiede prima di sovrascriverlo
    if (name !== doc.name && await projects('readonly', s => s.get(name)) && !confirm(`"${name}" esiste già. Lo sostituisco?`)) return;
    doc.name = name; store();
    await putProject(doc);
    $('projectSaved').textContent = `Salvato: ${name}`;
  } catch (e) { alert('Non riesco a salvare qui. Usa "Esporta file" dal menu.'); }
}

$('projectsBtn').onclick = () => {
  $('projectName').value = doc.name || ''; $('projectSaved').textContent = '';
  $('projectsBox').hidden = false; $('menu').hidden = true;
};
$('projectSave').onclick = saveProject;
$('closeProjects').onclick = () => $('projectsBox').hidden = true;
$('homeBtn').onclick = async () => { await keepCurrent(); showHome(); };
$('duplicateBtn').onclick = duplicateCurrent;
$('homeNew').onclick = newProject;
$('homeName').onkeydown = e => { if (e.key === 'Enter') newProject(); };
$('homeContinue').onclick = () => $('homeBox').hidden = true;
$('homeOpenFile').onchange = e => { $('open').files = e.target.files; $('open').onchange({ target: $('open') }); $('homeBox').hidden = true; };
showHome();
