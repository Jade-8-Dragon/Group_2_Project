/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
  Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): added the genre/location/price/date filter bar, genre label and featured-song player to the Discover cards.
*/
document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('musician-search');
    const searchButton = document.getElementById('search-button');
    const musicianList = document.getElementById('musician-list');
    const filterForm = document.getElementById('filter-bar');
    const genreSelect = document.getElementById('filter-genre');
    const locationInput = document.getElementById('filter-location');
    const priceInput = document.getElementById('filter-max-price');
    const dateInput = document.getElementById('filter-date');
    const filterError = document.getElementById('filter-error');

    // Query string from the search box and the filter bar; blank fields are left out.
    function currentQuery() {
        const params = new URLSearchParams();
        const fields = {
            search: searchInput && searchInput.value.trim(),
            genre: genreSelect && genreSelect.value,
            location: locationInput && locationInput.value.trim(),
            maxPrice: priceInput && priceInput.value.trim(),
            date: dateInput && dateInput.value,
        };
        for (const [key, value] of Object.entries(fields)) {
            if (value) params.set(key, value);
        }
        return params.toString();
    }

    function featuredPlayer(song) {
        const wrap = document.createElement('div');
        wrap.className = 'featured-song';

        const label = document.createElement('small');
        label.textContent = 'Featured song · ' + song.provider;

        const frame = document.createElement('iframe');
        frame.title = 'Featured song player';
        frame.src = song.embedUrl;
        frame.loading = 'lazy';
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.allow = 'encrypted-media; fullscreen; picture-in-picture';
        if (song.provider === 'YouTube') {
            frame.style.aspectRatio = '16 / 9';
            frame.style.maxWidth = '320px';
        } else {
            frame.height = song.provider === 'Spotify' ? '80' : '120';
        }

        wrap.append(label, frame);
        return wrap;
    }

    async function loadMusicians() {
        filterError.hidden = true;
        try {
            const query = currentQuery();
            const response = await fetch('/api/musicians' + (query ? '?' + query : ''));

            if (response.status === 401) {
                window.location.href = '/login';
                return;
            }

            if (response.status === 400) {
                const data = await response.json().catch(() => ({}));
                filterError.textContent = data.error || 'Check your filters.';
                filterError.hidden = false;
                return;
            }

            if (!response.ok) {
                throw new Error('Could not load musicians.');
            }

            const musicians = await response.json();

            musicianList.replaceChildren();

            if (musicians.length === 0) {
                musicianList.textContent = 'No musicians found.';
                return;
            }

            musicians.forEach(musician => {
                const card = document.createElement('div');
                card.className = 'musician-card';

                const name = document.createElement('h3');
                name.textContent =
                    musician.stage_name || musician.username;

                const bio = document.createElement('p');
                bio.textContent = musician.bio || 'No bio available.';

                const location = document.createElement('p');
                location.textContent =
                    musician.location || 'Location not provided';

                const price = document.createElement('p');
                price.textContent = musician.starting_price != null
                    ? `Starting price: $${musician.starting_price}`
                    : 'Price not provided';

                const profileLink = document.createElement('a');
                profileLink.href = `/musicians/${musician.user_id}`;
                profileLink.textContent = 'View Profile';

                card.append(name);
                if (musician.genre) {
                    const genre = document.createElement('span');
                    genre.className = 'musician-genre';
                    genre.textContent = musician.genre;
                    card.append(genre);
                }
                card.append(bio, location, price);
                if (musician.featured_song) card.append(featuredPlayer(musician.featured_song));
                const linkRow = document.createElement('p');
                linkRow.append(profileLink);
                card.append(linkRow);
                musicianList.appendChild(card);
            });

        } catch (error) {
            console.error('Error loading musicians:', error);
            musicianList.textContent = 'Unable to load musicians.';
        }
    }

    async function loadGenres() {
        if (!genreSelect) return;
        try {
            const response = await fetch('/api/genres');
            if (!response.ok) return;
            for (const genre of await response.json()) {
                const option = document.createElement('option');
                option.value = genre;
                option.textContent = genre;
                genreSelect.append(option);
            }
        } catch (error) {
            console.error('Could not load genres:', error);
        }
    }

    if (searchButton && searchInput) {
        searchButton.addEventListener('click', loadMusicians);

        searchInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                loadMusicians();
            }
        });
    }

    if (filterForm) {
        filterForm.addEventListener('submit', event => {
            event.preventDefault();
            loadMusicians();
        });
        document.getElementById('filter-clear').addEventListener('click', () => {
            filterForm.reset();
            if (searchInput) searchInput.value = '';
            loadMusicians();
        });
    }

    if (musicianList) {
        loadGenres();
        loadMusicians();
    }
});
