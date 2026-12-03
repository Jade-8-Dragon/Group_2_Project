/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Adds a "Request booking" button and inline message form to each open availability slot on a musician's profile, for logged-in customers.
*/
(function () {
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  let viewerPromise = null;
  function viewer() {
    viewerPromise ??= fetch('/api/me').then(r => (r.ok ? r.json() : null)).catch(() => null);
    return viewerPromise;
  }

  function openForm(slotEl, actions, button) {
    const availabilityId = Number(slotEl.dataset.availabilityId);
    const form = el('div', 'mt-2');
    const message = el('textarea', 'form-control form-control-sm mb-2');
    message.rows = 2;
    message.maxLength = 1000;
    message.placeholder = 'Optional message to the musician';
    const send = el('button', 'btn btn-sm btn-primary me-2', 'Send');
    send.type = 'button';
    const cancel = el('button', 'btn btn-sm btn-outline-secondary', 'Cancel');
    cancel.type = 'button';
    const error = el('div', 'text-danger small mt-1');
    error.setAttribute('role', 'alert');
    form.append(message, send, cancel, error);
    actions.appendChild(form);
    button.classList.add('d-none');
    message.focus();

    cancel.addEventListener('click', () => { form.remove(); button.classList.remove('d-none'); });
    send.addEventListener('click', async () => {
      error.textContent = '';
      send.disabled = true;
      try {
        const res = await fetch('/api/bookings', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ availability_id: availabilityId, message: message.value })
        });
        if (res.status === 401) { window.location.href = '/login'; return; }
        const body = await res.json().catch(() => ({}));
        if (!res.ok) { error.textContent = body.error || 'Could not send your request.'; send.disabled = false; return; }
        actions.replaceChildren();
        const done = el('span', 'text-success small', 'Request sent. ');
        const link = el('a', 'small', 'See My Bookings');
        link.href = '/bookings';
        actions.append(done, link);
      } catch (err) {
        error.textContent = 'Could not send your request.';
        send.disabled = false;
      }
    });
  }

  document.addEventListener('availability:rendered', async event => {
    const detail = event.detail || {};
    if (detail.ownProfile) return;
    const me = await viewer();
    if (!me || me.user_type !== 'customer') return;
    const open = new Set((detail.slots || []).filter(s => s.booked === false).map(s => String(s.availability_id)));
    document.querySelectorAll('#availability-section .availability-slot').forEach(slotEl => {
      if (!open.has(slotEl.dataset.availabilityId)) return;
      const actions = slotEl.querySelector('.slot-actions');
      if (!actions || actions.querySelector('[data-request-booking]')) return;
      const button = el('button', 'btn btn-sm btn-primary', 'Request booking');
      button.type = 'button';
      button.dataset.requestBooking = '1';
      button.addEventListener('click', () => openForm(slotEl, actions, button));
      actions.appendChild(button);
    });
  });
})();
