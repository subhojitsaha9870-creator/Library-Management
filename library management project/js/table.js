/* ==========================================================================
   table.js  —  REUSABLE "SEARCH + SORT + PAGINATE" TABLE
   --------------------------------------------------------------------------
   Six pages in this project show a list of records in a table (Books,
   Issue History, Membership, Students, Faculty, Admins). Instead of writing
   the same code six times, this file builds that table for us.

   WHAT IT GIVES US FOR FREE
       • a search box that filters as you type
       • clickable column headers that sort ascending / descending
       • pagination with "Showing 1-8 of 24 records"
       • an empty state when nothing matches
       • the table toolbar and footer look identical on every page

   HOW A PAGE USES IT
       const table = Table.create({
           mount: '#bookTable',
           source: function () { return DB.booksWithStatus(); },
           searchOn: ['B_Name', 'A_Name', 'Sl_No', 'B_ID'],
           columns: [ { key:'B_ID', label:'ID' }, ... ],
           toolbar: '<button class="btn btn-gold">Add Book</button>'
       });

   The page then only needs: table.refresh() after a delete,
   and Table.on('rowClick', fn) if rows must be clickable.
   ========================================================================== */

const Table = (function () {

    /* ------------------------------------------------------------------
       TOOLBAR BUTTONS LET A PAGE REGISTER EXTRA ACTIONS
       ------------------------------------------------------------------ */
    const actions = {};

    /* ------------------------------------------------------------------
       DEBOUNCE: wait until the user stops typing before filtering
       ------------------------------------------------------------------ */
    function debounce(fn, wait) {
        let timer;
        return function () {
            const args = arguments, self = this;
            clearTimeout(timer);
            timer = setTimeout(function () { fn.apply(self, args); }, wait);
        };
    }

    /* ------------------------------------------------------------------
       CREATE A TABLE
       ------------------------------------------------------------------ */
    function create(options) {
        const opt = options || {};
        const mount = typeof opt.mount === 'string' ? document.querySelector(opt.mount) : opt.mount;
        if (!mount) return null;

        const state = {
            rows: [],
            view: [],
            page: 1,
            pageSize: opt.pageSize || 8,
            sortKey: opt.sortKey || null,
            sortDir: opt.sortDir || 'asc',
            query: '',
            filters: opt.initialFilters || {}
        };

        /* ---------------- build the HTML shell ---------------- */
        mount.innerHTML =
            '<div class="card table-card">' +
            '  <div class="table-toolbar">' +
            '    <div class="search-field">' +
            '      <i class="bi bi-search"></i>' +
            '      <input type="search" class="form-control" placeholder="' +
            Layout.escape(opt.searchPlaceholder || 'Search…') + '" aria-label="Search table">' +
            '    </div>' +
            '    <div class="toolbar-end">' + (opt.toolbar || '') + '</div>' +
            '  </div>' +
            '  <div class="table-responsive">' +
            '    <table class="table table-hover align-middle">' +
            '      <thead><tr></tr></thead>' +
            '      <tbody></tbody>' +
            '    </table>' +
            '  </div>' +
            '  <div class="table-foot">' +
            '    <span class="info text-muted-2"></span>' +
            '    <ul class="pagination"></ul>' +
            '  </div>' +
            '</div>';

        const table = mount.querySelector('table');
        const headRow = table.querySelector('thead tr');
        const body = table.querySelector('tbody');
        const searchInput = mount.querySelector('.search-field input');
        const infoEl = mount.querySelector('.info');
        const pagerEl = mount.querySelector('.pagination');

        /* ---------------- header cells ---------------- */
        function buildHead() {
            headRow.innerHTML = opt.columns.map(function (col) {
                const sorted = state.sortKey === col.key;
                const ico = sorted ? (state.sortDir === 'asc' ? 'bi-sort-up' : 'bi-sort-down') : 'bi-arrow-down-up';
                const cls = [];
                if (col.className) cls.push(col.className);
                if (col.sortable !== false) cls.push('sortable');

                return '<th class="' + cls.join(' ') + '"' +
                    (col.width ? ' style="width:' + col.width + '"' : '') +
                    ' data-key="' + col.key + '">' +
                    Layout.escape(col.label) +
                    (col.sortable === false ? '' : ' <i class="bi ' + ico + ' sort-ico"></i>') +
                    '</th>';
            }).join('');
        }

    /* ------------------------------------------------------------------
       READ A VALUE THAT MAY BE NESTED
       A column can point at a nested field by using two underscores:
           'Book__B_Name'  ->  row.Book.B_Name
       ------------------------------------------------------------------ */
    function resolve(row, path) {
        if (row && row[path] !== undefined && row[path] !== null) return row[path];
        return String(path).split('__').reduce(function (acc, key) {
            if (acc === null || acc === undefined) return '';
            return acc[key];
        }, row);
    }

    /* ------------------------------------------------------------------
       SORTING
       ------------------------------------------------------------------ */
    function sortRows(rows) {
        if (!state.sortKey) return rows;
        const col = opt.columns.filter(function (c) { return c.key === state.sortKey; })[0];
        const dir = state.sortDir === 'asc' ? 1 : -1;

        return rows.slice().sort(function (a, b) {
            let va, vb;
            if (col && typeof col.sortValue === 'function') {
                va = col.sortValue(a); vb = col.sortValue(b);
            } else {
                va = resolve(a, state.sortKey);
                vb = resolve(b, state.sortKey);
            }
            if (va === null || va === undefined) va = '';
            if (vb === null || vb === undefined) vb = '';

            if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
            return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * dir;
        });
    }

    /* ------------------------------------------------------------------
       FILTERING
       ------------------------------------------------------------------ */
    function filterRows() {
        const q = state.query.toLowerCase();
        const on = opt.searchOn || [];

        let rows = state.rows.filter(function (row) {
            if (!q) return true;
            return on.some(function (key) {
                return String(resolve(row, key)).toLowerCase().indexOf(q) > -1;
            });
        });

        /* page specific filters (status dropdown, date range, …) */
        if (typeof opt.applyFilters === 'function') {
            rows = opt.applyFilters(rows, state.filters);
        }
        return sortRows(rows);
    }

        /* ---------------- render ---------------- */
        function render() {
            state.view = filterRows();

            const total = state.view.length;
            const pages = Math.max(1, Math.ceil(total / state.pageSize));
            if (state.page > pages) state.page = pages;

            const from = total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
            const to = Math.min(state.page * state.pageSize, total);
            const slice = state.view.slice(from - 1, to);

            /* rows */
            if (!slice.length) {
                body.innerHTML = '<tr><td colspan="' + opt.columns.length + '">' +
                    Layout.emptyState(
                        opt.empty ? opt.empty.icon : 'bi-inbox',
                        opt.empty ? opt.empty.title : 'No records found',
                        opt.empty ? opt.empty.message : 'Try a different search term or filter.',
                        opt.empty ? opt.empty.action : ''
                    ) + '</td></tr>';
            } else {
                body.innerHTML = slice.map(function (row, i) {
                    const cells = opt.columns.map(function (col) {
                        const content = (typeof col.render === 'function') ? col.render(row, from + i) : Layout.escape(row[col.key]);
                        return '<td' + (col.className ? ' class="' + col.className + '"' : '') + '>' + content + '</td>';
                    }).join('');
                    return '<tr' + (opt.onRowClick ? ' style="cursor:pointer"' : '') + ' data-index="' + (from + i) + '">' + cells + '</tr>';
                }).join('');
            }

            /* footer text */
            infoEl.innerHTML = total === 0
                ? 'No ' + (opt.noun || 'records') + ' to show'
                : 'Showing <strong>' + from + '</strong>–<strong>' + to + '</strong> of <strong>' + total + '</strong> ' + (opt.noun || 'records');

            /* pagination buttons */
            pagerEl.innerHTML = paginationHtml(state.page, pages);
            buildHead();
        }

        function paginationHtml(current, pages) {
            let html = '';

            html += '<li class="page-item' + (current === 1 ? ' disabled' : '') + '">' +
                '<a class="page-link" data-page="' + (current - 1) + '"><i class="bi bi-chevron-left"></i></a></li>';

            /* show at most 5 page numbers around the current page */
            let start = Math.max(1, current - 2);
            let end = Math.min(pages, start + 4);
            start = Math.max(1, end - 4);

            for (let p = start; p <= end; p++) {
                html += '<li class="page-item' + (p === current ? ' active' : '') + '">' +
                    '<a class="page-link" data-page="' + p + '">' + p + '</a></li>';
            }

            html += '<li class="page-item' + (current === pages ? ' disabled' : '') + '">' +
                '<a class="page-link" data-page="' + (current + 1) + '"><i class="bi bi-chevron-right"></i></a></li>';

            return html;
        }

        /* ---------------- public methods of this table ---------------- */
        const api = {

            /** Reload the data from the source function and redraw */
            refresh: function () {
                state.rows = (typeof opt.source === 'function') ? opt.source() : (opt.rows || []);
                if (state.pageSize && opt.pageSizeMode === 'grow') {
                    state.pageSize = Math.max(opt.pageSize, state.rows.length);
                }
                render();
            },

            /** Replace the rows without touching the search/sort state */
            setRows: function (rows) {
                state.rows = rows;
                render();
            },

            /** The rows currently visible after search + sort (all pages) */
            visibleRows: function () { return state.view; },

            /** A single record from the original data set */
            rowAt: function (index) { return state.view[index]; },

            setFilter: function (key, value) {
                state.filters[key] = value;
                state.page = 1;
                render();
            },

            getFilters: function () { return state.filters; },

            setQuery: function (q) {
                state.query = q || '';
                searchInput.value = state.query;
                state.page = 1;
                render();
            },

            reset: function () {
                state.query = '';
                state.filters = opt.initialFilters || {};
                state.page = 1;
                searchInput.value = '';
                render();
            },

            pageSize: function (n) {
                state.pageSize = n;
                state.page = 1;
                render();
            }
        };

        /* ---------------- events ---------------- */
        searchInput.addEventListener('input', debounce(function () {
            state.query = searchInput.value.trim();
            state.page = 1;
            render();
        }, 180));

        headRow.addEventListener('click', function (e) {
            const th = e.target.closest('th.sortable');
            if (!th) return;
            const key = th.dataset.key;
            if (state.sortKey === key) {
                state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            } else {
                state.sortKey = key;
                state.sortDir = 'asc';
            }
            render();
        });

        pagerEl.addEventListener('click', function (e) {
            const link = e.target.closest('a[data-page]');
            if (!link) return;
            e.preventDefault();
            const p = Number(link.dataset.page);
            if (p >= 1) { state.page = p; render(); }
        });

        body.addEventListener('click', function (e) {
            const btn = e.target.closest('[data-action]');
            if (btn) {
                e.stopPropagation();
                const action = btn.dataset.action;
                const id = btn.dataset.id;
                if (actions[action]) {
                    actions[action](id, btn.closest('tr'));
                }
                return;
            }
            if (opt.onRowClick) {
                const tr = e.target.closest('tr[data-index]');
                if (tr) opt.onRowClick(state.view[Number(tr.dataset.index)]);
            }
        });

        /* first paint */
        api.refresh();
        return api;
    }

    /** Register a handler for the action buttons rendered inside a cell */
    function on(actionName, handler) { actions[actionName] = handler; }

    function clearAction(name) { delete actions[name]; }

    return { create: create, on: on, clearAction: clearAction };
})();
