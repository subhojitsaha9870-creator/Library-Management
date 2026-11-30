/* ==========================================================================
   books.js  —  BOOK MANAGEMENT PAGE (full CRUD on the BOOK table)
   --------------------------------------------------------------------------
   Features
       • search box (inside the table), author / status / category / price filters
       • click any column header to sort
       • Add Book, Edit, Delete (with a confirmation dialog) and Issue buttons
       • a "view details" modal that shows the whole record
       • export the filtered list to a CSV file
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    /* ---------- Only an administrator may manage the book table ---------- */
    const user = Layout.init({
        page: 'books',
        title: 'Book Management',
        subtitle: 'BOOK table · ' + DB.all('books').length + ' copies',
        roles: ['admin']
    });
    if (!user) return;

    /* ------------------------------------------------------------------
       1. HELPER: the category prefix inside Sl_No (ENG-0001 -> ENG)
       ------------------------------------------------------------------ */
    function categoryOf(book) { return String(book.Sl_No).split('-')[0]; }

    function rupee(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }

    /* ------------------------------------------------------------------
       2. SMALL COUNTERS ABOVE THE TABLE
       ------------------------------------------------------------------ */
    function renderStats() {
        const s = DB.stats();
        document.getElementById('bookStats').innerHTML = [
            { cls: 'v-navy', label: 'Total Copies', value: s.totalBooks, sub: 'rows in BOOK', icon: 'bi-journals' },
            { cls: 'v-green', label: 'On The Shelf', value: s.availableBooks, sub: 'ready to issue', icon: 'bi-check2-circle' },
            { cls: '', label: 'With Members', value: s.issuedBooks, sub: 'not returned yet', icon: 'bi-journal-arrow-up' },
            { cls: 'v-red', label: 'Overdue', value: s.overdueBooks, sub: 'need a reminder', icon: 'bi-exclamation-triangle' },
            { cls: 'v-navy', label: 'Collection Value', value: rupee(s.collectionValue), sub: 'sum of Price', icon: 'bi-cash-stack' }
        ].map(function (c) {
            return '<div class="mini-stat ' + c.cls + '">' +
                '<div class="d-flex justify-content-between align-items-start">' +
                '<div><p class="ms-label">' + c.label + '</p>' +
                '<p class="ms-value">' + c.value + '</p>' +
                '<p class="ms-sub mb-0">' + c.sub + '</p></div>' +
                '<i class="bi ' + c.icon + ' text-muted-2"></i></div></div>';
        }).join('');
    }

    /* ------------------------------------------------------------------
       3. FILL THE FILTER DROPDOWNS FROM THE DATA ITSELF
       ------------------------------------------------------------------ */
    function fillFilters() {
        const books = DB.all('books');

        const authors = Array.from(new Set(books.map(b => b.A_Name))).sort();
        const cats = Array.from(new Set(books.map(categoryOf))).sort();

        const authorSel = document.getElementById('fAuthor');
        authors.forEach(function (a) {
            const o = document.createElement('option');
            o.value = a; o.textContent = a;
            authorSel.appendChild(o);
        });

        const catSel = document.getElementById('fCategory');
        cats.forEach(function (c) {
            const o = document.createElement('option');
            o.value = c; o.textContent = c + ' books';
            catSel.appendChild(o);
        });
    }

    /* ------------------------------------------------------------------
       4. THE TABLE
       ------------------------------------------------------------------ */
    let table;

    function buildTable() {
        table = Table.create({
            mount: '#bookTable',
            source: function () { return DB.booksWithStatus(); },
            searchOn: ['B_Name', 'A_Name', 'Sl_No', 'B_ID', 'Price'],
            searchPlaceholder: 'Search by title, author or serial number…',
            noun: 'books',
            pageSize: 8,
            sortKey: 'B_ID',
            initialFilters: { author: '', status: '', category: '', maxPrice: 1200 },

            toolbar:
                '<button class="btn btn-light btn-sm" id="tRefresh"><i class="bi bi-arrow-clockwise"></i> Refresh</button>',

            applyFilters: function (rows, f) {
                return rows.filter(function (b) {
                    if (f.author && b.A_Name !== f.author) return false;
                    if (f.status && b.Status !== f.status) return false;
                    if (f.category && categoryOf(b) !== f.category) return false;
                    if (f.maxPrice && Number(b.Price) > Number(f.maxPrice)) return false;
                    return true;
                });
            },

            empty: {
                icon: 'bi-journal-x',
                title: 'No books match your search',
                message: 'Try a different keyword, or reset the filters to see the whole shelf.',
                action: '<button class="btn btn-light" onclick="document.getElementById(\'btnReset\').click()">' +
                    '<i class="bi bi-arrow-counterclockwise"></i> Reset filters</button>'
            },

            columns: [
                {
                    key: 'B_ID', label: 'ID', width: '80px', className: 'text-center',
                    render: function (b) { return '<span class="badge badge-soft-neutral">#' + b.B_ID + '</span>'; }
                },
                {
                    key: 'B_Name', label: 'Book',
                    render: function (b) {
                        return '<div class="book-cell">' + Layout.thumb(b) +
                            '<div style="min-width:0">' +
                            '<span class="row-title">' + Layout.escape(b.B_Name) + '</span>' +
                            '<span class="row-sub">' + Layout.escape(b.A_Name) + '</span>' +
                            '</div></div>';
                    }
                },
                {
                    key: 'Sl_No', label: 'Serial No.',
                    render: function (b) { return '<code style="font-size:.78rem">' + Layout.escape(b.Sl_No) + '</code>'; }
                },
                {
                    key: 'Price', label: 'Price', className: 'text-end',
                    render: function (b) { return '<strong style="color:var(--navy-600)">' + rupee(b.Price) + '</strong>'; }
                },
                {
                    key: 'Status', label: 'Availability',
                    render: function (b) {
                        if (b.Issued && b.IssuedTo) {
                            return Layout.statusBadge(b) +
                                '<div class="row-sub mt-1"><i class="bi bi-person"></i> ' +
                                Layout.escape(b.IssuedTo.Name) + ' · ' + Layout.escape(b.IssuedTo.Code) + '</div>';
                        }
                        return Layout.statusBadge(b) + '<div class="row-sub mt-1">Ready on the shelf</div>';
                    }
                },
                {
                    key: 'actions', label: 'Actions', sortable: false, className: 'text-end', width: '150px',
                    render: function (b) {
                        return '<div class="actions">' +
                            '<button class="act act-view" data-action="view" data-id="' + b.B_ID + '" title="View details"><i class="bi bi-eye"></i></button>' +
                            '<a class="act act-edit" href="edit-book.html?id=' + b.B_ID + '" title="Edit book"><i class="bi bi-pencil"></i></a>' +
                            (b.Issued
                                ? '<button class="act act-ret" data-action="return" data-id="' + b.B_ID + '" title="Mark as returned"><i class="bi bi-arrow-return-left"></i></button>'
                                : '<button class="act act-issue" data-action="issue" data-id="' + b.B_ID + '" title="Issue book"><i class="bi bi-journal-plus"></i></button>') +
                            '<button class="act act-del" data-action="delete" data-id="' + b.B_ID + '" title="Delete book"><i class="bi bi-trash3"></i></button>' +
                            '</div>';
                    }
                }
            ]
        });

        /* the Refresh button that sits inside the table toolbar */
        const tRefresh = document.getElementById('tRefresh');
        if (tRefresh) tRefresh.addEventListener('click', function () {
            table.refresh();
            Layout.toast('info', 'Refreshed', 'The book list is up to date.');
        });
    }

    /* ------------------------------------------------------------------
       5. BUTTON ACTIONS INSIDE THE TABLE
       ------------------------------------------------------------------ */
    Table.on('view', function (id) { openViewModal(Number(id)); });

    Table.on('delete', function (id) { deleteBook(Number(id)); });

    Table.on('issue', function (id) { window.location.href = 'issue-book.html?book=' + id; });

    Table.on('return', function (id) { markReturned(Number(id)); });

    /* ------------------------------------------------------------------
       6. VIEW DETAILS MODAL
       ------------------------------------------------------------------ */
    let viewModal;

    function openViewModal(bookId) {
        const book = DB.booksWithStatus().filter(b => b.B_ID === bookId)[0];
        if (!book) return;

        document.getElementById('viewThumb').innerHTML = Layout.thumb(book);
        document.getElementById('viewModalTitle').textContent = book.B_Name;
        document.getElementById('viewSub').textContent = 'Serial ' + book.Sl_No + ' · category ' + categoryOf(book);

        const holder = book.IssuedTo;
        const open = DB.openIssue(book.B_ID);
        const loanDays = DB.LOAN_DAYS[holder ? holder.Type : 'student'];
        const over = open ? DB.overdueDays(open) : 0;

        document.getElementById('viewBody').innerHTML =
            '<div class="summary-box mb-3">' +
            line('Author', book.A_Name) +
            line('Book ID', book.B_ID) +
            line('Serial number', book.Sl_No) +
            line('Category', categoryOf(book)) +
            line('Price', rupee(book.Price)) +
            line('Status', Layout.statusBadge(book)) +
            '</div>' +

            (holder
                ? '<h5 class="form-section-title"><i class="bi bi-person-check"></i> Issued to</h5>' +
                '<div class="summary-box">' +
                line('Member', holder.Name) +
                line('Code', holder.Code) +
                line('Role', Auth.roleLabel(holder.Type)) +
                line('Issued on', DB.prettyDate(open.Issue_On)) +
                line('Due on', DB.prettyDate(open.Due_On)) +
                line('Loan period', loanDays + ' days') +
                line('Overdue by', over > 0 ? '<span class="text-red">' + over + ' day(s)</span>' : '0 days — on time') +
                '</div>'
                : '<div class="alert-strip alert-good"><i class="bi bi-check-circle-fill"></i>' +
                '<span>This copy is on the shelf and can be issued right away.</span></div>');

        const issueBtn = document.getElementById('viewIssueBtn');
        if (book.Issued) {
            issueBtn.innerHTML = '<i class="bi bi-arrow-return-left"></i> Take return';
            issueBtn.dataset.mode = 'return';
        } else {
            issueBtn.innerHTML = '<i class="bi bi-journal-plus"></i> Issue this book';
            issueBtn.dataset.mode = 'issue';
        }
        issueBtn.dataset.id = book.B_ID;

        if (!viewModal) viewModal = new bootstrap.Modal(document.getElementById('viewModal'));
        viewModal.show();
    }

    function line(label, valueHtml) {
        return '<div class="line"><span>' + label + '</span><span>' + valueHtml + '</span></div>';
    }

    document.getElementById('viewIssueBtn').addEventListener('click', function () {
        const id = Number(this.dataset.id);
        if (this.dataset.mode === 'return') {
            viewModal.hide();
            markReturned(id);
        } else {
            window.location.href = 'issue-book.html?book=' + id;
        }
    });

    /* ------------------------------------------------------------------
       7. DELETE A BOOK
       ------------------------------------------------------------------ */
    function deleteBook(bookId) {
        const book = DB.one('books', 'B_ID', bookId);
        if (!book) return;

        if (DB.isIssued(bookId)) {
            Layout.toast('warn', 'Cannot delete', book.B_Name + ' is still issued. Take the return first.');
            return;
        }

        Layout.confirm({
            title: 'Delete this book?',
            message: '"' + book.B_Name + '" (' + book.Sl_No + ') will be removed from the library permanently.',
            confirmText: 'Delete book',
            danger: true,
            icon: 'bi-trash3'
        }).then(function (yes) {
            if (!yes) return;

            /* also clean up the old issue history rows of this copy */
            const removedHistory = DB.remove('book_issue', function (r) { return String(r.B_ID) === String(bookId); });
            DB.remove('books', function (r) { return String(r.B_ID) === String(bookId); });

            refreshAll();
            Layout.toast('success', 'Book deleted', book.B_Name + ' was removed' +
                (removedHistory ? ' along with ' + removedHistory + ' history record(s)' : '') + '.');
        });
    }

    /* ------------------------------------------------------------------
       8. QUICK RETURN FROM THIS PAGE
       ------------------------------------------------------------------ */
    function markReturned(bookId) {
        const open = DB.openIssue(bookId);
        if (!open) return;
        const book = DB.one('books', 'B_ID', bookId);
        const who = DB.member(open.M_ID);
        const over = DB.overdueDays(open);
        const fine = over * DB.FINE_PER_DAY;

        Layout.confirm({
            title: 'Mark as returned?',
            message: who.Name + ' returns "' + (book ? book.B_Name : 'a book') + '"' +
                (fine ? '. Overdue by ' + over + ' day(s) — fine ₹' + fine + '.' : '.'),
            confirmText: 'Confirm return',
            icon: 'bi-arrow-return-left'
        }).then(function (yes) {
            if (!yes) return;
            DB.update('book_issue', 'B_Issue', open.B_Issue, { B_Return: DB.today() });
            refreshAll();
            Layout.toast('success', 'Book returned',
                (book ? book.B_Name : 'Book') + ' is back on the shelf' + (fine ? ' · fine ₹' + fine : '') + '.');
        });
    }

    /* ------------------------------------------------------------------
       9. EXPORT TO CSV
       ------------------------------------------------------------------ */
    document.getElementById('btnExport').addEventListener('click', function () {
        const rows = table.visibleRows();
        if (!rows.length) { Layout.toast('warn', 'Nothing to export', 'No books match the current filters.'); return; }

        const csv = DB.toCsv(rows, [
            { label: 'B_ID', get: function (r) { return r.B_ID; } },
            { label: 'A_Name', get: function (r) { return r.A_Name; } },
            { label: 'B_Name', get: function (r) { return r.B_Name; } },
            { label: 'Price', get: function (r) { return r.Price; } },
            { label: 'Sl_No', get: function (r) { return r.Sl_No; } },
            { label: 'Status', get: function (r) { return r.Status; } },
            { label: 'Issued_To', get: function (r) { return r.IssuedTo ? r.IssuedTo.Code + ' - ' + r.IssuedTo.Name : ''; } }
        ]);

        DB.downloadCsv('books.csv', csv);
        Layout.toast('success', 'CSV downloaded', rows.length + ' book(s) exported.');
    });

    /* ------------------------------------------------------------------
       10. FILTER EVENTS
       ------------------------------------------------------------------ */
    function refreshAll() {
        renderStats();
        table.refresh();
    }

    document.getElementById('fAuthor').addEventListener('change', function () {
        table.setFilter('author', this.value);
    });
    document.getElementById('fStatus').addEventListener('change', function () {
        table.setFilter('status', this.value);
    });
    document.getElementById('fCategory').addEventListener('change', function () {
        table.setFilter('category', this.value);
    });
    document.getElementById('fPrice').addEventListener('input', function () {
        document.getElementById('fPriceText').textContent = '₹' + this.value;
        table.setFilter('maxPrice', Number(this.value));
    });

    document.getElementById('btnReset').addEventListener('click', function () {
        document.getElementById('fAuthor').value = '';
        document.getElementById('fStatus').value = '';
        document.getElementById('fCategory').value = '';
        document.getElementById('fPrice').value = 1200;
        document.getElementById('fPriceText').textContent = '₹1200';
        table.reset();
    });

    /* ------------------------------------------------------------------
       11. START
       ------------------------------------------------------------------ */
    renderStats();
    fillFilters();
    buildTable();

});
