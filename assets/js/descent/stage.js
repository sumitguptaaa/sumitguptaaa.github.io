import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// Draws the brain, then the bench on top of it. The bench has its own camera and scale, so
// each is rendered to its own target and the two are blended by "fade": solid objects cover
// the brain behind them, holograms add to it. "blur" throws the brain out of focus behind the
// bench, and the bench itself is sharpened a little.
export class StagePass extends Pass {
  constructor(brainScene, brainCamera) {
    super();
    this.brainScene = brainScene;
    this.brainCamera = brainCamera;
    this.worldScene = null;
    this.worldCamera = null;
    this.fade = 0;
    this.blur = 0;
    this.brainTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.worldTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, samples: 4 });
    this.soft = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.blurQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() } },
      vertexShader: QUAD_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap;
        uniform vec2 uStep;
        varying vec2 vUv;
        void main() {
          vec4 sum = texture2D(tMap, vUv) * 0.227;
          sum += (texture2D(tMap, vUv + uStep * 1.385) + texture2D(tMap, vUv - uStep * 1.385)) * 0.316;
          sum += (texture2D(tMap, vUv + uStep * 3.231) + texture2D(tMap, vUv - uStep * 3.231)) * 0.0703;
          gl_FragColor = sum;
        }`,
    }));
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: {
        tBrain: { value: null }, tSoft: { value: null }, tWorld: { value: null },
        uFade: { value: 0 }, uBlur: { value: 0 }, uTexel: { value: new THREE.Vector2() },
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tBrain;
        uniform sampler2D tSoft;
        uniform sampler2D tWorld;
        uniform float uFade;
        uniform float uBlur;
        uniform vec2 uTexel;
        varying vec2 vUv;
        void main() {
          vec3 brain = mix(texture2D(tBrain, vUv).rgb, texture2D(tSoft, vUv).rgb, uBlur);
          vec4 world = texture2D(tWorld, vUv);
          vec3 around = texture2D(tWorld, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tWorld, vUv - vec2(uTexel.x, 0.0)).rgb
            + texture2D(tWorld, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tWorld, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 sharp = max(world.rgb + 0.55 * (world.rgb - around * 0.25), 0.0);
          gl_FragColor = vec4(brain * (1.0 - world.a * uFade) + sharp * uFade, 1.0);
        }`,
    }));
  }

  setSize(width, height) {
    this.brainTarget.setSize(width, height);
    // Full multisampling on a very large canvas costs more than it shows.
    this.worldTarget.samples = width * height > 3e6 ? 2 : 4;
    this.worldTarget.setSize(width, height);
    for (const target of this.soft) target.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    this.quad.material.uniforms.uTexel.value.set(1 / width, 1 / height);
  }

  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.brainTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.brainScene, this.brainCamera);

    const showWorld = Boolean(this.worldScene) && this.fade > 0.002;
    if (showWorld) {
      renderer.setRenderTarget(this.worldTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(this.worldScene, this.worldCamera);
    }

    // Two rounds of a separable blur at half size; the second is wider.
    const blurred = this.blur > 0.004;
    if (blurred) {
      const { tMap, uStep } = this.blurQuad.material.uniforms;
      const [a, b] = this.soft;
      let source = this.brainTarget;
      for (const reach of [1.1, 2.6]) {
        for (const [target, x, y] of [[a, 1, 0], [b, 0, 1]]) {
          tMap.value = source.texture;
          uStep.value.set((x * reach * this.blur) / a.width, (y * reach * this.blur) / a.height);
          renderer.setRenderTarget(target);
          this.blurQuad.render(renderer);
          source = target;
        }
      }
    }

    const uniforms = this.quad.material.uniforms;
    uniforms.tBrain.value = this.brainTarget.texture;
    uniforms.tSoft.value = blurred ? this.soft[1].texture : this.brainTarget.texture;
    uniforms.tWorld.value = this.worldTarget.texture;
    uniforms.uFade.value = showWorld ? this.fade : 0;
    uniforms.uBlur.value = Math.min(1, this.blur * 1.6);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.brainTarget.dispose();
    this.worldTarget.dispose();
    for (const target of this.soft) target.dispose();
    this.blurQuad.dispose();
    this.quad.dispose();
  }
}
