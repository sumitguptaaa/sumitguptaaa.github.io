import * as THREE from 'three';

// The Binary level: the bytes of a real 176-byte Linux program, taken apart while you watch.
// A pass over the raw bytes sorts padding from content, then the headers are named, the code
// is disassembled a line at a time, the string is found and the two calls are recovered.
// Everything is one set of glyph quads; each glyph knows when it appears and when it is understood.

const COLS = 16;
const CELL = { w: 48, h: 72 };
const ROW = 2.15;
const GLYPH_H = 1.5;
const FONT = '500 58px "Martian Mono", ui-monospace, monospace';

const VERTEX = /* glsl */ `
  attribute vec3 aAt;
  attribute float aGlyph;
  attribute vec2 aWhen;
  attribute vec3 aLevel;
  uniform float uClock;
  varying vec2 vUv;
  varying float vBright;
  void main() {
    vUv = (vec2(mod(aGlyph, 16.0), 5.0 - floor(aGlyph / 16.0)) + uv) / vec2(16.0, 6.0);
    float seen = step(aWhen.x, uClock);
    float known = step(aWhen.y, uClock);
    float bright = mix(aLevel.x, mix(aLevel.y, aLevel.z, known), seen);
    bright += seen * 0.9 * exp(-max(uClock - aWhen.x, 0.0) / 0.22) * step(0.001, aWhen.x);
    bright += known * 1.1 * exp(-max(uClock - aWhen.y, 0.0) / 0.45);
    vBright = bright;
    vec3 p = aAt + vec3((position.x + 0.5), position.y * ${GLYPH_H.toFixed(2)}, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uGain;
  varying vec2 vUv;
  varying float vBright;
  void main() {
    gl_FragColor = vec4(vec3(texture2D(uAtlas, vUv).r * vBright * uGain * 1.5), 0.0);
  }
`;

let drawn = null;
const atlas = () => (drawn ??= drawAtlas());

async function drawAtlas() {
  await document.fonts.load(FONT).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = CELL.w * 16;
  canvas.height = CELL.h * 6;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 95; i++) {
    ctx.fillText(String.fromCharCode(32 + i), (i % 16 + 0.5) * CELL.w, (Math.floor(i / 16) + 0.52) * CELL.h);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

const glyphMaterial = (texture, clock, gain, blending) => new THREE.ShaderMaterial({
  uniforms: { uAtlas: { value: texture }, uClock: clock, uGain: gain },
  vertexShader: VERTEX,
  fragmentShader: FRAGMENT,
  depthTest: false,
  ...blending,
});

function glyphGeometry(at, glyph, when, level) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(new Float32Array(glyph), 1));
  geometry.setAttribute('aWhen', new THREE.InstancedBufferAttribute(new Float32Array(when), 2));
  geometry.setAttribute('aLevel', new THREE.InstancedBufferAttribute(new Float32Array(level), 3));
  geometry.instanceCount = glyph.length;
  return geometry;
}

// The last level: the serial console on the UART header, as it reads when a router of this
// kind is powered up with an adapter attached: bootloader, kernel, then a root shell.
// The flash layout adds up to the 8 MiB chip on the board.
export async function createTerminal(blending) {
  const texture = await atlas();
  const clock = { value: 0 };
  const gain = { value: 0 };
  const boot = ['/dev/ttyUSB0  115200 8N1', '', 'U-Boot 2018.09 (SPI flash boot)', 'DRAM:  128 MiB',
    'SF: Detected 25q64 with page size 256, total 8 MiB', 'Hit any key to stop autoboot:  0',
    '## Booting kernel from Legacy Image at 9f050000', '   Uncompressing Kernel Image ... OK',
    '[    0.000000] Linux version 4.14.221 (mips)', '[    0.000000] console [ttyS0] enabled',
    '[    0.412000] m25p80 spi0.0: 25q64 (8192 Kbytes)', '[    1.130000] VFS: Mounted root (squashfs) readonly',
    '[    3.870000] init: Console is alive', '', 'BusyBox v1.30.1 built-in shell (ash)'];
  const prompt = 'root@router:/# ';
  const session = [
    [prompt, 'id'],
    ['uid=0(root) gid=0(root)'],
    [prompt, 'cat /proc/mtd'],
    ['dev:    size   erasesize  name'],
    ['mtd0: 00040000 00010000 "u-boot"'],
    ['mtd1: 00010000 00010000 "u-boot-env"'],
    ['mtd2: 007a0000 00010000 "firmware"'],
    ['mtd3: 00010000 00010000 "art"'],
    [prompt],
  ];
  const at = [];
  const glyph = [];
  const when = [];
  const level = [];
  let width = 1;
  let row = 0;
  let t = 0.5;
  const put = (text, x, seen, levels, typed = 0) => {
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ' ') continue;
      at.push(x + i, -row * ROW, 0);
      glyph.push(text.charCodeAt(i) - 32);
      when.push(seen + i * typed, seen + i * typed + 0.6);
      level.push(...levels);
    }
    width = Math.max(width, x + text.length);
  };
  for (const line of boot) {
    put(line, 0, t, [0, 0.7, 0.36]);
    row++;
    t += line ? 0.2 : 0.45;
  }
  row += 0.6;
  t += 0.5;
  for (const [shown, typed] of session) {
    put(shown, 0, t, shown === prompt ? [0, 0.9, 0.6] : [0, 0.9, 0.5]);
    if (typed) {
      t += 0.45;
      put(typed, shown.length, t, [0, 1.4, 1.1], 0.07);
      t += typed.length * 0.07 + 0.5;
    } else {
      t += 0.16;
    }
    row++;
  }
  const size = { w: width, h: row * ROW };
  const mesh = new THREE.Mesh(glyphGeometry(at, glyph, when, level), glyphMaterial(texture, clock, gain, blending));
  mesh.frustumCulled = false;
  mesh.position.set(-size.w / 2, size.h / 2 - ROW / 2, 0);
  mesh.renderOrder = 10;
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    size,
    END: t + 2,
    set(seconds, strength) {
      clock.value = seconds;
      gain.value = strength;
      group.visible = strength > 0.004;
    },
  };
}

export async function createHex(data, blending) {
  const bytes = data.bytes.match(/../g).map((pair) => parseInt(pair, 16));
  const texture = await atlas();
  const clock = { value: 0 };
  const gain = { value: 0 };
  const material = glyphMaterial(texture, clock, gain, blending);
  const group = new THREE.Group();
  let mesh = null;
  let wide = null;
  const size = { w: 1, h: 1 };

  // When each note is written, and so when its bytes are understood.
  const noteAt = data.notes.map((note, i) => (i < 3 ? 2.9 + i * 0.85 : 5.5 + (i - 3) * 0.6));
  const resultAt = noteAt[noteAt.length - 1] + 1.2;
  const END = resultAt + 2.5;

  function build(isWide) {
    const at = [];
    const glyph = [];
    const when = [];
    const level = [];
    const put = (text, x, y, z, seen, known, levels, typed = 0) => {
      for (let i = 0; i < text.length; i++) {
        if (text[i] === ' ') continue;
        at.push(x + i, -y * ROW, z);
        glyph.push(text.charCodeAt(i) - 32);
        when.push(seen + i * typed, known);
        level.push(...levels);
      }
    };
    const left = isWide ? 6 : 0;
    const byteX = (col) => left + col * 3 + (col >= 8 ? 1 : 0);
    const rows = Math.ceil(bytes.length / COLS);

    bytes.forEach((value, i) => {
      const row = Math.floor(i / COLS);
      const note = data.notes.findLast((n) => i >= n[0] && i < n[0] + n[1]);
      const index = data.notes.indexOf(note);
      const plain = note[2] === 'header';
      const final = value === 0 && plain ? 0.13 : plain ? 0.42 : 1.0;
      put(value.toString(16).padStart(2, '0'), byteX(i % COLS), row, 0, 0.35 + i / 90, noteAt[index],
        [0.3, value === 0 ? 0.14 : 0.4, final]);
    });
    if (isWide) {
      for (let row = 0; row < rows; row++) put((row * COLS).toString(16).padStart(4, '0'), 0, row, 0, 0, 0, [0.2, 0.2, 0.2]);
    }

    const listX = isWide ? byteX(COLS - 1) + 6 : 0;
    const listY = isWide ? 0 : rows + 1;
    data.notes.forEach((note, i) => {
      const line = `${note[0].toString(16).padStart(4, '0')}  ${note[3]}`;
      put(line, listX, listY + i, 0.6, noteAt[i], noteAt[i] + 0.5, [0, 0.95, note[2] === 'header' ? 0.5 : 0.8], 0.016);
    });
    const resultY = isWide ? data.notes.length + 1.2 : listY + data.notes.length + 1;
    data.result.forEach((line, i) => put(line, isWide ? listX : 0, resultY + i, 1.2, resultAt + i * 0.7, resultAt + i * 0.7, [0, 1.5, 1.5], 0.02));

    size.w = isWide ? listX + 35 : byteX(COLS - 1) + 2;
    size.h = (resultY + data.result.length) * ROW;

    const geometry = glyphGeometry(at, glyph, when, level);
    if (mesh) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.position.set(-size.w / 2, size.h / 2 - ROW / 2, 0);
    mesh.renderOrder = 10;
    group.add(mesh);
  }

  return {
    group,
    size,
    END,
    layout(isWide) {
      if (isWide !== wide) build(isWide);
      wide = isWide;
    },
    set(seconds, strength) {
      clock.value = seconds;
      gain.value = strength;
      group.visible = strength > 0.004;
    },
  };
}
