/* ==========================================================================
   add-book.js  —  ADD A NEW BOOK
   --------------------------------------------------------------------------
   1. Suggest the next free Book ID and the next serial number
   2. Live preview of the book card while typing
   3. Validate everything with validation.js (including "is this ID free?")
   4. Insert the row into the BOOK table and go back to the book list
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    Layout.init({
        page: 'books',
        title: 'Add Book',
        subtitle: 'New record in the BOOK table',
        roles: ['admin']
    });

    const form = document.getElementById('bookForm');

    /* ------------------------------------------------------------------
       1. AUTOFILL: next free Book ID + a suggested serial number
       ------------------------------------------------------------------ */
    function suggestValues() {
        const nextId = DB.nextId('books', 'B_ID');
        document.getElementById('B_ID').value = nextId;

        /* Serial looks like ENG-0025, so the number is the running count + 1 */
        const total = DB.all('books').length;
        document.getElementById('Sl_No').placeholder = 'ENG-' + String(total + 1).padStart(4, '0');
    }

    /* Suggestion list of authors already present in the library */
    (function fillAuthors() {
        const list = document.getElementById('authorList');
        const names = Array.from(new Set(DB.all('books').map(b => b.A_Name))).sort();
        list.innerHTML = names.map(n => '<option value="' + Layout.escape(n) + '"></option>').join('');
    })();

    /* ------------------------------------------------------------------
       2. LIVE PREVIEW
       ------------------------------------------------------------------ */
    function updatePreview() {
        const name = document.getElementById('B_Name').value.trim();
        const author = document.getElementById('A_Name').value.trim();
        const price = document.getElementById('Price').value.trim();
        const serial = document.getElementById('Sl_No').value.trim();
        const id = document.getElementById('B_ID').value.trim();

        document.getElementById('prevName').textContent = name || 'Book title';
        document.getElementById('prevAuthor').textContent = author || 'Author name';
        document.getElementById('prevPrice').textContent = price ? '₹' + Number(price).toLocaleString('en-IN') : '₹0';
        document.getElementById('prevSerial').textContent = serial || 'SL-0000';

        /* pick a cover colour from the Book ID */
        const tone = (Number(id) || 0) % 5;
        document.getElementById('prevThumb').className = 'book-thumb tone-' + tone;
    }

    ['B_ID', 'B_Name', 'A_Name', 'Price', 'Sl_No'].forEach(function (id) {
        document.getElementById(id).addEventListener('input', updatePreview);
    });

    /* ------------------------------------------------------------------
       3. VALIDATION RULES
       ------------------------------------------------------------------ */
    const validator = Validate.attach('#bookForm', {
        B_ID: {
            required: true,
            label: 'Book ID',
            number: true,
            min: 1,
            unique: {
                table: 'books',
                key: 'B_ID',
                message: 'This Book ID is already used by another copy.'
            }
        },
        B_Name: {
            required: true,
            label: 'Book title',
            minlength: 2,
            maxlength: 120
        },
        A_Name: {
            required: true,
            label: 'Author',
            minlength: 2,
            maxlength: 80
        },
        Price: {
            required: true,
            label: 'Price',
            number: true,
            positive: true,
            max: 99999
        },
        Sl_No: {
            required: true,
            label: 'Serial number',
            minlength: 4,
            maxlength: 20,
            pattern: {
                re: /^[A-Za-z]{2,5}-\d{2,5}$/,
                msg: 'Use the format CAT-0001 (letters, hyphen, numbers).'
            },
            unique: {
                table: 'books',
                key: 'Sl_No',
                message: 'This serial number is already used by another copy.'
            }
        }
    }, {
        onValid: function (values) { saveBook(values); }
    });

    /* ------------------------------------------------------------------
       4. SAVE
       ------------------------------------------------------------------ */
    function saveBook(values) {
        const btn = document.getElementById('btnSave');
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-lite"></span> Saving…';

        setTimeout(function () {
            const record = {
                B_ID: Number(values.B_ID),
                A_Name: values.A_Name.trim(),
                B_Name: values.B_Name.trim(),
                Price: Number(values.Price),
                Sl_No: values.Sl_No.trim().toUpperCase()
            };

            DB.insert('books', record);

            Layout.toast('success', 'Book added',
                '"' + record.B_Name + '" is now on the shelf (ID ' + record.B_ID + ').');

            /* Let the toast be seen, then go back to the list */
            setTimeout(function () { window.location.href = 'books.html'; }, 900);
        }, 500);
    }

    /* ------------------------------------------------------------------
       5. SAMPLE DATA BUTTON (handy while demonstrating)
       ------------------------------------------------------------------ */
    const SAMPLES = [
        ['The Pragmatic Programmer', 'Andrew Hunt', 850],
        ['Introduction to Algorithms', 'Cormen', 1150],
        ['Clean Architecture', 'Robert C. Martin', 720],
        ['Database System Concepts', 'Abraham Silberschatz', 980]
    ];
    let sampleIndex = 0;

    document.getElementById('btnFill').addEventListener('click', function () {
        const s = SAMPLES[sampleIndex % SAMPLES.length];
        sampleIndex++;

        const total = DB.all('books').length;
        document.getElementById('B_ID').value = DB.nextId('books', 'B_ID');
        document.getElementById('B_Name').value = s[0];
        document.getElementById('A_Name').value = s[1];
        document.getElementById('Price').value = s[2];
        document.getElementById('Sl_No').value = 'GEN-' + String(total + 1).padStart(4, '0');

        validator.reset();
        updatePreview();
    });

    /* Reset should bring the suggestions back too */
    form.addEventListener('reset', function () {
        setTimeout(function () { suggestValues(); updatePreview(); }, 0);
    });

    /* ------------------------------------------------------------------
       6. START
       ------------------------------------------------------------------ */
    suggestValues();
    updatePreview();

});
