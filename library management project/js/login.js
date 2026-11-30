/* ==========================================================================
   login.js  —  LOGIN PAGE BEHAVIOUR
   --------------------------------------------------------------------------
   What this file does:
     1. Remembers the dark / light mode choice
     2. Sends an already logged-in user straight to the dashboard
     3. Role tabs: switch Student / Faculty / Admin and prefill the demo code
     4. Show / hide password button
     5. Validates the form with validation.js
     6. Checks the code + password with auth.js, then redirects
   ========================================================================== */

document.addEventListener('DOMContentLoaded', function () {

    /* ------------------------------------------------------------------
       1. THEME + YEAR
       ------------------------------------------------------------------ */
    const savedTheme = localStorage.getItem('lms_theme');
    if (savedTheme === 'dark') document.documentElement.setAttribute('data-bs-theme', 'dark');
    document.getElementById('year').textContent = new Date().getFullYear();

    /* Already signed in? Go straight to the dashboard. */
    if (Auth.current()) {
        window.location.replace('dashboard.html');
        return;
    }

    /* ------------------------------------------------------------------
       2. SHORTCUT: Ctrl + Enter submits the form
       ------------------------------------------------------------------ */
    const form = document.getElementById('loginForm');
    form.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            form.requestSubmit();
        }
    });

    /* ------------------------------------------------------------------
       3. ROLE TABS
       ------------------------------------------------------------------ */
    const DEMO = {
        student: { code: 'STU001', pass: 'student123' },
        faculty: { code: 'FAC001', pass: 'faculty123' },
        admin: { code: 'ADM001', pass: 'admin123' }
    };

    let role = 'student';

    document.querySelectorAll('.role-tab').forEach(function (tab) {
        tab.addEventListener('click', function () {
            document.querySelectorAll('.role-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            role = tab.dataset.role;

            /* Fill the code straight away so a viva demo is one click */
            document.getElementById('code').value = DEMO[role].code;
            document.getElementById('password').value = DEMO[role].pass;
            validator.clearError('code');
            validator.clearError('password');
            document.getElementById('code').focus();
        });
    });

    document.getElementById('fillDemo').addEventListener('click', function () {
        document.getElementById('code').value = DEMO[role].code;
        document.getElementById('password').value = DEMO[role].pass;
        validator.clearError('code');
        validator.clearError('password');
        document.getElementById('loginBtn').focus();
    });

    /* ------------------------------------------------------------------
       4. SHOW / HIDE PASSWORD
       ------------------------------------------------------------------ */
    document.getElementById('togglePass').addEventListener('click', function () {
        const input = document.getElementById('password');
        const icon = this.querySelector('i');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        icon.className = show ? 'bi bi-eye-slash' : 'bi bi-eye';
        this.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });

    document.getElementById('forgotLink').addEventListener('click', function (e) {
        e.preventDefault();
        alert('Password reset is not part of this project.\n\n' +
            'For the demo use:\n' +
            '  Student  -> STU001 / student123\n' +
            '  Faculty  -> FAC001 / faculty123\n' +
            '  Admin    -> ADM001 / admin123');
    });

    /* ------------------------------------------------------------------
       5. VALIDATION RULES
       ------------------------------------------------------------------ */
    const validator = Validate.attach('#loginForm', {
        code: {
            required: true,
            label: 'Member code',
            minlength: 4,
            maxlength: 12,
            pattern: { re: /^[A-Za-z0-9]+$/, msg: 'Member code can contain letters and numbers only.' }
        },
        password: {
            required: true,
            label: 'Password',
            minlength: 5
        }
    }, {
        onValid: function (values) {
            doLogin(values.code, values.password);
        }
    });

    /* ------------------------------------------------------------------
       6. THE ACTUAL LOGIN
       ------------------------------------------------------------------ */
    function doLogin(code, password) {
        const btn = document.getElementById('loginBtn');
        const originalHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-lite"></span> Signing in…';

        /* A short delay makes the button animation visible (like a real server call) */
        setTimeout(function () {

            const result = Auth.login(code, password);

            if (!result.ok) {
                /* Wrong code or password -> show the message on the right field */
                validator.showError(result.field, result.message);
                btn.disabled = false;
                btn.innerHTML = originalHtml;
                document.getElementById(result.field).focus();
                return;
            }

            /* Success -> which page should we open? */
            const next = getParam('next');
            btn.innerHTML = '<i class="bi bi-check-lg"></i> Welcome, ' + result.member.Name.split(' ')[0] + '!';
            btn.classList.remove('btn-primary');
            btn.classList.add('btn-success');

            setTimeout(function () {
                window.location.href = next || 'dashboard.html';
            }, 550);

        }, 650);
    }

    function getParam(name) {
        const found = new URLSearchParams(window.location.search).get(name);
        return found ? found.replace(/[^a-z0-9._-]/gi, '') : '';
    }

});
