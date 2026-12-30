(() => {
  const forms = [...document.querySelectorAll('[data-lead-form]')];
  if (!forms.length) return;

  const fallbackEmail = '';
  const pageParams = new URLSearchParams(location.search);
  const contextFields = ['demo','result','source','service','project','request','utm_source','utm_medium','utm_campaign'];
  const serviceLabels = {'klaviyo':'Klaviyo Email Marketing','social-media-management':'Social Media Management','social-post-design':'Social Media Post Design','virtual-assistance':'Virtual Assistance','content-video':'Content & Video','digital-planners':'Digital Planner Design','automation':'Standalone Automation'};
  forms.forEach(form => {
    const context = form.querySelector('[data-enquiry-context]');
    const serviceKey = pageParams.get('service');
    const service = Object.hasOwn(serviceLabels,serviceKey) ? serviceLabels[serviceKey] : null;
    const project = pageParams.get('project');
    if (context && service && pageParams.get('source') === 'additional-service') {
      context.textContent = (pageParams.get('request') === 'portfolio' ? 'Portfolio request: ' : 'Selected service: ') + service + '.';
      context.hidden = false;
      const select = form.querySelector('[name="service_type"]');
      if (select && !select.value) {
        const options = [...select.options];
        if (options.some(option => option.value === service)) select.value = service;
        else if (options.some(option => option.value === 'Additional partner-led service')) select.value = 'Additional partner-led service';
      }
    } else if (context && project && pageParams.get('source') === 'case-study') {
      context.textContent = 'Project inspiration: ' + project.slice(0,120) + '.';
      context.hidden = false;
    }
    if (context && project && pageParams.get('source') === 'booking-package') {
      context.textContent = 'Interested in: ' + project.slice(0,120) + '.';
      context.hidden = false;
      const select = form.querySelector('[name="service_type"]');
      if (select && !select.value && [...select.options].some(option => option.value === 'Leads, bookings or conversion')) select.value = 'Leads, bookings or conversion';
    }
    const demo = pageParams.get('demo');
    if (demo) {
      const note = document.createElement('div');
      note.className = 'status success';
      note.textContent = `Demo context attached: ${demo}. You do not need to explain that part again.`;
      form.prepend(note);
    }
  });

  const deliverByFormSubmit = async (data) => {
    if (!fallbackEmail) throw new Error('Enquiry email fallback is not configured.');
    const response = await fetch(`https://formsubmit.co/ajax/${fallbackEmail}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        _subject: `SAY MARVEL ${data.type || 'project'} enquiry from ${data.name || data.email}`,
        _template: 'table',
        _captcha: 'false',
        _replyto: data.email || '',
        _url: location.href,
        ...data
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || ![true, 'true'].includes(result.success)) {
      throw new Error(result.message || 'The email delivery fallback could not send your enquiry.');
    }
    return result;
  };

  const submitLead = async (form) => {
    const status = form.querySelector('[data-form-status]');
    const button = form.querySelector('[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    data.source_page = location.pathname;
    contextFields.forEach(key => {
      const value = pageParams.get(key);
      if (value) data[key] = value;
    });
    if (button) button.disabled = true;
    if (status) { status.textContent = 'Sending…'; status.className = 'form-status'; }

    try {
      let saved = false;
      let rejected = false;
      let notification = null;

      try {
        const response = await fetch('/api/lead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        const result = await response.json().catch(() => ({}));
        saved = response.ok && result.ok === true;
        notification = result.notification;
        rejected = [400, 413, 429, 500, 502, 503].includes(response.status);
        if (rejected) { if (status) { status.textContent = result.error || 'Please review your enquiry and try again.'; status.className = 'form-status error'; } return; }
      } catch (_) {
        saved = false;
      }

      if (!saved) {
        await deliverByFormSubmit(data);
      }

      if (status) {
        status.textContent = notification === 'unconfirmed' ? 'Your enquiry was saved. Email notification could not be confirmed; please try again later if you do not hear from us.' : (form.dataset.success || 'Thanks — your details were received.');
        status.className = 'form-status success';
      }
      form.querySelectorAll('[data-unlock]').forEach(el => el.hidden = false);
      form.dispatchEvent(new CustomEvent('say-marvel:lead-saved', { bubbles: true, detail: data }));
      if (form.dataset.reset !== 'false') form.reset();
    } catch (error) {
      const subject = encodeURIComponent(`SAY MARVEL project enquiry from ${data.name || data.email || 'website visitor'}`);
      const body = encodeURIComponent([
        `Name: ${data.name || ''}`,
        `Email: ${data.email || ''}`,
        `Service: ${data.service_type || ''}`,
        `URL: ${data.business_url || ''}`,
        `Timeline: ${data.timeline || ''}`,
        `Budget: ${data.budget || ''}`,
        `Project: ${data.project || ''}`,
        `Selected service: ${data.service || ''}`,
        `Request: ${data.request || ''}`,
        '',
        'What is happening now?',
        data.problem || '',
        '',
        'Desired result:',
        data.desired_result || ''
      ].join('\n'));
      if (status) {
        status.textContent = 'Automatic enquiry delivery is not configured yet. Please try again later.';
        status.className = 'form-status error';
      }
    } finally {
      if (button) button.disabled = false;
    }
  };

  forms.forEach(form => form.addEventListener('submit', event => {
    event.preventDefault();
    submitLead(form);
  }));
})();
