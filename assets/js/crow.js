// The crow. It lives on top of the page, sits on whatever is marked as a perch, follows you down, and looks at what you point at.
import { $, $$, calm, clamp, ease, onBeat, onFrame, onLights, phone, take } from './core.js';
// name: every drawing of the pose as x, y, w, h on the sheet, and where its corner is from the point between the feet
const POSE = {"landa":[[0,0,483,587,-171,-529]],"fly0":[[485,0,470,466,-239,-529]],"fly1":[[957,0,567,466,-336,-529]],"landb":[[1526,0,469,424,-220,-375]],"up":[[0,589,428,389,-187,-353],[430,589,428,389,-187,-353]],"fly2":[[860,589,615,376,-375,-439]],"landc":[[1477,589,478,359,-228,-288]],"tapa":[[0,980,446,344,-207,-303]],"fly5":[[448,980,514,343,-211,-277]],"back":[[964,980,378,337,-132,-312],[1344,980,378,337,-132,-312]],"rest":[[465,1326,463,333,-216,-313],[930,1326,463,333,-216,-313],[0,1326,463,334,-216,-314]],"us":[[1395,1326,470,325,-220,-310],[0,1662,470,325,-220,-310],[472,1662,470,324,-220,-309]],"fly4":[[944,1662,557,322,-211,-277]],"caw":[[1503,1662,499,320,-235,-310],[0,1989,499,320,-235,-310]],"tilt":[[501,1989,486,319,-235,-307],[989,1989,486,319,-235,-307]],"glide":[[0,2311,666,319,-369,-382],[668,2311,666,319,-369,-382]],"tapc":[[1336,2311,468,316,-218,-301]],"fly7":[[0,2632,548,309,-211,-372]],"down":[[550,2632,503,295,-242,-285],[1055,2632,503,295,-242,-285]],"tapb":[[0,2943,538,290,-266,-280]],"fly6":[[540,2943,552,285,-211,-277]],"fly3":[[1094,2943,682,238,-341,-277]]};
const KNOCK = [['tapb', 2], ['tapa', 1], ['tapc', 1], ['tapb', 2], ['tapa', 1], ['tapc', 1], ['rest', 2]];

class Crow {
  constructor() {
    const sky = document.createElement('div'); sky.className = 'sky';
    sky.innerHTML = '<div class="crow" hidden><canvas aria-hidden="true"></canvas><button type="button" aria-label="The crow"></button></div>';
    document.body.append(sky); this.el = sky.firstChild; this.cv = $('canvas', sky); this.g = this.cv.getContext('2d'); this.hit = $('button', sky);
    Object.assign(this, { x: 0, y: 0, s: .2, flip: false, script: [], path: null, perch: null, hold: null, drawn: '', idle: 0, mouse: null, moved: -1e9, since: 0, dip: 0, roof: null });
    addEventListener('pointermove', e => { this.mouse = [e.clientX, e.clientY]; this.moved = performance.now(); }, { passive: true });
    addEventListener('scroll', () => { this.wake = true; }, { passive: true }); addEventListener('resize', () => { this.wake = true; this.settle(); });
    this.hit.addEventListener('click', () => { if (!this.path) this.script = [['caw', 2], ['tilt', 1], ['caw', 5], ['us', 6]]; });
    onBeat((b, t) => this.beat(b, t)); onFrame(t => this.frame(t));
    onLights(async (out, go) => { const s = await take('crow', out); if (go) { this.sheet = s; this.drawn = ''; this.show(this.pose || 'rest', this.v || 0); } });
  }
  async start() { this.sheet = await take('crow'); this.wake = true; }
  // a perch on the page: where the feet go, and how large the bird is there
  spot(p) {
    const r = p.getBoundingClientRect(), W = document.documentElement.clientWidth;
    const s = p.dataset.roof !== undefined && this.roof ? this.roof.scale() : phone() ? .30 : clamp(.38 * W / 1920, .24, .46);
    return { x: r.left + scrollX, y: r.top + scrollY, s };
  }
  where() { return this.perch ? [this.x - scrollX, this.y - scrollY - 240 * this.s] : [innerWidth, innerHeight * .3]; } // its head, for whoever listens to it
  choose() { // the perch nearest to the middle of what is being looked at
    if (this.hold) return this.hold;
    const h = innerHeight; let best = null, least = 1e9, mine = 1e9;
    for (const p of $$('.perch')) {
      if (!p.offsetParent || p.dataset.asked !== undefined && !phone()) continue; // to some it only goes when it is sent there
      const y = p.getBoundingClientRect().top; if (y < h * .12 || y > h * (p.dataset.roof !== undefined ? 1.12 : .93)) continue;
      const d = Math.abs(y - h * .58); if (p === this.perch) mine = d; if (d < least) { least = d; best = p; }
    }
    return best && (mine > 1e8 || mine - least > h * .22) ? best : null;
  }
  go(p, then) {
    if (!p || p === this.perch) return;
    this.dip = 0; const home = this.perch?.dataset.roof !== undefined && this.perch, to = this.spot(p);
    if (home && this.roof) this.roof.crow(false);
    if (!this.perch) { // it comes from outside
      const left = to.x > innerWidth / 2; Object.assign(this, { x: left ? scrollX - 120 : scrollX + innerWidth + 120, y: scrollY + innerHeight * .12, s: to.s });
    } else if (Math.abs(this.y - to.y) > innerHeight * 1.7) { this.y = scrollY + (this.y < to.y ? -60 : innerHeight + 260); } // it was far behind: it comes in from the edge
    this.perch = p; this.since = performance.now(); this.then = then; this.script = [];
    if (calm) { Object.assign(this, to, { flip: p.dataset.face === 'r' }); this.el.hidden = false; this.land(); this.show('rest', 0); return; }
    const d = Math.hypot(to.x - this.x, to.y - this.y); this.el.hidden = false;
    this.path = { x: this.x, y: this.y, s: this.s, t: performance.now() + (home ? 90 : 170), T: clamp(430 + d * .72, 640, 1650), right: to.x > this.x, d, wing: 0 };
    this.flip = this.path.right; this.show(home ? 'landc' : 'landc', 0);
  }
  land() {
    this.path = null; const p = this.perch;
    if (p.dataset.roof !== undefined && this.roof) { this.el.hidden = true; this.roof.crow(true); return; }
    p.dispatchEvent(new CustomEvent('landed', { bubbles: true, detail: y => { if (this.perch === p && !this.path) { this.dip = y; this.put(); } } })); // the thread swings a little under it
    this.flip = p.dataset.face === 'r'; this.script = calm ? [] : [['landc', 1], ['tapc', 1], ['rest', 3]];
    if (p.dataset.knock !== undefined && !p.knocked) { p.knocked = true; if (!calm) this.script.push(...KNOCK.map(k => [...k]), ['rest', 0, () => p.dispatchEvent(new Event('knock'))]); else p.dispatchEvent(new Event('knock')); }
    this.then?.(); this.then = null;
  }
  settle() { if (this.perch && !this.path) { Object.assign(this, this.spot(this.perch)); this.drawn = ''; this.show(this.pose || 'rest', this.v || 0); this.put(); } }
  put() { const [, , , , ox, oy] = this.cut, s = this.s; this.el.style.transform = `translate(${(this.x + (this.flip ? -(ox + this.cut[2]) : ox) * s).toFixed(1)}px,${(this.y + this.dip + oy * s).toFixed(1)}px)`; }
  show(pose, v) {
    const all = POSE[pose], c = all[v % all.length], s = this.s, k = `${pose}${v % all.length}${this.flip}${s.toFixed(3)}`; this.pose = pose; this.v = v; this.cut = c;
    if (k !== this.drawn && this.sheet) {
      const r = Math.min(devicePixelRatio || 1, 2), w = Math.ceil(c[2] * s * r), h = Math.ceil(c[3] * s * r), g = this.g;
      this.cv.width = w; this.cv.height = h; this.cv.style.width = `${w / r}px`; this.cv.style.height = `${h / r}px`; this.hit.style.width = `${w / r}px`; this.hit.style.height = `${h / r}px`;
      if (this.flip) { g.translate(w, 0); g.scale(-1, 1); } g.imageSmoothingQuality = 'high'; g.drawImage(this.sheet, c[0], c[1], c[2], c[3], 0, 0, w, h); this.drawn = k;
    }
    this.put();
  }
  frame(t) {
    const p = this.path; if (!p || t < p.t) return;
    const u = clamp((t - p.t) / p.T), e = u < .5 ? 2 * u * u * (1 - u * .0) : 1 - 2 * (1 - u) * (1 - u), to = this.spot(this.perch), sx = p.right ? 1 : -1, dx = Math.abs(to.x - p.x), lift = clamp(p.d * .20, 50, 190);
    const ax = p.x + sx * (dx * .22 + 40), ay = p.y - (to.y > p.y + 200 ? 30 : lift), bx = to.x - sx * (dx * .20 + 70), by = to.y - lift * .9, q = 1 - e;
    this.x = q * q * q * p.x + 3 * q * q * e * ax + 3 * q * e * e * bx + e * e * e * to.x; this.y = q * q * q * p.y + 3 * q * q * e * ay + 3 * q * e * e * by + e * e * e * to.y; this.s = p.s + (to.s - p.s) * ease(clamp(u * 1.25)); p.u = u;
    if (u >= 1) { Object.assign(this, to); this.land(); if (!this.el.hidden) this.show('landc', 0); } else this.put();
  }
  beat(b, t) {
    if (!this.sheet) return;
    if ((this.wake || b % 12 === 0) && !this.path) { this.wake = false; const p = this.choose(); if (p && p !== this.perch && t - this.since > 500) return this.go(p); }
    if (this.el.hidden) return;
    if (this.path) {
      const p = this.path, u = p.u || 0; if (t < p.t) return this.show('landb', 0);
      if (u > .93) return this.show('landb', 0); if (u > .80) return this.show('landa', 0);
      const falling = this.spot(this.perch).y - p.y > p.d * .55; p.wing += 2; return this.show(falling && u > .3 ? 'glide' : `fly${p.wing % 8}`, b >> 1);
    }
    if (calm) return;
    const v = Math.floor(b / 3);
    while (this.script.length && this.script[0][1] <= 0) { const s = this.script.shift(); s[2]?.(); }
    if (this.script.length) { this.script[0][1]--; return this.show(this.script[0][0], v); }
    this.show(this.look(b, t), v);
  }
  look(b, t) { // what it does when it has nothing to do
    const r = this.el.getBoundingClientRect(), m = this.mouse;
    if (m && t - this.moved < 2600) {
      const hx = r.left + r.width * (this.flip ? .8 : .2), hy = r.top + r.height * .25, dx = (m[0] - hx) * (this.flip ? -1 : 1), dy = m[1] - hy;
      if (Math.hypot(m[0] - r.left - r.width / 2, m[1] - r.top - r.height / 2) < r.width * .62) return 'us';
      if (dx > r.width * .7) return 'back'; const a = Math.atan2(dy, Math.max(-dx, 1)); return a < -.42 ? 'up' : a > .30 ? 'down' : 'rest';
    }
    if (this.idle <= 0) { const q = Math.random(); this.next = q < .45 ? 'rest' : q < .62 ? 'us' : q < .74 ? 'tilt' : q < .86 ? 'down' : q < .94 ? 'up' : 'back'; this.idle = 10 + Math.random() * 26 | 0; }
    this.idle--; return this.next;
  }
}
export const crow = new Crow();
