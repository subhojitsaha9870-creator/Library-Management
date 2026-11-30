/* ==========================================================================
   membership.js  —  MEMBERSHIP MANAGEMENT
   --------------------------------------------------------------------------
   HOW MEMBERSHIP WORKS IN THIS SCHEMA
       MEMBERSHIP(M_ID, Sl_No, Code) holds only the card.
       STUDENT / FACULTY / ADMIN(M_ID, Code, Name, Ph_No, Email) hold the person.
       The two are linked by the shared key M_ID.

       So when the librarian adds a member we must insert TWO rows:
          1. a row in MEMBERSHIP
          2. a row in the person table chosen in the "Member type" dropdown

       That is why the form has both a card section and a personal details
       section — and it is a nice question to expect in a viva.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    Layout.init({
        page: 'membership',
        title: 'Membership',
        subtitle: 'MEMBERSHIP table',
        roles: ['admin']
    });

    let table;
    let modal, profileModal;
    let editingId = null;        // null = adding, otherwise the M_ID being edited

    /* ------------------------------------------------------------------
       1. SUMMARY
       ------------------------------------------------------------------ */
    function renderStats() {
        const members = DB.allMembers();
        const students = members.filter(function (m) { return m.Type === 'student'; }).length;
        const faculty = members.filter(function (m) { return m.Type === 'faculty'; }).length;
        const admins = members.filter(function (m) { return m.Type === 'admin'; }).length;
        const active = DB.currentIssues().length;
        const owing = DB.overdueList().length;

        document.getElementById('memberStats').innerHTML = [
            { cls: 'v-navy', label: 'Total Members', value: members.length, sub: 'rows in MEMBERSHIP', icon: 'bi-people' },
            { cls: '', label: 'Students', value: students, sub: 'STUDENT table', icon: 'bi-mortarboard' },
            { cls: '', label: 'Faculty', value: faculty, sub: 'FACULTY table', icon: 'bi-person-badge' },
            { cls: '', label: 'Admins', value: admins, sub: 'ADMIN table', icon: 'bi-shield-lock' },
            { cls: 'v-red', label: 'With Overdue Books', value: owing, sub: active + ' book(s) out', icon: 'bi-exclamation-triangle' }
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
       2. TABLE
       ------------------------------------------------------------------ */
    function buildTable() {
        table = Table.create({
            mount: '#memberTable',
            source: function () { return DB.allMembers(); },
            searchOn: ['Name', 'Code', 'Ph_No', 'Email', 'Sl_No'],
            searchPlaceholder: 'Search by name, code, phone or email…',
            noun: 'members',
            pageSize: 9,
            sortKey: 'M_ID',
            initialFilters: { type: '' },

            applyFilters: function (rows, f) {
                return f.type ? rows.filter(function (m) { return m.Type === f.type; }) : rows;
            },

            empty: {
                icon: 'bi-person-x',
                title: 'No member matches',
                message: 'Try a different search, or create a new membership card.'
            },

            columns: [
                {
                    key: 'M_ID', label: 'M_ID', width: '78px', className: 'text-center',
                    render: function (m) { return '<span class="badge badge-soft-neutral">#' + m.M_ID + '</span>'; }
                },
                {
                    key: 'Name', label: 'Member',
                    render: function (m) {
                        return '<div class="d-flex align-items-center gap-2">' +
                            '<span class="avatar avatar-sm">' + Auth.initials(m.Name) + '</span>' +
                            '<div><span class="row-title">' + Layout.escape(m.Name) + '</span>' +
                            '<span class="row-sub">' + Layout.escape(m.Email) + '</span></div></div>';
                    }
                },
                {
                    key: 'Code', label: 'Login Code',
                    render: function (m) { return '<code style="font-size:.8rem">' + Layout.escape(m.Code) + '</code>'; }
                },
                {
                    key: 'Type', label: 'Type',
                    render: function (m) {
                        return '<span class="role-tag ' + Layout.roleTagClass(m.Type) + '">' +
                            '<i class="bi ' + Layout.roleTagIcon(m.Type) + '"></i>' + m.Type + '</span>';
                    }
                },
                {
                    key: 'Sl_No', label: 'Card Serial',
                    render: function (m) { return '<code style="font-size:.78rem">' + Layout.escape(m.Sl_No) + '</code>'; }
                },
                {
                    key: 'Ph_No', label: 'Phone',
                    render: function (m) { return '<span class="text-nowrap">' + Layout.escape(m.Ph_No) + '</span>'; }
                },
                {
                    key: 'Books', label: 'Books Held', className: 'text-center',
                    sortValue: function (m) { return DB.activeCountFor(m.M_ID); },
                    render: function (m) {
                        const active = DB.activeCountFor(m.M_ID);
                        const limit = DB.limitFor(m.Type);
                        const full = active >= limit;
                        return '<span class="badge ' + (full ? 'badge-soft-danger' : 'badge-soft-info') + '">' +
                            active + ' / ' + limit + '</span>';
                    }
                },
                {
                    key: 'actions', label: 'Actions', sortable: false, className: 'text-end', width: '140px',
                    render: function (m) {
                        return '<div class="actions">' +
                            '<button class="act act-view" data-action="profile" data-id="' + m.M_ID + '" title="Profile"><i class="bi bi-person-vcard"></i></button>' +
                            '<button class="act act-edit" data-action="edit" data-id="' + m.M_ID + '" title="Edit"><i class="bi bi-pencil"></i></button>' +
                            '<button class="act act-del" data-action="delete" data-id="' + m.M_ID + '" title="Delete"><i class="bi bi-trash3"></i></button>' +
                            '</div>';
                    }
                }
            ]
        });
    }

    /* ------------------------------------------------------------------
       3. ADD / EDIT FORM
       ------------------------------------------------------------------ */
    function nextValues(type) {
        const prefix = { student: 'STU', faculty: 'FAC', admin: 'ADM' }[type];
        const total = DB.all('membership').length;
        return {
            M_ID: DB.nextId('membership', 'M_ID'),
            Sl_No: 'MS-' + String(total + 1).padStart(3, '0'),
            Code: prefix + String(total + 1).padStart(3, '0')
        };
    }

    function openAdd() {
        editingId = null;
        setIgnoreId(null);
        const suggest = nextValues('student');
        document.getElementById('memberModalTitle').textContent = 'New membership';
        document.getElementById('memberModalSub').textContent = 'Creates a MEMBERSHIP row and a matching person row';
        document.getElementById('btnSave').innerHTML = '<i class="bi bi-check-lg"></i> Save Membership';

        validator.reset();
        document.getElementById('M_ID').value = suggest.M_ID;
        document.getElementById('Sl_No').value = suggest.Sl_No;
        document.getElementById('Code').value = suggest.Code;
        document.getElementById('Type').value = 'student';
        document.getElementById('Name').value = '';
        document.getElementById('Ph_No').value = '';
        document.getElementById('Email').value = '';

        modal.show();
        setTimeout(function () { document.getElementById('Name').focus(); }, 420);
    }

    function openEdit(mId) {
        editingId = mId;
        setIgnoreId(mId);
        const m = DB.member(mId);
        if (!m) return;

        document.getElementById('memberModalTitle').textContent = 'Edit membership';
        document.getElementById('memberModalSub').textContent = 'M_ID ' + m.M_ID + ' · ' + m.Code;
        document.getElementById('btnSave').innerHTML = '<i class="bi bi-check-lg"></i> Update Membership';

        validator.reset();
        document.getElementById('M_ID').value = m.M_ID;
        document.getElementById('Sl_No').value = m.Sl_No;
        document.getElementById('Code').value = m.Code;
        document.getElementById('Type').value = m.Type;
        document.getElementById('Name').value = m.Name;
        document.getElementById('Ph_No').value = m.Ph_No;
        document.getElementById('Email').value = m.Email;

        modal.show();
    }

    /* change type -> suggest a matching code prefix */
    document.getElementById('Type').addEventListener('change', function () {
        if (editingId !== null) return;                     // do not overwrite while editing
        const suggest = nextValues(this.value);
        document.getElementById('Code').value = suggest.Code;
        document.getElementById('Sl_No').value = suggest.Sl_No;
        document.getElementById('M_ID').value = suggest.M_ID;
    });

    /* ------------------------------------------------------------------
       4. VALIDATION
       The three "unique" checks must ignore the record we are editing,
       otherwise editing a member would clash with their own row.
       ------------------------------------------------------------------ */
    const RULES = {
        M_ID: {
            required: true, label: 'Membership ID', number: true, min: 1,
            unique: { table: 'membership', key: 'M_ID', ignoreId: null, message: 'This M_ID is already used by another member.' }
        },
        Sl_No: {
            required: true, label: 'Card serial', minlength: 4, maxlength: 15,
            pattern: { re: /^[A-Za-z]{2,4}-\d{2,5}$/, msg: 'Use a format like MS-019.' },
            unique: { table: 'membership', key: 'Sl_No', ignoreId: null, message: 'This card serial number is already issued.' }
        },
        Code: {
            required: true, label: 'Member code', minlength: 4, maxlength: 12,
            pattern: { re: /^[A-Za-z]{3}\d{3,5}$/, msg: 'Codes look like STU001, FAC001 or ADM001.' },
            unique: { table: 'membership', key: 'Code', ignoreId: null, message: 'This member code is already registered.' }
        },
        Name: { required: true, label: 'Full name', minlength: 3, maxlength: 80 },
        Ph_No: { required: true, label: 'Phone number', phone: true },
        Email: { required: true, label: 'Email address', email: true }
    };

    /** Point the uniqueness checks at (or away from) the row being edited. */
    function setIgnoreId(value) {
        RULES.M_ID.unique.ignoreId = value;
        RULES.Sl_No.unique.ignoreId = value;
        RULES.Code.unique.ignoreId = value;
    }

    const validator = Validate.attach('#memberForm', RULES, {
        onValid: function (v) { save(v); }
    });

    /* ------------------------------------------------------------------
       5. SAVE (inserts / updates both tables)
       ------------------------------------------------------------------ */
    function save(v) {
        const btn = document.getElementById('btnSave');
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-lite"></span> Saving…';

        setTimeout(function () {
            const mId = Number(v.M_ID);
            const type = v.Type;
            const personRow = {
                M_ID: mId,
                Code: v.Code.trim().toUpperCase(),
                Name: v.Name.trim(),
                Ph_No: v.Ph_No.trim(),
                Email: v.Email.trim().toLowerCase()
            };
            const cardRow = { M_ID: mId, Sl_No: v.Sl_No.trim().toUpperCase(), Code: v.Code.trim().toUpperCase() };

            if (editingId === null) {
                DB.insert('membership', cardRow);
                DB.insert(type, personRow);            // student / faculty / admin
                Layout.toast('success', 'Membership created',
                    personRow.Name + ' joined as a ' + type + ' (' + personRow.Code + ').');
            } else {
                const old = DB.member(editingId);
                const oldType = old ? old.Type : type;

                DB.update('membership', 'M_ID', editingId, cardRow);

                /* if the type changed, remove the old person row first */
                if (oldType !== type) {
                    DB.remove(oldType, function (r) { return String(r.M_ID) === String(editingId); });
                    DB.insert(type, personRow);
                } else {
                    DB.update(type, 'M_ID', editingId, personRow);
                }
                Layout.toast('success', 'Membership updated', personRow.Name + '\'s card was saved.');
            }

            modal.hide();
            refreshAll();
        }, 550);
    }

    /* ------------------------------------------------------------------
       6. PROFILE MODAL
       ------------------------------------------------------------------ */
    Table.on('profile', function (id) { openProfile(Number(id)); });

    function openProfile(mId) {
        const m = DB.member(mId);
        if (!m) return;

        const history = DB.byId('book_issue', 'M_ID', mId);
        const open = history.filter(function (r) { return !r.B_Return; });
        const fines = open.reduce(function (sum, r) { return sum + DB.overdueDays(r) * DB.FINE_PER_DAY; }, 0);

        document.getElementById('pAvatar').textContent = Auth.initials(m.Name);
        document.getElementById('profileModalTitle').textContent = m.Name;
        document.getElementById('profileModalSub').textContent = m.Code + ' · ' + Auth.roleLabel(m.Type);

        document.getElementById('profileBody').innerHTML =
            '<div class="summary-box mb-3">' +
            line('Membership ID', '#' + m.M_ID) +
            line('Card serial', '<code>' + Layout.escape(m.Sl_No) + '</code>') +
            line('Login code', '<code>' + Layout.escape(m.Code) + '</code>') +
            line('Type', '<span class="role-tag ' + Layout.roleTagClass(m.Type) + '">' + m.Type + '</span>') +
            line('Phone', Layout.escape(m.Ph_No)) +
            line('Email', Layout.escape(m.Email)) +
            '</div>' +
            '<h5 class="form-section-title"><i class="bi bi-journal-text"></i> Borrowing</h5>' +
            '<div class="summary-box">' +
            line('Books held now', open.length + ' / ' + DB.limitFor(m.Type)) +
            line('Loan period', DB.LOAN_DAYS[m.Type] + ' days') +
            line('Total issues', history.length) +
            line('Pending fine', fines ? '<span class="text-red">₹' + fines + '</span>' : '₹0') +
            '</div>';

        profileModal.show();
    }

    function line(label, valueHtml) {
        return '<div class="line"><span>' + label + '</span><span>' + valueHtml + '</span></div>';
    }

    /* ------------------------------------------------------------------
       7. EDIT + DELETE ACTIONS
       ------------------------------------------------------------------ */
    Table.on('edit', function (id) { openEdit(Number(id)); });

    Table.on('delete', function (id) { deleteMember(Number(id)); });

    function deleteMember(mId) {
        const m = DB.member(mId);
        if (!m) return;

        const history = DB.byId('book_issue', 'M_ID', mId);
        const open = history.filter(function (r) { return !r.B_Return; });

        if (open.length) {
            Layout.toast('warn', 'Cannot delete',
                m.Name + ' still has ' + open.length + ' book(s) with them. Take the returns first.');
            return;
        }

        Layout.confirm({
            title: 'Delete this membership?',
            message: m.Name + ' (' + m.Code + ') and ' + history.length +
                ' history record(s) will be removed. This cannot be undone.',
            confirmText: 'Delete member',
            danger: true,
            icon: 'bi-person-x'
        }).then(function (yes) {
            if (!yes) return;

            DB.remove('book_issue', function (r) { return String(r.M_ID) === String(mId); });
            DB.remove(m.Type, function (r) { return String(r.M_ID) === String(mId); });
            DB.remove('membership', function (r) { return String(r.M_ID) === String(mId); });

            refreshAll();
            Layout.toast('success', 'Membership deleted', m.Name + ' was removed.');
        });
    }

    /* ------------------------------------------------------------------
       8. EXPORT
       ------------------------------------------------------------------ */
    function refreshAll() {
        renderStats();
        table.refresh();
    }

    /* a type filter is not in the HTML, so we add it inside the table toolbar */
    function addTypeFilter() {
        const toolbar = document.querySelector('#memberTable .toolbar-end');
        if (!toolbar) return;
        const sel = document.createElement('select');
        sel.className = 'form-select form-select-sm';
        sel.id = 'fMemberType';
        sel.style.width = 'auto';
        sel.innerHTML = '<option value="">All types</option>' +
            '<option value="student">Students</option>' +
            '<option value="faculty">Faculty</option>' +
            '<option value="admin">Admins</option>';
        toolbar.insertBefore(sel, toolbar.firstChild);
        sel.addEventListener('change', function () { table.setFilter('type', this.value); });
    }

    document.getElementById('btnExport').addEventListener('click', function () {
        const rows = table.visibleRows();
        if (!rows.length) { Layout.toast('warn', 'Nothing to export', 'No members match the current search.'); return; }

        const csv = DB.toCsv(rows, [
            { label: 'M_ID', get: function (r) { return r.M_ID; } },
            { label: 'Sl_No', get: function (r) { return r.Sl_No; } },
            { label: 'Code', get: function (r) { return r.Code; } },
            { label: 'Type', get: function (r) { return r.Type; } },
            { label: 'Name', get: function (r) { return r.Name; } },
            { label: 'Ph_No', get: function (r) { return r.Ph_No; } },
            { label: 'Email', get: function (r) { return r.Email; } },
            { label: 'Books_Held', get: function (r) { return DB.activeCountFor(r.M_ID); } }
        ]);

        DB.downloadCsv('memberships.csv', csv);
        Layout.toast('success', 'CSV downloaded', rows.length + ' member(s) exported.');
    });

    document.getElementById('btnAdd').addEventListener('click', openAdd);

    /* ------------------------------------------------------------------
       9. START
       ------------------------------------------------------------------ */
    modal = new bootstrap.Modal(document.getElementById('memberModal'));
    profileModal = new bootstrap.Modal(document.getElementById('profileModal'));

    document.getElementById('memberModal').addEventListener('hidden.bs.modal', function () {
        editingId = null;
        setIgnoreId(null);
        validator.reset();
    });

    renderStats();
    buildTable();
    addTypeFilter();

});
