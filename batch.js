/* Moore Family Tree — batched drawing for app.js.
   Instead of one three.js object (and one draw call) per sphere, glow, tube and line, the tree is drawn with a
   handful of shared objects: instanced meshes for spheres, glows and tubes (each instance with its own place,
   size, colour, glow strength and opacity) and merged line segments for the links (each with its own colour and
   opacity). app.js keeps the per-person state and writes it into these buffers when something changes. */
(function () {
'use strict';

// MeshStandardMaterial whose colour (instanceColor), glow strength (iEm, as a share of the colour) and opacity
// (iAlpha) come from each instance
function instMat(opts) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff }, opts));
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float iEm;\nattribute float iAlpha;\nvarying float vEm;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvEm = iEm; vAlpha = iAlpha;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEm;\nvarying float vAlpha;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity * vAlpha );')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance = diffuseColor.rgb * vEm;');
  };
  m.customProgramCacheKey = () => 'tree-inst';
  return m;
}

// soft round glows that always face the camera (what THREE.Sprite did, but all in one draw call)
const haloVS = [
  'attribute float iAlpha;', 'varying vec2 vUv;', 'varying vec3 vCol;', 'varying float vA;', '#include <fog_pars_vertex>',
  'void main() {',
  '  vec3 c = instanceMatrix[3].xyz; float s = length(instanceMatrix[0].xyz);',
  '  vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);',
  '  mvPosition.xy += position.xy * s;',
  '  gl_Position = projectionMatrix * mvPosition;',
  '  vUv = uv; vCol = instanceColor; vA = iAlpha;',
  '  #include <fog_vertex>',
  '}'].join('\n');
const haloFS = [
  'uniform sampler2D map;', 'varying vec2 vUv;', 'varying vec3 vCol;', 'varying float vA;', '#include <fog_pars_fragment>',
  'void main() {',
  '  vec4 t = texture2D(map, vUv);',
  '  gl_FragColor = vec4(vCol * t.rgb, t.a * vA);',
  '  #include <fog_fragment>',
  '}'].join('\n');

// one instanced mesh that grows when it needs more room; fill it with begin() / put…() / end()
class InstBatch {
  constructor(scene, geo, mat, cap, order) {
    this.scene = scene; this.geo0 = geo; this.mat = mat; this.order = order || 0; this.n = 0; this.mesh = null;
    this.alloc(Math.max(16, cap || 16));
  }
  alloc(cap) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    const g = this.geo0.clone();
    this.em = new Float32Array(cap); this.al = new Float32Array(cap);
    g.setAttribute('iEm', new THREE.InstancedBufferAttribute(this.em, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iAlpha', new THREE.InstancedBufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, this.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.renderOrder = this.order; m.count = 0;
    const vis = this.mesh ? this.mesh.visible : true; m.visible = vis;
    this.cap = cap; this.mesh = m; this.M = m.instanceMatrix.array; this.C = m.instanceColor.array;
    this.scene.add(m);
  }
  begin(need) { if (need > this.cap) this.alloc(Math.ceil(need * 1.25)); this.n = 0; }
  // a sphere or a glow: centre and one scale
  put(x, y, z, s, col, em, a) {
    const i = this.n++, M = this.M, o = i * 16, C = this.C;
    M[o] = s; M[o + 1] = 0; M[o + 2] = 0; M[o + 3] = 0;
    M[o + 4] = 0; M[o + 5] = s; M[o + 6] = 0; M[o + 7] = 0;
    M[o + 8] = 0; M[o + 9] = 0; M[o + 10] = s; M[o + 11] = 0;
    M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
    C[i * 3] = col.r; C[i * 3 + 1] = col.g; C[i * 3 + 2] = col.b;
    this.em[i] = em; this.al[i] = a;
  }
  // anything else (a tube): a whole matrix
  putMatrix(mat4, col, em, a) {
    const i = this.n++; mat4.toArray(this.M, i * 16);
    this.C[i * 3] = col.r; this.C[i * 3 + 1] = col.g; this.C[i * 3 + 2] = col.b;
    this.em[i] = em; this.al[i] = a;
  }
  end() {
    const m = this.mesh; m.count = this.n;
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    m.geometry.attributes.iEm.needsUpdate = true; m.geometry.attributes.iAlpha.needsUpdate = true;
  }
}

// many straight links in one LineSegments, each with its own colour and opacity (and dashes for dashed materials)
class LineBatch {
  constructor(scene, mat, order) {
    mat.vertexColors = true; mat.transparent = true; mat.depthWrite = false;
    this.scene = scene; this.mat = mat; this.order = order || 0; this.obj = null; this.n = 0;
    this.dashed = !!mat.isLineDashedMaterial;
  }
  alloc(n) {
    if (this.obj) { this.scene.remove(this.obj); this.obj.geometry.dispose(); }
    const g = new THREE.BufferGeometry(), sz = Math.max(1, n);
    this.P = new Float32Array(sz * 6); this.C = new Float32Array(sz * 8);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage));
    if (this.dashed) { this.D = new Float32Array(sz * 2); g.setAttribute('lineDistance', new THREE.BufferAttribute(this.D, 1).setUsage(THREE.DynamicDrawUsage)); }
    g.setDrawRange(0, n * 2);
    const o = new THREE.LineSegments(g, this.mat); o.frustumCulled = false; o.renderOrder = this.order;
    this.obj = o; this.n = n; this.scene.add(o);
  }
  seg(i, a, b) {
    const P = this.P, o = i * 6;
    P[o] = a.x; P[o + 1] = a.y; P[o + 2] = a.z; P[o + 3] = b.x; P[o + 4] = b.y; P[o + 5] = b.z;
    if (this.dashed) { this.D[i * 2] = 0; this.D[i * 2 + 1] = a.distanceTo(b); }
  }
  col(i, c, a) {
    const C = this.C, o = i * 8;
    C[o] = C[o + 4] = c.r; C[o + 1] = C[o + 5] = c.g; C[o + 2] = C[o + 6] = c.b; C[o + 3] = C[o + 7] = a;
  }
  flushPos() { if (!this.obj) return; this.obj.geometry.attributes.position.needsUpdate = true; if (this.dashed) this.obj.geometry.attributes.lineDistance.needsUpdate = true; }
  flushCol() { if (this.obj) this.obj.geometry.attributes.color.needsUpdate = true; }
}

function haloMat(tex) {
  const m = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
    vertexShader: haloVS, fragmentShader: haloFS, transparent: true, depthWrite: false, fog: true });
  m.uniforms.map.value = tex; return m;
}

window.TreeGL = { instMat, haloMat, InstBatch, LineBatch };
})();
