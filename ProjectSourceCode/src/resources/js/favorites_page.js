/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Loads the saved musicians and renders them as cards with a Remove button (#122).
*/
(function () {
  const list = document.getElementById('favorites-list');
  const empty = document.getElementById('favorites-empty');
  const errorBox = document.getElementById('favorites-error');

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function card(m) {
    const col = el('div', 'col-12 col-md-6 col-lg-4');
    const box = el('div', 'card shadow-sm h-100');
    const body = el('div', 'card-body d-flex flex-column');
    const title = el('h2', 'h5 card-title');
    const link = el('a', 'text-decoration-none', m.stage_name || m.username);
    link.href = '/musicians/' + m.user_id;
    title.appendChild(link);
    body.appendChild(title);
    const bits = [m.genre, m.location].filter(Boolean).join(' · ');
    if (bits) body.appendChild(el('p', 'text-muted mb-1', bits));
    if (m.starting_price !== null && m.starting_price !== undefined) {
      body.appendChild(el('p', 'mb-2', 'From $' + Number(m.starting_price).toFixed(2)));
    }
    const remove = el('button', 'btn btn-outline-danger btn-sm mt-auto align-self-start', 'Remove');
    remove.type = 'button';
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        const res = await fetch('/api/favorites/' + m.user_id, { method: 'DELETE' });
        if (res.status === 401) { window.location.href = '/login'; return; }
        if (!res.ok) throw new Error('status ' + res.status);
        col.remove();
        if (!list.children.length) empty.hidden = false;
      } catch (error) {
        remove.disabled = false;
        errorBox.textContent = 'Could not remove that musician. Please try again.';
        errorBox.hidden = false;
      }
    });
    body.appendChild(remove);
    box.appendChild(body);
    col.appendChild(box);
    return col;
  }

  async function load() {
    try {
      const res = await fetch('/api/favorites');
      if (res.status === 401) { window.location.href = '/login'; return; }
      if (!res.ok) throw new Error('status ' + res.status);
      const items = await res.json();
      list.replaceChildren(...items.map(card));
      empty.hidden = items.length > 0;
    } catch (error) {
      errorBox.textContent = 'Could not load your favorites.';
      errorBox.hidden = false;
    }
  }
  load();
})();
