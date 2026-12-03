// Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
// Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
// Response (significant part): Create page script: posts availability to the API, shows errors inline, lists and deletes the musician's slots.
(function () {
    const form = document.getElementById('availability-form');
    if (!form) return;

    const formError = document.getElementById('form-error');
    const listError = document.getElementById('list-error');
    const list = document.getElementById('slot-list');
    const empty = document.getElementById('slot-empty');
    const postButton = document.getElementById('post-button');

    // Turn a fetch Response into JSON; send logged-out users to /login.
    async function api(url, options) {
        const res = await fetch(url, options);
        if (res.status === 401) {
            window.location.href = '/login';
            throw new Error('Not logged in');
        }
        const body = res.status === 204 ? null : await res.json().catch(() => null);
        return { ok: res.ok, status: res.status, body };
    }

    function formatDate(isoDate) {
        const [y, m, d] = isoDate.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString(undefined, {
            weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
        });
    }

    function formatTime(hhmm) {
        const [h, m] = hhmm.split(':').map(Number);
        return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }

    function renderSlots(slots) {
        list.replaceChildren();
        empty.hidden = slots.length > 0;
        for (const slot of slots) {
            const item = document.createElement('li');

            const text = document.createElement('span');
            const parts = [
                formatDate(slot.event_date),
                formatTime(slot.start_time) + ' to ' + formatTime(slot.end_time),
            ];
            if (slot.area) parts.push(slot.area);
            if (slot.price !== null && slot.price !== undefined) parts.push('$' + Number(slot.price).toFixed(2));
            text.textContent = parts.join(' | ');
            item.appendChild(text);

            const actions = document.createElement('span');
            if (slot.booked) {
                const badge = document.createElement('span');
                badge.className = 'slot-booked';
                badge.textContent = 'Booked';
                actions.appendChild(badge);
            } else {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'delete-slot';
                button.textContent = 'Delete';
                button.addEventListener('click', () => deleteSlot(slot, button));
                actions.appendChild(button);
            }
            item.appendChild(actions);
            list.appendChild(item);
        }
    }

    async function loadSlots() {
        listError.textContent = '';
        try {
            const res = await api('/api/availability/mine');
            if (!res.ok) throw new Error();
            renderSlots(res.body);
        } catch (error) {
            if (error.message !== 'Not logged in') listError.textContent = 'Could not load your availability.';
        }
    }

    async function deleteSlot(slot, button) {
        listError.textContent = '';
        button.disabled = true;
        try {
            const res = await api('/api/availability/' + encodeURIComponent(slot.availability_id), { method: 'DELETE' });
            if (!res.ok) {
                listError.textContent = (res.body && res.body.error) || 'Could not delete that slot.';
                button.disabled = false;
                return;
            }
            await loadSlots();
        } catch (error) {
            if (error.message !== 'Not logged in') listError.textContent = 'Could not delete that slot.';
            button.disabled = false;
        }
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        formError.className = 'form-error';
        formError.textContent = '';

        const payload = {
            event_date: document.getElementById('event-date').value,
            start_time: document.getElementById('start-time').value,
            end_time: document.getElementById('end-time').value,
            area: document.getElementById('area').value,
            price: document.getElementById('price').value,
        };

        postButton.disabled = true;
        try {
            const res = await api('/api/availability', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                formError.textContent = (res.body && res.body.error) || 'Could not post your availability.';
                return;
            }
            form.reset();
            formError.className = 'form-error form-success';
            formError.textContent = 'Availability posted.';
            await loadSlots();
        } catch (error) {
            if (error.message !== 'Not logged in') formError.textContent = 'Could not post your availability.';
        } finally {
            postButton.disabled = false;
        }
    });

    // Customers only see a note; musicians see the form and their list.
    async function init() {
        try {
            const res = await api('/api/me');
            if (res.body && res.body.user_type === 'musician') {
                document.getElementById('musician-area').hidden = false;
                await loadSlots();
            } else {
                document.getElementById('customer-note').hidden = false;
            }
        } catch (error) {
            // api() already redirected on 401
        }
    }

    init();
}());
