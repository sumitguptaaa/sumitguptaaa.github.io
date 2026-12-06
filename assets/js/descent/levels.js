import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createHex, createTerminal } from './hex.js';

// The bench at the core of the brain: an opened router board on a mat, with its network
// cables and a passive tap, UART wiring, a probe and an oscilloscope. One still life and one
// camera that moves between four shots; the Binary shot looks away from the bench, at a sheet
// of bytes. Everything is grey; the duotone pass gives it its colour.

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Light that adds to the picture and leaves alpha alone, so the brain still shows around it.
const hologram = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  depthWrite: false,
  transparent: true,
};

// key: [grey, metalness, roughness]
const SURFACES = {
  fr4: [0.07, 0, 0.6],
  trace: [0.058, 0, 0.26],
  pad: [0.8, 1, 0.3],
  silk: [0.5, 0, 0.8],
  gold: [0.8, 1, 0.25],
  tin: [0.62, 1, 0.34],
  steel: [0.5, 1, 0.26],
  ic: [0.02, 0, 0.5],
  mark: [0.17, 0, 0.7],
  mlcc: [0.2, 0, 0.6],
  plastic: [0.028, 0, 0.4],
  plug: [0.3, 0, 0.2],
  rubber: [0.03, 0, 0.8],
  cable_a: [0.035, 0, 0.55],
  cable_b: [0.13, 0, 0.55],
  cable_c: [0.3, 0, 0.55],
  wire_a: [0.5, 0, 0.5],
  wire_b: [0.16, 0, 0.5],
  wire_c: [0.04, 0, 0.5],
  shell: [0.085, 0, 0.55],
  fascia: [0.035, 0, 0.5],
  button: [0.3, 0, 0.5],
  knob: [0.16, 0, 0.45],
  glass: [0.008, 0, 0.06],
};
const DECALS = { trace: 1, pad: 2, silk: 3, mark: 3, label: 3, soc_bus: 2 };
const UART_LINE = 'below the abstraction.\n';

const LED_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// uMode 0 is steady, 1 flickers with traffic. Each light has its own rhythm, from where it sits.
const LED_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uMode;
  varying vec3 vWorld;
  void main() {
    float id = dot(floor(vWorld * 1.3 + 0.5), vec3(12.9898, 78.233, 37.719));
    float beat = floor(uTime * 11.0 + fract(sin(id) * 43758.5453) * 7.0);
    float flicker = step(0.42, fract(sin(id + beat * 3.17) * 43758.5453));
    gl_FragColor = vec4(vec3(2.4 * mix(1.0, flicker, uMode)), 1.0);
  }
`;

const SCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The scope shows the board's TX line: 8N1 frames, idle high, least significant bit first.
const SCREEN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOn;
  uniform float uChars[${UART_LINE.length}];
  varying vec2 vUv;

  float level(float k) {
    float f = mod(k, 10.0);
    float code = uChars[int(mod(floor(k / 10.0), ${UART_LINE.length}.0))];
    float bit = mod(floor(code / exp2(f - 1.0)), 2.0);
    return f < 0.5 ? 0.0 : f > 8.5 ? 1.0 : bit;
  }

  void main() {
    vec2 g = vUv * vec2(12.0, 8.0);
    vec2 cell = abs(fract(g) - 0.5);
    float grid = max(smoothstep(0.47, 0.5, cell.x), smoothstep(0.47, 0.5, cell.y)) * 0.1;

    float t = vUv.x * 32.0 + floor(uTime * 0.9) * 30.0 - 4.0;
    float k = floor(t);
    float here = mix(0.34, 0.66, level(k));
    float before = mix(0.34, 0.66, level(k - 1.0));
    float d = abs(vUv.y - here);
    float edge = step(fract(t), 0.06) * step(min(here, before) - 0.004, vUv.y) * step(vUv.y, max(here, before) + 0.004);
    float trace = max(smoothstep(0.012, 0.004, d), edge);
    float glow = smoothstep(0.07, 0.0, d) * 0.12;
    float bars = step(0.93, vUv.y) * 0.05 + step(vUv.y, 0.06) * 0.05;
    float frame = step(0.012, vUv.x) * step(vUv.x, 0.988) * step(0.02, vUv.y) * step(vUv.y, 0.98);
    gl_FragColor = vec4(vec3(uOn * frame * (0.02 + grid + bars + glow + trace * 1.7)), 1.0);
  }
`;

export async function createLevels(baseUrl, renderer) {
  const textures = new THREE.TextureLoader();
  const [meta, buffer, binary, dieMap, boardMap, matMap] = await Promise.all([
    fetch(`${baseUrl}/levels.json`).then((r) => r.json()),
    fetch(`${baseUrl}/levels.bin`).then((r) => r.arrayBuffer()),
    fetch(`${baseUrl}/binary.json`).then((r) => r.json()),
    textures.loadAsync(`${baseUrl}/die.png`),
    textures.loadAsync(`${baseUrl}/board.png`),
    textures.loadAsync(`${baseUrl}/mat.png`),
  ]);
  dieMap.colorSpace = THREE.SRGBColorSpace;
  dieMap.anisotropy = renderer.capabilities.getMaxAnisotropy();

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.17;
  pmrem.dispose();
  scene.fog = new THREE.FogExp2(0x000000, 0.013);

  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.fromArray(meta.sun).multiplyScalar(70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 10, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  scene.add(sun);
  // A low light from the far side picks out edges that the sun leaves dark.
  const rim = new THREE.DirectionalLight(0xffffff, 0.55);
  rim.position.set(30, 14, -40);
  scene.add(rim);

  const time = { value: 0 };
  const packets = { value: 1 };
  const screenOn = { value: 0 };

  const surface = (key, extra = {}) => {
    const [value, metalness, roughness] = SURFACES[key];
    return new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(value), metalness, roughness, ...extra });
  };

  // Network cables carry frames: a short flickering preamble, then the body.
  const cable = (key, direction, scale = 1, extra = {}, phased = 0) => {
    const material = surface(key, extra);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time;
      shader.uniforms.uPackets = packets;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aRun;\nvarying vec2 vRun;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = aRun;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uPackets;\nvarying vec2 vRun;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float along = mod(vRun.x * ${(direction * scale).toFixed(1)} - uTime * 5.5 + ${(direction * 3.7 + 11).toFixed(1)} + vRun.y * ${phased.toFixed(1)}, 9.0);
          float body = step(0.5, along) * step(along, 1.5);
          float preamble = step(along, 0.5) * step(0.5, fract(along * 8.0));
          totalEmissiveRadiance += vec3((body + preamble) * uPackets * 1.0);`);
    };
    return material;
  };

  const led = (mode) => new THREE.ShaderMaterial({
    uniforms: { uTime: time, uMode: { value: mode } },
    vertexShader: LED_VERTEX,
    fragmentShader: LED_FRAGMENT,
  });

  const special = {
    mat: () => new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(0.03), roughness: 0.62, map: matMap, transparent: true }),
    board: () => new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(0.085), roughness: 0.46, map: boardMap }),
    mask: () => surface('trace'),
    // The die is at work: cells switch all over the core and a clock edge sweeps across it.
    die: () => {
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setScalar(0.6), map: dieMap, metalness: 0.6, roughness: 0.3,
        emissive: new THREE.Color().setScalar(1), emissiveMap: dieMap, emissiveIntensity: 0.12,
      });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            vec2 at = vEmissiveMapUv;
            float core = step(0.15, at.x) * step(at.x, 0.85) * step(0.15, at.y) * step(at.y, 0.85);
            vec2 cell = floor(at * vec2(64.0, 96.0));
            float beat = floor(uTime * 6.0 + fract(sin(cell.y * 7.13) * 91.7) * 4.0);
            float busy = step(0.86, fract(sin(dot(cell + beat * 0.61, vec2(12.9898, 78.233))) * 43758.5453));
            float edge = smoothstep(0.035, 0.0, abs(fract(at.x * 0.7 + at.y * 0.3 - uTime * 0.22) - 0.5));
            totalEmissiveRadiance += texture2D(emissiveMap, at).rgb * core * (busy * 1.5 + edge * 0.9);`);
      };
      return material;
    },
    screen: () => new THREE.ShaderMaterial({
      uniforms: { uTime: time, uOn: screenOn, uChars: { value: [...UART_LINE].map((c) => c.charCodeAt(0)) } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: SCREEN_FRAGMENT,
    }),
    cable_a: () => cable('cable_a', 1),
    cable_b: () => cable('cable_b', -1),
    cable_c: () => cable('cable_c', 1),
    soc_bus: () => cable('gold', -1, 34, { roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 9),
    led_on: () => led(0),
    led_link: () => led(0),
    led_act: () => led(1),
    probe: () => surface('shell'),
    lid: () => surface('tin'),
    lid_mark: () => surface('ic', { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    led_off: () => surface('plastic'),
  };

  const lid = new THREE.Group();
  scene.add(lid);
  for (const entry of meta.objects) {
    const packed = new Int16Array(buffer, entry.position.offset, entry.position.length);
    const position = new Float32Array(packed.length);
    for (let i = 0; i < packed.length; i++) position[i] = entry.centre[i % 3] + (packed[i] / 32767) * entry.scale;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(buffer, entry.normal.offset, entry.normal.length), 3, true));
    const Index = entry.index.type === 'uint16' ? Uint16Array : Uint32Array;
    geometry.setIndex(new THREE.BufferAttribute(new Index(buffer, entry.index.offset, entry.index.length), 1));
    if (entry.uv) {
      const uv = new THREE.BufferAttribute(new Float32Array(buffer, entry.uv.offset, entry.uv.length), 2);
      geometry.setAttribute(/^(cable|soc_bus)/.test(entry.name) ? 'aRun' : 'uv', uv);
    }
    if (entry.light) {
      const light = new Uint8Array(buffer, entry.light.offset, entry.light.length);
      const color = new Uint8Array(light.length * 3);
      for (let i = 0; i < light.length; i++) color.fill(light[i], i * 3, i * 3 + 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
    }
    const decal = DECALS[entry.name];
    const material = special[entry.name]
      ? special[entry.name]()
      : surface(entry.material, decal ? { polygonOffset: true, polygonOffsetFactor: -decal, polygonOffsetUnits: -decal } : {});
    if (entry.light && material.isMeshStandardMaterial) material.vertexColors = true;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = entry.name;
    mesh.castShadow = !decal && !['mat', 'board', 'screen', 'die', 'lid_mark'].includes(entry.name);
    mesh.receiveShadow = material.isMeshStandardMaterial;
    if (entry.name === 'mat') mesh.renderOrder = -1;
    if (entry.location) {
      lid.position.fromArray(entry.location);
      lid.add(mesh);
    } else {
      scene.add(mesh);
    }
  }

  const hex = await createHex(binary, hologram);
  scene.add(hex.group);
  let hexStart = null;
  const terminal = await createTerminal(hologram);
  scene.add(terminal.group);
  let terminalStart = null;
  // The console is a black window that closes over the chip as the camera reaches it.
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false, fog: false }));
  backing.renderOrder = 9;
  scene.add(backing);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.4, 400);
  const shots = ['protocol', 'binary', 'hardware'].map((name) => ({
    position: new THREE.Vector3().fromArray(meta.shots[name].position),
    target: new THREE.Vector3().fromArray(meta.shots[name].target),
    hfov: meta.shots[name].hfov,
  }));
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const axisX = new THREE.Vector3();
  const axisY = new THREE.Vector3();

  // The shots were framed for a wide screen. On a narrower one the view grows taller to keep
  // the width, up to a point; past that the camera backs away instead.
  const lens = (hfov, aspect) => {
    const tanH = Math.tan(THREE.MathUtils.degToRad(hfov / 2));
    const tanV = aspect >= 1.6 ? tanH / aspect : (tanH / 1.6) * Math.min(1.6 / aspect, 1.9);
    return { tanV, back: Math.max(1, Math.min(1.75, (tanH / (tanV * aspect)) ** 0.85)) };
  };

  // After Hardware the camera finds the main chip. Its lid comes off, the camera looks in at
  // the die and its wiring, then pushes into the die, where the console opens.
  const chip = lid.position.clone();
  const die = chip.clone().add(new THREE.Vector3(0, -0.12, 0));
  shots.push({ position: chip.clone().add(new THREE.Vector3(-1.5, 5.2, 4.8)), target: chip, hfov: 30 },
    { position: die.clone().add(new THREE.Vector3(0.1, 2.7, 1.4)), target: die, hfov: 40 },
    { position: die.clone().add(new THREE.Vector3(0, 0.75, 0.12)), target: die, hfov: 40 });
  const end = shots[shots.length - 1];
  const lidAway = new THREE.Vector3(-1.5, 1.7, 0.7);
  const lidTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0.2, 0.42));
  const level = new THREE.Quaternion();
  let lifted = -1;
  // levelPos runs 0 (cover) to 5 (console); the shots sit at these positions.
  const STOPS = [2, 3, 4, 4.36, 4.72, 5];
  const FINALE_SECONDS = 4.6;
  // The disassembly is written at its natural pace and played back quicker.
  const HEX_PACE = 1.6;
  let finale = 0;
  let playing = false;
  let clock = 0;
  let before = 2;
  function update({ seconds, levelPos, aspect, pointer, moving }) {
    // The ending is one animation, not a scrub: once the scroll passes Hardware it plays
    // through on its own clock (lid off, into the die, console), and rewinds if you go back.
    const dt = Math.min(0.1, Math.max(0, seconds - clock));
    clock = seconds;
    if (levelPos > 4.3) playing = true;
    else if (levelPos < 4.2) playing = false;
    finale = moving ? THREE.MathUtils.clamp(finale + (playing ? dt / FINALE_SECONDS : -dt / 2.2), 0, 1) : Number(playing);
    // After a rewind the camera walks back to wherever the scroll has got to; it never jumps.
    const wanted = Math.min(levelPos, 4);
    if (finale > 0) before = 4;
    else before = moving ? before + THREE.MathUtils.clamp(wanted - before, -dt * 2.5, dt * 2.5) : wanted;
    const pos = finale > 0 ? 4 + finale : before;
    let i = 0;
    while (i < STOPS.length - 2 && pos >= STOPS[i + 1]) i++;
    const u = (THREE.MathUtils.clamp(pos, 2, 5) - STOPS[i]) / (STOPS[i + 1] - STOPS[i]);
    const t = smooth(0.2, 0.8, u);
    position.lerpVectors(shots[i].position, shots[i + 1].position, t);
    target.lerpVectors(shots[i].target, shots[i + 1].target, t);
    const { tanV, back } = lens(THREE.MathUtils.lerp(shots[i].hfov, shots[i + 1].hfov, t), aspect);
    position.sub(target).multiplyScalar(back).add(target);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanV));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.position.copy(position);
    camera.lookAt(target);
    if (moving) {
      // A little parallax with the mouse.
      const reach = position.distanceTo(target);
      camera.matrixWorld.extractBasis(axisX, axisY, offset);
      // The console holds still: nothing to look around once it is up.
      const free = 1 - smooth(4.8, 4.9, pos);
      camera.position.addScaledVector(axisX, pointer.x * reach * 0.035 * free).addScaledVector(axisY, pointer.y * reach * 0.022 * free);
      camera.lookAt(target);
    }

    time.value = moving ? seconds : 0;
    screenOn.value = smooth(3.3, 3.75, levelPos);

    // The sheet of bytes hangs where the Binary shot looks, sized to the screen it is shown on.
    const wide = aspect >= 1.15;
    const shot = lens(shots[1].hfov, aspect);
    const reach = shots[1].position.distanceTo(shots[1].target) * shot.back;
    const viewH = 2 * reach * shot.tanV;
    hex.layout(wide);
    const fit = wide ? Math.min((0.92 * viewH * aspect) / hex.size.w, (0.76 * viewH) / hex.size.h) : (0.9 * viewH * aspect) / hex.size.w;
    hex.group.scale.setScalar(fit);
    hex.group.position.copy(shots[1].target);
    hex.group.lookAt(shots[1].position);
        hex.group.translateY(wide ? 0.02 * viewH : 0.5 * viewH - 0.1 * viewH - (hex.size.h * fit) / 2);
    if (levelPos > 2.62 && levelPos < 3.5) hexStart ??= seconds;
    else if (levelPos < 2.35 || levelPos > 3.7) hexStart = null;
    hex.set(moving ? (hexStart === null ? 0 : (seconds - hexStart) * HEX_PACE) : hex.END, smooth(2.4, 2.8, levelPos) * (1 - smooth(3.2, 3.6, levelPos)));

    // The console hangs where the last shot looks, to the right of the links on a wide screen.
    const last = lens(end.hfov, aspect);
    const lastReach = end.position.distanceTo(end.target) * last.back;
    const lastH = 2 * lastReach * last.tanV;
    const scale = wide ? Math.min((0.6 * lastH * aspect) / terminal.size.w, (0.8 * lastH) / terminal.size.h) : (0.9 * lastH * aspect) / terminal.size.w;
    terminal.group.scale.setScalar(scale);
    terminal.group.position.copy(end.target);
    terminal.group.lookAt(end.position);
    backing.position.copy(end.target);
    backing.quaternion.copy(terminal.group.quaternion);
    backing.scale.set(lastH * Math.max(aspect, 1) * 3, lastH * 3, 1);
    terminal.group.translateX(wide ? 0.13 * lastH * aspect : 0);
    terminal.group.translateY(wide ? 0.03 * lastH : 0.4 * lastH - (terminal.size.h * scale) / 2);
    if (pos > 4.92) terminalStart ??= seconds;
    else if (pos < 4.7) terminalStart = null;
    const lift = smooth(4.4, 4.6, pos);
    if (lift !== lifted) {
      lifted = lift;
      lid.position.copy(chip).addScaledVector(lidAway, lift);
      lid.quaternion.slerpQuaternions(level, lidTilt, lift);
      sun.shadow.needsUpdate = true;
    }
    const shown = smooth(4.86, 4.98, pos) * (1 - smooth(5.2, 5.5, levelPos));
    backing.material.opacity = shown;
    backing.visible = shown > 0.004;
    terminal.set(moving ? (terminalStart === null ? 0 : seconds - terminalStart) : terminal.END, shown);
    return pos;
  }

  return { scene, camera, update };
}
