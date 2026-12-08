/* Advent for Molly: screens, camera and animation.
   Phases: loading -> intro -> calendar -> zoom -> door -> opening -> room (gift) -> note -> back to calendar */
(function () {
  'use strict';
  const CFG = window.ADVENT_CONFIG, L = window.ADVENT_LAYOUT, A = window.AdventAudio, FX = window.AdventFx;
  const WW = L.world[0], WH = L.world[1], RW = L.room[0], RH = L.room[1];
  const $ = s => document.querySelector(s);
  const stage = $('#stage'), world = $('#world'), backdrop = $('#backdrop'), doorsEl = $('#doors');
  const roomEl = $('#room'), roomImg = roomEl.querySelector('img');
  const closeEl = $('#closeup'), baseImg = closeEl.querySelector('.c-base'), glowEl = closeEl.querySelector('.c-glow'), flapWrap = closeEl.querySelector('.c-flapwrap');
  const mainImg = world.querySelector('.w-main'), worldcast = $('#worldcast'), lampsEl = $('#lamps');
  const castEl = $('#cast'), flashEl = $('#flash'), vignette = $('#vignette');
  const hintEl = $('#hint'), tagEl = $('#tag'), ring = $('#ring'), ringFill = ring.querySelector('.r-fill');
  const castTop = $('#casttop'), giftEl = $('#gift'), noteEl = $('#note'), introEl = $('#intro'), backBtn = $('#back'), muteBtn = $('#mute');
  const touch = matchMedia('(pointer: coarse)').matches;

  /* ---------- small helpers ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const qs = new URLSearchParams(location.search);
  const SLOW = qs.has('preview') && qs.get('slow') ? Math.max(1, parseFloat(qs.get('slow')) || 1) : 1; // testing only
  let VT = qs.has('preview') && qs.has('manual') ? 0 : null; // testing only: time moves only when stepped
  const clock = () => (VT !== null ? VT : performance.now());
  const wait = ms => VT !== null
    ? new Promise(r => { const end = VT + ms * SLOW; tickers.add(t => { if (t >= end) { r(); return false; } }); })
    : new Promise(r => setTimeout(r, ms * SLOW));
  const E = {
    linear: t => t,
    inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    inOutQuart: t => t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2,
    out: t => 1 - Math.pow(1 - t, 3),
    outExpo: t => t === 1 ? 1 : 1 - Math.pow(2, -10 * t),
    in: t => t * t * t,
    inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: t => { const c = 1.25, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  /* one animation loop for everything */
  const tickers = new Set();
  let dirty = true;
  function frame(t) {
    for (const f of Array.from(tickers)) if (f(t) === false) tickers.delete(f);
    if (dirty) { render(); dirty = false; }
  }
  function loop(t) { if (VT === null) { frame(t); requestAnimationFrame(loop); } }
  function step(ms, frames) { frames = frames || Math.max(1, Math.round(ms / 16)); for (let i = 0; i < frames; i++) { VT += ms / frames; frame(VT); } }
  function tween(dur, update, ease) {
    ease = ease || E.inOut;
    return new Promise(res => {
      const t0 = clock(); dur *= SLOW;
      tickers.add(t => {
        const k = clamp((t - t0) / dur, 0, 1);
        update(ease(k), k); dirty = true;
        if (k >= 1) { res(); return false; }
      });
    });
  }

  /* ---------- the date and which doors are open ---------- */
  const params = new URLSearchParams(location.search);
  const previewDay = params.has('preview') && params.get('day') ? clamp(parseInt(params.get('day'), 10) || 0, 0, 26) : null;
  function dayFor(date) { // 0 = before December, 1..25, 26 = after Christmas (all open)
    if (previewDay !== null) return previewDay;
    const y = CFG.year;
    if (date.getFullYear() < y || (date.getFullYear() === y && date.getMonth() < 11)) return 0;
    if (date.getFullYear() > y) return 26;
    return Math.min(date.getDate(), 26);
  }
  let today = dayFor(new Date());
  const STORE = 'advent-opened-' + CFG.year + (previewDay !== null ? '-preview' : '');
  if (params.has('reset')) localStorage.removeItem(STORE);
  const opened = new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
  const saveOpened = () => localStorage.setItem(STORE, JSON.stringify(Array.from(opened)));
  const canOpen = d => d <= today;
  function status(d) {
    if (!canOpen(d)) return 'locked';
    if (opened.has(d)) return 'opened';
    return d === today ? 'today' : 'missed';
  }
  // trust the web server's clock over the phone's if they disagree (stops opening early by changing the clock)
  function checkServerTime() {
    if (previewDay !== null || location.protocol === 'file:') return;
    fetch(location.href.split('#')[0], { method: 'HEAD', cache: 'no-store' }).then(r => {
      const h = r.headers.get('date'); if (!h) return;
      const server = new Date(h);
      if (isNaN(server) || Math.abs(server - Date.now()) < 10 * 60 * 1000) return;
      const d = dayFor(server);
      if (d !== today) { today = d; refreshDoors(); if (phase === 'calendar') calendarHint(); }
    }).catch(() => {});
  }

  /* ---------- camera ---------- */
  // world units are pixels of main-advent.png; cam.z is screen pixels per world unit
  const cam = { x: WW / 2, y: WH / 2, z: 1 };
  let vw = innerWidth, vh = innerHeight;
  const size = { world: 1, back: 1, close: 1, room: 1 };
  let cur = null;       // geometry of the day being opened
  let calX = null;      // calendar pan position (phones)
  let phase = 'loading';

  const portrait = () => vw / vh < 0.9;
  function calZ() {
    let z = Math.min(vw / WW, vh / WH) * 0.97;
    if (portrait()) z = Math.max(vw / WW, Math.min(vh * 0.62 / WH, vw * 1.85 / WW));
    return z;
  }
  function calCam() {
    const z = calZ();
    let x = calX == null ? WW / 2 : calX;
    const half = vw / 2 / z;
    x = WW * z > vw ? clamp(x, half, WW - half) : WW / 2;
    return { x, y: WH / 2 + (portrait() ? 0 : WH * 0.005), z };
  }
  function geometry(d) {
    const g = L.days[d], rc = g.closeup, cw = g.size[0], ch = g.size[1], k = rc[2] / cw;
    const rh = rc[3], rwid = rh * RW / RH;
    const ri = [rc[0] + rc[2] / 2 - rwid / 2, rc[1], rwid, rh];
    const f = g.flap;
    const fw = [rc[0] + f[0] * k, rc[1] + f[1] * k, f[2] * k, f[3] * k]; // flap in world units
    return { d, g, rc, ri, cw, ch, k, flap: f, fw, fcx: fw[0] + fw[2] / 2, fcy: fw[1] + fw[3] / 2 };
  }
  function doorCam(c) {
    let z = Math.max(vh / c.rc[3], vw / c.ri[2]);
    z = Math.min(z, vw / (c.fw[2] * 1.3), vh / (c.fw[3] * 1.22));
    return { x: c.fcx, y: c.rc[1] + c.rc[3] / 2, z };
  }
  function roomCam(c) {
    const z = Math.max(vw / c.ri[2], vh / c.ri[3]) * 1.07;
    return { x: c.ri[0] + c.ri[2] / 2, y: c.ri[1] + c.ri[3] / 2, z };
  }
  function sizeLayer(el, w, h) { el.style.width = w + 'px'; el.style.height = h + 'px'; }
  function layoutLayers() {
    const z = calZ();
    size.world = WW * z; sizeLayer(world, WW * z, WH * z);
    size.back = WW * 1.5 * z; sizeLayer(backdrop, WW * 1.5 * z, WH * 1.5 * z);
    if (cur) {
      const dz = doorCam(cur).z, rz = roomCam(cur).z;
      size.close = cur.rc[2] * dz; sizeLayer(closeEl, cur.rc[2] * dz, cur.rc[3] * dz);
      size.room = cur.ri[2] * rz; sizeLayer(roomEl, cur.ri[2] * rz, cur.ri[3] * rz);
    }
    dirty = true;
  }
  function place(el, r, lw) {
    const s = r[2] * cam.z / lw;
    const x = (r[0] - cam.x) * cam.z + vw / 2, y = (r[1] - cam.y) * cam.z + vh / 2;
    el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(5)})`;
  }
  function render() {
    place(world, [0, 0, WW, WH], size.world);
    place(backdrop, [-WW * 0.25, -WH * 0.25, WW * 1.5, WH * 1.5], size.back);
    if (cur) { place(closeEl, cur.rc, size.close); place(roomEl, cur.ri, size.room); }
    if (tagDoor) placeTag();
  }
  const toScreen = (x, y) => [(x - cam.x) * cam.z + vw / 2, (y - cam.y) * cam.z + vh / 2];
  const toWorld = (sx, sy) => [(sx - vw / 2) / cam.z + cam.x, (sy - vh / 2) / cam.z + cam.y];
  function setCam(c) { cam.x = c.x; cam.y = c.y; cam.z = c.z; dirty = true; }
  // zoom about the point that stays still on screen: feels like flying straight in
  function fly(to, dur, ease, onT) {
    const from = { x: cam.x, y: cam.y, z: cam.z };
    const lz = Math.log(to.z / from.z), fixed = Math.abs(lz) > 0.12;
    let px = 0, py = 0;
    if (fixed) { px = (from.x * from.z - to.x * to.z) / (from.z - to.z); py = (from.y * from.z - to.y * to.z) / (from.z - to.z); }
    return tween(dur, (e, k) => {
      const z = from.z * Math.exp(lz * e);
      if (fixed) { cam.x = px - (px - from.x) * from.z / z; cam.y = py - (py - from.y) * from.z / z; }
      else { cam.x = lerp(from.x, to.x, e); cam.y = lerp(from.y, to.y, e); }
      cam.z = z;
      if (onT) onT(e, k);
    }, ease);
  }

  /* ---------- doors on the building ---------- */
  const doorEls = {};
  const pct = (v, of) => (v / of * 100) + '%';
  function crop(el, img, x, y, w, h) { // show the part x,y,w,h of a world-sized image in el
    el.style.backgroundImage = `url(${img})`;
    el.style.backgroundSize = `${WW / w * 100}% ${WH / h * 100}%`;
    el.style.backgroundPosition = `${x / (WW - w) * 100}% ${y / (WH - h) * 100}%`;
  }
  function buildDoors() {
    for (let d = 1; d <= 25; d++) {
      const [x, y, w, h] = L.days[d].door;
      const el = document.createElement('div');
      el.className = 'door'; el.dataset.day = d;
      Object.assign(el.style, { left: pct(x, WW), top: pct(y, WH), width: pct(w, WW), height: pct(h, WH), fontSize: (w / 18) + 'px' });
      el.innerHTML = '<div class="halo"></div><div class="reveal"></div><div class="tile"></div><div class="shine"></div>';
      crop(el.querySelector('.tile'), 'assets/img/main-advent.webp', x, y, w, h);
      const hs = Math.max(w, h) * 1.3 + 150; // halo square in world units, centred on the door
      Object.assign(el.querySelector('.halo').style, { inset: 'auto', left: pct(w / 2 - hs / 2, w), top: pct(h / 2 - hs / 2, h), width: pct(hs, w), height: pct(hs, h) });
      crop(el.querySelector('.reveal'), 'assets/img/main.webp', x - w * 0.1, y - h * 0.06, w * 1.2, h * 1.12);
      doorsEl.appendChild(el); doorEls[d] = el;
    }
    [[55, 896], [155, 951], [238, 923], [329, 1408], [2350, 905], [2487, 951], [2341, 1463]].forEach(([x, y]) => {
      const l = document.createElement('div'); l.className = 'lamp';
      l.style.left = pct(x, WW); l.style.top = pct(y, WH); lampsEl.appendChild(l);
    });
  }
  // the em-based glow sizes inside doors follow the world layer's scale
  function sizeDoorFonts() {
    const s = size.world / WW;
    for (let d = 1; d <= 25; d++) doorEls[d].style.fontSize = (12 * s) + 'px';
  }
  let star = null;
  function refreshDoors() {
    for (let d = 1; d <= 25; d++) {
      const s = status(d), el = doorEls[d];
      el.classList.toggle('today', s === 'today');
      el.classList.toggle('missed', s === 'missed');
      el.classList.toggle('opened', s === 'opened');
      el.classList.toggle('locked', s === 'locked');
    }
    placeStar();
  }
  const starDay = () => today >= 1 && today <= 25 && !opened.has(today) ? today : null;   // the star sits over today's door, until it is opened
  function placeStar() {
    const d = starDay();
    if (!star) {
      star = new Image(); star.src = 'assets/img/cast/star.webp'; star.className = 'star'; worldcast.appendChild(star);
    }
    if (!d) { star.classList.remove('show'); return; }
    const [x, y, w] = L.days[d].door;
    const sw = 150;
    Object.assign(star.style, { width: pct(sw, WW), left: pct(x + w / 2 - sw / 2, WW), top: pct(y - sw * 1.02, WH) });
  }
  function doorAt(sx, sy) {
    const [wx, wy] = toWorld(sx, sy);
    let best = null, bestD = Infinity;
    for (let d = 1; d <= 25; d++) {
      const [x, y, w, h] = L.days[d].door, px = Math.max(w * 0.12, 16 / cam.z), py = Math.max(h * 0.08, 16 / cam.z);
      if (wx > x - px && wx < x + w + px && wy > y - py && wy < y + h + py) {
        const dist = Math.hypot(wx - (x + w / 2), wy - (y + h / 2));
        if (dist < bestD) { bestD = dist; best = d; }
      }
    }
    return best;
  }

  /* ---------- hints and the locked-door tag ---------- */
  let hintTimer = 0;
  function hint(text, delay) {
    clearTimeout(hintTimer);
    hintEl.classList.remove('show');
    if (!text) return;
    hintTimer = setTimeout(() => { hintEl.textContent = text; hintEl.classList.add('show'); }, delay || 0);
  }
  function calendarHint() {
    const verb = touch ? 'Tap' : 'Click';
    if (today === 0) return hint('The first door opens on December 1st', 400);
    if (today >= 26) return hint(`Every door is open. ${verb} any window to visit`, 400);
    if (!opened.has(today)) return hint(`Day ${today} is glowing. ${verb} it`, 400);
    const missed = []; for (let d = 1; d < today; d++) if (!opened.has(d)) missed.push(d);
    if (missed.length) return hint(missed.length === 1 ? `Day ${missed[0]} is still waiting for you` : `${missed.length} doors are still waiting for you`, 400);
    hint(today === 25 ? 'Merry Christmas' : 'See you tomorrow', 400);
  }
  let tagDoor = null, tagTimer = 0;
  function showTag(d) {
    const n = d - today;
    tagEl.textContent = today === 0 ? `Opens December ${d}` : d === 25 ? `Christmas Day: ${n} more ${n === 1 ? 'sleep' : 'sleeps'}` : `Opens in ${n} ${n === 1 ? 'sleep' : 'sleeps'}`;
    tagDoor = d; placeTag();
    tagEl.classList.remove('show'); void tagEl.offsetWidth; tagEl.classList.add('show');
    clearTimeout(tagTimer); tagTimer = setTimeout(() => { tagEl.classList.remove('show'); tagDoor = null; }, 1800);
  }
  function placeTag() {
    const [x, y, w] = L.days[tagDoor].door, [sx, sy] = toScreen(x + w / 2, y);
    tagEl.style.left = clamp(sx, 70, vw - 70) + 'px'; tagEl.style.top = Math.max(sy, 50) + 'px';
  }

  /* ---------- animals ---------- */
  const ASPECT = { 'dachshund-brown': 1200 / 684, 'dachshund-cream': 1200 / 692, 'dachshund-black': 1200 / 766, wolfhound: 1200 / 1057, teddy: 952 / 1200, caviar: 1200 / 961, star: 1102 / 1200, truck: 1800 / 932, lights: 1800 / 440 };
  const FACING = { 'dachshund-brown': 1, 'dachshund-black': 1, 'dachshund-cream': -1, wolfhound: -1, truck: 1 };
  const DOGS = ['dachshund-brown', 'dachshund-cream', 'dachshund-black', 'wolfhound'];
  // extra animals come from assets/img/cast/cast.json (built by tools/build_extra_cast.py); missing is fine
  const MORE = { puppy: [], pack: [], bear: [], plush: [], deer: [] };
  fetch('assets/img/cast/cast.json').then(r => r.ok ? r.json() : {}).then(m => {
    for (const [n, v] of Object.entries(m)) {
      ASPECT[n] = v.aspect; FACING[n] = v.facing || 1;
      if (/^(puppy|puppies|plush)-/.test(n)) DOGS.push(n);
      const k = n.startsWith('puppies-') ? 'pack' : n.split('-')[0];
      if (MORE[k]) MORE[k].push(n);
    }
  }).catch(() => {});
  function castImg(name, h, layer) {
    const img = new Image(); img.src = `assets/img/cast/${name}.webp`; img.alt = '';
    img.style.height = h + 'px'; img.style.width = (h * ASPECT[name]) + 'px';
    (layer || castEl).appendChild(img); return img;
  }
  // run (or trot) across the bottom of the screen
  function runAcross(name, o) {
    const h = o.h, w = h * ASPECT[name], dir = o.dir || 1;
    const flip = (FACING[name] || 1) === dir ? 1 : -1;
    const img = castImg(name, h);
    const y = vh - h + (o.sink || 0);
    const x0 = dir > 0 ? -w - 20 : vw + 20, x1 = dir > 0 ? vw + 20 : -w - 20;
    img.style.transform = `translate3d(${x0}px,${y}px,0)`;
    return tween(o.dur, (e, k) => {
      const ph = k * o.dur / 1000 * (o.freq || 9) * Math.PI;
      const yy = y - Math.abs(Math.sin(ph)) * h * (o.hop == null ? 0.07 : o.hop);
      const r = Math.sin(ph * 2) * (o.tilt == null ? 3 : o.tilt);
      img.style.transform = `translate3d(${lerp(x0, x1, e)}px,${yy}px,0) rotate(${r}deg) scaleX(${flip})`;
    }, o.ease || E.linear).then(() => img.remove());
  }
  // mum runs across, her puppies tumbling after her (small wolfhounds until real puppy art is added)
  function parade() {
    const mh = Math.min(vh * 0.5, 440), dur = 2300;
    runAcross('wolfhound', { h: mh, dir: -1, dur, freq: 5.5, hop: 0.025, tilt: 1.5, sink: mh * 0.03 }).catch(() => {});
    if (MORE.deer.length && Math.random() < 0.6) { // a deer leaps across just ahead of her
      const dh = mh * 0.85; A.play('sleigh-bells', { gain: 0.4 });
      runAcross(pick(MORE.deer), { h: dh, dir: -1, dur: 1900, freq: 5, hop: 0.2, tilt: 3, sink: dh * 0.03 }).catch(() => {});
    }
    const singles = MORE.puppy.slice().sort(() => Math.random() - 0.5), packs = MORE.pack;
    const crew = [];
    if (packs.length) crew.push({ n: pick(packs), s: 0.5 });
    (singles.length ? singles : ['wolfhound', 'wolfhound', 'wolfhound']).slice(0, 4).forEach(n => crew.push({ n, s: 0.3 }));
    crew.forEach((c, i) => setTimeout(() => {
      const h = mh * c.s * rand(0.9, 1.1);
      A.play('bark', { rate: rand(1.5, 1.9), gain: 0.35 });
      runAcross(c.n, { h, dir: -1, dur: dur - 250, freq: 9, hop: 0.07, tilt: 4, sink: h * 0.03 }).catch(() => {});
    }, 450 + i * 330));
  }
  // peek in from a corner and stay until told to leave; tap it for a bark or a sparkle
  function peek(name, side, layer, dx) {
    const h = Math.min(vh * (name === 'star' ? 0.2 : 0.27), name === 'star' ? 170 : 250), w = h * ASPECT[name];
    const img = castImg(name, h, layer); img.classList.add('tappable');
    const flip = side === 'left' ? ((FACING[name] || 1) === 1 ? 1 : -1) : ((FACING[name] || 1) === -1 ? 1 : -1);
    let x, y, hidden;
    if (side === 'top') { x = vw * 0.8 - w / 2; y = -h * 0.08; hidden = `translate3d(${x}px,${-h * 1.2}px,0)`; }
    else { x = (side === 'left' ? -w * 0.12 : vw - w * 0.88) + (dx || 0); y = vh - h * 0.94; hidden = `translate3d(${x}px,${vh + 10}px,0)`; }
    const shown = `translate3d(${x}px,${y}px,0)`;
    const sc = ` scaleX(${flip})`;
    img.style.transform = hidden + sc;
    img.style.transformOrigin = side === 'top' ? '50% 0' : '50% 100%';
    let idle = null;
    const enter = img.animate([{ transform: hidden + sc }, { transform: shown + ' rotate(-4deg)' + sc, offset: 0.7 }, { transform: shown + sc }],
      { duration: 900, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'forwards' });
    enter.finished.then(() => {
      idle = img.animate([{ transform: shown + ' rotate(-2deg)' + sc }, { transform: shown + ' rotate(2deg)' + sc }],
        { duration: side === 'top' ? 1800 : 2600, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    }).catch(() => {});
    img.addEventListener('pointerdown', e => {
      e.stopPropagation();
      img.animate([{ transform: shown + sc }, { transform: `translate3d(${x}px,${y - h * 0.18}px,0) rotate(${flip * 5}deg)` + sc }, { transform: shown + sc }],
        { duration: 450, easing: 'cubic-bezier(.3,.7,.4,1.4)', composite: 'replace' });
      const r = img.getBoundingClientRect();
      FX.burst(r.left + r.width / 2, r.top + r.height * 0.3, 18, { speed: 260, life: 0.9 });
      if (DOGS.includes(name)) A.play('bark', { rate: name === 'wolfhound' ? 0.72 : rand(0.95, 1.15), gain: 0.8 });
      else A.sparkle(4, { gain: 0.06 });
    });
    return {
      leave() {
        if (idle) idle.cancel();
        const a = img.animate([{ transform: shown + sc }, { transform: hidden + sc }], { duration: 500, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
        a.finished.then(() => img.remove()).catch(() => img.remove());
      },
    };
  }

  /* ---------- loading ---------- */
  const imgCache = {};
  function loadImg(src) {
    if (imgCache[src]) return imgCache[src];
    const im = new Image(); im.decoding = 'async';
    // resolve once loaded; give decoding a moment so the first frame is smooth, but never hang on it
    imgCache[src] = new Promise(res => {
      im.onload = () => Promise.race([im.decode ? im.decode().catch(() => {}) : null, new Promise(r => setTimeout(r, 1200))]).then(() => res(im));
      im.onerror = () => res(im);
      im.src = src;
    });
    return imgCache[src];
  }
  const two = d => String(d).padStart(2, '0');
  function preloadDay(d) { loadImg(`assets/img/door/${two(d)}.webp`); loadImg(`assets/img/room/${two(d)}.webp`); }

  /* ---------- intro ---------- */
  // the title, with little linking words ("for", "of", "&") set small between the big ones
  function setTitle(el, text) {
    const words = String(text || '').trim().split(/\s+/);
    el.textContent = '';
    words.forEach((w, i) => {
      if (i) el.append(' ');
      if (i > 0 && i < words.length - 1 && /^(for|of|and|&|to|with|from)$/i.test(w)) {
        const s = document.createElement('span'); s.className = 'i-small'; s.textContent = w; el.append(s);
      } else el.append(w);
    });
  }
  async function boot() {
    FX.init($('#fx'));
    buildDoors();
    onResize();
    setTitle(introEl.querySelector('.i-title'), CFG.title);
    introEl.querySelector('.i-tap').textContent = CFG.subtitle || (touch ? 'Tap anywhere to begin' : 'Click anywhere to begin');
    document.title = CFG.title;
    muteBtn.classList.toggle('muted', A.muted);
    requestAnimationFrame(loop);

    const bar = $('#loader .l-bar i'); let n = 0;
    const need = ['assets/img/main.webp', 'assets/img/main-advent.webp', 'assets/img/backdrop.webp'];
    await Promise.all(need.map(s => loadImg(s).then(() => { bar.style.width = (++n / need.length * 100) + '%'; })));
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, wait(800)]);
    await wait(250);

    const rest = calCam(); setCam({ x: rest.x, y: rest.y + WH * 0.02, z: rest.z * 1.1 });
    $('#loader').classList.add('done'); stage.classList.remove('phase-loading');
    fly(rest, 3200, E.out);
    await wait(700);
    introEl.classList.add('show');
    phase = 'intro';
    checkServerTime();
  }

  async function begin() {
    phase = 'starting';
    A.unlock(); A.startMusic();
    introEl.classList.remove('show'); introEl.classList.add('leave');
    muteBtn.classList.add('show');
    document.querySelectorAll('.lamp').forEach((l, i) => setTimeout(() => l.classList.add('on'), 300 + i * 140 + Math.random() * 120));
    if (today >= 1 && today <= 25) preloadDay(today);
    for (let d = 1; d < Math.min(today, 26); d++) if (!opened.has(d)) preloadDay(d);
    await wait(3000);
    await truckRun();
    mainImg.classList.add('gone');
    phase = 'calendar';
    refreshDoors();
    setTimeout(() => star && starDay() && star.classList.add('show'), 300);
    if (today >= 1 && today <= 25 && portrait()) { calX = L.days[today].door[0] + L.days[today].door[2] / 2; fly(calCam(), 1400, E.inOut); }
    calendarHint();
  }

  // the red truck drives past and the advent doors appear behind it
  function truckRun() {
    const tw = 760, th = tw / ASPECT.truck, ty = WH - th - 18;
    const dogW = 250, dogH = dogW / ASPECT['dachshund-brown'], dogY = WH - dogH - 10;
    const truck = new Image(); truck.src = 'assets/img/cast/truck.webp';
    const dog = new Image(); dog.src = 'assets/img/cast/dachshund-brown.webp';
    Object.assign(truck.style, { width: pct(tw, WW), top: pct(ty, WH), left: pct(-tw - 40, WW) });
    Object.assign(dog.style, { width: pct(dogW, WW), top: pct(dogY, WH), left: pct(-dogW - 40, WW) });
    worldcast.append(truck, dog);   // the dog runs in front of the truck, not behind it
    const order = []; for (let d = 1; d <= 25; d++) { const [x, , w] = L.days[d].door; order.push({ d, cx: x + w / 2 }); }
    order.sort((a, b) => a.cx - b.cx);
    const popped = new Set();
    const dur = 3600, x0 = -tw - 40, x1 = WW + 60;
    A.play('engine', { gain: 0.55 }); A.play('engine', { gain: 0.45, delay: 1.6, rate: 1.05 });
    A.play('honk', { gain: 0.6, delay: 2.35 });
    A.play('bark', { gain: 0.65, delay: 1.25, pan: -0.3 }); A.play('bark', { gain: 0.6, delay: 1.75, rate: 1.1, pan: 0.2 });
    return tween(dur, (e, k) => {
      const tx = lerp(x0, x1, e);
      const bump = Math.sin(k * 60) * 2.2;
      truck.style.left = pct(tx, WW);
      truck.style.transform = `translateY(${bump * 0.04}%) rotate(${Math.sin(k * 37) * 0.35}deg)`;
      // the dachshund chases a little behind
      const dk = clamp((k - 0.1) / 0.9, 0, 1), dx = lerp(-dogW - 60, WW + 80, E.inOutSine(dk));
      const ph = dk * 3.2 * 11 * Math.PI;
      dog.style.left = pct(dx, WW);
      dog.style.transform = `translateY(${-Math.abs(Math.sin(ph)) * 9}%) rotate(${Math.sin(ph * 2) * 3}deg)`;
      // wipe from the plain house to the advent house just behind the truck
      const edge = tx + tw * 0.55;
      mainImg.style.setProperty('--wipe', (edge / WW * 100).toFixed(2) + '%');
      for (let i = 0; i < order.length; i++) {
        const o = order[i];
        if (!popped.has(o.d) && o.cx < edge - WW * 0.07) {
          popped.add(o.d);
          const el = doorEls[o.d]; el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 600);
          if (popped.size % 3 === 1) A.note(Math.floor(popped.size / 3), { gain: 0.045, dur: 1.4 });
        }
      }
      if (Math.random() < 0.8) {
        const [sx, sy] = toScreen(edge - WW * 0.06, rand(280, WH - 120));
        if (sx > -20 && sx < vw + 20) FX.burst(sx, sy, 1, { speed: 60, life: 1.1, gravity: 30, size: 6, lift: 10 });
      }
    }, E.inOutSine).then(() => { truck.remove(); dog.remove(); });
  }

  /* ---------- opening a day ---------- */
  let flaps = [], flapAngle = 0, gotOpened = false, cameo = null, extra = [];
  function setupDay(d) {
    cur = geometry(d);
    const src = `assets/img/door/${two(d)}.webp`;
    baseImg.src = src; roomImg.src = `assets/img/room/${two(d)}.webp`;
    const [fx, fy, fw, fh] = cur.flap, cw = cur.cw, ch = cur.ch;
    const P = (v, of) => (v / of * 100).toFixed(3) + '%';
    // cut the door shape out of the close-up so the room shows through when it opens
    baseImg.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${P(fx, cw)} ${P(fy, ch)}, ${P(fx + fw, cw)} ${P(fy, ch)}, ${P(fx + fw, cw)} ${P(fy + fh, ch)}, ${P(fx, cw)} ${P(fy + fh, ch)}, ${P(fx, cw)} ${P(fy, ch)})`;
    Object.assign(flapWrap.style, { left: P(fx, cw), top: P(fy, ch), width: P(fw, cw), height: P(fh, ch) });
    Object.assign(glowEl.style, { left: P(fx - fw * 0.45, cw), top: P(fy - fh * 0.25, ch), width: P(fw * 1.9, cw), height: P(fh * 1.5, ch), opacity: 0 });
    flapWrap.innerHTML = '';
    const hinge = cur.g.hinge;
    const parts = hinge === 'double' ? [['left', 0, 0.5], ['right', 0.5, 0.5]] : [[hinge, 0, 1]];
    flaps = parts.map(([side, from, part]) => {
      const el = document.createElement('div');
      el.className = 'flap ' + side;
      el.style.left = (from * 100) + '%'; el.style.width = (part * 100) + '%';
      el.style.transformOrigin = side === 'left' ? '0 50%' : side === 'right' ? '100% 50%' : '50% 0';
      el.innerHTML = '<div class="front"></div><div class="back"></div>';
      const front = el.firstChild, sx = fx + fw * from, sw = fw * part;
      front.style.backgroundImage = `url(${src})`;
      front.style.backgroundSize = `${cw / sw * 100}% ${ch / fh * 100}%`;
      front.style.backgroundPosition = `${sx / (cw - sw) * 100}% ${fy / (ch - fh) * 100}%`;
      flapWrap.appendChild(el);
      return { el, side };
    });
    setFlap(0, 0, 0);
    layoutLayers();
    flapWrap.style.perspective = (Math.max(fw, fh) * 2.4 * size.close / cw) + 'px';
  }
  function setFlap(angle, jx, jy) {
    flapAngle = angle;
    for (const f of flaps) {
      let t;
      if (f.side === 'left') t = `rotateY(${-angle}deg)`;
      else if (f.side === 'right') t = `rotateY(${angle}deg)`;
      else t = `rotateX(${angle}deg)`; // hinged at the top, lifts toward the viewer
      f.el.style.transform = `translate(${jx || 0}px,${jy || 0}px) ${t}`;
      f.el.style.setProperty('--shade', Math.min(0.6, angle / 160).toFixed(3));
    }
  }

  async function openDay(d) {
    phase = 'zoom';
    hint(''); tagEl.classList.remove('show'); tagDoor = null;
    doorEls[d].classList.remove('hover'); stage.classList.remove('can-open');
    gotOpened = false;
    setupDay(d);
    const ready = Promise.all([loadImg(baseImg.src), loadImg(roomImg.src)]);
    closeEl.style.opacity = 0; roomEl.style.opacity = 0;
    closeEl.classList.add('show'); roomEl.classList.add('show');
    star && star.classList.remove('show');

    A.muffle(true, 1.2); A.musicLevel(0.32, 1.2);
    A.play('woosh', { gain: 0.7 });
    A.play('sleigh-bells', { gain: 0.55, fadeOut: [2.6, 1.4] });
    const deer = MORE.deer.length && Math.random() < 0.4;      // sometimes a deer bounds past instead of a dachshund
    const dog = deer ? pick(MORE.deer) : pick(['dachshund-cream', 'dachshund-black', 'dachshund-brown']);
    const dir = FACING[dog], dh = deer ? Math.min(vh * 0.5, 440) : Math.min(vh * 0.4, 360);
    if (!deer) setTimeout(() => { A.play('bark', { gain: 0.7, delay: 0.35, pan: dir * 0.3, rate: rand(0.95, 1.12) }); }, 380);
    runAcross(dog, deer ? { h: dh, dir, dur: 1500, freq: 5, hop: 0.2, tilt: 3, sink: dh * 0.03 } : { h: dh, dir, dur: 1250, sink: dh * 0.04, delay: 0 }).catch(() => {});

    const target = doorCam(cur);
    const [scx, scy] = toScreen(cur.fcx, cur.fcy);
    FX.setWarp(0, scx, scy);
    await fly(target, 1900, E.inOutQuart, (e, k) => {
      FX.setWarp(Math.sin(Math.PI * k) * 1.7, vw / 2, vh / 2);
      const o = smooth(0.5, 0.86, k);
      closeEl.style.opacity = o; roomEl.style.opacity = o;
      vignette.style.opacity = 0.3 * o;
    });
    FX.setWarp(0);
    await ready;
    closeEl.style.opacity = 1; roomEl.style.opacity = 1;
    phase = 'door';
    backBtn.classList.add('show');
    hint(touch ? 'Press and hold the door' : 'Press and hold to open', 250);
    startHoldLoop();
  }

  /* hold to open */
  let holding = false, holdP = 0, riser = null, holdPos = [0, 0], creaked = 0, lastBuzz = 0;
  function startHoldLoop() {
    holdP = 0; creaked = 0;
    const base = { x: cam.x, y: cam.y, z: cam.z };
    let last = clock();
    tickers.add(t => {
      if (phase !== 'door') { return false; }
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      holdP = clamp(holdP + (holding ? dt / 1.75 : -dt / 0.5), 0, 1);
      const p = holdP, ep = E.inOutSine(p);
      // door strains against its latch: light leaks through the crack
      const jit = p * p;
      const jx = (Math.random() - 0.5) * jit * 3.2, jy = (Math.random() - 0.5) * jit * 2;
      setFlap(ep * 9 + Math.sin(t / 38) * jit * 2.5, jx, jy);
      glowEl.style.opacity = (0.12 + 0.88 * ep).toFixed(3);
      vignette.style.opacity = (0.3 + 0.4 * ep).toFixed(3);
      cam.z = base.z * (1 + 0.075 * ep); cam.x = lerp(base.x, cur.fcx, ep * 0.5); cam.y = lerp(base.y, cur.fcy, ep * 0.5); dirty = true;
      ringFill.style.strokeDashoffset = (264 * (1 - p)).toFixed(1);
      const [sx, sy] = toScreen(cur.fcx, cur.fcy);
      FX.setPull(ep * 0.85, sx, sy);
      if (riser) riser.set(p);
      if (p > 0.3 && creaked < 1) { creaked = 1; A.play('creak', { gain: 0.45, rate: 0.95 }); }
      if (p > 0.68 && creaked < 2) { creaked = 2; A.play('creak', { gain: 0.55, rate: 1.2 }); }
      if (p < 0.15) creaked = 0;
      if (holding && navigator.vibrate && t - lastBuzz > 260 - 200 * p) { lastBuzz = t; navigator.vibrate(8 + Math.round(14 * p)); }
      if (p >= 1) { burstOpen(); return false; }
    });
  }
  function holdStart(x, y) {
    if (phase !== 'door') return;
    holding = true; holdPos = [x, y];
    if (!riser) riser = A.riser();
    ring.style.left = x + 'px'; ring.style.top = y + 'px'; ring.classList.add('show');
    hint('');
  }
  function holdEnd() {
    if (!holding) return;
    holding = false; ring.classList.remove('show');
    if (phase === 'door' && holdP < 1) hint(touch ? 'Keep holding…' : 'Keep holding…', 700);
  }

  async function burstOpen() {
    phase = 'opening'; holding = false; gotOpened = true;
    ring.classList.remove('show'); hint('');
    if (riser) { riser.stop(true); riser = null; }
    FX.setPull(0);
    A.thump(); A.play('latch', { gain: 0.8 }); A.chord();
    A.play('reveal-' + (1 + Math.floor(Math.random() * 3)), { gain: 0.9, delay: 0.3 });
    A.musicLevel(0.1, 0.5);
    const [sx, sy] = toScreen(cur.fcx, cur.fcy);
    FX.burst(sx, sy, 80, { speed: 620, life: 1.7, w: cur.fw[2] * cam.z * 0.6, h: cur.fw[3] * cam.z * 0.6 });
    flashEl.animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.25 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' });
    glowEl.style.opacity = 1;
    const a0 = flapAngle;
    tween(1250, e => setFlap(lerp(a0, 112, e), 0, 0), E.outBack);
    await wait(620);
    // fly through the open door into the room
    const door = { x: cam.x, y: cam.y, z: cam.z };
    const flash = flashEl.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.55 }, { opacity: 0 }], { duration: 1500, easing: 'ease-in-out', fill: 'forwards' });
    await fly({ x: cur.fcx, y: cur.fcy, z: door.z * 2.2 }, 900, E.in, (e, k) => {
      closeEl.style.opacity = 1 - smooth(0.35, 0.85, k);
      FX.setWarp(k * 1.4, vw / 2, vh / 2);
    });
    closeEl.classList.remove('show');
    roomEl.classList.add('lit');
    vignette.style.opacity = 0.15;
    FX.setWarp(0);
    await fly(roomCam(cur), 1500, E.outExpo);
    flash.cancel();
    phase = 'room';
    drift();
    showGift(cur.d);
  }
  // slow drift on the room while the gift is shown
  function drift() {
    const base = roomCam(cur), t0 = clock(), myPhase = flowId;
    tickers.add(t => {
      if (myPhase !== flowId || !['room', 'gift', 'note'].includes(phase)) return false;
      const k = clamp((t - t0) / 26000, 0, 1);
      cam.z = base.z * (1 + 0.045 * E.inOutSine(k)); cam.x = base.x; cam.y = base.y + Math.sin(k * Math.PI) * 6; dirty = true;
      if (k >= 1) return false;
    });
  }
  let flowId = 0;

  /* ---------- the gift ---------- */
  let giftShownAt = 0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function showGift(d) {
    phase = 'gift'; giftShownAt = Infinity;
    const day = (CFG.days && CFG.days[d]) || {};
    const gift = day.gift || { type: 'note', text: 'A little surprise for day ' + d + '.' };
    const title = day.title || 'Day ' + d;
    cameo = peek(L.days[d].cameo, L.days[d].cameo === 'star' ? 'top' : (d % 2 ? 'left' : 'right'));
    const pool = MORE.bear.concat(MORE.plush, MORE.deer);
    if (pool.length) { // a stuffed bear, plush dog or deer keeps the cameo company
      const wide = vw / vh > 1.15 && vw > 820, cameoLeft = L.days[d].cameo !== 'star' && d % 2;
      extra.push(peek(pick(pool), wide || !cameoLeft ? 'left' : 'right', undefined, wide && cameoLeft ? Math.min(vh * 0.27, 250) * 0.9 : 0));
    }
    let inner = '';
    const wrapped = gift.type === 'card' || gift.type === 'download';
    const front = `<div class="face front"><div class="seal">${d}</div><div class="f-title">A gift for you</div><div class="f-sub">${touch ? 'Tap' : 'Click'} to unwrap</div></div>`;
    const bNote = gift.note ? `<div class="b-note">${esc(gift.note)}</div>` : '';
    if (gift.type === 'photo') {
      inner = `<div class="polaroid"><div class="ph"><img src="${esc(gift.src)}" alt=""${gift.focus ? ` style="object-position:${esc(gift.focus)}"` : ''}></div><div class="cap">${esc(gift.caption || title)}</div></div>`;
    } else if (gift.type === 'card') {
      inner = `<div class="gcard"><div class="in">${front}
        <div class="face back"><div class="b-title">${esc(title)}</div>${bNote}
          ${gift.code ? `<div class="b-code" title="Copy">${esc(gift.code)}</div>` : ''}
          ${gift.url ? `<a class="btn" href="${esc(gift.url)}" target="_blank" rel="noopener">${esc(gift.label || 'Open your gift')}</a>` : ''}</div>
      </div></div>`;
    } else if (gift.type === 'download') {
      const rows = (gift.files || []).map(f => `<a class="dl" href="${esc(f.src)}" download>
          <span class="ic">${DL_ICON}</span>
          <span class="tx"><span class="t">${esc(f.label || String(f.src).split('/').pop())}</span>
            <span class="s">${swatchList(f.swatches).map(([name, c]) => `<i class="sw" title="${esc(name)}" style="background:${esc(c)}"></i>`).join('')}${f.detail ? `<span class="d">${esc(f.detail)}</span>` : ''}</span></span>
          <span class="z">${esc(f.size || '')}</span></a>`).join('');
      inner = `<div class="gcard dcard"><div class="in">${front}
        <div class="face back"><div class="b-title">${esc(title)}</div>${bNote}<div class="dl-list">${rows}</div></div>
      </div></div>`;
    } else {
      inner = `<div class="letter"><div class="l-title">${esc(title)}</div><div class="l-text">${esc(gift.text || '')}</div></div>`;
    }
    giftEl.innerHTML = `<div class="g-wrap"><div class="g-kicker">December ${d}</div>${inner}</div>`;
    giftEl.classList.toggle('side', vw / vh > 1.15 && vw > 820);
    const wrap = giftEl.firstChild;
    giftEl.querySelectorAll('.dl').forEach(a => { // fill in file sizes the config left out
      const z = a.querySelector('.z');
      if (z.textContent) return;
      fetch(a.getAttribute('href'), { method: 'HEAD' }).then(r => {
        const n = +r.headers.get('content-length');
        if (r.ok && n) z.textContent = n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
      }).catch(() => {});
    });
    await wait(2300);
    if (phase !== 'gift') return;
    giftEl.classList.add('show');
    A.play('woosh', { gain: 0.45, rate: 0.85 }); A.sparkle(5, { delay: 0.35 });
    wrap.animate([{ transform: 'translateY(110vh) rotate(7deg)' }, { transform: 'translateY(-2%) rotate(-1deg)', offset: 0.72 }, { transform: 'none' }],
      { duration: 1150, easing: 'cubic-bezier(.16,.84,.3,1)', fill: 'forwards' });
    giftShownAt = performance.now();
    setTimeout(() => {
      const r = wrap.getBoundingClientRect();
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, 40, { speed: 420, life: 1.3, w: r.width * 0.8, h: r.height * 0.6 });
    }, 900);
    if (d === 25) christmasFinale();
    hint(wrapped ? (touch ? 'Tap the card to unwrap it' : 'Click the card to unwrap it') : (touch ? 'Tap anywhere to continue' : 'Click anywhere to continue'), 2600);
  }
  // swatches can be ["#hex", ...] or { Name: "#hex", ... }
  const swatchList = sw => !sw ? [] : Array.isArray(sw) ? sw.map(c => [c, c]) : Object.entries(sw);
  const DL_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path class="arrow" d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"/><path class="check" d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>';
  function christmasFinale() {
    FX.rain(240); A.chord(); setTimeout(() => A.sparkle(10, { gain: 0.05 }), 600);
    const h = Math.min(vw / ASPECT.lights, vh * 0.3), lights = castImg('lights', h);
    lights.style.width = vw + 'px'; lights.style.height = h + 'px'; lights.style.objectFit = 'cover';
    lights.animate([{ transform: `translateY(${-h}px)` }, { transform: 'translateY(8px)', offset: 0.7 }, { transform: 'translateY(0)' }], { duration: 1200, easing: 'ease-out', fill: 'forwards' });
    extra.push({ leave() { lights.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).finished.then(() => lights.remove()); } });
  }
  giftEl.addEventListener('click', e => {
    if (phase !== 'gift' || !(performance.now() - giftShownAt > 900)) return;
    const card = e.target.closest('.gcard');
    if (e.target.closest('.btn')) return;
    const dl = e.target.closest('.dl');
    if (dl && card && card.classList.contains('flipped')) { // the browser downloads it; we just celebrate
      dl.classList.add('got');
      A.sparkle(4, { gain: 0.05 });
      const r = dl.getBoundingClientRect();
      FX.burst(r.left + 26, r.top + r.height / 2, 18, { speed: 240, life: 0.9, size: 5 });
      return;
    }
    if (dl) e.preventDefault(); // tapped before the card was unwrapped
    const code = e.target.closest('.b-code');
    if (code) {
      const txt = code.textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => {
        code.textContent = 'Copied'; setTimeout(() => (code.textContent = txt), 1200);
      }).catch(() => {});
      return;
    }
    if (card && !card.classList.contains('flipped')) {
      card.classList.add('flipped');
      A.play('woosh', { gain: 0.5, rate: 1.2 }); A.sparkle(6, { gain: 0.05 });
      const r = card.getBoundingClientRect();
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, 50, { speed: 480, life: 1.2, w: r.width, h: r.height * 0.5 });
      if (card.classList.contains('dcard')) hint(touch ? 'Tap to download · tap outside to go on' : 'Click to download · click outside to go on', 1400);
      else hint(touch ? 'Tap outside the card to continue' : 'Click outside the card to continue', 1800);
      return;
    }
    if (card) return;
    showNote(cur.d);
  });

  /* ---------- the message after the gift ---------- */
  let teddy = null, noteShownAt = 0;
  async function showNote(d) {
    phase = 'note'; hint('');
    A.musicLevel(0.3, 3);
    const day = (CFG.days && CFG.days[d]) || {};
    const wrap = giftEl.firstChild;
    if (wrap) wrap.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-30px) scale(.94)', opacity: 0 }], { duration: 500, easing: 'ease-in', fill: 'forwards' });
    giftEl.classList.remove('show');
    if (cameo) { cameo.leave(); cameo = null; }
    const words = String(day.message || '').split(/\s+/).filter(Boolean);
    const n = 25 - (today >= 1 && today <= 25 ? today : d);
    const count = today >= 25 || d === 25 ? 'Joyeux Noël' : `${n} ${n === 1 ? 'sleep' : 'sleeps'} until Christmas`;
    noteEl.innerHTML = `<div class="n-day">${d === 25 ? 'Merry Christmas' : 'Day ' + d}</div>
      <div class="n-msg">${words.map((w, i) => `<span class="w" style="animation-delay:${(500 + i * 55)}ms">${esc(w)}</span>`).join(' ')}</div>
      ${CFG.signature ? `<div class="n-sign">${esc(CFG.signature)}</div>` : ''}<div class="n-count">${esc(count)}</div>`;
    await wait(300);
    noteEl.classList.add('show'); noteEl.classList.remove('done');
    noteShownAt = performance.now();
    A.sparkle(3, { gain: 0.04, delay: 0.4 });
    await wait(500 + words.length * 55 + 700);
    if (phase !== 'note') return;
    noteEl.classList.add('done');
    teddy = peek('teddy', 'right', castTop);
    A.note(7, { gain: 0.05, dur: 2 });
    hint(touch ? 'Tap to go back to the house' : 'Click to go back to the house', 900);
  }
  noteEl.addEventListener('click', () => { if (phase === 'note' && performance.now() - noteShownAt > 900) goHome(); });

  /* ---------- back to the house ---------- */
  async function goHome() {
    if (!cur || ['leaving', 'zoom', 'opening'].includes(phase)) return;
    const d = cur.d, fromDoor = phase === 'door';
    phase = 'leaving'; flowId++;
    holding = false; ring.classList.remove('show');
    if (riser) { riser.stop(); riser = null; }
    FX.setPull(0);
    hint(''); backBtn.classList.remove('show');
    giftEl.classList.remove('show'); noteEl.classList.remove('show');
    setTimeout(() => { giftEl.innerHTML = ''; }, 600);
    [cameo, teddy].concat(extra).forEach(c => c && c.leave()); cameo = teddy = null; extra = [];
    const isNew = gotOpened && !opened.has(d);
    if (gotOpened) { opened.add(d); saveOpened(); }

    A.play('woosh', { gain: 0.6, rate: 0.8 });
    A.muffle(false, 1.8); A.musicLevel(0.55, 2);
    if (!fromDoor) parade();
    if (!fromDoor) setTimeout(() => A.play('bark', { rate: 0.7, gain: 0.55, pan: -0.2 }), 900);
    calX = L.days[d].door[0] + L.days[d].door[2] / 2;
    const target = calCam();
    const roomOn = roomEl.classList.contains('show'), closeOn = closeEl.classList.contains('show');
    await fly(target, 2000, E.inOutQuart, (e, k) => {
      const o = 1 - smooth(0.08, 0.5, k);
      if (roomOn) roomEl.style.opacity = o;
      if (closeOn) closeEl.style.opacity = o;
      vignette.style.opacity = 0.3 * o;
      FX.setWarp(-Math.sin(Math.PI * k) * 0.9, vw / 2, vh / 2);
    });
    FX.setWarp(0);
    roomEl.classList.remove('show', 'lit'); closeEl.classList.remove('show');
    cur = null; phase = 'calendar';
    refreshDoors();
    if (isNew) {
      const [x, y, w, h] = L.days[d].door, [sx, sy] = toScreen(x + w / 2, y + h / 2);
      FX.burst(sx, sy, 40, { speed: 300, life: 1.4, w: w * cam.z, h: h * cam.z });
      A.sparkle(6, { gain: 0.05 });
    }
    if (star && starDay()) star.classList.add('show');
    calendarHint();
  }

  /* ---------- input ---------- */
  let down = null, dragging = false, panStart = 0, panVel = 0, lastMove = 0, lastX = 0;
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a, #gift.show, #note.show, #cast img, #casttop img')) return;
    if (phase === 'intro') { begin(); return; }
    if (phase === 'calendar') {
      down = { x: e.clientX, y: e.clientY, t: performance.now() }; dragging = false;
      panStart = cam.x; lastX = e.clientX; lastMove = performance.now(); panVel = 0;
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    }
    if (phase === 'door') { try { stage.setPointerCapture(e.pointerId); } catch (err) {} holdStart(e.clientX, e.clientY); }
  });
  stage.addEventListener('pointermove', e => {
    if (phase === 'calendar' && down) {
      const dx = e.clientX - down.x;
      if (!dragging && Math.abs(dx) > 8 && WW * cam.z > vw + 2) dragging = true;
      if (dragging) {
        const now = performance.now();
        panVel = (e.clientX - lastX) / Math.max(1, now - lastMove); lastX = e.clientX; lastMove = now;
        calX = panStart - dx / cam.z; setCam(calCam());
      }
    } else if (phase === 'calendar' && e.pointerType === 'mouse') {
      const d = doorAt(e.clientX, e.clientY);
      for (let i = 1; i <= 25; i++) doorEls[i].classList.toggle('hover', i === d && canOpen(i));
      stage.classList.toggle('can-open', !!d);
    }
  });
  function endPointer(e) {
    if (phase === 'calendar' && down) {
      if (dragging) { // glide to a stop
        let v = panVel * 16;
        tickers.add(() => { v *= 0.92; calX = calCam().x - v / cam.z; setCam(calCam()); return Math.abs(v) > 0.3 && phase === 'calendar'; });
      } else if (e.type === 'pointerup') {
        const d = doorAt(e.clientX, e.clientY);
        if (d) tapDoor(d);
      }
      down = null; dragging = false;
    }
    if (phase === 'door' || holding) holdEnd();
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('contextmenu', e => e.preventDefault());

  function tapDoor(d) {
    if (canOpen(d)) { openDay(d); return; }
    const el = doorEls[d];
    el.classList.remove('jiggle'); void el.offsetWidth; el.classList.add('jiggle');
    setTimeout(() => el.classList.remove('jiggle'), 600);
    A.frost(); showTag(d);
  }

  backBtn.addEventListener('click', e => { e.stopPropagation(); goHome(); });
  muteBtn.addEventListener('click', e => { e.stopPropagation(); A.setMuted(!A.muted); muteBtn.classList.toggle('muted', A.muted); });

  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.key === 'Escape') { if (['door', 'room', 'gift', 'note'].includes(phase)) goHome(); return; }
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.key === 'Enter' && e.target.closest && e.target.closest('#gift a')) return; // let a focused link work
      e.preventDefault();
      if (phase === 'intro') begin();
      else if (phase === 'calendar' && today >= 1) {
        const d = today <= 25 && !opened.has(today) ? today : null;
        if (d) openDay(d);
      } else if (phase === 'door') holdStart(vw / 2, vh * 0.78);
      else if (phase === 'gift' && performance.now() - giftShownAt > 900) { const c = giftEl.querySelector('.gcard:not(.flipped)'); if (c) c.click(); else showNote(cur.d); }
      else if (phase === 'note') goHome();
    }
  });
  addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && holding) holdEnd(); });

  /* ---------- resizing ---------- */
  function onResize() {
    vw = innerWidth; vh = innerHeight;
    layoutLayers(); sizeDoorFonts();
    if (phase === 'calendar' || phase === 'intro' || phase === 'loading') setCam(calCam());
    else if (cur && phase === 'door') setCam(doorCam(cur));
    else if (cur && ['room', 'gift', 'note'].includes(phase)) setCam(roomCam(cur));
    if (cur) flapWrap.style.perspective = (Math.max(cur.flap[2], cur.flap[3]) * 2.4 * size.close / cur.cw) + 'px';
  }
  addEventListener('resize', onResize);

  if (params.has('debug')) {
    const s = document.createElement('style');
    s.textContent = '.door{outline:2px solid #0f0}.door::after{content:attr(data-day);position:absolute;color:#0f0;font:bold 2em monospace}';
    document.head.appendChild(s);
  }
  window.__advent = { get phase() { return phase; }, get today() { return today; }, cam, openDay, goHome, opened, begin, step,
    hold(on) { if (on) holdStart(vw / 2, vh * 0.7); else holdEnd(); }, get hp() { return holdP; } };
  boot();
})();
