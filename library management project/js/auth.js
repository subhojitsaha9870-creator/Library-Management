/* ==========================================================================
   auth.js  —  LOGIN, SESSION AND ROLE BASED ACCESS
   --------------------------------------------------------------------------
   The MEMBERSHIP table has no password column in the ER diagram, so the
   demo passwords live here in one small map. Every code that starts with
   STU uses "student123", FAC uses "faculty123", ADM uses "admin123".
   (In a real system this map would be replaced by a server + hash.)
   ========================================================================== */

const Auth = (function () {

    const SESSION_KEY = 'lms_session';

    /* Demo password per member-type prefix */
    const PASSWORDS = {
        STU: 'student123',
        FAC: 'faculty123',
        ADM: 'admin123'
    };

    /* How many books each role may hold at once */
    const LIMITS = DB.ISSUE_LIMIT;

    /* ------------------------------------------------------------------
       SESSION STORAGE HELPERS
       ------------------------------------------------------------------ */
    function readSession() {
        try {
            const raw = window.sessionStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function writeSession(obj) {
        try { window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(obj)); } catch (e) { }
    }

    function clearSession() {
        try { window.sessionStorage.removeItem(SESSION_KEY); } catch (e) { }
    }

    /* ------------------------------------------------------------------
       LOGIN
       ------------------------------------------------------------------ */
    function login(code, password) {
        code = String(code || '').trim();
        password = String(password || '').trim();

        if (!code) return { ok: false, field: 'code', message: 'Please enter your member code.' };
        if (!password) return { ok: false, field: 'password', message: 'Please enter your password.' };

        const person = DB.memberByCode(code);
        if (!person) {
            return { ok: false, field: 'code', message: 'Code "' + code + '" is not registered. Try a demo code below.' };
        }

        const prefix = String(person.Code).slice(0, 3).toUpperCase();
        const expected = PASSWORDS[prefix] || 'lms@2024';

        if (password !== expected) {
            return { ok: false, field: 'password', message: 'Wrong password for ' + person.Code + '.' };
        }

        const session = {
            M_ID: person.M_ID,
            Code: person.Code,
            Name: person.Name,
            Type: person.Type,
            Email: person.Email,
            LoginAt: new Date().toISOString()
        };
        writeSession(session);
        return { ok: true, member: session };
    }

    /** Who is logged in right now (null if nobody). */
    function current() {
        return readSession();
    }

    function logout() {
        clearSession();
        window.location.href = 'index.html';
    }

    /**
     * Called at the top of every protected page.
     * If nobody is logged in it redirects to the login page and
     * remembers which page the user was trying to open.
     */
    function requireLogin() {
        const user = current();
        if (!user) {
            const back = encodeURIComponent(window.location.pathname.split('/').pop() || 'dashboard.html');
            window.location.replace('index.html?next=' + back);
            return null;
        }
        return user;
    }

    /* ------------------------------------------------------------------
       ROLE HELPERS
       ------------------------------------------------------------------ */
    function hasRole(user, roles) {
        if (!user) return false;
        if (!roles) return true;
        const list = Array.isArray(roles) ? roles : [roles];
        return list.indexOf(user.Type) > -1;
    }

    function isAdmin(user) { return hasRole(user || current(), 'admin'); }

    function initials(name) {
        return String(name || '?')
            .replace(/^Dr\.?\s+/i, '')
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map(w => w[0].toUpperCase())
            .join('');
    }

    function roleLabel(type) {
        return { student: 'Student', faculty: 'Faculty', admin: 'Administrator' }[type] || 'Member';
    }

    function limit(type) { return LIMITS[type] || 3; }

    /* ------------------------------------------------------------------
       PUBLIC API
       ------------------------------------------------------------------ */
    return {
        SESSION_KEY: SESSION_KEY,
        PASSWORDS: PASSWORDS,
        login: login,
        current: current,
        logout: logout,
        requireLogin: requireLogin,
        hasRole: hasRole,
        isAdmin: isAdmin,
        initials: initials,
        roleLabel: roleLabel,
        limit: limit
    };
})();
