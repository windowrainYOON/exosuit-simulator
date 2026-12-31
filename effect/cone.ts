// Vapour of fast flight, as in photographs of jets: near the speed of sound a cone of condensed air opens from the body and
// ends in a flat, sharp face (the shock), silky and streaked along its slope, with a second small one at the head; in a hard
// pull a cloud boils off the back. A small volume marched in the fragment shader, one draw call, no depth texture: the body is
// left out as a capsule. Local axes: +Z backward along the flight, +Y out of the wearer's back.
import * as THREE from 'three';
import { acquireTextures, fragHead, fragTop, premultiplied, readFog, releaseTextures, step, vertHead, vertTail, type Fx, type FxOptions } from './common';
import { Kind, Particles } from './particles';

const R = 1.9, Z0 = -0.5, Z1 = 1.75; // m: hull (a cylinder) round the vapour
const WHITE = new THREE.Color(0.95, 0.975, 1);
const vert = /* glsl */ `
  uniform vec2 uFog; varying vec3 vP; varying float vF;
  ${vertHead}
  void main() {
    vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vF = uFog.y > 0.0 ? 1.0 - smoothstep(uFog.x, uFog.y, -mv.z) : 1.0;
    gl_Position = projectionMatrix * mv;
    ${vertTail}
  }`;
const frag = (steps: number) => /* glsl */ `
  uniform vec3 uCam, uSun; uniform float uK, uG, uTime, uSeed; varying vec3 vP; varying float vF;
  ${fragHead}
  // A cone from its point at z 0 to its face at z = l, rim radius w.
  float cone(vec3 p, float l, float w, float sd) {
    float s = p.z / l; if (s <= 0.0 || s >= 1.0) return 0.0;
    float r = length(p.xy), a = atan(p.x, p.y) / 6.2832; // seam under the belly
    float lobe = n2(vec2(a * 1.7 + sd, 0.31 + uTime * 0.05)), rim = w * (0.62 + 0.55 * smoothstep(0.25, 0.75, lobe) + 0.1 * abs(p.y) / (r + 0.01));
    float e = rim * pow(s, 0.9) + 0.02, q = r / e; if (q >= 1.0) return 0.0;
    float silk = 0.45 + 1.1 * n2(vec2(a * 7.0 + sd * 3.0, q * 0.16 - uTime * 0.5)) * (0.55 + 0.9 * n2(vec2(a * 19.0 + sd, q * 0.3 - uTime * 0.9)));
    float slope = smoothstep(1.0, 0.72, q), core = mix(1.0, 0.45, smoothstep(0.75, 0.1, q)); // denser along the slope than inside
    float face = smoothstep(1.0, 0.965, s) * (0.3 + 1.2 * s * s);                        // thickens towards the face, then ends at once
    float tip = 1.0 - smoothstep(0.55, 1.3, r / w);
    return slope * core * face * silk * tip;
  }
  // The cloud over the back in a hard pull.
  float cloud(vec3 p) {
    float z = p.z + 0.35, n = n2(vec2(z * 0.34 - uTime * 1.7, p.x * 0.42 + p.y * 0.3)), m = n2(vec2(z * 0.9 - uTime * 2.6 + 0.4, p.y * 1.1 - p.x * 0.7));
    float top = 0.2 + 0.5 * smoothstep(0.0, 1.1, z) * (0.45 + 0.9 * n), b = 0.6 * n + 0.4 * m;
    float side = 1.0 - smoothstep(0.22, 0.62, abs(p.x) + 0.25 * (0.5 - m));
    return side * smoothstep(0.02, 0.12, p.y) * (1.0 - smoothstep(top * 0.55, top, p.y)) * smoothstep(0.0, 0.25, z) * (1.0 - smoothstep(0.9, 2.05, z + 0.5 * (0.5 - n))) * smoothstep(0.2, 0.62, b) * 1.7;
  }
  void main() {
    ${fragTop}
    vec3 rd = normalize(vP - uCam);
    // Way out of the hull.
    float A = max(dot(rd.xy, rd.xy), 1e-6), B = dot(vP.xy, rd.xy), C = dot(vP.xy, vP.xy) - ${(R * R).toFixed(3)};
    float far = (-B + sqrt(max(B * B - A * C, 0.0))) / A, tz = ((rd.z > 0.0 ? ${Z1.toFixed(2)} : ${Z0.toFixed(2)}) - vP.z) / (abs(rd.z) < 1e-5 ? 1e-5 : rd.z);
    if (tz > 0.0) far = min(far, tz);
    // The body: a capsule along Z; nothing is seen behind it.
    float rb = 0.19, cb = dot(vP.xy, vP.xy) - rb * rb, h = B * B - A * cb;
    if (h > 0.0) { float t = (-B - sqrt(h)) / A, z = vP.z + rd.z * t; if (t > 0.0 && z > -0.34 && z < 1.4) far = min(far, t); }
    float dt = far / ${steps}.0, t = dt * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))), T = 1.0; vec3 L = vec3(0.0);
    for (int i = 0; i < ${steps}; i++) {
      vec3 p = vP + rd * t; t += dt; float d = 0.0;
      if (uK > 0.01) d += uK * (5.5 * cone(p - vec3(0.0, 0.0, 0.12), 1.2, 1.45, uSeed) + 9.0 * cone(p - vec3(0.0, 0.04, -0.42), 0.42, 0.55, uSeed + 0.37));
      if (uG > 0.01) d += uG * 9.0 * cloud(p);
      if (d < 0.004) continue;
      float a = 1.0 - exp(-d * dt), lit = 0.5 + 0.5 * dot(normalize(p + vec3(0.0, 0.001, 0.0)) , uSun);
      L += T * a * mix(vec3(0.78, 0.80, 0.86), vec3(1.0, 0.99, 0.98), smoothstep(0.1, 0.75, lit)); T *= 1.0 - a;
      if (T < 0.03) break;
    }
    float o = (1.0 - T) * vF; gl_FragColor = vec4(L * vF, o);
  }`;

export class VapourCone implements Fx {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private time = 0; private k = 0; private want = 0; private g = 0; private wantG = 0;
  private m = new THREE.Matrix4(); private x = new THREE.Vector3(); private y = new THREE.Vector3(); private z = new THREE.Vector3(); private q = new THREE.Quaternion();
  constructor(private scene: THREE.Object3D, private p: Particles, o: FxOptions = {}) {
    const g = new THREE.CylinderGeometry(R, R, Z1 - Z0, 20, 1).rotateX(Math.PI / 2).translate(0, 0, (Z0 + Z1) / 2);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag(o.quality === 'low' ? 16 : 28), ...premultiplied, side: THREE.FrontSide,
      uniforms: { uTime: { value: 0 }, uK: { value: 0 }, uG: { value: 0 }, uSeed: { value: 0.2 }, uCam: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector2() }, uNoise: { value: acquireTextures().noise } } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 9; scene.add(this.mesh);
  }
  get strength() { return this.k; }
  /** Every frame: the shoulders, the unit flight direction, the way out of the back, whether the air condenses now, the cloud of a hard pull 0..1, how thick the vapour is. */
  set(at: THREE.Vector3, dir: THREE.Vector3, back: THREE.Vector3, on: boolean, pull = 0, thick = 1) {
    this.z.copy(dir).negate(); this.x.crossVectors(back, this.z); if (this.x.lengthSq() < 1e-6) this.x.set(1, 0, 0); this.x.normalize(); this.y.crossVectors(this.z, this.x);
    this.mesh.position.copy(at); this.mesh.quaternion.setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z));
    if (on && !this.want && this.k < 0.02) this.mesh.material.uniforms.uSeed.value = (this.mesh.material.uniforms.uSeed.value + 0.618) % 1; // no two alike
    this.want = on ? thick : 0; this.wantG = Math.max(0, Math.min(1, pull));
  }
  /** The pressure ring that breaks off as the cone forms: barely there. */
  ring(at: THREE.Vector3, dir: THREE.Vector3) {
    this.p.emit(Kind.ring, at.x, at.y, at.z, dir.x, dir.y, dir.z, 1, 1.5, 34, 0.7, 0, 0.3, WHITE, 0.14, 0, -1e5, 0.7);
  }
  update(dt: number, camera?: THREE.Camera) {
    const h = step(dt), u = this.mesh.material.uniforms; this.time = (this.time + h) % 100;
    this.k += (this.want - this.k) * Math.min(1, h * (this.want ? 9 : 3)); this.g += (this.wantG - this.g) * Math.min(1, h * (this.wantG > this.g ? 7 : 3));
    u.uTime.value = this.time; u.uK.value = this.k; u.uG.value = this.g; this.mesh.visible = this.k > 0.02 || this.g > 0.02;
    if (!this.mesh.visible) return;
    readFog(this.scene, u.uFog.value);
    this.q.copy(this.mesh.quaternion).invert(); u.uSun.value.set(0.35, 0.86, 0.36).normalize().applyQuaternion(this.q);
    if (camera) {
      (u.uCam.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld).sub(this.mesh.position).applyQuaternion(this.q);
      const c = u.uCam.value as THREE.Vector3; if (Math.hypot(c.x, c.y) < R && c.z > Z0 && c.z < Z1) this.mesh.visible = false; // the lens is inside it
    }
  }
  shift(o: THREE.Vector3) { this.mesh.position.add(o); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); releaseTextures(); }
}
