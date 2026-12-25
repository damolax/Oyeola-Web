/* Plays film loops only while they are on screen, opens full films, and runs the automation flows. */
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  const loops = [...document.querySelectorAll('.film video')];
  const toggle = document.querySelector('[data-film-toggle]');
  let paused = Boolean(calm);
  const visible = new Set();
  const start = video => {
    if (!video.src) video.src = video.dataset.src;
    video.play().catch(() => {});
  };
  const refresh = () => {
    loops.forEach(video => (!paused && visible.has(video)) ? start(video) : video.pause());
    if (toggle) toggle.textContent = paused ? 'Play film loops' : 'Pause film loops';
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
  toggle?.addEventListener('click', () => { paused = !paused; refresh(); });
  refresh();

  const films = [...document.querySelectorAll('.film')];
  if (films.length) {
    const dialog = document.createElement('dialog');
    dialog.className = 'cine-dialog';
    dialog.innerHTML = '<button class="cine-dialog-close" type="button">Close</button><video controls playsinline></video><p></p>';
    document.body.append(dialog);
    const player = dialog.querySelector('video');
    let opener;
    films.forEach(film => film.addEventListener('click', () => {
      opener = film;
      dialog.setAttribute('aria-label', film.dataset.title + ' film');
      dialog.querySelector('p').textContent = film.dataset.title + '. ' + film.dataset.line;
      player.poster = film.querySelector('video').poster;
      player.src = '/assets/video/' + film.dataset.film + '.mp4';
      dialog.showModal();
      player.play().catch(() => {});
      loops.forEach(video => video.pause());
    }));
    dialog.querySelector('button').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { player.pause(); player.removeAttribute('src'); player.load(); refresh(); opener?.focus(); });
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
