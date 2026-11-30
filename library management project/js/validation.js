/* ==========================================================================
   validation.js  —  REUSABLE CLIENT SIDE FORM VALIDATION
   --------------------------------------------------------------------------
   HOW IT WORKS
   1. Each page defines a plain object called "rules" that describes what
      every input should contain.
   2. Validate.attach('#bookForm', rules) wires the rules to the inputs:
        - checks a field when the user leaves it (blur)
        - checks it again while typing, but only after the first error
        - stops the form from submitting and jumps to the first bad field
   3. Bootstrap classes "is-invalid" + "invalid-feedback" do the red styling.

   AVAILABLE RULES
        required      must not be empty
        label         friendly name used in the error message
        minlength     {n}  minimum characters
        maxlength     {n}  maximum characters
        min           {n}  minimum number
        max           {n}  maximum number
        positive      number must be greater than 0 (used for Price)
        email         must look like an email address
        phone         must be a 10 digit mobile number
        pattern       {re, msg} custom regex
        match         {name} must equal the value of another field
        unique        {table, key, message, ignoreId} must not already exist
        custom        fn(value, values) → return an error string or "" for ok
   ========================================================================== */

const Validate = (function () {

    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
    const PHONE_RE = /^[6-9]\d{9}$/;

    /* ------------------------------------------------------------------
       SHOW / HIDE THE ERROR STYLE

       Some inputs sit inside a .input-group (for example "Rs. <input>"), and
       their .invalid-feedback sits one level higher. So we walk up a few
       levels looking for a feedback element that is already in the markup,
       and only create one when nothing is found.
       ------------------------------------------------------------------ */
    function findFeedback(input) {
        let node = input.parentNode;
        for (let level = 0; level < 3 && node; level++) {
            const fb = node.querySelector(':scope > .invalid-feedback');
            if (fb) return fb;
            node = node.parentNode;
        }
        return null;
    }

    function apply(input, ok, message) {
        if (ok) {
            input.classList.remove('is-invalid');
            const fb = findFeedback(input);
            if (fb) fb.textContent = '';
        } else {
            input.classList.add('is-invalid');
            let fb = findFeedback(input);
            if (!fb) {
                fb = document.createElement('div');
                fb.className = 'invalid-feedback';
                input.parentNode.appendChild(fb);
            }
            fb.textContent = message;
        }
    }

    /* ------------------------------------------------------------------
       CHECK ONE FIELD
       ------------------------------------------------------------------ */
    function checkField(input, rules, values) {
        const value = (input.value === null || input.value === undefined) ? '' : String(input.value).trim();
        const label = rules.label || input.name || 'This field';

        /* --- required --- */
        if (rules.required && value === '') {
            return label + ' is required.';
        }
        if (value === '') return '';              // empty and not required = fine

        /* --- length --- */
        if (rules.minlength && value.length < rules.minlength) {
            return label + ' must be at least ' + rules.minlength + ' characters.';
        }
        if (rules.maxlength && value.length > rules.maxlength) {
            return label + ' cannot be longer than ' + rules.maxlength + ' characters.';
        }

        /* --- numbers --- */
        if (rules.number || rules.min !== undefined || rules.max !== undefined || rules.positive) {
            const n = Number(value);
            if (isNaN(n)) return label + ' must be a number.';
            if (rules.positive && n <= 0) return label + ' must be greater than 0.';
            if (rules.min !== undefined && n < rules.min) return label + ' must be at least ' + rules.min + '.';
            if (rules.max !== undefined && n > rules.max) return label + ' cannot be more than ' + rules.max + '.';
        }

        /* --- email / phone --- */
        if (rules.email && !EMAIL_RE.test(value)) {
            return 'Enter a valid email address (name@college.edu).';
        }
        if (rules.phone && !PHONE_RE.test(value)) {
            return 'Enter a valid 10 digit mobile number starting 6-9.';
        }

        /* --- custom regex --- */
        if (rules.pattern && !rules.pattern.re.test(value)) {
            return rules.pattern.msg || (label + ' has an invalid format.');
        }

        /* --- confirm password --- */
        if (rules.match) {
            const other = values[rules.match];
            if (value !== other) return 'The two ' + label.toLowerCase() + ' values do not match.';
        }

        /* --- database uniqueness (calls into db.js) --- */
        if (rules.unique) {
            const u = rules.unique;
            const clash = DB.all(u.table).filter(function (row) {
                if (u.ignoreId !== undefined && u.ignoreId !== null && String(row[u.key]) === String(u.ignoreId)) {
                    return false;                         // do not clash with itself
                }
                return String(row[u.key]).toLowerCase() === value.toLowerCase();
            });
            if (clash.length) return u.message || (label + ' is already registered.');
        }

        /* --- fully custom rule --- */
        if (typeof rules.custom === 'function') {
            const msg = rules.custom(value, values);
            if (msg) return msg;
        }

        return '';      // no problems
    }

    /* ------------------------------------------------------------------
       COLLECT ALL VALUES
       ------------------------------------------------------------------ */
    function collect(form) {
        const values = {};
        Array.prototype.forEach.call(form.elements, function (elm) {
            if (!elm.name) return;
            if (elm.type === 'checkbox') values[elm.name] = elm.checked;
            else values[elm.name] = elm.value;
        });
        return values;
    }

    /* ------------------------------------------------------------------
       ATTACH THE RULES TO A FORM
       ------------------------------------------------------------------ */
    function attach(formSelector, ruleset, options) {
        const opt = options || {};
        const form = typeof formSelector === 'string' ? document.querySelector(formSelector) : formSelector;
        if (!form) return null;

        const wasBad = {};        // remembers which fields already showed an error

        function inputFor(name) {
            return form.querySelector('[name="' + name + '"]');
        }

        function runField(name, silent) {
            const input = inputFor(name);
            const rules = ruleset[name];
            if (!input || !rules) return true;

            const values = collect(form);
            const message = checkField(input, rules, values);
            const ok = message === '';

            if (!ok) wasBad[name] = true;
            if (!silent || !ok) apply(input, ok, message);
            return ok;
        }

        function validateAll(showErrors) {
            let firstBad = null;
            Object.keys(ruleset).forEach(function (name) {
                const input = inputFor(name);
                if (!input) return;

                const values = collect(form);
                const message = checkField(input, ruleset[name], values);
                const ok = message === '';

                if (!ok) {
                    wasBad[name] = true;
                    if (!firstBad) firstBad = input;
                }
                if (showErrors !== false) apply(input, ok, message);
            });

            if (firstBad) {
                firstBad.focus();
                firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return false;
            }
            return true;
        }

        /* -- live checking -- */
        Object.keys(ruleset).forEach(function (name) {
            const input = inputFor(name);
            if (!input) return;

            input.addEventListener('blur', function () { runField(name); });

            input.addEventListener('input', function () {
                /* only nag after the field has already failed once */
                if (wasBad[name]) runField(name);
                /* a field in focus should never show the red style */
                else input.classList.remove('is-invalid');
            });

            input.addEventListener('change', function () { runField(name); });
        });

        /* -- submit -- */
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            const ok = validateAll(true);
            if (ok && typeof opt.onValid === 'function') opt.onValid(collect(form));
        });

        return {
            form: form,
            validate: function () { return validateAll(true); },
            validateOne: function (name) { return runField(name); },
            values: function () { return collect(form); },
            reset: function () {
                form.reset();
                Object.keys(ruleset).forEach(function (name) {
                    const input = inputFor(name);
                    if (input) {
                        input.classList.remove('is-invalid', 'is-valid');
                        wasBad[name] = false;
                    }
                });
            },
            /* used by pages that already checked the data in JS */
            showError: function (name, message) {
                const input = inputFor(name);
                if (input) apply(input, false, message);
            },
            clearError: function (name) {
                const input = inputFor(name);
                if (input) apply(input, true, '');
            }
        };
    }

    /* ------------------------------------------------------------------
       QUICK ONE-OFF CHECKS (used for things that are not plain forms)
       ------------------------------------------------------------------ */
    function isEmail(v) { return EMAIL_RE.test(String(v || '').trim()); }
    function isPhone(v) { return PHONE_RE.test(String(v || '').trim()); }

    return {
        attach: attach,
        checkField: checkField,
        collect: collect,
        apply: apply,
        isEmail: isEmail,
        isPhone: isPhone,
        EMAIL_RE: EMAIL_RE,
        PHONE_RE: PHONE_RE
    };
})();


/* ==========================================================================
   charts.js  —  SMALL WRAPPERS AROUND CHART.JS
   --------------------------------------------------------------------------
   Chart.js is loaded from a CDN only on the pages that need it
   (dashboard.html and reports.html). Everything here is optional: if the
   CDN is not reachable the canvas simply stays empty instead of throwing
   an error and breaking the rest of the page.
   ========================================================================== */

const Charts = (function () {

    const registry = {};        // keeps chart objects so they can be destroyed

    function ready() {
        return typeof Chart !== 'undefined';
    }

    function text() {
        const dark = document.documentElement.getAttribute('data-bs-theme') === 'dark';
        return dark ? '#94a3b8' : '#64748b';
    }

    function grid() {
        const dark = document.documentElement.getAttribute('data-bs-theme') === 'dark';
        return dark ? 'rgba(148,163,184,.14)' : 'rgba(15,23,42,.07)';
    }

    function tooltip() {
        const dark = document.documentElement.getAttribute('data-bs-theme') === 'dark';
        return {
            backgroundColor: dark ? '#1d2740' : '#0b1630',
            titleColor: '#fff',
            bodyColor: dark ? '#cbd5e1' : '#e2e8f0',
            padding: 11,
            cornerRadius: 9,
            displayColors: true,
            boxPadding: 5
        };
    }

    /** Destroy every chart we made (used when the theme changes) */
    function destroyAll() {
        Object.keys(registry).forEach(function (k) {
            if (registry[k]) { try { registry[k].destroy(); } catch (e) { } }
            delete registry[k];
        });
    }

    /** Vertical bar chart (monthly issues) */
    function bar(id, labels, datasets) {
        if (!ready()) return null;
        const ctx = document.getElementById(id);
        if (!ctx) return null;

        if (registry[id]) { try { registry[id].destroy(); } catch (e) { } }

        registry[id] = new Chart(ctx, {
            type: 'bar',
            data: { labels: labels, datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { duration: 900, easing: 'easeOutQuart' },
                plugins: {
                    legend: { labels: { color: text(), usePointStyle: true, pointStyle: 'circle', padding: 16, font: { family: 'Inter', size: 11.5 } } },
                    tooltip: tooltip()
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: text(), font: { family: 'Inter', size: 11 } }, border: { display: false } },
                    y: {
                        beginAtZero: true,
                        grid: { color: grid(), drawTicks: false },
                        ticks: { color: text(), precision: 0, font: { family: 'Inter', size: 11 } },
                        border: { display: false }
                    }
                }
            }
        });
        return registry[id];
    }

    /** Horizontal bar chart (top books) */
    function horizontalBar(id, labels, data, color) {
        if (!ready()) return null;
        const ctx = document.getElementById(id);
        if (!ctx) return null;

        if (registry[id]) { try { registry[id].destroy(); } catch (e) { } }

        registry[id] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Times issued',
                    data: data,
                    backgroundColor: color || 'rgba(16,31,66,.78)',
                    hoverBackgroundColor: '#d4a017',
                    borderRadius: 7,
                    barThickness: 18
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: tooltip() },
                scales: {
                    x: { beginAtZero: true, grid: { color: grid(), drawTicks: false }, ticks: { color: text(), precision: 0, font: { family: 'Inter', size: 11 } }, border: { display: false } },
                    y: { grid: { display: false }, ticks: { color: text(), font: { family: 'Inter', size: 11 } }, border: { display: false } }
                }
            }
        });
        return registry[id];
    }

    /** Doughnut chart (available vs issued) */
    function doughnut(id, labels, data, colors) {
        if (!ready()) return null;
        const ctx = document.getElementById(id);
        if (!ctx) return null;

        if (registry[id]) { try { registry[id].destroy(); } catch (e) { } }

        registry[id] = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors,
                    borderWidth: 3,
                    borderColor: document.documentElement.getAttribute('data-bs-theme') === 'dark' ? '#131c30' : '#ffffff',
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '68%',
                animation: { animateRotate: true, duration: 1000 },
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: text(), usePointStyle: true, pointStyle: 'circle', padding: 15, font: { family: 'Inter', size: 11.5 } }
                    },
                    tooltip: tooltip()
                }
            }
        });
        return registry[id];
    }

    /** Line chart (borrowing trend) */
    function line(id, labels, datasets) {
        if (!ready()) return null;
        const ctx = document.getElementById(id);
        if (!ctx) return null;

        if (registry[id]) { try { registry[id].destroy(); } catch (e) { } }

        registry[id] = new Chart(ctx, {
            type: 'line',
            data: { labels: labels, datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                tension: .38,
                plugins: { legend: { labels: { color: text(), usePointStyle: true, pointStyle: 'circle', padding: 16, font: { family: 'Inter', size: 11.5 } } }, tooltip: tooltip() },
                scales: {
                    x: { grid: { display: false }, ticks: { color: text(), font: { family: 'Inter', size: 11 } }, border: { display: false } },
                    y: { beginAtZero: true, grid: { color: grid(), drawTicks: false }, ticks: { color: text(), precision: 0, font: { family: 'Inter', size: 11 } }, border: { display: false } }
                }
            }
        });
        return registry[id];
    }

    /* Redraw everything on theme change */
    document.addEventListener('lms:themechange', destroyAll);

    return { bar: bar, horizontalBar: horizontalBar, doughnut: doughnut, line: line, destroyAll: destroyAll, ready: ready };
})();
