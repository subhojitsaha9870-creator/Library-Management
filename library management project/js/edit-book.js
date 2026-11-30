/* ==========================================================================
   edit-book.js  —  EDIT AN EXISTING BOOK
   --------------------------------------------------------------------------
   This page is almost identical to add-book.html. The differences are:
     • the record is read from the URL (?id=3) and the form is filled in
     • the Book ID field is locked because it is the primary key
     • the "unique" checks ignore this book's own ID, so saving does not
       clash with the record we are editing
     • there is also a Delete button and a small history panel

   The two pages share the same markup, which makes them easy to explain
   side by side during a viva.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    Layout.init({
        page: 'books',
        title: 'Edit Book',
        subtitle: 'Update an existing BOOK record',
        roles: ['admin']
    });

    /* ------------------------------------------------------------------
       1. WHICH BOOK? (the id comes from the address bar)
       ------------------------------------------------------------------ */
    const bookId = Number(new URLSearchParams(window.location.search).get('id'));
    const book = bookId ? DB.one('books', 'B_ID', bookId) : null;

    /* Nothing to edit -> show a friendly error and go back */
    if (!book) {
        Layout.toast('error', 'Book not found', 'That book does not exist any more.');
        setTimeout(function () { window.location.replace('books.html'); }, 1200);
        return;
    }

    document.getElementById('idChip').textContent = '#' + book.B_ID;
    document.getElementById('editSubtitle').textContent = 'Editing "' + book.B_Name + '" · serial ' + book.Sl_No;

    /* ------------------------------------------------------------------
       2. FILL THE FORM WITH THE CURRENT VALUES
       ------------------------------------------------------------------ */
    const fields = ['B_ID', 'B_Name', 'A_Name', 'Price', 'Sl_No'];

    function fillForm(record) {
        fields.forEach(function (f) { document.getElementById(f).value = record[f]; });
        updatePreview();
        renderHistory();
    }

    /* Author suggestions */
    (function fillAuthors() {
        const names = Array.from(new Set(DB.all('books').map(b => b.A_Name)))
            .sort()
            .filter(n => n !== book.A_Name);
        document.getElementById('authorList').innerHTML =
            names.map(n => '<option value="' + Layout.escape(n) + '"></option>').join('');
    })();

    /* ------------------------------------------------------------------
       3. LIVE PREVIEW + STATUS
       ------------------------------------------------------------------ */
    function updatePreview() {
        const name = document.getElementById('B_Name').value.trim();
        const author = document.getElementById('A_Name').value.trim();
        const price = document.getElementById('Price').value.trim();
        const serial = document.getElementById('Sl_No').value.trim();
        const id = document.getElementById('B_ID').value.trim();

        document.getElementById('prevName').textContent = name || book.B_Name;
        document.getElementById('prevAuthor').textContent = author || book.A_Name;
        document.getElementById('prevPrice').textContent = price ? '₹' + Number(price).toLocaleString('en-IN') : '₹0';
        document.getElementById('prevSerial').textContent = serial || book.Sl_No;
        document.getElementById('prevThumb').className = 'book-thumb tone-' + ((Number(id) || 0) % 5);

        const issued = DB.isIssued(book.B_ID);
        document.getElementById('prevStatus').innerHTML = issued
            ? '<span class="badge badge-soft-warning"><span class="dot"></span> Issued</span>'
            : '<span class="badge badge-soft-success"><span class="dot"></span> Available</span>';
    }

    fields.forEach(function (id) {
        document.getElementById(id).addEventListener('input', updatePreview);
    });

    /* ------------------------------------------------------------------
       4. WARNING BANNER IF THE COPY IS STILL WITH A MEMBER
       ------------------------------------------------------------------ */
    (function issuedBanner() {
        const open = DB.openIssue(book.B_ID);
        if (!open) return;
        const who = DB.member(open.M_ID);
        const late = DB.overdueDays(open);

        document.getElementById('issuedWarning').classList.remove('d-none');
        document.getElementById('issuedWarningText').innerHTML =
            'This copy is currently issued to <strong>' + Layout.escape(who ? who.Name : 'a member') +
            '</strong> (' + Layout.escape(who ? who.Code : '—') + '), due on <strong>' +
            DB.prettyDate(open.Due_On) + '</strong>' +
            (late ? ' — <span class="text-red">' + late + ' day(s) overdue</span>' : '') + '.';
    })();

    /* ------------------------------------------------------------------
       5. HISTORY PANEL
       ------------------------------------------------------------------ */
    function renderHistory() {
        const rows = DB.byId('book_issue', 'B_ID', book.B_ID)
            .sort(function (a, b) { return b.B_Issue - a.B_Issue; });

        if (!rows.length) {
            document.getElementById('historyBox').innerHTML =
                '<p class="text-muted-2 mb-0" style="font-size:.84rem">' +
                '<i class="bi bi-clock-history"></i> This copy has never been issued.</p>';
            return;
        }

        document.getElementById('historyBox').innerHTML = '<ul class="rank-list">' +
            rows.map(function (r) {
                const who = DB.member(r.M_ID);
                const late = r.B_Return ? 0 : DB.overdueDays(r);
                const badge = r.B_Return
                    ? '<span class="badge badge-soft-success">Returned</span>'
                    : (late ? '<span class="badge badge-soft-danger">' + late + 'd late</span>'
                            : '<span class="badge badge-soft-warning">With member</span>');

                return '<li class="rank-item">' +
                    '<span class="rank-no">' + r.B_Issue + '</span>' +
                    '<span class="rk-main">' +
                        '<span class="rk-name">' + Layout.escape(who ? who.Name : 'Unknown') + '</span>' +
                        '<span class="row-sub">' + DB.prettyDate(r.Issue_On) + ' &rarr; ' +
                            (r.B_Return ? DB.prettyDate(r.B_Return) : 'not returned') + '</span>' +
                    '</span>' + badge + '</li>';
            }).join('') + '</ul>';
    }

    /* ------------------------------------------------------------------
       6. VALIDATION  (same rules as add-book, but each "unique" check
          ignores this book's own row)
       ------------------------------------------------------------------ */
    const validator = Validate.attach('#bookForm', {
        B_ID: { required: true, label: 'Book ID', number: true, min: 1 },
        B_Name: { required: true, label: 'Book title', minlength: 2, maxlength: 120 },
        A_Name: { required: true, label: 'Author', minlength: 2, maxlength: 80 },
        Price: { required: true, label: 'Price', number: true, positive: true, max: 99999 },
        Sl_No: {
            required: true,
            label: 'Serial number',
            minlength: 4,
            maxlength: 20,
            pattern: { re: /^[A-Za-z]{2,5}-\d{2,5}$/, msg: 'Use the format CAT-0001 (letters, hyphen, numbers).' },
            unique: {
                table: 'books',
                key: 'Sl_No',
                ignoreId: book.B_ID,                 // do not clash with itself
                message: 'Another copy already uses this serial number.'
            }
        }
    }, {
        onValid: function (values) { save(values); }
    });

    /* ------------------------------------------------------------------
       7. SAVE
       ------------------------------------------------------------------ */
    function save(values) {
        const btn = document.getElementById('btnSave');
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-lite"></span> Updating…';

        setTimeout(function () {
            DB.update('books', 'B_ID', book.B_ID, {
                A_Name: values.A_Name.trim(),
                B_Name: values.B_Name.trim(),
                Price: Number(values.Price),
                Sl_No: values.Sl_No.trim().toUpperCase()
            });

            Layout.toast('success', 'Book updated', '"' + values.B_Name.trim() + '" was saved.');
            setTimeout(function () { window.location.href = 'books.html'; }, 900);
        }, 500);
    }

    /* ------------------------------------------------------------------
       8. REVERT / DELETE
       ------------------------------------------------------------------ */
    document.getElementById('btnRevert').addEventListener('click', function () {
        validator.reset();
        fillForm(book);
        Layout.toast('info', 'Changes reverted', 'The form shows the saved values again.');
    });

    document.getElementById('btnDelete').addEventListener('click', function () {
        if (DB.isIssued(book.B_ID)) {
            Layout.toast('warn', 'Cannot delete', 'This copy is still issued. Take the return first.');
            return;
        }

        Layout.confirm({
            title: 'Delete "' + book.B_Name + '"?',
            message: 'The book and its ' + DB.byId('book_issue', 'B_ID', book.B_ID).length +
                ' history record(s) will be removed permanently.',
            confirmText: 'Delete book',
            danger: true,
            icon: 'bi-trash3'
        }).then(function (yes) {
            if (!yes) return;
            DB.remove('book_issue', function (r) { return String(r.B_ID) === String(book.B_ID); });
            DB.remove('books', function (r) { return String(r.B_ID) === String(book.B_ID); });
            Layout.toast('success', 'Book deleted', book.B_Name + ' was removed from the library.');
            setTimeout(function () { window.location.href = 'books.html'; }, 900);
        });
    });

    /* ------------------------------------------------------------------
       9. START
       ------------------------------------------------------------------ */
    fillForm(book);

});
