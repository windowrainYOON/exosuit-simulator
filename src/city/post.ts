// The picture is drawn into a texture first, exactly as it would go to the screen, then finished: bright light bleeds (bloom),
// a little sharpening for phones that draw fewer pixels than they show, the corners a shade darker, grain against banding.
// How bright a point was before it was cut off at white is kept in the texture's alpha (1 = no glow): opaque things write it
// (three's tone mapping step, see `glowInAlpha`), glowing effects take alpha away as they are added.
import * as THREE from 'three';

let patched = false;
/** Every opaque material notes in alpha how far it is above white. Before the first shader is built. */
export function glowInAlpha() {
  if (patched) return; patched = true;
  THREE.ShaderChunk.tonemapping_fragment = THREE.ShaderChunk.tonemapping_fragment.replace('gl_FragColor.rgb = toneMapping', `
  #ifdef OPAQUE
    gl_FragColor.a = exp( -0.6 * max( max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ) * toneMappingExposure - 1.9, 0.0 ) );
  #endif
  gl_FragColor.rgb = toneMapping`);
}
/** For glowing things that are added to the picture. */
export const GLOWING = { blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ name: 'post', vertexShader: VERT, fragmentShader: `varying vec2 vUv; ${frag}`, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export class Post {
  /** Bloom and sharpening; 0 = off (slow phones). */
  strength = 1; private rt: THREE.WebGLRenderTarget; private chain: THREE.WebGLRenderTarget[] = []; private w = 0; private h = 0; private size = new THREE.Vector2();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private cam = new THREE.Camera();
  private first = pass(/* glsl */ `uniform sampler2D uT; uniform vec2 uPx;
    vec3 g(vec2 o) { vec4 c = texture2D(uT, vUv + o * uPx); vec3 l = pow(c.rgb, vec3(2.2)); float glow = 1.0 - c.a; return l * glow * 1.6 / (1.0 + glow); }
    void main() { gl_FragColor = vec4((g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0))) * 0.25, 1.0); }`, { uT: { value: null }, uPx: { value: new THREE.Vector2() } });
  private down = pass(/* glsl */ `uniform sampler2D uT; uniform vec2 uPx;
    void main() { vec3 c = texture2D(uT, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture2D(uT, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uPx).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { uT: { value: null }, uPx: { value: new THREE.Vector2() } });
  private up = pass(/* glsl */ `uniform sampler2D uT; uniform vec2 uPx; uniform float uK;
    void main() { vec2 h = uPx; vec3 c = texture2D(uT, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(uT, vUv + vec2(h.x * 2.0, 0.0)).rgb + texture2D(uT, vUv + vec2(0.0, h.y * 2.0)).rgb + texture2D(uT, vUv + vec2(0.0, -h.y * 2.0)).rgb;
      c += (texture2D(uT, vUv + vec2(-h.x, h.y)).rgb + texture2D(uT, vUv + h).rgb + texture2D(uT, vUv - h).rgb + texture2D(uT, vUv + vec2(h.x, -h.y)).rgb) * 2.0; gl_FragColor = vec4(c / 12.0 * uK, 1.0); }`, { uT: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } });
  private last = pass(/* glsl */ `uniform sampler2D uT, uB; uniform vec2 uPx; uniform float uOn, uSharp, uTime, uHot, uClock; uniform vec4 uHeat[4]; uniform vec3 uAft; uniform vec2 uLens;
    // hot air behind engines (the sky map): where the eye's ray passes one of the plumes, what is seen there trembles
    vec2 tremble() {
      vec3 d = normalize(vec3((vUv * 2.0 - 1.0) * uLens, -1.0)); vec2 o = vec2(0.0);
      for (int i = 0; i < 4; i++) { vec3 w = uHeat[i].xyz; float b = dot(d, uAft), dw = dot(d, w), aw = dot(uAft, w), k = max(1.0 - b * b, 1e-3), s = clamp((b * dw - aw) / k, 0.0, 34.0), t = max(dw + s * b, 0.0), r = length(w + uAft * s - d * t);
        float a = uHeat[i].w * smoothstep(1.5 + s * 0.06, 0.2, r) * (1.0 - smoothstep(10.0, 34.0, s)) * smoothstep(0.0, 1.2, s); if (a <= 0.0 || t < 0.5) continue;
        vec3 p = d * t; float q = s * 1.9 - uClock * 38.0; o += a / max(t, 5.0) * vec2(sin(q + p.y * 3.1 + sin(q * 0.37) * 2.0), sin(q * 1.31 + p.x * 2.7 + 1.7)) * 0.050; }
      return o;
    }
    void main() {
      vec2 vUv = vUv; if (uHot > 0.0) vUv += tremble();
      vec3 c = texture2D(uT, vUv).rgb;
      if (uSharp > 0.0) { // contrast adaptive: more where there is little to begin with, so edges do not ring
        vec3 n = texture2D(uT, vUv + vec2(0.0, uPx.y)).rgb, s = texture2D(uT, vUv - vec2(0.0, uPx.y)).rgb, e = texture2D(uT, vUv + vec2(uPx.x, 0.0)).rgb, w = texture2D(uT, vUv - vec2(uPx.x, 0.0)).rgb;
        vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))), k = -sqrt(clamp(min(lo, 1.0 - hi) / max(hi, vec3(1e-3)), 0.0, 1.0)) * uSharp;
        c = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
      }
      if (uOn > 0.0) { vec3 b = pow(max(texture2D(uB, vUv).rgb * uOn, vec3(0.0)), vec3(1.0 / 2.2)); c = 1.0 - (1.0 - c) * (1.0 - min(b * b * 0.6 + b * 0.08, vec3(0.92))); }
      vec2 q = vUv - 0.5; c *= 1.0 - 0.22 * smoothstep(0.25, 0.85, dot(q, q) * 2.0);
      float r = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTime, vec2(0.06711056, 0.00583715)))) - 0.5; c += r * (0.006 + 0.014 * (1.0 - c) * step(0.001, uOn));
      gl_FragColor = vec4(c, 1.0);
    }`, { uT: { value: null }, uB: { value: null }, uPx: { value: new THREE.Vector2() }, uOn: { value: 1 }, uSharp: { value: 0.1 }, uTime: { value: 0 }, uHot: { value: 0 }, uClock: { value: 0 }, uHeat: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uAft: { value: new THREE.Vector3() }, uLens: { value: new THREE.Vector2(1, 1) } });
  /** Hot air: where four plumes begin (seen from the camera, w: how strong), which way they go, s. null: none. */
  heat(at: THREE.Vector4[] | null, aft?: THREE.Vector3, camera?: THREE.PerspectiveCamera, clock = 0) { const u = this.last.uniforms; u.uHot.value = at?.some((h) => h.w > 0) ? 1 : 0; if (!at || !camera) return; at.forEach((h, i) => u.uHeat.value[i].copy(h)); u.uAft.value.copy(aft!); u.uClock.value = clock % 100; const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom; u.uLens.value.set(t * camera.aspect, t); }
  constructor(private renderer: THREE.WebGLRenderer, samples: number, private levels = 5) {
    this.quad.frustumCulled = false;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, stencilBuffer: false, resolveDepthBuffer: false, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); // float depth: reversed depth needs it; nobody reads it, so it never leaves the card
    // as if it were the screen: colours with tone mapping, in screen values
    (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true; this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.internalFormat = 'RGBA8';
    const ctx = renderer.getContext(), type = ctx.getExtension('EXT_color_buffer_float') || ctx.getExtension('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    for (let i = 0; i < levels; i++) this.chain.push(new THREE.WebGLRenderTarget(4, 4, { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }));
  }
  private draw(m: THREE.ShaderMaterial, from: THREE.Texture, to: THREE.WebGLRenderTarget | null, px: THREE.WebGLRenderTarget) {
    m.uniforms.uT.value = from; m.uniforms.uPx.value.set(1 / px.width, 1 / px.height); this.quad.material = m; this.renderer.setRenderTarget(to); this.renderer.render(this.quad, this.cam);
  }
  render(scene: THREE.Scene, camera: THREE.Camera, time: number) {
    const R = this.renderer; R.getDrawingBufferSize(this.size); const w = Math.max(8, this.size.x), h = Math.max(8, this.size.y);
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.rt.setSize(w, h); for (let i = 0; i < this.levels; i++) this.chain[i].setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))); }
    R.setRenderTarget(this.rt); R.render(scene, camera);
    const auto = R.autoClear, shadows = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.autoClear = false;
    if (this.strength > 0) {
      this.draw(this.first, this.rt.texture, this.chain[0], this.rt);
      for (let i = 1; i < this.levels; i++) this.draw(this.down, this.chain[i - 1].texture, this.chain[i], this.chain[i - 1]);
      this.up.blending = THREE.CustomBlending; this.up.blendSrc = this.up.blendDst = THREE.OneFactor; this.up.uniforms.uK.value = 0.85;
      for (let i = this.levels - 1; i > 0; i--) this.draw(this.up, this.chain[i].texture, this.chain[i - 1], this.chain[i]);
    }
    const u = this.last.uniforms; u.uB.value = this.chain[0].texture; u.uOn.value = this.strength; u.uTime.value = (time * 60) % 64 | 0; u.uSharp.value = this.strength > 0 ? 0.11 : 0.06;
    this.draw(this.last, this.rt.texture, null, this.rt); R.autoClear = auto; R.shadowMap.autoUpdate = shadows;
  }
  dispose() { this.rt.dispose(); for (const t of this.chain) t.dispose(); }
}

/** An eye that gets used to the light: how much brighter the picture is drawn. `lit` 0..1: how sunny it is where one looks. */
export class Eye {
  value = 1;
  /** sun, shade: how bright a surface is in the one and in the other. */
  goal(sun: number, shade: number, lit: number) { const usual = shade + sun * 0.6; return THREE.MathUtils.clamp((usual / (shade + sun * lit)) ** 0.26, 0.84, 1.35); }
  step(goal: number, dt: number) { this.value += (goal - this.value) * (1 - Math.exp(-dt / (goal < this.value ? 0.45 : 1.3))); return this.value; } // quick to squint, slow to open
}
