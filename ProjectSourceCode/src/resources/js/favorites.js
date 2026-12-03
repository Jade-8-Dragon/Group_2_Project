/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Adds a "Save" / "Saved" toggle button to someone else's musician profile (#122).
*/
(async function () {
  const match = location.pathname.match(/^\/musicians\/([1-9][0-9]*)\/?$/);
  const actions = document.getElementById('profile-actions');
  if (!match || !actions) return;
  const id = match[1];
  try {
    const meRes = await fetch('/api/me');
    if (!meRes.ok) return;
    const me = await meRes.json();
    if (String(me.user_id) === id) return;
    const favRes = await fetch('/api/favorites/' + id);
    if (!favRes.ok) return;
    let saved = (await favRes.json()).favorite;

    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'favorite-button';
    function render() {
      button.className = saved ? 'btn btn-danger' : 'btn btn-outline-danger';
      button.textContent = saved ? '♥ Saved' : '♡ Save';
      button.setAttribute('aria-pressed', String(saved));
    }
    render();
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const res = await fetch('/api/favorites/' + id, { method: saved ? 'DELETE' : 'PUT' });
        if (res.status === 401) { window.location.href = '/login'; return; }
        if (res.ok) saved = (await res.json()).favorite;
      } catch (error) {
        console.error('Could not update favorite', error);
      }
      button.disabled = false;
      render();
    });
    actions.appendChild(button);
  } catch (error) {
    console.error('Could not set up the favorite button', error);
  }
})();
