/* Particles on one canvas: falling snow (which streaks outward when the camera flies in),
   gold sparkles, and confetti. */
(function () {
  'use strict';
  let cv, cx, W = 0, H = 0, dpr = 1;
  const flakes = [], sparks = [], confetti = [];
  let warp = 0, warpX = 0, warpY = 0, pull = 0, pullX = 0, pullY = 0, snowAlpha = 1;
  let last = 0, running = false;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const want = Math.round(Math.min(160, Math.max(60, W * H / 9000)));
    while (flakes.length < want) flakes.push(flake(true));
    flakes.length = want;
  }
  function flake(anywhere) {
    const depth = Math.random();
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -10 - Math.random() * 40,
      r: 0.8 + depth * 2.6, vy: 18 + depth * 46, ph: Math.random() * 6.28, sw: 6 + Math.random() * 18,
      a: 0.35 + depth * 0.55,
    };
  }

  function step(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);

    // snow
    if (snowAlpha > 0.01) {
      cx.fillStyle = '#fff';
      for (const f of flakes) {
        f.ph += dt * 1.2;
        let vx = Math.sin(f.ph) * f.sw * 0.5, vy = f.vy;
        if (warp) { // fly-through: flakes rush outward from the focus point
          const dx = f.x - warpX, dy = f.y - warpY;
          vx += dx * warp * (0.6 + f.r * 0.25); vy += dy * warp * (0.6 + f.r * 0.25);
        }
        if (pull) { // swirl toward the door while it is held
          const dx = pullX - f.x, dy = pullY - f.y, d = Math.hypot(dx, dy) + 30;
          vx += (dx / d * 260 - dy / d * 140) * pull; vy += (dy / d * 260 + dx / d * 140) * pull;
        }
        let ox = f.x, oy = f.y;
        f.x += vx * dt; f.y += vy * dt;
        const sunk = warp < -0.2 && Math.abs(f.x - warpX) < 50 && Math.abs(f.y - warpY) < 50;
        if (sunk || f.y > H + 12 || f.x < -40 || f.x > W + 40 || f.y < -60) {
          Object.assign(f, flake(false));
          if (warp > 0.2) { f.x = warpX + (Math.random() - 0.5) * W * 0.3; f.y = warpY + (Math.random() - 0.5) * H * 0.3; }
          else if (warp < -0.2) { // flying backwards: flakes come in from the edges
            const side = Math.random() * 4 | 0;
            f.x = side === 0 ? -20 : side === 1 ? W + 20 : Math.random() * W;
            f.y = side === 2 ? -20 : side === 3 ? H + 10 : Math.random() * H;
          }
          ox = f.x; oy = f.y;
        }
        cx.globalAlpha = f.a * snowAlpha;
        const sp = Math.hypot(f.x - ox, f.y - oy);
        if (sp > 3 && sp < 120) { // streak
          cx.strokeStyle = '#fff'; cx.lineWidth = f.r * 1.4; cx.lineCap = 'round';
          cx.beginPath(); cx.moveTo(ox, oy); cx.lineTo(f.x, f.y); cx.stroke();
        } else {
          cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.283); cx.fill();
        }
      }
    }

    // confetti
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.vy += 260 * dt; c.vx *= 0.99; c.vy *= 0.985; c.x += c.vx * dt + Math.sin(c.ph += dt * 4) * 0.6; c.y += c.vy * dt; c.rot += c.vr * dt;
      if (c.y > H + 30) { confetti.splice(i, 1); continue; }
      cx.globalAlpha = 1;
      cx.save(); cx.translate(c.x, c.y); cx.rotate(c.rot); cx.scale(1, Math.cos(c.ph * 1.3));
      cx.fillStyle = c.col; cx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); cx.restore();
    }

    // sparkles
    cx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt; if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.vx *= Math.pow(s.drag, dt * 60); s.vy = s.vy * Math.pow(s.drag, dt * 60) + s.g * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
      const k = s.life / s.max, a = Math.min(1, k * 2.2) * (0.75 + 0.25 * Math.sin(s.tw += dt * 18));
      drawSpark(s.x, s.y, s.size * (0.6 + 0.4 * k), s.rot, a, s.col);
    }
    cx.globalCompositeOperation = 'source-over';
    cx.globalAlpha = 1;
    requestAnimationFrame(step);
  }
  function drawSpark(x, y, r, rot, a, col) {
    cx.globalAlpha = a * 0.35;
    const g = cx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,200,120,0)');
    cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, r * 2.4, 0, 6.283); cx.fill();
    cx.globalAlpha = a;
    cx.fillStyle = '#fffaf0';
    cx.save(); cx.translate(x, y); cx.rotate(rot); cx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.22 : r; const an = i * Math.PI / 4; cx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
    cx.closePath(); cx.fill(); cx.restore();
  }

  const GOLD = ['rgba(255,236,190,1)', 'rgba(255,214,140,1)', 'rgba(255,248,230,1)', 'rgba(255,190,110,1)'];
  function burst(x, y, n, opt) {
    opt = opt || {};
    for (let i = 0; i < (n || 30); i++) {
      const an = opt.angle != null ? opt.angle + (Math.random() - 0.5) * (opt.spread || 1) : Math.random() * 6.283;
      const sp = (opt.speed || 380) * (0.3 + Math.random() * 0.9);
      const life = (opt.life || 1.3) * (0.6 + Math.random() * 0.7);
      sparks.push({
        x: x + (Math.random() - 0.5) * (opt.w || 0), y: y + (Math.random() - 0.5) * (opt.h || 0),
        vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - (opt.lift || 60),
        g: opt.gravity == null ? 220 : opt.gravity, drag: opt.drag || 0.94,
        size: (opt.size || 7) * (0.5 + Math.random()), rot: Math.random() * 3, vr: (Math.random() - 0.5) * 4,
        life, max: life, tw: Math.random() * 6, col: GOLD[i % GOLD.length],
      });
    }
  }
  function rain(n) { // confetti
    const cols = ['#c8312b', '#1f5b3f', '#f3d79b', '#ffffff', '#e2a63b', '#8d1c1a'];
    for (let i = 0; i < (n || 160); i++) {
      confetti.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 80, vy: 40 + Math.random() * 120,
        w: 6 + Math.random() * 6, h: 9 + Math.random() * 8, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, ph: Math.random() * 6,
        col: cols[i % cols.length] });
    }
  }

  window.AdventFx = {
    init(canvas) {
      cv = canvas; cx = cv.getContext('2d'); resize();
      window.addEventListener('resize', resize);
      running = true; requestAnimationFrame(t => { last = t; step(t); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) running = false;
        else if (!running) { running = true; requestAnimationFrame(t => { last = t; step(t); }); }
      });
    },
    setWarp(v, x, y) { warp = v; if (x != null) { warpX = x; warpY = y; } },
    setPull(v, x, y) { pull = v; if (x != null) { pullX = x; pullY = y; } },
    setSnow(a) { snowAlpha = a; },
    burst, rain,
  };
})();
