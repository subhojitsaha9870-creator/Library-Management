/* ==========================================================================
   dashboard.js  —  ADMIN DASHBOARD
   --------------------------------------------------------------------------
   Everything on this page is calculated from db.js, so the numbers are never
   hard coded. Steps:
     1. Build the sidebar + topbar (Layout.init)
     2. Read the statistics (DB.stats)
     3. Animate the counters and progress bars
     4. Draw the availability doughnut chart (Chart.js)
     5. Render recent issues, top books and the overdue list
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    const user = Layout.init({
        page: 'dashboard',
        title: 'Dashboard',
        subtitle: 'Library Management System'
    });
    if (!user) return;                       // not logged in / not allowed

    /* ------------------------------------------------------------------
       GREETING DEPENDING ON THE TIME OF DAY
       ------------------------------------------------------------------ */
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : (hour < 17 ? 'Good afternoon' : 'Good evening');
    const firstName = user.Name.replace(/^Dr\.?\s+/i, '').split(' ')[0];
    document.getElementById('greeting').textContent = part + ', ' + firstName + ' 👋';
    document.getElementById('todayText').textContent =
        new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    /* Students and faculty get a slimmer quick-action list. */
    const isAdmin = user.Type === 'admin';
    const issueBtn = document.getElementById('btnIssue');
    if (!isAdmin) {
        issueBtn.href = 'issue-history.html';
        issueBtn.innerHTML = '<i class="bi bi-clock-history"></i> My History';
    }

    /* ------------------------------------------------------------------
       1. STATISTICS
       ------------------------------------------------------------------ */
    const s = DB.stats();

    document.getElementById('sCopies').textContent = s.totalBooks;
    document.getElementById('sAvailPct').textContent = s.totalBooks ? Math.round((s.availableBooks / s.totalBooks) * 100) : 0;
    document.getElementById('sOverdue').textContent = s.overdueBooks;
    document.getElementById('sStuLimit').textContent = DB.limitFor('student');
    document.getElementById('sFacLimit').textContent = DB.limitFor('faculty');

    const members = Math.max(1, s.totalStudents + s.totalFaculty + s.totalAdmins);
    document.getElementById('barStudents').dataset.pct = Math.round((s.totalStudents / members) * 100) + '';
    document.getElementById('barFaculty').dataset.pct = Math.round((s.totalFaculty / members) * 100) + '';
    document.getElementById('barAvailable').dataset.pct = s.totalBooks ? Math.round((s.availableBooks / s.totalBooks) * 100) + '' : '0';
    document.getElementById('barIssued').dataset.pct = s.totalBooks ? Math.round((s.issuedBooks / s.totalBooks) * 100) + '' : '0';

    /* Put the real numbers into data-count, because that is what the
       count-up animation reads before it starts from zero. */
    document.getElementById('sTotalBooks').dataset.count = s.totalBooks;
    document.getElementById('sAvailable').dataset.count = s.availableBooks;
    document.getElementById('sIssued').dataset.count = s.issuedBooks;
    document.getElementById('sStudents').dataset.count = s.totalStudents;
    document.getElementById('sFaculty').dataset.count = s.totalFaculty;

    /* Animate the big numbers 0 -> value */
    Layout.animateCounters();
    Layout.animateBars();

    /* ------------------------------------------------------------------
       2. COLLECTION SUMMARY
       ------------------------------------------------------------------ */
    const fines = DB.overdueList().reduce((sum, r) => sum + r.Fine, 0);
    const usagePct = s.totalBooks ? Math.round((s.issuedBooks / s.totalBooks) * 100) : 0;

    document.getElementById('sumValue').textContent = '₹' + s.collectionValue.toLocaleString('en-IN');
    document.getElementById('sumIssuedAll').textContent = s.totalIssues;
    document.getElementById('sumReturned').textContent = s.returnedBooks;
    document.getElementById('sumFines').textContent = '₹' + fines.toLocaleString('en-IN');

    Layout.setRing(document.getElementById('usageRing'), usagePct);
    document.getElementById('ringValue').textContent = usagePct + '%';

    /* ------------------------------------------------------------------
       3. AVAILABILITY DOUGHNUT CHART
       ------------------------------------------------------------------ */
    Charts.doughnut('availabilityChart',
        ['Available', 'Issued'],
        [s.availableBooks, s.issuedBooks],
        ['#17a673', '#d98324']
    );

    /* ------------------------------------------------------------------
       4. RECENT BOOK ISSUES TABLE
       ------------------------------------------------------------------ */
    const recent = DB.recentIssues(7);
    const tbody = document.getElementById('recentIssuesBody');

    tbody.innerHTML = recent.map(function (r) {
        const book = r.Book || { B_Name: '(deleted book)', A_Name: '—', B_ID: r.B_ID };
        const who = r.Member || { Name: 'Unknown member', Code: '—' };
        const late = DB.overdueDays(r);

        let status;
        if (r.B_Return) {
            status = '<span class="badge badge-soft-success"><span class="dot"></span> Returned</span>';
        } else if (late > 0) {
            status = '<span class="badge badge-soft-danger"><i class="bi bi-exclamation-triangle"></i> ' + late + 'd late</span>';
        } else {
            status = '<span class="badge badge-soft-warning"><span class="dot"></span> With member</span>';
        }

        return '<tr>' +
            '<td><span class="badge badge-soft-neutral">#' + r.B_Issue + '</span></td>' +
            '<td><div class="book-cell">' + Layout.thumb(book) +
                '<div><span class="row-title">' + Layout.escape(book.B_Name) + '</span>' +
                '<span class="row-sub">' + Layout.escape(book.A_Name) + '</span></div></div></td>' +
            '<td><span class="row-title">' + Layout.escape(who.Name) + '</span>' +
                '<span class="row-sub">' + Layout.escape(who.Code) + '</span></td>' +
            '<td class="text-nowrap">' + DB.prettyDate(r.Issue_On) + '</td>' +
            '<td class="text-nowrap">' + DB.prettyDate(r.Due_On) + '</td>' +
            '<td>' + status + '</td>' +
            '</tr>';
    }).join('');

    if (!recent.length) {
        tbody.innerHTML = '<tr><td colspan="6">' +
            Layout.emptyState('bi-journal-x', 'No issues yet', 'Issued books will appear here.') + '</td></tr>';
    }

    /* ------------------------------------------------------------------
       5. MOST BORROWED BOOKS
       ------------------------------------------------------------------ */
    const top = DB.topBooks(5);
    const maxCount = top.length ? top[0].Count : 1;
    const list = document.getElementById('topBooksList');

    list.innerHTML = top.map(function (t, i) {
        const pct = Math.round((t.Count / maxCount) * 100);
        return '<li class="rank-item">' +
            '<span class="rank-no">' + (i + 1) + '</span>' +
            '<span class="rk-main">' +
                '<span class="rk-name">' + Layout.escape(t.Book.B_Name) + '</span>' +
                '<span class="rk-track"><span class="rk-fill" data-pct="' + pct + '"></span></span>' +
            '</span>' +
            '<span class="rk-val">' + t.Count + '</span>' +
            '</li>';
    }).join('');

    Layout.animateBars(list);

    /* ------------------------------------------------------------------
       6. QUICK ACTIONS
       ------------------------------------------------------------------ */
    const actions = isAdmin ? [
        { icon: 'bi-journal-plus', text: 'Issue Book', href: 'issue-book.html' },
        { icon: 'bi-journal-check', text: 'Return Book', href: 'return-book.html' },
        { icon: 'bi-journal-plus', text: 'Add New Book', href: 'add-book.html' },
        { icon: 'bi-people', text: 'Memberships', href: 'membership.html' },
        { icon: 'bi-mortarboard', text: 'Students', href: 'students.html' },
        { icon: 'bi-bar-chart-line', text: 'Reports', href: 'reports.html' }
    ] : [
        { icon: 'bi-search', text: 'Search Books', href: 'view-books.html' },
        { icon: 'bi-clock-history', text: 'My History', href: 'issue-history.html' },
        { icon: 'bi-grid-1x2', text: 'Dashboard', href: 'dashboard.html' }
    ];

    document.getElementById('quickActions').innerHTML = actions.map(function (a) {
        return '<a href="' + a.href + '" class="quick-action">' +
            '<i class="bi ' + a.icon + '"></i><span>' + a.text + '</span></a>';
    }).join('');

    /* ------------------------------------------------------------------
       7. OVERDUE ALERT LIST
       ------------------------------------------------------------------ */
    const overdue = DB.overdueList().slice(0, 4);
    const oList = document.getElementById('overdueList');

    if (!overdue.length) {
        oList.innerHTML =
            '<div class="alert-strip alert-good"><i class="bi bi-check-circle-fill"></i>' +
            '<span>Every book is on time. Nice work!</span></div>';
    } else {
        oList.innerHTML = overdue.map(function (r) {
            return '<a href="return-book.html" class="d-flex align-items-center gap-2 p-2 rounded text-decoration-none" ' +
                'style="border:1px solid var(--border-soft)">' +
                '<i class="bi bi-hourglass-bottom text-red"></i>' +
                '<span class="flex-grow-1" style="min-width:0">' +
                    '<strong class="d-block text-truncate" style="font-size:.8rem;color:var(--ink)">' +
                        Layout.escape(r.Member ? r.Member.Name : 'Member') + '</strong>' +
                    '<span class="row-sub">' + Layout.escape(r.Book ? r.Book.B_Name : 'Book') + '</span>' +
                '</span>' +
                '<span class="badge badge-soft-danger">' + r.OverdueDays + 'd</span>' +
                '</a>';
        }).join('');
    }

    /* ------------------------------------------------------------------
       8. REDRAW THE CHART IF THE USER SWITCHES DARK MODE
       ------------------------------------------------------------------ */
    document.addEventListener('lms:themechange', function () {
        const fresh = DB.stats();
        Charts.doughnut('availabilityChart', ['Available', 'Issued'],
            [fresh.availableBooks, fresh.issuedBooks], ['#17a673', '#d98324']);
    });

});
