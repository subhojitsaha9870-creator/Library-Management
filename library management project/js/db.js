/* ==========================================================================
   db.js  —  MOCK DATABASE FOR THE LIBRARY MANAGEMENT SYSTEM
   --------------------------------------------------------------------------
   This file plays the role of the database. Every table below matches the
   ER diagram exactly:

       BOOK(B_ID, A_Name, B_Name, Price, Sl_No)
       BOOK_ISSUE(B_Issue, B_Return, B_ID, M_ID)
       MEMBERSHIP(M_ID, Sl_No, Code)
       STUDENT(M_ID, Code, Name, Ph_No, Email)
       FACULTY(M_ID, Code, Name, Ph_No, Email)
       ADMIN(M_ID, Code, Name, Ph_No, Email)

   TWO EXTRA COLUMNS were added to BOOK_ISSUE because a real library needs
   them for overdue calculation and reports:
       Issue_On  -> date the book was issued
       Due_On    -> date the book was due back

   HOW STORAGE WORKS
       Data is saved in the browser's localStorage under the key "lms_db_v1".
       If localStorage is not available (private mode / file:// restrictions)
       the DB silently falls back to an in-memory array so the project still
       runs perfectly during a demo.
   ========================================================================== */

const DB = (function () {

    /* ------------------------------------------------------------------
       1. CONSTANTS
       ------------------------------------------------------------------ */
    const STORAGE_KEY = 'lms_db_v1';

    const FINE_PER_DAY = 5;                       // Rs.5 penalty per overdue day
    const LOAN_DAYS = { student: 14, faculty: 30, admin: 60 };
    const ISSUE_LIMIT = { student: 3, faculty: 6, admin: 10 };

    const TABLES = ['books', 'book_issue', 'membership', 'student', 'faculty', 'admin'];

    /* Tables that describe a person. Used to resolve "who is M_ID 7?" */
    const PERSON_TABLES = { student: 'student', faculty: 'faculty', admin: 'admin' };

    /* In-memory fallback, used only if localStorage fails */
    let memoryOnly = false;

    /* ------------------------------------------------------------------
       2. STORAGE HELPERS
       ------------------------------------------------------------------ */
    function readRaw() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            memoryOnly = true;
            return null;
        }
    }

    function writeRaw(data) {
        if (memoryOnly) return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch (e) {
            memoryOnly = true;   // storage blocked -> keep running in memory
        }
    }

    /* ------------------------------------------------------------------
       3. DATE HELPERS
       ------------------------------------------------------------------ */
    function iso(d) {
        const dt = (d instanceof Date) ? d : new Date(d);
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const day = String(dt.getDate()).padStart(2, '0');
        return dt.getFullYear() + '-' + m + '-' + day;
    }

    function today() { return iso(new Date()); }

    function addDays(dateStr, days) {
        const d = new Date(dateStr + 'T00:00:00');
        d.setDate(d.getDate() + days);
        return iso(d);
    }

    function daysBetween(fromStr, toStr) {
        const a = new Date(fromStr + 'T00:00:00');
        const b = new Date(toStr + 'T00:00:00');
        return Math.round((b - a) / 86400000);
    }

    function daysAgo(n) { return addDays(today(), -n); }

    function prettyDate(dateStr) {
        if (!dateStr) return '—';
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function monthLabel(dateStr) {
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
    }

    /* ------------------------------------------------------------------
       4. SEED DATA
       Only used the very first time the project is opened.
       ------------------------------------------------------------------ */
    const SEED_BOOKS = [
        ['Dr. A.P.J. Abdul Kalam', 'Wings of Fire', 320, 'ENG-0001'],
        ['R. K. Narayan', 'The Guide', 280, 'ENG-0002'],
        ['Rabindranath Tagore', 'Gitanjali', 240, 'ENG-0003'],
        ['George Orwell', '1984', 350, 'ENG-0004'],
        ['Malorie Blackman', 'Noughts + Crosses', 399, 'SCI-0005'],
        ['S. Chand', 'Engineering Mathematics', 620, 'MAT-0006'],
        ['B. L. Theraja', 'Basic Electrical Engineering', 745, 'ECE-0007'],
        ['Yusuf Hamdi', 'Clean Code', 590, 'CSE-0008'],
        ['Cormen', 'Introduction to Algorithms', 1150, 'CSE-0009'],
        ['Balagurusamy', 'Object Oriented Programming with C++', 680, 'CSE-0010'],
        ['H. C. Verma', 'Concepts of Physics Vol. 1', 780, 'PHY-0011'],
        ['A. P. French', 'Vibrations and Waves', 520, 'PHY-0012'],
        ['Günther Gschwind', 'Organic Chemistry', 810, 'CHEM-0013'],
        ['J. D. Lee', 'Concise Inorganic Chemistry', 660, 'CHEM-0014'],
        ['Gartner', 'Management Information Systems', 725, 'MGT-0015'],
        ['Khan', 'Indian Constitution', 445, 'POL-0016'],
        ['R. D. Sharma', 'Objective Arithmetic', 260, 'MAT-0017'],
        ['D. K. Mishra', 'Data Structures Using C', 495, 'CSE-0018'],
        ['Premchand', 'Godan', 210, 'HIN-0019'],
        ['Premchand', 'Nirmala', 225, 'HIN-0020'],
        ['Charles Darwin', 'On the Origin of Species', 560, 'BIO-0021'],
        ['M. R. Spiegel', 'Schaum\'s Statistics', 640, 'MAT-0022'],
        ['Steve Jobs', 'The Innovation Secrets', 470, 'MGT-0023'],
        ['Emily Dickinson', 'Selected Poems', 310, 'ENG-0024']
    ];

    /* [ M_ID, Sl_No, Code, Name, Ph_No, Email ] */
    const SEED_STUDENTS = [
        [1,  'MS-001', 'STU001', 'Aarav Sharma',        '9812345001', 'aarav.sharma@college.edu'],
        [2,  'MS-002', 'STU002', 'Ananya Iyer',          '9812345002', 'ananya.iyer@college.edu'],
        [3,  'MS-003', 'STU003', 'Rohan Verma',          '9812345003', 'rohan.verma@college.edu'],
        [4,  'MS-004', 'STU004', 'Isha Patel',           '9812345004', 'isha.patel@college.edu'],
        [5,  'MS-005', 'STU005', 'Kabir Singh',          '9812345005', 'kabir.singh@college.edu'],
        [6,  'MS-006', 'STU006', 'Meera Nair',           '9812345006', 'meera.nair@college.edu'],
        [7,  'MS-007', 'STU007', 'Arjun Reddy',          '9812345007', 'arjun.reddy@college.edu'],
        [8,  'MS-008', 'STU008', 'Diya Chatterjee',      '9812345008', 'diya.chatterjee@college.edu'],
        [9,  'MS-009', 'STU009', 'Vihaan Joshi',         '9812345009', 'vihaan.joshi@college.edu'],
        [10, 'MS-010', 'STU010', 'Saanvi Menon',         '9812345010', 'saanvi.menon@college.edu'],
        [11, 'MS-011', 'STU011', 'Aditya Kulkarni',      '9812345011', 'aditya.kulkarni@college.edu'],
        [12, 'MS-012', 'STU012', 'Priya Bhattacharya',   '9812345012', 'priya.bhattacharya@college.edu']
    ];

    const SEED_FACULTY = [
        [13, 'MS-013', 'FAC001', 'Dr. Sunil Mehta',      '9823456001', 'sunil.mehta@college.edu'],
        [14, 'MS-014', 'FAC002', 'Dr. Priya Deshmukh',   '9823456002', 'priya.deshmukh@college.edu'],
        [15, 'MS-015', 'FAC003', 'Prof. Arjun Rao',      '9823456003', 'arjun.rao@college.edu'],
        [16, 'MS-016', 'FAC004', 'Dr. Fatima Khan',      '9823456004', 'fatima.khan@college.edu']
    ];

    const SEED_ADMINS = [
        [17, 'MS-017', 'ADM001', 'Ramesh Gupta',         '9834567001', 'ramesh.gupta@college.edu'],
        [18, 'MS-018', 'ADM002', 'Neha Saxena',          '9834567002', 'neha.saxena@college.edu']
    ];

    /* Issue records: [ B_ID, M_ID, issuedDaysAgo, returnedDaysAgo or null ]
       Entries with null are still "on the shelf with the reader" (B_Return = NULL).
       The first block is deliberately left with several late books so the
       Return Desk and the Overdue Report have something to show. */
    const SEED_ISSUES = [
        /* --- still with a member (four of these are overdue) --- */
        [12, 1,  22, null], [15, 7,  26, null], [3,  4,  19, null],
        [9,  14, 38, null], [22, 5,  17, null], [5,  2,  4,  null],
        [18, 13, 27, null], [7,  3,  2,  null], [11, 15, 12, null],
        [20, 8,  1,  null],

        /* --- returned, last few months --- */
        [1,  1,  40, 33], [2,  2,  38, 25], [4,  3,  35, 30], [6,  4,  33, 19],
        [8,  5,  30, 22], [10, 6,  28, 14], [13, 7,  26, 17], [14, 8,  25, 11],
        [16, 9,  23, 15], [17, 10, 21, 9],  [19, 11, 19, 7],  [21, 12, 18, 4],
        [10, 1,  12, 5],  [23, 15, 52, 30], [13, 2,  50, 44], [21, 3,  56, 47],

        /* --- returned, from last year (makes the "all time" reports richer) --- */
        [23, 13, 95, 84], [24, 14, 92, 80], [1,  2,  88, 76], [5,  3,  86, 70],
        [12, 5,  81, 68], [18, 7,  76, 64], [20, 8,  74, 60], [22, 9,  71, 58],
        [3,  10, 69, 55], [7,  11, 66, 50], [11, 12, 64, 48], [16, 13, 62, 46],
        [19, 14, 58, 42], [6,  16, 44, 38],
        [1,  5,  130, 118], [6, 6, 128, 115], [9,  9, 126, 112], [16, 2, 124, 110],
        [23, 3, 122, 108], [1,  7, 120, 106], [6,  10, 118, 104], [23, 12, 116, 101],
        [9,  11, 114, 98], [16, 1, 112, 96], [9,  4, 110, 93], [23, 9, 108, 90]
    ];

    function buildSeed() {
        const books = SEED_BOOKS.map((b, i) => ({
            B_ID: i + 1,
            A_Name: b[0],
            B_Name: b[1],
            Price: b[2],
            Sl_No: b[3]
        }));

        const membership = [];
        const pushMembership = (rows) => rows.forEach(r => membership.push({ M_ID: r[0], Sl_No: r[1], Code: r[2] }));
        pushMembership(SEED_STUDENTS);
        pushMembership(SEED_FACULTY);
        pushMembership(SEED_ADMINS);

        const student  = SEED_STUDENTS.map(r => ({ M_ID: r[0], Code: r[2], Name: r[3], Ph_No: r[4], Email: r[5] }));
        const faculty  = SEED_FACULTY.map(r => ({ M_ID: r[0], Code: r[2], Name: r[3], Ph_No: r[4], Email: r[5] }));
        const admin    = SEED_ADMINS.map(r   => ({ M_ID: r[0], Code: r[2], Name: r[3], Ph_No: r[4], Email: r[5] }));

        /* Build the role lookup straight from the seed arrays.
           (roleOfMemberId() cannot be used here because it reads from storage,
           and storage is still empty while we are building the very first seed.) */
        const roleById = {};
        SEED_STUDENTS.forEach(r => { roleById[r[0]] = 'student'; });
        SEED_FACULTY.forEach(r => { roleById[r[0]] = 'faculty'; });
        SEED_ADMINS.forEach(r   => { roleById[r[0]] = 'admin'; });

        const book_issue = SEED_ISSUES.map((row, i) => {
            const [bId, mId, issuedAgo, returnedAgo] = row;
            const role = roleById[mId] || 'student';
            const issueOn = daysAgo(issuedAgo);
            const bReturn = (returnedAgo === null) ? null : daysAgo(returnedAgo);
            return {
                B_Issue: i + 1,
                B_Return: bReturn,
                B_ID: bId,
                M_ID: mId,
                Issue_On: issueOn,
                Due_On: addDays(issueOn, LOAN_DAYS[role] || 14)
            };
        });

        return { books, book_issue, membership, student, faculty, admin };
    }

    /* Which person-table does this M_ID belong to? */
    function roleOfMemberId(mId) {
        const db = readRaw() || {};
        if ((db.student  || []).some(r => r.M_ID === mId)) return 'student';
        if ((db.faculty  || []).some(r => r.M_ID === mId)) return 'faculty';
        if ((db.admin    || []).some(r => r.M_ID === mId)) return 'admin';
        return 'student';
    }

    /* ------------------------------------------------------------------
       5. INIT / RESET
       ------------------------------------------------------------------ */
    function init() {
        let db = readRaw();
        if (!db || !db.books || db.books.length === 0) {
            db = buildSeed();
            writeRaw(db);
        }
        // Safety net: make sure every table key exists.
        TABLES.forEach(t => { if (!Array.isArray(db[t])) db[t] = []; });
        writeRaw(db);
        return db;
    }

    function reset() {
        const db = buildSeed();
        writeRaw(db);
        return db;
    }

    /* ------------------------------------------------------------------
       6. GENERIC CRUD
       ------------------------------------------------------------------ */
    function all(table) {
        const db = readRaw() || {};
        return db[table] ? db[table].slice() : [];
    }

    function save(db) { writeRaw(db); }

    function find(table, predicate) {
        return all(table).filter(predicate);
    }

    function byId(table, key, value) {
        return all(table).filter(r => String(r[key]) === String(value));
    }

    function one(table, key, value) {
        const rows = byId(table, key, value);
        return rows.length ? rows[0] : null;
    }

    function nextId(table, key) {
        const rows = all(table);
        return rows.length ? Math.max.apply(null, rows.map(r => Number(r[key]) || 0)) + 1 : 1;
    }

    function insert(table, row) {
        const db = readRaw() || init();
        db[table].push(row);
        writeRaw(db);
        return row;
    }

    function update(table, key, value, patch) {
        const db = readRaw() || init();
        let updated = null;
        db[table] = db[table].map(r => {
            if (String(r[key]) === String(value)) {
                updated = Object.assign({}, r, patch);
                return updated;
            }
            return r;
        });
        writeRaw(db);
        return updated;
    }

    function remove(table, predicate) {
        const db = readRaw() || init();
        const before = db[table].length;
        db[table] = db[table].filter(r => !predicate(r));
        writeRaw(db);
        return before - db[table].length;
    }

    /* ------------------------------------------------------------------
       7. DOMAIN HELPERS  (the "joins" from the ER diagram)
       ------------------------------------------------------------------ */

    /** Full details of a member: merges MEMBERSHIP + STUDENT/FACULTY/ADMIN */
    function member(mId) {
        const m = one('membership', 'M_ID', mId);
        if (!m) return null;

        let type = 'student', person = one('student', 'M_ID', mId);
        if (!person) { type = 'faculty'; person = one('faculty', 'M_ID', mId); }
        if (!person) { type = 'admin';   person = one('admin',   'M_ID', mId); }

        return {
            M_ID: m.M_ID,
            Sl_No: m.Sl_No,
            Code: m.Code,
            Type: type,
            Name: person ? person.Name : 'Unknown',
            Ph_No: person ? person.Ph_No : '',
            Email: person ? person.Email : ''
        };
    }

    /** Every member with full details, sorted by M_ID */
    function allMembers() {
        return all('membership')
            .map(m => member(m.M_ID))
            .filter(Boolean)
            .sort((a, b) => a.M_ID - b.M_ID);
    }

    /** Members of one type only: 'student' | 'faculty' | 'admin' */
    function membersOfType(type) {
        return allMembers().filter(m => m.Type === type);
    }

    /** Find a member by their login Code (used by the login page) */
    function memberByCode(code) {
        const c = String(code || '').trim().toUpperCase();
        if (!c) return null;
        return allMembers().find(m => String(m.Code).toUpperCase() === c) || null;
    }

    /** Is this copy of this book currently with somebody? */
    function isIssued(bId) {
        return all('book_issue').some(r => String(r.B_ID) === String(bId) && !r.B_Return);
    }

    /** The open (not yet returned) issue row for a book copy */
    function openIssue(bId) {
        return all('book_issue').find(r => String(r.B_ID) === String(bId) && !r.B_Return) || null;
    }

    /** Every book with its availability status attached */
    function booksWithStatus() {
        const openIds = {};
        all('book_issue').forEach(r => { if (!r.B_Return) openIds[r.B_ID] = r.M_ID; });

        return all('books').map(b => {
            const holderId = openIds[b.B_ID];
            const holder = holderId ? member(holderId) : null;
            return Object.assign({}, b, {
                Issued: !!holderId,
                IssuedTo: holder,
                Status: holderId ? 'Issued' : 'Available'
            });
        });
    }

    /** Books currently in the hands of members (still to be returned) */
    function currentIssues() {
        return all('book_issue')
            .filter(r => !r.B_Return)
            .map(r => {
                const book = one('books', 'B_ID', r.B_ID);
                const who = member(r.M_ID);
                const over = overdueDays(r);
                return Object.assign({}, r, {
                    Book: book,
                    Member: who,
                    OverdueDays: over,
                    Fine: over * FINE_PER_DAY,
                    IsOverdue: over > 0
                });
            })
            .sort((a, b) => b.OverdueDays - a.OverdueDays);
    }

    /** How many days late is this issue record right now? */
    function overdueDays(issueRow) {
        if (!issueRow || issueRow.B_Return) return 0;
        const late = daysBetween(issueRow.Due_On, today());
        return late > 0 ? late : 0;
    }

    /** Books still out AFTER their due date */
    function overdueList() {
        return currentIssues().filter(r => r.IsOverdue);
    }

    /** How many books does this member currently have? */
    function activeCountFor(mId) {
        return all('book_issue').filter(r => String(r.M_ID) === String(mId) && !r.B_Return).length;
    }

    function loanDaysFor(mId) {
        const m = member(mId);
        return LOAN_DAYS[m ? m.Type : 'student'] || 14;
    }

    function limitFor(type) {
        return ISSUE_LIMIT[type] || 3;
    }

    /* ------------------------------------------------------------------
       8. REPORTS / AGGREGATIONS
       ------------------------------------------------------------------ */

    /** Big numbers for the dashboard */
    function stats() {
        const total = all('books').length;
        const issued = all('book_issue').filter(r => !r.B_Return).length;
        return {
            totalBooks: total,
            issuedBooks: issued,
            availableBooks: total - issued,
            totalStudents: all('student').length,
            totalFaculty: all('faculty').length,
            totalAdmins: all('admin').length,
            totalMembers: all('membership').length,
            totalIssues: all('book_issue').length,
            returnedBooks: all('book_issue').filter(r => !!r.B_Return).length,
            overdueBooks: overdueList().length,
            collectionValue: all('books').reduce((sum, b) => sum + (Number(b.Price) || 0), 0)
        };
    }

    /** Most-issued books, newest activity first */
    function topBooks(limit) {
        const counts = {};
        all('book_issue').forEach(r => { counts[r.B_ID] = (counts[r.B_ID] || 0) + 1; });

        return Object.keys(counts)
            .map(id => {
                const b = one('books', 'B_ID', id);
                return b ? { Book: b, Count: counts[id] } : null;
            })
            .filter(Boolean)
            .sort((a, b) => b.Count - a.Count)
            .slice(0, limit || 5);
    }

    /** Members who have borrowed the most books */
    function topReaders(limit) {
        const counts = {};
        all('book_issue').forEach(r => { counts[r.M_ID] = (counts[r.M_ID] || 0) + 1; });

        return Object.keys(counts)
            .map(id => {
                const m = member(id);
                return m ? { Member: m, Count: counts[id] } : null;
            })
            .filter(Boolean)
            .sort((a, b) => b.Count - a.Count)
            .slice(0, limit || 5);
    }

    /** Issues grouped by month for the last N months (for the bar chart) */
    function monthlyIssues(months) {
        const n = months || 6;
        const buckets = [];

        for (let i = n - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(1);
            d.setMonth(d.getMonth() - i);
            const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
            buckets.push({
                key: key,
                label: d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }),
                Issued: 0,
                Returned: 0
            });
        }

        all('book_issue').forEach(r => {
            const i = buckets.findIndex(b => b.key === String(r.Issue_On).slice(0, 7));
            if (i > -1) buckets[i].Issued++;
            if (r.B_Return) {
                const j = buckets.findIndex(b => b.key === String(r.B_Return).slice(0, 7));
                if (j > -1) buckets[j].Returned++;
            }
        });

        return buckets;
    }

    /** Issues split by member type */
    function issuesByRole() {
        const out = { student: 0, faculty: 0, admin: 0 };
        all('book_issue').forEach(r => {
            const t = roleOfMemberId(r.M_ID);
            if (out[t] !== undefined) out[t]++;
        });
        return out;
    }

    /** Last N issue records, newest first */
    function recentIssues(limit) {
        return all('book_issue')
            .slice()
            .sort((a, b) => String(b.Issue_On).localeCompare(String(a.Issue_On)) || b.B_Issue - a.B_Issue)
            .slice(0, limit || 6)
            .map(r => {
                const book = one('books', 'B_ID', r.B_ID);
                const who = member(r.M_ID);
                return Object.assign({}, r, { Book: book, Member: who, OverdueDays: overdueDays(r) });
            });
    }

    /* ------------------------------------------------------------------
       9. CSV EXPORT
       ------------------------------------------------------------------ */
    function toCsv(rows, columns) {
        /* Quote every cell, including the header, so a comma or a quote
           inside a value can never break the file. */
        const quote = function (v) {
            return '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"';
        };
        const head = columns.map(function (c) { return quote(c.label); }).join(',');
        const lines = rows.map(function (r) {
            return columns.map(function (c) { return quote(c.get(r)); }).join(',');
        });
        return [head].concat(lines).join('\n');
    }

    function downloadCsv(filename, csvText) {
        const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    /* ------------------------------------------------------------------
       10. PUBLIC API
       ------------------------------------------------------------------ */
    return {
        // constants
        FINE_PER_DAY: FINE_PER_DAY,
        LOAN_DAYS: LOAN_DAYS,
        ISSUE_LIMIT: ISSUE_LIMIT,
        TABLES: TABLES,
        PERSON_TABLES: PERSON_TABLES,

        // lifecycle
        init: init,
        reset: reset,
        isMemoryOnly: function () { return memoryOnly; },

        // generic CRUD
        all: all,
        find: find,
        byId: byId,
        one: one,
        insert: insert,
        update: update,
        remove: remove,
        nextId: nextId,
        save: save,

        // domain helpers
        member: member,
        allMembers: allMembers,
        membersOfType: membersOfType,
        memberByCode: memberByCode,
        roleOfMemberId: roleOfMemberId,
        isIssued: isIssued,
        openIssue: openIssue,
        booksWithStatus: booksWithStatus,
        currentIssues: currentIssues,
        overdueList: overdueList,
        overdueDays: overdueDays,
        activeCountFor: activeCountFor,
        loanDaysFor: loanDaysFor,
        limitFor: limitFor,

        // reports
        stats: stats,
        topBooks: topBooks,
        topReaders: topReaders,
        monthlyIssues: monthlyIssues,
        issuesByRole: issuesByRole,
        recentIssues: recentIssues,

        // utility
        iso: iso,
        today: today,
        addDays: addDays,
        daysBetween: daysBetween,
        prettyDate: prettyDate,
        monthLabel: monthLabel,
        toCsv: toCsv,
        downloadCsv: downloadCsv
    };
})();

/* Create the database as soon as this file loads. */
DB.init();
