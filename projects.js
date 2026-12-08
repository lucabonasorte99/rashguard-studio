// Progetti con nome, salvati nell'app (IndexedDB: regge anche loghi grandi).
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

function openDoc(d) {
  snapshot(); doc = d; sel = null; draft = null; store(); sync(); fit();
  $('projectsBox').hidden = true;
}

async function projectList() {
  const box = $('projectList');
  const all = (await projects('readonly', s => s.getAll())).sort((a, b) => b.date - a.date);
  box.innerHTML = '';
  if (!all.length) el('p', null, box).textContent = 'Nessun progetto salvato.';
  for (const item of all) {
    const row = el('p', null, box);
    el('b', null, row).textContent = item.name;
    el('span', null, row).textContent = new Date(item.date).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
    const open = el('button', null, row), remove = el('button', null, row);
    open.textContent = 'Apri'; remove.textContent = 'Elimina';
    open.onclick = () => openDoc(JSON.parse(item.data));
    remove.onclick = async () => {
      if (!confirm(`Eliminare il progetto "${item.name}"?`)) return;
      await projects('readwrite', s => s.delete(item.name)); projectList();
    };
  }
}

async function saveProject() {
  if (draft) commit();
  const name = $('projectName').value.trim();
  if (!name) return alert('Scrivi un nome per il progetto.');
  try {
    // stesso nome di un altro progetto: si chiede prima di sovrascriverlo
    if (name !== doc.name && await projects('readonly', s => s.get(name)) && !confirm(`"${name}" esiste già. Lo sostituisco?`)) return;
    doc.name = name; store();
    await projects('readwrite', s => s.put({ name, date: Date.now(), data: JSON.stringify(doc) }));
    $('projectSaved').textContent = `Salvato: ${name}`;
    projectList();
  } catch (e) { alert('Non riesco a salvare qui. Usa "Esporta file" dal menu.'); }
}

$('projectsBtn').onclick = () => {
  $('projectName').value = doc.name || ''; $('projectSaved').textContent = '';
  $('projectsBox').hidden = false; $('menu').hidden = true;
  projectList();
};
$('projectSave').onclick = saveProject;
$('projectNew').onclick = () => {
  if (confirm('Iniziare un progetto vuoto? Salva prima quello attuale se ti serve.')) openDoc(fresh());
};
$('closeProjects').onclick = () => $('projectsBox').hidden = true;
