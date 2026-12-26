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
  let width, height, scale, flakes = [], bits = [], frame = 0, last = 0, nextBurst = 1200, on = true;
  try { on = localStorage.getItem('oyeola-season') !== 'off'; } catch (e) {}

  // Soft dots are drawn once and reused.
  const dot = (rgb, core) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, core || `rgba(${rgb},1)`); r.addColorStop(.25, `rgba(${rgb},.75)`); r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c;
  };
  const white = dot('255,255,255'), blue = dot('120,150,170');
  const lights = ['255,200,96', '255,140,84', '255,214,130'].map(rgb => dot(rgb, '#fff8e4'));
  const gold = ['255,205,92', '255,236,170', '255,160,70'].map(rgb => dot(rgb, '#fffdf2'));

  const flake = top => ({ x: rand(0, width), y: top ? -10 : rand(0, height), r: rand(1.6, 4.6), v: rand(18, 46), d: rand(8, 26), p: rand(0, 6.28), a: rand(.4, .9) });
  const size = () => {
    width = innerWidth; height = innerHeight; scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = width * scale; canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    flakes = snow ? Array.from({ length: Math.min(70, Math.round(width / 20)) }, () => flake()) : [];
  };
  const add = bit => { if (bits.length < 260) bits.push(bit); };
  const burst = (x, y, count, set) => {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, 6.28), speed = rand(30, 170);
      add({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, g: 90, r: rand(2, 5), life: rand(.7, 1.4), t: 0, img: set[i % set.length], star: i % 4 === 0 });
    }
  };
  const star = (x, y, r) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .22 : r; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.fill();
  };

  const draw = time => {
    const dt = Math.min(.05, (time - last) / 1000 || 0); last = time;
    ctx.clearRect(0, 0, width, height);
    const light = isLight(), sprite = light ? blue : white;
    flakes.forEach((f, i) => {
      f.y += f.v * dt; f.p += dt * .7;
      if (f.y > height + 10) flakes[i] = f = flake(true);
      ctx.globalAlpha = f.a * (light ? .75 : .8);
      const r = f.r * 1.7;
      ctx.drawImage(sprite, f.x + Math.sin(f.p) * f.d - r, f.y - r, r * 2, r * 2);
    });
    if (sparks && (nextBurst -= dt * 1000) < 0) { burst(rand(width * .08, width * .92), rand(height * .12, height * .5), 34, gold); nextBurst = rand(2600, 5200); }
    bits = bits.filter(b => (b.t += dt) < b.life);
    bits.forEach(b => {
      b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const left = 1 - b.t / b.life, r = b.r * (1 + left) * 1.5;
      ctx.globalAlpha = left;
      ctx.drawImage(b.img, b.x - r, b.y - r, r * 2, r * 2);
      if (b.star) { ctx.fillStyle = light ? '#c98a12' : '#fff3c4'; star(b.x, b.y, b.r * (.8 + left)); }
    });
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (on && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); }
    else { bits = []; ctx.clearRect(0, 0, width, height); }
  };

  const set = sparks ? gold : lights;
  let px = 0, py = 0, turn = 0;
  if (mouse) addEventListener('pointermove', event => {
    if (!on || Math.hypot(event.clientX - px, event.clientY - py) < 9) return;
    px = event.clientX; py = event.clientY; turn++;
    add({ x: px, y: py, vx: 0, vy: 0, g: 0, r: 11, life: .5, t: 0, img: set[turn % 3] });
    add({ x: px + rand(-8, 8), y: py + rand(-8, 8), vx: rand(-24, 24), vy: rand(-6, 30), g: 60, r: rand(2, 4.5), life: rand(.6, 1.1), t: 0, img: set[(turn + 1) % 3], star: turn % 3 === 0 });
  }, { passive: true });
  addEventListener('pointerdown', event => { if (on) burst(event.clientX, event.clientY, 14, set); }, { passive: true });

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
