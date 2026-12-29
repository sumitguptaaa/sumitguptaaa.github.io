import { $, $$, Pic, dark, lights, through } from './core.js';
import { crow } from './crow.js';

const bulb = $('.bulb');
bulb.setAttribute('aria-pressed', String(!dark())); bulb.title = dark() ? 'Lights on' : 'Lights off';
bulb.addEventListener('click', () => { const r = bulb.getBoundingClientRect(); lights(!dark(), r.left + r.width / 2, r.top + r.height * .72); });
document.addEventListener('click', e => { const a = e.target.closest?.('a[data-through]'); if (a && !e.defaultPrevented) through(a.closest('.part, .deep, .door')?.querySelector('.thing, .frame') || a); }, true);

const page = document.body.dataset.page;
if (page === 'home') await import('./home.js');
if (page === 'home' || page === 'project') await import('./parts.js');
if (page === 'nothing') for (const c of $$('canvas[data-pics]')) new Pic(c, c.dataset.pics.split(' '));
if (page === 'doors') await import('./doors.js');
if (page === 'stairs') await import('./stairs.js');
await import('./thread.js');
crow.start();
