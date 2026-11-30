/* ==========================================================================
   view-books.js  —  SEARCH / VIEW BOOKS
   --------------------------------------------------------------------------
   This is the "shop window" of the library. It can show the same records in
   two ways:
       • card view (default) - one card per book, with a cover thumbnail
       • list view           - a compact table
   Both views use the same filtered data, so the search box, the dropdowns and
   the price slider keep working when you switch between them.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    const user = Layout.init({
        page: 'view-books',
        title: 'Search Books',
        subtitle: 'Find any copy in the library'
    });
    if (!user) return;

    const isAdmin = user.Type === 'admin';
    const results = document.getElementById('results');

    /* ------------------------------------------------------------------
       STATE OF THE PAGE
       ------------------------------------------------------------------ */
    const state = {
        q: '',
        category: '',
        availability: '',
        maxPrice: 1200,
        sort: 'title',
        view: 'grid'
    };

    /* ------------------------------------------------------------------
       1. HELPERS
       ------------------------------------------------------------------ */
    function categoryOf(book) { return String(book.Sl_No).split('-')[0]; }
    function rupee(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }

    function debounce(fn, wait) {
        let t;
        return function () {
            const args = arguments, self = this;
            clearTimeout(t);
            t = setTimeout(function () { fn.apply(self, args); }, wait);
        };
    }

    /* ------------------------------------------------------------------
       2. FILTER + SORT
       ------------------------------------------------------------------ */
    function getResults() {
        const q = state.q.toLowerCase();

        let rows = DB.booksWithStatus().filter(function (b) {
            if (q) {
                const haystack = (b.B_Name + ' ' + b.A_Name + ' ' + b.Sl_No + ' ' + b.B_ID).toLowerCase();
                if (haystack.indexOf(q) === -1) return false;
            }
            if (state.category && categoryOf(b) !== state.category) return false;
            if (state.availability && b.Status !== state.availability) return false;
            if (Number(b.Price) > state.maxPrice) return false;
            return true;
        });

        rows.sort(function (a, b) {
            switch (state.sort) {
                case 'author': return String(a.A_Name).localeCompare(String(b.A_Name));
                case 'price-asc': return a.Price - b.Price;
                case 'price-desc': return b.Price - a.Price;
                case 'newest': return b.B_ID - a.B_ID;
                default: return String(a.B_Name).localeCompare(String(b.B_Name));
            }
        });

        return rows;
    }

    /* ------------------------------------------------------------------
       3. RENDER: CARD VIEW
       ------------------------------------------------------------------ */
    function renderCards(rows) {
        if (!rows.length) return emptyResults();

        return '<div class="book-grid">' + rows.map(function (b) {
            const canIssue = isAdmin && !b.Issued;
            return '<article class="book-card anim-up">' +
                '<span class="status-flag">' + Layout.statusBadge(b) + '</span>' +
                Layout.thumb(b) +
                '<h5>' + Layout.escape(b.B_Name) + '</h5>' +
                '<p class="author">' + Layout.escape(b.A_Name) + '</p>' +
                '<p class="price-tag">' + rupee(b.Price) + '</p>' +
                '<p class="row-sub mb-0"><code>' + Layout.escape(b.Sl_No) + '</code></p>' +
                '<div class="card-actions">' +
                '<button class="act act-view" data-detail="' + b.B_ID + '" title="Details"><i class="bi bi-eye"></i></button>' +
                (canIssue
                    ? '<a class="act act-issue" href="issue-book.html?book=' + b.B_ID + '" title="Issue"><i class="bi bi-journal-plus"></i></a>'
                    : '') +
                (b.Issued
                    ? '<a class="act act-ret" href="return-book.html" title="Return desk"><i class="bi bi-arrow-return-left"></i></a>'
                    : '') +
                (isAdmin ? '<a class="act act-edit" href="edit-book.html?id=' + b.B_ID + '" title="Edit"><i class="bi bi-pencil"></i></a>' : '') +
                '</div>' +
                '</article>';
        }).join('') + '</div>';
    }

    /* ------------------------------------------------------------------
       4. RENDER: LIST VIEW
       ------------------------------------------------------------------ */
    function renderList(rows) {
        if (!rows.length) return emptyResults();

        return '<div class="card table-card">' +
            '<div class="table-responsive"><table class="table table-hover align-middle">' +
            '<thead><tr>' +
            '<th>Book</th><th>Author</th><th>Serial</th><th class="text-end">Price</th>' +
            '<th>Status</th><th class="text-end">Actions</th>' +
            '</tr></thead><tbody>' +
            rows.map(function (b) {
                return '<tr>' +
                    '<td><div class="book-cell">' + Layout.thumb(b) +
                    '<div><span class="row-title">' + Layout.escape(b.B_Name) + '</span>' +
                    '<span class="row-sub">ID #' + b.B_ID + '</span></div></div></td>' +
                    '<td>' + Layout.escape(b.A_Name) + '</td>' +
                    '<td><code style="font-size:.78rem">' + Layout.escape(b.Sl_No) + '</code></td>' +
                    '<td class="text-end"><strong style="color:var(--navy-600)">' + rupee(b.Price) + '</strong></td>' +
                    '<td>' + Layout.statusBadge(b) +
                    (b.IssuedTo ? '<div class="row-sub mt-1">' + Layout.escape(b.IssuedTo.Code) + '</div>' : '') + '</td>' +
                    '<td><div class="actions">' +
                    '<button class="act act-view" data-detail="' + b.B_ID + '" title="Details"><i class="bi bi-eye"></i></button>' +
                    (isAdmin && !b.Issued
                        ? '<a class="act act-issue" href="issue-book.html?book=' + b.B_ID + '" title="Issue"><i class="bi bi-journal-plus"></i></a>' : '') +
                    (isAdmin ? '<a class="act act-edit" href="edit-book.html?id=' + b.B_ID + '" title="Edit"><i class="bi bi-pencil"></i></a>' : '') +
                    '</div></td>' +
                    '</tr>';
            }).join('') +
            '</tbody></table></div></div>';
    }

    function emptyResults() {
        return '<div class="card"><div class="card-body">' +
            Layout.emptyState(
                'bi-search',
                'No books found',
                'Nothing matches this search. Try a shorter keyword, a different category or reset the filters.',
                '<button class="btn btn-primary" id="emptyReset"><i class="bi bi-arrow-counterclockwise"></i> Reset search</button>'
            ) + '</div></div>';
    }

    /* ------------------------------------------------------------------
       5. DRAW EVERYTHING
       ------------------------------------------------------------------ */
    function draw() {
        const rows = getResults();

        /* result count line */
        const avail = rows.filter(function (b) { return !b.Issued; }).length;
        document.getElementById('resultCount').innerHTML =
            '<strong>' + rows.length + '</strong> book(s) found · <span class="text-green">' + avail +
            '</span> available · <span class="text-muted-2">' + (rows.length - avail) + ' issued</span>';

        results.innerHTML = state.view === 'grid' ? renderCards(rows) : renderList(rows);
    }

    /* ------------------------------------------------------------------
       6. THE DETAIL MODAL
       ------------------------------------------------------------------ */
    let modal;

    function openDetail(bookId) {
        const b = DB.booksWithStatus().filter(function (x) { return x.B_ID === bookId; })[0];
        if (!b) return;

        document.getElementById('mThumb').innerHTML = Layout.thumb(b);
        document.getElementById('bookModalTitle').textContent = b.B_Name;
        document.getElementById('mSub').textContent = 'by ' + b.A_Name + ' · serial ' + b.Sl_No;

        const history = DB.byId('book_issue', 'B_ID', b.B_ID);
        const timesIssued = history.length;
        const open = DB.openIssue(b.B_ID);

        document.getElementById('mBody').innerHTML =
            '<div class="summary-box mb-3">' +
            row('Book ID', '#' + b.B_ID) +
            row('Category', categoryOf(b)) +
            row('Price', rupee(b.Price)) +
            row('Availability', Layout.statusBadge(b)) +
            row('Times issued', timesIssued + ' time(s)') +
            '</div>' +

            (open
                ? (function () {
                    const who = DB.member(open.M_ID);
                    const late = DB.overdueDays(open);
                    return '<h5 class="form-section-title"><i class="bi bi-person-check"></i> Currently with</h5>' +
                        '<div class="summary-box mb-3">' +
                        row('Member', Layout.escape(who ? who.Name : '—')) +
                        row('Code', Layout.escape(who ? who.Code : '—')) +
                        row('Issued on', DB.prettyDate(open.Issue_On)) +
                        row('Due on', DB.prettyDate(open.Due_On)) +
                        row('Status', late ? '<span class="text-red">' + late + ' day(s) overdue</span>' : 'On time') +
                        '</div>';
                })()
                : '<div class="alert-strip alert-good mb-3"><i class="bi bi-check-circle-fill"></i>' +
                '<span>Available on the shelf right now.</span></div>');

        /* footer buttons depend on the role and the status */
        const editBtn = document.getElementById('mEdit');
        const issueBtn = document.getElementById('mIssue');

        if (isAdmin) {
            editBtn.classList.remove('d-none');
            editBtn.href = 'edit-book.html?id=' + b.B_ID;
        } else {
            editBtn.classList.add('d-none');
        }

        if (isAdmin && !b.Issued) {
            issueBtn.classList.remove('d-none');
            issueBtn.href = 'issue-book.html?book=' + b.B_ID;
            issueBtn.innerHTML = '<i class="bi bi-journal-plus"></i> Issue this book';
        } else if (b.Issued) {
            issueBtn.classList.remove('d-none');
            issueBtn.href = 'return-book.html';
            issueBtn.innerHTML = '<i class="bi bi-arrow-return-left"></i> Take return';
        } else {
            issueBtn.classList.add('d-none');
        }

        if (!modal) modal = new bootstrap.Modal(document.getElementById('bookModal'));
        modal.show();
    }

    function row(label, valueHtml) {
        return '<div class="line"><span>' + label + '</span><span>' + valueHtml + '</span></div>';
    }

    /* click on any "eye" button (works in both views) */
    document.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-detail]');
        if (btn) openDetail(Number(btn.dataset.detail));

        const reset = e.target.closest('#emptyReset');
        if (reset) resetAll();
    });

    /* ------------------------------------------------------------------
       7. FILTER CONTROLS
       ------------------------------------------------------------------ */
    (function fillCategorySelect() {
        const cats = Array.from(new Set(DB.all('books').map(categoryOf))).sort();
        const sel = document.getElementById('fCategory');
        cats.forEach(function (c) {
            const o = document.createElement('option');
            o.value = c;
            o.textContent = c;
            sel.appendChild(o);
        });
    })();

    /* prefill from the topbar search (?q=1984) */
    const fromTop = new URLSearchParams(window.location.search).get('q');
    if (fromTop) {
        state.q = fromTop;
        document.getElementById('q').value = fromTop;
    }

    document.getElementById('q').addEventListener('input', debounce(function () {
        state.q = this.value.trim();
        draw();
    }, 200));

    document.getElementById('fCategory').addEventListener('change', function () {
        state.category = this.value; draw();
    });
    document.getElementById('fAvailability').addEventListener('change', function () {
        state.availability = this.value; draw();
    });
    document.getElementById('fSort').addEventListener('change', function () {
        state.sort = this.value; draw();
    });
    document.getElementById('fPriceMax').addEventListener('input', function () {
        state.maxPrice = Number(this.value);
        document.getElementById('priceText').textContent = '₹' + this.value;
        draw();
    });

    /* view toggle */
    document.getElementById('viewToggle').addEventListener('click', function (e) {
        const btn = e.target.closest('button[data-view]');
        if (!btn) return;
        this.querySelectorAll('button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        state.view = btn.dataset.view;
        draw();
    });

    function resetAll() {
        state.q = '';
        state.category = '';
        state.availability = '';
        state.maxPrice = 1200;
        state.sort = 'title';

        document.getElementById('q').value = '';
        document.getElementById('fCategory').value = '';
        document.getElementById('fAvailability').value = '';
        document.getElementById('fPriceMax').value = 1200;
        document.getElementById('priceText').textContent = '₹1200';
        document.getElementById('fSort').value = 'title';

        draw();
        Layout.toast('info', 'Filters cleared', 'Showing the whole library again.');
    }

    document.getElementById('btnReset').addEventListener('click', resetAll);

    /* hide admin-only buttons for students / faculty */
    if (!isAdmin) document.getElementById('adminActions').classList.add('d-none');

    /* ------------------------------------------------------------------
       8. START
       ------------------------------------------------------------------ */
    draw();

});
