import * as THREE from 'three';

// Shared by every brain material: drift, mouse play, and how light falls off with depth.
const COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform vec2 uMouse;
  uniform vec2 uMouseVel;
  uniform vec3 uPulse;
  uniform float uHover;
  uniform float uAspect;
  uniform float uFocus;
  uniform float uDepth;

  vec3 wobble(vec3 p) {
    float t = uTime;
    return uMotion * 0.016 * vec3(
      sin(t * 0.61 + p.y * 2.9 + p.z * 1.7),
      sin(t * 0.53 + p.z * 3.1 + p.x * 2.3),
      sin(t * 0.47 + p.x * 2.7 + p.y * 1.9));
  }

  // Mouse play, done on screen: points near the cursor are pushed aside and dragged
  // along with its movement, and a click sends out a ring. Returns the moved position
  // and how strongly the point should light up.
  vec4 play(vec4 clip, out float glow) {
    vec2 aspect = vec2(uAspect, 1.0);
    vec2 ndc = clip.xy / max(clip.w, 0.0001);
    vec2 d = (ndc - uMouse) * aspect;
    float r2 = dot(d, d);
    float near = uHover * exp(-r2 / 0.03);
    vec2 offset = normalize(d + 0.00001) * near * 0.085;
    offset += uMouseVel * aspect * uHover * exp(-r2 / 0.07) * 0.07;
    glow = near;
    if (uPulse.z >= 0.0) {
      vec2 dp = (ndc - uPulse.xy) * aspect;
      float x = (length(dp) - uPulse.z * 1.5) / 0.1;
      float ring = exp(-x * x) * exp(-uPulse.z * 1.5);
      offset += normalize(dp + 0.00001) * ring * 0.055;
      glow += ring;
    }
    clip.xy += offset / aspect * clip.w;
    return clip;
  }

  float depthFade(float dist) {
    return mix(1.0, 0.32, smoothstep(max(uFocus - uDepth, 0.0), uFocus + uDepth, dist));
  }
`;

// Signals. Every neuron fires on its own clock, set by its seed. A firing sends a pulse of
// light out along its arms; on alternate cycles the pulse runs inward instead, as if it
// had arrived from another neuron. Needs uTime and uPathMax declared by the shader using it.
const SIGNAL = /* glsl */ `
  // How fast a pulse travels along an arm, and how many seconds a neuron waits between firings.
  #define SIGNAL_SPEED 0.45
  #define FIRE_EVERY_MIN 55.0
  #define FIRE_EVERY_MAX 130.0

  // x: seconds since the neuron's cycle began, y: 1 on outward cycles and 0 on inward ones.
  vec2 firing(float seed) {
    float period = mix(FIRE_EVERY_MIN, FIRE_EVERY_MAX, fract(seed * 7.31 + 0.13));
    float cycle = uTime / period + seed * 13.0;
    return vec2(fract(cycle) * period, mod(floor(cycle), 2.0));
  }

  // Pulse strength at a point "path" along an arm, measured from the cell body.
  float signalAt(float path, float seed) {
    vec2 f = firing(seed);
    float head = f.x * SIGNAL_SPEED;
    float behind = mix(path - (uPathMax - head), head - path, f.y);
    return smoothstep(-0.015, 0.0, behind) * exp(-max(behind, 0.0) / 0.1);
  }

  // The cell body flashes as it fires, or as an inward pulse reaches it.
  float somaFlash(float seed) {
    vec2 f = firing(seed);
    float since = mix(f.x - uPathMax / SIGNAL_SPEED, f.x, f.y);
    return step(0.0, since) * exp(-since / 0.45);
  }
`;

const POINT_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aBright;
  uniform float uPx;
  uniform float uGain;
  uniform float uMaxPx;
  varying float vBright;
  ${COMMON}
  #ifdef SOMA
    attribute float aSeed;
    uniform float uPathMax;
    uniform float uSignal;
    ${SIGNAL}
  #endif
  void main() {
    vec4 mv = modelViewMatrix * vec4(position + wobble(position), 1.0);
    float dist = max(-mv.z, 0.02);
    float glow;
    vec4 clip = play(projectionMatrix * mv, glow);
    float size = aSize * uPx / dist;
    float flash = 0.0;
    #ifdef SOMA
      flash = uSignal * somaFlash(aSeed);
    #endif
    // Below one pixel a point cannot shrink any further, so it dims instead.
    // Right up against the lens it fades out, so nothing balloons in the foreground.
    vBright = aBright * uGain * depthFade(dist) * (1.0 + 0.9 * glow + 2.2 * flash) * min(1.0, size * size)
      * smoothstep(0.08, 0.7, dist);
    gl_PointSize = clamp(size, 1.0, uMaxPx) * (1.0 + 0.35 * glow + 0.45 * flash);
    gl_Position = mv.z > -0.03 ? vec4(2.0, 2.0, 2.0, 1.0) : clip;
  }
`;

// Dust reads as tiny shards, cell bodies as diamonds.
const POINT_FRAGMENT = /* glsl */ `
  varying float vBright;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.36, abs(c.x) + abs(c.y));
    gl_FragColor = vec4(vec3(vBright * a), 1.0);
  }
`;

// Each neuron arm segment is a camera-facing ribbon, so its width holds up on any screen.
const ARM_VERTEX = /* glsl */ `
  attribute vec3 aA;
  attribute vec3 aB;
  attribute vec2 aBright;
  attribute vec2 aPath;
  attribute float aSeed;
  uniform vec2 uRes;
  uniform float uPx;
  uniform float uGain;
  uniform float uWidth;
  uniform float uMaxPx;
  uniform float uPathMax;
  uniform float uSignal;
  varying float vBright;
  varying float vSide;
  varying float vPath;
  varying float vSeed;
  varying float vLit;
  ${COMMON}
  ${SIGNAL}
  void main() {
    vec4 ca = projectionMatrix * modelViewMatrix * vec4(aA + wobble(aA), 1.0);
    vec4 cb = projectionMatrix * modelViewMatrix * vec4(aB + wobble(aB), 1.0);
    vSide = position.y;
    vPath = mix(aPath.x, aPath.y, position.x);
    vSeed = aSeed;
    if (ca.w < 0.03 || cb.w < 0.03) {
      vBright = 0.0;
      vLit = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float glow_a;
    float glow_b;
    ca = play(ca, glow_a);
    cb = play(cb, glow_b);
    float glow = mix(glow_a, glow_b, position.x);
    vec2 half_res = uRes * 0.5;
    vec2 dir = cb.xy / cb.w * half_res - ca.xy / ca.w * half_res;
    float len = length(dir);
    dir = len > 0.0001 ? dir / len : vec2(1.0, 0.0);
    vec4 clip = mix(ca, cb, position.x);
    float true_width = uWidth * uPx / clip.w;
    // The arm swells where a pulse is passing.
    float width = clamp(true_width, 1.3, uMaxPx) * (1.0 + 0.3 * glow + 1.1 * uSignal * signalAt(vPath, aSeed));
    clip.xy += vec2(-dir.y, dir.x) * position.y * 0.5 * width / half_res * clip.w;
    gl_Position = clip;
    float fade = depthFade(clip.w) * smoothstep(0.03, 0.35, clip.w);
    vBright = mix(aBright.x, aBright.y, position.x) * uGain * fade * (1.0 + 0.8 * glow) * min(1.0, true_width / 1.3);
    vLit = uSignal * fade * (1.0 + glow);
  }
`;

const ARM_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPathMax;
  varying float vBright;
  varying float vSide;
  varying float vPath;
  varying float vSeed;
  varying float vLit;
  ${SIGNAL}
  void main() {
    // Electricity is never steady: the pulse flickers along its length.
    float pulse = signalAt(vPath, vSeed) * (0.72 + 0.28 * sin(uTime * 19.0 + vPath * 55.0 + vSeed * 80.0));
    gl_FragColor = vec4(vec3((vBright + 1.15 * vLit * pulse) * (1.0 - vSide * vSide)), 1.0);
  }
`;

const additive = {
  blending: THREE.AdditiveBlending,
  depthTest: false,
  depthWrite: false,
  transparent: true,
};

export async function createBrain(baseUrl) {
  const [meta, buffer] = await Promise.all([
    fetch(`${baseUrl}.json`).then((r) => r.json()),
    fetch(`${baseUrl}.bin`).then((r) => r.arrayBuffer()),
  ]);

  const positions = (name) => {
    const src = new Int16Array(buffer, meta[name].offset, meta[name].length);
    const out = new Float32Array(src.length);
    const k = meta.scale / 32767;
    for (let i = 0; i < src.length; i++) out[i] = src[i] * k;
    return out;
  };
  const bytes = (name, top) => {
    const src = new Uint8Array(buffer, meta[name].offset, meta[name].length);
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = (src[i] / 255) * top;
    return out;
  };

  const shared = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uMouse: { value: new THREE.Vector2(9, 9) },
    uMouseVel: { value: new THREE.Vector2(0, 0) },
    uPulse: { value: new THREE.Vector3(0, 0, -1) },
    uHover: { value: 0 },
    uAspect: { value: 1 },
    uFocus: { value: 5 },
    uDepth: { value: 1.6 },
    uPx: { value: 1000 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uSignal: { value: 1 },
    uPathMax: { value: meta.pathMax },
  };
  const gains = { dust: { value: 0.6 }, somas: { value: 0.7 }, arms: { value: 0.5 } };

  const pointCloud = (position, size, bright, gain, maxPx, seed) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geometry.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
    if (seed) geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, uGain: gain, uMaxPx: { value: maxPx } },
      defines: seed ? { SOMA: '' } : {},
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      ...additive,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  };

  // Sizes are stored as radii; a point sprite is sized by its width.
  const dustPosition = positions('dustPosition');
  const dust = pointCloud(dustPosition, bytes('dustSize', meta.sizeMax * 1.25), bytes('dustBright', 1), gains.dust, 9);
  const somas = pointCloud(positions('somaPosition'), bytes('somaSize', meta.sizeMax * 1.7), bytes('somaBright', 1),
    gains.somas, 40, bytes('somaSeed', 1));

  const segments = meta.counts.segments;
  const pairs = (a, b) => {
    const out = new Float32Array(segments * 2);
    for (let i = 0; i < segments; i++) {
      out[i * 2] = a[i];
      out[i * 2 + 1] = b[i];
    }
    return out;
  };
  const words = (name, top) => {
    const src = new Uint16Array(buffer, meta[name].offset, meta[name].length);
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = (src[i] / 65535) * top;
    return out;
  };
  const armGeometry = new THREE.InstancedBufferGeometry();
  armGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  armGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  armGeometry.setAttribute('aA', new THREE.InstancedBufferAttribute(positions('armA'), 3));
  armGeometry.setAttribute('aB', new THREE.InstancedBufferAttribute(positions('armB'), 3));
  armGeometry.setAttribute('aBright', new THREE.InstancedBufferAttribute(
    pairs(bytes('armBrightA', meta.armBrightMax), bytes('armBrightB', meta.armBrightMax)), 2));
  // Distance from the cell body at each end of the segment: this is what the signals travel along.
  armGeometry.setAttribute('aPath', new THREE.InstancedBufferAttribute(
    pairs(words('armPathA', meta.pathMax), words('armPathB', meta.pathMax)), 2));
  armGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(bytes('armSeed', 1), 1));
  armGeometry.instanceCount = segments;
  const arms = new THREE.Mesh(armGeometry, new THREE.ShaderMaterial({
    uniforms: { ...shared, uGain: gains.arms, uWidth: { value: 0.0075 }, uMaxPx: { value: 14 } },
    vertexShader: ARM_VERTEX,
    fragmentShader: ARM_FRAGMENT,
    side: THREE.DoubleSide,
    ...additive,
  }));
  arms.frustumCulled = false;

  const group = new THREE.Group();
  group.add(dust, arms, somas);

  return { group, shared, gains, dustPosition, counts: meta.counts };
}
