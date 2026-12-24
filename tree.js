/*
  The 3D tree behind harshit-iitj.github.io/my-website
  Plain WebGL2, no libraries. The tree is generated from the page itself:
  each <section data-limb> is a branch, each [data-node] inside it is a node on that branch.
  Add an item in index.html and a node grows here by itself.
*/
(() => {
'use strict';

/* ------------------------------------------------ settings you may want to tweak */
const GROW_SECONDS = 7;        // how long the tree takes to grow from sapling to old oak
const GIRTH = 1.25;            // overall thickness: 1 slimmer, 1.4 heavier
const LENS = 1;                // blur on things very near or far: 0 none, 1.5 stronger
const GLIDE = 1;               // how slowly the camera moves between nodes: 0.6 quicker, 1.5 slower
const HERO_SPIN = 0.02;        // idle rotation on the first screen, radians per second
const PACKETS = 70;            // lights travelling along the branches
const SEED = 2024;             // change for a different-looking tree
const BRANCHES = ['research', 'projects', 'sports', 'life', 'wins'];  // order around the trunk

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const TAU = Math.PI * 2, RAD = Math.PI / 180;

/* ------------------------------------------------ small vector kit */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixv = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const heading = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
const basis = d => { const u = unit(cross(d, Math.abs(d[1]) > .92 ? [1, 0, 0] : [0, 1, 0])); return [u, cross(d, u)]; };
const lean = (d, angle, roll) => {
  const [u, v] = basis(d), s = Math.sin(angle), c = Math.cos(angle);
  return unit([0, 1, 2].map(i => d[i] * c + (u[i] * Math.cos(roll) + v[i] * Math.sin(roll)) * s));
};
const seeded = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ------------------------------------------------ read the page */
const LIMBS = ['origin', 'timeline', ...BRANCHES, 'future', 'wild', 'dust'];
const limbId = n => LIMBS.indexOf(n);
const sections = $$('section[data-limb]').map(el => ({ el, limb: el.dataset.limb, items: $$('[data-node]', el) }));
const itemsOf = n => (sections.find(s => s.limb === n) || { items: [] }).items;

/* ------------------------------------------------ grow the tree (geometry only) */
/* An old oak: a heavy trunk, limbs that wander outwards almost level, roots that dive into the ground. */
const paths = [], tips = [], nodes = [], undefinedTips = [], hubs = {};
const bump = (x, w) => Math.exp(-(x * x) / (w * w));
const branchAngle = k => (20 + 72 * k) * RAD;
const FORK = 3.6, TOP = 13.5, TRUNK_TIME = 1.3;
const trunkAt = y => { const k = Math.min(1, Math.max(0, y) / 2); return [.12 * Math.sin(y * .9) * k, y, .1 * Math.sin(y * 1.1 + 1) * k]; };
const trunkRadius = y => (y < FORK ? .66 + .8 * Math.exp(-Math.max(0, y) * 2.2) + .13 * bump(y - 2.75, .8) : .02 + .66 * Math.pow(1 - (y - FORK) / (TOP - FORK), 1.5)) * GIRTH;
const ROOTS = [75, 39, 3, -34, -72, -112, -150, 160, 118].map(d => (d - 150) * RAD);
const around = a => Math.atan2(Math.sin(a), Math.cos(a));

function build() {
  const rnd = seeded(SEED), r = (a, b) => a + rnd() * (b - a), T = limbId('timeline'), F = limbId('future'), O = limbId('origin'), W = limbId('wild');
  const lite = innerWidth < 700 ? 1 : 0;
  /* rad(t): thickness along the path. shape(dir, point): makes the cross-section uneven. marks: nodes sitting inside this wood */
  const put = (pts, rad, b0, b1, limb, c0, c1, extra = {}) => { const p = { pts, rads: pts.map((_, i) => rad(i / (pts.length - 1))), b0, b1, limb, c0, c1, marks: [], ...extra }; paths.push(p); return p; };
  const walk = (p, d, len, steps, wobble, pull) => {
    const pts = [p];
    for (let i = 0; i < steps; i++) { d = unit(add(lean(d, r(0, wobble), r(0, TAU)), [0, 1, 0], pull)); p = add(p, d, len / steps); pts.push(p); }
    return { pts, end: p, d };
  };
  const taper = (a, b) => t => mix(a, b, t) * GIRTH;
  const fan = (p, d, len, rad, limb, birth, depth, pull, c) => {
    const big = rad > .075, w = walk(p, d, len, big ? 10 : 5, big ? .17 : .24, big ? pull * .5 : pull), done = birth + len * .4;
    put(w.pts, taper(rad, rad * .56), birth, done, limb, c, Math.min(1, c + .14));
    if (!depth) { tips.push({ p: w.end, b: done, limb }); return; }
    const kids = rnd() < .6 ? 2 : 3, roll = r(0, TAU);
    for (let i = 0; i < kids; i++) fan(w.end, lean(w.d, r(.32, .68), roll + i * TAU / kids + r(-.4, .4)), len * r(.64, .8), rad * .56, limb, done, depth - 1, pull, Math.min(1, c + .14));
  };
  const nodeAt = (el, path, u, label, size) => {
    const x = u * (path.pts.length - 1), i = Math.min(path.pts.length - 2, x | 0), p = mixv(path.pts[i], path.pts[i + 1], x - i), thick = mix(path.rads[i], path.rads[i + 1], x - i);
    const n = { el, p, b: mix(path.b0, path.b1, u), limb: path.limb, c: mix(path.c0, path.c1, u), act: 0, label: el ? el.dataset.node : label, thick, size };
    path.marks.push(nodes.push(n) - 1); return n;
  };

  /* trunk = time */
  const gnarl = (dir, p) => {
    const a = Math.atan2(dir[2], dir[0]), y = Math.max(0, p[1]), foot = Math.exp(-y * 1.7);
    const toe = Math.max(...ROOTS.map(q => bump(around(a - q), .27)));
    return 1 + foot * (.34 * toe - .2) + .055 * Math.sin(5 * a + y * 1.4 + 1) + .035 * Math.sin(9 * a - y * 2.3) + .05 * Math.sin(2 * a + y * .8);
  };
  const trunk = [], crown = [], LOW = -.3;
  for (let i = 0; i <= 78; i++) trunk.push(trunkAt(mix(LOW, FORK, i / 78)));
  for (let i = 0; i <= 44; i++) crown.push(trunkAt(mix(FORK, TOP, i / 44)));
  const time = put(trunk, t => trunkRadius(mix(LOW, FORK, t)), 0, TRUNK_TIME, T, 0, .06, { sides: 56, shape: gnarl });
  const up = put(crown, t => trunkRadius(mix(FORK, TOP, t)), TRUNK_TIME, TRUNK_TIME + 1.7, F, .06, 0, { sides: 56, shape: gnarl });
  const years = itemsOf('timeline');
  years.forEach((el, i) => nodeAt(el, time, (mix(.95, 2.45, i / Math.max(1, years.length - 1)) - LOW) / (FORK - LOW), '', .42));

  /* the future = the one amber line that keeps going up */
  hubs.future = trunkAt(TOP); nodeAt(null, up, 1, 'the future', .5);
  [8.8, 10, 11, 11.9, 12.6].forEach((y, i) => fan(trunkAt(y), heading(i * 2.4 + .6, .75), 1.3 - i * .13, .05, F, TRUNK_TIME + (y - FORK) * .17, 1, .1, -.3));

  /* roots: as heavy as the wood above them, half buried, then gone */
  const facts = itemsOf('origin');
  ROOTS.forEach((az, i) => {
    const L = r(8, 10.5), ph = r(0, TAU), make = (from, a0, len, thick, drop, born = .1) => {
      const pts = [];
      for (let k = 0; k <= 72; k++) {
        const u = Math.pow(k / 72, 1.35), s = u * len, a = a0 + .34 * Math.sin(s * 1.05 + ph) * u, rr = from.r + s;
        const y = from.y * Math.exp(-s * (from.r ? 1.75 : 1.2)) + .045 * Math.sin(s * 2.3 + ph) * Math.min(1, s) * (1 - u) - drop * u * u * u;
        pts.push([from.x + Math.cos(a) * rr, y, from.z + Math.sin(a) * rr]);
      }
      return put(pts, t => { const u = Math.pow(t, 1.35); return (thick * (from.r ? .28 + .72 * smooth(clamp(u * len / 1.3)) : 1) * Math.pow(1 - u, .95) + .035) * GIRTH; }, born, born + .9, O, .02, .42, { sides: 26, shape: (d, p) => 1 + .09 * Math.sin(p[0] * 3 + d[1] * 4) + .07 * Math.sin(p[2] * 4 - d[0] * 3) });
    };
    const main = make({ x: 0, z: 0, r: .34, y: 1.95 }, az, L, .42, .5);
    if (i < facts.length) { const n = nodeAt(facts[i], main, .37 + .035 * (i % 2), '', .3); n.p = add(n.p, [0, n.thick * .55, 0]); n.thick *= 1.7; }
    const q = main.pts[30 + (i % 3) * 8];
    make({ x: q[0], z: q[2], r: 0, y: q[1] }, az + (i % 2 ? .75 : -.7), L * .55, .22, .4, .75);
  });
  nodeAt(null, time, (.16 - LOW) / (FORK - LOW), 'origin', .5).origin = true; nodes[nodes.length - 1].thick *= 1.9;

  /* a limb leaves the trunk, sags towards level, wanders, then lifts at the tip */
  const limb = (id, h, az, len, thick, rise, birth, span, c0, c1) => {
    const ph = r(0, TAU), N = id === W ? 56 : 92, pts = [trunkAt(h)]; let p = pts[0];
    for (let i = 1; i <= N; i++) {
      const u = i / N, a = az + .34 * Math.sin(u * 5.4 + ph) * Math.sqrt(u), e = mix(rise, .04, smooth(clamp(u / .42))) + .5 * smooth(clamp((u - .55) / .45)) + .2 * Math.sin(u * 8.5 + ph * 2);
      p = add(p, heading(a, e), len / N); pts.push(p);
    }
    const lump = r(0, 9), path = put(pts, t => (thick * Math.pow(1 - t, .8) + .055 + .2 * thick / .34 * Math.exp(-t * len / .55)) * GIRTH, birth, birth + span, id, c0, c1,
      { sides: id === W ? 20 : 30, shape: (d, q) => 1 + .08 * Math.sin(q[0] * 2.6 + d[1] * 3 + lump) + .06 * Math.sin(q[2] * 3.7 + d[0] * 4 - lump) });
    const at = u => { const x = clamp(u) * N, i = Math.min(N - 1, x | 0); return { p: mixv(pts[i], pts[i + 1], x - i), d: unit(sub(pts[i + 1], pts[i])), b: birth + span * u, r: path.rads[i] / GIRTH }; };
    return { path, at };
  };
  const dress = (m, id, spots, len, depth, c) => spots.forEach((u, i) => {
    const s = m.at(u), side = unit(cross(s.d, [0, 1, 0])), d = unit(add(add([s.d[0] * .8, s.d[1] * .8, s.d[2] * .8], side, (i % 2 ? 1 : -1) * r(.55, .95)), [0, 1, 0], i % 3 === 2 ? r(-.25, 0) : r(.35, .85)));
    fan(s.p, d, len * (1.12 - u * .55) * r(.85, 1.1), Math.max(.03, s.r * .56), id, s.b, depth, .035, c + u * .25);
  });

  /* the five main branches, one per section; their nodes sit inside the wood like lit knots */
  BRANCHES.forEach((name, k) => {
    const id = limbId(name), h = 2.4 + .27 * k, m = limb(id, h, branchAngle(k), 9.8, .37, .7, TRUNK_TIME * h / FORK, 1.5, .1, .62);
    const items = itemsOf(name), n = items.length;
    dress(m, id, [.15, .24, .33, .42, .51, .6, .69, .78, .88, 1], 2.3, 4 - lite, .34);
    items.forEach((el, i) => nodeAt(el, m.path, n === 1 ? .5 : mix(n > 5 ? .16 : .22, n > 5 ? .8 : .62, i / (n - 1)), '', n > 5 ? .28 : .32));
    hubs[name] = { mid: m.at(.4).p, tip: add(m.at(.42).p, [0, .75, 0]) };
  });

  /* branches that never became anything: "undefined" */
  for (let k = 0; k < 5; k++) {
    const h = 3 + .13 * k, m = limb(W, h, branchAngle(k) + (36 + r(-7, 7)) * RAD, r(6.5, 8), .26, 1.15, TRUNK_TIME * h / FORK, 1.3, .12, .65);
    dress(m, W, [.3, .42, .54, .66, .8, 1], 2.1, 3, .4);
    if (k === 1 || k === 4) undefinedTips.push(add(m.at(.5).p, [0, .6, 0]));
  }
  [4.8, 5.9, 7.1, 8.2, 9.3].forEach((y, k) => {
    const m = limb(W, y, k * 2.4 + 1, 6 - k * .75, .21 - k * .025, 1, TRUNK_TIME + (y - FORK) * .17, 1.1, .1, .65);
    dress(m, W, [.36, .56, .78, 1], 1.8, 3, .4);
  });
}

/* ------------------------------------------------ camera poses */
/* az: where the camera stands around the trunk. It only ever increases, so scrolling turns the tree one way. */
const STOPS = {
  hero: { T: [0, 3.15, 0], az: -230 * RAD, el: -23 * RAD, dist: 6.7, fov: 64 },
  origin: { T: [0, .75, 0], az: -150 * RAD, el: 3 * RAD, dist: 6, fov: 56 },
  timeline: { T: [0, 2, 0], az: -105 * RAD, el: -9 * RAD, dist: 6, fov: 56 },
  future: { T: [0, 12.2, 0], az: 330 * RAD, el: -6 * RAD, dist: 6.4, fov: 60 }
};
build();

function poseFor(limb, i, n) {
  if (limb === 'hero' || limb === 'future') return STOPS[limb];
  const node = i >= 0 ? nodes.find(x => x.el === itemsOf(limb)[i]) : null;
  if (limb === 'origin') return node ? { ...STOPS.origin, T: mixv(STOPS.origin.T, node.p, .5), az: STOPS.origin.az + i * 3 * RAD, dist: 4.6 } : STOPS.origin;
  if (limb === 'timeline') return node ? { T: add(node.p, [0, .15, 0]), az: STOPS.timeline.az + (i + 1) * 14 * RAD, el: -3 * RAD, dist: 4.3, fov: 52 } : STOPS.timeline;
  const k = BRANCHES.indexOf(limb), az = branchAngle(k) - 62 * RAD, hub = hubs[limb];
  if (!node) return { T: add(hub.mid, [0, .5, 0]), az: az - 8 * RAD, el: -9 * RAD, dist: 7, fov: 58 };
  return { T: mixv(hub.mid, node.p, .88), az: az + (i / Math.max(1, n - 1)) * 18 * RAD, el: (4 - 9 * (i % 2)) * RAD, dist: n > 5 ? 3.9 : 4.1, fov: 52 };
}

/* ------------------------------------------------ scroll positions → poses */
let stops = [], W = 1, H = 1, dpr = 1, narrow = false, reach = 1;
function measure() {
  W = innerWidth; H = innerHeight; narrow = W <= 860;
  reach = narrow ? clamp(.7 / (W / H), 1, 1.35) : clamp(1.3 / (W / H), 1, 1.3);
  const line = narrow ? .66 : .5, max = Math.max(1, root.scrollHeight - H), Y = scrollY;
  const mid = el => { const b = el.getBoundingClientRect(); return b.top + Y + Math.min(b.height, H * .7) / 2 - H * line; };
  stops = [];
  for (const s of sections) {
    if (s.limb === 'hero') { stops.push({ y: 0, limb: 'hero', el: s.el, pose: poseFor('hero') }); continue; }
    const head = $('header', s.el) || $('h2', s.el), title = $('h2', s.el) || head;
    stops.push({ y: s.limb === 'future' ? max : mid(title), limb: s.limb, el: head, id: s.el.id, pose: poseFor(s.limb, -1) });
    s.items.forEach((el, i) => stops.push({ y: mid(inner(el)), limb: s.limb, el, node: nodes.find(n => n.el === el), pose: poseFor(s.limb, i, s.items.length) }));
  }
  for (let i = 1; i < stops.length; i++) stops[i].y = clamp(Math.max(stops[i].y, stops[i - 1].y + 1), 0, max);
}
/* the words themselves, without the empty space that follows a step */
function inner(el) {
  if (!el.classList.contains('step')) return el;
  return { getBoundingClientRect() { const a = el.firstElementChild.getBoundingClientRect(), b = el.lastElementChild.getBoundingClientRect(); return { top: a.top, height: b.bottom - a.top }; } };
}
function sample(y) {
  let i = 0; while (i < stops.length - 2 && stops[i + 1].y <= y) i++;
  const a = stops[i], b = stops[i + 1], t = clamp((y - a.y) / Math.max(1, b.y - a.y));
  const near = t < .5 ? a : b;
  if (calm) return { fov: 52, ...near.pose, near };
  const e = smooth(t), p = a.pose, q = b.pose;
  /* pull back a little on long flights so the whole tree is seen turning */
  const lift = Math.sin(e * Math.PI) * Math.min(1.6, Math.abs(q.az - p.az) * .9);
  return { T: mixv(p.T, q.T, e), az: mix(p.az, q.az, e), el: mix(p.el, q.el, e), dist: mix(p.dist, q.dist, e) + lift, fov: mix(p.fov || 52, q.fov || 52, e), near };
}
function travel(stop) { if (stop) scrollTo({ top: stop.y + 1, behavior: calm ? 'auto' : 'smooth' }); }

/* ------------------------------------------------ page behaviour that works without 3D */
const menu = $('#menu'), links = $('#links');
const closeMenu = () => { links.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); };
menu.onclick = () => menu.setAttribute('aria-expanded', String(links.classList.toggle('open')));
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const stop = stops.find(s => s.id && '#' + s.id === a.getAttribute('href'));
  if (!stop) return;
  e.preventDefault(); closeMenu(); travel(stop);
  try { history.replaceState(null, '', a.getAttribute('href')); } catch (_) {}
  if (a.classList.contains('skip')) { stop.el.tabIndex = -1; stop.el.focus({ preventScroll: true }); }
});
$('#dot').onclick = e => { const n = $('#note'); n.hidden = !n.hidden; e.currentTarget.setAttribute('aria-expanded', String(!n.hidden)); measure(); };

const COMMANDS = ['nmap -sV -p- ctf.iitjammu.ac.in', 'sudo snort -A console -c /etc/snort/snort.conf', 'wireshark -i wlan0 -k', 'gobuster dir -u http://target -w common.txt',
  'tracebox -p tcp -d 443 measure.iitb.ac.in', 'python3 validator.py --track-session live', 'echo "one branch, one node, one future"'];
if (!calm) {
  const out = $('#typed'); let c = 0, n = COMMANDS[0].length, back = true;
  (function type() {
    const full = COMMANDS[c]; let wait;
    if (back) { n -= 2; wait = 16; if (n <= 0) { n = 0; back = false; c = (c + 1) % COMMANDS.length; wait = 420; } }
    else { n++; wait = 45 + Math.random() * 50; if (n >= full.length) { back = true; wait = 2200; } }
    out.textContent = full.slice(0, n); setTimeout(type, wait);
  })();
}

/* the hidden flag: five taps on the origin node, or on HS:// */
let taps = 0, lastTap = 0, collapseAt = 0; const egg = $('#egg');
function tap() {
  const now = Date.now(); taps = now - lastTap > 2500 ? 1 : taps + 1; lastTap = now;
  if (taps < 5) return false;
  taps = 0; collapseAt = performance.now(); setTimeout(() => egg.showModal(), calm ? 0 : 1000); return true;
}
$('#brand').onclick = () => { if (!tap() && taps === 1) travel(stops[0]); };
$('#eggclose').onclick = () => egg.close();
egg.onclick = e => { if (e.target === egg) egg.close(); };
egg.onclose = () => { collapseAt = 0; wake(); };

const navLinks = $$('#links a[href^="#"]'); let shown = null, litEl = null;
function mark(near) {
  if (near.limb !== shown) {
    shown = near.limb;
    navLinks.forEach(a => a.getAttribute('href') === '#' + shown ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
  const el = near.node ? near.el : null;
  if (el !== litEl) { if (litEl) litEl.classList.remove('on'); if (el) el.classList.add('on'); litEl = el; }
}

/* ------------------------------------------------ WebGL */
const canvas = $('#tree');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
let wake = () => {};
measure();
addEventListener('resize', () => { measure(); wake(); });
if (document.fonts) document.fonts.ready.then(() => { measure(); wake(); });
addEventListener('load', measure);
if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => { measure(); wake(); }); ro.observe($('main')); }

if (!gl) {                       /* no 3D here: a still picture of the tree sits behind the text */
  root.classList.add('still');
  const plain = () => mark(sample(scrollY).near); addEventListener('scroll', plain, { passive: true }); plain();
  return;
}

const NL = LIMBS.length, NN = nodes.length, PALETTE = `
const vec3 AMB=vec3(.91,.61,.26), CYN=vec3(.27,.83,.87), FLR=vec3(1.,.85,.58), SKY=vec3(.0275,.0353,.051), MIST=vec3(.026,.052,.066);
const float NEAR=.12, FAR=90.;
vec3 tint(float c){ return c>1.5 ? vec3(.52,.6,.7) : mix(AMB,CYN,smoothstep(0.,.8,c)); }`;
const program = (vs, fs) => {
  const p = gl.createProgram();
  [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, src]) => {
    const s = gl.createShader(k); gl.shaderSource(s, '#version 300 es\nprecision highp float;' + src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  });
  ['aP', 'aN', 'aD', 'aC', 'aS'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
  return { p, u };
};

/* wood: aP centre line, aN outward direction, aD = radius birth limb colour, aC = angle length node distance-to-node, aS surface normal */
const tube = program(`
in vec3 aP; in vec3 aN; in vec4 aD; in vec4 aC; in vec3 aS; uniform mat4 uV,uM; uniform float uW[${NL}],uAct[${NN}],uGrow,uEnd,uPx,uFat,uDist;
out vec3 vN,vO,vQ; out float vB,vC,vW,vZ,vR; out vec2 vG;
void main(){
  /* it breaks the ground as a sapling and puts on wood until it is old */
  float age=clamp((uGrow-aD.y)/max(.3,(uEnd-aD.y)*.82),0.,1.); age=.13+.87*age*age*(3.-2.*age);
  vec3 P=aP; if(aD.z<.5&&P.y>0.) P.y*=smoothstep(.13,.85,age)*.96+.04;                /* young roots lie flat, then climb the trunk */
  vec4 c=uV*vec4(P,1.); float z=-c.z, r=max(aD.x*age,z*uPx*.6)*(aD.z<.5?1.:smoothstep(.3,1.2,z));
  r*=mix(smoothstep(.55,.95,z/uDist),1.,smoothstep(.2,.45,uW[int(aD.z+.5)]));                 /* branches you are not reading about make way for the one you are */
  if(uFat>.5) r+=.03+min(r,.09)*.9+.004*z;
  c.xyz+=mat3(uV)*aN*r; gl_Position=uM*c;
  vN=mat3(uV)*(uFat>.5?aN:aS); vO=aS; vB=aD.y; vC=aD.w; vW=uW[int(aD.z+.5)]; vZ=z; vR=r/z;
  float t=aC.x*6.28318; vQ=vec3(vec2(cos(t),sin(t))*aD.x*13.,aC.y*1.35);
  vG=vec2(exp(-aC.w*aC.w*9.),aC.z<0.?0.:uAct[int(aC.z+.5)]);
}`, PALETTE + `
in vec3 vN,vO,vQ; in float vB,vC,vW,vZ,vR; in vec2 vG; uniform float uGrow,uEnd,uT,uFat,uDist,uMist,uPx; out vec4 o;
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  if(vB>uGrow) discard;
  vec3 n=normalize(vN),b=tint(vC); float f=clamp(n.z,0.,1.), far=1.-exp(-max(0.,vZ-uDist*1.12)*uMist);
  float head=exp((vB-uGrow)*8.)*step(uGrow,uEnd-.02), flow=fract(vB*.7-uT*.11)-.5, run=exp(-flow*flow*260.);
  if(uFat>.5){ float a=pow(f,3.)*(.10+run*.08+head*.4+vG.x*.12*vG.y)*vW*vW*(1.-far*.8); o=vec4(b*a,0.); return; }
  float key=max(dot(n,normalize(vec3(-.5,.72,.48))),0.), rim=pow(1.-f,3.), near=smoothstep(.003,.011,vR);
  vec3 c=b*(.10+.42*key+.22*rim+.12*f);                       /* thin or far away: a plain lit twig */
  if(near>0.){                                                 /* close up: dark plates of bark with light in the cracks */
    vec3 p=vQ*vec3(1.,1.,.62); float a=vn(p*1.7+3.)-.5,e=vn(p*1.3+31.)-.5; p+=.55*vec3(a,e,a-e);
    float q=max(length(dFdx(vQ)),length(dFdy(vQ))), s=vn(p), t=.5,u=.5,g=.5;              /* q: bark cells per pixel. Skip detail too fine to see */
    float ft=1.-smoothstep(.22,.6,q*2.2), fu=1.-smoothstep(.22,.6,q*4.6), fg=1.-smoothstep(.22,.6,q*11.);
    if(ft>0.) t=mix(.5,vn(p*vec3(2.1,2.1,2.4)+9.),ft);
    if(fu>0.&&vW>.25) u=mix(.5,vn(p*vec3(4.6,4.6,4.2)+3.),fu);
    if(fg>0.&&vW>.25) g=mix(.5,vn(p*vec3(11.,11.,7.)+5.),fg);
    float h=s*.50+t*.27+u*.15+g*.08, ridge=1.-abs(2.*h-1.), groove=smoothstep(.84,.99,ridge);  /* the grooves between plates of bark */
    float tone=smoothstep(.18,.85,abs(2.*h-1.)*1.5+.25*u+.20*g), px=max(vZ*uPx,1e-4), depth=(1.-groove)*.030+h*.030+g*.006;
    vec2 slope=clamp(vec2(dFdx(depth),dFdy(depth))/px,-1.6,1.6);
    n=normalize(n+vec3(-slope,0.)*near); key=max(dot(n,normalize(vec3(-.5,.72,.48))),0.); f=clamp(n.z,0.,1.);
    float crack=groove*(.35+1.1*t)*(.55+.7*g);
    vec3 bark=b*(.014+.30*key*(.35+.65*tone)*(.7+.6*g))+b*rim*.10+mix(b,FLR,.12)*crack*(.10+.26*f);
    float moss=smoothstep(.2,.9,vO.y)*smoothstep(.40,.62,s*.6+u*.4);
    bark=mix(bark,CYN*(.03+.26*key*tone+.05*f),moss*.62);                                  /* moss on the upper side */
    bark+=mix(b,FLR,.35+.4*vG.y)*vG.x*(.05+.34*vG.y)*(crack*2.0+.04+.34*f*f*(.4+.8*tone));             /* a node lighting the wood from inside */
    c=mix(c,bark,near);
  }
  c+=b*run*.22*vW+FLR*head*.8;
  o=vec4(mix(c*mix(.15,1.,vW),MIST,far),1.);
}`);

/* everything round: nodes, twig tips, packets, dust */
const spark = program(`
in vec3 aP; in float aN; in vec4 aD; in float aC; in float aS; uniform mat4 uV,uM; uniform float uW[${NL}],uGrow,uPx,uDist,uMist,uKn,uKf,uCap;
out float vC,vA,vW,vS,vB; flat out float vD;
void main(){
  vec4 c=uV*vec4(aP,1.); float z=-c.z, pop=aD.y<0.?1.:smoothstep(0.,.35,uGrow-aD.y);
  gl_Position=uM*c; vD=z-aS-.05-aN*2.2;
  float s=max(aD.x*(1.+aN*.9)*pop/(max(z,.05)*uPx),(aD.x>.2?9.:2.2)*step(.01,pop));
  float k=clamp(z<uDist?(uDist/z-1.22)*uKn:(.75-uDist/z)*uKf,0.,uCap)*(1.-aN);        /* how far out of focus, in pixels */
  float big=min(s+k*2.*step(.01,pop),420.); gl_PointSize=big; vB=clamp(k*2./(s+1.),0.,1.);
  vC=aC; vA=aN; vS=s/big; vW=uW[int(aD.z+.5)]*aD.w*mix(1.,.10+.9*exp(-max(0.,z-uDist*1.12)*uMist*.8),1.-aN)*smoothstep(.15,.5,z)*pow(vS,.95);
}`, PALETTE + `
in float vC,vA,vW,vS,vB; flat in float vD; uniform sampler2D tZ; uniform vec2 uSize; uniform float uDeep; out vec4 o;
void main(){
  float d=length(gl_PointCoord*2.-1.); if(d>1.) discard;
  if(uDeep>.5){ float q=texture(tZ,gl_FragCoord.xy/uSize).r*2.-1., z=2.*NEAR*FAR/(FAR+NEAR-q*(FAR-NEAR)); if(vD>z) discard; }
  float core=smoothstep(.27,.19,d), glow=pow(1.-d,3.)*.55, ring=smoothstep(.06,0.,abs(d-.5))*vA;
  float disc=smoothstep(1.,.86,d)*(.55+.45*smoothstep(.55,.95,d));                        /* a lens draws a far light as a soft-edged coin */
  vec3 c=mix(tint(vC),FLR,max(vA*.85,core*.35*(1.-vB)));
  o=vec4(c*(mix(core+glow*(1.+vA),disc*.62,vB)+ring*.8)*vW,0.);
}`);

/* the ground: solid earth lit by the tree, with the rings of a network spreading through it */
const ground = program(`
in vec3 aP; uniform mat4 uV,uM; out vec2 vP;
void main(){ vP=aP.xz; gl_Position=uM*uV*vec4(aP,1.); }`, PALETTE + `
in vec2 vP; uniform float uT,uA,uGrow,uEnd; out vec4 o;
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  float r=length(vP), up=clamp(uGrow/uEnd*1.6,0.,1.), w=fwidth(r)*1.1, k=abs(fract(r*.8+.5)-.5)/.8;
  float line=smoothstep(w,0.,k)*.30*min(1.,.02/max(w,.0001)), g=r-mod(uT*.7,11.), ping=exp(-g*g*26.)*.34;
  float soil=.40+1.5*n2(vP*2.6)*n2(vP*.9+4.)*(.5+n2(vP*11.));
  vec3 c=SKY*.8+AMB*.115*soil*exp(-max(0.,r-1.3)*.40)*up+CYN*.030*soil*exp(-r*.2)*up;
  c+=mix(AMB,CYN,clamp(r*.2,0.,1.))*(line+ping)*exp(-r*.26)*uA*up;
  c=mix(c,MIST,1.-exp(-max(0.,r-5.)*.16)); float a=1.-smoothstep(12.,24.,r); c+=(h2(gl_FragCoord.xy)-.5)*.006;
  o=vec4(c*a,a);
}`);

/* the air behind the tree */
const sky = program(`
in vec3 aP; out vec2 vP; void main(){ vP=aP.xz; gl_Position=vec4(aP.xz,.9999,1.); }`, PALETTE + `
in vec2 vP; uniform float uX,uY,uZ,uR,uH,uT; out vec4 o;
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); vec2 h=fract(sin(vec2(i,i+1.)*12.9898)*43758.5453); return mix(h.x,h.y,f); }
void main(){
  vec2 d=(vP-vec2(uX,uY))*vec2(uR,1.)/uZ, e=vec2((vP.x-uX+.35)*uR,1.9-vP.y); float q=dot(d,d), a=atan(e.x,e.y)*7.;
  float shaft=pow(n1(a+uT*.018)*.65+n1(a*2.7-uT*.011)*.35,2.6)*exp(-max(0.,length(e)-.5)*.75);
  vec3 c=mix(SKY,MIST,uH*exp(-q*.35)*.9)+CYN*.045*uH*exp(-q*1.1)+AMB*.022*uH*exp(-q*3.)+mix(CYN,FLR,.25)*shaft*.085*uH;
  c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)*.007; o=vec4(c,1.);
}`);

/* the lens: whatever is much nearer or farther than the thing being looked at goes soft */
const flat2 = 'in vec3 aP; out vec2 vU; void main(){ vU=aP.xz*.5+.5; gl_Position=vec4(aP.xz,0.,1.); }';
const LENS_GLSL = PALETTE + `
in vec2 vU; out vec4 o; uniform sampler2D tC,tZ,tB; uniform vec2 uSize; uniform float uDist,uKn,uKf,uCap,uSoft;
float lin(vec2 p){ float q=texture(tZ,p).r*2.-1.; return 2.*NEAR*FAR/(FAR+NEAR-q*(FAR-NEAR)); }
float coc(float z){ return clamp(z<uDist?(uDist/z-1.22)*uKn:(.75-uDist/z)*uKf,0.,uCap); }`;
const blur = program(flat2, LENS_GLSL + `
void main(){
  float z0=lin(vU), c0=coc(z0), tot=1., spill=0., a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; vec3 col=texture(tC,vU).rgb;
  for(int i=0;i<28;i++){
    float r=(float(i)+.6)/28.*uCap; vec2 p=vU+vec2(cos(a),sin(a))*r/uSize; a+=2.39996;
    float z=lin(p), c=coc(z); if(z>z0*1.04) c=min(c,c0*1.6);                               /* what is behind never smears over what is in front */
    float m=smoothstep(r-uCap*.10,r+uCap*.04,c); col+=mix(col/tot,texture(tC,p).rgb,m); tot+=1.; if(z<z0*.92) spill+=m;
  }
  o=vec4(col/tot,clamp(spill/28.*3.,0.,1.));
}`);
const finish = program(flat2, LENS_GLSL + `
void main(){
  vec3 c=texture(tC,vU).rgb; vec2 h=3./uSize;
  if(uSoft>.5){
    vec4 b=texture(tB,vU)*.28+(texture(tB,vU+h*vec2(.9,.4))+texture(tB,vU+h*vec2(-.4,.9))+texture(tB,vU+h*vec2(-.9,-.4))+texture(tB,vU+h*vec2(.4,-.9)))*.18;
    vec2 q=1.1/uSize; float k=min(coc(lin(vU)),min(min(coc(lin(vU+vec2(q.x,0.))),coc(lin(vU-vec2(q.x,0.)))),min(coc(lin(vU+vec2(0.,q.y))),coc(lin(vU-vec2(0.,q.y))))));
    c=mix(c,b.rgb,smoothstep(.8,3.2,max(b.a*uCap,k)));
  }
  o=vec4(c+(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)*.0075,1.);
}`);

const buffer = (data, use = gl.STATIC_DRAW, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; };
const attr = (i, n, stride, off) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); };

/* wood */
const tubes = (() => {
  const v = [], ix = []; let base = 0;
  for (const p of paths) {
    const n = p.pts.length, R0 = Math.max(...p.rads), M = p.sides || (R0 > .1 ? 16 : R0 > .04 ? 7 : R0 > .02 ? 5 : 4), seed = (base * .37) % 50, ring = []; let u = null, len = 0;
    const along = [0]; for (let i = 1; i < n; i++) along.push(len += Math.hypot(...sub(p.pts[i], p.pts[i - 1])));
    const marks = p.marks.map(id => { let best = 0, bd = 1e9; p.pts.forEach((q, i) => { const d = Math.hypot(...sub(q, nodes[id].p)); if (d < bd) { bd = d; best = i; } }); return { id, at: along[best] + dot(sub(nodes[id].p, p.pts[best]), unit(sub(p.pts[Math.min(n - 1, best + 1)], p.pts[Math.max(0, best - 1)]))) }; });
    for (let i = 0; i < n; i++) {
      const d = unit(sub(p.pts[Math.min(n - 1, i + 1)], p.pts[Math.max(0, i - 1)]));
      u = u ? unit(add(u, d, -dot(u, d))) : basis(d)[0]; const w = cross(d, u), row = [];
      let mark = null; for (const m of marks) { const q = Math.abs(along[i] - m.at); if (!mark || q < mark.q) mark = { q, id: m.id }; }
      for (let j = 0; j <= M; j++) {
        const a = j % M / M * TAU, c = Math.cos(a), s = Math.sin(a), dir = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s];
        const rad = p.rads[i] * (p.shape ? p.shape(dir, p.pts[i]) : 1) * (mark && p.limb > 1 ? 1 + .2 * bump(mark.q, .17) : 1);
        row.push({ dir, rad, at: add(p.pts[i], dir, rad) });
      }
      ring.push({ row, mark });
    }
    for (let i = 0; i < n; i++) for (let j = 0; j <= M; j++) {
      const { dir, rad } = ring[i].row[j], t = i / (n - 1), mark = ring[i].mark; let nrm = dir;
      if (p.shape) {
        const a = ring[i].row[(j + 1) % M].at, b = ring[i].row[(j - 1 + M) % M].at, e = ring[Math.min(n - 1, i + 1)].row[j].at, g = ring[Math.max(0, i - 1)].row[j].at;
        nrm = unit(cross(sub(a, b), sub(e, g))); if (dot(nrm, dir) < 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
      }
      v.push(...p.pts[i], ...dir, rad, mix(p.b0, p.b1, t), p.limb, mix(p.c0, p.c1, t), j / M, along[i] + seed, mark ? mark.id : -1, mark ? mark.q : 9, ...nrm);
      if (i && j < M) { const k = base + i * (M + 1) + j, q = k - M - 1; ix.push(q, k, k + 1, q, k + 1, q + 1); }
    }
    base += n * (M + 1);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  buffer(new Float32Array(v)); attr(0, 3, 17, 0); attr(1, 3, 17, 3); attr(2, 4, 17, 6); attr(3, 4, 17, 10); attr(4, 3, 17, 14);
  buffer(new Uint32Array(ix), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
  return { vao, count: ix.length, verts: base };
})();
const END = Math.max(...paths.map(p => p.b1)) + .5;

/* points: x y z · act · size birth limb strength · colour · depth of wood in front */
const points = (rows, use) => {
  const data = new Float32Array(rows.flat()), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = buffer(data, use); attr(0, 3, 10, 0); attr(1, 1, 10, 3); attr(2, 4, 10, 4); attr(3, 1, 10, 8); attr(4, 1, 10, 9);
  return { vao, buf, data, count: rows.length };
};
const rnd2 = seeded(77), DUST = limbId('dust');
const jig = s => (rnd2() - .5) * s;
const leaves = points(tips.flatMap(t => [[...t.p, 0, .06, t.b, t.limb, .8, 1, 0], ...Array.from({ length: 4 }, () => [t.p[0] + jig(.8), t.p[1] + jig(.65), t.p[2] + jig(.8), 0, .03 + rnd2() * .045, t.b + rnd2() * .4, t.limb, .22 + rnd2() * .4, rnd2() < .07 ? .1 : .6 + rnd2() * .4, 0])]));
const dust = points(Array.from({ length: 1100 }, () => { const a = rnd2() * TAU, q = 1.6 + 13 * rnd2(); return [Math.cos(a) * q, rnd2() * 14, Math.sin(a) * q, 0, .018 + rnd2() * .03, -1, DUST, .25 + rnd2() * .5, rnd2() < .3 ? 0 : 2, 0]; }));
const nodeDots = points(nodes.map(n => [...n.p, 0, n.size, n.b + .3, n.limb, 1, n.c, n.thick * 2]), gl.DYNAMIC_DRAW);
const packetDots = points(Array.from({ length: PACKETS }, () => [0, -99, 0, 0, .085, -1, 0, 1, 0, 0]), gl.DYNAMIC_DRAW);
const byLimb = LIMBS.map((_, i) => paths.filter(p => p.limb === i));
const packets = Array.from({ length: PACKETS }, () => ({ u: 2, wait: Math.random() * 3 }));
const floor = (() => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const s = 25; buffer(new Float32Array([-s, 0, -s, s, 0, -s, -s, 0, s, s, 0, s])); attr(0, 3, 3, 0); return vao; })();
const screen = (() => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(new Float32Array([-1, 0, -1, 3, 0, -1, -1, 0, 3])); attr(0, 3, 3, 0); return vao; })();
gl.bindVertexArray(null);
const glow = new Float32Array(NN);

/* ------------------------------------------------ labels */
const labelBox = $('#labels');
const tag = (text, cls, href) => { const e = document.createElement(href ? 'a' : 'span'); e.className = 'tag ' + cls; e.textContent = text; if (href) { e.href = href; e.tabIndex = -1; } labelBox.append(e); return { e, w: 0, on: false }; };
const signs = [
  ...BRANCHES.map(n => ({ ...tag(n, 'big', '#' + n), p: hubs[n].tip })),
  { ...tag('the future', 'big amber', '#future'), p: hubs.future },
  { ...tag('timeline', 'big amber', '#timeline'), p: trunkAt(1.7), dx: 1 },
  { ...tag('origin', 'big amber', '#origin'), p: [0, .16, 0], dx: 1 },
  ...undefinedTips.map(p => ({ ...tag('undefined', 'grey'), p }))
];
nodes.forEach(n => { if (n.el) n.tag = tag(n.label, ''); });

/* ------------------------------------------------ frame */
const LENS_ON = LENS > 0, V = new Float32Array(16), P = new Float32Array(16);
let fov = 52 * RAD, eye = [0, 0, 0], cam = null, vel = null, spin = 0, drag = 0, dragging = null, clock = 0, last = 0, grow = calm ? END : 0, asleep = false, slow = 0, frames = 0, quality = 1, tried = 0, settled = false;
const weight = new Float32Array(NL).fill(1);
const project = p => {
  const x = V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12], y = V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13], z = V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14];
  return z > -.2 ? null : [(P[0] * x / -z - P[8]) * .5 * W + W / 2, H / 2 - (P[5] * y / -z - P[9]) * .5 * H, -z];
};
function setCamera(c, shiftX, shiftY) {
  fov = c.fov * RAD; eye = add(c.T, heading(c.az, c.el), c.dist); eye[1] = Math.max(.5, eye[1]);   /* eye level: never below the ground */
  const f = unit(sub(c.T, eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f);
  V.set([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]);
  const t = 1 / Math.tan(fov / 2), n = .12, z = 90;
  P.set([t / (W / H), 0, 0, 0, 0, t, 0, 0, -shiftX, -shiftY, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]);
}
function size() {
  dpr = Math.min(devicePixelRatio || 1, narrow ? 1.6 : 1.5, Math.sqrt(1.9e6 / (W * H))) * quality;
  const w = Math.round(W * dpr), h = Math.round(H * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; film(w, h); }
}
/* the tree is first photographed into these, then developed through the lens */
const shot = { ok: false };
function film(w, h) {
  for (const k of ['msaa', 'flat', 'soft']) if (shot[k]) gl.deleteFramebuffer(shot[k]);
  for (const k of ['rc', 'rz']) if (shot[k]) gl.deleteRenderbuffer(shot[k]);
  for (const k of ['c', 'z', 'b']) if (shot[k]) gl.deleteTexture(shot[k]);
  const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), F = gl.FRAMEBUFFER, T = gl.TEXTURE_2D, R = gl.RENDERBUFFER;
  const rb = (fmt, at) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(R, b); gl.renderbufferStorageMultisample(R, n, fmt, w, h); gl.framebufferRenderbuffer(F, at, R, b); return b; };
  const tex = (unitNo, inner, fmt, type, W2, H2, filter, at) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(T, t); gl.texImage2D(T, 0, inner, W2, H2, 0, fmt, type, null);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(F, at, T, t, 0); return t;
  };
  const good = () => gl.checkFramebufferStatus(F) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(F, shot.msaa = gl.createFramebuffer()); shot.rc = rb(gl.RGBA8, gl.COLOR_ATTACHMENT0); shot.rz = rb(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT); let ok = good();
  gl.bindFramebuffer(F, shot.flat = gl.createFramebuffer());
  shot.c = tex(0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, w, h, gl.LINEAR, gl.COLOR_ATTACHMENT0); shot.z = tex(1, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, w, h, gl.NEAREST, gl.DEPTH_ATTACHMENT); ok = ok && good();
  shot.w = Math.ceil(w / 3); shot.h = Math.ceil(h / 3);
  gl.bindFramebuffer(F, shot.soft = gl.createFramebuffer()); shot.b = tex(2, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, shot.w, shot.h, gl.LINEAR, gl.COLOR_ATTACHMENT0); ok = ok && good();
  gl.bindFramebuffer(F, null); shot.ok = ok;
}
const use = (prog, extra) => {
  gl.useProgram(prog.p); const u = prog.u;
  gl.uniformMatrix4fv(u.uV, false, V); gl.uniformMatrix4fv(u.uM, false, P);
  if (u.uW) gl.uniform1fv(u.uW, weight); if (u.uAct) gl.uniform1fv(u.uAct, glow);
  if (u.tC) gl.uniform1i(u.tC, 0); if (u.tZ) gl.uniform1i(u.tZ, 1); if (u.tB) gl.uniform1i(u.tB, 2); if (u.uSize) gl.uniform2f(u.uSize, canvas.width, canvas.height);
  const lensPx = Math.min(canvas.height, canvas.width * 1.1) * LENS;
  const all = { uGrow: grow, uEnd: END, uT: clock, uPx: 2 * Math.tan(fov / 2) / canvas.height, uDist: cam.dist, uMist: .115, uKn: .021 * lensPx, uKf: .012 * lensPx, uCap: Math.max(.01, .036 * lensPx), uDeep: +shot.ok, ...extra };
  for (const k in all) if (u[k]) gl.uniform1f(u[k], all[k]);
};

/* critically damped spring: value, target, speed, settling time, step, top speed */
const glide = (v, to, sp, time, dt, top) => { const w = 2 / time, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), c = clamp(v - to, -top * time, top * time), m = (sp + w * c) * dt; return [v - c + (c + m) * e, (sp - w * m) * e]; };
const scrim = $('#scrim'), cam_hero = () => cam ? cam.hero : 1;
function frame(now) {
  const raw = last ? (now - last) / 1000 : .016, dt = Math.min(.1, raw); last = now;
  if (!calm) { clock += dt; grow = Math.min(END, grow + dt * END / GROW_SECONDS); }
  size();

  /* where should the camera be? */
  const y = clamp(scrollY, 0, root.scrollHeight), goal = sample(y), near = goal.near, hero = calm ? +(near.limb === 'hero') : 1 - smooth(clamp(y / (H * .75)));
  mark(near); scrim.style.opacity = narrow ? 1 : (1 - .3 * cam_hero()).toFixed(2);
  if (!calm && hero > .98 && !dragging) { spin += dt * HERO_SPIN; if (spin > Math.PI) spin -= TAU; }
  if (!dragging && hero < .98) drag *= Math.exp(-dt * 2.4);
  goal.dist *= reach;
  if (!cam) {
    cam = { T: goal.T, az: goal.az, el: goal.el, dist: goal.dist, fov: goal.fov, hero }; vel = { T: [0, 0, 0], az: 0, el: 0, dist: 0, fov: 0, hero: 0 };
    if (!calm && y < 10) { cam.dist *= .6; cam.T = [0, .95, 0]; cam.el = -5 * RAD; }
  }
  if (calm) Object.assign(cam, { T: goal.T, az: goal.az, el: goal.el, dist: goal.dist, fov: goal.fov, hero });
  else {
    /* eases in, glides, eases out; turning is slowest of all */
    const born = grow < END && y < 10, t = (born ? 2.4 : .95) * GLIDE, turn = (born ? 2.4 : 1.35) * GLIDE;
    cam.T = cam.T.map((v, i) => { const [a, b] = glide(v, goal.T[i], vel.T[i], t, dt, 1e3); vel.T[i] = b; return a; });
    for (const q of ['el', 'dist', 'fov', 'hero']) [cam[q], vel[q]] = glide(cam[q], goal[q] === undefined ? hero : goal[q], vel[q], t, dt, 1e3);
    [cam.az, vel.az] = glide(cam.az, goal.az, vel.az, turn, dt, Math.max(.38, Math.abs(goal.az - cam.az) / 3) / GLIDE);
  }
  const pan = narrow ? [0, mix(.36, .42, cam.hero)] : [mix(.36, .24, cam.hero), 0];
  setCamera({ ...cam, az: cam.az + spin * cam.hero + drag }, ...pan);

  /* light the branch being read, dim the rest */
  const active = limbId(near.limb), falling = collapseAt ? clamp((now - collapseAt) / 1300) : 0;
  for (let i = 0; i < NL; i++) {
    let w = near.limb === 'hero' || near.limb === 'future' ? (LIMBS[i] === 'wild' ? .5 : 1) : i === active ? 1 : LIMBS[i] === 'timeline' || LIMBS[i] === 'future' ? .5 : .17;
    if (LIMBS[i] === 'dust') w = 1;
    if (falling && LIMBS[i] !== 'future' && LIMBS[i] !== 'dust') w *= (1 - falling) * (.4 + .6 * Math.abs(Math.sin(now / 45 + i * 2)));
    weight[i] = calm || falling ? w : mix(weight[i], w, 1 - Math.exp(-dt * 4));
  }
  nodes.forEach((n, i) => {
    const want = near.node === n || (n.origin && near.limb === 'origin' && !near.node) || (!n.el && !n.origin && near.limb === 'future') || n === hover ? 1 : 0;
    n.act = calm ? want : mix(n.act, want, 1 - Math.exp(-dt * 7)); nodeDots.data[i * 10 + 3] = n.act; glow[i] = n.act;
  });

  /* packets */
  if (!calm && grow >= END) packets.forEach((q, i) => {
    if (q.u > 1) {
      if ((q.wait -= dt) > 0) return;
      const pool = active >= 0 && Math.random() < Math.min(.7, byLimb[active].length / 60 + .08) && byLimb[active].length ? byLimb[active] : paths;
      q.path = pool[Math.random() * pool.length | 0]; q.u = 0; q.wait = Math.random() * .8; q.v = 1 / (q.path.pts.length * .16 + .4); q.c = Math.random() < .5 ? 0 : 1;
    }
    q.u += dt * q.v; const m = q.path.pts.length - 1, x = clamp(q.u) * m, j = Math.min(m - 1, x | 0), o = i * 10;
    packetDots.data.set(mixv(q.path.pts[j], q.path.pts[j + 1], x - j), o);
    packetDots.data[o + 6] = q.path.limb; packetDots.data[o + 7] = Math.sin(clamp(q.u) * Math.PI) * 1.2; packetDots.data[o + 8] = q.c; packetDots.data[o + 9] = q.path.rads[j] * 1.4;
  });

  /* draw */
  gl.bindFramebuffer(gl.FRAMEBUFFER, shot.ok ? shot.msaa : null);
  gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.0275, .0353, .051, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  const heart = project([0, 5, 0]) || [W / 2, H / 2, 1], big = 5.5 / Math.tan(fov / 2) / heart[2];
  use(sky, { uX: heart[0] / W * 2 - 1, uY: 1 - heart[1] / H * 2, uZ: big, uR: W / H, uH: clamp(grow / END * 1.4 - .3) * (falling ? 1 - falling : 1) }); gl.bindVertexArray(screen); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  use(tube, { uFat: 0 }); gl.bindVertexArray(tubes.vao); gl.drawElements(gl.TRIANGLES, tubes.count, gl.UNSIGNED_INT, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  use(ground, { uA: near.limb === 'origin' || near.limb === 'timeline' ? 1 : .6 }); gl.bindVertexArray(floor); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  if (quality > .5) { use(tube, { uFat: 1 }); gl.bindVertexArray(tubes.vao); gl.enable(gl.CULL_FACE); gl.drawElements(gl.TRIANGLES, tubes.count, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE); }
  if (shot.ok) {
    const w = canvas.width, h = canvas.height, soft = LENS_ON;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, shot.msaa); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, shot.flat);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(screen);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shot.c); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shot.z);
    if (soft) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, shot.soft); gl.viewport(0, 0, shot.w, shot.h); use(blur); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shot.b);
    use(finish, { uSoft: +soft }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  }
  use(spark);
  for (const s of [dust, leaves, nodeDots, packetDots]) {
    gl.bindVertexArray(s.vao);
    if (s === nodeDots || s === packetDots) { gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.data); }
    gl.drawArrays(gl.POINTS, 0, s.count);
  }
  overlay(near, hero, falling); fadeWords();

  /* if this device struggles, draw fewer pixels */
  if (!calm && grow >= END && raw < .12 && !settled) {          /* a paused tab is not a slow device */
    slow += raw;
    if (++frames >= 45) {
      const mean = slow / frames; slow = 0; frames = 0;
      if (tried && mean > tried * .93) { quality += .15; settled = true; }              /* fewer pixels did not help: put them back */
      else if (mean > .0215 && quality > .6) { tried = mean; quality -= .15; }
      else tried = 0;
    }
  }
}

const leader = $('#leader path'), range = document.createRange();
function overlay(near, hero, falling) {
  const taken = [], show = (t, q, alpha, dx, dy) => {
    if (!q || alpha < .02) { if (t.on) { t.e.style.opacity = 0; t.e.style.pointerEvents = 'none'; t.on = false; } return; }
    t.w = t.w || t.e.offsetWidth; const x = q[0] + dx, y = q[1] + dy - 15, box = [x, y, x + t.w, y + 30];
    const clash = x < 0 || x + t.w > W || y < 48 || (narrow && y > H * .46) || (!narrow && x < W * .06 + Math.min(500, W * .39) + 24 && (hero < .5 || y < H * .82)) || taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
    t.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    if (!clash) taken.push(box);
    t.e.style.opacity = clash ? 0 : alpha; t.e.style.pointerEvents = clash || !t.e.href ? 'none' : 'auto'; t.on = true;
  };
  const grown = clamp((grow - END * .72) * 3);
  signs.forEach(s => { const q = hero > .5 && !falling ? project(s.p) : null; show(s, q, q ? grown * hero * clamp(1.25 - (q[2] - cam.dist) * .1, .35, 1) : 0, q && s.dx ? 1.02 * GIRTH * H / 2 / Math.tan(fov / 2) / q[2] : 10, 0); });
  let at = null;
  const order = nodes.filter(n => n.tag).sort((a, b) => b.act - a.act);
  order.forEach(n => {
    const mine = LIMBS[n.limb] === near.limb && !falling, q = mine || n.act > .3 ? project(n.p) : null, now = near.node === n;
    if (now) at = q;
    n.tag.e.classList.toggle('now', now); show(n.tag, q, now || n === hover ? 1 : mine ? .55 : 0, now ? 34 : 14, 0);
  });
  /* a thin line from the words to their node */
  let d = '';
  if (at && !narrow && !falling) {
    const el = $('h3,strong', near.el); range.selectNodeContents(el); const b = range.getBoundingClientRect(), x = b.right + 18, y = b.top + b.height / 2, off = Math.abs(y - H / 2) / H;
    if (at[0] - x > 40 && off < .42) { const g = 16, a = Math.atan2(at[1] - y, at[0] - x - 34); d = `M${x} ${y}h34L${(at[0] - Math.cos(a) * g).toFixed(1)} ${(at[1] - Math.sin(a) * g).toFixed(1)}`; leader.style.opacity = .75 * clamp((.42 - off) * 6) * near.node.act; }
  }
  leader.setAttribute('d', d);
}

/* phones: the tree owns the top of the screen, so words fade out as they rise into it */
const words = $$('main section:not(.hero):not(#future) :is(header>*,.prose>*,.step>*,.rows>li,.sub,.dot,#note,section>p)');
let fadedAt = -1;
function fadeWords() {
  const key = narrow ? scrollY : -2; if (key === fadedAt) return; fadedAt = key;
  words.forEach(e => {
    if (!narrow) { e.style.opacity = ''; return; }
    const b = e.getBoundingClientRect(); if (b.bottom < -80 || b.top > H + 80) return;
    e.style.opacity = clamp((Math.min(b.bottom - 20, b.top + b.height * .6) / H - .27) / .15).toFixed(2);
  });
}

/* ------------------------------------------------ touch the tree */
let hover = null, moved = 0;
const pick = (x, y) => { let best = null, bd = 30; for (const n of nodes) { if (!n.el && !n.origin && scrollY > H) continue; const q = project(n.p); if (!q) continue; const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = n; } } return best; };
canvas.addEventListener('pointerdown', e => { moved = 0; if (e.pointerType === 'mouse' && !calm) { dragging = e.clientX; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', e => {
  if (dragging !== null) { const dx = e.clientX - dragging; dragging = e.clientX; moved += Math.abs(dx); if (scrollY < H * .3) spin -= dx * .006; else drag -= dx * .006; }
  if (e.pointerType === 'mouse') { hover = pick(e.clientX, e.clientY); canvas.style.cursor = hover ? 'pointer' : dragging !== null ? 'grabbing' : 'grab'; wake(); }
});
const drop = () => { dragging = null; };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop); canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('click', e => {
  if (moved > 6) return; const n = pick(e.clientX, e.clientY); if (!n) return;
  if (n.origin) tap(); else travel(n.el ? stops.find(s => s.node === n) : stops[stops.length - 1]);
});
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); asleep = true; root.classList.add('still'); });

/* ------------------------------------------------ run */
if (calm) {                      /* reduced motion: draw only when something changes, no flights */
  let queued = false;
  wake = () => { if (!queued && !asleep) { queued = true; requestAnimationFrame(t => { queued = false; frame(t); }); } };
  addEventListener('scroll', wake, { passive: true }); wake();
} else (function loop(t) { if (asleep) return; if (t) frame(t); requestAnimationFrame(loop); })();

if (location.hash) addEventListener('load', () => { const s = stops.find(x => x.id && '#' + x.id === location.hash); if (s) setTimeout(() => { scrollTo(0, s.y + 1); grow = END; }, 60); });
})();
