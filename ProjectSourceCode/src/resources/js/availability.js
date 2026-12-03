// Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
// Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
// Response (significant part): Renders a musician's upcoming availability, grouped by month, into #availability-section on the profile page.
//
// DOM contract for other scripts (bookings.js): every slot is an element with class
// "availability-slot", data-availability-id, and an empty .slot-actions div. After each render we
// dispatch document 'availability:rendered' with detail { musicianId, ownProfile, slots }.
(function () {
    const section = document.getElementById('availability-section');
    if (!section) return;

    function parseDate(isoDate) {
        const [y, m, d] = isoDate.split('-').map(Number);
        return new Date(y, m - 1, d);
    }

    function formatTime(hhmm) {
        const [h, m] = hhmm.split(':').map(Number);
        return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function slotElement(slot) {
        const row = el('div', 'availability-slot d-flex flex-wrap align-items-center gap-2 py-2 border-bottom');
        row.dataset.availabilityId = String(slot.availability_id);

        const when = el('div', 'fw-semibold', parseDate(slot.event_date).toLocaleDateString(undefined, {
            weekday: 'short', month: 'short', day: 'numeric',
        }));
        when.style.minWidth = '8rem';
        row.appendChild(when);

        row.appendChild(el('div', '', formatTime(slot.start_time) + ' to ' + formatTime(slot.end_time)));
        if (slot.area) row.appendChild(el('div', 'text-muted', slot.area));
        if (slot.price !== null && slot.price !== undefined) {
            row.appendChild(el('div', '', '$' + Number(slot.price).toFixed(2)));
        }
        if (slot.booked) row.appendChild(el('span', 'badge text-bg-success', 'Booked'));

        const actions = el('div', 'slot-actions ms-auto');
        row.appendChild(actions);
        return row;
    }

    function render(slots) {
        section.replaceChildren();
        const card = el('div', 'card shadow-sm');
        const body = el('div', 'card-body p-4');
        body.appendChild(el('h2', 'h5', 'Availability'));

        if (slots.length === 0) {
            body.appendChild(el('p', 'text-muted mb-0', 'No upcoming availability.'));
        } else {
            let currentMonth = null;
            let group = null;
            for (const slot of slots) {
                const month = slot.event_date.slice(0, 7);
                if (month !== currentMonth) {
                    currentMonth = month;
                    const heading = parseDate(slot.event_date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
                    body.appendChild(el('h3', 'h6 text-uppercase text-muted mt-3', heading));
                    group = el('div', 'availability-month');
                    body.appendChild(group);
                }
                group.appendChild(slotElement(slot));
            }
        }
        card.appendChild(body);
        section.appendChild(card);
    }

    function showError(message) {
        section.replaceChildren();
        const card = el('div', 'card shadow-sm');
        const body = el('div', 'card-body p-4');
        body.appendChild(el('h2', 'h5', 'Availability'));
        body.appendChild(el('p', 'text-danger mb-0', message));
        card.appendChild(body);
        section.appendChild(card);
    }

    async function getJson(url) {
        const res = await fetch(url);
        if (res.status === 401) {
            window.location.href = '/login';
            throw new Error('Not logged in');
        }
        if (!res.ok) throw new Error('Request failed');
        return res.json();
    }

    async function init() {
        try {
            const me = await getJson('/api/me');
            const match = /^\/musicians\/(\d+)\/?$/.exec(window.location.pathname);
            const ownProfile = !match || Number(match[1]) === me.user_id;
            const musicianId = match ? Number(match[1]) : me.user_id;

            const slots = await getJson('/api/musicians/' + musicianId + '/availability');
            render(slots);
            document.dispatchEvent(new CustomEvent('availability:rendered', {
                detail: { musicianId, ownProfile, slots },
            }));
        } catch (error) {
            if (error.message !== 'Not logged in') showError('Could not load availability.');
        }
    }

    init();
}());
