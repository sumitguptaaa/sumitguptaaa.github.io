// One thread, from the top of the page to its end. Things stand on it, the crow sits on it, and it is drawn as far as one has read.
// It passes through every element marked data-run, along its upper edge, one to the right, the next to the left.
import { $, $$, calm, clamp, onBeat, onFrame, shake } from './core.js';

const NS = 'http://www.w3.org/2000/svg', main = $('#main'), STEP = 13;
const el = (n, a, to) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); to?.append(e); return e; };

class Thread {
  constructor() {
    this.parts = []; this.now = 0; this.v = 0; this.go = !document.body.classList.contains('wait');
    if (!$('[data-run]', main)) return;
    this.svg = el('svg', { class: 'thread', 'aria-hidden': 'true' }); main.append(this.svg); this.build();
    let t = 0; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => this.build(), 120); }).observe(main);
    document.fonts?.ready.then(() => this.build());
    onFrame(ms => this.frame(ms)); if (!calm) onBeat(b => { if (b % 3 === 0) { this.v = (this.v + 1) % 3; this.svg.dataset.v = this.v; } });
    let py = 0; main.addEventListener('pointermove', e => { // the pointer plucks it like a string
      const y = e.clientY + scrollY; if (e.pointerType !== 'touch' && Math.abs(y - py) < 260) for (const p of this.parts) if ((py - p.Y) * (y - p.Y) < 0 && e.clientX > p.a && e.clientX < p.b) this.pluck(p, e.clientX, clamp((y - py) * .5, -15, 15));
      py = y;
    }, { passive: true });
    main.addEventListener('landed', e => { const r = e.target.closest('[data-run]'), p = this.parts.find(q => q.run === r); if (p) this.pluck(p, e.target.getBoundingClientRect().left, 9, e.detail); });
  }
  build() {
    const o = main.getBoundingClientRect(), W = o.width, runs = $$('[data-run]', main).filter(r => r.offsetParent), P = [];
    const key = runs.map(r => { const q = r.getBoundingClientRect(); return [q.left, q.right, q.top - o.top].map(Math.round); }).join('|') + W; if (key === this.key) return; this.key = key;
    this.svg.replaceChildren(); let right = true;
    runs.forEach((run, i) => {
      const q = run.getBoundingClientRect(), y = q.top - o.top, a = q.left - o.left, b = q.right - o.left; if (run.dataset.run) right = run.dataset.run === 'right';
      P.push({ run, y, Y: y + o.top + scrollY, a, b, right }); right = !right;
    });
    P.forEach((p, i) => { // the piece along the ground, and the slack that hangs down to the next one
      const n = P[i + 1], from = p.right ? p.a : p.b, to = p.right ? p.b : p.a, m = Math.max(2, Math.round(Math.abs(to - from) / STEP)); p.flat = Array.from({ length: m + 1 }, (_, k) => [from + (to - from) * k / m, p.y]); p.hang = [];
      if (n) {
        const x3 = n.right ? n.a : n.b, s = p.right ? 1 : -1, room = p.right ? W - Math.max(to, x3) : Math.min(to, x3), r = clamp((n.y - p.y) * .42, 12, Math.max(12, room * 1.22)) * s, long = Math.hypot(x3 - to, n.y - p.y) + Math.abs(r), k = Math.max(6, Math.round(long / STEP)), curl = p.run.dataset.curl ? +p.run.dataset.curl : 0;
        for (let j = 1; j <= k; j++) { const u = j / k, v = 1 - u; p.hang.push([v * v * v * to + 3 * v * v * u * (to + r) + 3 * v * u * u * (x3 + r) + u * u * u * x3, v * v * v * p.y + 3 * v * v * u * p.y + 3 * v * u * u * n.y + u * u * u * n.y]); }
        if (curl) { // it lay on a reel for a long time: one turn, while it goes on
          const j = Math.round(k * .5), n0 = Math.round(curl * .9 / STEP), [ax, ay] = p.hang[j], [bx, by] = p.hang[j + n0], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, L = [], N = Math.round(6.4 * curl / 9);
          for (let c = 1; c <= N; c++) { const w = c / N * 6.2832, f = l * c / N + curl * .82 * Math.sin(w), o = curl * (1 - Math.cos(w)) * s; L.push([ax + ux * f + -uy * -o * -1, ay + uy * f + ux * -o * -1]); }
          p.hang.splice(j + 1, n0, ...L);
        }
      }
      p.g = el('g', {}, this.svg); p.path = [0, 1, 2].map(v => el('path', { pathLength: 1, 'stroke-dasharray': '1 2' }, p.g)); p.glow = el('path', { class: 'glow', pathLength: 1, 'stroke-dasharray': '1 2' }, p.g);
      const len = q => q.reduce((s, c, j) => j ? s + Math.hypot(c[0] - q[j - 1][0], c[1] - q[j - 1][1]) : 0, 0); p.l0 = len(p.flat); p.len = p.l0 + (p.hang.length ? len([p.flat.at(-1), ...p.hang]) : 0); p.shown = -1; p.seed = i * 3 + 1;
      p.tail = [0, 1, 2].map(v => this.ink(p.hang, p.flat.length, p.seed + v)); this.draw(p);
    });
    this.parts = P; this.all = P.reduce((s, p) => { p.from = s; return s + p.len; }, 0); this.now = Math.min(this.now, this.all); if (calm) this.now = this.all; this.show();
  }
  ink(q, k0, seed) { // a line drawn by hand: it wanders a little to both sides of where it should be
    let s = ''; for (let k = 0; k < q.length; k++) { const [x, y] = q[k], j = k + k0, a = q[Math.max(0, k - 1)], b = q[Math.min(q.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = 1.5 * shake(j * .30, seed) + 1.0 * shake(j * .83, seed + 40); s += `L${(x - dy / l * w).toFixed(1)} ${(y + dx / l * w).toFixed(1)}`; }
    return s;
  }
  draw(p, off) { for (let v = 0; v < 3; v++) { const q = off ? p.flat.map(([x, y]) => [x, y + off(x)]) : p.flat, d = 'M' + this.ink(q, 0, p.seed + v).slice(1) + p.tail[v]; p.path[v].setAttribute('d', d); if (!v) p.glow.setAttribute('d', d); } }
  pluck(p, x, amp, bird) { if (calm || p.shown < .2) return; p.swing = { x: clamp(x, p.a + 40, p.b - 40), amp, t: performance.now(), bird }; }
  goal() { // how much of it one has read
    if (!this.go) return 0; const left = document.documentElement.scrollHeight - innerHeight - scrollY, f = scrollY + innerHeight * (.90 + .20 * clamp(1 - left / (innerHeight * .35))), P = this.parts; let g = 0; // at the foot of the page it has to be there to its end
    P.forEach((p, i) => { const n = P[i + 1], h = innerHeight * .09; if (i === 0) g += p.l0; else g += p.l0 * clamp((f - p.Y) / h); if (n) g += (p.len - p.l0) * clamp((f - p.Y - (i ? h : innerHeight * .06)) / Math.max(1, n.Y - p.Y - h)); });
    return g;
  }
  frame(ms) {
    for (const p of this.parts) if (p.swing) {
      const { x, amp, t, bird } = p.swing, s = (ms - t) / 1000, a = amp * Math.exp(-4.2 * s) * Math.cos(s * 40);
      if (s > 1.3) { p.swing = null; this.draw(p); bird?.(0); } else { this.draw(p, q => { const u = q < x ? (q - p.a) / (x - p.a) : (p.b - q) / (p.b - x); return a * Math.sin(clamp(u) * 1.5708); }); bird?.(a); }
    }
    const goal = this.goal(), d = goal - this.now; if (Math.abs(d) < .5) { if (d) { this.now = goal; this.show(); } return; }
    if (calm || Math.abs(d) > innerHeight * 5) this.now = goal; else this.now += clamp(d * .085, -120, 74); this.show();
  }
  show() {
    for (const p of this.parts) { const u = clamp((this.now - p.from) / p.len); if (u === p.shown) continue; p.shown = u; p.g.style.visibility = u > .001 ? '' : 'hidden'; for (const q of [...p.path, p.glow]) q.setAttribute('stroke-dashoffset', (1 - u).toFixed(4)); }
  }
  start() { this.go = true; this.build(); }
}
export const thread = new Thread();
