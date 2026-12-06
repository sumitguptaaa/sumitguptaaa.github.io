import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createBrain } from './brain.js';
import { DuotoneShader } from './duotone.js';
import { createLevels } from './levels.js';
import { StagePass } from './stage.js';

const canvas = document.getElementById('stage');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const VFOV = 25.4;
const HALF_TAN = Math.tan(THREE.MathUtils.degToRad(VFOV / 2));
// Where the camera sits on the cover, as a direction from the brain's centre.
const VIEW = new THREE.Vector3(0.55, 0.14, 0.8).normalize();
// How much of the screen the brain may span on the cover.
const FILL = { width: 0.78, height: 0.86 };
// Scrolling this many screens takes you from the cover to inside the brain.
const DIVE_SCREENS = 1.35;
// A caption fades in after this share of its section has passed, and out before the end.
const CAPTION = { in: 0.16, out: 0.86, slope: 14 };

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => t * t * (3 - 2 * t);

// A value that chases its target and overshoots a little: this is what makes the brain feel alive.
function spring(stiffness, damping) {
  return {
    x: 0,
    v: 0,
    step(target, dt) {
      this.v += ((target - this.x) * stiffness - this.v * damping) * dt;
      this.x += this.v * dt;
      return this.x;
    },
    rest() {
      this.x = 0;
      this.v = 0;
    },
  };
}

function showStill() {
  document.body.classList.add('no-webgl');
  document.body.style.setProperty('--still', `url("${canvas.dataset.still}")`);
}

async function start() {
  let renderer;
  let brain;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    brain = await createBrain(canvas.dataset.brain);
  } catch (error) {
    showStill();
    return;
  }
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  scene.add(brain.group);
  const camera = new THREE.PerspectiveCamera(VFOV, 1, 0.02, 80);
  camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(VIEW, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));

  const composer = new EffectComposer(renderer);
  const stage = new StagePass(scene, camera);
  composer.addPass(stage);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.3, 0.75));
  const duotone = new ShaderPass(DuotoneShader);
  composer.addPass(duotone);

  // The brain's apparent size from the cover camera, used to fit it to any screen shape.
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), VIEW).normalize();
  const up = new THREE.Vector3().crossVectors(VIEW, right);
  let spanX = 0;
  let spanY = 0;
  const point = new THREE.Vector3();
  for (let i = 0; i < brain.dustPosition.length; i += 3) {
    point.fromArray(brain.dustPosition, i);
    spanX = Math.max(spanX, Math.abs(point.dot(right)));
    spanY = Math.max(spanY, Math.abs(point.dot(up)));
  }
  // On a tall, narrow screen the brain is allowed to run past the sides, or it would look tiny.
  const coverDistance = (aspect) => Math.max(
    (2 * spanX) / ((aspect < 0.8 ? 1.5 : FILL.width) * 2 * HALF_TAN * aspect),
    (2 * spanY) / (FILL.height * 2 * HALF_TAN),
  );

  const { shared, gains } = brain;
  const base = { dust: gains.dust.value, somas: gains.somas.value, arms: gains.arms.value };
  const sections = [...document.querySelectorAll('[data-depth]')];
  const levels = sections.filter((s) => s.classList.contains('level'));

  const pointer = {
    target: new THREE.Vector2(0, 0),
    eased: new THREE.Vector2(0, 0),
    previous: new THREE.Vector2(0, 0),
    velocity: new THREE.Vector2(0, 0),
    inside: false,
  };
  const lean = { rx: spring(40, 6), ry: spring(40, 6), px: spring(30, 5.5), py: spring(30, 5.5), scale: spring(90, 7) };
  const pulse = { x: 0, y: 0, start: -100 };
  // The neurons go out of focus behind the bench. A spring pulls the focus, so it settles rather than snaps.
  const focus = spring(22, 6.5);
  const text = { shown: 0, levelPos: 0 };
  const glide = { scroll: window.scrollY, level: 0 };
  let world = null;
  let pixelHeight = 1000;
  let distance0 = 6;
  let queued = false;
  let last = performance.now();

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    // Sharp, but never more pixels than stay smooth: about 2.6 million.
    const dpr = Math.max(0.85, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (width * height))));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    shared.uAspect.value = camera.aspect;
    shared.uRes.value.set(width * dpr, height * dpr);
    shared.uPx.value = (height * dpr) / (2 * HALF_TAN);
    duotone.uniforms.uRes.value.set(width * dpr, height * dpr);
    pixelHeight = height * dpr;
    distance0 = coverDistance(camera.aspect);
  }

  // Fills in levelPos: where the screen's middle is between section centres, 0 (cover) to 5.
  function updateText() {
    const middle = window.innerHeight * 0.5;
    let index = 0;
    const centres = sections.map((section) => {
      const box = section.getBoundingClientRect();
      return box.top + box.height / 2 - middle;
    });
    while (index < centres.length - 1 && centres[index + 1] <= 0) index++;
    const gap = index < centres.length - 1 ? centres[index + 1] - centres[index] : 0;
    text.levelPos = index + (gap > 0 ? clamp01(-centres[index] / gap) : 0);
  }

  // Captions keep time with the scene, not with the scrollbar, so the two never disagree.
  function captions(at) {
    text.shown = 0;
    levels.forEach((level, i) => {
      const progress = clamp01(0.5 + at - (i + 1));
      level.style.setProperty('--p', progress.toFixed(4));
      const visible = Math.min(clamp01((progress - CAPTION.in) * CAPTION.slope), clamp01((CAPTION.out - progress) * CAPTION.slope));
      level.classList.toggle('on', visible > 0.5);
      text.shown = Math.max(text.shown, visible);
    });
  }

  function frame(now) {
    queued = false;
    const time = now / 1000;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const moving = !reducedMotion.matches;
    updateText();
    if (auto.on) stepAuto(dt);
    document.body.classList.toggle('below', window.scrollY > window.innerHeight * 0.25);
    // Scrolling arrives in steps; everything follows a glided copy of it instead.
    const follow = moving ? 1 - Math.exp(-dt * 6.5) : 1;
    // A fast scroll plays the journey quicker; it never jumps over it. The glide's speed is
    // capped, and the cap grows with the distance still to cover.
    const chase = (from, to, unit) => {
      const gap = to - from;
      const most = moving ? dt * (0.9 * unit + 0.22 * Math.abs(gap)) : Infinity;
      return from + Math.max(-most, Math.min(most, gap * follow));
    };
    glide.scroll = chase(glide.scroll, window.scrollY, window.innerHeight * 1.6);
    glide.level = chase(glide.level, text.levelPos, 1);
    // Past the last level the journey comes back out of the brain, to where it started.
    const out = ease(clamp01((glide.level - 5.3) / 0.65));
    const viewport = window.innerHeight;
    const scrollable = Math.max(1, document.documentElement.scrollHeight - viewport);
    const diveLength = Math.min(viewport * DIVE_SCREENS, scrollable);
    const dive = ease(clamp01(glide.scroll / diveLength));
    const deep = clamp01((glide.scroll - diveLength) / Math.max(1, scrollable - diveLength));

    // The camera only ever travels along one line: from the cover position, through the brain.
    const inside = dive * (1 - out);
    const distance = THREE.MathUtils.lerp(THREE.MathUtils.lerp(distance0, 0.95, dive) - 1.5 * deep, distance0, out);
    camera.position.copy(VIEW).multiplyScalar(distance);

    // Mouse: position, speed, and how much the brain should play with it. Play fades out inside.
    pointer.eased.lerp(pointer.target, 1 - Math.exp(-dt * 9));
    pointer.velocity.lerp(
      pointer.eased.clone().sub(pointer.previous).divideScalar(dt).clampLength(0, 4),
      1 - Math.exp(-dt * 10),
    );
    pointer.previous.copy(pointer.eased);
    const play = (pointer.inside ? 1 : 0) * (1 - 0.75 * inside);
    shared.uHover.value += (play - shared.uHover.value) * (1 - Math.exp(-dt * 6));
    shared.uMouse.value.copy(pointer.eased);
    shared.uMouseVel.value.copy(moving ? pointer.velocity : pointer.velocity.set(0, 0));
    const pulseAge = time - pulse.start;
    shared.uPulse.value.set(pulse.x, pulse.y, moving && pulseAge < 2.4 ? pulseAge : -1);

    shared.uTime.value = moving ? time : 0;
    shared.uMotion.value = moving ? 1 : 0;
    shared.uSignal.value = moving ? THREE.MathUtils.lerp(1, 0.6, inside) : 0;
    shared.uFocus.value = Math.max(Math.abs(distance), 0.4);

    // The brain roams on its own, leans and drifts toward the cursor, and bounces when clicked.
    const drift = moving ? time : 0;
    const toward = moving ? play : 0;
    if (moving) {
      lean.ry.step(pointer.eased.x * 0.42 * toward, dt);
      lean.rx.step(-pointer.eased.y * 0.3 * toward, dt);
      lean.px.step(pointer.eased.x * 0.34 * toward, dt);
      lean.py.step(pointer.eased.y * 0.22 * toward, dt);
      lean.scale.step(0, dt);
    } else {
      Object.values(lean).forEach((s) => s.rest());
    }
    brain.group.rotation.y = drift * 0.035 + glide.scroll / viewport * 0.5 + lean.ry.x;
    brain.group.rotation.x = Math.sin(drift * 0.11) * 0.05 + lean.rx.x;
    brain.group.position.copy(right).multiplyScalar(Math.sin(drift * 0.13) * 0.14 * (1 - inside) + lean.px.x)
      .addScaledVector(up, Math.sin(drift * 0.17 + 1) * 0.09 * (1 - inside) + lean.py.x);
    brain.group.scale.setScalar(1 + lean.scale.x);

    // The chip world fades in at the brain's core, after the Model level, and the neurons
    // around it step back to become its backdrop.
    const core = world ? ease(clamp01((glide.level - 1.45) / 0.45)) * (1 - ease(clamp01((glide.level - 5.2) / 0.4))) : 0;
    // The ending plays on its own clock, so the captions follow whichever is further along.
    const scene = world ? world.update({ seconds: time, levelPos: glide.level, aspect: camera.aspect, pointer: pointer.eased, moving }) : 0;
    captions(scene > 4 ? Math.max(glide.level, scene) : glide.level);
    stage.fade = core;
    const soft = world ? clamp01((glide.level - 1.5) / 0.3) * (1 - clamp01((glide.level - 5.15) / 0.3)) : 0;
    stage.blur = Math.max(0, moving ? focus.step(soft, dt) : (focus.x = soft));

    // Inside the mass everything overlaps, so the light is turned down as the camera goes in.
    const backdrop = 1 - 0.6 * core;
    gains.arms.value = base.arms * THREE.MathUtils.lerp(1, 0.5, inside) * backdrop;
    gains.dust.value = base.dust * THREE.MathUtils.lerp(1, 0.45, inside) * backdrop;
    gains.somas.value = base.somas * THREE.MathUtils.lerp(1, 0.5, inside) * backdrop;

    duotone.uniforms.uTime.value = moving ? time : 0;
    duotone.uniforms.uScrim.value = text.shown;
    composer.render();
    if (moving) requestRender();
  }

  function requestRender() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(frame);
  }

  // Autoplay scrolls the page for the visitor, resting at each level long enough for what
  // happens there to play. Any scroll of their own takes over at once.
  const RESTS = [[1, 2.5], [2, 4], [3, 8.5], [4, 3.5], [4.5, 14]];
  const playButton = document.querySelector('.autoplay');
  const auto = { on: false, y: 0, rest: 0, next: 0 };
  function setAuto(on) {
    if (on && window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    auto.on = on;
    auto.y = window.scrollY;
    auto.rest = 0;
    auto.next = RESTS.findIndex(([at]) => at > text.levelPos + 0.02);
    playButton.setAttribute('aria-pressed', String(on));
    playButton.setAttribute('aria-label', on ? 'Pause' : 'Trace a thought');
    requestRender();
  }
  function stepAuto(dt) {
    const end = document.documentElement.scrollHeight - window.innerHeight;
    if (Math.abs(window.scrollY - auto.y) > 6 || auto.y >= end) return setAuto(false);
    if (auto.next >= 0 && auto.next < RESTS.length && text.levelPos >= RESTS[auto.next][0]) {
      auto.rest = RESTS[auto.next][1];
      auto.next++;
    }
    if (auto.rest > 0) {
      auto.rest -= dt;
      return;
    }
    auto.y = Math.min(end, auto.y + window.innerHeight * 0.42 * dt);
    window.scrollTo({ top: auto.y, behavior: 'instant' });
    auto.y = window.scrollY + (auto.y % 1);
  }
  playButton.addEventListener('click', () => setAuto(!auto.on));
  const takeOver = () => { if (auto.on) setAuto(false); };
  window.addEventListener('wheel', takeOver, { passive: true });
  window.addEventListener('touchmove', takeOver, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key) && event.target !== playButton) takeOver();
  });

  const toNdc = (event, out) => out.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);

  window.addEventListener('resize', () => { resize(); requestRender(); });
  window.addEventListener('scroll', requestRender, { passive: true });
  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    pointer.inside = true;
    toNdc(event, pointer.target);
    requestRender();
  });
  window.addEventListener('pointerdown', (event) => {
    if (event.target.closest('a, button')) return;
    const at = toNdc(event, new THREE.Vector2());
    pulse.x = at.x;
    pulse.y = at.y;
    pulse.start = performance.now() / 1000;
    lean.scale.v += 1.1;
    lean.px.v -= at.x * 1.2;
    lean.py.v -= at.y * 0.9;
    requestRender();
  });
  document.documentElement.addEventListener('pointerleave', () => { pointer.inside = false; requestRender(); });
  reducedMotion.addEventListener('change', requestRender);

  resize();
  requestRender();
  canvas.dataset.ready = 'true';

  // The cover is usable as soon as the brain is in; the level scenes arrive behind it.
  createLevels(canvas.dataset.levels, renderer).then((loaded) => {
    world = loaded;
    stage.worldScene = loaded.scene;
    stage.worldCamera = loaded.camera;
    canvas.dataset.levelsReady = 'true';
    requestRender();
  }).catch(() => {});
}

start();
