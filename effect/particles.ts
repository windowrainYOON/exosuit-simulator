// One pool, one draw call for every loose particle of the pack. A particle is written once when it is born; the vertex
// shader works out where it is from its age, so nothing runs per particle in JS and a low frame rate changes nothing.
import * as THREE from 'three';
import { acquireTextures, fragHead, fragTop, premultiplied, readFog, releaseTextures, step, vertHead, vertTail, type Fx, type FxOptions } from './common';

/** Smoke / dust, fire turning into smoke, soft light, streak, ring lying across an axis, stone chip, ring facing the camera. */
export const Kind = { puff: 0, fire: 1, glow: 2, spark: 3, ring: 4, chip: 5, shell: 6 } as const;
const STRIDE = 20;

const vert = /* glsl */ `
  attribute vec4 aPos, aVel, aSize, aCol, aMisc; // pos + birth, velocity + drag, size0 size1 life seed, rgb + alpha, kind gravity floor extra
  uniform float uTime, uMaxH; uniform vec2 uFog;
  varying vec2 vUv; varying vec4 vCol; varying vec4 vK; varying vec3 vL; varying float vFloor;
  ${vertHead}
  void main() {
    float age = uTime - aPos.w, life = aSize.z, n = age / life, kind = aMisc.x;
    vUv = position.xy; vCol = aCol; vK = vec4(kind, n, aSize.w, aMisc.w); vL = vec3(0.0); vFloor = 1.0;
    if (n < 0.0 || n >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    bool flatRing = kind == 4.0;
    float d = max(aVel.w, 0.001), e = 1.0 - exp(-d * age);
    vec3 v = flatRing ? vec3(0.0) : aVel.xyz * (1.0 - e) - vec3(0.0, aMisc.y * e / d, 0.0);
    vec3 p = aPos.xyz + (flatRing ? vec3(0.0) : aVel.xyz * e / d - vec3(0.0, aMisc.y * (age - e / d) / d, 0.0));
    float grow = kind >= 4.0 && kind != 5.0 ? 1.0 - pow(1.0 - n, 2.4) : (kind == 3.0 || kind == 5.0 ? n : 1.0 - exp(-4.0 * n));
    float s = mix(aSize.x, aSize.y, grow);
    if (kind < 2.0) p += s * 0.35 * n * vec3(sin(aSize.w * 40.0 + age * 1.3), 0.5 * sin(aSize.w * 71.0 + age), cos(aSize.w * 53.0 + age * 1.1));
    if (!flatRing) p.y = max(p.y, aMisc.z + (kind < 2.0 ? s * 0.3 : 0.02));
    vec4 mv; float a = aSize.w * 6.2832;
    if (flatRing) {
      vec3 N = normalize(aVel.xyz), T = normalize(cross(N, abs(N.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), B = cross(N, T);
      mv = viewMatrix * vec4(p + (T * position.x + B * position.y) * s, 1.0);
    } else {
      mv = viewMatrix * vec4(p, 1.0);
      float dist = max(-mv.z, 0.01);
      if (kind == 3.0) { // streak along the motion
        vec3 vv = (viewMatrix * vec4(v, 0.0)).xyz; float sp = length(vv);
        vec2 dir = length(vv.xy) > 1e-3 ? normalize(vv.xy) : vec2(1.0, 0.0);
        float w = max(s, dist * 0.0012); // never thinner than about a pixel
        mv.xyz += vec3(vec2(-dir.y, dir.x) * position.y * w, 0.0) - (sp > 1e-3 ? vv / sp : vec3(0.0)) * (0.5 - 0.5 * position.x) * min(sp * aMisc.w, 40.0 * s);
      } else {
        if (kind < 2.0) { // overdraw limit: size on screen capped, faded right in front of the lens
          s = min(s, dist * uMaxH);
          vCol.a *= smoothstep(0.3, 1.6, dist);
          a += (aSize.w - 0.5) * age * 1.6;
        } else if (kind == 5.0) a += age * (4.0 + 14.0 * aSize.w) * step(0.05, length(v) );
        else if (kind != 6.0) a = 0.0;
        float c = cos(a), sn = sin(a);
        mv.xy += mat2(c, sn, -sn, c) * position.xy * s;
        vFloor = (cameraPosition.y + dot(viewMatrix[1].xyz, mv.xyz) - aMisc.z) / (s * (kind < 2.0 ? 0.5 : 0.22)); // soft where it meets the floor
        if (kind < 2.0) {
          vL = (viewMatrix * vec4(0.35, 0.86, 0.36, 0.0)).xyz; vL.xy = mat2(c, -sn, sn, c) * vL.xy; // sun turned into the sprite
        }
      }
    }
    if (uFog.y > 0.0) vCol.a *= max(1.0 - smoothstep(uFog.x, uFog.y, -mv.z), kind == 0.0 || kind == 5.0 ? 0.0 : 0.45);
    gl_Position = projectionMatrix * mv;
    ${vertTail}
  }`;
const frag = /* glsl */ `
  uniform sampler2D uPuff;
  varying vec2 vUv; varying vec4 vCol; varying vec4 vK; varying vec3 vL; varying float vFloor;
  ${fragHead}
  void main() {
    ${fragTop}
    float kind = vK.x, n = vK.y, r = length(vUv);
    if (kind < 1.5) {
      if (r > 1.0) discard;
      float q = floor(vK.z * 3.999);
      vec4 t = texture2D(uPuff, (vUv * 0.49 + 0.5 + vec2(mod(q, 2.0), floor(q * 0.5))) * 0.5);
      float fl = clamp(vFloor, 0.0, 1.0);
      float hgt = t.r - 0.18 * (t.a - 0.5);
      float soft = kind < 0.5 ? vK.w : 0.0;
      float shade = clamp(mix(0.62, 0.8, soft) + mix(0.5, 0.2, soft) * dot(vec3(t.gb * 2.0 - 1.0, 0.55), vL), 0.25, 1.15);
      if (kind < 0.5) { // smoke / dust: thins out from the edge
        // extra 1 = fine dust: softer edge, flatter light
        float cut = n * n * mix(0.62, 0.4, vK.w), a = smoothstep(cut, cut + mix(0.42, 0.95, vK.w), hgt) * vCol.a * min(n * 14.0, 1.0) * (1.0 - n * n) * fl;
        gl_FragColor = vec4(vCol.rgb * shade * a, a);
      } else { // fire: white, yellow, orange, red, soot
        float heat = clamp(0.55 * hgt + 1.0 * (t.a - 0.5) + 1.02 - n * (1.75 + vK.w), 0.0, 1.0);
        float cut = n * n * 0.7, a = smoothstep(cut, cut + 0.55, hgt + 0.25 * (t.a - 0.5)) * min(1.0, n * 20.0) * (1.0 - n * n * n) * fl * vCol.a;
        vec3 hot = vec3(1.0, 0.24, 0.03) * smoothstep(0.05, 0.4, heat) * 0.95 + vec3(0.12, 0.5, 0.06) * smoothstep(0.3, 0.66, heat) + vec3(0.0, 0.24, 0.62) * smoothstep(0.62, 1.0, heat);
        vec3 c = mix(vCol.rgb * shade, hot * (0.8 + 0.25 * shade), smoothstep(0.03, 0.3, heat));
        gl_FragColor = vec4(c * a, a * (1.0 - 0.45 * smoothstep(0.5, 1.0, heat)));
      }
      return;
    }
    float fade = 1.0 - n;
    if (kind < 2.5) { // light
      if (r > 1.0) discard;
      float g = pow(1.0 - r, 2.2) * 0.8 + exp(-r * r * 22.0) * 1.4;
      vec3 c = 1.0 - exp(-(vCol.rgb * g + vec3(1.0) * exp(-r * r * 30.0)) * vCol.a * fade * fade * 2.2) ;
      c *= clamp(vFloor, 0.0, 1.0);
      gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)) * 0.35);
    } else if (kind < 3.5) { // spark
      float t = 0.5 + 0.5 * vUv.x, w = 1.0 - abs(vUv.y), h = t * t * w * w * vCol.a * min(1.0, fade * 2.5);
      gl_FragColor = vec4(1.0 - exp(-(vCol.rgb * h * 2.6 + vec3(1.0) * pow(h, 3.0))), h * 0.4);
    } else if (kind > 4.5 && kind < 5.5) { // chip
      if (max(abs(vUv.x), abs(vUv.y * 1.5 + vUv.x * 0.4)) > 0.85) discard;
      float a = vCol.a * min(1.0, fade * 3.0);
      gl_FragColor = vec4(vCol.rgb * (0.55 + 0.35 * step(0.0, vUv.y)) * a, a);
    } else { // rings: extra 1 = light, 0 = dust
      if (r > 1.0) discard;
      float ang = atan(vUv.y, vUv.x) / 6.2832;
      float tn = n2(vec2(ang * 2.0 + vK.z, r * 0.7 - n * 0.6)), th = mix(0.5, 0.16, vK.w);
      float edge = smoothstep(1.0, 0.94 - 0.1 * (1.0 - vK.w), r), body = pow(clamp((r - (1.0 - th)) / th, 0.0, 1.0), mix(1.0, 2.5, vK.w)) * edge;
      float a = body * mix(smoothstep(0.25, 0.75, tn), 0.7 + 0.5 * tn, vK.w) * vCol.a * fade * fade * clamp(vFloor, 0.0, 1.0);
      vec3 c = vCol.rgb * a;
      gl_FragColor = vec4(mix(c, 1.0 - exp(-c * 2.0), vK.w), a * mix(1.0, 0.25, vK.w));
    }
  }`;

export class Particles implements Fx {
  readonly capacity: number;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private buf: THREE.InstancedInterleavedBuffer;
  private next = 0;
  private time = 0;
  private end = 0; // when the last living particle dies
  private maxEnd: Float32Array;

  constructor(private scene: THREE.Object3D, readonly quality: 'high' | 'low' = 'high') {
    this.capacity = quality === 'low' ? 320 : 640;
    this.maxEnd = new Float32Array(this.capacity);
    const t = acquireTextures(), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(this.capacity * STRIDE), STRIDE, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['aPos', 'aVel', 'aSize', 'aCol', 'aMisc'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    g.instanceCount = this.capacity;
    for (let i = 0; i < this.capacity; i++) this.buf.array[i * STRIDE + 3] = -1e6; // born dead
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, ...premultiplied, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uMaxH: { value: quality === 'low' ? 0.28 : 0.42 }, uFog: { value: new THREE.Vector2() }, uPuff: { value: t.puff }, uNoise: { value: t.noise } },
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 10;
    scene.add(this.mesh);
  }

  /** How many particles to use for `n` at this quality. */
  count(n: number) { return Math.max(1, Math.round(this.quality === 'low' ? n * 0.5 : n)); }
  get alive() { let c = 0; for (let i = 0; i < this.capacity; i++) if (this.maxEnd[i] > this.time) c++; return c; }

  /** Oldest slot is reused when the pool is full. `kind` ring: v is its axis. `delay` s before it appears. */
  emit(kind: number, px: number, py: number, pz: number, vx: number, vy: number, vz: number, drag: number, size0: number, size1: number,
    life: number, delay: number, seed: number, c: THREE.Color, alpha: number, gravity = 0, floorY = -1e5, extra = 0) {
    const a = this.buf.array as Float32Array, i = this.next, o = i * STRIDE, end = this.time + delay + life;
    this.next = (i + 1) % this.capacity;
    a[o] = px; a[o + 1] = py; a[o + 2] = pz; a[o + 3] = this.time + delay;
    a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = drag;
    a[o + 8] = size0; a[o + 9] = size1; a[o + 10] = life; a[o + 11] = seed;
    a[o + 12] = c.r; a[o + 13] = c.g; a[o + 14] = c.b; a[o + 15] = alpha;
    a[o + 16] = kind; a[o + 17] = gravity; a[o + 18] = floorY; a[o + 19] = extra;
    this.maxEnd[i] = end;
    if (end > this.end) this.end = end;
    // Many births between two frames: upload everything once instead of keeping a long list.
    if (this.buf.updateRanges.length < 48) this.buf.addUpdateRange(o, STRIDE); else if (this.buf.updateRanges.length === 48) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.capacity * STRIDE); }
    this.buf.needsUpdate = true;
    this.mesh.visible = true;
  }

  update(dt: number, _camera?: THREE.Camera) {
    this.time += step(dt);
    if (this.time >= this.end) {
      this.mesh.visible = false;
      if (this.time > 600) { // clock back to 0 while nothing lives: keeps the shader's time exact
        this.time = this.end = 0; this.maxEnd.fill(0);
        for (let i = 0; i < this.capacity; i++) this.buf.array[i * STRIDE + 3] = -1e6;
        this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.capacity * STRIDE); this.buf.needsUpdate = true;
      }
    }
    const u = this.mesh.material.uniforms;
    u.uTime.value = this.time;
    readFog(this.scene, u.uFog.value);
  }

  shift(o: THREE.Vector3) {
    const a = this.buf.array;
    for (let i = 0; i < a.length; i += STRIDE) { a[i] += o.x; a[i + 1] += o.y; a[i + 2] += o.z; a[i + 18] += o.y; }
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, a.length); this.buf.needsUpdate = true;
  }
  clear() { this.end = 0; this.maxEnd.fill(0); for (let i = 3; i < this.buf.array.length; i += STRIDE) this.buf.array[i] = -1e6; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.buf.array.length); this.buf.needsUpdate = true; this.mesh.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); releaseTextures(); }
}
