// What stands on the thread: one thing for every project.
import { $, $$, Pic, calm, clamp, dark, file, mend, onBeat, onLights, shake, take, wait, watch } from './core.js';
import { crow } from './crow.js';
import { FIGURES } from './figures.js';

// SENTINEL: horns that turn to whatever moves: the pointer, and when that rests, the crow
class Horns {
  constructor(part, cv) {
    this.part = part; this.cv = cv; this.g = cv.getContext('2d'); this.yaw = 30; this.pitch = 0; this.pics = new Map();
    addEventListener('pointermove', e => { if (this.on && e.pointerType !== 'touch') { this.mouse = [e.clientX, e.clientY]; this.when = performance.now(); } }, { passive: true });
    onBeat(() => this.beat());
    onLights(async (out, go) => { if (!this.near) return; if (!go) return this.few(out); this.pics.clear(); await this.few(out); this.last = ''; this.beat(); this.rest(out); });
  }
  async one(i, j, out) { const p = await take(`horns/${i}-${j}`, out); if (p && out === dark()) this.pics.set(`${i}-${j}`, p); }
  few(out) { return Promise.all([0, 5, 10, 15, 20].map(i => this.one(i, 0, out))); }
  async rest(out) { for (const j of [0, 1]) for (let k = 0; k < 21; k += 3) await Promise.all([0, 1, 2].map(d => this.one(k + d, j, out))); }
  async load() { if (this.near) return; this.near = true; await this.few(dark()); this.beat(); this.rest(dark()); }
  beat() {
    if (this.on) {
      const h = this.cv.getBoundingClientRect(), [x, y] = this.mouse && performance.now() - this.when < 4000 ? this.mouse : crow.where(), dx = x - h.left - h.width / 2, dy = y - h.top - h.height * .40;
      this.yaw += clamp((Math.atan2(dx, h.width * .5) * 180 / Math.PI - this.yaw) * .3, -13, 13); this.pitch = dy < -h.height * .16 ? 1 : dy > -h.height * .04 ? 0 : this.pitch;
    }
    const i = clamp(Math.round((this.yaw + 60) / 6), 0, 20); let best = null, d = 99; // the drawing nearest to where they point
    for (const n of this.pics.keys()) { const [a, p] = n.split('-').map(Number), q = Math.abs(a - i) + (p === this.pitch ? 0 : 1.5); if (q < d) { d = q; best = n; } }
    if (best && best !== this.last) { this.last = best; const im = this.pics.get(best); if (this.cv.width !== im.naturalWidth) { this.cv.width = im.naturalWidth; this.cv.height = im.naturalHeight; } this.g.drawImage(im, 0, 0); }
  }
  play() { this.on = true; } stop() { this.on = false; }
}

// UnwantedUser: a sheet on the thread, a lamp behind it, four who play cards. Whoever points at it is the fifth
const PLAY = [['smoker', 176, 1.02, false, ['smoker_arm']], ['bowler', 385, .96, false, []], ['lady', 612, .98, false, ['lady_arm']], ['cap', 822, 1.06, true, ['cap_arm']]];
class Sheet {
  constructor(part, cv) {
    this.part = part; this.cv = cv; this.g = cv.getContext('2d'); this.on = false; this.at = 500; this.in = 0; this.plan = []; this.lamp = 1; this.lean = [0, 0, 0, 0]; this.rest = 60; this.b = 0;
    this.out = Object.fromEntries(Object.entries(FIGURES).map(([n, L]) => [n, L.map(s => s.split(' ').map(p => p.split(',').map(Number)))]));
    this.ready = Object.fromEntries(Object.keys(this.out).map(n => [n, [0, 1, 2].map(v => this.path(n, v))])); // each outline three times, by an unsteady hand
    const point = e => { const r = cv.getBoundingClientRect(); this.goal = clamp((e.clientX - r.left) / r.width * 1000, 60, 940); };
    cv.parentElement.addEventListener('pointerenter', e => { point(e); this.at = this.goal; this.come(true); }); cv.parentElement.addEventListener('pointermove', point, { passive: true }); cv.parentElement.addEventListener('pointerleave', () => this.come(false));
    onBeat(b => this.beat(b)); onLights((out, go) => { if (go) this.draw(); }); new ResizeObserver(() => { this.size(); this.draw(); }).observe(cv);
  }
  path(n, v) {
    const p = new Path2D(); this.out[n].forEach((L, j) => { L.forEach(([x, y], i) => { const w = j ? .8 : 3.4, X = x + w * shake(i * .7, v + j * 9 + n.length), Y = y + w * shake(i * .7, v + j * 9 + 50 + n.length); if (i) p.lineTo(X, Y); else p.moveTo(X, Y); }); p.closePath(); }); return p;
  }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d); this.k = this.cv.width / 1000; }
  come(yes) { if (calm) { this.in = +yes; this.draw(); return; } this.want = yes; this.plan = yes ? [0, 0, 1, 0, [1], [0], [1]] : [[0], 0, 0, 1]; } // numbers: the lamp; in brackets: with the fifth there
  beat(b) {
    if (!this.on || calm) return; this.b = b;
    if (this.plan.length) { const s = this.plan.shift(); this.lamp = Array.isArray(s) ? s[0] : s; this.in = +Array.isArray(s); if (!this.plan.length) { this.lamp = 1; this.in = +!!this.want; } }
    else if (!this.want && --this.rest < 0) { this.rest = 90 + Math.random() * 60 | 0; this.goal = this.at = 280 + Math.random() * 440; this.come(true); setTimeout(() => { if (!this.cv.matches(':hover') && !this.cv.parentElement.matches(':hover')) this.come(false); }, 3400); } // nobody has pointed at it for a while
    if (this.goal) this.at += (this.goal - this.at) * .22;
    PLAY.forEach(([, x], i) => { const d = x - this.at, t = this.in ? Math.sign(d || 1) * .13 * Math.exp(-((d / 230) ** 2)) : 0; this.lean[i] += (t - this.lean[i]) * .3; });
    this.draw();
  }
  edge(v) { // the cloth: hung up at six places, and moved a little by the air
    const p = new Path2D(), t = this.b * .09, n = 60, H = 604; for (let i = 0; i <= n; i++) { const x = 14 + 972 * i / n, u = i / n * 5; const y = 7 + 13 * Math.abs(Math.sin(Math.PI * u)) ** .7 + 1.4 * shake(i * .6, v); if (i) p.lineTo(x, y); else p.moveTo(x, y); }
    for (let i = 0; i <= 26; i++) { const u = i / 26; p.lineTo(986 - 7 * u * Math.sin(t * .8 + u * 3) + 1.6 * shake(i * .5, v + 10), 8 + (H - 8) * u); } for (let i = n; i >= 0; i--) { const x = 14 + 972 * i / n; p.lineTo(x + 4 * Math.sin(t), H + 7 * Math.sin(i * .33 + t * 1.6) + 4 * Math.sin(i * .71 - t) + 1.6 * shake(i * .6, v + 20)); }
    for (let i = 26; i >= 0; i--) { const u = i / 26; p.lineTo(14 + 6 * u * Math.sin(t * .7 + u * 3.4) + 1.6 * shake(i * .5, v + 30), 8 + (H - 8) * u); } p.closePath(); return p;
  }
  draw() {
    if (!this.k) this.size(); const g = this.g, k = this.k, v = calm ? 0 : (this.b >> 1) % 3, out = dark(), t = this.b / 12, lit = this.lamp && this.cv.width; if (!this.cv.width) return;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, 1000, 640); const cloth = this.edge(v); g.lineJoin = g.lineCap = 'round';
    g.save(); if (!out && lit) { g.fillStyle = '#fff'; g.fill(cloth); }
    g.clip(cloth); g.strokeStyle = out ? '#fff' : lit ? '#000' : '#fff';
    if (out) { g.lineWidth = 1; for (let i = 0; i < 96; i++) { g.globalAlpha = (lit ? .16 : .05) + (lit ? .5 : .1) * Math.max(0, shake(i * .9, 7)) ** 1.5; g.beginPath(); for (let y = 0; y <= 620; y += 31) g.lineTo(20 + i * 10.1 + 5 * shake(y * .008 + i * .2, 3) + 3 * Math.sin(y * .008 + i * .3 + t), y); g.stroke(); } g.globalAlpha = 1; }
    else for (let i = 0; i < 17; i++) { const x = 40 + i * 57 + 26 * shake(i * 1.3, 5), L = 60 + 190 * Math.abs(shake(i * 2.1, 6)); g.lineWidth = lit ? 2.4 : 1.5; g.beginPath(); for (let j = 0; j <= 7; j++) g.lineTo(x + 3.2 * shake(j * .8 + i, v + 60), 22 + L * j / 7); g.stroke(); } // folds
    const put = (n, x, s, flip, lean, dy = 0) => { g.save(); g.translate(x, 640 + dy); g.rotate(lean); g.scale(s * .41 * (flip ? -1 : 1), s * .41); g.translate(-650, -1400); const p = this.ready[n][v]; g.fillStyle = '#000'; g.fill(p, 'evenodd'); if (out) { g.strokeStyle = '#fff'; g.lineWidth = 4.2; g.globalAlpha = lit ? 1 : .4; g.stroke(p); g.globalAlpha = .16; g.lineWidth = 17; g.stroke(p); } g.restore(); };
    if (lit || out) {
      if (this.in) put('fifth', this.at, 1.30, false, .02 * Math.sin(t * 1.4), 8);
      PLAY.forEach(([n, x, s, flip, arms], i) => { const l = this.lean[i] + .016 * Math.sin(t * (.9 + i * .13) + i * 2); put(n, x, s, flip, l); for (const a of arms) put(a, x, s, flip, l + (.03 + .03 * Math.sin(t * 1.1 + i * 1.7)) * (flip ? -1 : 1)); });
    }
    g.restore(); g.strokeStyle = '#fff'; g.lineWidth = out ? 1.4 : 2.2; if (out || !lit) g.stroke(cloth);
    g.fillStyle = '#000'; g.strokeStyle = '#fff'; g.lineWidth = 2.2; for (let i = 0; i <= 5; i++) { const x = 14 + 972 * i / 5 + (i ? i === 5 ? -9 : 0 : 9); g.beginPath(); g.rect(x - 5, 1, 10, 25); g.fill(); g.stroke(); } // pegs
  }
  load() { this.size(); this.draw(); } play() { this.on = true; } stop() { this.on = false; }
}

// Malware Analysis Reports: jars, and what is in them. A short film that goes round
class Loop {
  constructor(part, v) {
    this.v = v; this.name = v.dataset.name; this.codec = v.canPlayType('video/mp4; codecs="av01.0.04M.08"') ? 'av1' : 'h264'; mend(v, () => this.on && !calm);
    onLights(async (out, go) => { if (go && this.near) { const t = v.currentTime; this.src(out); await Promise.race([new Promise(r => v.addEventListener('loadeddata', r, { once: true })), wait(1200)]); try { v.currentTime = t; } catch { /* from the start */ } if (this.on && !calm) v.play().catch(() => {}); } });
  }
  src(out) { this.v.poster = file(`${out ? 'thread' : 'ink'}/${this.name}.webp`); this.v.src = file(`${out ? 'thread' : 'ink'}/${this.name}.${this.codec}.mp4`); this.v.preload = 'auto'; }
  load() { if (!this.near) { this.near = true; this.src(dark()); } }
  play() { this.on = true; if (!calm) this.v.play().catch(() => {}); } stop() { this.on = false; this.v.pause(); }
}

const KIND = { horns: Horns, sheet: Sheet, jars: Loop };
for (const el of $$('.part[data-scene]')) {
  const thing = $('.thing > *', el), s = new KIND[el.dataset.scene](el, thing);
  watch(el, '60% 0px', v => { if (v) s.load(); }); watch(el, '0px', v => { if (v) s.play(); else s.stop(); });
}
for (const c of $$('canvas[data-pics]')) new Pic(c, c.dataset.pics.split(' '));
