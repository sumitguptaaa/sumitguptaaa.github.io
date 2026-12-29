// The first thing one sees: the film. When its city has gone out, two things are left: a name in light bulbs, and the crow.
import { $, calm, clamp, dark, ease, file, lights, mend, onBeat, onFrame, onLights, phone, shake, take, wait, watch } from './core.js';
import { crow } from './crow.js';
import { thread } from './thread.js';

// the letters, bulb by bulb, every row a number; and where the plane they lie in is seen in the last picture of the film
const ROW = { S: 'fe 1ff 1ff 1c7 1c7 1c7 1c7 1c0 1c0 1fe 1ff ff 7 7 1c7 1c7 1c7 1c7 1ff 1ff fe', U: '1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1ff 1ff fe', M: '1e0f 1e0f 1f1f 1f1f 1f1f 1fbf 1fbf 1fbf 1fbf 1df7 1df7 1df7 1ce7 1ce7 1c07 1c07 1c07 1c07 1c07 1c07 1c07', I: '7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7', T: '1ff 1ff 1ff 38 38 38 38 38 38 38 38 38 38 38 38 38 38 38 38 38 38', G: 'fe 1ff 1ff 1c7 1c7 1c7 1c7 1c7 1c0 1c0 1df 1df 1df 1c7 1c7 1c7 1c7 1c7 1ff 1ff fe', P: '1fe 1ff 1ff 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1ff 1ff 1fe 1c0 1c0 1c0 1c0 1c0 1c0 1c0 1c0', A: 'fe 1ff 1ff 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1c7 1ff 1ff 1ff 1c7 1c7 1c7 1c7 1c7 1c7 1c7' };
const NAME = 'SUMITGUPTA', LEFT = [2, 13, 24, 39, 44, 59, 70, 81, 92, 103], V = [10.4339, .70726, 282.61, .120536, 10.2192, 381.697, .000548541, .000736583];
const seen = (c, r) => { const w = V[6] * c + V[7] * r + 1; return [(V[0] * c + V[1] * r + V[2]) / w, (V[3] * c + V[4] * r + V[5]) / w]; };
const FEET = [1716, 922], BIRD = { x: 1367, y: 392, w: 688, h: 608, cols: 5 }; // the crow in the film's last picture, and what its drawings show of that
const CHAIN = ['a', 'ab0', 'ab1', 'b', 'bc0', 'bc1', 'bc2', 'c', 'cd0', 'cd1', 'cd2', 'd']; // a: looks at the name, c: at us, d: at the loose bulb
const CELL = { a: 0, b: 3, c: 6, d: 9, ab0: 12, ab1: 13, bc0: 14, bc1: 15, bc2: 16, cd0: 17, cd1: 18, cd2: 19 };

class Hero {
  constructor(el) {
    this.el = el; this.cv = $('canvas', el); this.g = this.cv.getContext('2d'); this.at = 7; this.to = 'c'; this.bird = false; this.i = 0; this.m = 1; this.idle = 40; this.glow = 1; this.plan = []; this.live = false; this.lit = new Float32Array(10); this.bulbs = [];
    [...NAME].forEach((ch, l) => ROW[ch].split(' ').forEach((hex, r) => { const w = ch === 'M' ? 13 : ch === 'I' ? 3 : 9, n = parseInt(hex, 16); for (let k = 0; k < w; k++) if (n >> (w - 1 - k) & 1) this.bulbs.push({ l, r, c: LEFT[l] + k, x: 0, y: 0, u: 0, v: 0, q: Math.random() * 3 | 0 }); }));
    this.loose = this.bulbs.find(b => b.l === 9 && b.r === 4 && b.c === 111); this.halo = document.createElement('canvas'); this.on = true; watch(el, '0px', v => { this.on = v; });
    this.shape(); new ResizeObserver(() => { this.shape(); this.draw(); }).observe(el);
    onLights(async (out, go) => { const s = await take('bird', out); if (go) { this.sheet = s; this.draw(); } }); this.ready = take('bird').then(s => { this.sheet = s; this.draw(); });
    addEventListener('pointermove', e => { this.mouse = [e.clientX, e.clientY]; this.moved = performance.now(); if (e.pointerType !== 'touch') this.push = this.moved; }, { passive: true });
    onBeat(b => this.beat(b)); onFrame(t => this.frame(t));
  }
  // where everything is: on the film's last picture, and when it has come to rest
  shape() {
    const W = this.W = this.el.clientWidth, H = this.H = this.el.clientHeight, d = this.d = Math.min(devicePixelRatio || 1, 2), tall = this.tall = phone() || W < H * .95, S0 = Math.min(W / 1920, H / 960), x0 = (W - 1920 * S0) / 2, y0 = (H - 960 * S0) / 2;
    this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); this.halo.width = Math.ceil(W / 4); this.halo.height = Math.ceil(H / 4);
    const ground = Math.round(tall ? H * .765 : Math.min(H * .80, H * .5 + 40 + 280 * W * .86 / 1690)); let left; // in the middle, where there is height to spare
    if (tall) {
      const p = Math.min((W - 44) / 53, H * .37 / 47), x = (W - 53 * p) / 2 + p / 2, y = 88, s = Math.min((ground - y - 47 * p + 10) / 540, W * .94 / 688); left = phone() ? Math.min(40, Math.max(20, W * .056)) : W * .074;
      for (const b of this.bulbs) { const k = b.l > 4; b.x1 = b.x0 = x + (b.c - (k ? 59 : 1)) * p; b.y1 = b.y0 = y + (b.r + (k ? 26 : 0)) * p; }
      this.p0 = this.p1 = p; const bx = W / 2 - (BIRD.x + BIRD.w / 2 - FEET[0]) * s; this.b0 = this.b1 = [bx, ground, s];
    } else {
      const s = Math.min(W * .86 / 1690, (ground - 120) / 560), x = (W - 1690 * s) / 2 - 303 * s, y = ground - FEET[1] * s; left = x + 299 * s;
      for (const b of this.bulbs) { const [X, Y] = seen(b.c, b.r); b.x0 = x0 + X * S0; b.y0 = y0 + Y * S0; b.x1 = x + X * s; b.y1 = y + Y * s; }
      this.p0 = 9.45 * S0; this.p1 = 9.45 * s; this.b0 = [x0 + FEET[0] * S0, y0 + FEET[1] * S0, S0]; this.b1 = [x + FEET[0] * s, ground, s];
    }
    const e = this.el.style; e.setProperty('--ground', `${ground}px`); e.setProperty('--left', `${Math.round(left)}px`); e.setProperty('--feet', `${Math.round(this.b1[0])}px`); e.setProperty('--loose-x', `${Math.round(this.loose.x1)}px`); e.setProperty('--loose-y', `${Math.round(this.loose.y1)}px`);
    this.make(this.p1 * .345 * d); this.stale = true;
  }
  make(R) { // three bulbs that are on and three that are not: none of them quite round
    const n = Math.ceil(R * 2 + 6), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = n * 3; c.height = n * 2; this.dot = c; this.dn = n; this.dr = R;
    for (let k = 0; k < 6; k++) { g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.2832, r = (k > 2 ? R * .8 : R) * (1 + .11 * shake(i % 14 * .8, k + 3)); g.lineTo(n * (k % 3 + .5) + r * Math.cos(a), n * ((k > 2) + .5) + r * Math.sin(a)); } g.closePath(); if (k > 2) { g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = Math.max(1, R * .26); g.stroke(); } else { g.fillStyle = '#fff'; g.fill(); } }
  }
  scale() { return 1.5 * this.b1[2]; } // for the bird that flies, which is drawn smaller
  crow(here) { this.bird = here; if (here) this.at = 7; this.draw(); }
  draw() {
    const { g, d, dn: n } = this, out = dark(), e = ease(this.m), k = this.p0 + (this.p1 - this.p0) * e, z = k / this.p1 / d; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.W, this.H); if (!this.live) return;
    for (const b of this.bulbs) { b.X = b.x0 + (b.x1 - b.x0) * e + b.x; b.Y = b.y0 + (b.y1 - b.y0) * e + b.y; }
    if (out) this.wires(g, k); else {
      if (this.stale) { // the shine of all of them together, small and soft
        const h = this.halo.getContext('2d'), R = k * 1.5; h.clearRect(0, 0, this.W, this.H); const q = h.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, 'rgba(255,255,255,.017)'); q.addColorStop(.35, 'rgba(255,255,255,.0065)'); q.addColorStop(1, 'rgba(255,255,255,0)'); h.fillStyle = q;
        for (const b of this.bulbs) if (this.lit[b.l] > .5) { h.setTransform(1, 0, 0, 1, b.X / 4, b.Y / 4); h.fillRect(-R, -R, 2 * R, 2 * R); } h.setTransform(1, 0, 0, 1, 0, 0); this.stale = false;
      }
      g.globalAlpha = .9; g.drawImage(this.halo, 0, 0, this.halo.width * 4, this.halo.height * 4); g.globalAlpha = 1;
      const w = n * z; for (const b of this.bulbs) { const on = b === this.loose ? this.lit[9] > .5 && this.glow : this.lit[b.l] > .5; g.drawImage(this.dot, (b.q + (this.i >> 1)) % 3 * n, on ? 0 : n, n, n, b.X - w / 2, b.Y - w / 2, w, w); }
      if (this.glow > 1) this.spark(g, this.loose, k * 5);
    }
    if (this.bird && this.sheet) {
      const [x0, y0, s0] = this.b0, [x1, y1, s1] = this.b1, s = s0 + (s1 - s0) * e, x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e, p = CHAIN[this.at], c = CELL[p] + (p.length > 1 ? 0 : this.i % 3);
      g.globalCompositeOperation = 'lighten'; g.drawImage(this.sheet, c % BIRD.cols * BIRD.w, (c / BIRD.cols | 0) * BIRD.h, BIRD.w, BIRD.h, x + (BIRD.x - FEET[0]) * s, y + (BIRD.y - FEET[1]) * s, BIRD.w * s, BIRD.h * s); g.globalCompositeOperation = 'source-over';
    }
  }
  spark(g, b, R) { const q = g.createRadialGradient(b.X, b.Y, 0, b.X, b.Y, R); q.addColorStop(0, '#fff'); q.addColorStop(.25, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(b.X - R, b.Y - R, 2 * R, 2 * R); }
  wires(g, k) { // with the light off: what runs behind the bulbs
    const B = this.bulbs, P = new Path2D(), Q = new Path2D(), w = this.i % 3; let last = null; const j = (b, s) => shake(b.r * .9 + b.c * 1.7, s + w) * k * .16;
    for (const b of B) { if (last && last.l === b.l && last.r === b.r && last.c === b.c - 1) { P.moveTo(last.X, last.Y + j(last, 1)); P.lineTo(b.X, b.Y + j(b, 1)); } last = b; }
    if (!this.cols) { const m = new Map(B.map(b => [b.c * 100 + b.r, b])); this.cols = B.map(b => [b, m.get(b.c * 100 + b.r + 1)]).filter(p => p[1]); }
    for (const [a, b] of this.cols) { Q.moveTo(a.X + j(a, 5), a.Y); Q.lineTo(b.X + j(b, 5), b.Y); }
    g.strokeStyle = '#fff'; g.lineCap = 'round'; g.globalAlpha = .06; g.lineWidth = k * 1.7; g.stroke(Q); g.globalAlpha = .15; g.lineWidth = k * .62; g.stroke(Q); g.globalAlpha = .34; g.lineWidth = Math.max(.6, k * .1); g.stroke(P); g.globalAlpha = 1; g.lineWidth = Math.max(1, k * .17); g.stroke(Q); g.globalAlpha = 1; g.fillStyle = '#fff';
    for (const b of B) if ((b.q + b.r + b.c) % 3 === 0) { g.fillRect(b.X - k * .1, b.Y - k * .1, k * .2, k * .2); } if (this.glow > 1) this.spark(g, this.loose, k * 4);
  }
  frame(t) { // what moves smoothly: the way from the film to here, and bulbs that make room for the pointer
    if (!this.on || !this.live) return; let moving = false;
    if (this.t0) { this.m = clamp((t - this.t0) / 1900); if (this.m >= 1) this.t0 = 0; moving = this.stale = true; }
    if (this.push && !calm) {
      const r = this.cv.getBoundingClientRect(), mx = this.mouse[0] - r.left, my = this.mouse[1] - r.top, R = this.p1 * 7.5, fresh = t - this.moved < 1400; let all = 0;
      for (const b of this.bulbs) { const dx = b.x1 - mx, dy = b.y1 - my, q = dx * dx + dy * dy; let tx = 0, ty = 0; if (fresh && q < R * R) { const l = Math.sqrt(q) || 1, f = (1 - l / R) ** 2 * this.p1 * 3.4; tx = dx / l * f; ty = dy / l * f; } if (tx || b.x || b.y || b.u) { b.u = (b.u + (tx - b.x) * .13) * .80; b.v = (b.v + (ty - b.y) * .13) * .80; b.x += b.u; b.y += b.v; const e = Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.u); if (e < .04 && !tx) b.x = b.y = b.u = b.v = 0; all += e; } }
      if (all > .01) moving = true; else if (!fresh) this.push = 0;
    }
    if (moving) this.draw();
  }
  beat(b) {
    if (!this.on || !this.live) return; const now = performance.now();
    if (this.start) for (let l = 0; l < 10; l++) { const s = (now - this.start) / 1000 - .12 * l - .1, v = s < 0 ? 0 : s > .5 || calm ? 1 : [1, 0, 0, 1, 0, 1][s * 12 | 0] ?? 1; if (v !== this.lit[l]) { this.lit[l] = v; this.stale = true; } if (l === 9 && s > .6) this.start = 0; }
    if (calm) { this.draw(); return; }
    if (this.plan.length) this.glow = this.plan.shift(); else { this.glow = 1; if (this.hot ? Math.random() < .3 : Math.random() < .014) this.plan = [0, 2, 0, 0, 1, 0, 0, 0, 2, 1].slice(0, 4 + Math.random() * 7 | 0); }
    if (this.hot) this.to = 'd';
    else if (this.mouse && now - this.moved < 2500) { const r = this.el.getBoundingClientRect(), x = this.mouse[0] - r.left - this.b1[0], s = this.b1[2] * 480; this.to = x > -s * .55 && this.mouse[1] - r.top > this.b1[1] - s * 1.1 ? 'c' : x > -s * 1.1 ? 'b' : 'a'; }
    else if (--this.idle < 0) { this.idle = 30 + Math.random() * 60 | 0; const q = Math.random(); this.to = q < .5 ? 'c' : q < .72 ? 'a' : q < .86 ? 'b' : 'd'; if (this.to === 'd' && !this.plan.length) this.plan = [0, 2, 0, 0, 0, 2, 0, 1]; }
    const goal = CHAIN.indexOf(this.to); if (this.at !== goal) this.at += Math.sign(goal - this.at); if (b % 2 === 0) this.i++;
    this.draw();
  }
  begin(film) { this.live = true; if (film && !this.tall && !calm) { this.lit.fill(1); this.m = 0; this.t0 = performance.now() + 250; this.stale = true; } else { this.m = 1; this.start = performance.now(); } this.draw(); }
}

const hero = new Hero($('.hero')), perch = $('.hero .perch'), body = document.body; crow.roof = hero;
const loose = $('.loose');
for (const [e, v] of [['pointerenter', true], ['focus', true], ['pointerleave', false], ['blur', false]]) loose.addEventListener(e, () => { hero.hot = v; });
loose.addEventListener('click', () => { hero.plan = [0, 2, 0, 0]; const r = loose.getBoundingClientRect(); lights(!dark(), r.left + r.width / 2, r.top + r.height / 2); });
const sit = () => { crow.perch = perch; crow.path = null; crow.el.hidden = true; hero.crow(true); Object.assign(crow, crow.spot(perch)); };
function begin(film) { body.classList.remove('wait', 'playing'); hero.begin(film); if (film && !hero.tall || calm) sit(); else crow.perch = null; setTimeout(() => thread.start(), film && !calm ? 1300 : 350); crow.wake = true; }

// ---- the film
const film = $('.film'), video = $('video', film), sound = $('[data-sound]', film), again = $('[data-again]');
let over = true;
const known = () => { try { return sessionStorage.film === 'seen'; } catch { return false; } };
async function play(loud) {
  const codec = video.canPlayType('video/mp4; codecs="av01.0.05M.08"') ? 'av1' : 'h264';
  over = false; film.hidden = false; film.classList.remove('gone'); body.classList.add('playing'); if (loud) scrollTo(0, 0); crow.perch = perch; crow.path = null; crow.el.hidden = true;
  video.src = file(`film/${phone() ? 'tall' : 'wide'}.${codec}.mp4`) + (/^(localhost|127\.)/.test(location.hostname) ? `?${Date.now()}` : ''); video.muted = !loud; label(); // Jekyll's own server cannot give the rest of a film the browser has kept a part of: there it is a new one every time
  try { await video.play(); } catch (e) { if (e.name === 'NotAllowedError' && !over) { video.muted = true; label(); video.play().catch(q => { if (q.name === 'NotAllowedError') end(); }); } } // with sound only where that is allowed; what else can go wrong is seen to below
}
function label() { sound.textContent = video.muted ? 'Sound on' : 'Sound off'; }
async function end(e) {
  if (over) return; over = true;
  try { sessionStorage.film = 'seen'; } catch { /* it plays again next time */ }
  await Promise.race([hero.ready, wait(1200)]); video.pause(); film.classList.add('gone'); begin(e?.type === 'ended');
  setTimeout(() => { film.hidden = true; video.removeAttribute('src'); video.load(); again.textContent = 'Play the film again'; }, 650);
}
video.addEventListener('ended', end); mend(video, () => !over, end);
$('[data-skip]').addEventListener('click', end); again.addEventListener('click', () => play(true));
sound.addEventListener('click', () => { video.muted = !video.muted; label(); });
addEventListener('scroll', () => { if (!over && scrollY > innerHeight * .75) end(); }, { passive: true });
addEventListener('keydown', e => { if (e.key === 'Escape') end(); });
if (known()) again.textContent = 'Play the film again';
if (!known() && !calm && !location.hash && scrollY < 40) play(false); else begin(false);
