const params = new URLSearchParams(window.location.search);
const form = document.getElementById('musician-profile-form');
const editing = form && params.get('mode') === 'edit';
const save = document.getElementById('profile-form-save');

function showError(message) {
  const error = document.getElementById('error');
  if (!error) return;
  error.textContent = message;
  error.classList.remove('d-none');
}

if (params.has('error')) showError(params.get('error'));

if (editing) {
  document.title = 'Reserve Music | Edit Musician Profile';
  document.getElementById('profile-form-title').textContent = 'Edit your musician profile';
  document.getElementById('profile-form-intro').textContent = 'Update the details customers see on your profile.';
  const cancel = document.getElementById('profile-form-cancel');
  cancel.href = '/profile';
  cancel.textContent = 'Cancel';
  save.textContent = 'Save changes';
  form.action = '/musician/setup?mode=edit';
}

async function loadJson(url) {
  const response = await fetch(url);
  if (response.status === 401) window.location.assign('/login');
  if (!response.ok) throw new Error('Could not load ' + url);
  return response.json();
}

async function loadForm() {
  try {
    const [genres, profile] = await Promise.all([
      loadJson('/api/genres'),
      editing ? loadJson('/api/profile') : null,
    ]);
    const select = form.elements.namedItem('genre');
    for (const genre of genres) select.add(new Option(genre, genre));

    if (editing) {
      if (profile?.user_type !== 'musician') throw new Error('No musician profile found');
      for (const field of ['stage_name', 'bio', 'location', 'starting_price', 'genre', 'avatar_url']) {
        form.elements.namedItem(field).value = profile[field] ?? '';
      }
    }
    save.disabled = false;
  } catch {
    showError(editing
      ? 'Could not load your profile details. Reload this page to try again.'
      : 'Could not load the setup form. Reload this page to try again.');
  }
}

if (form) loadForm();
