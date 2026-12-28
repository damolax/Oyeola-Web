/* Newsletter popup. Stays completely off until both Klaviyo IDs are filled in.
   Both are public IDs: Account settings > API keys > "Public API key / Site ID", and the list's ID from its settings.
   Never put a private Klaviyo key (starts with pk_) in this file. */
(() => {
  // Address of the website checker, e.g. 'https://check.oyeolaonline.com'. While this is empty, visitors get the checklist popup.
  // It receives { website, business_type, email, page } and answers
  // { score: 0-100, checks: [{ label, status: 'Good' | 'Fix' | 'Missing' }], fixes: ['…', '…', '…'], pending: true if the speed test is still running }.
  // The checker adds the visitor to Klaviyo itself, so its keys never appear here.
  const checker = '';
  const klaviyo = { company: 'WWMzTW', list: 'VWZfHM' };
  const preview = document.documentElement.hasAttribute('data-popup-preview');
  const connected = Boolean(klaviyo.company && klaviyo.list) && !preview;
  if (!connected && !preview && !checker) return;
  const scoring = Boolean(checker) || preview;
  // Never interrupt someone who is already writing to Oyeola or using the website check.
  if (/\/(contact|website-check|start-here|privacy|booking-checklist|admin|project|configure|smart-match)/.test(location.pathname)) return;

  const root = '/', KEY = 'oyeola-newsletter', MONTH = 2592e6;
  const checklist = preview ? 'booking-checklist.html' : root + 'booking-checklist';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = value => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch (e) {} };

  const dialog = document.createElement('dialog');
  dialog.className = scoring ? 'news news-check' : 'news';
  dialog.setAttribute('aria-labelledby', 'news-title');
  const privacy = preview ? 'https://www.oyeolaonline.com/privacy' : root + 'privacy';
  const ring = score => `<div class="news-ring"><svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="40"/><circle class="news-ring-on" cx="48" cy="48" r="40" pathLength="100" stroke-dasharray="${score} 100"/></svg><p><strong>${score}</strong><span>out of 100</span></p></div>`;
  const row = (label, state) => `<li data-state="${state}"><span>${label}</span><b>${state}</b></li>`;
  dialog.innerHTML = scoring ? `
    <button class="news-close" type="button" aria-label="Close">×</button>
    <aside class="news-sample" aria-label="Sample result">
      <p class="news-tag">Sample result</p>
      <div class="news-card">
        <div class="news-score">${ring(68)}<p><strong>Booking score</strong><span>yourbusiness.com</span></p></div>
        <ul>${row('Booking button on first screen', 'Good')}${row('Speed on a phone', 'Fix')}${row('Prices easy to find', 'Missing')}</ul>
      </div>
      <p class="news-after">Your 3 most important fixes arrive by email, with the 10-point booking checklist.</p>
    </aside>
    <div class="news-body">
      <p class="news-tag">Free website checker</p>
      <h2 id="news-title" tabindex="-1" autofocus>Is your website easy to book from?</h2>
      <p>I run 15 checks, including phone speed, your booking button and your prices. Then you see what to fix first.</p>
      <form novalidate>
        <label for="news-site">Your website</label>
        <input id="news-site" name="website" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" required placeholder="yourbusiness.com" aria-describedby="news-status">
        <label for="news-type">Type of business</label>
        <select id="news-type" name="business_type" required aria-describedby="news-status">
          <option value="">Choose one</option><option value="salon">Salon or beauty</option><option value="rental">Holiday rental</option><option value="clinic">Dentist or clinic</option><option value="restaurant">Restaurant</option><option value="shop">Online shop</option><option value="other">Something else</option>
        </select>
        <label for="news-email">Your email</label>
        <input id="news-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="you@yourbusiness.com" aria-describedby="news-status">
        <input class="news-trap" name="company_fax" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button class="btn" type="submit">Get my free score</button>
        <p class="news-status" id="news-status" role="status"></p>
      </form>
      <p class="news-small">Free, no card needed. You’ll also join my newsletter: short tips on getting more bookings. Unsubscribe any time. <a href="${privacy}">Privacy</a></p>
    </div>` : `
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
      <p class="news-small">You’ll also join my newsletter: short tips on getting more bookings from your website. Unsubscribe any time. <a href="${privacy}">Privacy</a></p>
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

  const fail = (field, message) => { field.setAttribute('aria-invalid', 'true'); status.textContent = message; field.focus(); };
  const siteAddress = value => {
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
      return /^https?:$/.test(url.protocol) && !url.username && /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(url.hostname) ? url.href : '';
    } catch (e) { return ''; }
  };

  const showResult = (result, website) => {
    const score = Math.max(0, Math.min(100, Math.round(Number(result.score))));
    const scored = result.score != null && Number.isFinite(score);
    dialog.classList.add('is-done');
    dialog.querySelector('.news-body').innerHTML = `
      <p class="news-tag">${preview ? 'Example result' : 'Your result'}</p>
      <h2 id="news-title" tabindex="-1"></h2>
      <div class="news-score">${scored ? ring(score) : ''}<p><strong class="news-host"></strong><span class="news-note"></span></p></div>
      <ul class="news-checks"></ul>
      <div class="news-fixes"><h3>Fix these first</h3><ol></ol></div>
      <a class="btn" href="${preview ? 'contact.html' : root + 'contact'}">Ask me to fix it</a>
      <p class="news-small"><a href="${checklist}">Open the 10-point checklist</a></p>`;
    const find = selector => dialog.querySelector(selector);
    find('h2').textContent = !scored ? 'Your first results are in' : score >= 80 ? 'Your website is in good shape' : score >= 50 ? 'Your website could win more bookings' : 'Your website is making booking hard';
    find('.news-host').textContent = new URL(website).hostname.replace(/^www\./, '');
    find('.news-note').textContent = preview ? 'This is a preview. Nothing was checked, saved or sent.'
      : result.pending ? 'The speed test is still running. Your full report will arrive by email.' : 'Your full report is on its way by email.';
    // Text from the checker can quote someone else's website, so it is never added as HTML.
    (Array.isArray(result.checks) ? result.checks : []).slice(0, 3).forEach(check => {
      const item = document.createElement('li'), label = document.createElement('span'), state = document.createElement('b');
      item.dataset.state = state.textContent = ['Good', 'Fix', 'Missing'].includes(check.status) ? check.status : 'Fix';
      label.textContent = check.label; item.append(label, state); find('.news-checks').append(item);
    });
    const fixes = (Array.isArray(result.fixes) ? result.fixes : []).slice(0, 3);
    fixes.forEach(text => { const item = document.createElement('li'); item.textContent = text; find('.news-fixes ol').append(item); });
    find('.news-fixes').hidden = !fixes.length;
    dialog.scrollTop = 0;
    find('h2').focus();
  };

  const runCheck = async () => {
    const website = siteAddress(form.elements.website.value.trim()), type = form.elements.business_type, email = input.value.trim();
    form.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
    if (!website) return fail(form.elements.website, 'Please check your website address. It should look like yourbusiness.com.');
    if (!type.value) return fail(type, 'Please choose your type of business.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail(input, 'Please check your email address.');
    if (form.elements.company_fax.value) return dialog.close();
    button.disabled = true; button.textContent = 'Checking…'; status.textContent = 'Checking your website. This can take up to a minute.';
    try {
      let result;
      if (preview) {
        await new Promise(done => setTimeout(done, 1200));
        result = { score: 68, checks: [{ label: 'Booking button on first screen', status: 'Good' }, { label: 'Speed on a phone', status: 'Fix' }, { label: 'Prices easy to find', status: 'Missing' }],
          fixes: ['Add a “from” price beside each service.', 'Make your photos smaller so the page opens faster on a phone.', 'Add a phone number people can tap to call.'] };
      } else {
        const response = await fetch(checker, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout?.(60000),
          body: JSON.stringify({ website, business_type: type.value, email, page: location.pathname }) });
        if (!response.ok) throw new Error('refused');
        result = await response.json();
        if (result?.score == null && !result?.pending) throw new Error('no result');
        save({ joined: Date.now() });
      }
      showResult(result, website);
      if (!preview) window.oyeolaTrack?.('website_score', { page: location.pathname });
    } catch (error) {
      button.disabled = false; button.textContent = 'Get my free score';
      status.innerHTML = 'I couldn’t check that website. Please try again, or email <a href="mailto:hello@oyeolaonline.com">hello@oyeolaonline.com</a>.';
    }
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (scoring) return runCheck();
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
    link.type = 'button'; link.className = 'season-toggle'; link.textContent = scoring ? 'Free website checker' : 'Free booking checklist';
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
