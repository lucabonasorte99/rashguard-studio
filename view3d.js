// Vista 3D in WebGL, senza librerie (funziona anche senza internet).
function View3D(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, `
    attribute vec3 p,n; attribute vec2 t; uniform float ry,rx,asp,zoom,oy; varying vec2 vt; varying vec3 vn,vp;
    vec3 rot(vec3 v){ float c=cos(ry),s=sin(ry); v=vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);
      c=cos(rx); s=sin(rx); return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z); }
    void main(){ vec3 q=rot(p+vec3(0.,35.-oy,0.)); vn=n; vt=t; vp=p;
      float k=zoom/50.*min(1.,asp*1.05);
      float persp=1.-q.z/320.;
      gl_Position=vec4(q.x*k/asp,q.y*k+.06*persp,-q.z/200.,persp); }`));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `
    precision highp float; varying vec2 vt; varying vec3 vn,vp; uniform sampler2D tex; uniform float ry,rx;
    vec3 rot(vec3 v){ float c=cos(ry),s=sin(ry); v=vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);
      c=cos(rx); s=sin(rx); return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z); }
    float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float spot(vec3 p,vec3 c,float r){ vec3 d=(p-c)/r; return exp(-dot(d,d)); }
    // pieghe del tessuto (altezza in cm): dipendono dalla posizione, quindi continue sulle cuciture
    float folds(vec3 p){
      vec3 m=vec3(abs(p.x),p.y,p.z);
      float under=spot(m,vec3(18.,-27.,0.),10.), waist=spot(vec3(0.,p.y,0.),vec3(0.,-52.,0.),11.), elbow=spot(m,vec3(33.,-44.,0.),8.);
      float h=(noise(p*vec3(.13,.2,.13))-.5)*.55;
      h+=under*(noise(vec3((m.x*.7+m.y)*.55,(m.x-m.y)*.13,p.z*.15))-.5)*1.9;
      h+=waist*(noise(vec3(p.x*.1,p.y*.36+p.x*.07,p.z*.1))-.5)*1.2;
      h+=elbow*(noise(vec3(m.x*.2,m.y*.65,p.z*.2))-.5)*1.4;
      return h; }
    void main(){
      vec3 n=normalize(vn); if(!gl_FrontFacing) n=-n;
      float e=.35, h=folds(vp);
      vec3 g=vec3(folds(vp+vec3(e,0,0))-h,folds(vp+vec3(0,e,0))-h,folds(vp+vec3(0,0,e))-h)/e;
      n=normalize(n-(g-dot(g,n)*n)*1.25);
      vec3 N=rot(n), V=vec3(0.,0.,1.);
      vec3 base=pow(texture2D(tex,vt).rgb,vec3(2.2));
      base*=.94+.12*noise(vp*7.);
      vec3 K=normalize(vec3(-.55,.55,.65)), F=normalize(vec3(.8,.1,.5)), R=normalize(vec3(.35,.5,-.8));
      float key=max(0.,(dot(N,K)+.2)/1.2), fill=max(0.,dot(N,F));
      float edge=pow(1.-max(0.,N.z),3.);
      vec3 m=vec3(abs(vp.x),vp.y,vp.z);
      float ao=1.-.45*spot(m,vec3(19.,-26.,0.),6.)-.12*clamp((-vp.y-55.)/20.,0.,1.);
      ao*=1.+h*.12;
      vec3 col=base*(.22+.14*N.y+1.5*key+.4*fill)*ao;
      vec3 H=normalize(K+V);
      col+=(vec3(.045)+base*.2)*pow(max(0.,dot(N,H)),14.)*ao;
      col+=(vec3(.018)+base*.55)*edge*(.5+1.5*max(0.,dot(N,R)));
      if(!gl_FrontFacing) col=base*.12;
      col=col/(1.+col*.18)*1.12;
      gl_FragColor=vec4(pow(col,vec3(1./2.2)),1.); }`));
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.enable(gl.DEPTH_TEST);

  let parts = [], ry = -.35, rx = .12, zoom = 1, oy = 0;
  const textures = {};
  const buf = (data, T, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, new T(data), gl.STATIC_DRAW); return b; };

  function normals(m) {
    const n = new Array(m.pos.length).fill(0), P = i => m.pos.slice(i * 3, i * 3 + 3);
    for (let k = 0; k < m.idx.length; k += 3) {
      const [a, b, c] = m.idx.slice(k, k + 3), A = P(a), B = P(b), C = P(c);
      const u = [0, 1, 2].map(i => B[i] - A[i]), v = [0, 1, 2].map(i => C[i] - A[i]);
      const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const i of [a, b, c]) for (let j = 0; j < 3; j++) n[i * 3 + j] += x[j];
    }
    // orienta verso l'esterno (normali e verso dei triangoli)
    let dot = 0;
    const count = m.pos.length / 3, mean = [0, 0, 0];
    for (let i = 0; i < m.pos.length; i++) mean[i % 3] += m.pos[i] / count;
    for (let i = 0; i < n.length; i++) dot += n[i] * (m.pos[i] - mean[i % 3]);
    if (dot < 0) {
      for (let i = 0; i < n.length; i++) n[i] = -n[i];
      for (let k = 0; k < m.idx.length; k += 3) [m.idx[k + 1], m.idx[k + 2]] = [m.idx[k + 2], m.idx[k + 1]];
    }
    return n;
  }
  // media delle normali sui bordi coincidenti: niente spigoli sulle cuciture
  function weld(list) {
    const sum = new Map(), key = (m, i) => [0, 1, 2].map(j => Math.round(m.pos[i * 3 + j] * 4)).join();
    list.forEach(({ mesh }, k) => {
      const n = mesh.n, l = i => Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1;
      for (let i = 0; i < n.length / 3; i++) { const d = l(i); for (let j = 0; j < 3; j++) n[i * 3 + j] /= d; }
      for (let i = 0; i < n.length / 3; i++) {
        const s = sum.get(key(mesh, i)) || [0, 0, 0];
        for (let j = 0; j < 3; j++) s[j] += n[i * 3 + j];
        sum.set(key(mesh, i), s);
      }
    });
    for (const { mesh } of list) for (let i = 0; i < mesh.n.length / 3; i++) {
      const s = sum.get(key(mesh, i));
      for (let j = 0; j < 3; j++) mesh.n[i * 3 + j] = s[j];
    }
  }

  this.setMeshes = list => { // [{mesh, key, box:[x0,y0,w,h]}]
    list.forEach(({ mesh }) => mesh.n = normals(mesh));
    weld(list.filter(l => l.key !== 'collar'));
    parts = list.map(({ mesh, key, box }) => ({
      key, count: mesh.idx.length,
      p: buf(mesh.pos, Float32Array), n: buf(mesh.n, Float32Array),
      t: buf(mesh.uv.map((v, i) => (v - box[i % 2]) / box[2 + i % 2]), Float32Array),
      i: buf(mesh.idx, Uint16Array, gl.ELEMENT_ARRAY_BUFFER)
    }));
  };

  this.setTexture = (key, src) => {
    const t = textures[key] || (textures[key] = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.generateMipmap(gl.TEXTURE_2D);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };

  this.look = (a, b, z, y = 0) => { ry = a; rx = b; zoom = z; oy = y; draw(); }; // solo per controllare i dettagli
  const draw = this.draw = (size) => {
    const r = canvas.getBoundingClientRect(), d = Math.min(3, (window.devicePixelRatio || 1) * 1.6);
    const [w, h] = size || [Math.round(r.width * d), Math.round(r.height * d)];
    if (!w || !h) return; // vista nascosta
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const U = n => gl.getUniformLocation(pr, n);
    gl.uniform1f(U('ry'), ry); gl.uniform1f(U('rx'), rx); gl.uniform1f(U('asp'), w / h); gl.uniform1f(U('zoom'), zoom); gl.uniform1f(U('oy'), oy);
    for (const m of parts) {
      for (const [name, b, size] of [['p', m.p, 3], ['n', m.n, 3], ['t', m.t, 2]]) {
        const a = gl.getAttribLocation(pr, name);
        gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 0, 0);
      }
      gl.bindTexture(gl.TEXTURE_2D, textures[m.key]);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    }
  };

  this.photo = () => { draw(); canvas.toBlob(b => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'rashguard-3d.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }); };

  this.shot = (ctx, angle, x, y, w, h, z) => {
    const old = [ry, rx, zoom];
    [ry, rx, zoom] = [angle, .06, z];
    draw([w, h]); ctx.drawImage(canvas, x, y, w, h);
    [ry, rx, zoom] = old;
  };

  this.setAngle = (y, x) => { ry = y; rx = x; draw(); };

  const pts = new Map();
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
  canvas.addEventListener('pointermove', e => {
    const o = pts.get(e.pointerId); if (!o) return;
    const now = [e.clientX, e.clientY];
    if (pts.size === 2) {
      const other = [...pts].find(([id]) => id !== e.pointerId)[1];
      zoom *= Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(o[0] - other[0], o[1] - other[1]) || 1);
    } else { ry += (now[0] - o[0]) * .01; rx = Math.max(-1.2, Math.min(1.2, rx + (now[1] - o[1]) * .01)); }
    zoom = Math.max(.5, Math.min(3, zoom));
    pts.set(e.pointerId, now); draw();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => pts.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.5, Math.min(3, zoom * (e.deltaY < 0 ? 1.1 : .9))); draw(); }, { passive: false });
}
