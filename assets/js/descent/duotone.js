import { Vector2, Vector3 } from 'three';

// The whole site is one colour: brightness is mapped onto this five-stop teal ramp.
export const RAMP = ['#010203', '#04171B', '#19555E', '#6CB4BB', '#DDF3F1'];

const srgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return new Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

export const DuotoneShader = {
  name: 'DuotoneShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new Vector2(1, 1) },
    uGain: { value: 1.0 },
    uGamma: { value: 0.92 },
    uGrain: { value: 0.055 },
    uScrim: { value: 0 },
    uC0: { value: srgb(RAMP[0]) },
    uC1: { value: srgb(RAMP[1]) },
    uC2: { value: srgb(RAMP[2]) },
    uC3: { value: srgb(RAMP[3]) },
    uC4: { value: srgb(RAMP[4]) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uRes;
    uniform float uGain;
    uniform float uGamma;
    uniform float uGrain;
    uniform float uScrim;
    uniform vec3 uC0;
    uniform vec3 uC1;
    uniform vec3 uC2;
    uniform vec3 uC3;
    uniform vec3 uC4;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    vec3 ramp(float t) {
      if (t < 0.22) return mix(uC0, uC1, t / 0.22);
      if (t < 0.5) return mix(uC1, uC2, (t - 0.22) / 0.28);
      if (t < 0.78) return mix(uC2, uC3, (t - 0.5) / 0.28);
      return mix(uC3, uC4, (t - 0.78) / 0.22);
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Where the captions sit, low on the left, the scene is dimmed so small type stays readable.
      l *= 1.0 - 0.94 * uScrim * smoothstep(0.7, 0.04, vUv.x) * smoothstep(0.85, 0.2, vUv.y);
      // The scene is linear light; the ramp was designed on display values.
      l = pow(clamp(l * uGain, 0.0, 1.0), uGamma / 2.2);
      float n = hash(floor(vUv * uRes) + floor(uTime * 24.0) * 17.0) - 0.5;
      vec3 col = ramp(l) + n * uGrain * (0.35 + 0.65 * l);
      gl_FragColor = vec4(col, 1.0);
    }`,
};
