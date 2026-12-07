// Installazione come app (solo dal sito, non aprendo il file dal PC).
const installBtn = document.getElementById('installBtn');
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let offer = null;
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js');
  installBtn.hidden = !!installed;
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; installBtn.hidden = false; });
addEventListener('appinstalled', () => installBtn.hidden = true);
installBtn.onclick = async () => {
  if (offer) { offer.prompt(); await offer.userChoice; offer = null; return; }
  alert(/iPad|iPhone|Macintosh/.test(navigator.userAgent)
    ? 'In Safari tocca Condividi, poi "Aggiungi alla schermata Home".'
    : 'Apri il menu del browser (tre puntini) e scegli "Installa app" o "Aggiungi a schermata Home".');
};
