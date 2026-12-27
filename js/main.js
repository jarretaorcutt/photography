import { PHOTOS, EVENTS } from './data.js';

const $ = id => document.getElementById(id), root = document.documentElement;
const by = Object.fromEntries(PHOTOS.map(p => [p.id, p]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), seg = (v, a, b) => clamp((v - a) / (b - a));
const smooth = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, num = n => n.toLocaleString('en-US');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const src = (id, s) => `img/photos/${id}-${s}.webp`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function picture(id, sizes, lazy = true) {
  const p = by[id], i = el('img'); i.width = p.w; i.height = p.h; i.alt = p.cap; if (lazy) i.loading = 'lazy'; i.decoding = 'async';
  const k = s => Math.round(p.w * Math.min(1, s / Math.max(p.w, p.h)));
  i.sizes = sizes; i.srcset = [480, 960, 1600].map(s => `${src(id, s)} ${k(s)}w`).filter((v, n, a) => a.findIndex(x => x.split(' ')[1] === v.split(' ')[1]) === n).join(', '); i.src = src(id, 960); return i;
}
const meta = p => [p.date, p.views && num(p.views) + ' views on Google Maps', p.linkedin && num(p.linkedin) + ' impressions on LinkedIn'].filter(Boolean).join(' · ');
function shot(id, sizes, list, note) {
  const p = by[id], f = el('figure', 'shot'), b = el('button'); b.type = 'button'; b.append(picture(id, sizes)); b.setAttribute('aria-label', 'Open: ' + p.cap);
  b.addEventListener('click', () => openBox(id, list, b.firstChild));
  const c = el('figcaption'); c.append(el('span', null, p.cap), el('span', null, note ?? p.date)); f.append(b, c); return f;
}
const ids = set => PHOTOS.filter(p => p.set === set).map(p => p.id);

/* ---------- LED numerals, like the counter on the photo set ---------- */
const SEG = { a: '4,0 46,0 38,9 12,9', b: '50,4 50,46 41,41 41,13', c: '50,54 50,96 41,87 41,59', d: '4,100 46,100 38,91 12,91', e: '0,54 0,96 9,87 9,59', f: '0,4 0,46 9,41 9,13', g: '5,50 11,45 39,45 45,50 39,55 11,55' };
const LIT = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function led(host, digits, commas) {
  const cells = [];
  for (let i = 0; i < digits; i++) {
    if (commas && i && (digits - i) % 3 === 0) host.append(el('span', 'comma'));
    host.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 50 100"><g transform="skewX(-5) translate(4 0)">${Object.values(SEG).map(p => `<polygon points="${p}"/>`).join('')}</g></svg>`);
    cells.push({ d: null, s: [...host.lastElementChild.querySelectorAll('polygon')] });
  }
  return n => { const t = String(n).padStart(digits, '0'); cells.forEach((c, i) => { if (c.d === t[i]) return; c.d = t[i]; Object.keys(SEG).forEach((k, j) => c.s[j].classList.toggle('on', LIT[+t[i]].includes(k))); }); };
}
const setViews = led($('ledViews'), 8, true), setTeam = led($('ledTeam'), 2); setViews(0);

/* ---------- views drawn to scale ---------- */
{
  const top = PHOTOS.filter(p => p.views).sort((a, b) => b.views - a.views).slice(0, 10), max = top[0].views, list = top.map(p => p.id);
  const ks = top.map(p => Math.sqrt(p.views / max)); $('steps').style.setProperty('--sum', ks.reduce((a, b) => a + b));
  top.forEach((p, i) => {
    const f = el('figure', ks[i] < .2 ? 'tiny' : ''); f.setAttribute('role', 'listitem'); f.style.setProperty('--k', ks[i].toFixed(4));
    const c = el('figcaption'); c.append(el('b', null, num(p.views)), el('span', null, i < 4 ? p.cap : ''));
    const b = el('button'); b.type = 'button'; b.title = p.cap; b.setAttribute('aria-label', `Open: ${p.cap}, ${num(p.views)} views`); b.append(picture(p.id, `${Math.round(ks[i] * 34) + 2}vw`)); b.addEventListener('click', () => openBox(p.id, list, b.firstChild));
    f.append(c, b); $('steps').append(f);
  });
}

/* ---------- the walk: each photo opens out of a point inside the one before it ---------- */
const ROOMS = [ // id, point to walk into (fractions of the photo)
  ['u-06', .13, .82], ['u-03', .62, .60], ['u-04', .30, .35], ['u-10', .87, .90], ['u-01', .93, .33], ['u-05', .50, .40], ['u-09', .13, .33], ['u-08', .16, .60], ['u-07', .76, .34]];
const rooms = ROOMS.map(([id, x, y], i) => { const f = el('figure'); f.append(picture(id, '100vw', i > 0)); $('rooms').append(f); return { id, x, y, f, p: by[id] }; });
const STEP = 85; $('walk').style.height = (rooms.length - 1) * STEP + 150 + 'vh';
let roomNow = -1;
const spot = (r, w, h) => { const k = Math.max(w / r.p.w, h / r.p.h), W = r.p.w * k, H = r.p.h * k; return [clamp((r.x * W - (W - w) / 2) / w, .08, .92), clamp((r.y * H - (H - h) / 2) / h, .08, .92)]; };
function walk(t, w, h) {
  const v = t * (rooms.length - 1 + .5), n = Math.min(rooms.length - 1, Math.floor(v)), k = n === rooms.length - 1 ? 0 : seg(v - n, .28, 1), e = k * k * (3 - 2 * k);
  rooms.forEach((r, i) => {
    const s = r.f.style, on = i === n || (i === n + 1 && k > 0); s.visibility = on ? 'visible' : 'hidden'; if (!on) return;
    if (i === n) { const [x, y] = spot(r, w, h); s.transformOrigin = `${x * 100}% ${y * 100}%`; s.transform = `scale(${1 + e * 1.5 + (v - n) * .03})`; s.zIndex = 0; s.borderRadius = 0; }
    else { const [x, y] = spot(rooms[n], w, h), z = Math.max(.001, Math.pow(e, 1.35)); s.transformOrigin = `${x * 100}% ${y * 100}%`; s.transform = `scale(${z})`; s.zIndex = 1; s.borderRadius = (1 - e) * 60 + 'px'; }
  });
  const show = k > .6 ? n + 1 : n;
  if (show !== roomNow) { roomNow = show; const p = rooms[show].p; $('roomCap').textContent = p.cap; $('roomMeta').textContent = meta(p); }
}
$('roomOpen').addEventListener('click', () => openBox(rooms[Math.max(0, roomNow)].id, rooms.map(r => r.id)));

/* ---------- the line ---------- */
{
  const team = ids('teams'), done = new Set(), F = $('finder'); let now = 0, held = false, audio = null, sound = true;
  const SAY = ['Chin down. Eyes up. Right here.', 'Squeeze in. Eyes up. Right here.', 'Big smiles. Right here.'];
  const thumbs = team.map((id, i) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', by[id].cap); b.append(picture(id, '15vw')); b.addEventListener('click', () => done.has(i) ? openBox(id, team, b.firstChild) : go(i)); $('contact').append(b); return b; });
  function go(i) {
    now = i; held = false; const id = team[i]; $('soft').src = src(id, 480); $('sharp').src = src(id, 1600); $('sharp').alt = by[id].cap; F.classList.remove('got'); F.style.setProperty('--fx', '50%'); F.style.setProperty('--fy', '42%');
    setTeam(done.size); $('patter').textContent = SAY[i % 3]; label('Take the photo'); thumbs.forEach((t, k) => t.classList.toggle('now', k === i));
    const nx = team[i + 1]; if (nx && near) { new Image().src = src(nx, 1600); }
  }
  const label = t => { $('shutter').textContent = t; F.setAttribute('aria-label', t); };
  function click() {
    if (!sound) return; try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume();
      for (const [at, len, vol, hz] of [[0, .035, .35, 2600], [.085, .05, .25, 1500]]) {          // mirror up, curtain shut
        const n = audio.sampleRate * len | 0, b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
        const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = .8; g.gain.value = vol; s.connect(f).connect(g).connect(audio.destination); s.start(audio.currentTime + at);
      }
    } catch { /* no audio here: the flash is enough */ }
  }
  function press() {
    if (held) { if (done.size === team.length) { done.clear(); thumbs.forEach(t => t.classList.remove('got')); go(0); } else { let i = now; do i = (i + 1) % team.length; while (done.has(i)); go(i); } return; }
    held = true; done.add(now); click(); F.classList.add('got'); thumbs[now].classList.add('got'); setTeam(done.size);
    if (!reduce) { const f = el('div', 'flash'); f.style.position = 'absolute'; F.append(f); f.animate([{ opacity: 1 }, { opacity: .85, offset: .12 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = () => f.remove(); }
    const all = done.size === team.length; $('patter').textContent = all ? 'That’s the whole line.' : 'Got it. ' + by[team[now]].cap + '.'; label(all ? 'Start over' : 'Next group');
  }
  let near = false; new IntersectionObserver(e => { near = e[0].isIntersecting; }, { rootMargin: '400px' }).observe(F);
  F.addEventListener('pointermove', e => { const r = F.getBoundingClientRect(); F.style.setProperty('--fx', clamp((e.clientX - r.left) / r.width) * 100 + '%'); F.style.setProperty('--fy', clamp((e.clientY - r.top) / r.height) * 100 + '%'); });
  F.addEventListener('click', press); $('shutter').addEventListener('click', press);
  $('sound').addEventListener('click', () => { sound = !sound; $('sound').setAttribute('aria-pressed', sound); $('sound').textContent = sound ? 'Sound on' : 'Sound off'; });
  go(0);
  const rig = ['u-12', 'u-11']; rig.forEach(id => $('rig').append(shot(id, '(max-width:620px) 92vw, 60vw', rig, meta(by[id]))));
}

/* ---------- release: one line through the ball in all three photos ---------- */
const BALL = [['u-29', .223, .718], ['u-27', .287, .715], ['u-28', .362, .75]];
const throwsF = BALL.map(([id]) => { const f = shot(id, '(max-width:620px) 78vw, 30vw', BALL.map(b => b[0])); $('throws').append(f); return f; });
let pathLen = 0;
function drawPath() {
  const host = $('throws'), R = host.getBoundingClientRect();
  const pts = throwsF.map((f, i) => { const r = f.querySelector('img').getBoundingClientRect(); return [r.left - R.left + BALL[i][1] * r.width, r.top - R.top + BALL[i][2] * r.height]; });
  const last = pts[2], all = [[-R.left - 40, pts[0][1] - 60], ...pts, innerWidth > 620 ? [R.width + R.left + 60, last[1] + 160] : [R.width * .6, R.height + 160]];
  let d = `M${all[0]}`; for (let i = 0; i < all.length - 1; i++) { const a = all[Math.max(0, i - 1)], b = all[i], c = all[i + 1], e = all[Math.min(all.length - 1, i + 2)]; d += `C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c}`; }
  $('ballPath').setAttribute('d', d); pathLen = $('ballPath').getTotalLength(); $('ballPath').style.strokeDasharray = pathLen; if (reduce) $('ballPath').style.strokeDashoffset = 0;
}

/* ---------- field notes ---------- */
{
  const list = ids('field');
  for (const row of [['f-01', 'f-03', 'f-04', 'f-05'], ['f-07'], ['f-06', 'f-08']]) { const r = el('div', 'jrow'); for (const id of row) { const f = shot(id, row.length === 1 ? '92vw' : '(max-width:620px) 48vw, 45vw', list); f.style.setProperty('--a', by[id].w / by[id].h); r.append(f); } $('fieldRows').append(r); }
}
function cabin(t, w, h) {
  const open = smooth(seg(t, .04, .42)), grow = smooth(seg(t, .46, .92));
  const ph = Math.min(h * .52, w * .95), pw = ph * .72, top = h * (w < 620 ? .13 : .12);
  const l = mix((w - pw) / 2, 0, grow), tp = mix(top, 0, grow), r = mix((w - pw) / 2, 0, grow), b = mix(h - top - ph, 0, grow), rad = mix(pw * .42, 0, grow);
  $('pane').style.clipPath = `inset(${tp}px ${r}px ${b}px ${l}px round ${rad}px)`;
  $('shade').style.height = top + ph + 'px'; $('shade').style.transform = `translateY(${-open * (ph * .93)}px)`; $('shade').style.opacity = 1 - seg(grow, 0, .3);
  Object.assign($('bezel').style, { left: l - 18 + 'px', top: tp - 18 + 'px', right: r - 18 + 'px', bottom: b - 18 + 'px', borderRadius: rad + 18 + 'px', opacity: 1 - seg(grow, .6, 1) });
  const T = document.querySelector('.cabin .title'); T.style.color = grow > .5 ? '#fff' : ''; T.style.opacity = grow > .5 ? seg(grow, .72, .95) : 1 - seg(grow, .02, .16); $('pane').firstChild.style.transform = `scale(${mix(1.12, 1, grow)})`;
}

/* ---------- on the road ---------- */
for (const e of EVENTS) {
  const li = el('li'), info = el('div'); info.append(el('time', null, e.date), el('h3', null, e.name), el('p', null, e.city), el('p', null, e.role));
  if (e.talk) info.append(el('p', 'talk', e.talk));
  const s = el('div', 'strip'); s.tabIndex = 0; s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Photos from ' + e.name + ', ' + e.date);
  for (const id of e.photos) { const p = by[id], f = shot(id, '(max-width:620px) 80vw, 420px', e.photos, p.linkedin ? num(p.linkedin) + ' LinkedIn impressions' : ''); s.append(f); }
  let down = null, moved = 0;                    // drag with a mouse; touch scrolls by itself
  s.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse' && ev.button === 0) { down = [ev.clientX, s.scrollLeft]; moved = 0; } });
  addEventListener('pointermove', ev => { if (!down) return; const dx = ev.clientX - down[0]; moved = Math.max(moved, Math.abs(dx)); if (moved > 5) { s.classList.add('drag'); s.scrollLeft = down[1] - dx; } });
  addEventListener('pointerup', () => { down = null; s.classList.remove('drag'); });
  s.addEventListener('click', ev => { if (moved > 5) { ev.stopPropagation(); ev.preventDefault(); moved = 0; } }, true); s.addEventListener('dragstart', ev => ev.preventDefault());
  li.append(info, s); $('events').append(li);
}

/* ---------- every frame ---------- */
{
  const SETS = [['all', 'All'], ['venue', 'The stadium'], ['teams', 'Teams'], ['action', 'Action'], ['field', 'Field notes'], ['road', 'On the road']]; let set = 'all', views = false;
  const pool = PHOTOS.filter(p => !p.twin);
  const make = Object.fromEntries(pool.map(p => { const b = el('button'); b.type = 'button'; b.style.setProperty('--a', (p.w / p.h).toFixed(4)); b.setAttribute('aria-label', 'Open: ' + p.cap); b.append(picture(p.id, '(max-width:620px) 60vw, 26vw'), el('span', null, p.cap + (p.views ? ', ' + num(p.views) + ' views' : ''))); return [p.id, b]; }));
  let order = [];
  function draw() {
    const l = pool.filter(p => set === 'all' || p.set === set).sort((a, b) => views && (b.views || 0) - (a.views || 0) || b.on.localeCompare(a.on)); order = l.map(p => p.id); $('grid').replaceChildren(...order.map(id => make[id]));
    [...$('filters').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.s === set)); $('sort').setAttribute('aria-pressed', views);
  }
  const change = f => { f(); if (document.startViewTransition && !reduce) document.startViewTransition(draw); else draw(); };
  for (const [k, t] of SETS) { const b = el('button', 'quiet', `${t} ${pool.filter(p => k === 'all' || p.set === k).length}`); b.type = 'button'; b.dataset.s = k; b.addEventListener('click', () => change(() => { set = k; })); $('filters').append(b); }
  $('sort').addEventListener('click', () => change(() => { views = !views; }));
  for (const id in make) make[id].addEventListener('click', () => openBox(id, order, make[id].firstChild)); draw();
}

/* ---------- viewer ---------- */
let list = [], at = 0;
const box = $('box');
function fill() { const p = by[list[at]]; $('boxImg').src = src(p.id, 1600); $('boxImg').alt = p.cap; $('boxCap').textContent = p.cap; $('boxMeta').textContent = `${meta(p)} · ${at + 1} of ${list.length}`; for (const d of [1, -1]) new Image().src = src(list[(at + d + list.length) % list.length], 1600); }
function openBox(id, l, from) {
  list = l; at = l.indexOf(id); const go = () => { if (from) from.style.viewTransitionName = ''; fill(); box.showModal(); $('boxClose').focus({ preventScroll: true }); };
  if (from && document.startViewTransition && !reduce) { from.style.viewTransitionName = 'photo'; document.startViewTransition(async () => { go(); await $('boxImg').decode().catch(() => { }); }); } else go();
}
const step = d => { at = (at + d + list.length) % list.length; fill(); };
$('boxPrev').onclick = () => step(-1); $('boxNext').onclick = () => step(1); $('boxClose').onclick = () => box.close();
box.addEventListener('click', e => { if (e.target === box) box.close(); });
box.addEventListener('keydown', e => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
{ let x0 = null; const I = $('boxImg'); I.addEventListener('pointerdown', e => { x0 = e.clientX; I.setPointerCapture(e.pointerId); }); I.addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 45) step(e.clientX < x0 ? 1 : -1); x0 = null; }); I.addEventListener('dragstart', e => e.preventDefault()); }

/* ---------- the name: fills the width, and gives way to the ball ---------- */
const words = [...document.querySelectorAll('.name .w')]; let base = [100, 100];
words.forEach(w => { w.replaceChildren(...[...w.textContent].map(c => el('b', null, c))); });
const squeeze = (w, arr) => [...w.children].forEach((b, i) => { b.style.fontVariationSettings = `"wdth" ${arr[i].toFixed(1)}`; });
function fitName() {
  const H = root.classList.contains('calm') ? innerHeight : $('gl').parentNode.clientHeight, W = $('top').clientWidth, room = words[0].getBoundingClientRect().width || W;
  const N = document.querySelector('.name'), inner = N.clientWidth - 2 * parseFloat(getComputedStyle(N).paddingLeft); let size = Math.min(H * .275, W * .34); if (W < 620) size = Math.min(H * .2, W * .34);
  N.style.fontSize = size + 'px';
  base = words.map(w => { w.style.width = 'max-content'; let a = 50, b = 150; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; squeeze(w, Array(6).fill(m)); if (w.offsetWidth > inner) b = m; else a = m; } squeeze(w, Array(6).fill(a)); return a; });
}
const cur = words.map(() => Array(6).fill(null)); let lastKey = '';
function bend(px, amt) {
  const k = px.toFixed(2) + amt.toFixed(2); if (k === lastKey) return; lastKey = k;
  words.forEach((w, r) => { const g = Array.from({ length: 6 }, (_, i) => Math.exp(-Math.pow(((i + .5) / 6 * 2 - 1 - px) / .42, 2))); let a = g.map(v => base[r] * (1 - v * amt * (vw < 620 ? .16 : r ? .42 : .24))); const s = base[r] * 6 / a.reduce((x, y) => x + y); squeeze(w, a.map(v => clamp(v * s, 50, 150))); });
}

/* ---------- one loop drives everything that follows the scroll ---------- */
let stage = null, vw = 0, vh = 0, tops = {}, sy = scrollY, px = 0, py = 0, mx = 0, my = 0, t0 = 0, introAt = null, home = 'top', last = performance.now();
const area = { lane: $('top'), walk: $('walk'), cabin: document.querySelector('.cabin'), release: $('release'), end: $('end') };
function measure() {
  vw = root.clientWidth; vh = root.classList.contains('calm') ? innerHeight : document.querySelector('.lane .stick').clientHeight || innerHeight;
  for (const k in area) { const r = area[k].getBoundingClientRect(); tops[k] = [r.top + scrollY, r.height]; }
  drawPath(); force = true;
  if (reduce) { stage?.resize(vw, innerHeight); stage?.render({ p: 0, time: 0, intro: 1 }); } else stage?.resize(vw, home === 'top' ? vh : area.end.clientHeight);
}
let force = true;
const prog = (k, y) => clamp((y - tops[k][0]) / Math.max(1, tops[k][1] - vh)), seen = (k, y) => y + vh > tops[k][0] && y < tops[k][0] + tops[k][1];
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

const nameEl = document.querySelector('.name'), arena = document.querySelector('.arena'), arenaCap = arena.querySelector('figcaption'), arenaImg = arena.querySelector('img'), board = document.querySelector('.board'), flash = document.querySelector('.lane .flash'), intro = document.querySelector('.intro');
function lane(p, now) {
  const k = seg(p, .05, .46);
  words[0].style.transform = `translate3d(${-smooth(seg(p, .06, .22)) * 118}%,0,0)`; words[1].style.transform = `translate3d(${smooth(seg(p, .06, .22)) * 118}%,0,0)`; nameEl.style.visibility = p > .23 ? 'hidden' : 'visible';
  intro.style.opacity = 1 - seg(p, .02, .07); intro.style.visibility = p > .07 ? 'hidden' : 'visible';
  const b = smooth(seg(p, .14, .22)) * (1 - seg(p, .50, .55)); board.style.opacity = b; board.style.transform = `translate(-50%,${(1 - smooth(seg(p, .14, .22))) * -60 - smooth(seg(p, .47, .56)) * 200}px)`; setViews(Math.round(12826975 * Math.pow(k, 1.5)));
  flash.style.opacity = p > .458 && p < .52 ? (1 - seg(p, .464, .52)) * .95 : 0;
  const show = seg(p, .765, .785); arena.style.visibility = show > 0 ? 'visible' : 'hidden'; arena.style.opacity = show; arenaImg.style.transform = `scale(${1 + seg(p, .785, 1) * .06})`; arenaCap.style.opacity = seg(p, .80, .85);
  if (stage && p < .8) { const i = introAt == null ? 0 : clamp((now - introAt) / 1900); stage.render({ p, time: now / 1000, px, py, intro: i }); }
  if (p < .2) bend(px * .55, .9 * (1 - seg(p, 0, .05)) + .25);
}
function park(where) { if (home === where || !stage) return; home = where; (where === 'top' ? nameEl : $('endStage')).after === undefined; if (where === 'top') nameEl.after(stage.canvas); else $('endStage').append(stage.canvas); stage.resize(vw, where === 'top' ? vh : area.end.clientHeight); }
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000); last = now; const y = scrollY, moved = Math.abs(y - sy) > .3;
  sy = Math.abs(y - sy) > vh * 3 ? y : mix(sy, y, 1 - Math.exp(-dt * 11)); if (!moved) sy = y; px = mix(px, mx, 1 - Math.exp(-dt * 5)); py = mix(py, my, 1 - Math.exp(-dt * 5));
  document.body.classList.toggle('past', y > vh * .8); if (box.open) return;
  if (seen('lane', sy)) { park('top'); lane(prog('lane', sy), now); }
  else if (stage && seen('end', sy)) { park('end'); stage.render({ end: true, time: now / 1000, px, py }); }
  if (moved || force) {
    if (seen('walk', sy) || force) walk(prog('walk', sy), vw, vh); if (seen('cabin', sy) || force) cabin(prog('cabin', sy), vw, vh);
    if (seen('release', sy) || force) { const q = seg(sy, tops.release[0] - vh * .45, tops.release[0] + tops.release[1] - vh * .75); $('ballPath').style.strokeDashoffset = pathLen * (1 - q); if (pathLen) { const at = $('ballPath').getPointAtLength(pathLen * q); $('ballDot').setAttribute('cx', at.x); $('ballDot').setAttribute('cy', at.y); $('ballDot').setAttribute('r', q > 0 && q < 1 ? 15 : 0); } }
    mark(); force = false;
  }
}
const navs = [...document.querySelectorAll('.links a')].map(a => [a, a.hash.slice(1)]);
const current = () => { let c = ''; for (const [, s] of navs) if ($(s).getBoundingClientRect().top < vh * .4) c = s; return c; };
const mark = () => { const c = current(); for (const [a, s] of navs) a.classList.toggle('on', s === c); };
const still = () => { document.body.classList.toggle('past', scrollY > vh * .8); mark(); };

async function start() {
  if (reduce) root.classList.add('calm');
  fitName(); measure(); document.fonts?.ready.then(() => { fitName(); lastKey = ''; measure(); });
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w || innerWidth > 860) { w = innerWidth; fitName(); lastKey = ''; } measure(); }); new ResizeObserver(measure).observe($('events')); addEventListener('load', measure);
  try { const { createStage } = await import('./ball.js'); stage = await createStage($('gl')); }
  catch (e) { console.warn('3D is not available here:', e.message); root.classList.add('no3d', 'calm'); }
  if (reduce || !stage) { fitName(); measure(); if (stage) root.classList.add('ready'); addEventListener('scroll', still, { passive: true }); still(); return; }
  measure();
  root.classList.add('ready'); introAt = performance.now(); requestAnimationFrame(tick);
  if (new URLSearchParams(location.search).has('test')) window.__site = { stage, set: v => { scrollTo(0, v); sy = v; force = true; }, tops };
}
start();
