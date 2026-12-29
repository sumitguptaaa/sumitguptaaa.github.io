// Three doors on the thread. The one that is pointed at opens, the light falls out onto the floor, and the crow goes to look.
import { $, $$, calm, clamp, dark, ease, onBeat, onLights, phone, shake, take, watch } from './core.js';
import { crow } from './crow.js';

const STEP = [0, 10, 25, 45, 70, 100], HOLE = [[.70, .60], [.46, .92], [.80, .80]]; // how wide each opening is, at the ground and in the light it throws, as parts of the door
const box = $('.doors'), floor = $('.light', box), g = floor.getContext('2d'), all = $$('.door', box);

class Door {
  constructor(el, k) {
    Object.assign(this, { el, k, cv: $('canvas', el), at: 0, want: false, have: {}, near: false }); this.g = this.cv.getContext('2d');
    el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') point(this); }); el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') point(null); });
    el.addEventListener('focus', () => point(this)); el.addEventListener('blur', () => point(null));
    watch(el, '60% 0px', v => { if (v) { this.near = true; this.get(0); } }); watch(el, '-42% 0px -42% 0px', v => { if (phone()) this.swing(v); });
  }
  names(s) { return [0, 5].includes(s) ? [0, 1, 2].map(v => `door/${this.k}-${STEP[s]}-${v}`) : [`door/${this.k}-${STEP[s]}`]; }
  async get(s, out = dark()) { const n = `${s}${out ? 'd' : ''}`; if (this.have[n]) return; const a = this.have[n] = []; for (const q of this.names(s)) { const p = await take(q, out); if (p) { a.push(p); if (a.length === 1) this.draw(); } } }
  pics(s) { return this.have[`${s}${dark() ? 'd' : ''}`] || []; }
  swing(v) { this.want = v; this.el.classList.toggle('open', v); if (v) for (const s of [1, 2, 3, 4, 5]) this.get(s); }
  beat(v) { const to = this.want ? 5 : 0; if (calm) this.at = to; else if (this.at !== to) { const n = this.at + Math.sign(to - this.at); if (this.pics(n).length || !this.want) this.at = n; } this.v = v; this.draw(); }
  draw() { const a = this.pics(this.at), im = a[(this.v || 0) % a.length]; if (!im || im === this.last) return; this.last = im; if (this.cv.width !== im.naturalWidth) { this.cv.width = im.naturalWidth; this.cv.height = im.naturalHeight; } this.g.drawImage(im, 0, 0); }
}
const doors = all.map((el, k) => new Door(el, k)); let v = 0, was = '';
function point(d) { doors.forEach(q => q.swing(q === d)); crow.hold = d ? $('.perch', d.el) : null; if (d) crow.wake = true; }

// the light on the floor: strokes that run away from the opening and spread
function light() {
  if (phone()) return; const W = floor.clientWidth, H = floor.clientHeight, d = Math.min(devicePixelRatio || 1, 2), key = doors.map(q => q.at).join() + v + W + H + dark(); if (key === was) return; was = key;
  if (floor.width !== Math.round(W * d)) { floor.width = Math.round(W * d); floor.height = Math.round(H * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  for (const q of doors) {
    if (!q.at) continue; const s = q.el.offsetWidth, x = q.el.offsetLeft + s / 2, u = STEP[q.at] / 100, [a, b] = HOLE[q.k], n = dark() ? 90 : 150, L = H * (.55 + .45 * u);
    g.strokeStyle = '#fff'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const c = (i + .5) / n, side = 1 - 2 * c, w0 = s * a * .5, w1 = s * b * 1.02; if ((1 - side) / 2 > u) continue; // it opens from the left
      const l = L * (.86 + .14 * shake(i * .9, 3 + v)) * (.72 + .28 * Math.sqrt(1 - side * side)), x0 = x - side * w0, x1 = x - side * w1; g.globalAlpha = dark() ? .5 : 1; g.lineWidth = dark() ? 1 : (w0 + w1) / n * 1.35; g.beginPath();
      for (let k = 0; k <= 8; k++) { const t = k / 8, e = t * l / L; g.lineTo(x0 + (x1 - x0) * e + (dark() ? 3 : 1.2) * shake(k * .9 + i * 1.7, v + 9), 3 + l * t); } g.stroke();
    }
    g.globalAlpha = 1;
  }
}
onBeat(b => { if (!calm && b % 2 === 0) v = (v + 1) % 3; for (const q of doors) if (q.near) q.beat(v); light(); });
onLights(async (out, go) => { for (const q of doors) if (q.near) { await q.get(q.at, out); if (go) { q.last = null; q.draw(); } } if (go) light(); });
new ResizeObserver(light).observe(floor);
setTimeout(() => { if (!phone()) for (const q of doors) for (const s of [5, 1, 2, 3, 4]) q.get(s); }, 900);
