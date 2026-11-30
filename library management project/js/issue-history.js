/* ==========================================================================
   issue-history.js  —  THE FULL CIRCULATION REGISTER
   --------------------------------------------------------------------------
   Shows every row of the BOOK_ISSUE table with filters for date range,
   member type and status (returned / still out / overdue).

   ROLE BASIC ACCESS
       An administrator sees every record.
       A student or a member of the faculty automatically sees only the rows
       where M_ID matches their own login — that is the join between the
       session user and the BOOK_ISSUE table.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    const user = Layout.init({
        page: 'issue-history',
        title: 'Issue History',
        subtitle: 'Circulation register'
    });
    if (!user) return;

    const isAdmin = user.Type === 'admin';
    let table;
    let modal;

    if (!isAdmin) {
        document.getElementById('historySub').textContent =
            'Every book you have borrowed, with the return date and any fine.';
        document.getElementById('typeField').classList.add('d-none');
    }

    /* ------------------------------------------------------------------
       1. BUILD THE DATA (with the joins from the ER diagram)
       ------------------------------------------------------------------ */
    function loadRows() {
        let rows = DB.all('book_issue').map(function (r) {
            const book = DB.one('books', 'B_ID', r.B_ID);
            const who = DB.member(r.M_ID);
            const late = DB.overdueDays(r);
            const kept = DB.daysBetween(r.Issue_On, r.B_Return || DB.today());

            return Object.assign({}, r, {
                Book: book,
                Member: who,
                OverdueDays: late,
                Fine: r.B_Return ? 0 : late * DB.FINE_PER_DAY,
                DaysKept: kept,
                Status: r.B_Return ? 'Returned' : (late ? 'Overdue' : 'With Member')
            });
        });

        /* students / faculty only ever see their own rows */
        if (!isAdmin) rows = rows.filter(function (r) { return String(r.M_ID) === String(user.M_ID); });

        return rows.sort(function (a, b) {
            return String(b.Issue_On).localeCompare(String(a.Issue_On)) || b.B_Issue - a.B_Issue;
        });
    }

    /* ------------------------------------------------------------------
       2. SUMMARY COUNTERS
       ------------------------------------------------------------------ */
    function renderStats() {
        const rows = loadRows();
        const returned = rows.filter(function (r) { return r.B_Return; });
        const out = rows.filter(function (r) { return !r.B_Return; });
        const overdue = out.filter(function (r) { return r.OverdueDays > 0; });
        const fines = overdue.reduce(function (s, r) { return s + r.Fine; }, 0);
        const collected = returned.reduce(function (s, r) {
            const late = Math.max(0, DB.daysBetween(r.Due_On, r.B_Return));
            return s + late * DB.FINE_PER_DAY;
        }, 0);

        const cards = [
            { cls: 'v-navy', label: 'Total Issues', value: rows.length, sub: 'transactions recorded', icon: 'bi-journal-text' },
            { cls: 'v-green', label: 'Returned', value: returned.length, sub: 'back on the shelf', icon: 'bi-check2-all' },
            { cls: '', label: 'Still With Member', value: out.length, sub: 'not returned yet', icon: 'bi-journal-arrow-up' },
            { cls: 'v-red', label: 'Overdue', value: overdue.length, sub: 'past the due date', icon: 'bi-exclamation-triangle' },
            { cls: 'v-navy', label: 'Fines Generated', value: '₹' + (fines + collected), sub: '₹' + DB.FINE_PER_DAY + ' per late day', icon: 'bi-cash-coin' }
        ];

        document.getElementById('historyStats').innerHTML = cards.map(function (c) {
            return '<div class="mini-stat ' + c.cls + '">' +
                '<div class="d-flex justify-content-between align-items-start">' +
                '<div><p class="ms-label">' + c.label + '</p>' +
                '<p class="ms-value">' + c.value + '</p>' +
                '<p class="ms-sub mb-0">' + c.sub + '</p></div>' +
                '<i class="bi ' + c.icon + ' text-muted-2"></i></div></div>';
        }).join('');
    }

    /* ------------------------------------------------------------------
       3. THE TABLE
       ------------------------------------------------------------------ */
    function buildTable() {
        table = Table.create({
            mount: '#historyTable',
            source: loadRows,
            searchOn: ['Book__B_Name', 'Book__A_Name', 'Book__Sl_No', 'Member__Name', 'Member__Code'],
            searchPlaceholder: 'Search by book, member or code…',
            noun: 'transactions',
            pageSize: 10,
            sortKey: 'Issue_On',
            sortDir: 'desc',

            initialFilters: { from: '', to: '', type: '', status: '' },

            applyFilters: function (rows, f) {
                return rows.filter(function (r) {
                    if (f.from && r.Issue_On < f.from) return false;
                    if (f.to && r.Issue_On > f.to) return false;
                    if (f.type && (r.Member ? r.Member.Type : '') !== f.type) return false;
                    if (f.status === 'returned' && !r.B_Return) return false;
                    if (f.status === 'out' && r.B_Return) return false;
                    if (f.status === 'overdue' && !(r.OverdueDays > 0)) return false;
                    return true;
                });
            },

            empty: {
                icon: 'bi-clock-history',
                title: 'No transactions match',
                message: 'Try widening the date range or clearing the status filter.'
            },

            columns: [
                {
                    key: 'B_Issue', label: 'Issue ID', width: '88px', className: 'text-center',
                    render: function (r) { return '<span class="badge badge-soft-neutral">#' + r.B_Issue + '</span>'; }
                },
                {
                    key: 'Book__B_Name', label: 'Book',
                    render: function (r) {
                        const b = r.Book || { B_Name: 'Deleted book', A_Name: '—' };
                        return '<div class="book-cell">' + Layout.thumb(b) +
                            '<div style="min-width:0"><span class="row-title">' + Layout.escape(b.B_Name) + '</span>' +
                            '<span class="row-sub">' + Layout.escape(b.A_Name) + '</span></div></div>';
                    }
                },
                {
                    key: 'Member__Name', label: 'Member',
                    render: function (r) {
                        const m = r.Member || { Name: 'Unknown', Code: '—', Type: 'student' };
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
                    key: 'B_Return', label: 'Returned On', className: 'text-nowrap',
                    render: function (r) {
                        return r.B_Return
                            ? '<span class="text-green">' + DB.prettyDate(r.B_Return) + '</span>'
                            : '<span class="text-muted-2">not returned</span>';
                    }
                },
                {
                    key: 'DaysKept', label: 'Days Kept', className: 'text-center',
                    render: function (r) { return '<strong>' + r.DaysKept + '</strong>'; }
                },
                {
                    key: 'Status', label: 'Status',
                    render: function (r) {
                        if (r.B_Return) return '<span class="badge badge-soft-success"><span class="dot"></span> Returned</span>';
                        if (r.OverdueDays) return '<span class="badge badge-soft-danger"><i class="bi bi-exclamation-triangle"></i> ' + r.OverdueDays + 'd late</span>';
                        return '<span class="badge badge-soft-warning"><span class="dot"></span> With member</span>';
                    }
                },
                {
                    key: 'Fine', label: 'Fine', className: 'text-nowrap',
                    render: function (r) {
                        if (!r.B_Return && r.Fine) return '<strong class="text-red">₹' + r.Fine + '</strong>';
                        if (r.B_Return) {
                            const late = Math.max(0, DB.daysBetween(r.Due_On, r.B_Return));
                            return late
                                ? '<span class="text-muted-2">₹' + late * DB.FINE_PER_DAY + ' paid</span>'
                                : '<span class="text-muted-2">—</span>';
                        }
                        return '<span class="text-muted-2">—</span>';
                    }
                },
                {
                    key: 'actions', label: '', sortable: false, className: 'text-end', width: '60px',
                    render: function (r) {
                        return '<div class="actions"><button class="act act-view" data-action="detail" data-id="' +
                            r.B_Issue + '" title="Details"><i class="bi bi-eye"></i></button></div>';
                    }
                }
            ]
        });
    }

    /* ------------------------------------------------------------------
       4. DETAIL MODAL
       ------------------------------------------------------------------ */
    Table.on('detail', function (issueId) { openDetail(Number(issueId)); });

    function openDetail(issueId) {
        const r = loadRows().filter(function (x) { return x.B_Issue === issueId; })[0];
        if (!r) return;

        const b = r.Book || { B_Name: '—', A_Name: '—', Sl_No: '—', Price: 0, B_ID: '—' };
        const m = r.Member || { Name: '—', Code: '—', Type: 'student', Ph_No: '—', Email: '—' };

        document.getElementById('detailModalTitle').textContent = 'Issue #' + r.B_Issue;
        document.getElementById('detailModalSub').textContent = 'BOOK_ISSUE row ' + r.B_Issue;
        document.getElementById('dIcon').className = 'modal-icon ' +
            (r.B_Return ? 'bg-green' : (r.OverdueDays ? 'bg-red' : 'bg-gold'));

        const lateReturn = r.B_Return ? Math.max(0, DB.daysBetween(r.Due_On, r.B_Return)) : 0;

        document.getElementById('detailBody').innerHTML =
            '<h5 class="form-section-title"><i class="bi bi-journal"></i> BOOK</h5>' +
            '<div class="summary-box mb-3">' +
            line('Title', Layout.escape(b.B_Name)) +
            line('Author', Layout.escape(b.A_Name)) +
            line('Book ID', '#' + Layout.escape(b.B_ID)) +
            line('Serial', '<code>' + Layout.escape(b.Sl_No) + '</code>') +
            line('Price', '₹' + Number(b.Price || 0).toLocaleString('en-IN')) +
            '</div>' +

            '<h5 class="form-section-title"><i class="bi bi-person"></i> MEMBER</h5>' +
            '<div class="summary-box mb-3">' +
            line('Name', Layout.escape(m.Name)) +
            line('Code', Layout.escape(m.Code)) +
            line('Type', Auth.roleLabel(m.Type)) +
            line('Phone', Layout.escape(m.Ph_No)) +
            line('Email', Layout.escape(m.Email)) +
            '</div>' +

            '<h5 class="form-section-title"><i class="bi bi-arrow-left-right"></i> TRANSACTION</h5>' +
            '<div class="summary-box">' +
            line('Issued on', DB.prettyDate(r.Issue_On)) +
            line('Due on', DB.prettyDate(r.Due_On)) +
            line('Returned on', r.B_Return ? DB.prettyDate(r.B_Return) : '<span class="text-muted-2">not returned</span>') +
            line('Days kept', r.DaysKept) +
            line('Late by', (r.OverdueDays || lateReturn) + ' day(s)') +
            line('Fine', r.B_Return
                ? (lateReturn ? '₹' + lateReturn * DB.FINE_PER_DAY : '₹0')
                : (r.Fine ? '<span class="text-red">₹' + r.Fine + ' pending</span>' : '₹0')) +
            '</div>';

        document.getElementById('dBookLink').href = 'view-books.html?q=' + encodeURIComponent(b.B_Name || '');
        document.getElementById('dProfile').href = isAdmin ? 'membership.html' : '#';

        if (!modal) modal = new bootstrap.Modal(document.getElementById('detailModal'));
        modal.show();
    }

    function line(label, valueHtml) {
        return '<div class="line"><span>' + label + '</span><span>' + valueHtml + '</span></div>';
    }

    /* ------------------------------------------------------------------
       5. FILTERS
       ------------------------------------------------------------------ */
    document.getElementById('fFrom').addEventListener('change', function () {
        table.setFilter('from', this.value);
    });
    document.getElementById('fTo').addEventListener('change', function () {
        table.setFilter('to', this.value);
    });
    document.getElementById('fType').addEventListener('change', function () {
        table.setFilter('type', this.value);
    });
    document.getElementById('fStatus').addEventListener('change', function () {
        table.setFilter('status', this.value);
    });

    document.getElementById('btnThisMonth').addEventListener('click', function () {
        const now = new Date();
        const from = DB.iso(new Date(now.getFullYear(), now.getMonth(), 1));
        const to = DB.iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));

        document.getElementById('fFrom').value = from;
        document.getElementById('fTo').value = to;
        table.setFilter('from', from);
        table.setFilter('to', to);
        Layout.toast('info', 'Filtered', 'Showing issues from ' + DB.prettyDate(from) + '.');
    });

    document.getElementById('btnReset').addEventListener('click', function () {
        document.getElementById('fFrom').value = '';
        document.getElementById('fTo').value = '';
        document.getElementById('fType').value = '';
        document.getElementById('fStatus').value = '';
        table.reset();
    });

    /* ------------------------------------------------------------------
       6. EXPORT
       ------------------------------------------------------------------ */
    document.getElementById('btnExport').addEventListener('click', function () {
        const rows = table.visibleRows();
        if (!rows.length) { Layout.toast('warn', 'Nothing to export', 'No rows match the current filters.'); return; }

        const csv = DB.toCsv(rows, [
            { label: 'B_Issue', get: function (r) { return r.B_Issue; } },
            { label: 'Book_ID', get: function (r) { return r.B_ID; } },
            { label: 'Book_Name', get: function (r) { return r.Book ? r.Book.B_Name : ''; } },
            { label: 'Author', get: function (r) { return r.Book ? r.Book.A_Name : ''; } },
            { label: 'Serial_No', get: function (r) { return r.Book ? r.Book.Sl_No : ''; } },
            { label: 'Member_ID', get: function (r) { return r.M_ID; } },
            { label: 'Member_Code', get: function (r) { return r.Member ? r.Member.Code : ''; } },
            { label: 'Member_Name', get: function (r) { return r.Member ? r.Member.Name : ''; } },
            { label: 'Member_Type', get: function (r) { return r.Member ? r.Member.Type : ''; } },
            { label: 'Issue_On', get: function (r) { return r.Issue_On; } },
            { label: 'Due_On', get: function (r) { return r.Due_On; } },
            { label: 'B_Return', get: function (r) { return r.B_Return || ''; } },
            { label: 'Days_Kept', get: function (r) { return r.DaysKept; } },
            { label: 'Overdue_Days', get: function (r) { return r.OverdueDays; } },
            { label: 'Fine', get: function (r) { return r.Fine; } },
            { label: 'Status', get: function (r) { return r.Status; } }
        ]);

        DB.downloadCsv('issue-history.csv', csv);
        Layout.toast('success', 'CSV downloaded', rows.length + ' transaction(s) exported.');
    });

    document.getElementById('btnPrint').addEventListener('click', function () { window.print(); });

    if (!isAdmin) {
        const box = document.getElementById('adminActions');
        box.querySelector('#btnExport').classList.add('d-none');
    }

    /* ------------------------------------------------------------------
       7. START
       ------------------------------------------------------------------ */
    renderStats();
    buildTable();

});
