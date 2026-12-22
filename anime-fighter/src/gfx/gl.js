// Thin WebGL2 layer: programs with cached uniforms, vertex arrays, render targets.
export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  gl.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  gl.getExtension('KHR_parallel_shader_compile');
  return gl;
}

const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
export function program(gl, vs, fs, name = '') {
  const mk = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, HEAD + src); gl.compileShader(s); return s; };
  const v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f);
  ATTRS.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  const P = { p, name, u: null };
  // link status is checked on first use so that shaders can compile in parallel at boot
  P.init = () => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`shader ${name}: ${gl.getShaderInfoLog(v)}${gl.getShaderInfoLog(f)}${gl.getProgramInfoLog(p)}`);
    P.u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); P.u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
  };
  return P;
}
export function use(gl, P, un) {
  if (!P.u) P.init();
  if (gl._cur !== P.p) { gl.useProgram(P.p); gl._cur = P.p; }
  if (un) setU(gl, P, un);
}
export function setU(gl, P, un) {
  for (const k in un) {
    const u = P.u[k]; if (!u) continue;
    const v = un[k];
    switch (u.type) {
      case gl.FLOAT: if (u.size > 1) gl.uniform1fv(u.loc, v); else gl.uniform1f(u.loc, v); break;
      case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
      case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
      case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
      case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      default: gl.uniform1i(u.loc, v);
    }
  }
}
export function bindTex(gl, unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }

// attribute slots shared by every program
export const ATTRS = ['aPos', 'aNrm', 'aCol', 'aMat', 'aBone', 'aWgt', 'aOut', 'aUV'];

// data: {pos, nrm, col(u8x4), mat(u8x4), bone(u8x4), wgt(u8x4), out, uv, idx}
export function mesh(gl, d) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const bufs = [];
  const att = (i, data, n, type, normed, int) => {
    if (!data) return;
    const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i);
    if (int) gl.vertexAttribIPointer(i, n, type, 0, 0); else gl.vertexAttribPointer(i, n, type, normed, 0, 0);
  };
  att(0, d.pos, 3, gl.FLOAT); att(1, d.nrm, 3, gl.FLOAT); att(2, d.col, 4, gl.UNSIGNED_BYTE, true); att(3, d.mat, 4, gl.UNSIGNED_BYTE, true);
  att(4, d.bone, 4, gl.UNSIGNED_BYTE, false, true); att(5, d.wgt, 4, gl.UNSIGNED_BYTE, true); att(6, d.out, 3, gl.FLOAT); att(7, d.uv, 2, gl.FLOAT);
  const ib = gl.createBuffer(); bufs.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  const big = d.pos.length / 3 > 65535;
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(d.idx) : new Uint16Array(d.idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: d.idx.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, free() { gl.deleteVertexArray(vao); bufs.forEach(b => gl.deleteBuffer(b)); } };
}
export function draw(gl, m) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, m.type, 0); }

// Colour target; `msaa` adds a multisampled buffer that resolves into the texture. depth: depth+stencil.
export function target(gl, w, h, { hdr = false, depth = false, msaa = 0 } = {}) {
  const T = { w, h, tex: gl.createTexture(), fb: gl.createFramebuffer(), msfb: null, rbs: [] };
  hdr = hdr && gl.hdr;
  const ifmt = hdr ? gl.RGBA16F : gl.RGBA8;
  gl.bindTexture(gl.TEXTURE_2D, T.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.tex, 0);
  const rb = (fmt, att, s) => {
    const r = gl.createRenderbuffer(); T.rbs.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r);
    if (s) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, att, gl.RENDERBUFFER, r);
  };
  if (msaa) {
    const s = Math.min(msaa, gl.getParameter(gl.MAX_SAMPLES));
    T.msfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.msfb);
    rb(ifmt, gl.COLOR_ATTACHMENT0, s); if (depth) rb(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT, s);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteFramebuffer(T.msfb); T.msfb = null; gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); if (depth) rb(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT, 0); }
  } else if (depth) rb(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT, 0);
  T.bind = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, T.msfb || T.fb); gl.viewport(0, 0, w, h); };
  T.resolve = () => {
    if (!T.msfb) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.msfb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.msfb); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.DEPTH_STENCIL_ATTACHMENT, gl.COLOR_ATTACHMENT0]);
  };
  T.free = () => { gl.deleteTexture(T.tex); gl.deleteFramebuffer(T.fb); if (T.msfb) gl.deleteFramebuffer(T.msfb); T.rbs.forEach(r => gl.deleteRenderbuffer(r)); };
  return T;
}
