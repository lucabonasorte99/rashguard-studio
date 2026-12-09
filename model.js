// Sagome (in cm) e geometria 3D. Cartamodello PROVVISORIO taglia M: va sostituito con quello del produttore.
const M = {
  hw: 26,      // metà larghezza torace
  waist: 21.5,   // metà larghezza vita
  hem: 23.5,    // metà larghezza fondo
  len: 70,     // lunghezza corpo
  ya: 25,      // profondità giromanica
  nw: 9,       // metà scollo
  dropF: 8, dropB: 2.5,
  bic: 18,     // metà circonferenza bicipite
  neckS: 3,    // metà larghezza manica allo scollo
  sleeve: { short: { len: 36, cuff: 15.5 }, long: { len: 84, cuff: 9 } }
};
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

// metà larghezza del corpo all'altezza y
function bodyW(y) {
  if (y <= M.ya) { const t = y / M.ya; return lerp(M.nw, M.hw, t * .75 + t * t * .25); }
  const mid = M.len * .66;
  if (y <= mid) return lerp(M.hw, M.waist, smooth((y - M.ya) / (mid - M.ya)));
  return lerp(M.waist, M.hem, smooth((y - mid) / (M.len - mid)));
}
const neckTop = (x, front) => (front ? M.dropF : M.dropB) * Math.sqrt(Math.max(0, 1 - (x / M.nw) ** 2));

function outline(panel, sleeveType) {
  const p = [];
  if (panel === 'front' || panel === 'back') {
    const f = panel === 'front';
    for (let i = 0; i <= 20; i++) { const x = lerp(-M.nw, M.nw, i / 20); p.push([x, neckTop(x, f)]); }
    for (let i = 1; i <= 60; i++) { const y = M.len * i / 60; p.push([bodyW(y), y]); }
    for (let i = 60; i >= 1; i--) { const y = M.len * i / 60; p.push([-bodyW(y), y]); }
  } else {
    const s = M.sleeve[sleeveType];
    p.push([-M.neckS, 0], [M.neckS, 0], [M.bic, M.ya], [s.cuff, s.len], [-s.cuff, s.len], [-M.bic, M.ya]);
  }
  return p;
}

// punto 3D del corpo dalle coordinate del pannello
function bodyPoint(x, y, front) {
  const w = y <= M.ya ? M.hw : bodyW(y);
  const a = Math.max(-1, Math.min(1, x / w)) * Math.PI / 2;
  const A = w * .72;
  let B;
  if (y < M.ya) B = lerp(5.5, 12.5, Math.sin(Math.min(1, y / (M.ya * .8)) * Math.PI / 2));
  else B = lerp(12.5, 11, smooth((y - M.ya) / (M.len - M.ya)));
  const X = A * Math.sin(a), c = Math.pow(Math.max(0, Math.cos(a)), .6);
  const bump = (cx, cy, rx, ry) => Math.exp(-(((Math.abs(X) - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
  // pettorali davanti, scapole e solco della schiena dietro
  const relief = front ? 3.2 * bump(8, 21, 7, 7) - .5 * bump(0, 22, 2, 12) - .6 * bump(0, 45, 12, 10)
                       : 1.6 * bump(9, 19, 7, 9) - .9 * bump(0, 30, 2.5, 22);
  const Z = (B + relief) * c;
  return front ? [X, -y, Z] : [-X, -y, -Z];
}

// maglia triangolata: ogni vertice ha posizione 3D e coordinate (cm) sul pannello
function grid(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const r = fn(i / nu, j / nv); pos.push(...r.p); uv.push(...r.uv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { pos, uv, idx };
}

function bodyMesh(front) {
  return grid(48, 70, (u, v) => {
    const s = u * 2 - 1, t = neckTop(s * M.nw, front), y = lerp(t, M.len, v), x = s * bodyW(y);
    return { p: bodyPoint(x, y, front), uv: [x, y] };
  });
}

// side: +1 = manica a destra di chi guarda il davanti (sinistra di chi la indossa)
function sleeveMesh(side, type) {
  const s = M.sleeve[type], ang = 26 * Math.PI / 180, NECK = .12;
  const d = [side * Math.sin(ang), -Math.cos(ang), 0], n = [side * Math.cos(ang), Math.sin(ang), 0];
  const arm = [side * M.hw * .72, -M.ya, 0];
  const ring = (l, r, phi) => {
    // l = distanza lungo il braccio oltre l'ascella
    const R = r / Math.PI, k = R + R * Math.cos(phi);
    return [arm[0] + d[0] * l + n[0] * k, arm[1] + d[1] * l + n[1] * k, -side * R * Math.sin(phi)];
  };
  const seam = q => {
    const a = Math.abs(q), back = q * side > 0;
    if (a < NECK) {
      const f = bodyPoint(side * M.nw, 0, true), b = bodyPoint(-side * M.nw, 0, false);
      const t = (q * side / NECK + 1) / 2;
      return { p: [lerp(f[0], b[0], t), Math.sin(t * Math.PI) * .8, lerp(f[2], b[2], t)], uv: [q / NECK * M.neckS, 0] };
    }
    const t = (a - NECK) / (1 - NECK), y = t * M.ya;
    // bordo destro del davanti = +X; bordo del dietro già specchiato in bodyPoint
    const p = bodyPoint((back ? -side : side) * bodyW(y), y, !back);
    return { p, uv: [Math.sign(q) * lerp(M.neckS, M.bic, t), y] };
  };
  const SPLIT = .4;
  return grid(64, 50, (u, v) => {
    const q = u * 2 - 1, phi = q * Math.PI;
    if (v <= SPLIT) {
      const t = v / SPLIT, a = seam(q), b = ring(0, M.bic, phi), bulge = Math.sin(t * Math.PI) * 3.5 * Math.cos(phi / 2);
      return {
        p: [0, 1, 2].map(i => lerp(a.p[i], b[i], t) + n[i] * bulge),
        uv: [lerp(a.uv[0], q * M.bic, t), lerp(a.uv[1], M.ya, t)]
      };
    }
    const t = (v - SPLIT) / (1 - SPLIT), half = lerp(M.bic, s.cuff, t), y = lerp(M.ya, s.len, t);
    return { p: ring((s.len - M.ya) * t, half, phi), uv: [q * half, y] };
  });
}

// bordo a costina dello scollo: una fascia piatta che poggia sul tessuto lungo tutta l'apertura
function collarMesh() {
  let path = [], N = 40, edge = (x, front) => { // lo stesso bordo superiore della maglia del pannello
    const t = neckTop(x, front); return bodyPoint(x / M.nw * bodyW(t), t, front);
  };
  const bridge = (a, b) => { for (let i = 1; i < 8; i++) { const t = i / 8; path.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * .8, lerp(a[2], b[2], t)]); } };
  for (let i = 0; i <= N; i++) path.push(edge(lerp(-M.nw, M.nw, i / N), true));
  bridge(path[path.length - 1], edge(-M.nw, false));
  for (let i = 0; i <= N; i++) path.push(edge(lerp(-M.nw, M.nw, i / N), false));
  bridge(path[path.length - 1], path[0]);
  const n = path.length;
  // angoli arrotondati: media dei punti vicini
  for (let pass = 0; pass < 2; pass++) path = path.map((p, i) => [0, 1, 2].map(k => (path[(i + n - 1) % n][k] + 2 * p[k] + path[(i + 1) % n][k]) / 4));
  const c = [0, 1, 2].map(k => path.reduce((sum, p) => sum + p[k], 0) / n);
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return grid(n, 12, (u, v) => {
    const i = Math.round(u * n) % n, p = path[i], a = path[(i + n - 1) % n], b = path[(i + 1) % n];
    const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    // "fuori" = lontano dal centro dello scollo, lungo il tessuto; "sopra" = lontano dal corpo
    const r = unit([p[0] - c[0], p[1] - c[1], p[2] - c[2]]), dot = r[0] * t[0] + r[1] * t[1] + r[2] * t[2];
    const out = unit([r[0] - t[0] * dot, r[1] - t[1] * dot, r[2] - t[2] * dot]);
    let up = unit(cross(t, out)); if (up[0] * p[0] + up[1] * (p[1] + 35) * .2 + up[2] * p[2] < 0) up = up.map(x => -x);
    const q = v * Math.PI * 2, along = .4 + Math.cos(q) * .7, lift = .1 + Math.sin(q) * .3;
    return { p: [0, 1, 2].map(k => p[k] + out[k] * along + up[k] * lift), uv: [u, v] };
  });
}
