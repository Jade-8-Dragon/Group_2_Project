const message = new URLSearchParams(window.location.search).get('error');
if (message) {
  const box = document.getElementById('error');
  box.textContent = message;   // textContent, so the message can't inject HTML
  box.classList.remove('d-none');
}

// Fill the genre list from the server so it matches what the server accepts.
(async () => {
  const select = document.getElementById('genre');
  if (!select) return;
  try {
    const res = await fetch('/api/genres');
    if (!res.ok) return;
    for (const genre of await res.json()) {
      const option = document.createElement('option');
      option.value = genre;
      option.textContent = genre;
      select.append(option);
    }
  } catch (err) {
    console.error('Could not load genres', err);
  }
})();
