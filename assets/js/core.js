// What every page shares: drawings that never hold still, one clock for all of them, and the light.
const root = document.documentElement, BASE = document.body.dataset.base;
const small = matchMedia('(max-width: 820px)');
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const phone = () => small.matches;
export const onPhone = f => small.addEventListener('change', f);
export const dark = () => root.classList.contains('out');
export const $ = (q, e = document) => e.querySelector(q);
export const $$ = (q, e = document) => [...e.querySelectorAll(q)];
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const file = path => BASE + path;

// ---- a hand that is not quite steady: a smooth wander between -1 and 1, another one for every seed
const roll = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
export function shake(x, seed) { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return roll(i + seed * 57) * (1 - s) + roll(i + 1 + seed * 57) * s; }
export const ease = u => u * u * (3 - 2 * u);

// ---- drawings: every one exists twice, in ink and in threads
const shelf = new Map();
export function take(name, out = dark()) {
  const src = `${BASE}${out ? 'thread' : 'ink'}/${name}.webp`;
  if (!shelf.has(src)) {
    const i = new Image(); i.src = src;
    shelf.set(src, i.decode().then(() => i, () => { shelf.delete(src); return null; }));
  }
  return shelf.get(src);
}

// ---- the clock: twelve drawings a second, as in the film; only what moves across the page moves smoothly
const slow = new Set(), fast = new Set();
let beat = 0, last = 0;
export const onBeat = f => { slow.add(f); return () => slow.delete(f); };
export const onFrame = f => { fast.add(f); return () => fast.delete(f); };
requestAnimationFrame(function tick(t) {
  requestAnimationFrame(tick);
  if (t - last >= 82) { last = t - last > 200 ? t : last + 83.33; beat++; for (const f of slow) f(beat, t); }
  for (const f of fast) f(t);
});
export function watch(el, margin, f) {
  new IntersectionObserver(e => f(e[e.length - 1].isIntersecting), { rootMargin: margin }).observe(el);
}

// ---- a picture drawn several times over
export class Pic {
  constructor(cv, names) {
    Object.assign(this, { cv, names, g: cv.getContext('2d'), set: [], i: 0, near: false, seen: false });
    watch(cv, '70% 0px', v => { this.near = v; if (v) this.load(); });
    watch(cv, '0px', v => { this.seen = v; });
    onBeat(b => { if (this.seen && !calm && b % 2 === 0 && this.set.length > 1) { this.i = (this.i + 1) % this.set.length; this.draw(); } });
    onLights(async (out, go) => {
      if (!this.near) { this.set = []; return; }
      const a = (await Promise.all(this.names.map(n => take(n, out)))).filter(Boolean);
      if (go && a.length) { this.set = a; this.i %= a.length; this.draw(); }
    });
  }
  async load() { // the first drawing at once, the others when they come
    const out = dark(), first = await take(this.names[0], out);
    if (out !== dark() || !first || this.set.length) return;
    this.set = [first]; this.i = 0; this.draw();
    const more = await Promise.all(this.names.slice(1).map(n => take(n, out)));
    if (out === dark()) this.set = [first, ...more.filter(Boolean)];
  }
  draw() {
    const im = this.set[this.i]; if (!im) return;
    if (this.cv.width !== im.naturalWidth) { this.cv.width = im.naturalWidth; this.cv.height = im.naturalHeight; }
    this.g.drawImage(im, 0, 0);
  }
}

// ---- a film. Some servers answer wrongly when they are asked for the rest of one: then all of it is fetched, and it goes on where it was
export function mend(v, runs, gone = () => {}) {
  v.addEventListener('error', async () => {
    const src = v.getAttribute('src'), t = v.currentTime; if (!src) return; if (src.startsWith('blob:')) return gone();
    try { const all = await (await fetch(src, { cache: 'reload' })).blob(); if (v.getAttribute('src') !== src) return; v.src = URL.createObjectURL(all); v.currentTime = t; if (runs()) await v.play(); } catch { if (runs()) gone(); }
  });
}

// ---- the light. Whatever shows a drawing says here how it changes: f(out, false) gets ready, f(out, true) does it
const lamps = new Set();
export const onLights = f => lamps.add(f);
let busy = false;
export async function lights(out, x, y) {
  if (busy || out === dark()) return;
  busy = true;
  root.classList.add('flick'); setTimeout(() => root.classList.remove('flick'), 320);
  await Promise.race([Promise.all([...[...lamps].map(f => f(out, false)), wait(180)]), wait(2500)]);
  const turn = async () => {
    root.classList.toggle('out', out);
    try { sessionStorage.lights = out ? 'out' : 'on'; } catch { /* then only for this page */ }
    const b = $('.bulb'); b.setAttribute('aria-pressed', String(!out)); b.title = out ? 'Lights on' : 'Lights off';
    await Promise.race([Promise.all([...lamps].map(f => f(out, true))), wait(1500)]);
  };
  root.style.setProperty('--lx', `${x}px`); root.style.setProperty('--ly', `${y}px`);
  let v = null;
  if (!calm && document.startViewTransition) { try { v = document.startViewTransition({ update: turn, types: ['light'] }); } catch { v = document.startViewTransition(turn); } }
  if (v) await v.finished.catch(() => {}); else await turn();
  busy = false;
}

// ---- where we came from, for the page that opens next
export function through(el) {
  const r = el.getBoundingClientRect();
  try { sessionStorage.through = JSON.stringify([Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]); } catch { /* it opens all the same */ }
}
