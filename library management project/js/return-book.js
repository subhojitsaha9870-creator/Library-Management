/* ==========================================================================
   return-book.js  —  TAKE A BOOK BACK FROM A MEMBER
   --------------------------------------------------------------------------
   A return simply fills in the B_Return column of one BOOK_ISSUE row with
   today's date. While we are here we also show the librarian how many days
   the book was late and the fine that follows from it:

       fine = days overdue  x  Rs.5   (DB.FINE_PER_DAY)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    Layout.init({
        page: 'return-book',
        title: 'Return Desk',
        subtitle: 'Books that are still with members',
        roles: ['admin']
    });

    let table;
    let modal;
    let currentRow = null;         // the BOOK_ISSUE row being returned

    /* ------------------------------------------------------------------
       1. SUMMARY COUNTERS
       ------------------------------------------------------------------ */
    function renderStats() {
        const out = DB.currentIssues();
        const over = out.filter(function (r) { return r.IsOverdue; });
        const fines = over.reduce(function (sum, r) { return sum + r.Fine; }, 0);
        const avgDays = out.length
            ? Math.round(out.reduce(function (sum, r) { return sum + r.OverdueDays; }, 0) / out.length)
            : 0;

        document.getElementById('returnStats').innerHTML = [
            { cls: 'v-navy', label: 'Books Out', value: out.length, sub: 'with members right now', icon: 'bi-journal-arrow-up' },
            { cls: 'v-red', label: 'Overdue', value: over.length, sub: 'past the due date', icon: 'bi-exclamation-triangle' },
            { cls: '', label: 'Pending Fines', value: '₹' + fines, sub: '₹' + DB.FINE_PER_DAY + ' per day late', icon: 'bi-cash-coin' },
            { cls: 'v-green', label: 'On Time', value: out.length - over.length, sub: 'within the loan period', icon: 'bi-check2-circle' },
            { cls: 'v-navy', label: 'Avg Late Days', value: avgDays, sub: 'across all open issues', icon: 'bi-hourglass-split' }
        ].map(function (c) {
            return '<div class="mini-stat ' + c.cls + '">' +
                '<div class="d-flex justify-content-between align-items-start">' +
                '<div><p class="ms-label">' + c.label + '</p>' +
                '<p class="ms-value">' + c.value + '</p>' +
                '<p class="ms-sub mb-0">' + c.sub + '</p></div>' +
                '<i class="bi ' + c.icon + ' text-muted-2"></i></div></div>';
        }).join('');

        /* banner */
        const banner = document.getElementById('overdueBanner');
        if (over.length) {
            banner.classList.remove('d-none');
            document.getElementById('overdueBannerText').innerHTML =
                '<strong>' + over.length + ' book(s)</strong> are past their due date — total pending fine <strong>₹' +
                fines + '</strong>.';
        } else {
            banner.classList.add('d-none');
        }
    }

    /* ------------------------------------------------------------------
       2. THE TABLE OF OPEN ISSUES
       ------------------------------------------------------------------ */
    function buildTable() {
        table = Table.create({
            mount: '#returnTable',
            source: function () { return DB.currentIssues(); },
            searchOn: ['Book__B_Name', 'Member__Name', 'Member__Code'],
            searchPlaceholder: 'Search by book, member or code…',
            noun: 'books out',
            pageSize: 8,
            sortKey: 'OverdueDays',
            sortDir: 'desc',

            initialFilters: { type: '', status: 'out', minDays: 0 },

            applyFilters: function (rows, f) {
                return rows.filter(function (r) {
                    if (f.type && (r.Member ? r.Member.Type : '') !== f.type) return false;
                    if (f.status === 'overdue' && !r.IsOverdue) return false;
                    if (f.status === 'ontime' && r.IsOverdue) return false;
                    if (r.OverdueDays < Number(f.minDays || 0)) return false;
                    return true;
                });
            },

            empty: {
                icon: 'bi-check2-all',
                title: 'Every book is back on the shelf',
                message: 'No books are currently with a member. Issue a book to start a new transaction.',
                action: '<a class="btn btn-gold" href="issue-book.html"><i class="bi bi-journal-plus"></i> Issue a Book</a>'
            },

            columns: [
                {
                    key: 'B_Issue', label: 'Issue ID', width: '90px', className: 'text-center',
                    render: function (r) { return '<span class="badge badge-soft-neutral">#' + r.B_Issue + '</span>'; }
                },
                {
                    key: 'Book__B_Name', label: 'Book',
                    render: function (r) {
                        const b = r.Book || { B_Name: 'Deleted book', A_Name: '—' };
                        return '<div class="book-cell">' + Layout.thumb(b) +
                            '<div style="min-width:0"><span class="row-title">' + Layout.escape(b.B_Name) + '</span>' +
                            '<span class="row-sub">' + Layout.escape(b.A_Name) + ' · <code>' + Layout.escape(b.Sl_No || '—') + '</code></span></div></div>';
                    }
                },
                {
                    key: 'Member__Name', label: 'Member',
                    render: function (r) {
                        const m = r.Member || { Name: 'Unknown', Code: '—' };
                        return '<span class="row-title">' + Layout.escape(m.Name) + '</span>' +
                            '<div><span class="role-tag ' + Layout.roleTagClass(m.Type) + '">' + Layout.escape(m.Code) + '</span></div>';
                    }
                },
                {
                    key: 'Issue_On', label: 'Issued On', className: 'text-nowrap',
                    render: function (r) { return DB.prettyDate(r.Issue_On); }
                },
                {
                    key: 'Due_On', label: 'Due On', className: 'text-nowrap',
                    render: function (r) { return DB.prettyDate(r.Due_On); }
                },
                {
                    key: 'OverdueDays', label: 'Days Late',
                    render: function (r) {
                        if (!r.OverdueDays) return '<span class="badge badge-soft-success">On time</span>';
                        return '<span class="badge badge-soft-danger">' + r.OverdueDays + ' day(s)</span>';
                    }
                },
                {
                    key: 'Fine', label: 'Fine', className: 'text-nowrap',
                    render: function (r) {
                        return r.Fine
                            ? '<strong class="text-red">₹' + r.Fine + '</strong>'
                            : '<span class="text-muted-2">—</span>';
                    }
                },
                {
                    key: 'actions', label: 'Action', sortable: false, className: 'text-end', width: '130px',
                    render: function (r) {
                        return '<div class="actions">' +
                            '<button class="btn btn-success btn-sm" data-action="return" data-id="' + r.B_Issue + '">' +
                            '<i class="bi bi-arrow-return-left"></i> Return</button></div>';
                    }
                }
            ]
        });
    }

    /* ------------------------------------------------------------------
       3. THE RETURN DIALOG
       ------------------------------------------------------------------ */
    Table.on('return', function (issueId) { openReturnModal(Number(issueId)); });

    function openReturnModal(issueId) {
        currentRow = DB.one('book_issue', 'B_Issue', issueId);
        if (!currentRow || currentRow.B_Return) return;

        const book = DB.one('books', 'B_ID', currentRow.B_ID);
        const who = DB.member(currentRow.M_ID);
        const late = DB.overdueDays(currentRow);
        const fine = late * DB.FINE_PER_DAY;
        const kept = DB.daysBetween(currentRow.Issue_On, DB.today());

        document.getElementById('returnModalTitle').textContent = 'Accept the return';
        document.getElementById('returnModalSub').textContent =
            'Issue #' + currentRow.B_Issue + ' · ' + (book ? book.Sl_No : '');

        document.getElementById('returnSummary').innerHTML =
            '<div class="line"><span>Book</span><span>' + Layout.escape(book ? book.B_Name : '—') + '</span></div>' +
            '<div class="line"><span>Member</span><span>' + Layout.escape(who ? who.Name : '—') + ' (' + Layout.escape(who ? who.Code : '—') + ')</span></div>' +
            '<div class="line"><span>Issued on</span><span>' + DB.prettyDate(currentRow.Issue_On) + '</span></div>' +
            '<div class="line"><span>Due on</span><span>' + DB.prettyDate(currentRow.Due_On) + '</span></div>' +
            '<div class="line"><span>Kept for</span><span>' + kept + ' day(s)</span></div>';

        /* fine block */
        const fineBlock = document.getElementById('fineBlock');
        const icon = document.getElementById('returnIcon');

        if (late > 0) {
            icon.className = 'modal-icon bg-red';
            document.getElementById('finePaid').checked = false;
            fineBlock.innerHTML =
                '<div class="alert-strip alert-danger">' +
                '<i class="bi bi-exclamation-octagon-fill"></i>' +
                '<span>This book is <strong>' + late + ' day(s) late</strong>.</span></div>' +
                '<div class="summary-box mt-3">' +
                '<div class="line"><span>Fine rate</span><span>₹' + DB.FINE_PER_DAY + ' × ' + late + ' days</span></div>' +
                '<div class="line total"><span>Fine to collect</span><span>₹' + fine + '</span></div>' +
                '</div>';
        } else {
            icon.className = 'modal-icon bg-green';
            document.getElementById('finePaid').checked = true;
            fineBlock.innerHTML =
                '<div class="alert-strip alert-good">' +
                '<i class="bi bi-check-circle-fill"></i>' +
                '<span>Returned on time. <strong>No fine.</strong></span></div>';
        }

        if (!modal) modal = new bootstrap.Modal(document.getElementById('returnModal'));
        modal.show();
    }

    /* ------------------------------------------------------------------
       4. SAVE THE RETURN
       ------------------------------------------------------------------ */
    document.getElementById('btnConfirmReturn').addEventListener('click', function () {
        if (!currentRow) return;
        const btn = this;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-lite"></span> Saving…';

        const late = DB.overdueDays(currentRow);
        const fine = late * DB.FINE_PER_DAY;
        const paid = document.getElementById('finePaid').checked;

        setTimeout(function () {
            DB.update('book_issue', 'B_Issue', currentRow.B_Issue, { B_Return: DB.today() });

            const book = DB.one('books', 'B_ID', currentRow.B_ID);
            modal.hide();

            Layout.toast('success', 'Return accepted',
                (book ? book.B_Name : 'Book') + ' is back on the shelf' +
                (fine ? ' · fine ₹' + fine + (paid ? ' (collected)' : ' (pending)') : '') + '.');

            refreshAll();
        }, 550);
    });

    /* ------------------------------------------------------------------
       5. FILTERS
       ------------------------------------------------------------------ */
    function refreshAll() {
        renderStats();
        table.refresh();
    }

    document.getElementById('fType').addEventListener('change', function () {
        table.setFilter('type', this.value);
    });
    document.getElementById('fStatus').addEventListener('change', function () {
        table.setFilter('status', this.value);
    });
    document.getElementById('fDays').addEventListener('input', function () {
        table.setFilter('minDays', Number(this.value || 0));
    });

    document.getElementById('btnReset').addEventListener('click', function () {
        document.getElementById('fType').value = '';
        document.getElementById('fStatus').value = 'out';
        document.getElementById('fDays').value = 0;
        table.reset();
    });

    /* the red banner can filter the table for us */
    document.getElementById('btnShowOverdue').addEventListener('click', function () {
        document.getElementById('fStatus').value = 'overdue';
        table.setFilter('status', 'overdue');
        Layout.toast('info', 'Filtered', 'Showing only overdue books.');
    });

    document.getElementById('btnPrint').addEventListener('click', function () {
        window.print();
    });

    /* ------------------------------------------------------------------
       6. START
       ------------------------------------------------------------------ */
    renderStats();
    buildTable();

});
