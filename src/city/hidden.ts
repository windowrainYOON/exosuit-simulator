// What stands behind other buildings is not worked out: the walls are drawn first at half the size, only their depth. The big shaders look
// there and stop at once where something is well in front (`HIDDEN`). The graphics card cannot skip those points by itself: the walls write
// their own depth and fade in by dots. Between towers most of what is drawn is hidden.
import * as THREE from 'three';

/** For the big shaders: is this point behind a wall? Asks there and at the four corners around, so edges and narrow gaps are left alone. */
export const HIDDEN = /* glsl */ `
uniform highp sampler2D uHidT; uniform vec4 uHidK; uniform vec3 uHidF; uniform vec2 uHidP; // size of a point there / here, log factor, on; where the camera looks; its projection's two numbers for the depth
bool hidden(vec3 p) {
  if (uHidK.w < 0.5) return false;
  float w = max(dot(p - cameraPosition, uHidF), 0.0); vec2 q = gl_FragCoord.xy * uHidK.xy; ivec2 m = textureSize(uHidT, 0) - 1;
  ivec2 a = clamp(ivec2(q - 1.0), ivec2(0), m), b = clamp(ivec2(q + 1.0), ivec2(0), m);
#ifdef USE_REVERSED_DEPTH_BUFFER
  float d = uHidP.y / max(w * 0.981, 1e-3) - uHidP.x; // (nearer = more)
  return d < texelFetch(uHidT, min(ivec2(q), m), 0).r && d < min(min(texelFetch(uHidT, a, 0).r, texelFetch(uHidT, b, 0).r), min(texelFetch(uHidT, ivec2(a.x, b.y), 0).r, texelFetch(uHidT, ivec2(b.x, a.y), 0).r));
#else
  float d = log2(1.0 + w) * uHidK.z - 0.0022;
  return d > texelFetch(uHidT, min(ivec2(q), m), 0).r && d > max(max(texelFetch(uHidT, a, 0).r, texelFetch(uHidT, b, 0).r), max(texelFetch(uHidT, ivec2(a.x, b.y), 0).r, texelFetch(uHidT, ivec2(b.x, a.y), 0).r));
#endif
}
`;
const DEPTH = `varying float vW; uniform float logDepthBufFC; void main() {
#ifndef USE_REVERSED_DEPTH_BUFFER
  gl_FragDepth = log2(1.0 + vW) * logDepthBufFC * 0.5;
#endif
  gl_FragColor = vec4(1.0); }`;
export class Hidden {
  uniforms = { uHidT: { value: null as THREE.Texture | null }, uHidK: { value: new THREE.Vector4(0, 0, 0, 0) }, uHidF: { value: new THREE.Vector3() }, uHidP: { value: new THREE.Vector2() } };
  private rt = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType), generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private scene = new THREE.Scene(); private size = new THREE.Vector2(); private pairs = new Map<THREE.Mesh, THREE.Mesh>();
  private near = new THREE.ShaderMaterial({ name: 'city-depth', toneMapped: false, fragmentShader: DEPTH, vertexShader: 'varying float vW; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); vW = gl_Position.w; }' });
  private far: THREE.ShaderMaterial;
  /** `off`: the graphics card leaves out by itself what is hidden. Measured 2027-01-02: Apple's do once no shader writes its depth (reversed depth), and this only cost time there. */
  constructor(farVertex: string, uniforms: Record<string, THREE.IUniform>, private off = false) {
    this.scene.matrixWorldAutoUpdate = false; this.uniforms.uHidT.value = this.rt.depthTexture;
    this.far = new THREE.ShaderMaterial({ name: 'city-depth', toneMapped: false, side: THREE.DoubleSide, uniforms, vertexShader: farVertex, fragmentShader: 'flat varying float vFade; void main() { if (vFade < -0.004) discard; gl_FragColor = vec4(1.0); }' });
  }
  add(m: THREE.Mesh, far: boolean) { const c = new THREE.Mesh(m.geometry, far ? this.far : this.near); c.matrixAutoUpdate = false; this.pairs.set(m, c); this.scene.add(c); }
  remove(m: THREE.Mesh) { const c = this.pairs.get(m); if (c) { this.scene.remove(c); this.pairs.delete(m); } }
  /** Just before the picture is drawn from `camera`. `whole`: is it there for good, or still fading in? */
  look(R: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, whole: (m: THREE.Mesh) => boolean) {
    if (this.off) return;
    R.getDrawingBufferSize(this.size); const w = Math.max(4, Math.round(this.size.x * 0.75)), h = Math.max(4, Math.round(this.size.y * 0.75)); if (w !== this.rt.width || h !== this.rt.height) this.rt.setSize(w, h);
    for (const [m, c] of this.pairs) c.visible = m.visible && whole(m);
    const to = R.getRenderTarget(), shadows = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.rt); R.render(this.scene, camera); R.setRenderTarget(to); R.shadowMap.autoUpdate = shadows;
    camera.getWorldDirection(this.uniforms.uHidF.value); this.uniforms.uHidK.value.set(w / this.size.x, h / this.size.y, 1 / Math.log2(camera.far + 1), 1); this.uniforms.uHidP.value.set(camera.projectionMatrix.elements[10], camera.projectionMatrix.elements[14]);
  }
  /** The picture is drawn: other cameras (mirrors, the sky) see everything again. */
  done() { this.uniforms.uHidK.value.w = 0; }
  dispose() { this.rt.depthTexture?.dispose(); this.rt.dispose(); this.near.dispose(); this.far.dispose(); }
}
/** The name of the graphics card, as far as the browser tells ("Apple GPU", "ANGLE (Apple, ANGLE Metal Renderer: Apple M1 ...)"). */
export function cardName(R: THREE.WebGLRenderer): string { const gl = R.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); }
