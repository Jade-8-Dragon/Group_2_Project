/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): My Bookings page: lists requests for customers and incoming requests for musicians with Accept / Decline / Cancel buttons and inline errors.
*/
(function () {
  const content = document.getElementById('bookings-content');
  const errorBox = document.getElementById('bookings-error');
  const BADGES = { pending: 'bg-warning text-dark', accepted: 'bg-success', declined: 'bg-secondary', cancelled: 'bg-secondary' };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.toggle('d-none', !message);
  }

  async function api(url, options) {
    const res = await fetch(url, options);
    if (res.status === 401) { window.location.href = '/login'; return undefined; }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Something went wrong.');
    return body;
  }

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  }

  async function changeStatus(booking, status, card) {
    showError('');
    card.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      await api('/api/bookings/' + booking.booking_id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
      });
      await load();
    } catch (err) {
      showError(err.message);
      card.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }

  // Actions the viewer may take. role is 'customer' or 'musician' (the side of the booking they are on).
  function actionsFor(booking, role, isPast) {
    if (isPast) return [];
    if (role === 'musician') {
      if (booking.status === 'pending') return [['accepted', 'Accept', 'btn-success'], ['declined', 'Decline', 'btn-outline-danger']];
      if (booking.status === 'accepted') return [['cancelled', 'Cancel', 'btn-outline-danger']];
    } else if (booking.status === 'pending' || booking.status === 'accepted') {
      return [['cancelled', 'Cancel', 'btn-outline-danger']];
    }
    return [];
  }

  function card(booking, role, isPast) {
    const wrap = el('div', 'card mb-2');
    const body = el('div', 'card-body d-flex flex-wrap justify-content-between align-items-start gap-2');
    const info = el('div');
    const who = role === 'customer' ? (booking.stage_name || booking.username) : booking.username;
    const title = el('div', 'fw-semibold', who + ' ');
    title.appendChild(el('span', 'badge ' + (BADGES[booking.status] || 'bg-secondary'), booking.status));
    info.appendChild(title);
    info.appendChild(el('div', 'text-muted small', formatDate(booking.event_date) + ', ' + booking.start_time + ' to ' + booking.end_time));
    if (booking.message) info.appendChild(el('div', 'mt-1', booking.message));
    body.appendChild(info);

    const buttons = el('div', 'd-flex gap-2');
    for (const [status, label, cls] of actionsFor(booking, role, isPast)) {
      const btn = el('button', 'btn btn-sm ' + cls, label);
      btn.type = 'button';
      btn.addEventListener('click', () => changeStatus(booking, status, wrap));
      buttons.appendChild(btn);
    }
    body.appendChild(buttons);
    wrap.appendChild(body);
    return wrap;
  }

  function section(title, bookings, role, isPast) {
    const box = el('div', 'mb-4');
    box.appendChild(el('h2', 'h5', title));
    if (!bookings.length) box.appendChild(el('p', 'text-muted small', 'Nothing here.'));
    bookings.forEach(b => box.appendChild(card(b, role, isPast)));
    return box;
  }

  function render(data, role) {
    const bookings = role === 'customer' ? data?.asCustomer : data?.asMusician;
    if (!Array.isArray(bookings)) throw new Error('Could not load your bookings.');

    content.replaceChildren();
    if (!bookings.length) {
      const empty = el('p', 'text-muted', 'You don’t have any saved bookings yet.');
      if (role === 'customer') {
        empty.appendChild(document.createTextNode(' Find a musician on '));
        const link = el('a', '', 'Discover');
        link.href = '/discover';
        empty.appendChild(link);
        empty.appendChild(document.createTextNode('.'));
      }
      content.appendChild(empty);
      return;
    }

    const now = today();
    const upcoming = bookings.filter(b => b.event_date >= now);
    const past = bookings.filter(b => b.event_date < now);
    if (role === 'customer') {
      content.appendChild(section('Upcoming', upcoming, 'customer', false));
      content.appendChild(section('Past', past, 'customer', true));
      return;
    }
    const pending = upcoming.filter(b => b.status === 'pending');
    const rest = upcoming.filter(b => b.status !== 'pending');
    content.appendChild(section('Pending', pending, 'musician', false));
    content.appendChild(section('Upcoming', rest, 'musician', false));
    content.appendChild(section('Past', past, 'musician', true));
  }

  let role = null;
  async function load() {
    try {
      if (!role) {
        const me = await api('/api/me');
        if (!me) return;
        role = me.user_type;
      }
      const data = await api('/api/bookings');
      if (data !== undefined) render(data, role);
    } catch (err) {
      document.getElementById('bookings-loading')?.remove();
      showError(err.message);
    }
  }

  load();
})();
