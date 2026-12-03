/*
Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
Response (significant part): Messages page: conversation list, open thread (polled every 10 s) and send box (#118).
*/
(function () {
  const convList = document.getElementById('conversation-list');
  const convEmpty = document.getElementById('conversation-empty');
  const threadTitle = document.getElementById('thread-title');
  const threadBox = document.getElementById('thread-messages');
  const threadPlaceholder = document.getElementById('thread-placeholder');
  const form = document.getElementById('send-form');
  const input = document.getElementById('send-body');
  const errorBox = document.getElementById('messages-error');
  let openId = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function showError(text) {
    errorBox.textContent = text || '';
    errorBox.hidden = !text;
  }
  async function api(url, options) {
    const res = await fetch(url, options);
    if (res.status === 401) { window.location.href = '/login'; throw new Error('Not logged in'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }
  function when(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  }

  async function loadConversations() {
    try {
      const items = await api('/api/messages');
      convList.replaceChildren(...items.map(c => {
        const button = el('button', 'list-group-item list-group-item-action' + (c.user_id === openId ? ' active' : ''));
        button.type = 'button';
        const top = el('div', 'd-flex justify-content-between');
        top.appendChild(el('strong', '', c.display_name));
        if (c.unread > 0) top.appendChild(el('span', 'badge bg-danger', String(c.unread)));
        button.appendChild(top);
        button.appendChild(el('div', 'small text-truncate', c.last_message));
        button.addEventListener('click', () => openThread(c.user_id));
        return button;
      }));
      convEmpty.hidden = items.length > 0 || openId !== null;
    } catch (error) {
      if (error.message !== 'Not logged in') showError(error.message);
    }
  }

  async function loadThread() {
    if (openId === null) return;
    const id = openId;
    try {
      const data = await api('/api/messages/' + id);
      if (id !== openId) return;
      threadTitle.textContent = data.with.display_name;
      const nearBottom = threadBox.scrollHeight - threadBox.scrollTop - threadBox.clientHeight < 60;
      threadBox.replaceChildren(...data.messages.map(m => {
        const row = el('div', 'd-flex mb-2 ' + (m.from_me ? 'justify-content-end' : 'justify-content-start'));
        const bubble = el('div', 'p-2 rounded ' + (m.from_me ? 'bg-primary text-white' : 'bg-light border'));
        bubble.style.maxWidth = '75%';
        bubble.style.whiteSpace = 'pre-wrap';
        bubble.style.overflowWrap = 'anywhere';
        bubble.appendChild(el('div', '', m.body));
        bubble.appendChild(el('div', 'small opacity-75', when(m.created_at)));
        row.appendChild(bubble);
        return row;
      }));
      if (!data.messages.length) threadBox.appendChild(el('p', 'text-muted', 'No messages yet. Say hello!'));
      if (nearBottom) threadBox.scrollTop = threadBox.scrollHeight;
      showError('');
    } catch (error) {
      if (error.message !== 'Not logged in') showError(error.message);
    }
  }

  async function openThread(id) {
    openId = id;
    threadPlaceholder.hidden = true;
    form.hidden = false;
    threadBox.scrollTop = 0;
    history.replaceState(null, '', '/messages?with=' + id);
    await loadThread();
    threadBox.scrollTop = threadBox.scrollHeight;
    loadConversations();
    input.focus();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const body = input.value.trim();
    if (!body || openId === null) return;
    form.querySelector('button').disabled = true;
    try {
      await api('/api/messages/' + openId, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      input.value = '';
      showError('');
      await loadThread();
      threadBox.scrollTop = threadBox.scrollHeight;
      loadConversations();
    } catch (error) {
      if (error.message !== 'Not logged in') showError(error.message);
    }
    form.querySelector('button').disabled = false;
  });

  loadConversations();
  const wanted = new URLSearchParams(location.search).get('with');
  if (wanted && /^[1-9][0-9]*$/.test(wanted)) openThread(Number(wanted));
  setInterval(() => { if (!document.hidden) { loadThread(); loadConversations(); } }, 10000);
})();
