/* Newsletter popup. Stays completely off until both Klaviyo IDs are filled in.
   Both are public IDs: Account settings > API keys > "Public API key / Site ID", and the list's ID from its settings.
   Never put a private Klaviyo key (starts with pk_) in this file. */
(() => {
  const klaviyo = { company: 'WWMzTW', list: 'VWZfHM' };
  const preview = document.documentElement.hasAttribute('data-popup-preview');
  const connected = Boolean(klaviyo.company && klaviyo.list) && !preview;
  if (!connected && !preview) return;
  // Never interrupt someone who is already writing to Oyeola or using the website check.
  if (/\/(contact|website-check|start-here|privacy|booking-checklist|admin|project|configure|smart-match)/.test(location.pathname)) return;

  const root = '/', KEY = 'oyeola-newsletter', MONTH = 2592e6;
  const checklist = preview ? 'booking-checklist.html' : root + 'booking-checklist';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = value => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch (e) {} };

  const dialog = document.createElement('dialog');
  dialog.className = 'news';
  dialog.setAttribute('aria-labelledby', 'news-title');
  dialog.innerHTML = `
    <button class="news-close" type="button" aria-label="Close">×</button>
    <div class="news-body">
      <h2 id="news-title" tabindex="-1" autofocus>Is your website easy to book from?</h2>
      <p>Get my free 10-point checklist. You can finish it on your phone in about ten minutes.</p>
      <form novalidate>
        <label for="news-email">Your email</label>
        <input id="news-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.com" aria-describedby="news-status">
        <input class="news-trap" name="company_fax" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button class="btn" type="submit">Get the checklist</button>
        <p class="news-status" id="news-status" role="status"></p>
      </form>
      <p class="news-small">You’ll also join my newsletter: short tips on getting more bookings from your website. Unsubscribe any time. <a href="${preview ? 'https://www.oyeolaonline.com/privacy' : root + 'privacy'}">Privacy</a></p>
    </div>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form'), input = form.elements.email, status = dialog.querySelector('.news-status'), button = form.querySelector('.btn');

  let auto = false;
  const open = byVisitor => {
    if (dialog.open || document.querySelector('dialog[open]')) return;
    auto = !byVisitor;
    dialog.showModal();
    if (auto) save({ ...read(), seen: Date.now() });
  };
  dialog.querySelector('.news-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      input.setAttribute('aria-invalid', 'true'); status.textContent = 'Please check your email address.'; input.focus(); return;
    }
    input.removeAttribute('aria-invalid');
    button.disabled = true; status.textContent = 'Sending…';
    try {
      if (!form.elements.company_fax.value && connected) {
        const response = await fetch(`https://a.klaviyo.com/client/subscriptions?company_id=${encodeURIComponent(klaviyo.company)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/vnd.api+json', accept: 'application/vnd.api+json', revision: '2025-07-15' },
          body: JSON.stringify({ data: {
            type: 'subscription',
            attributes: { custom_source: `Website popup: ${location.pathname}`.slice(0, 200), profile: { data: { type: 'profile', attributes: { email } } } },
            relationships: { list: { data: { type: 'list', id: klaviyo.list } } }
          } })
        });
        if (!response.ok) throw new Error('refused');
      }
      save({ joined: Date.now() });
      dialog.querySelector('.news-body').innerHTML = `
        <h2 id="news-title" tabindex="-1">Your checklist is ready</h2>
        <p>${connected ? 'If you get an email asking you to confirm, click it to join the newsletter.' : 'This is a preview, so your email was not saved or sent anywhere.'}</p>
        <a class="btn" href="${checklist}">Open the checklist</a>`;
      dialog.querySelector('h2').focus();
      window.oyeolaTrack?.('newsletter_signup', { page: location.pathname });
    } catch (error) {
      button.disabled = false;
      status.innerHTML = 'That didn’t go through. Please try again, or email <a href="mailto:hello@oyeolaonline.com">hello@oyeolaonline.com</a>.';
    }
  });

  const footer = document.querySelector('.footer-bottom');
  if (footer) {
    const link = document.createElement('button');
    link.type = 'button'; link.className = 'season-toggle'; link.textContent = 'Free booking checklist';
    link.addEventListener('click', () => open(true));
    footer.append(link);
  }

  // Opens by itself once at most every 30 days: after real reading, or when a mouse heads for the tab bar.
  const past = read();
  if (past.joined || (past.seen && Date.now() - past.seen < MONTH && !preview)) return;
  const started = Date.now();
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  const stop = () => { removeEventListener('scroll', onScroll); document.removeEventListener('mouseout', onLeave); };
  const attempt = wait => { if (Date.now() - started < wait || typing() || document.hidden) return; stop(); open(false); };
  const onScroll = () => { if ((scrollY + innerHeight) / document.documentElement.scrollHeight > .6) attempt(20000); };
  const onLeave = event => { if (!event.relatedTarget && event.clientY <= 0) attempt(12000); };
  addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('mouseout', onLeave);
})();
