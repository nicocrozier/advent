/* Sound: shuffled background music, sound effects, and a few sounds made in code
   (the rising shimmer while holding a door, bells, the frosty "locked" tink). */
(function () {
  'use strict';
  const MUSIC = ['christmas-dreams', 'christmas-logo', 'uplifting-christmas', 'winter-days', 'christmas-tune'];
  const SFX = ['bark', 'creak', 'latch', 'engine', 'honk', 'woosh', 'sleigh-bells', 'reveal-1', 'reveal-2', 'reveal-3'];
  const base = 'assets/audio/';

  let ctx = null, master, musicBus, musicFilter, sfxBus;
  let el = null, elSource = null, lastTrack = null;
  const buffers = {};
  let muted = localStorage.getItem('advent-muted') === '1';
  const pending = {};

  function now() { return ctx ? ctx.currentTime : 0; }

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // play through the iPhone silent switch, like a video would
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 18000; musicFilter.Q.value = 0.6;
    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    musicBus.connect(musicFilter); musicFilter.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
    // a silent tick unlocks audio on older iOS
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
    SFX.forEach(load);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) { ctx.suspend(); if (el) el.pause(); }
      else { ctx.resume(); if (el && el.dataset.playing === '1') el.play().catch(() => {}); }
    });
  }

  function load(name) {
    if (buffers[name]) return Promise.resolve(buffers[name]);
    if (pending[name]) return pending[name];
    pending[name] = fetch(base + 'sfx/' + name + '.mp3')
      .then(r => r.arrayBuffer())
      .then(a => new Promise((res, rej) => ctx.decodeAudioData(a, res, rej)))
      .then(b => (buffers[name] = b))
      .catch(() => null);
    return pending[name];
  }

  /* ---- music ---- */
  function pickTrack() {
    const pool = MUSIC.filter(t => t !== lastTrack);
    lastTrack = pool[Math.floor(Math.random() * pool.length)];
    return lastTrack;
  }
  function startMusic() {
    if (!ctx || el) return;
    el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.setAttribute('playsinline', '');
    try { elSource = ctx.createMediaElementSource(el); elSource.connect(musicBus); }
    catch (e) { elSource = null; }
    el.addEventListener('ended', () => { el.src = base + 'music/' + pickTrack() + '.mp3'; el.play().catch(() => {}); });
    el.src = base + 'music/' + pickTrack() + '.mp3';
    el.dataset.playing = '1';
    el.play().catch(() => {});
    if (!elSource) el.volume = 0.55;
    musicLevel(0.55, 2.2);
  }
  function musicLevel(level, time) {
    if (!ctx) return;
    const g = musicBus.gain; g.cancelScheduledValues(now()); g.setValueAtTime(g.value, now());
    g.linearRampToValueAtTime(level, now() + (time || 0.6));
    if (el && !elSource) el.volume = Math.min(1, level);
  }
  /* muffle the music as if heard from inside (zoom), or open it back up */
  function muffle(on, time) {
    if (!ctx) return;
    const f = musicFilter.frequency; f.cancelScheduledValues(now()); f.setValueAtTime(f.value, now());
    f.exponentialRampToValueAtTime(on ? 650 : 18000, now() + (time || 0.8));
  }

  /* ---- one-shot sounds ---- */
  function play(name, opt) {
    opt = opt || {};
    if (!ctx) return null;
    const b = buffers[name];
    if (!b) { load(name).then(x => x && opt.late !== false && play(name, Object.assign({}, opt, { late: false }))); return null; }
    const s = ctx.createBufferSource(); s.buffer = b;
    if (opt.rate) s.playbackRate.value = opt.rate;
    if (opt.detune && s.detune) s.detune.value = opt.detune;
    const g = ctx.createGain(); g.gain.value = opt.gain == null ? 1 : opt.gain;
    let out = g;
    if (opt.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = opt.pan; g.connect(p); out = p; }
    s.connect(g); out.connect(sfxBus);
    const t = now() + (opt.delay || 0);
    s.start(t, opt.offset || 0);
    if (opt.fadeOut) { g.gain.setValueAtTime(g.gain.value, t + opt.fadeOut[0]); g.gain.linearRampToValueAtTime(0.0001, t + opt.fadeOut[0] + opt.fadeOut[1]); }
    return { src: s, gain: g, stop(after) { try { g.gain.setTargetAtTime(0, now(), (after || 0.3) / 3); s.stop(now() + (after || 0.3) + 0.1); } catch (e) {} } };
  }

  /* ---- synthesized sounds ---- */
  function bell(freq, opt) {
    if (!ctx) return;
    opt = opt || {};
    const t = now() + (opt.delay || 0), dur = opt.dur || 1.6, vol = (opt.gain || 0.12);
    const out = ctx.createGain(); out.gain.value = 0; out.connect(sfxBus);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + 0.005); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    [[1, 1], [2.0, 0.45], [3.01, 0.25], [4.17, 0.12], [5.43, 0.06]].forEach(([m, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * m; g.gain.value = a;
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
  function note(i, opt) { bell(SCALE[((i % SCALE.length) + SCALE.length) % SCALE.length], opt); }
  function sparkle(count, opt) {
    opt = opt || {};
    for (let i = 0; i < (count || 6); i++) note(4 + Math.floor(Math.random() * 6), { delay: (opt.delay || 0) + i * (opt.gap || 0.07) + Math.random() * 0.03, gain: (opt.gain || 0.05), dur: 1.2 });
  }
  function chord() {
    [0, 2, 4, 7].forEach((n, i) => note(n + 2, { delay: i * 0.09, gain: 0.09, dur: 2.6 }));
  }
  function frost() { // a little "locked" tink
    if (!ctx) return;
    bell(2637, { gain: 0.05, dur: 0.35 }); bell(1975, { gain: 0.05, dur: 0.4, delay: 0.09 });
    noise(0.12, 0.03, 6000, 'highpass');
  }
  let noiseBuf = null;
  function noiseBuffer() {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function noise(dur, vol, freq, type) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1200;
    const g = ctx.createGain(); const t = now();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur + 0.05);
  }
  function thump() { // low "whoomp" when the door bursts open
    if (!ctx) return;
    const t = now(), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.6);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.75);
    noise(0.6, 0.12, 900, 'lowpass');
  }

  /* rising shimmer while the door is held: set(p) with p from 0 to 1 */
  function riser() {
    if (!ctx) return { set() {}, stop() {} };
    const t = now();
    const out = ctx.createGain(); out.gain.value = 0; out.connect(sfxBus);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.Q.value = 4; lp.connect(out);
    const trem = ctx.createGain(); trem.gain.value = 1; trem.connect(lp);
    const lfo = ctx.createOscillator(), lfoAmt = ctx.createGain();
    lfo.frequency.value = 5; lfoAmt.gain.value = 0.25; lfo.connect(lfoAmt); lfoAmt.connect(trem.gain); lfo.start(t);
    const oscs = [[1, 'sawtooth', 0.18], [1.5, 'triangle', 0.22], [2, 'sine', 0.3], [3.01, 'sine', 0.12]].map(([m, type, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = 110 * m; o.detune.value = (Math.random() - 0.5) * 14; g.gain.value = a;
      o.connect(g); g.connect(trem); o.start(t); return { o, m };
    });
    const ns = ctx.createBufferSource(); ns.buffer = noiseBuffer(); ns.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 800; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.value = 0;
    ns.connect(nf); nf.connect(ng); ng.connect(sfxBus); ns.start(t);
    let dead = false;
    return {
      set(p) {
        if (dead) return;
        const k = now() + 0.05, f = 110 * Math.pow(4, p);
        oscs.forEach(x => x.o.frequency.setTargetAtTime(f * x.m, now(), 0.05));
        lp.frequency.setTargetAtTime(400 + 5200 * p * p, now(), 0.05);
        lfo.frequency.setTargetAtTime(5 + 14 * p, now(), 0.1);
        out.gain.setTargetAtTime(p > 0.001 ? 0.05 + 0.16 * p : 0, now(), 0.06);
        nf.frequency.setTargetAtTime(700 + 4000 * p, now(), 0.05);
        ng.gain.setTargetAtTime(0.05 * p, now(), 0.06);
        void k;
      },
      stop(fast) {
        if (dead) return; dead = true;
        const tt = now(), d = fast ? 0.08 : 0.4;
        out.gain.setTargetAtTime(0, tt, d / 3); ng.gain.setTargetAtTime(0, tt, d / 3);
        setTimeout(() => { try { oscs.forEach(x => x.o.stop()); lfo.stop(); ns.stop(); } catch (e) {} }, (d + 0.3) * 1000);
      },
    };
  }

  function setMuted(m) {
    muted = m; localStorage.setItem('advent-muted', m ? '1' : '0');
    if (ctx) { master.gain.cancelScheduledValues(now()); master.gain.setTargetAtTime(m ? 0 : 1, now(), 0.08); }
    if (el && !elSource) el.muted = m;
  }

  window.AdventAudio = {
    unlock, startMusic, musicLevel, muffle, play, load, bell, note, sparkle, chord, frost, thump, noise, riser,
    setMuted, get muted() { return muted; }, get ready() { return !!ctx; },
  };
})();
