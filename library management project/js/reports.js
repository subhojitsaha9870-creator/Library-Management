/* ==========================================================================
   reports.js  —  REPORTS & ANALYTICS
   --------------------------------------------------------------------------
   Every figure on this page is derived from the database at the moment the
   page opens, so the report is always in sync with the data.

   Sections
       1. Headline cards (6 big numbers)
       2. Charts: monthly issues, shelf status, top titles, member types
       3. Category breakdown table
       4. Overdue register
       5. Recent transactions + return performance ring
       6. CSV exports and printing

   Charts are drawn with Chart.js. If the CDN cannot be reached the tables
   still work, because Charts.ready() returns false instead of throwing.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    const user = Layout.init({
        page: 'reports',
        title: 'Reports',
        subtitle: 'Live statistics from the database'
    });
    if (!user) return;

    let months = 6;                    // how many months the charts show

    /* ------------------------------------------------------------------
       1. HEADLINE CARDS
       ------------------------------------------------------------------ */
    function renderHeadline() {
        const s = DB.stats();
        const overdue = DB.overdueList();
        const pendingFine = overdue.reduce(function (sum, r) { return sum + r.Fine; }, 0);
        const thisMonth = countThisMonth();

        const cards = [
            { label: 'Total Books', value: s.totalBooks, icon: 'bi-journals', tone: 'bg-navy', sub: 'copies in BOOK' },
            { label: 'Total Members', value: s.totalMembers, icon: 'bi-people', tone: 'bg-gold', sub: s.totalStudents + 'S / ' + s.totalFaculty + 'F / ' + s.totalAdmins + 'A' },
            { label: 'Total Issues', value: s.totalIssues, icon: 'bi-journal-arrow-up', tone: 'bg-amber', sub: thisMonth + ' this month' },
            { label: 'Returned', value: s.returnedBooks, icon: 'bi-journal-check', tone: 'bg-green', sub: 'all time' },
            { label: 'Collection Value', value: '₹' + s.collectionValue.toLocaleString('en-IN'), icon: 'bi-cash-stack', tone: 'bg-purple', sub: 'sum of Price' },
            { label: 'Pending Fines', value: '₹' + pendingFine.toLocaleString('en-IN'), icon: 'bi-exclamation-triangle', tone: 'bg-red', sub: overdue.length + ' overdue book(s)' }
        ];

        document.getElementById('headlineCards').innerHTML = cards.map(function (c) {
            return '<div class="col-6 col-xl-4">' +
                '<div class="card stat-card h-100"><div class="card-body">' +
                '<div class="stat-top"><div>' +
                '<p class="stat-label">' + c.label + '</p>' +
                '<h3 class="stat-value" style="font-size:1.7rem">' + c.value + '</h3>' +
                '</div><div class="stat-icon ' + c.tone + '"><i class="bi ' + c.icon + '"></i></div></div>' +
                '<div class="stat-trend"><span class="trend-flat">' + c.sub + '</span></div>' +
                '</div></div></div>';
        }).join('');
    }

    function countThisMonth() {
        const now = new Date();
        const prefix = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
        return DB.all('book_issue').filter(function (r) { return String(r.Issue_On).slice(0, 7) === prefix; }).length;
    }

    /* ------------------------------------------------------------------
       2. CHARTS
       ------------------------------------------------------------------ */
    function renderCharts() {
        const s = DB.stats();

        /* --- monthly issues vs returns --- */
        const buckets = months === 0
            ? allTimeBuckets()
            : DB.monthlyIssues(months);

        document.getElementById('monthBadge').textContent = months === 0 ? 'All time' : 'Last ' + months + ' months';

        Charts.bar('monthlyChart',
            buckets.map(function (b) { return b.label; }),
            [
                {
                    label: 'Books issued',
                    data: buckets.map(function (b) { return b.Issued; }),
                    backgroundColor: 'rgba(16,31,66,.82)',
                    hoverBackgroundColor: '#d4a017',
                    borderRadius: 8,
                    maxBarThickness: 34
                },
                {
                    label: 'Books returned',
                    data: buckets.map(function (b) { return b.Returned; }),
                    backgroundColor: 'rgba(23,166,115,.8)',
                    hoverBackgroundColor: '#0f7d59',
                    borderRadius: 8,
                    maxBarThickness: 34
                }
            ]
        );

        /* --- shelf status doughnut --- */
        Charts.doughnut('statusChart',
            ['Available', 'Issued'],
            [s.availableBooks, s.issuedBooks],
            ['#17a673', '#d98324']
        );

        document.getElementById('cTotal').textContent = s.totalBooks;
        document.getElementById('cIssued').textContent = s.issuedBooks;
        document.getElementById('cUsage').textContent =
            s.totalBooks ? Math.round((s.issuedBooks / s.totalBooks) * 100) + '%' : '0%';

        /* --- top 10 books (horizontal bar) --- */
        const top = DB.topBooks(10);
        Charts.horizontalBar('topBooksChart',
            top.map(function (t) { return t.Book.B_Name.length > 26 ? t.Book.B_Name.slice(0, 25) + '…' : t.Book.B_Name; }),
            top.map(function (t) { return t.Count; })
        );

        /* --- issues by member type --- */
        const byRole = DB.issuesByRole();
        Charts.doughnut('roleChart',
            ['Students', 'Faculty', 'Admins'],
            [byRole.student, byRole.faculty, byRole.admin],
            ['#22397a', '#6b46c1', '#d4a017']
        );
    }

    /** All-time buckets when the user picks "All" */
    function allTimeBuckets() {
        const rows = DB.all('book_issue');
        if (!rows.length) return DB.monthlyIssues(6);

        const keys = {};
        rows.forEach(function (r) {
            keys[String(r.Issue_On).slice(0, 7)] = true;
            if (r.B_Return) keys[String(r.B_Return).slice(0, 7)] = true;
        });

        return Object.keys(keys).sort().map(function (key) {
            const d = new Date(key + '-01T00:00:00');
            return {
                key: key,
                label: d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }),
                Issued: rows.filter(function (r) { return String(r.Issue_On).slice(0, 7) === key; }).length,
                Returned: rows.filter(function (r) { return r.B_Return && String(r.B_Return).slice(0, 7) === key; }).length
            };
        });
    }

    /* ------------------------------------------------------------------
       3. TOP READERS (rank list)
       ------------------------------------------------------------------ */
    function renderTopReaders() {
        const readers = DB.topReaders(8);
        const max = readers.length ? readers[0].Count : 1;
        const list = document.getElementById('topReadersList');

        list.innerHTML = readers.map(function (r, i) {
            const pct = Math.round((r.Count / max) * 100);
            return '<li class="rank-item">' +
                '<span class="rank-no">' + (i + 1) + '</span>' +
                '<span class="rk-main">' +
                    '<span class="rk-name">' + Layout.escape(r.Member.Name) +
                        ' <span class="role-tag ' + Layout.roleTagClass(r.Member.Type) + '">' + Layout.escape(r.Member.Code) + '</span>' +
                    '</span>' +
                    '<span class="rk-track"><span class="rk-fill" data-pct="' + pct + '"></span></span>' +
                '</span>' +
                '<span class="rk-val">' + r.Count + '</span>' +
                '</li>';
        }).join('');

        Layout.animateBars(list);
    }

    /* ------------------------------------------------------------------
       4. CATEGORY BREAKDOWN TABLE
       ------------------------------------------------------------------ */
    function categoryRows() {
        const books = DB.booksWithStatus();
        const groups = {};

        books.forEach(function (b) {
            const cat = String(b.Sl_No).split('-')[0];
            if (!groups[cat]) groups[cat] = { Category: cat, Copies: 0, Issued: 0, Available: 0, Value: 0 };
            groups[cat].Copies++;
            groups[cat].Value += Number(b.Price) || 0;
            if (b.Issued) groups[cat].Issued++;
            else groups[cat].Available++;
        });

        return Object.keys(groups).map(function (k) {
            const g = groups[k];
            g.Usage = g.Copies ? Math.round((g.Issued / g.Copies) * 100) : 0;
            g.Share = books.length ? Math.round((g.Copies / books.length) * 100) : 0;
            return g;
        }).sort(function (a, b) { return b.Copies - a.Copies; });
    }

    function renderCategories() {
        const rows = categoryRows();
        const totalCopies = rows.reduce(function (s, r) { return s + r.Copies; }, 0);
        const totalValue = rows.reduce(function (s, r) { return s + r.Value; }, 0);

        document.getElementById('categoryBody').innerHTML = rows.map(function (r) {
            return '<tr>' +
                '<td><span class="row-title">' + Layout.escape(r.Category) + '</span></td>' +
                '<td class="text-end"><strong>' + r.Copies + '</strong></td>' +
                '<td class="text-end">' + r.Issued + '</td>' +
                '<td class="text-end"><span class="text-green">' + r.Available + '</span></td>' +
                '<td class="text-end">' + r.Usage + '%</td>' +
                '<td class="text-end">₹' + r.Value.toLocaleString('en-IN') + '</td>' +
                '<td><div class="stat-bar" style="margin:0"><span data-pct="' + r.Share + '"></span></div></td>' +
                '</tr>';
        }).join('');

        document.getElementById('categoryFoot').innerHTML =
            '<tr style="background:var(--surface-2)">' +
            '<td><strong>Total</strong></td>' +
            '<td class="text-end"><strong>' + totalCopies + '</strong></td>' +
            '<td class="text-end"><strong>' + rows.reduce(function (s, r) { return s + r.Issued; }, 0) + '</strong></td>' +
            '<td class="text-end"><strong>' + rows.reduce(function (s, r) { return s + r.Available; }, 0) + '</strong></td>' +
            '<td class="text-end">—</td>' +
            '<td class="text-end"><strong>₹' + totalValue.toLocaleString('en-IN') + '</strong></td>' +
            '<td></td></tr>';

        Layout.animateBars(document.getElementById('categoryBody'));
    }

    /* ------------------------------------------------------------------
       5. OVERDUE REGISTER
       ------------------------------------------------------------------ */
    function renderOverdue() {
        const rows = DB.overdueList();
        document.getElementById('overdueCount').textContent = rows.length + ' overdue';

        const body = document.getElementById('overdueBody');

        if (!rows.length) {
            body.innerHTML = '<tr><td colspan="7">' +
                Layout.emptyState('bi-check2-all', 'Nothing overdue', 'Every book has been returned on time.') +
                '</td></tr>';
            return;
        }

        body.innerHTML = rows.map(function (r) {
            return '<tr>' +
                '<td><span class="badge badge-soft-neutral">#' + r.B_Issue + '</span></td>' +
                '<td><div class="book-cell">' + Layout.thumb(r.Book) +
                '<div><span class="row-title">' + Layout.escape(r.Book ? r.Book.B_Name : '—') + '</span>' +
                '<span class="row-sub">' + Layout.escape(r.Book ? r.Book.A_Name : '') + '</span></div></div></td>' +
                '<td><span class="row-title">' + Layout.escape(r.Member ? r.Member.Name : '—') + '</span>' +
                '<div><span class="role-tag ' + Layout.roleTagClass(r.Member ? r.Member.Type : 'student') + '">' +
                Layout.escape(r.Member ? r.Member.Code : '—') + '</span></div></td>' +
                '<td class="text-nowrap">' + DB.prettyDate(r.Due_On) + '</td>' +
                '<td class="text-center"><span class="badge badge-soft-danger">' + r.OverdueDays + '</span></td>' +
                '<td class="text-end"><strong class="text-red">₹' + r.Fine + '</strong></td>' +
                '<td class="text-end"><a class="btn btn-light btn-sm" href="return-book.html">' +
                '<i class="bi bi-arrow-return-left"></i> Return</a></td>' +
                '</tr>';
        }).join('');
    }

    /* ------------------------------------------------------------------
       6. RECENT TRANSACTIONS + RETURN PERFORMANCE
       ------------------------------------------------------------------ */
    function renderRecent() {
        const rows = DB.recentIssues(10);
        const body = document.getElementById('recentBody');

        body.innerHTML = rows.map(function (r) {
            let status;
            if (r.B_Return) status = '<span class="badge badge-soft-success">Returned</span>';
            else if (r.OverdueDays) status = '<span class="badge badge-soft-danger">' + r.OverdueDays + 'd late</span>';
            else status = '<span class="badge badge-soft-warning">With member</span>';

            return '<tr>' +
                '<td><span class="badge badge-soft-neutral">#' + r.B_Issue + '</span></td>' +
                '<td><span class="row-title">' + Layout.escape(r.Book ? r.Book.B_Name : '—') + '</span>' +
                '<span class="row-sub d-block">' + Layout.escape(r.Book ? r.Book.A_Name : '') + '</span></td>' +
                '<td><span class="row-title">' + Layout.escape(r.Member ? r.Member.Name : '—') + '</span></td>' +
                '<td class="text-nowrap">' + DB.prettyDate(r.Issue_On) + '</td>' +
                '<td class="text-nowrap">' + (r.B_Return ? DB.prettyDate(r.B_Return) : '—') + '</td>' +
                '<td>' + status + '</td>' +
                '</tr>';
        }).join('');
    }

    function renderPerformance() {
        const returned = DB.all('book_issue').filter(function (r) { return r.B_Return; });
        let onTime = 0;
        let fineTotal = 0;

        returned.forEach(function (r) {
            const late = Math.max(0, DB.daysBetween(r.Due_On, r.B_Return));
            if (late === 0) onTime++;
            fineTotal += late * DB.FINE_PER_DAY;
        });

        const pct = returned.length ? Math.round((onTime / returned.length) * 100) : 0;

        Layout.setRing(document.getElementById('onTimeRing'), pct);
        document.getElementById('onTimePct').textContent = pct + '%';
        document.getElementById('pReturned').textContent = returned.length;
        document.getElementById('pOnTime').textContent = onTime;
        document.getElementById('pLate').textContent = returned.length - onTime;
        document.getElementById('pFineTotal').textContent = '₹' + fineTotal.toLocaleString('en-IN');
    }

    /* ------------------------------------------------------------------
       7. RANGE TOGGLE
       ------------------------------------------------------------------ */
    document.getElementById('rangeToggle').addEventListener('click', function (e) {
        const btn = e.target.closest('button[data-months]');
        if (!btn) return;
        this.querySelectorAll('button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        months = Number(btn.dataset.months);
        renderCharts();
    });

    /* ------------------------------------------------------------------
       8. CSV EXPORTS
       ------------------------------------------------------------------ */
    document.getElementById('btnExport').addEventListener('click', function () {
        const rows = DB.all('book_issue').slice().sort(function (a, b) { return b.B_Issue - a.B_Issue; });

        const csv = DB.toCsv(rows, [
            { label: 'B_Issue', get: function (r) { return r.B_Issue; } },
            { label: 'Book_ID', get: function (r) { return r.B_ID; } },
            { label: 'Book_Name', get: function (r) { const b = DB.one('books', 'B_ID', r.B_ID); return b ? b.B_Name : ''; } },
            { label: 'Member_ID', get: function (r) { return r.M_ID; } },
            { label: 'Member_Name', get: function (r) { const m = DB.member(r.M_ID); return m ? m.Name : ''; } },
            { label: 'Member_Type', get: function (r) { const m = DB.member(r.M_ID); return m ? m.Type : ''; } },
            { label: 'Issue_On', get: function (r) { return r.Issue_On; } },
            { label: 'Due_On', get: function (r) { return r.Due_On; } },
            { label: 'B_Return', get: function (r) { return r.B_Return || ''; } },
            { label: 'Overdue_Days', get: function (r) { return DB.overdueDays(r); } },
            { label: 'Fine', get: function (r) { return DB.overdueDays(r) * DB.FINE_PER_DAY; } }
        ]);

        DB.downloadCsv('library-report.csv', csv);
        Layout.toast('success', 'CSV downloaded', rows.length + ' transaction(s) exported.');
    });

    document.getElementById('btnExportCat').addEventListener('click', function () {
        const rows = categoryRows();
        const csv = DB.toCsv(rows, [
            { label: 'Category', get: function (r) { return r.Category; } },
            { label: 'Copies', get: function (r) { return r.Copies; } },
            { label: 'Issued', get: function (r) { return r.Issued; } },
            { label: 'Available', get: function (r) { return r.Available; } },
            { label: 'Usage_Percent', get: function (r) { return r.Usage; } },
            { label: 'Value', get: function (r) { return r.Value; } }
        ]);
        DB.downloadCsv('category-breakdown.csv', csv);
        Layout.toast('success', 'CSV downloaded', 'Category breakdown exported.');
    });

    document.getElementById('btnExportOverdue').addEventListener('click', function () {
        const rows = DB.overdueList();
        if (!rows.length) { Layout.toast('info', 'Nothing to export', 'There are no overdue books.'); return; }

        const csv = DB.toCsv(rows, [
            { label: 'B_Issue', get: function (r) { return r.B_Issue; } },
            { label: 'Book', get: function (r) { return r.Book ? r.Book.B_Name : ''; } },
            { label: 'Member', get: function (r) { return r.Member ? r.Member.Name : ''; } },
            { label: 'Code', get: function (r) { return r.Member ? r.Member.Code : ''; } },
            { label: 'Due_On', get: function (r) { return r.Due_On; } },
            { label: 'Overdue_Days', get: function (r) { return r.OverdueDays; } },
            { label: 'Fine', get: function (r) { return r.Fine; } }
        ]);

        DB.downloadCsv('overdue-register.csv', csv);
        Layout.toast('success', 'CSV downloaded', rows.length + ' overdue book(s) exported.');
    });

    document.getElementById('btnPrint').addEventListener('click', function () { window.print(); });

    /* ------------------------------------------------------------------
       9. REDRAW CHARTS AFTER A DARK MODE SWITCH
       ------------------------------------------------------------------ */
    document.addEventListener('lms:themechange', renderCharts);

    /* ------------------------------------------------------------------
       10. START
       ------------------------------------------------------------------ */
    const now = new Date();
    const stamp = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) +
        ' at ' + now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    document.getElementById('genDate').textContent = stamp;
    document.getElementById('printMeta').textContent =
        'Generated on ' + stamp + '  ·  Signed in as ' + user.Name + ' (' + Auth.roleLabel(user.Type) + ')';
    document.getElementById('reportSub').textContent =
        'Every number below is calculated live from the database. Last generated ' + stamp + '.';

    renderHeadline();
    renderCharts();
    renderTopReaders();
    renderCategories();
    renderOverdue();
    renderRecent();
    renderPerformance();

});
