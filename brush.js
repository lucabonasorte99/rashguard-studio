// Tratti vettoriali a pennellata e con dissolvenza.
const strokeKind = sh => sh.kind || (sh.taper ? 'both' : 'plain');

function seeded(n) { let s = (n % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// profilo dello spessore lungo il tratto (t da 0 a 1)
const PROFILES = {
  plain: () => 1,
  both: t => Math.pow(Math.max(0, Math.sin(Math.PI * t)), .6),
  tail: t => Math.min(1, .55 + t * 5) * Math.pow(Math.max(0, 1 - t), .75),
  brush: t => Math.min(1, .7 + t * 4) * (t < .55 ? 1 : Math.pow(Math.max(0, (1 - t) / .45), .5))
};

// contorni pieni di un tratto: uno solo, oppure tanti filamenti per pennellata e scia
function strokeOutline(sh) {
  const kind = strokeKind(sh), s = sample(sh.pts, false, 24), len = [0];
  for (let i = 1; i < s.length; i++) len[i] = len[i - 1] + Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
  const total = len[len.length - 1] || 1;
  const normal = s.map((p, i) => {
    const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1;
    const side = sh.flip ? -1 : 1;
    return [-dy / m * side, dx / m * side];
  });
  // nastro da "from" a "to" (frazioni del tratto), spostato di "offset" cm dall'asse
  const ribbon = (offset, width, from, to, profile) => {
    const L = [], R = [];
    s.forEach((p, i) => {
      const t = len[i] / total;
      if (t < from || t > to) return;
      const u = (t - from) / (to - from || 1);
      const w = width / 2 * (p.p ?? 1) * profile(u);
      const o = offset * (p.p ?? 1), x = p.x + normal[i][0] * o, y = p.y + normal[i][1] * o;
      L.push(`${f(x + normal[i][0] * w)} ${f(y + normal[i][1] * w)}`);
      R.push(`${f(x - normal[i][0] * w)} ${f(y - normal[i][1] * w)}`);
    });
    return L.length > 1 ? 'M' + L.concat(R.reverse()).join('L') + 'Z' : '';
  };
  const r = seeded(sh.seed || 7), W = sh.width;
  if (kind === 'cut') {
    // spessore costante, estremità tagliate a 45° rispetto al tratto
    const w = W / 2, last = s.length - 1;
    const at = (i, side, along) => {
      const [nx, ny] = normal[i];
      along *= sh.flip ? -1 : 1;
      return `${f(s[i].x + nx * w * side + ny * w * along)} ${f(s[i].y + ny * w * side - nx * w * along)}`;
    };
    const L = [at(0, 1, 1)], R = [at(0, -1, -1)];
    for (let i = 1; i < last; i++) {
      if (len[i] > w) L.push(at(i, 1, 0));
      if (len[i] < total - w) R.push(at(i, -1, 0));
    }
    L.push(at(last, 1, 1)); R.push(at(last, -1, -1));
    return 'M' + L.concat(R.reverse()).join('L') + 'Z';
  }
  if (kind === 'brush') {
    // corpo pieno più setole che escono in coda
    let d = ribbon(0, W * .62, 0, .78 + r() * .08, PROFILES.brush);
    for (let i = 0; i < 16; i++) {
      const off = ((i + r() * .8) / 16 - .5) * W;
      d += ribbon(off, W * (.05 + r() * .13), r() * .07, .62 + r() * .38, PROFILES.brush);
    }
    return d;
  }
  if (kind === 'speed') {
    let d = ribbon(0, W * .4, 0, 1, PROFILES.tail);
    for (let i = 0; i < 8; i++) {
      const off = (i % 2 ? 1 : -1) * W * (.25 + r() * .8), from = r() * .35;
      d += ribbon(off, W * (.04 + r() * .2), from, Math.min(1, from + .35 + r() * .65), PROFILES.both);
    }
    return d;
  }
  if (kind === 'stripes') {
    // fascia di strisce parallele in tre toni: scure sotto, colore pieno, filetti chiari sopra
    const tip = u => Math.max(0, Math.min(1, u * 5, (1 - u) * 3));
    const band = (count, spread, min, max, shortest) => {
      let d = '';
      for (let i = 0; i < count; i++) {
        const off = ((i + r()) / count - .5) * W * spread, size = shortest + r() * (1 - shortest), from = r() * (1 - size);
        d += ribbon(off, W * (min + r() * (max - min)), from, from + size, tip);
      }
      return d;
    };
    return [
      { color: shade(sh.color, '#000000', .55), d: band(11, 1, .05, .17, .55) },
      { color: sh.color, d: band(12, .95, .025, .11, .4) },
      { color: shade(sh.color, '#ffffff', .18), d: band(9, 1.2, .006, .022, .3) }
    ];
  }
  return ribbon(0, W, 0, 1, PROFILES[kind]);
}

function shade(color, other, k) {
  const part = (c, i) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return '#' + [0, 1, 2].map(i => Math.round(part(color, i) * (1 - k) + part(other, i) * k).toString(16).padStart(2, '0')).join('');
}

// dissolvenza: piena all'inizio del tratto, trasparente alla fine
const FADE = [[0, 1], [.35, 1], [1, 0]];
function fadeLine(sh) {
  const a = sh.pts[0], b = sh.pts[sh.pts.length - 1];
  return [a.x, a.y, b.x === a.x && b.y === a.y ? a.x + 1 : b.x, b.y];
}
