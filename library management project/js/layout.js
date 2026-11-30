/* ==========================================================================
   layout.js  —  SHARED SIDEBAR, TOPBAR AND UI HELPERS
   --------------------------------------------------------------------------
   WHY ONE FILE?
   All 13 pages after the login page need the exact same sidebar and topbar.
   Instead of copying that HTML 13 times, this script builds it once from the
   NAV list below. If we want to rename a menu item we change it in ONE place.

   Public functions used by the page scripts:
       Layout.init({...})        build sidebar + topbar for the current page
       Layout.toast(...)         show a Bootstrap toast
       Layout.confirm(...)       yes/no dialog, returns a Promise
       Layout.escape(...)        make text safe before putting it in innerHTML
       Layout.countUp(...)       animate a number from 0 to its value
       Layout.animateBars(...)   fill the progress bars after a page renders
   ========================================================================== */

const Layout = (function () {

    /* ------------------------------------------------------------------
       1. SIDEBAR MENU DEFINITION
       "roles" decides who can see that link (role based access control).
       ------------------------------------------------------------------ */
    const NAV = [
        {
            title: 'Overview',
            items: [
                { id: 'dashboard', label: 'Dashboard', icon: 'bi-grid-1x2', href: 'dashboard.html', roles: ['admin', 'faculty', 'student'] }
            ]
        },
        {
            title: 'Library',
            items: [
                { id: 'books', label: 'Book Management', icon: 'bi-journals', href: 'books.html', roles: ['admin'] },
                { id: 'view-books', label: 'Search Books', icon: 'bi-search', href: 'view-books.html', roles: ['admin', 'faculty', 'student'] },
                { id: 'issue-book', label: 'Issue Book', icon: 'bi-journal-plus', href: 'issue-book.html', roles: ['admin'] },
                { id: 'return-book', label: 'Return Book', icon: 'bi-journal-check', href: 'return-book.html', roles: ['admin'] },
                { id: 'issue-history', label: 'Issue History', icon: 'bi-clock-history', href: 'issue-history.html', roles: ['admin', 'faculty', 'student'] }
            ]
        },
        {
            title: 'Members',
            items: [
                { id: 'membership', label: 'Membership', icon: 'bi-people', href: 'membership.html', roles: ['admin'] },
                { id: 'students', label: 'Students', icon: 'bi-mortarboard', href: 'students.html', roles: ['admin'] },
                { id: 'faculty', label: 'Faculty', icon: 'bi-person-badge', href: 'faculty.html', roles: ['admin'] },
                { id: 'admins', label: 'Administrators', icon: 'bi-shield-lock', href: 'admins.html', roles: ['admin'] }
            ]
        },
        {
            title: 'System',
            items: [
                { id: 'reports', label: 'Reports', icon: 'bi-bar-chart-line', href: 'reports.html', roles: ['admin', 'faculty'] },
                { id: 'logout', label: 'Sign Out', icon: 'bi-box-arrow-left', href: '#', roles: ['admin', 'faculty', 'student'], action: 'logout' }
            ]
        }
    ];

    const THEME_KEY = 'lms_theme';
    const COLLAPSE_KEY = 'lms_nav_collapsed';

    /* ------------------------------------------------------------------
       2. SMALL UTILITIES
       ------------------------------------------------------------------ */

    /** Makes any text safe to paste into innerHTML (prevents broken markup) */
    function escape(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function $(sel, root) { return (root || document).querySelector(sel); }
    function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

    /** Creates a real DOM element out of an HTML string */
    function el(html) {
        const t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    }

    /** Colour tone (0-4) for a book cover, chosen from its B_ID */
    function tone(id) { return (Number(id) || 0) % 5; }

    function roleTagClass(type) {
        return { student: 'role-student', faculty: 'role-faculty', admin: 'role-admin' }[type] || 'role-student';
    }

    function roleTagIcon(type) {
        return { student: 'bi-mortarboard', faculty: 'bi-person-badge', admin: 'bi-shield-lock' }[type] || 'bi-person';
    }

    /* ------------------------------------------------------------------
       3. TOASTS
       ------------------------------------------------------------------ */
    function toastHolder() {
        let h = $('.toast-holder');
        if (!h) {
            h = el('<div class="toast-holder" aria-live="polite" aria-atomic="true"></div>');
            document.body.appendChild(h);
        }
        return h;
    }

    function toast(type, title, message) {
        const icons = { success: 'bi-check-circle-fill', error: 'bi-x-circle-fill', info: 'bi-info-circle-fill', warn: 'bi-exclamation-triangle-fill' };
        const t = el(
            '<div class="toast t-' + escape(type || 'info') + '" role="alert">' +
            '  <div class="toast-body">' +
            '    <i class="bi ' + (icons[type] || icons.info) + '"></i>' +
            '    <div><span class="t-title">' + escape(title || '') + '</span>' +
            '    <span class="t-msg">' + escape(message || '') + '</span></div>' +
            '  </div>' +
            '</div>'
        );
        toastHolder().appendChild(t);
        setTimeout(function () {
            t.style.transition = 'opacity .3s, transform .3s';
            t.style.opacity = '0';
            t.style.transform = 'translateX(24px)';
            setTimeout(function () { t.remove(); }, 320);
        }, 3600);
    }

    /* ------------------------------------------------------------------
       4. CONFIRM DIALOG  (returns a Promise that resolves to true/false)
       ------------------------------------------------------------------ */
    function confirmDialog(options) {
        const opt = options || {};
        return new Promise(function (resolve) {

            const node = el(
                '<div class="modal fade" tabindex="-1" aria-hidden="true">' +
                '  <div class="modal-dialog modal-dialog-centered modal-sm">' +
                '    <div class="modal-content">' +
                '      <div class="modal-body text-center p-4">' +
                '        <div class="modal-icon ' + (opt.danger ? 'bg-red' : 'bg-gold') + ' mx-auto mb-3">' +
                '          <i class="bi ' + (opt.icon || (opt.danger ? 'bi-trash3' : 'bi-question-lg')) + '"></i>' +
                '        </div>' +
                '        <h5 class="mb-2">' + escape(opt.title || 'Are you sure?') + '</h5>' +
                '        <p class="text-muted-2 mb-0" style="font-size:.86rem">' + escape(opt.message || '') + '</p>' +
                '      </div>' +
                '      <div class="modal-footer justify-content-center border-0 pt-0">' +
                '        <button type="button" class="btn btn-light" data-act="no">Cancel</button>' +
                '        <button type="button" class="btn ' + (opt.danger ? 'btn-danger' : 'btn-primary') + '" data-act="yes">' +
                escape(opt.confirmText || 'Yes, continue') + '</button>' +
                '      </div>' +
                '    </div>' +
                '  </div>' +
                '</div>'
            );

            document.body.appendChild(node);
            const modal = new bootstrap.Modal(node);

            node.querySelector('[data-act="yes"]').addEventListener('click', function () {
                modal.hide();
                resolve(true);
            });
            node.querySelector('[data-act="no"]').addEventListener('click', function () {
                modal.hide();
                resolve(false);
            });
            node.addEventListener('hidden.bs.modal', function () {
                node.remove();
                resolve(false);        // safe default if it was closed by ESC
            });

            modal.show();
        });
    }

    /* ------------------------------------------------------------------
       5. NUMBER + BAR ANIMATIONS
       ------------------------------------------------------------------ */
    function countUp(node, target, duration) {
        if (!node) return;
        target = Number(target) || 0;
        duration = duration || 1100;
        const start = performance.now();

        function frame(now) {
            const p = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - p, 3);       // ease-out cubic
            node.textContent = Math.round(target * eased).toLocaleString('en-IN');
            if (p < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
    }

    /** Animate every .stat-bar > span and .rk-fill on the page */
    function animateBars(root) {
        const bars = $$('.stat-bar > span, .rk-fill', root || document);
        bars.forEach(function (bar, i) {
            const pct = bar.dataset.pct || '0';
            setTimeout(function () { bar.style.width = pct + '%'; }, 70 * i);
        });
    }

    /** Count up every element that has data-count="123" */
    function animateCounters(root) {
        const nodes = $$('[data-count]', root || document);
        nodes.forEach(function (n, i) {
            setTimeout(function () { countUp(n, n.dataset.count, 1200); }, 90 * i);
        });
    }

    /** Set a conic-gradient progress ring to pct% */
    function setRing(node, pct) {
        if (!node) return;
        node.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(1));
    }

    /* ------------------------------------------------------------------
       6. SIDEBAR HTML
       ------------------------------------------------------------------ */
    function buildNavHtml(user, activePage) {
        let html = '';

        NAV.forEach(function (group) {
            const items = group.items.filter(function (it) {
                return Auth.hasRole(user, it.roles);
            });
            if (!items.length) return;

            html += '<div class="nav-section"><p class="nav-section-title">' + escape(group.title) + '</p>';

            items.forEach(function (it) {
                const isActive = (it.id === activePage);
                html +=
                    '<a class="nav-link' + (isActive ? ' active' : '') + '" href="' + it.href + '"' +
                    (it.action === 'logout' ? ' data-logout="1"' : '') + ' title="' + escape(it.label) + '">' +
                    '<i class="bi ' + it.icon + '"></i>' +
                    '<span class="nav-label">' + escape(it.label) + '</span>' +
                    '</a>';
            });

            html += '</div>';
        });

        return html;
    }

    function sidebarHtml(user, activePage) {
        return '' +
            '<div class="sidebar-brand">' +
            '  <div class="brand-mark"><i class="bi bi-journal-bookmark-fill"></i></div>' +
            '  <div class="brand-text">' +
            '    <strong>LibraryMS</strong>' +
            '    <span>Management System</span>' +
            '  </div>' +
            '</div>' +

            '<nav class="sidebar-nav">' + buildNavHtml(user, activePage) + '</nav>' +

            '<div class="sidebar-footer">' +
            '  <a href="javascript:void(0)" class="user-chip" data-toggle-theme>' +
            '    <span class="avatar">' + Auth.initials(user.Name) + '</span>' +
            '    <span class="user-meta flex-grow-1">' +
            '      <strong>' + escape(user.Name) + '</strong>' +
            '      <span>' + escape(user.Code) + '</span>' +
            '    </span>' +
            '    <i class="bi bi-moon-stars" id="themeIcon"></i>' +
            '  </a>' +
            '</div>';
    }

    /* ------------------------------------------------------------------
       7. TOPBAR HTML
       ------------------------------------------------------------------ */
    function topbarHtml(user, title, subtitle) {
        const over = DB.overdueList().length;

        return '' +
            '<button class="icon-btn d-lg-none" id="drawerToggle" aria-label="Open menu">' +
            '  <i class="bi bi-list fs-4"></i>' +
            '</button>' +

            '<button class="icon-btn d-none d-lg-grid" id="collapseToggle" aria-label="Collapse menu" title="Collapse menu">' +
            '  <i class="bi bi-layout-sidebar-inset"></i>' +
            '</button>' +

            '<div class="topbar-title flex-grow-1">' +
            '  <h1>' + escape(title || '') + '</h1>' +
            '  <p>' + escape(subtitle || '') + '</p>' +
            '</div>' +

            '<form class="topbar-search d-none d-md-block" id="globalSearch" role="search">' +
            '  <i class="bi bi-search"></i>' +
            '  <input type="search" class="form-control form-control-sm" id="globalSearchInput" ' +
            '         placeholder="Search books, members…" aria-label="Global search">' +
            '  <span class="kbd-hint">Enter</span>' +
            '</form>' +

            '<div class="topbar-actions">' +
            '  <button class="icon-btn" id="notifBtn" aria-label="Notifications">' +
            '    <i class="bi bi-bell"></i>' + (over ? '<span class="dot"></span>' : '') +
            '  </button>' +
            '  <button class="icon-btn hide-xs" data-toggle-theme aria-label="Toggle dark mode">' +
            '    <i class="bi bi-moon-stars" id="themeIconTop"></i>' +
            '  </button>' +
            '  <div class="dropdown">' +
            '    <button class="btn btn-light d-flex align-items-center gap-2 px-2" data-bs-toggle="dropdown" aria-expanded="false">' +
            '      <span class="avatar avatar-sm">' + Auth.initials(user.Name) + '</span>' +
            '      <i class="bi bi-chevron-down small"></i>' +
            '    </button>' +
            '    <ul class="dropdown-menu dropdown-menu-end" style="min-width:230px">' +
            '      <li class="px-3 py-2">' +
            '        <div class="d-flex align-items-center gap-2">' +
            '          <span class="avatar">' + Auth.initials(user.Name) + '</span>' +
            '          <div><strong class="d-block" style="color:var(--ink);font-size:.86rem">' + escape(user.Name) + '</strong>' +
            '          <span class="role-tag ' + roleTagClass(user.Type) + '">' + escape(user.Code) + '</span></div>' +
            '        </div>' +
            '      </li>' +
            '      <li><hr class="dropdown-divider"></li>' +
            '      <li><a class="dropdown-item" href="' + (user.Type === 'admin' ? 'membership.html' : 'issue-history.html') + '">' +
            '        <i class="bi bi-person-circle"></i> My Profile</a></li>' +
            '      <li><a class="dropdown-item text-danger" href="index.html" data-logout="1">' +
            '        <i class="bi bi-box-arrow-left"></i> Sign Out</a></li>' +
            '    </ul>' +
            '  </div>' +
            '</div>';
    }

    /* ------------------------------------------------------------------
       8. INIT
       ------------------------------------------------------------------ */
    function init(options) {
        const opt = options || {};
        const user = Auth.requireLogin();
        if (!user) return null;

        /* ---- Role check: send the user away if they cannot be here ---- */
        if (opt.roles && !Auth.hasRole(user, opt.roles)) {
            document.body.innerHTML =
                '<div class="d-flex flex-column align-items-center justify-content-center text-center" style="min-height:100vh;padding:30px">' +
                '  <div class="modal-icon bg-red mb-3" style="width:64px;height:64px;flex-basis:64px;font-size:1.8rem">' +
                '    <i class="bi bi-shield-lock"></i></div>' +
                '  <h3 class="mb-2">Access denied</h3>' +
                '  <p class="text-muted-2 mb-3">Your role (' + Auth.roleLabel(user.Type) + ') is not allowed to open <strong>' +
                escape(opt.title || 'this page') + '</strong>.</p>' +
                '  <a href="dashboard.html" class="btn btn-primary"><i class="bi bi-arrow-left"></i> Back to dashboard</a>' +
                '</div>';
            return null;
        }

        /* ---- Dark mode (remembered between visits) ---- */
        const savedTheme = localStorage.getItem(THEME_KEY);
        if (savedTheme === 'dark') document.documentElement.setAttribute('data-bs-theme', 'dark');

        /* ---- Build the shell ----
           NOTE: the <div class="app-shell"> already exists in the HTML of every
           page. We only tag the <body> so the collapsed / drawer states can be
           switched on. Adding "app-shell" to the body as well would create a
           second nested flex container and break the width calculations. */
        document.body.classList.add('lms-page');

        const sidebar = $('#sidebar');
        sidebar.className = 'sidebar';
        sidebar.innerHTML = sidebarHtml(user, opt.page);

        const topbar = $('#topbar');
        topbar.className = 'topbar';
        topbar.innerHTML = topbarHtml(user, opt.title, opt.subtitle, opt.breadcrumb);

        if (!$('#drawerScrim')) {
            document.body.appendChild(el('<div class="drawer-scrim" id="drawerScrim"></div>'));
        }

        /* ---- Collapsed sidebar state ---- */
        if (localStorage.getItem(COLLAPSE_KEY) === '1' && window.innerWidth > 991) {
            document.body.classList.add('nav-collapsed');
        }

        /* ---- Mobile drawer ---- */
        const closeDrawer = function () { document.body.classList.remove('drawer-open'); };
        $('#drawerToggle').addEventListener('click', function () {
            document.body.classList.toggle('drawer-open');
        });
        $('#drawerScrim').addEventListener('click', closeDrawer);

        /* ---- Desktop collapse ---- */
        $('#collapseToggle').addEventListener('click', function () {
            const on = document.body.classList.toggle('nav-collapsed');
            localStorage.setItem(COLLAPSE_KEY, on ? '1' : '0');
        });

        /* ---- Dark mode button(s) ---- */
        $$('[data-toggle-theme]').forEach(function (btn) {
            btn.addEventListener('click', toggleTheme);
        });

        /* ---- Notifications dropdown ---- */
        buildNotifications(opt.page);

        /* ---- Global search ---- */
        const gs = $('#globalSearch');
        if (gs) {
            gs.addEventListener('submit', function (e) {
                e.preventDefault();
                const q = $('#globalSearchInput').value.trim();
                window.location.href = 'view-books.html?q=' + encodeURIComponent(q);
            });
        }

        /* ---- Sign out (sidebar link + dropdown item) ---- */
        $$('[data-logout]').forEach(function (a) {
            a.addEventListener('click', function (e) {
                e.preventDefault();
                confirmDialog({
                    title: 'Sign out of LibraryMS?',
                    message: 'You will need your member code to log in again.',
                    confirmText: 'Sign out',
                    icon: 'bi-box-arrow-left'
                }).then(function (yes) { if (yes) Auth.logout(); });
            });
        });

        /* ---- Hide the loading overlay ---- */
        hideLoader();

        return user;
    }

    function toggleTheme() {
        const dark = document.documentElement.getAttribute('data-bs-theme') === 'dark';
        if (dark) {
            document.documentElement.removeAttribute('data-bs-theme');
            localStorage.setItem(THEME_KEY, 'light');
        } else {
            document.documentElement.setAttribute('data-bs-theme', 'dark');
            localStorage.setItem(THEME_KEY, 'dark');
        }
        syncThemeIcons();
        /* Charts must redraw with the new colours */
        document.dispatchEvent(new CustomEvent('lms:themechange'));
    }

    function syncThemeIcons() {
        const dark = document.documentElement.getAttribute('data-bs-theme') === 'dark';
        const icon = dark ? 'bi-sun' : 'bi-moon-stars';
        const a = document.getElementById('themeIcon');
        const b = document.getElementById('themeIconTop');
        if (a) a.className = 'bi ' + icon;
        if (b) b.className = 'bi ' + icon;
    }

    function isDark() { return document.documentElement.getAttribute('data-bs-theme') === 'dark'; }

    /* ------------------------------------------------------------------
       9. NOTIFICATIONS
       ------------------------------------------------------------------ */
    function buildNotifications(page) {
        const btn = $('#notifBtn');
        if (!btn) return;

        const over = DB.overdueList().slice(0, 5);
        const items = over.length
            ? over.map(function (r) {
                return '<li><a class="dropdown-item" href="return-book.html">' +
                    '<i class="bi bi-exclamation-triangle text-red"></i>' +
                    '<span><strong class="d-block" style="font-size:.82rem;color:var(--ink)">' + escape(r.Member ? r.Member.Name : 'Member') + '</strong>' +
                    '<span class="row-sub">' + escape(r.Book ? r.Book.B_Name : 'Book') + ' — ' + r.OverdueDays + ' day(s) late</span></span>' +
                    '</a></li>';
            }).join('')
            : '<li class="px-3 py-3 text-center text-muted-2" style="font-size:.82rem">No overdue books. All clear!</li>';

        const wrap = el(
            '<div class="dropdown-menu dropdown-menu-end" style="min-width:320px">' +
            '  <h6 class="dropdown-header">Overdue alerts (' + over.length + ')</h6>' +
            items +
            '  <li><hr class="dropdown-divider"></li>' +
            '  <li><a class="dropdown-item justify-content-center text-navy fw-600" href="return-book.html">View return desk</a></li>' +
            '</div>'
        );

        btn.parentNode.insertBefore(wrap, btn.nextSibling);
        new bootstrap.Dropdown(btn.parentNode);
    }

    function hideLoader() {
        const l = $('.page-loader');
        if (l) {
            l.classList.add('hide');
            setTimeout(function () { l.remove(); }, 320);
        }
    }

    function showLoader() {
        if ($('.page-loader')) return;
        document.body.appendChild(el(
            '<div class="page-loader"><div class="pl-inner">' +
            '<div class="pl-mark"><i class="bi bi-journal-bookmark-fill"></i></div>' +
            '<div class="text-muted-2" style="font-size:.85rem">Loading your library…</div>' +
            '</div></div>'
        ));
    }

    /* ------------------------------------------------------------------
       10. REUSABLE PIECES OF PAGE HTML
       ------------------------------------------------------------------ */

    /** Empty-state block for tables and grids */
    function emptyState(icon, title, message, actionHtml) {
        return '<div class="empty-state">' +
            '<div class="es-icon"><i class="bi ' + escape(icon || 'bi-inbox') + '"></i></div>' +
            '<h5>' + escape(title || 'Nothing here yet') + '</h5>' +
            '<p>' + escape(message || 'Try changing your search or filters.') + '</p>' +
            (actionHtml || '') +
            '</div>';
    }

    /** Availability badge for a book row */
    function statusBadge(book) {
        return book.Issued
            ? '<span class="badge badge-soft-warning"><span class="dot"></span> Issued</span>'
            : '<span class="badge badge-soft-success"><span class="dot"></span> Available</span>';
    }

    /** Book cover thumbnail */
    function thumb(book, cls) {
        return '<span class="book-thumb tone-' + tone(book.B_ID) + ' ' + (cls || '') + '">' +
            '<i class="bi bi-book"></i></span>';
    }

    /** Footer text for every table */
    function resultInfo(from, to, total, noun) {
        noun = noun || 'records';
        if (total === 0) return 'No ' + noun + ' to show';
        return 'Showing <strong>' + from + '</strong>–<strong>' + to + '</strong> of <strong>' + total + '</strong> ' + noun;
    }

    /* ------------------------------------------------------------------
       11. EXPORT
       ------------------------------------------------------------------ */
    return {
        init: init,
        escape: escape,
        el: el,
        $: $,
        $$: $$,
        toast: toast,
        confirm: confirmDialog,
        countUp: countUp,
        animateCounters: animateCounters,
        animateBars: animateBars,
        setRing: setRing,
        toggleTheme: toggleTheme,
        isDark: isDark,
        showLoader: showLoader,
        hideLoader: hideLoader,
        emptyState: emptyState,
        statusBadge: statusBadge,
        thumb: thumb,
        tone: tone,
        roleTagClass: roleTagClass,
        roleTagIcon: roleTagIcon,
        resultInfo: resultInfo
    };
})();
