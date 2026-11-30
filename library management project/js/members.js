/* ==========================================================================
   members.js  —  SHARED ENGINE FOR THE STUDENT / FACULTY / ADMIN PAGES
   --------------------------------------------------------------------------
   One script, three pages. The page tells us which table to work on and we
   adapt every label, icon, code prefix and loan rule from that.

       page                 table     prefix   loan   limit
       -------------------  --------  -------  -----  -----
       students.html        student   STU      14 d   3 books
       faculty.html         faculty   FAC      30 d   6 books
       admins.html          admin     ADM      60 d   10 books
   ========================================================================== */

const MembersPage = (function () {

    /* ------------------------------------------------------------------
       SETTINGS FOR EACH TYPE
       ------------------------------------------------------------------ */
    const CONFIG = {
        student: {
            table: 'student',
            prefix: 'STU',
            pageId: 'students',
            singular: 'Student',
            plural: 'Students',
            icon: 'bi-mortarboard',
            accent: 'bg-navy',
            roleLabel: 'Student'
        },
        faculty: {
            table: 'faculty',
            prefix: 'FAC',
            pageId: 'faculty',
            singular: 'Faculty Member',
            plural: 'Faculty',
            icon: 'bi-person-badge',
            accent: 'bg-purple',
            roleLabel: 'Faculty'
        },
        admin: {
            table: 'admin',
            prefix: 'ADM',
            pageId: 'admins',
            singular: 'Administrator',
            plural: 'Administrators',
            icon: 'bi-shield-lock',
            accent: 'bg-gold',
            roleLabel: 'Administrator'
        }
    };

    /* ------------------------------------------------------------------
       START
       ------------------------------------------------------------------ */
    function start(type) {
        document.addEventListener('DOMContentLoaded', function () {
            boot(CONFIG[type] ? type : 'student');
        });
    }

    function boot(type) {
        const cfg = CONFIG[type];

        Layout.init({
            page: cfg.pageId,
            title: cfg.plural,
            subtitle: cfg.table.toUpperCase() + ' table',
            roles: ['admin']
        });

        let table;
        let modal, profileModal;
        let editingId = null;

        const rules = {
            M_ID: {
                required: true, label: 'M_ID', number: true, min: 1,
                unique: { table: cfg.table, key: 'M_ID', ignoreId: null, message: 'This M_ID is already used.' }
            },
            Code: {
                required: true, label: 'Member code', minlength: 4, maxlength: 12,
                pattern: {
                    re: new RegExp('^' + cfg.prefix + '\\d{3,5}$'),
                    msg: cfg.prefix + ' codes look like ' + cfg.prefix + '001.'
                },
                unique: { table: cfg.table, key: 'Code', ignoreId: null, message: 'This code is already registered.' }
            },
            Name: { required: true, label: 'Full name', minlength: 3, maxlength: 80 },
            Ph_No: { required: true, label: 'Phone number', phone: true },
            Email: {
                required: true, label: 'Email address', email: true,
                unique: { table: cfg.table, key: 'Email', ignoreId: null, message: 'This email is already registered.' }
            }
        };

        function setIgnoreId(v) {
            rules.M_ID.unique.ignoreId = v;
            rules.Code.unique.ignoreId = v;
            rules.Email.unique.ignoreId = v;
        }

        /* ---------------- labels in the modal ---------------- */
        document.getElementById('personModalTitle').textContent = 'Add ' + cfg.singular.toLowerCase();
        document.getElementById('personModalSub').textContent = cfg.table.toUpperCase() + ' table · prefix ' + cfg.prefix;
        document.getElementById('btnSave').innerHTML = '<i class="bi bi-check-lg"></i> Save ' + cfg.singular;
        document.querySelector('#personModal .modal-icon').className = 'modal-icon ' + cfg.accent;
        document.querySelector('#personModal .modal-icon i').className = 'bi ' + cfg.icon;
        document.getElementById('membershipHint').textContent =
            'M_ID is the shared primary key, so a MEMBERSHIP row with the same M_ID is needed for the record to be valid.';

        /* ---------------- summary counters ---------------- */
        function renderStats() {
            const rows = DB.membersOfType(type);
            const holding = rows.filter(function (m) { return DB.activeCountFor(m.M_ID) > 0; });
            const overdue = rows.filter(function (m) {
                return DB.byId('book_issue', 'M_ID', m.M_ID).some(function (r) { return !r.B_Return && DB.overdueDays(r) > 0; });
            });
            const atLimit = rows.filter(function (m) { return DB.activeCountFor(m.M_ID) >= DB.limitFor(type); });
            const avg = rows.length
                ? Math.round(rows.reduce(function (s, m) { return s + DB.activeCountFor(m.M_ID); }, 0) / rows.length)
                : 0;

            document.getElementById('personStats').innerHTML = [
                { cls: 'v-navy', label: 'Total ' + cfg.plural, value: rows.length, sub: 'rows in ' + cfg.table.toUpperCase(), icon: cfg.icon },
                { cls: '', label: 'Holding Books', value: holding.length, sub: 'books out now', icon: 'bi-journal-arrow-up' },
                { cls: '', label: 'Avg Books Held', value: avg, sub: 'per member', icon: 'bi-graph-up' },
                { cls: 'v-red', label: 'With Overdue', value: overdue.length, sub: 'need a reminder', icon: 'bi-exclamation-triangle' },
                { cls: '', label: 'At Limit', value: atLimit.length, sub: 'limit ' + DB.limitFor(type) + ' books', icon: 'bi-slash-circle' }
            ].map(function (c) {
                return '<div class="mini-stat ' + c.cls + '">' +
                    '<div class="d-flex justify-content-between align-items-start">' +
                    '<div><p class="ms-label">' + c.label + '</p>' +
                    '<p class="ms-value">' + c.value + '</p>' +
                    '<p class="ms-sub mb-0">' + c.sub + '</p></div>' +
                    '<i class="bi ' + c.icon + ' text-muted-2"></i></div></div>';
            }).join('');
        }

        /* ---------------- the table ---------------- */
        function buildTable() {
            table = Table.create({
                mount: '#personTable',
                source: function () { return DB.membersOfType(type); },
                searchOn: ['Name', 'Code', 'Ph_No', 'Email'],
                searchPlaceholder: 'Search by name, code, phone or email…',
                noun: cfg.plural.toLowerCase(),
                pageSize: 9,
                sortKey: 'M_ID',
                initialFilters: { books: '', prefix: '' },

                applyFilters: function (rows, f) {
                    return rows.filter(function (m) {
                        const held = DB.activeCountFor(m.M_ID);
                        const limit = DB.limitFor(type);
                        const hasOverdue = DB.byId('book_issue', 'M_ID', m.M_ID)
                            .some(function (r) { return !r.B_Return && DB.overdueDays(r) > 0; });

                        if (f.books === 'holding' && held === 0) return false;
                        if (f.books === 'free' && held > 0) return false;
                        if (f.books === 'overdue' && !hasOverdue) return false;
                        if (f.books === 'full' && held < limit) return false;
                        if (f.prefix && String(m.Code).indexOf(f.prefix) !== 0) return false;
                        return true;
                    });
                },

                empty: {
                    icon: cfg.icon,
                    title: 'No ' + cfg.plural.toLowerCase() + ' found',
                    message: 'Try another search, or add a new record.'
                },

                columns: [
                    {
                        key: 'M_ID', label: 'M_ID', width: '78px', className: 'text-center',
                        render: function (m) { return '<span class="badge badge-soft-neutral">#' + m.M_ID + '</span>'; }
                    },
                    {
                        key: 'Name', label: cfg.singular,
                        render: function (m) {
                            return '<div class="d-flex align-items-center gap-2">' +
                                '<span class="avatar avatar-sm">' + Auth.initials(m.Name) + '</span>' +
                                '<div><span class="row-title">' + Layout.escape(m.Name) + '</span>' +
                                '<span class="row-sub">' + Layout.escape(m.Email) + '</span></div></div>';
                        }
                    },
                    {
                        key: 'Code', label: 'Code',
                        render: function (m) { return '<code style="font-size:.8rem">' + Layout.escape(m.Code) + '</code>'; }
                    },
                    {
                        key: 'Ph_No', label: 'Phone', className: 'text-nowrap',
                        render: function (m) { return Layout.escape(m.Ph_No); }
                    },
                    {
                        key: 'Sl_No', label: 'Card Serial',
                        render: function (m) { return '<code style="font-size:.78rem">' + Layout.escape(m.Sl_No || '—') + '</code>'; }
                    },
                    {
                        key: 'Books', label: 'Books Held', className: 'text-center',
                        sortValue: function (m) { return DB.activeCountFor(m.M_ID); },
                        render: function (m) {
                            const held = DB.activeCountFor(m.M_ID);
                            const limit = DB.limitFor(type);
                            return '<span class="badge ' + (held >= limit ? 'badge-soft-danger' : 'badge-soft-info') + '">' +
                                held + ' / ' + limit + '</span>';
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

        /* ---------------- add / edit ---------------- */
        function nextValues() {
            const rows = DB.all('membership');
            const next = rows.length + 1;
            return {
                M_ID: DB.nextId('membership', 'M_ID'),
                Code: cfg.prefix + String(next).padStart(3, '0')
            };
        }

        function openAdd() {
            editingId = null;
            setIgnoreId(null);
            const s = nextValues();

            document.getElementById('M_ID').value = s.M_ID;
            document.getElementById('Code').value = s.Code;
            document.getElementById('Name').value = '';
            document.getElementById('Ph_No').value = '';
            document.getElementById('Email').value = '';
            document.getElementById('makeMembership').checked = true;
            document.getElementById('makeMembership').closest('.form-check').classList.remove('d-none');

            modal.show();
            setTimeout(function () { document.getElementById('Name').focus(); }, 420);
        }

        function openEdit(mId) {
            editingId = mId;
            setIgnoreId(mId);
            const m = DB.member(mId);
            if (!m || m.Type !== type) return;

            document.getElementById('M_ID').value = m.M_ID;
            document.getElementById('Code').value = m.Code;
            document.getElementById('Name').value = m.Name;
            document.getElementById('Ph_No').value = m.Ph_No;
            document.getElementById('Email').value = m.Email;
            document.getElementById('makeMembership').checked = true;

            modal.show();
        }

        Table.on('edit', function (id) { openEdit(Number(id)); });

        /* ---------------- validation + save ---------------- */
        const validator = Validate.attach('#personForm', rules, {
            onValid: function (v) { save(v); }
        });

        function save(v) {
            const btn = document.getElementById('btnSave');
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner-lite"></span> Saving…';

            setTimeout(function () {
                const mId = Number(v.M_ID);
                const row = {
                    M_ID: mId,
                    Code: v.Code.trim().toUpperCase(),
                    Name: v.Name.trim(),
                    Ph_No: v.Ph_No.trim(),
                    Email: v.Email.trim().toLowerCase()
                };

                if (editingId === null) {
                    DB.insert(cfg.table, row);

                    /* the MEMBERSHIP row is mandatory because M_ID is a foreign key */
                    if (document.getElementById('makeMembership').checked) {
                        const total = DB.all('membership').length;
                        DB.insert('membership', {
                            M_ID: mId,
                            Sl_No: 'MS-' + String(total + 1).padStart(3, '0'),
                            Code: row.Code
                        });
                    }

                    Layout.toast('success', cfg.singular + ' added',
                        row.Name + ' (' + row.Code + ') is now a member of the library.');
                } else {
                    DB.update(cfg.table, 'M_ID', editingId, row);
                    DB.update('membership', 'M_ID', editingId, { Code: row.Code });
                    Layout.toast('success', cfg.singular + ' updated', row.Name + '\'s record was saved.');
                }

                modal.hide();
                refreshAll();
            }, 550);
        }

        /* ---------------- profile ---------------- */
        Table.on('profile', function (id) { openProfile(Number(id)); });

        function openProfile(mId) {
            const m = DB.member(mId);
            if (!m) return;

            const history = DB.byId('book_issue', 'M_ID', mId);
            const open = history.filter(function (r) { return !r.B_Return; });
            const fines = open.reduce(function (s, r) { return s + DB.overdueDays(r) * DB.FINE_PER_DAY; }, 0);

            document.getElementById('pAvatar').textContent = Auth.initials(m.Name);
            document.getElementById('profileModalTitle').textContent = m.Name;
            document.getElementById('profileModalSub').textContent = m.Code + ' · ' + cfg.roleLabel;

            document.getElementById('profileBody').innerHTML =
                '<div class="summary-box">' +
                line('M_ID', '#' + m.M_ID) +
                line('Member code', '<code>' + Layout.escape(m.Code) + '</code>') +
                line('Card serial', '<code>' + Layout.escape(m.Sl_No || '—') + '</code>') +
                line('Phone', Layout.escape(m.Ph_No)) +
                line('Email', Layout.escape(m.Email)) +
                line('Books held', open.length + ' / ' + DB.limitFor(type)) +
                line('Loan period', DB.LOAN_DAYS[type] + ' days') +
                line('Total issues', history.length) +
                line('Pending fine', fines ? '<span class="text-red">₹' + fines + '</span>' : '₹0') +
                '</div>';

            document.getElementById('pEdit').href = 'javascript:void(0)';
            document.getElementById('pEdit').onclick = function () {
                profileModal.hide();
                setTimeout(function () { openEdit(mId); }, 320);
            };

            profileModal.show();
        }

        function line(label, valueHtml) {
            return '<div class="line"><span>' + label + '</span><span>' + valueHtml + '</span></div>';
        }

        /* ---------------- delete ---------------- */
        Table.on('delete', function (id) { deletePerson(Number(id)); });

        function deletePerson(mId) {
            const m = DB.member(mId);
            if (!m) return;

            const open = DB.byId('book_issue', 'M_ID', mId).filter(function (r) { return !r.B_Return; });
            if (open.length) {
                Layout.toast('warn', 'Cannot delete',
                    m.Name + ' still has ' + open.length + ' book(s). Take the returns first.');
                return;
            }

            Layout.confirm({
                title: 'Delete ' + cfg.singular.toLowerCase() + '?',
                message: m.Name + ' (' + m.Code + ') and their membership card will be removed permanently.',
                confirmText: 'Delete record',
                danger: true,
                icon: 'bi-person-x'
            }).then(function (yes) {
                if (!yes) return;

                const history = DB.byId('book_issue', 'M_ID', mId).length;
                DB.remove('book_issue', function (r) { return String(r.M_ID) === String(mId); });
                DB.remove(cfg.table, function (r) { return String(r.M_ID) === String(mId); });
                DB.remove('membership', function (r) { return String(r.M_ID) === String(mId); });

                refreshAll();
                Layout.toast('success', 'Record deleted',
                    m.Name + ' was removed' + (history ? ' with ' + history + ' history row(s)' : '') + '.');
            });
        }

        /* ---------------- filters, export, refresh ---------------- */
        function refreshAll() {
            renderStats();
            table.refresh();
        }

        document.getElementById('fBooks').addEventListener('change', function () {
            table.setFilter('books', this.value);
        });
        document.getElementById('fDept').addEventListener('change', function () {
            table.setFilter('prefix', this.value);
        });
        document.getElementById('btnReset').addEventListener('click', function () {
            document.getElementById('fBooks').value = '';
            document.getElementById('fDept').value = '';
            table.reset();
        });
        document.getElementById('btnAdd').addEventListener('click', openAdd);

        document.getElementById('btnExport').addEventListener('click', function () {
            const rows = table.visibleRows();
            if (!rows.length) { Layout.toast('warn', 'Nothing to export', 'No records match the current filters.'); return; }

            const csv = DB.toCsv(rows, [
                { label: 'M_ID', get: function (r) { return r.M_ID; } },
                { label: 'Code', get: function (r) { return r.Code; } },
                { label: 'Name', get: function (r) { return r.Name; } },
                { label: 'Ph_No', get: function (r) { return r.Ph_No; } },
                { label: 'Email', get: function (r) { return r.Email; } },
                { label: 'Type', get: function () { return type; } },
                { label: 'Books_Held', get: function (r) { return DB.activeCountFor(r.M_ID); } },
                { label: 'Limit', get: function () { return DB.limitFor(type); } }
            ]);

            DB.downloadCsv(type + 's.csv', csv);
            Layout.toast('success', 'CSV downloaded', rows.length + ' record(s) exported.');
        });

        /* ---------------- start ---------------- */
        modal = new bootstrap.Modal(document.getElementById('personModal'));
        profileModal = new bootstrap.Modal(document.getElementById('profileModal'));

        document.getElementById('personModal').addEventListener('hidden.bs.modal', function () {
            editingId = null;
            setIgnoreId(null);
            validator.reset();
        });

        renderStats();
        buildTable();
    }

    return { start: start, CONFIG: CONFIG };
})();
