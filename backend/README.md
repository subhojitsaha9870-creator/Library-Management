# Library Management

The Flask app serves both the HTML/JavaScript interface and the `/api` endpoints
from one origin. SQLite stores members, books, and issue history in relational
tables. Existing JSON-state databases are backed up and migrated on first
startup; the original tables are retained with a `legacy_` prefix.

## Run locally

From this `backend` folder:

```powershell
python -m pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:8000][def]. Do not start a separate
static-file server: the Flask app must serve the UI and API on the same origin.
The local database is `library.db` in this folder.

## View books from the terminal

The read-only script prints the current books in a compact table:

```powershell
python list_books.py
python list_books.py --search Kalam
python list_books.py --db "E:\path\to\another\library.db"
```

It uses Python's built-in `sqlite3` module, so it needs no extra package. It
does not create or modify a database if the path is wrong.

For local development, an interactive helper can add a book to the SQLite
database with field and duplicate checks:

```powershell
python add_book.py
```

It suggests the next Book ID and serial number; press Enter to accept either
suggestion. Use `python add_book.py --db "E:\path\to\another\library.db"` to
choose a different existing database. This local helper writes directly to
SQLite and does not use application login or role checks. Do not use it for a
production database; use the application as an administrator instead.

For a quick SQL query from this folder:

```powershell
python -c "import sqlite3; c=sqlite3.connect('file:library.db?mode=ro', uri=True); print(*c.execute('SELECT id, title, author, serial_no, price FROM books ORDER BY id'), sep='\n'); c.close()"
```

## Browse and query in VS Code

For a sidebar explorer and a query runner, install
[SQLTools](https://marketplace.visualstudio.com/items?itemName=mtxr.sqltools)
and its [SQLTools SQLite driver](https://marketplace.visualstudio.com/items?itemName=mtxr.sqltools-driver-sqlite).
Then open the SQLTools view in the Activity Bar, add a connection using the
SQLite driver, and select `backend\library.db` (or its full Windows path).
Open a `.sql` file, run a query, and inspect results in the SQLTools results
panel. The driver requires Node.js and may prompt to install its SQLite
runtime the first time it connects. For example:

```sql
SELECT id, title, author, serial_no, price
FROM books
ORDER BY id;
```

For browsing only, [SQLite Viewer](https://marketplace.visualstudio.com/items?itemName=qwtel.sqlite-viewer)
opens `.db` files in a table editor, but it is read-only and has no query runner.
Use the application UI for routine data changes. Arbitrary SQL edits bypass
application validation and can cause the UI and database to disagree.

For development only, a new empty database is seeded with demo accounts:

| Role | Member code | Password |
| --- | --- | --- |
| Admin | `ADM001` | `admin123` |
| Student | `STU001` | `student123` |
| Faculty | `FAC001` | `faculty123` |

Change these credentials before using any copied or pre-populated database
outside local development. Production mode disables existing demo passwords
and requires a separately configured bootstrap administrator.

## Production setup

Choose a host that supports Python WSGI applications and a **persistent disk**.
Set the application's working directory to this `backend` folder, install
`requirements.txt`, and run:

```text
gunicorn --workers 2 --bind 0.0.0.0:$PORT app:app
```

Configure these environment variables in the hosting provider's secret/config
manager (do not commit secrets):

| Variable | Required value |
| --- | --- |
| `APP_ENV` | `production` |
| `SECRET_KEY` | Random secret of at least 32 characters |
| `ALLOWED_HOSTS` | Comma-separated public hostnames, without scheme or port |
| `DATABASE_PATH` | SQLite file path on the persistent disk |
| `BOOTSTRAP_ADMIN_CODE` | Initial administrator's member code |
| `BOOTSTRAP_ADMIN_NAME` | Initial administrator's display name |
| `BOOTSTRAP_ADMIN_PASSWORD` | Unique password, 12–128 characters |
| `BEHIND_PROXY` | Set to `true` only if the host's trusted proxy supplies forwarded headers |

Generate a secret locally, then store it directly in the host's secret manager:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Enable HTTPS at the host and make sure HTTP redirects to HTTPS. The app uses
secure, HTTP-only session cookies in production and emits HSTS. Keep the
SQLite database on a persistent local volume; ephemeral disks lose data on
restart, and multiple application instances must not share a SQLite file over
network storage. Configure automated encrypted backups and test a restore
before accepting real library data.

On first production start, the app creates a pre-migration `.pre-production.bak`
beside an existing database, migrates it in a transaction, and preserves the
old tables. It invalidates existing password hashes once when production
credentials are first hardened. Exact duplicate open-loan rows are reported in
the application log and skipped in the normalized issue table; the original
rows remain in the retained legacy tables and backup. The configured bootstrap
admin can log in; other members need new passwords set by an administrator.
After verifying administrator access, you may remove all three bootstrap
variables; the app will then use the existing active administrator.

## Validation

From this folder, run the focused backend tests with:

```powershell
python -m unittest discover -s tests -v
```

The tests use temporary databases and do not modify `library.db`.


[def]: http://127.0.0.1:8000