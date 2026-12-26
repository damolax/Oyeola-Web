/* Plays film loops only while they are on screen, opens full films, and runs the automation flows. */
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  const loops = [...document.querySelectorAll('.film video, .from-still video, .auto-slide video, .also-card video, .auto-card video')];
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
