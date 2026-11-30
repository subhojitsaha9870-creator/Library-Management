/* ==========================================================================
   issue-book.js  —  ISSUE A BOOK TO A MEMBER
   --------------------------------------------------------------------------
   The circulation desk works in three steps, shown by the stepper at the top:

        Step 1   pick a member   (MEMBERSHIP + STUDENT/FACULTY/ADMIN)
        Step 2   pick an available copy  (BOOK)
        Step 3   confirm and save a new BOOK_ISSUE row

   RULES CHECKED BEFORE SAVING
        • the member must exist
        • the member must not be over their borrowing limit
            (student 3, faculty 6, admin 10 books at a time)
        • the chosen copy must still be on the shelf
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    Layout.init({
        page: 'issue-book',
        title: 'Issue Book',
        subtitle: 'Circulation desk · BOOK_ISSUE table',
        roles: ['admin']
    });

    /* ------------------------------------------------------------------
       STATE: what has the librarian chosen so far
       ------------------------------------------------------------------ */
    const state = {
        member: null,          // the full member object
        book: null,            // the full book object (with Status)
        memberQuery: '',
        memberType: '',
        bookQuery: '',
        bookCategory: ''
    };

    /* ------------------------------------------------------------------
       1. HELPERS
       ------------------------------------------------------------------ */
    function categoryOf(book) { return String(book.Sl_No).split('-')[0]; }
    function rupee(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }

    function line(label, valueHtml) {
        return '<div class="line"><span>' + label + '</span><span>' + valueHtml + '</span></div>';
    }

    function goToStep(n) {
        document.querySelectorAll('#stepper .step').forEach(function (s) {
            const num = Number(s.dataset.step);
            s.classList.toggle('current', num === n);
            s.classList.toggle('done', num < n);
        });

        document.getElementById('panelMember').classList.toggle('d-none', n > 1);
        document.getElementById('panelBook').classList.toggle('d-none', n > 2);
        document.getElementById('panelConfirm').classList.toggle('d-none', n < 3);

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /* ------------------------------------------------------------------
       2. STEP 1 — THE MEMBER LIST
       ------------------------------------------------------------------ */
    function renderMembers() {
        const q = state.memberQuery.toLowerCase();
        const rows = DB.allMembers().filter(function (m) {
            if (state.memberType && m.Type !== state.memberType) return false;
            if (!q) return true;
            return (m.Name + ' ' + m.Code + ' ' + m.Ph_No + ' ' + m.Email).toLowerCase().indexOf(q) > -1;
        });

        document.getElementById('memberCount').textContent = rows.length + ' member(s)';

        if (!rows.length) {
            document.getElementById('memberList').innerHTML =
                Layout.emptyState('bi-person-x', 'No member found', 'Try another name, code or phone number.');
            return;
        }

        document.getElementById('memberList').innerHTML = rows.map(function (m) {
            const active = DB.activeCountFor(m.M_ID);
            const limit = DB.limitFor(m.Type);
            const full = active >= limit;
            const late = DB.byId('book_issue', 'M_ID', m.M_ID)
                .filter(function (r) { return !r.B_Return && DB.overdueDays(r) > 0; }).length;

            return '<div class="picker-item' + (full ? ' disabled' : '') +
                (state.member && state.member.M_ID === m.M_ID ? ' selected' : '') +
                '" data-member="' + m.M_ID + '">' +
                '<span class="avatar avatar-sm">' + Auth.initials(m.Name) + '</span>' +
                '<span class="pi-main">' +
                    '<strong>' + Layout.escape(m.Name) + '</strong>' +
                    '<span>' + Layout.escape(m.Code) + ' · ' + Layout.escape(m.Ph_No) + '</span>' +
                '</span>' +
                (late ? '<span class="badge badge-soft-danger">' + late + ' overdue</span>' : '') +
                '<span class="badge ' + (full ? 'badge-soft-danger' : 'badge-soft-neutral') + '">' +
                    active + '/' + limit + '</span>' +
                '<span class="role-tag ' + Layout.roleTagClass(m.Type) + '">' + m.Type + '</span>' +
                '<i class="bi bi-check-circle-fill pi-check"></i>' +
                '</div>';
        }).join('');
    }

    /* clicking a member */
    document.getElementById('memberList').addEventListener('click', function (e) {
        const item = e.target.closest('[data-member]');
        if (!item) return;

        const m = DB.member(Number(item.dataset.member));
        if (!m) return;

        const active = DB.activeCountFor(m.M_ID);
        const limit = DB.limitFor(m.Type);

        if (active >= limit) {
            Layout.toast('warn', 'Borrowing limit reached',
                m.Name + ' already holds ' + active + ' book(s). The ' + m.Type + ' limit is ' + limit + '.');
            return;
        }

        state.member = m;
        renderMembers();
        updateMemberHint();
        drawSlip();
        goToStep(2);
        Layout.toast('success', 'Member selected', m.Name + ' (' + m.Code + ')');
    });

    function updateMemberHint() {
        const box = document.getElementById('memberHint');
        const text = document.getElementById('memberHintText');

        if (!state.member) {
            box.className = 'alert-strip alert-info mt-3';
            text.textContent = 'Pick a member to continue.';
            return;
        }

        const active = DB.activeCountFor(state.member.M_ID);
        const limit = DB.limitFor(state.member.Type);
        const loan = DB.LOAN_DAYS[state.member.Type];

        box.className = 'alert-strip alert-good mt-3';
        text.innerHTML = '<strong>' + Layout.escape(state.member.Name) + '</strong> holds ' + active + ' of ' +
            limit + ' allowed books. Loan period for a ' + state.member.Type + ': <strong>' + loan + ' days</strong>.';
    }

    /* ------------------------------------------------------------------
       3. STEP 2 — THE BOOK LIST
       ------------------------------------------------------------------ */
    function renderBooks() {
        const q = state.bookQuery.toLowerCase();

        const all = DB.booksWithStatus();
        const available = all.filter(function (b) { return !b.Issued; });

        const rows = available.filter(function (b) {
            if (state.bookCategory && categoryOf(b) !== state.bookCategory) return false;
            if (!q) return true;
            return (b.B_Name + ' ' + b.A_Name + ' ' + b.Sl_No).toLowerCase().indexOf(q) > -1;
        });

        document.getElementById('bookCount').textContent = available.length + ' available of ' + all.length;

        if (!rows.length) {
            document.getElementById('bookList').innerHTML = Layout.emptyState(
                'bi-journal-x',
                'No available book matches',
                all.length
                    ? 'Every copy in this category is issued. Try another category or clear the search.'
                    : 'All copies are currently with members.',
                '<a class="btn btn-light" href="add-book.html"><i class="bi bi-plus-lg"></i> Add a new book</a>'
            );
            return;
        }

        document.getElementById('bookList').innerHTML = rows.map(function (b) {
            return '<div class="picker-item' + (state.book && state.book.B_ID === b.B_ID ? ' selected' : '') +
                '" data-book="' + b.B_ID + '">' +
                Layout.thumb(b) +
                '<span class="pi-main">' +
                    '<strong>' + Layout.escape(b.B_Name) + '</strong>' +
                    '<span>' + Layout.escape(b.A_Name) + ' · <code>' + Layout.escape(b.Sl_No) + '</code> · ' + rupee(b.Price) + '</span>' +
                '</span>' +
                '<span class="badge badge-soft-success"><span class="dot"></span> Available</span>' +
                '<i class="bi bi-check-circle-fill pi-check"></i>' +
                '</div>';
        }).join('');
    }

    document.getElementById('bookList').addEventListener('click', function (e) {
        const item = e.target.closest('[data-book]');
        if (!item) return;

        const b = DB.booksWithStatus().filter(function (x) { return x.B_ID === Number(item.dataset.book); })[0];
        if (!b) return;

        if (b.Issued) {
            Layout.toast('error', 'Already issued', 'This copy went out while you were looking. Pick another one.');
            renderBooks();
            return;
        }

        state.book = b;
        renderBooks();
        updateBookHint();
        drawSlip();
        goToStep(3);
        renderConfirm();
    });

    function updateBookHint() {
        const box = document.getElementById('bookHint');
        const text = document.getElementById('bookHintText');

        if (!state.book) {
            box.className = 'alert-strip alert-info mt-3';
            text.textContent = 'Pick an available copy to continue.';
            return;
        }
        box.className = 'alert-strip alert-good mt-3';
        text.innerHTML = '<strong>' + Layout.escape(state.book.B_Name) + '</strong> is selected.';
    }

    /* ------------------------------------------------------------------
       4. STEP 3 — THE CONFIRM PANEL
       ------------------------------------------------------------------ */
    function renderConfirm() {
        const m = state.member, b = state.book;
        if (!m || !b) return;

        const loan = DB.LOAN_DAYS[m.Type];
        const due = DB.addDays(DB.today(), loan);

        document.getElementById('confirmMember').innerHTML =
            line('Name', Layout.escape(m.Name)) +
            line('Code', Layout.escape(m.Code)) +
            line('Type', '<span class="role-tag ' + Layout.roleTagClass(m.Type) + '">' + m.Type + '</span>') +
            line('Phone', Layout.escape(m.Ph_No)) +
            line('Books held', DB.activeCountFor(m.M_ID) + ' / ' + DB.limitFor(m.Type));

        document.getElementById('confirmBook').innerHTML =
            line('Title', Layout.escape(b.B_Name)) +
            line('Author', Layout.escape(b.A_Name)) +
            line('Book ID', '#' + b.B_ID) +
            line('Serial', '<code>' + Layout.escape(b.Sl_No) + '</code>') +
            line('Price', rupee(b.Price));

        document.getElementById('confirmDue').innerHTML =
            'Issued on <strong>' + DB.prettyDate(DB.today()) + '</strong> · due on <strong>' +
            DB.prettyDate(due) + '</strong> (' + loan + ' day loan for a ' + m.Type +
            '). A fine of ₹' + DB.FINE_PER_DAY + ' per day applies after that.';
    }

    /* ------------------------------------------------------------------
       5. THE PRINTABLE ISSUE SLIP
       ------------------------------------------------------------------ */
    function drawSlip() {
        const box = document.getElementById('slipPreview');

        if (!state.member && !state.book) {
            box.innerHTML = '<div class="text-center py-4">' +
                '<i class="bi bi-ticket-perforated fs-1 text-muted-2"></i>' +
                '<p class="text-muted-2 mt-2 mb-0" style="font-size:.84rem">' +
                'The slip fills in as you make your selections.</p></div>';
            document.getElementById('btnPrintSlip').disabled = true;
            return;
        }

        const m = state.member, b = state.book;
        const loan = m ? DB.LOAN_DAYS[m.Type] : 14;
        const due = DB.addDays(DB.today(), loan);
        const nextIssueId = DB.nextId('book_issue', 'B_Issue');

        box.innerHTML =
            '<div class="summary-box">' +
            line('Slip No.', 'ISS-' + String(nextIssueId).padStart(4, '0')) +
            line('Date', DB.prettyDate(DB.today())) +
            '</div>' +

            (m ? '<h5 class="form-section-title mt-3"><i class="bi bi-person"></i> Issued to</h5>' +
                '<div class="summary-box">' +
                line('Name', Layout.escape(m.Name)) +
                line('Code', Layout.escape(m.Code)) +
                line('Role', Auth.roleLabel(m.Type)) +
                '</div>' : '') +

            (b ? '<h5 class="form-section-title mt-3"><i class="bi bi-journal"></i> Book</h5>' +
                '<div class="summary-box">' +
                line('Title', Layout.escape(b.B_Name)) +
                line('Author', Layout.escape(b.A_Name)) +
                line('Serial', '<code>' + Layout.escape(b.Sl_No) + '</code>') +
                line('Due on', DB.prettyDate(due)) +
                '</div>' : '') +

            '<p class="text-muted-2 mt-3 mb-0" style="font-size:.75rem">' +
            'Please return the book on or before the due date to avoid a fine of ₹' +
            DB.FINE_PER_DAY + ' per day.</p>';

        document.getElementById('btnPrintSlip').disabled = !(m && b);
    }

    /* ------------------------------------------------------------------
       6. SAVE THE NEW BOOK_ISSUE ROW
       ------------------------------------------------------------------ */
    document.getElementById('btnConfirmIssue').addEventListener('click', function () {
        const m = state.member, b = state.book;
        const btn = this;

        /* ---- last safety checks right before saving ---- */
        if (!m || !b) { Layout.toast('error', 'Missing details', 'Choose a member and a book first.'); return; }

        if (DB.isIssued(b.B_ID)) {
            Layout.toast('error', 'Already issued', b.B_Name + ' is no longer on the shelf.');
            resetAll();
            return;
        }

        const active = DB.activeCountFor(m.M_ID);
        if (active >= DB.limitFor(m.Type)) {
            Layout.toast('error', 'Limit reached', m.Name + ' already holds the maximum number of books.');
            resetAll();
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-lite"></span> Saving…';

        setTimeout(function () {
            const issueOn = DB.today();
            const due = DB.addDays(issueOn, DB.LOAN_DAYS[m.Type]);

            const record = {
                B_Issue: DB.nextId('book_issue', 'B_Issue'),
                B_Return: null,                 // still with the member
                B_ID: b.B_ID,
                M_ID: m.M_ID,
                Issue_On: issueOn,
                Due_On: due
            };

            DB.insert('book_issue', record);

            Layout.toast('success', 'Book issued',
                '"' + b.B_Name + '" issued to ' + m.Name + '. Due ' + DB.prettyDate(due) + '.');

            setTimeout(function () {
                window.location.href = 'return-book.html';
            }, 1400);

        }, 600);
    });

    /* ------------------------------------------------------------------
       7. RESET THE FLOW
       ------------------------------------------------------------------ */
    function resetAll() {
        state.member = null;
        state.book = null;
        state.bookQuery = '';
        state.bookCategory = '';
        document.getElementById('bookSearch').value = '';
        document.getElementById('bookCategory').value = '';
        renderBooks();
        updateBookHint();
        renderMembers();
        updateMemberHint();
        drawSlip();
        goToStep(1);
    }

    document.getElementById('btnCancelIssue').addEventListener('click', function () {
        Layout.confirm({
            title: 'Cancel this issue?',
            message: 'Both selections will be cleared and nothing is saved.',
            confirmText: 'Yes, cancel',
            danger: true
        }).then(function (yes) { if (yes) resetAll(); });
    });

    document.getElementById('btnNewIssue').addEventListener('click', resetAll);

    document.getElementById('btnPrintSlip').addEventListener('click', function () {
        window.print();
    });

    /* ------------------------------------------------------------------
       8. SEARCH + FILTER EVENTS
       ------------------------------------------------------------------ */
    function debounce(fn, wait) {
        let t;
        return function () { const a = arguments, s = this; clearTimeout(t); t = setTimeout(() => fn.apply(s, a), wait); };
    }

    document.getElementById('memberSearch').addEventListener('input', debounce(function () {
        state.memberQuery = this.value.trim();
        renderMembers();
    }, 180));

    document.getElementById('memberType').addEventListener('change', function () {
        state.memberType = this.value;
        renderMembers();
    });

    document.getElementById('bookSearch').addEventListener('input', debounce(function () {
        state.bookQuery = this.value.trim();
        renderBooks();
    }, 180));

    document.getElementById('bookCategory').addEventListener('change', function () {
        state.bookCategory = this.value;
        renderBooks();
    });

    /* ------------------------------------------------------------------
       9. DESK SUMMARY ON THE RIGHT
       ------------------------------------------------------------------ */
    function renderDesk() {
        const s = DB.stats();
        document.getElementById('deskSummary').innerHTML = [
            { icon: 'bi-journals', t: 'Copies on the shelf', d: s.availableBooks + ' of ' + s.totalBooks + ' available' },
            { icon: 'bi-person-check', t: 'With members', d: s.issuedBooks + ' book(s) out' },
            { icon: 'bi-exclamation-triangle', t: 'Overdue', d: s.overdueBooks + ' need a reminder' },
            { icon: 'bi-cash-coin', t: 'Pending fines', d: '₹' + DB.overdueList().reduce((a, r) => a + r.Fine, 0) }
        ].map(function (r) {
            return '<li><span class="feat-icon"><i class="bi ' + r.icon + '"></i></span>' +
                '<span><strong>' + r.t + '</strong><span>' + r.d + '</span></span></li>';
        }).join('');
    }

    /* ------------------------------------------------------------------
       10. A BOOK MAY ALREADY BE CHOSEN (?book=5 FROM THE BOOKS PAGE)
       ------------------------------------------------------------------ */
    function preselectFromUrl() {
        const id = Number(new URLSearchParams(window.location.search).get('book'));
        if (!id) return;
        const b = DB.booksWithStatus().filter(function (x) { return x.B_ID === id; })[0];
        if (!b) return;
        if (b.Issued) {
            Layout.toast('warn', 'That copy is already issued', 'Pick an available copy from step 2.');
            return;
        }
        state.book = b;
        updateBookHint();
        drawSlip();
        goToStep(2);
        Layout.toast('info', 'Book pre-selected', b.B_Name + '. Now choose the member.');
    }

    /* ------------------------------------------------------------------
       11. START
       ------------------------------------------------------------------ */
    (function fillCategorySelect() {
        const cats = Array.from(new Set(DB.all('books').map(categoryOf))).sort();
        const sel = document.getElementById('bookCategory');
        cats.forEach(function (c) {
            const o = document.createElement('option');
            o.value = c; o.textContent = c + ' books';
            sel.appendChild(o);
        });
    })();

    renderMembers();
    updateMemberHint();
    renderBooks();
    updateBookHint();
    renderDesk();
    drawSlip();
    preselectFromUrl();

});
