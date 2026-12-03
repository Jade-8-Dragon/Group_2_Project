/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
  Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): shows a musician's reviews (average, stars, Verified booking badge) on every
  musician profile and a "Write a review" form for customers with a past, accepted, unreviewed booking.
*/
(function () {
    const card = document.getElementById('profile-reviews');
    const box = document.getElementById('reviews');
    if (!card || !box) return;

    function stars(n) { return '★'.repeat(n) + '☆'.repeat(5 - n); }
    function el(tag, className, text) {
        const e = document.createElement(tag);
        if (className) e.className = className;
        if (text !== undefined) e.textContent = text;
        return e;
    }

    async function getMusicianId() {
        const m = window.location.pathname.match(/^\/musicians\/([0-9]+)\/?$/i);
        if (m) return m[1];
        const res = await fetch('/api/me');
        if (res.status === 401) { window.location.href = '/login'; return null; }
        if (!res.ok) return null;
        const me = await res.json();
        return String(me.user_id);
    }

    function renderReviews(data) {
        box.textContent = '';
        if (data.count === 0) { box.textContent = 'No reviews yet.'; return; }
        const summary = el('p', 'mb-3');
        summary.append(el('span', 'text-warning fs-5', stars(Math.round(data.average))),
            el('strong', 'ms-2', data.average.toFixed(1)),
            el('span', 'text-muted ms-2', '(' + data.count + (data.count === 1 ? ' review)' : ' reviews)')));
        box.appendChild(summary);
        data.reviews.forEach(r => {
            const item = el('div', 'border rounded p-3 mb-2');
            const head = el('div', 'd-flex flex-wrap align-items-center gap-2');
            head.append(el('span', 'text-warning', stars(r.rating)), el('strong', '', r.customer_name),
                el('small', 'text-muted', r.created_at));
            if (r.verified) head.appendChild(el('span', 'badge bg-success', 'Verified booking'));
            item.appendChild(head);
            if (r.comment) item.appendChild(el('p', 'mb-0 mt-2', r.comment));
            box.appendChild(item);
        });
    }

    async function loadList(id) {
        try {
            const res = await fetch('/api/musicians/' + id + '/reviews');
            if (res.status === 401) { window.location.href = '/login'; return; }
            if (!res.ok) { box.textContent = 'Could not load reviews.'; return; }
            renderReviews(await res.json());
        } catch (err) {
            console.error('Could not load reviews', err);
            box.textContent = 'Could not load reviews.';
        }
    }

    function buildForm(id, eligible) {
        const form = el('form', 'border-top pt-3 mt-3');
        form.id = 'review-form';
        form.appendChild(el('h3', 'h6', 'Write a review'));

        let bookingField;
        if (eligible.length > 1) {
            bookingField = document.createElement('select');
            bookingField.className = 'form-select mb-2';
            bookingField.setAttribute('aria-label', 'Booking');
            eligible.forEach(b => {
                const o = document.createElement('option');
                o.value = b.booking_id;
                o.textContent = 'Event on ' + b.event_date;
                bookingField.appendChild(o);
            });
            form.appendChild(bookingField);
        } else {
            form.appendChild(el('p', 'text-muted small mb-2', 'For your event on ' + eligible[0].event_date));
        }

        const rating = document.createElement('select');
        rating.className = 'form-select mb-2';
        rating.setAttribute('aria-label', 'Rating');
        for (let n = 5; n >= 1; n--) {
            const o = document.createElement('option');
            o.value = n;
            o.textContent = stars(n) + ' (' + n + ')';
            rating.appendChild(o);
        }
        const comment = document.createElement('textarea');
        comment.className = 'form-control mb-2';
        comment.rows = 3;
        comment.maxLength = 1000;
        comment.placeholder = 'How was the performance? (optional)';
        comment.setAttribute('aria-label', 'Comment');
        const msg = el('div', 'text-danger small mb-2');
        msg.setAttribute('role', 'alert');
        const submit = el('button', 'btn btn-primary', 'Submit');
        submit.type = 'submit';
        form.append(rating, comment, msg, submit);

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            msg.textContent = '';
            submit.disabled = true;
            try {
                const res = await fetch('/api/reviews', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        booking_id: Number(bookingField ? bookingField.value : eligible[0].booking_id),
                        rating: Number(rating.value),
                        comment: comment.value,
                    }),
                });
                if (res.status === 401) { window.location.href = '/login'; return; }
                if (!res.ok) {
                    const body = await res.json().catch(() => ({}));
                    msg.textContent = body.error || 'Could not save your review.';
                    return;
                }
                await init(id);
            } catch (err) {
                console.error('Could not save review', err);
                msg.textContent = 'Could not save your review.';
            } finally {
                submit.disabled = false;
            }
        });
        return form;
    }

    async function init(id) {
        await loadList(id);
        const old = document.getElementById('review-form');
        if (old) old.remove();
        try {
            const res = await fetch('/api/reviews/eligible?musician_id=' + id);
            if (!res.ok) return;
            const eligible = await res.json();
            if (eligible.length > 0) card.querySelector('.card-body').appendChild(buildForm(id, eligible));
        } catch (err) {
            console.error('Could not check review eligibility', err);
        }
    }

    document.addEventListener('DOMContentLoaded', async () => {
        const id = await getMusicianId();
        if (!id) return;
        card.hidden = false;
        init(id);
    });
})();
