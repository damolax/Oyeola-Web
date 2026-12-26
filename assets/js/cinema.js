/* Plays film loops only while they are on screen, opens full films, and runs the automation flows. */
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  const loops = [...document.querySelectorAll('.film video, .pair video, .auto-slide video, .also-card video, .auto-card video')];
  const toggle = document.querySelector('[data-film-toggle]');
  let paused = Boolean(calm);
  const visible = new Set();
  const start = video => {
    if (!video.src) video.src = video.dataset.src;
    video.play().catch(() => {});
  };
  const refresh = () => {
    loops.forEach(video => (!paused && visible.has(video)) ? start(video) : video.pause());
    if (toggle) toggle.textContent = paused ? 'Play moving previews' : 'Pause moving previews';
  };
  const watch = new IntersectionObserver(entries => {
    entries.forEach(({ target, isIntersecting }) => {
      if (target.matches('video')) isIntersecting ? visible.add(target) : visible.delete(target);
      else target.classList.toggle('is-live', isIntersecting);
    });
    refresh();
  }, { threshold: .25 });
  loops.forEach(video => watch.observe(video));
  // Still pictures for videos further down load just before they are needed.
  const near = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) { target.poster = target.dataset.poster; near.unobserve(target); }
  }), { rootMargin: '500px' });
  document.querySelectorAll('video[data-poster]').forEach(video => near.observe(video));
  document.querySelectorAll('.auto-flow').forEach(flow => {
    [...flow.children].forEach((step, index) => step.style.setProperty('--n', index));
    watch.observe(flow);
  });
  // Only one automation video plays at a time.
  const demos = [...document.querySelectorAll('.auto-media video')];
  demos.forEach(video => video.addEventListener('play', () => demos.forEach(other => { if (other !== video) other.pause(); })));
  toggle?.addEventListener('click', () => { paused = !paused; refresh(); });
  refresh();

  const films = [...document.querySelectorAll('.film, [data-play]')];
  if (films.length) {
    const dialog = document.createElement('dialog');
    dialog.className = 'cine-dialog';
    dialog.innerHTML = '<button class="cine-dialog-close" type="button">Close</button><video controls playsinline></video><p></p>';
    document.body.append(dialog);
    const player = dialog.querySelector('video');
    let opener;
    films.forEach(film => film.addEventListener('click', () => {
      opener = film;
      dialog.setAttribute('aria-label', film.dataset.title + ' video');
      dialog.querySelector('p').textContent = film.dataset.title + '. ' + film.dataset.line;
      const wide = 'wide' in film.dataset;
      player.classList.toggle('is-wide', wide);
      if (wide) player.removeAttribute('poster');
      else if (film.querySelector('video')) player.poster = film.querySelector('video').poster;
      else player.removeAttribute('poster');
      player.src = film.dataset.play || '/assets/video/' + film.dataset.film + '.mp4';
      dialog.showModal();
      player.play().catch(() => {});
      loops.forEach(video => video.pause());
    }));
    dialog.querySelector('button').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { player.pause(); player.removeAttribute('src'); player.load(); refresh(); opener?.focus(); });
  }

  // Line the sliders up with the page column.
  const column = document.querySelector('.home-top');
  if (column) {
    const align = () => document.documentElement.style.setProperty('--slide-edge', column.getBoundingClientRect().left + parseFloat(getComputedStyle(column).paddingLeft) + 'px');
    align();
    addEventListener('resize', align);
  }

  // Arrow buttons for the sideways sliders.
  document.querySelectorAll('[data-slide]').forEach(button => {
    const track = document.getElementById(button.dataset.for), direction = Number(button.dataset.slide);
    if (!track) return;
    const update = () => {
      button.disabled = direction < 0 ? track.scrollLeft < 8 : track.scrollLeft + track.clientWidth > track.scrollWidth - 8;
    };
    button.addEventListener('click', () => {
      const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
      track.scrollBy({ left: direction * step, behavior: calm ? 'auto' : 'smooth' });
    });
    track.addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
  });

  // Laptop slider: sideways picks the website, page scroll moves the website inside the screen.
  const track = document.getElementById('mock-track');
  if (track) {
    const mocks = [...track.children], arrows = [...document.querySelectorAll('[data-mock]')];
    const images = mocks.flatMap(mock => [...mock.querySelectorAll('.mock-screen img, .mock-psc img')]), pan = images.map(() => 0);
    let current = -1, ticking = 0;
    const pick = () => {
      const middle = track.scrollLeft + track.clientWidth / 2;
      let best = 0, gap = Infinity;
      mocks.forEach((mock, index) => { const d = Math.abs(mock.offsetLeft - track.offsetLeft + mock.offsetWidth / 2 - middle); if (d < gap) { gap = d; best = index; } });
      if (best === current) return;
      current = best;
      mocks.forEach((mock, index) => mock.classList.toggle('is-current', index === current));
      arrows.forEach(arrow => { arrow.disabled = Number(arrow.dataset.mock) < 0 ? current === 0 : current === mocks.length - 1; });
    };
    const go = step => {
      const mock = mocks[Math.max(0, Math.min(mocks.length - 1, current + step))];
      if (mock) track.scrollTo({ left: mock.offsetLeft - track.offsetLeft + mock.offsetWidth / 2 - track.clientWidth / 2, behavior: calm ? 'auto' : 'smooth' });
    };
    // Each screen eases towards the position set by the page, so a new website starts at its top and glides down.
    const move = () => {
      ticking = 0;
      const box = mocks[Math.max(0, current)].querySelector('.mock-screen').getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (innerHeight * .42 - box.top) / (innerHeight * .42 + box.height * .55)));
      let busy = false;
      images.forEach((image, index) => {
        const frame = image.parentElement.clientHeight, room = Math.max(0, image.offsetHeight - frame);
        const goal = mocks[current].contains(image) ? Math.min(room, frame * 2.6) * progress : 0;
        pan[index] += (goal - pan[index]) * .09;
        if (Math.abs(goal - pan[index]) > .4) busy = true; else pan[index] = goal;
        image.style.setProperty('--pan', pan[index].toFixed(1));
      });
      if (busy) wake();
    };
    const wake = () => { if (!calm && !ticking) ticking = requestAnimationFrame(move); };
    arrows.forEach(arrow => arrow.addEventListener('click', () => go(Number(arrow.dataset.mock))));
    track.addEventListener('keydown', event => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); go(event.key === 'ArrowRight' ? 1 : -1); } });
    mocks.forEach((mock, index) => mock.addEventListener('click', event => { if (index !== current) { event.preventDefault(); go(index - current); } }));
    track.addEventListener('scroll', () => { pick(); wake(); }, { passive: true });
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', () => { pick(); wake(); });
    pick(); wake();
  }

  // Project pages pan slowly inside their frame as they cross the screen.
  const screens = [...document.querySelectorAll('.big-work-screen img')];
  if (screens.length && !calm) {
    let waiting = false;
    const pan = () => {
      waiting = false;
      screens.forEach(image => {
        const frame = image.parentElement, box = frame.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight || !image.offsetHeight) return;
        const progress = Math.min(1, Math.max(0, (innerHeight * .55 - box.top) / (innerHeight * .9)));
        const travel = Math.min(image.offsetHeight - box.height, box.height * 1.3) / image.offsetHeight * 100;
        image.style.setProperty('--pan', Math.max(0, travel * progress));
      });
    };
    addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(pan); } }, { passive: true });
  }

  const hero = document.querySelector('.cine-hero');
  if (hero && !calm) {
    let queued = false;
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { hero.style.setProperty('--cine-shift', Math.min(scrollY, 900) * .12); queued = false; });
    }, { passive: true });
  }
})();
