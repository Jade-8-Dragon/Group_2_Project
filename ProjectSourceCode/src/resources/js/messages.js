/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Adds a "Message" button to someone else's musician profile for customers (#98).
*/
(async function () {
  const match = location.pathname.match(/^\/musicians\/([1-9][0-9]*)\/?$/);
  const actions = document.getElementById('profile-actions');
  if (!match || !actions) return;
  try {
    const res = await fetch('/api/me');
    if (!res.ok) return;
    const me = await res.json();
    if (me.user_type !== 'customer' || String(me.user_id) === match[1]) return;
    const link = document.createElement('a');
    link.className = 'btn btn-outline-dark';
    link.id = 'message-button';
    link.href = '/messages?with=' + match[1];
    link.textContent = 'Message';
    actions.appendChild(link);
  } catch (error) {
    console.error('Could not add the message button', error);
  }
})();
