import json
import logging
import os
import secrets
import sqlite3
import time
from datetime import date, timedelta
from pathlib import Path

from flask import Flask, g, jsonify, request, send_from_directory, session
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import check_password_hash, generate_password_hash


ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT.parent / "library management project"
ROLES = ("student", "faculty", "admin")
TABLES = ("books", "book_issue", "membership", "student", "faculty", "admin")
DEFAULT_BOOKS = (
    ("Dr. A.P.J. Abdul Kalam", "Wings of Fire", 320, "ENG-0001"),
    ("R. K. Narayan", "The Guide", 280, "ENG-0002"),
    ("Rabindranath Tagore", "Gitanjali", 240, "ENG-0003"),
    ("George Orwell", "1984", 350, "ENG-0004"),
    ("Malorie Blackman", "Noughts + Crosses", 399, "SCI-0005"),
    ("S. Chand", "Engineering Mathematics", 620, "MAT-0006"),
    ("B. L. Theraja", "Basic Electrical Engineering", 745, "ECE-0007"),
    ("Yusuf Hamdi", "Clean Code", 590, "CSE-0008"),
    ("Cormen", "Introduction to Algorithms", 1150, "CSE-0009"),
    ("Balagurusamy", "Object Oriented Programming with C++", 680, "CSE-0010"),
    ("H. C. Verma", "Concepts of Physics Vol. 1", 780, "PHY-0011"),
    ("A. P. French", "Vibrations and Waves", 520, "PHY-0012"),
    ("Günther Gschwind", "Organic Chemistry", 810, "CHEM-0013"),
    ("J. D. Lee", "Concise Inorganic Chemistry", 660, "CHEM-0014"),
    ("Gartner", "Management Information Systems", 725, "MGT-0015"),
    ("Khan", "Indian Constitution", 445, "POL-0016"),
    ("R. D. Sharma", "Objective Arithmetic", 260, "MAT-0017"),
    ("D. K. Mishra", "Data Structures Using C", 495, "CSE-0018"),
    ("Premchand", "Godan", 210, "HIN-0019"),
    ("Premchand", "Nirmala", 225, "HIN-0020"),
    ("Charles Darwin", "On the Origin of Species", 560, "BIO-0021"),
    ("M. R. Spiegel", "Schaum's Statistics", 640, "MAT-0022"),
    ("Steve Jobs", "The Innovation Secrets", 470, "MGT-0023"),
    ("Emily Dickinson", "Selected Poems", 310, "ENG-0024"),
)
DEMO_MEMBERS = (
    (1, "MS-001", "STU001", "Aarav Sharma", "9812345001", "aarav.sharma@college.edu", "student"),
    (13, "MS-013", "FAC001", "Dr. Sunil Mehta", "9823456001", "sunil.mehta@college.edu", "faculty"),
    (17, "MS-017", "ADM001", "Ramesh Gupta", "9834567001", "ramesh.gupta@college.edu", "admin"),
)
DEMO_PASSWORDS = {"STU001": "student123", "FAC001": "faculty123", "ADM001": "admin123"}


def create_app(test_config=None):
    app = Flask(
        __name__,
        static_folder=str(FRONTEND),
        static_url_path="",
    )
    app.config.from_mapping(
        DATABASE=os.environ.get("DATABASE_PATH", str(ROOT / "library.db")),
        APP_ENV=os.environ.get("APP_ENV", "development").lower(),
        SECRET_KEY=os.environ.get("SECRET_KEY"),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("APP_ENV", "development").lower() == "production",
        SESSION_COOKIE_NAME=(
            "__Host-library_session"
            if os.environ.get("APP_ENV", "development").lower() == "production"
            else "library_session"
        ),
        SESSION_COOKIE_PATH="/",
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        MAX_CONTENT_LENGTH=1024 * 1024,
        TRUSTED_HOSTS=None,
    )
    if test_config:
        app.config.update(test_config)

    production = app.config["APP_ENV"] == "production"
    if production and (not app.config["SECRET_KEY"] or len(app.config["SECRET_KEY"]) < 32):
        raise RuntimeError("Production requires a SECRET_KEY of at least 32 characters.")
    if production and not os.environ.get("ALLOWED_HOSTS"):
        raise RuntimeError("Production requires ALLOWED_HOSTS to contain the deployed host name(s).")
    if production:
        hosts = [host.strip() for host in os.environ["ALLOWED_HOSTS"].split(",") if host.strip()]
        if not hosts:
            raise RuntimeError("ALLOWED_HOSTS must contain at least one host name.")
        app.config["TRUSTED_HOSTS"] = hosts
    elif not app.config["SECRET_KEY"]:
        app.config["SECRET_KEY"] = secrets.token_hex(32)

    if os.environ.get("BEHIND_PROXY", "").lower() == "true":
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    with app.app_context():
        initialize_database(app)

    @app.after_request
    def security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; "
            "font-src 'self' https://cdn.jsdelivr.net https://fonts.gstatic.com data:; "
            "img-src 'self' data:; connect-src 'self'; "
            "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
        )
        if app.config["APP_ENV"] == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        elif request.path.endswith((".html", ".js", ".css")):
            response.headers["Cache-Control"] = "no-cache"
        return response

    @app.before_request
    def protect_api():
        if not request.path.startswith("/api/"):
            return None
        if request.path in ("/api/health", "/api/config") and request.method == "GET":
            return None
        if request.path in ("/api/health", "/api/login") and request.method == "POST":
            if not valid_origin():
                return jsonify({"message": "Request origin is not allowed."}), 403
            return None

        user_id = session.get("user_id")
        version = session.get("auth_version")
        if not user_id:
            return jsonify({"message": "Please sign in again to continue."}), 401

        member = get_db().execute(
            "SELECT id, code, name, role, email, phone, active, auth_version "
            "FROM members WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not member or not member["active"] or member["auth_version"] != version:
            session.clear()
            return jsonify({"message": "Your session is no longer valid. Please sign in again."}), 401
        g.member = member

        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            if not valid_origin():
                return jsonify({"message": "Request origin is not allowed."}), 403
            supplied = request.headers.get("X-CSRF-Token", "")
            expected = session.get("csrf_token", "")
            if not expected or not secrets.compare_digest(supplied, expected):
                return jsonify({"message": "The security token is missing or expired. Refresh and try again."}), 403

        if request.path == "/api/state" and request.method == "PUT" and member["role"] != "admin":
            return jsonify({"message": "Administrator access is required."}), 403
        if request.path.startswith("/api/members/") and member["role"] != "admin":
            return jsonify({"message": "Administrator access is required."}), 403
        return None

    @app.get("/")
    def index():
        return send_from_directory(app.static_folder, "index.html")

    @app.get("/api/health")
    def health():
        return jsonify({"ok": True})

    @app.get("/api/config")
    def public_config():
        return jsonify({"demoMode": app.config["APP_ENV"] != "production"})

    @app.post("/api/login")
    def login():
        payload = request.get_json(silent=True) or {}
        code = str(payload.get("code", "")).strip().upper()
        password = str(payload.get("password", ""))
        if not code or not password or len(code) > 24 or len(password) > 256:
            return jsonify({"message": "Enter a valid member code and password."}), 400

        now = int(time.time())
        address = request.remote_addr or "unknown"
        connection = get_db()
        connection.execute("BEGIN IMMEDIATE")
        attempt_key = address + "|" + code
        attempt = connection.execute(
            "SELECT failures, window_start, blocked_until FROM login_attempts WHERE ip = ?",
            (attempt_key,),
        ).fetchone()
        if attempt and attempt["blocked_until"] and attempt["blocked_until"] > now:
            connection.rollback()
            return jsonify({"message": "Too many sign-in attempts. Try again later."}), 429

        member = connection.execute(
            "SELECT id, code, name, role, email, phone, password_hash, active, auth_version "
            "FROM members WHERE code = ? COLLATE NOCASE",
            (code,),
        ).fetchone()
        password_ok = bool(
            member
            and member["active"]
            and member["password_hash"]
            and check_password_hash(member["password_hash"], password)
        )
        if not password_ok:
            failures = attempt["failures"] + 1 if attempt and now - attempt["window_start"] < 900 else 1
            window_start = attempt["window_start"] if attempt and now - attempt["window_start"] < 900 else now
            blocked_until = now + 900 if failures >= 5 else None
            connection.execute(
                "INSERT INTO login_attempts (ip, failures, window_start, blocked_until) VALUES (?, ?, ?, ?) "
                "ON CONFLICT(ip) DO UPDATE SET failures=excluded.failures, "
                "window_start=excluded.window_start, blocked_until=excluded.blocked_until",
                (attempt_key, failures, window_start, blocked_until),
            )
            connection.commit()
            return jsonify({"message": "Invalid member code or password."}), 401

        connection.execute("DELETE FROM login_attempts WHERE ip = ?", (attempt_key,))
        connection.commit()
        session.clear()
        session.permanent = True
        session["user_id"] = member["id"]
        session["auth_version"] = member["auth_version"]
        session["csrf_token"] = secrets.token_urlsafe(32)
        return jsonify(
            {
                "id": member["id"],
                "code": member["code"],
                "name": member["name"],
                "role": member["role"],
                "email": member["email"] or "",
                "csrfToken": session["csrf_token"],
            }
        )

    @app.get("/api/session")
    def current_session():
        return jsonify(
            {
                "id": g.member["id"],
                "code": g.member["code"],
                "name": g.member["name"],
                "role": g.member["role"],
                "email": g.member["email"] or "",
                "csrfToken": session["csrf_token"],
            }
        )

    @app.post("/api/logout")
    def logout():
        session.clear()
        return jsonify({"ok": True})

    @app.post("/api/change-password")
    def change_password():
        payload = request.get_json(silent=True) or {}
        current_password = str(payload.get("currentPassword", ""))
        new_password = str(payload.get("newPassword", ""))
        if not valid_password(new_password):
            return jsonify({"message": "Use a 12–128 character password."}), 400

        member = get_db().execute(
            "SELECT password_hash FROM members WHERE id = ?", (g.member["id"],)
        ).fetchone()
        if not member or not member["password_hash"] or not check_password_hash(
            member["password_hash"], current_password
        ):
            return jsonify({"message": "Current password is incorrect."}), 403

        update_password(g.member["id"], new_password)
        session["auth_version"] += 1
        session["csrf_token"] = secrets.token_urlsafe(32)
        return jsonify({"ok": True, "csrfToken": session["csrf_token"]})

    @app.post("/api/members/<int:member_id>/password")
    def admin_set_password(member_id):
        payload = request.get_json(silent=True) or {}
        new_password = str(payload.get("password", ""))
        if not valid_password(new_password):
            return jsonify({"message": "Use a 12–128 character password."}), 400
        if member_id == g.member["id"]:
            return jsonify({"message": "Use Change Password for your own account."}), 400

        try:
            update_password(member_id, new_password)
        except LookupError:
            return jsonify({"message": "Member not found."}), 404
        return jsonify({"ok": True})

    @app.get("/api/state")
    def load_state():
        state = relational_state(get_db())
        if g.member["role"] == "admin":
            return jsonify(state)

        member_id = g.member["id"]
        state["membership"] = [row for row in state["membership"] if row["M_ID"] == member_id]
        for role in ROLES:
            state[role] = [row for row in state[role] if row["M_ID"] == member_id]
        state["book_issue"] = [row for row in state["book_issue"] if row["M_ID"] == member_id]
        return jsonify(state)

    @app.put("/api/state")
    def save_state():
        payload = request.get_json(silent=True) or {}
        state = payload.get("state")
        passwords = payload.get("passwords", {})
        if not isinstance(passwords, dict) or len(passwords) > 500:
            return jsonify({"message": "Member password data has an invalid format."}), 400
        if any(not valid_password(str(password)) for password in passwords.values()):
            return jsonify({"message": "Each member password must contain 12–128 characters."}), 400
        message = validate_state(state)
        if message:
            return jsonify({"message": message}), 400
        try:
            replace_relational_state(get_db(), state, passwords)
        except sqlite3.IntegrityError:
            return jsonify({"message": "A code, serial number, or record relationship conflicts with existing data."}), 409
        return jsonify({"ok": True})

    @app.get("/<path:filename>")
    def frontend_file(filename):
        if filename.startswith("api/") or filename.startswith("."):
            return jsonify({"message": "Not found."}), 404
        return send_from_directory(app.static_folder, filename)

    return app


def get_db():
    if "db" not in g:
        connection = sqlite3.connect(
            current_app_config("DATABASE"),
            timeout=10,
            isolation_level=None,
        )
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 10000")
        g.db = connection
    return g.db


def current_app_config(key):
    from flask import current_app

    return current_app.config[key]


def close_db(_error=None):
    connection = g.pop("db", None)
    if connection is not None:
        connection.close()


def valid_origin():
    origin = request.headers.get("Origin")
    if not origin:
        return True
    return origin.rstrip("/") == request.host_url.rstrip("/")


def valid_password(password):
    return 12 <= len(password) <= 128 and "\x00" not in password


def update_password(member_id, password):
    connection = get_db()
    cursor = connection.execute(
        "UPDATE members SET password_hash = ?, auth_version = auth_version + 1 WHERE id = ?",
        (generate_password_hash(password), member_id),
    )
    if cursor.rowcount != 1:
        raise LookupError("Member not found")


def initialize_database(app):
    path = Path(app.config["DATABASE"])
    path.parent.mkdir(parents=True, exist_ok=True)
    backup_path = path.with_suffix(path.suffix + ".pre-production.bak")
    if path.exists() and path.stat().st_size and not backup_path.exists():
        source = sqlite3.connect(str(path))
        backup = sqlite3.connect(str(backup_path))
        try:
            source.backup(backup)
        finally:
            backup.close()
            source.close()

    connection = sqlite3.connect(str(path), timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 10000")
    connection.execute("PRAGMA journal_mode = WAL")
    try:
        connection.execute("BEGIN IMMEDIATE")
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        if version < 1:
            migrate_legacy_database(connection, app.config["APP_ENV"] != "production")
        create_schema(connection)
        if app.config["APP_ENV"] == "production":
            hardened = connection.execute(
                "SELECT value FROM app_meta WHERE key = 'production_credentials_hardened'"
            ).fetchone()
            if not hardened:
                connection.execute(
                    "UPDATE members SET password_hash = NULL, auth_version = auth_version + 1"
                )
            bootstrap_admin(connection)
            if not hardened:
                connection.execute(
                    "INSERT INTO app_meta (key, value) VALUES ('production_credentials_hardened', '1')"
                )
        elif connection.execute("SELECT COUNT(*) FROM members").fetchone()[0] == 0:
            seed_development_data(connection)
        connection.execute("PRAGMA user_version = 2")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
    app.teardown_appcontext(close_db)


def table_names(connection):
    return {
        row[0]
        for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")
    }


def migrate_legacy_database(connection, keep_demo_passwords):
    names = table_names(connection)
    legacy_names = {
        "users": "legacy_users",
        "books": "legacy_books",
        "issue_history": "legacy_issue_history",
        "app_state": "legacy_app_state",
    }
    for old, new in legacy_names.items():
        if old in names and new not in names:
            connection.execute('ALTER TABLE "{}" RENAME TO "{}"'.format(old, new))

    create_schema(connection)
    names = table_names(connection)
    state = None
    if "legacy_app_state" in names:
        row = connection.execute("SELECT state_json FROM legacy_app_state WHERE id = 1").fetchone()
        if row:
            try:
                state = json.loads(row["state_json"])
            except (TypeError, json.JSONDecodeError):
                state = None

    old_users = {}
    if "legacy_users" in names:
        for row in connection.execute("SELECT * FROM legacy_users"):
            old_users[str(row["code"]).upper()] = row

    if state:
        cards = state.get("membership", [])
        people = {
            str(member.get("M_ID")): (role, member)
            for role in ROLES
            for member in state.get(role, [])
        }
        for card in cards:
            member_id = int(card.get("M_ID", 0))
            code = str(card.get("Code", "")).strip().upper()
            role_and_person = people.get(str(member_id))
            if not code or not role_and_person:
                continue
            role, person = role_and_person
            old_user = old_users.get(code)
            password = None
            if keep_demo_passwords and old_user:
                password = generate_password_hash(
                    DEMO_PASSWORDS.get(
                        code,
                        {"student": "student123", "faculty": "faculty123", "admin": "admin123"}[role],
                    )
                )
            insert_member(
                connection,
                member_id,
                code,
                str(person.get("Name", "")).strip(),
                role,
                str(person.get("Email", "")).strip(),
                str(person.get("Ph_No", "")).strip(),
                str(card.get("Sl_No", "")).strip(),
                password,
            )
        books = state.get("books", [])
        for book in books:
            connection.execute(
                "INSERT INTO books (id, author, title, price, serial_no) VALUES (?, ?, ?, ?, ?)",
                (
                    int(book["B_ID"]),
                    str(book.get("A_Name", "")).strip(),
                    str(book.get("B_Name", "")).strip(),
                    float(book.get("Price", 0)),
                    str(book.get("Sl_No", "")).strip().upper(),
                ),
            )

        code_to_id = {
            row["code"]: row["id"]
            for row in connection.execute("SELECT id, code FROM members")
        }
        for issue in state.get("book_issue", []):
            member = connection.execute(
                "SELECT code FROM members WHERE id = ?", (int(issue.get("M_ID", 0)),)
            ).fetchone()
            if not member:
                continue
            insert_migrated_issue(
                connection,
                int(issue["B_Issue"]),
                int(issue["B_ID"]),
                code_to_id[member["code"]],
                issue.get("Issue_On"),
                issue.get("Due_On"),
                issue.get("B_Return"),
            )

    elif "legacy_users" in names:
        for row in connection.execute("SELECT * FROM legacy_users"):
            code = str(row["code"]).strip().upper()
            role = row["role"] if row["role"] in ROLES else "student"
            insert_member(
                connection,
                row["id"],
                code,
                row["name"] or code,
                role,
                "{}@college.edu".format(code.lower()),
                "",
                "MS-{:03d}".format(row["id"]),
                (
                    generate_password_hash(
                        {"student": "student123", "faculty": "faculty123", "admin": "admin123"}[role]
                    )
                    if keep_demo_passwords
                    else None
                ),
            )

    if not state and "legacy_books" in names:
        for row in connection.execute("SELECT * FROM legacy_books"):
            connection.execute(
                "INSERT INTO books (id, author, title, price, serial_no) VALUES (?, ?, ?, ?, ?)",
                (row["id"], row["author"], row["title"], row["price"], row["serial_no"]),
            )
    if not state and "legacy_issue_history" in names:
        for row in connection.execute("SELECT * FROM legacy_issue_history"):
            member = connection.execute(
                "SELECT id FROM members WHERE code = ? COLLATE NOCASE", (row["member_code"],)
            ).fetchone()
            if member:
                insert_migrated_issue(
                    connection,
                    row["id"],
                    row["book_id"],
                    member["id"],
                    row["issue_date"],
                    row["due_date"],
                    row["return_date"],
                )


def create_schema(connection):
    statements = (
        """
        CREATE TABLE IF NOT EXISTS members (
            id INTEGER PRIMARY KEY,
            card_serial TEXT NOT NULL UNIQUE,
            code TEXT NOT NULL UNIQUE COLLATE NOCASE,
            name TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'admin')),
            phone TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            password_hash TEXT,
            active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
            auth_version INTEGER NOT NULL DEFAULT 1
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS books (
            id INTEGER PRIMARY KEY,
            author TEXT NOT NULL,
            title TEXT NOT NULL,
            price REAL NOT NULL CHECK (price >= 0),
            serial_no TEXT NOT NULL UNIQUE
        );
        """,
        """
        CREATE TABLE IF NOT EXISTS issues (
            id INTEGER PRIMARY KEY,
            book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
            member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
            issue_date TEXT NOT NULL,
            due_date TEXT NOT NULL,
            return_date TEXT,
            CHECK (return_date IS NULL OR return_date >= issue_date)
        );
        """,
        "CREATE UNIQUE INDEX IF NOT EXISTS one_open_issue_per_book "
        "ON issues(book_id) WHERE return_date IS NULL",
        "CREATE INDEX IF NOT EXISTS issues_member_id ON issues(member_id)",
        "CREATE INDEX IF NOT EXISTS issues_issue_date ON issues(issue_date)",
        """
        CREATE TABLE IF NOT EXISTS login_attempts (
            ip TEXT PRIMARY KEY,
            failures INTEGER NOT NULL,
            window_start INTEGER NOT NULL,
            blocked_until INTEGER
        )
        """,
        """
        CREATE TABLE IF NOT EXISTS app_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        """,
    )
    for statement in statements:
        connection.execute(statement)


def insert_migrated_issue(connection, issue_id, book_id, member_id, issue_date, due_date, return_date):
    try:
        connection.execute(
            """INSERT INTO issues
               (id, book_id, member_id, issue_date, due_date, return_date)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (issue_id, book_id, member_id, issue_date, due_date, return_date),
        )
    except sqlite3.IntegrityError:
        duplicate = connection.execute(
            """SELECT id FROM issues
               WHERE book_id = ? AND member_id = ? AND issue_date = ?
                 AND due_date = ? AND return_date IS NULL""",
            (book_id, member_id, issue_date, due_date),
        ).fetchone()
        if return_date is None and duplicate:
            logging.getLogger(__name__).warning(
                "Skipped duplicate open issue %s for book %s; duplicate source data remains in legacy backups.",
                issue_id,
                book_id,
            )
            return
        raise


def insert_member(connection, member_id, code, name, role, email, phone, card_serial, password_hash):
    connection.execute(
        """INSERT INTO members
           (id, card_serial, code, name, role, phone, email, password_hash)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (member_id, card_serial, code, name or code, role, phone, email, password_hash),
    )


def bootstrap_admin(connection):
    code = os.environ.get("BOOTSTRAP_ADMIN_CODE", "").strip().upper()
    name = os.environ.get("BOOTSTRAP_ADMIN_NAME", "").strip()
    password = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD", "")
    active_admin = connection.execute(
        """SELECT id FROM members
           WHERE role = 'admin' AND active = 1 AND password_hash IS NOT NULL
           LIMIT 1"""
    ).fetchone()
    if not code and not name and not password and active_admin:
        return
    if not code or not name or not valid_password(password):
        raise RuntimeError(
            "Production requires BOOTSTRAP_ADMIN_CODE, BOOTSTRAP_ADMIN_NAME, "
            "and a 12–128 character BOOTSTRAP_ADMIN_PASSWORD."
        )
    existing = connection.execute(
        "SELECT id, role, password_hash FROM members WHERE code = ? COLLATE NOCASE", (code,)
    ).fetchone()
    if existing and existing["role"] != "admin":
        raise RuntimeError("BOOTSTRAP_ADMIN_CODE is already assigned to a non-admin member.")
    if existing and not existing["password_hash"]:
        connection.execute(
            "UPDATE members SET name=?, password_hash=?, active=1 WHERE id=?",
            (name, generate_password_hash(password), existing["id"]),
        )
    elif existing:
        connection.execute("UPDATE members SET active=1 WHERE id=?", (existing["id"],))
    else:
        next_id = connection.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM members").fetchone()[0]
        connection.execute(
            """INSERT INTO members
               (id, card_serial, code, name, role, password_hash)
               VALUES (?, ?, ?, ?, 'admin', ?)""",
            (
                next_id,
                "MS-{:03d}".format(next_id),
                code,
                name,
                generate_password_hash(password),
            ),
        )


def seed_development_data(connection):
    for member_id, card, code, name, phone, email, role in DEMO_MEMBERS:
        insert_member(
            connection,
            member_id,
            code,
            name,
            role,
            email,
            phone,
            card,
            generate_password_hash(DEMO_PASSWORDS[code]),
        )
    connection.executemany(
        "INSERT OR IGNORE INTO books (id, author, title, price, serial_no) VALUES (?, ?, ?, ?, ?)",
        [
            (index, author, title, price, serial)
            for index, (author, title, price, serial) in enumerate(DEFAULT_BOOKS, 1)
        ],
    )


def relational_state(connection):
    state = {table: [] for table in TABLES}
    for row in connection.execute(
        "SELECT id, author, title, price, serial_no FROM books ORDER BY id"
    ):
        state["books"].append(
            {
                "B_ID": row["id"],
                "A_Name": row["author"],
                "B_Name": row["title"],
                "Price": row["price"],
                "Sl_No": row["serial_no"],
            }
        )
    for row in connection.execute(
        "SELECT id, card_serial, code, name, role, phone, email FROM members ORDER BY id"
    ):
        state["membership"].append(
            {"M_ID": row["id"], "Sl_No": row["card_serial"], "Code": row["code"]}
        )
        state[row["role"]].append(
            {
                "M_ID": row["id"],
                "Code": row["code"],
                "Name": row["name"],
                "Ph_No": row["phone"],
                "Email": row["email"],
            }
        )
    for row in connection.execute(
        "SELECT id, return_date, book_id, member_id, issue_date, due_date FROM issues ORDER BY id"
    ):
        state["book_issue"].append(
            {
                "B_Issue": row["id"],
                "B_Return": row["return_date"],
                "B_ID": row["book_id"],
                "M_ID": row["member_id"],
                "Issue_On": row["issue_date"],
                "Due_On": row["due_date"],
            }
        )
    return state


def validate_state(state):
    if not isinstance(state, dict) or any(not isinstance(state.get(table), list) for table in TABLES):
        return "Library data has an invalid format."
    if not state["admin"]:
        return "At least one administrator account must remain."

    def unique(rows, key, label):
        values = [str(row.get(key, "")).strip().lower() for row in rows]
        if any(not value for value in values) or len(values) != len(set(values)):
            return "{} values must be present and unique.".format(label)
        return None

    for table, key, label in (
        ("books", "B_ID", "Book ID"),
        ("books", "Sl_No", "Book serial number"),
        ("membership", "M_ID", "Member ID"),
        ("membership", "Code", "Member code"),
        ("membership", "Sl_No", "Membership card serial"),
        ("book_issue", "B_Issue", "Issue ID"),
    ):
        error = unique(state[table], key, label)
        if error:
            return error

    book_ids = set()
    for book in state["books"]:
        try:
            book_id = int(book["B_ID"])
            price = float(book["Price"])
        except (KeyError, TypeError, ValueError):
            return "Each book needs a numeric ID and price."
        if book_id < 1 or price < 0 or price > 100000000:
            return "Book IDs and prices are outside the allowed range."
        if not str(book.get("A_Name", "")).strip() or not str(book.get("B_Name", "")).strip():
            return "Each book needs a title and author."
        book_ids.add(book_id)

    member_ids = set()
    member_codes = set()
    role_counts = {role: 0 for role in ROLES}
    for role in ROLES:
        for person in state[role]:
            try:
                member_id = int(person["M_ID"])
            except (KeyError, TypeError, ValueError):
                return "Each member needs a numeric ID."
            code = str(person.get("Code", "")).strip().upper()
            if member_id < 1 or member_id in member_ids or not code or code in member_codes:
                return "Member IDs and login codes must be unique and valid."
            member_ids.add(member_id)
            member_codes.add(code)
            role_counts[role] += 1
    card_ids = set()
    for card in state["membership"]:
        try:
            member_id = int(card["M_ID"])
        except (KeyError, TypeError, ValueError):
            return "Each membership needs a numeric member ID."
        if member_id not in member_ids or member_id in card_ids:
            return "Every membership must match exactly one member."
        card_ids.add(member_id)
        person = next(
            person for role in ROLES for person in state[role]
            if int(person["M_ID"]) == member_id
        )
        if str(card.get("Code", "")).strip().upper() != str(person.get("Code", "")).strip().upper():
            return "Membership and member login codes must match."
    if card_ids != member_ids:
        return "Every member needs a membership card."

    issue_ids = set()
    open_books = set()
    for issue in state["book_issue"]:
        try:
            issue_id = int(issue["B_Issue"])
            book_id = int(issue["B_ID"])
            member_id = int(issue["M_ID"])
            issue_date = str(issue["Issue_On"])
            due_date = str(issue["Due_On"])
        except (KeyError, TypeError, ValueError):
            return "Each issue needs valid IDs and issue/due dates."
        if issue_id < 1 or issue_id in issue_ids or book_id not in book_ids or member_id not in member_ids:
            return "Issue IDs and book/member references must be valid and unique."
        returned = issue.get("B_Return")
        try:
            parsed_issue = date.fromisoformat(issue_date)
            parsed_due = date.fromisoformat(due_date)
            parsed_return = date.fromisoformat(str(returned)) if returned else None
        except ValueError:
            return "Issue, due, and return dates must be valid ISO dates."
        if parsed_due < parsed_issue:
            return "Due dates cannot be earlier than issue dates."
        if parsed_return and parsed_return < parsed_issue:
            return "Return dates must be valid ISO dates after the issue date."
        if not returned:
            if book_id in open_books:
                return "A book copy cannot have more than one open issue."
            open_books.add(book_id)
        issue_ids.add(issue_id)
    return None


def replace_relational_state(connection, state, passwords):
    old_members = {
        row["id"]: row
        for row in connection.execute(
            "SELECT id, code, role, auth_version, password_hash FROM members"
        )
    }
    new_members = {}
    for card in state["membership"]:
        member_id = int(card["M_ID"])
        person = next(
            person
            for role in ROLES
            for person in state[role]
            if int(person["M_ID"]) == member_id
        )
        old = old_members.get(member_id)
        code = str(card["Code"]).strip().upper()
        role = next(role for role in ROLES if any(int(p["M_ID"]) == member_id for p in state[role]))
        changed_auth = old and (old["code"].upper() != code or old["role"] != role)
        password_hash = old["password_hash"] if old else None
        auth_version = old["auth_version"] + 1 if changed_auth else (old["auth_version"] if old else 1)
        raw_password = passwords.get(str(member_id))
        if raw_password is not None:
            password_hash = generate_password_hash(str(raw_password))
            if old:
                auth_version += 1
        new_members[member_id] = (
            member_id,
            str(card["Sl_No"]).strip().upper(),
            code,
            str(person["Name"]).strip(),
            role,
            str(person.get("Ph_No", "")).strip(),
            str(person.get("Email", "")).strip().lower(),
            password_hash,
            auth_version,
        )

    connection.execute("BEGIN IMMEDIATE")
    try:
        connection.execute("DELETE FROM issues")
        connection.execute("DELETE FROM books")
        connection.execute("DELETE FROM members")
        connection.executemany(
            """INSERT INTO members
               (id, card_serial, code, name, role, phone, email, password_hash, auth_version)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            list(new_members.values()),
        )
        connection.executemany(
            "INSERT INTO books (id, author, title, price, serial_no) VALUES (?, ?, ?, ?, ?)",
            [
                (
                    int(book["B_ID"]),
                    str(book["A_Name"]).strip(),
                    str(book["B_Name"]).strip(),
                    float(book["Price"]),
                    str(book["Sl_No"]).strip().upper(),
                )
                for book in state["books"]
            ],
        )
        connection.executemany(
            """INSERT INTO issues (id, book_id, member_id, issue_date, due_date, return_date)
               VALUES (?, ?, ?, ?, ?, ?)""",
            [
                (
                    int(issue["B_Issue"]),
                    int(issue["B_ID"]),
                    int(issue["M_ID"]),
                    issue["Issue_On"],
                    issue["Due_On"],
                    issue.get("B_Return"),
                )
                for issue in state["book_issue"]
            ],
        )
        connection.commit()
    except Exception:
        connection.rollback()
        raise


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "8000")), debug=False)
