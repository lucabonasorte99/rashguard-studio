// Modifica dei loghi: rimozione dello sfondo e colore. Il file originale resta sempre disponibile.
const LOGO_MAX = 2000;
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

function loadImage(src) {
  return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
}

// pixel: toglie lo sfondo (a partire dai bordi, o ovunque) e ricolora
function editPixels(data, w, h, o) {
  if (o.cut) {
    const corners = [0, w - 1, (h - 1) * w, h * w - 1].map(i => i * 4).filter(i => data[i + 3] > 10);
    if (corners.length) {
      const bg = [0, 1, 2].map(c => corners.map(i => data[i + c]).sort((a, b) => a - b)[Math.floor(corners.length / 2)]);
      const limit = o.tolerance * 4.4;
      const near = i => data[i * 4 + 3] <= 10 || Math.hypot(data[i * 4] - bg[0], data[i * 4 + 1] - bg[1], data[i * 4 + 2] - bg[2]) <= limit;
      if (o.inside) { for (let i = 0; i < w * h; i++) if (near(i)) data[i * 4 + 3] = 0; }
      else {
        const seen = new Uint8Array(w * h), stack = [];
        const push = i => { if (!seen[i] && near(i)) { seen[i] = 1; stack.push(i); } };
        for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
        for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
        while (stack.length) {
          const i = stack.pop(), x = i % w;
          data[i * 4 + 3] = 0;
          if (x > 0) push(i - 1);
          if (x < w - 1) push(i + 1);
          if (i >= w) push(i - w);
          if (i < w * (h - 1)) push(i + w);
        }
      }
    }
  }
  if (o.mode !== 'original') {
    const tint = rgb(o.tint), lum = i => (data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114) / 255;
    let top = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 10) top = Math.max(top, lum(i));
    for (let i = 0; i < data.length; i += 4) {
      if (o.mode === 'invert') { for (let c = 0; c < 3; c++) data[i + c] = 255 - data[i + c]; continue; }
      // "dettagli": le parti chiare prendono il colore, quelle scure restano più scure
      const light = o.mode === 'detail' && top > .25 ? Math.min(1, .18 + .82 * lum(i) / top) : 1;
      for (let c = 0; c < 3; c++) data[i + c] = tint[c] * light;
    }
  }
}

// SVG: resta vettoriale
function editSVG(src, o) {
  const comma = src.indexOf(','), raw = src.slice(comma + 1);
  const text = src.slice(0, comma).includes('base64') ? new TextDecoder().decode(Uint8Array.from(atob(raw), c => c.charCodeAt(0))) : decodeURIComponent(raw);
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml'), root = xml.documentElement;
  if (o.cut) {
    const box = (root.getAttribute('viewBox') || `0 0 ${parseFloat(root.getAttribute('width'))} ${parseFloat(root.getAttribute('height'))}`).trim().split(/[\s,]+/).map(Number);
    for (const rect of [...root.querySelectorAll('rect')]) {
      const size = (a, full) => { const v = rect.getAttribute(a) || '0'; return v.endsWith('%') ? parseFloat(v) / 100 * full : parseFloat(v); };
      if (size('width', box[2]) >= box[2] * .95 && size('height', box[3]) >= box[3] * .95) rect.remove();
    }
  }
  if (o.mode === 'solid' || o.mode === 'detail') {
    const paint = (el, name) => {
      const v = el.style?.[name] || el.getAttribute(name);
      if (v && v !== 'none') { el.setAttribute(name, o.tint); el.style?.removeProperty(name); }
    };
    root.querySelectorAll('style').forEach(s => s.remove());
    root.setAttribute('fill', o.tint);
    root.querySelectorAll('*').forEach(el => { paint(el, 'fill'); paint(el, 'stroke'); if (el.tagName === 'stop') el.setAttribute('stop-color', o.tint); });
  }
  if (o.mode === 'invert') root.setAttribute('style', (root.getAttribute('style') || '') + ';filter:invert(1)');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(xml));
}

async function processLogo(original, o) {
  if (!o.cut && o.mode === 'original') return original;
  if (original.startsWith('data:image/svg')) return editSVG(original, o);
  const im = await loadImage(original), k = Math.min(1, LOGO_MAX / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, c.width, c.height);
  const pixels = g.getImageData(0, 0, c.width, c.height);
  editPixels(pixels.data, c.width, c.height, o);
  g.putImageData(pixels, 0, 0);
  return c.toDataURL('image/png');
}

const logoOptions = () => ({
  cut: $('logoCut').checked, inside: $('logoInside').checked, tolerance: +$('logoTol').value,
  mode: $('logoMode').value, tint: $('logoTint').value
});
async function changeLogo() {
  if (!sel || sel.type !== 'image') return;
  const options = logoOptions();
  edit(s => { s.original = s.original || s.src; s.edit = options; });
  const target = sel, src = await processLogo(target.original, options);
  // se nel frattempo le opzioni sono cambiate, vale l'ultima
  if (target.edit !== options) return;
  target.src = src; store(); refresh(true);
}
function logoControls() {
  const o = sel.edit || { cut: false, inside: false, tolerance: 20, mode: 'original', tint: '#ffffff' };
  $('logoCut').checked = o.cut; $('logoInside').checked = o.inside; $('logoTol').value = o.tolerance;
  $('logoMode').value = o.mode; $('logoTint').value = o.tint;
}
for (const id of ['logoCut', 'logoInside', 'logoTol', 'logoMode']) document.getElementById(id).onchange = changeLogo;
document.getElementById('logoTint').onchange = () => applyColor($('logoTint').value);
