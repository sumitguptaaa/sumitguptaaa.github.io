// The way down: scrolling walks down the stairs, and at the end one falls into the light.
import { $, calm, clamp, dark, onBeat, onFrame, onLights, phone, take } from './core.js';

const cv = $('.shaft canvas'), g = cv.getContext('2d'), main = $('.down');
let set = 'stairs', n = 72, pics = [], still = [], at = 0, last = -1, i = 0, round = 0;
const near = k => { for (let d = 0; d < n; d++) { if (pics[k - d]) return pics[k - d]; if (pics[k + d]) return pics[k + d]; } return null; };
function shape() { const s = phone() && innerHeight > innerWidth ? 'steep' : 'stairs'; if (s === set && last >= 0) return; set = s; n = s === 'steep' ? 48 : 72; [cv.width, cv.height] = s === 'steep' ? [720, 1440] : [1280, 640]; load(dark()); }
async function load(out) { // the first picture at once, then every eighth, every fourth, and so on until all are there
  const me = ++round, mine = []; const one = async k => { if (mine[k] || me !== round) return; const p = await take(`${set}/${k}`, out); if (me === round && p) { mine[k] = p; } };
  await one(0); if (me !== round) return; pics = mine; last = -1; draw();
  for (const s of [8, 4, 2, 1]) { const todo = []; for (let k = 0; k < n; k += s) if (!mine[k]) todo.push(k); if (s === 8) todo.push(n - 1); while (todo.length) { await Promise.all(todo.splice(0, 6).map(one)); if (me !== round) return; if (!mine[Math.round(at)]) last = -1; } }
  if (!out && set === 'stairs') still = (await Promise.all([take('stairs/0-1', out), take('stairs/0-2', out)])).filter(Boolean);
}
function draw() {
  const k = Math.round(at), im = near(k); if (!im) return; const own = k === 0 && still.length && !dark() ? [im, ...still][i % 3] : im;
  if (own === last) return; last = own; g.drawImage(own, 0, 0, cv.width, cv.height);
}
onFrame(() => { const max = main.offsetHeight - innerHeight * 1.22, u = clamp((scrollY - main.offsetTop) / max), goal = u * (n - 1); at += calm ? goal - at : (goal - at) * .16; if (Math.abs(goal - at) < .02) at = goal; draw(); });
onBeat(b => { if (!calm && b % 2 === 0) { i++; if (Math.round(at) === 0) draw(); } });
onLights(async (out, go) => { if (!go) { await take(`${set}/${Math.round(at)}`, out); return; } const now = await take(`${set}/${Math.round(at)}`, out); if (now) { last = -1; pics = []; pics[Math.round(at)] = now; draw(); } still = []; load(out); });
addEventListener('resize', shape); set = ''; shape();
