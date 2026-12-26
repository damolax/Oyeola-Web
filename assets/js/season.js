/* Seasonal touches, chosen by the visitor's own calendar.
   1–31 December: snow and a warm light trail behind the mouse.
   28 December–6 January: gold sparks as well. All January: a new-year line in the footer. */
(() => {
  const now = new Date(), forced = new URLSearchParams(location.search).get('season');
  const month = now.getMonth(), day = now.getDate();
  const snow = forced ? forced === 'christmas' : month === 11;
  const sparks = forced ? forced === 'newyear' : (month === 11 && day >= 28) || (month === 0 && day <= 6);
  const january = forced ? forced === 'newyear' : month === 0;
  const year = january && forced && month !== 0 ? now.getFullYear() + 1 : now.getFullYear();

  const line = document.querySelector('.footer-bottom span:last-child');
  if (january) {
    const copyright = document.querySelector('.footer-bottom span:first-child');
    if (copyright) copyright.textContent = `© ${year} Oyeola Online`;
    if (line) line.textContent = `Happy New Year. Let’s build something good in ${year}.`;
  } else if (snow && line) line.textContent = sparks ? 'Thank you for a good year.' : 'Merry Christmas from Oyeola.';
  if (!snow && !sparks) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'season-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.append(canvas);

  const rand = (a, b) => a + Math.random() * (b - a);
  const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const isLight = () => document.documentElement.dataset.theme === 'light';
  let width, height, flakes = [], sparksOn = [], frame = 0, last = 0, clock = 0, nextBurst = 1.2, on = true;
  const pointer = { x: -999, y: -999, gx: -999, gy: -999, glow: 0, vx: 0 };
  try { on = localStorage.getItem('oyeola-season') !== 'off'; } catch (e) {}

  const sheet = (size, paint) => { const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size); return c; };
  // A real flake is a loose clump of crystals, so each one is built from many tiny soft grains.
  const clump = (soft, shaded) => sheet(96, (g, s) => {
    const lobes = Array.from({ length: soft ? 5 : 9 }, () => { const a = rand(0, 6.28), d = rand(0, s * .17); return [s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d * .85, rand(s * .1, s * .2)]; });
    const puff = (x, y, r, rgb, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(.45, `rgba(${rgb},${a * .55})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
    if (shaded) lobes.forEach(([x, y, r]) => puff(x + 3, y + 5, r * 1.35, '88,116,142', soft ? .16 : .3));
    lobes.forEach(([x, y, r]) => puff(x, y, r * (soft ? 1.7 : 1.15), '255,255,255', soft ? .34 : .8));
    if (!soft) for (let i = 0; i < 46; i++) { const [x, y, r] = lobes[i % lobes.length], a = rand(0, 6.28), d = r * rand(.3, 1.05); puff(x + Math.cos(a) * d, y + Math.sin(a) * d, rand(2.5, 6), '255,255,255', .55); }
  });
  const flakeSheets = [false, true].map(shaded => ({ sharp: Array.from({ length: 6 }, () => clump(false, shaded)), soft: Array.from({ length: 3 }, () => clump(true, shaded)) }));
  const candle = sheet(256, (g, s) => {
    const f = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    [[0, .5], [.08, .32], [.25, .14], [.55, .04], [1, 0]].forEach(([at, a]) => f.addColorStop(at, `rgba(255,${Math.round(214 - at * 70)},${Math.round(140 - at * 90)},${a})`));
    g.fillStyle = f; g.fillRect(0, 0, s, s);
  });
  const ember = sheet(48, (g, s) => {
    const f = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    [[0, 1], [.12, .85], [.35, .25], [1, 0]].forEach(([at, a]) => f.addColorStop(at, `rgba(255,${Math.round(238 - at * 90)},${Math.round(190 - at * 150)},${a})`));
    g.fillStyle = f; g.fillRect(0, 0, s, s);
  });

  // Depth: most flakes are far, small and slow; a few pass close to the eye, large and out of focus.
  const flake = top => {
    const near = Math.random() < .07, z = near ? rand(.85, 1) : Math.pow(Math.random(), 1.8) * .75;
    const r = near ? rand(10, 18) : 2 + z * 6.5;
    return { near, z, r, x: rand(-40, width + 40), y: top ? -r * 2 : rand(-20, height), v: 26 + z * 78, p: rand(0, 6.28), sway: rand(.5, 1.3), turn: rand(-.6, .6), a: near ? rand(.3, .5) : .55 + z * .45, i: Math.floor(rand(0, 6)), vx: 0 };
  };
  const size = () => {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    width = innerWidth; height = innerHeight;
    canvas.width = width * scale; canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    flakes = snow ? Array.from({ length: Math.min(110, Math.round(width / 11)) }, () => flake()).sort((a, b) => a.z - b.z) : [];
  };
  const spray = (x, y, count, power, lift = 0) => {
    for (let i = 0; i < count && sparksOn.length < 320; i++) {
      const angle = rand(0, 6.283), speed = power * Math.pow(Math.random(), .55);
      sparksOn.push({ x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - lift, life: rand(.35, 1.15), t: 0, w: rand(.6, 1.7) });
    }
  };

  const draw = time => {
    const dt = Math.min(.04, (time - last) / 1000 || 0); last = time; clock += dt;
    ctx.clearRect(0, 0, width, height);
    const light = isLight(), set = flakeSheets[light ? 1 : 0];
    // The wind rises and falls slowly, the way it does outside.
    const wind = Math.sin(clock * .21) * 16 + Math.sin(clock * .53 + 2) * 9 + 8;

    pointer.gx += (pointer.x - pointer.gx) * Math.min(1, dt * 9); pointer.gy += (pointer.y - pointer.gy) * Math.min(1, dt * 9);
    pointer.glow *= Math.exp(-dt * .9);
    if (mouse && pointer.glow > .02) {
      const flicker = 1 + Math.sin(clock * 11) * .025 + Math.sin(clock * 17.3) * .02, r = 120 * flicker;
      ctx.globalCompositeOperation = light ? 'multiply' : 'lighter';
      ctx.globalAlpha = Math.min(1, pointer.glow) * (light ? .75 : .62);
      ctx.drawImage(candle, pointer.gx - r, pointer.gy - r, r * 2, r * 2);
      ctx.globalCompositeOperation = 'source-over';
    }

    for (let i = 0; i < flakes.length; i++) {
      let f = flakes[i];
      f.p += dt * f.sway;
      const dx = f.x - pointer.x, dy = f.y - pointer.y, near = dx * dx + dy * dy;
      if (mouse && near < 8100) f.vx += Math.sign(dx || 1) * (1 - near / 8100) * 260 * dt; // flakes drift aside for the mouse
      f.vx *= Math.exp(-dt * 1.6);
      f.x += (wind * (.35 + f.z) + Math.sin(f.p) * 13 + f.vx) * dt;
      f.y += f.v * (1 + Math.sin(f.p * 1.7) * .12) * dt;
      if (f.y > height + f.r * 2) { f.y = -f.r * 2; f.x = rand(-40, width + 40); f.vx = 0; }
      if (f.x > width + 50) f.x = -45; else if (f.x < -50) f.x = width + 45;
      const r = f.r * 1.5, sprite = f.near ? set.soft[f.i % 3] : set.sharp[f.i], angle = f.p * f.turn;
      ctx.globalAlpha = f.a;
      if (f.z > .4) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(angle); ctx.drawImage(sprite, -r, -r * .92, r * 2, r * 1.84); ctx.restore(); }
      else ctx.drawImage(sprite, f.x - r, f.y - r, r * 2, r * 2);
    }

    if (sparks && (nextBurst -= dt) < 0) { spray(rand(width * .1, width * .9), rand(height * .12, height * .45), 70, 420); nextBurst = rand(3, 6); }
    if (sparksOn.length) {
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      sparksOn = sparksOn.filter(s => (s.t += dt) < s.life);
      sparksOn.forEach(s => {
        const drag = Math.exp(-dt * 2.6);
        s.vx *= drag; s.vy = s.vy * drag + 210 * dt;
        s.px = s.x; s.py = s.y; s.x += s.vx * dt; s.y += s.vy * dt;
        // White hot, then gold, then a dull orange as it cools.
        const age = s.t / s.life, left = 1 - age, tail = .035;
        const colour = light ? `rgb(${Math.round(214 - age * 40)},${Math.round(140 - age * 75)},${Math.round(30 - age * 20)})` : `rgb(255,${Math.round(244 - age * 150)},${Math.round(206 - age * 190)})`;
        ctx.globalAlpha = Math.min(1, left * 1.5) * rand(.65, 1);
        ctx.strokeStyle = colour; ctx.lineWidth = s.w * (.45 + left * .75);
        ctx.beginPath(); ctx.moveTo(s.x - s.vx * tail, s.y - s.vy * tail); ctx.lineTo(s.x, s.y); ctx.stroke();
        const r = s.w * 3.2 * left;
        ctx.globalAlpha *= light ? .35 : .7; ctx.drawImage(ember, s.x - r, s.y - r, r * 2, r * 2);
      });
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (on && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); }
    else { sparksOn = []; ctx.clearRect(0, 0, width, height); }
  };

  let moved = 0;
  if (mouse) addEventListener('pointermove', event => {
    if (!on) return;
    if (pointer.x < -900) { pointer.gx = event.clientX; pointer.gy = event.clientY; }
    moved += Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y);
    pointer.x = event.clientX; pointer.y = event.clientY;
    pointer.glow = Math.min(1, pointer.glow + .12);
    if (moved > (sparks ? 12 : 70)) { moved = 0; spray(pointer.x, pointer.y, sparks ? 4 : 1, sparks ? 170 : 60); }
  }, { passive: true });
  addEventListener('pointerdown', event => { if (on) spray(event.clientX, event.clientY, sparks ? 34 : 14, sparks ? 300 : 170); }, { passive: true });

  if (line) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'season-toggle';
    const label = () => { button.textContent = `${on ? 'Turn off' : 'Turn on'} the ${snow ? 'snow' : 'sparks'}`; };
    button.addEventListener('click', () => { on = !on; try { localStorage.setItem('oyeola-season', on ? 'on' : 'off'); } catch (e) {} label(); run(); });
    label(); line.after(button);
  }
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', run);
  size(); run();
})();
