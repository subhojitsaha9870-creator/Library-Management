import atexit
import json
import os
import sqlite3
import tempfile
import unittest
from unittest.mock import patch


_test_root = tempfile.TemporaryDirectory(prefix="library-management-tests-")
atexit.register(_test_root.cleanup)
os.environ["APP_ENV"] = "development"
os.environ["DATABASE_PATH"] = os.path.join(_test_root.name, "imported-app.db")

from app import create_app  # noqa: E402


class LibraryApiTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="library-api-test-")
        self.database = os.path.join(self.directory.name, "library.db")
        self.app = create_app(
            {
                "APP_ENV": "testing",
                "DATABASE": self.database,
                "SECRET_KEY": "test-secret-key-that-is-long-enough",
                "TESTING": True,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        self.directory.cleanup()

    def login(self, code="ADM001", password="admin123"):
        response = self.client.post(
            "/api/login",
            json={"code": code, "password": password},
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        return response.get_json()

    def test_admin_login_loads_relational_state(self):
        self.login()
        response = self.client.get("/api/state")
        self.assertEqual(response.status_code, 200)
        state = response.get_json()
        self.assertEqual(len(state["books"]), 24)
        self.assertEqual(len(state["membership"]), 3)
        self.assertEqual(len(state["admin"]), 1)

    def test_csrf_origin_and_admin_role_are_enforced(self):
        user = self.login()
        state = self.client.get("/api/state").get_json()
        response = self.client.put("/api/state", json={"state": state, "passwords": {}})
        self.assertEqual(response.status_code, 403)

        response = self.client.put(
            "/api/state",
            headers={"X-CSRF-Token": user["csrfToken"], "Origin": "https://attacker.test"},
            json={"state": state, "passwords": {}},
        )
        self.assertEqual(response.status_code, 403)

        student = self.client
        student.post("/api/logout", headers={"X-CSRF-Token": user["csrfToken"]})
        student_user = self.login("STU001", "student123")
        student_state = student.get("/api/state").get_json()
        self.assertEqual(len(student_state["books"]), 24)
        self.assertEqual(len(student_state["membership"]), 1)
        response = student.put(
            "/api/state",
            headers={"X-CSRF-Token": student_user["csrfToken"]},
            json={"state": student_state, "passwords": {}},
        )
        self.assertEqual(response.status_code, 403)

    def test_password_change_invalidates_old_password_and_session(self):
        user = self.login()
        response = self.client.post(
            "/api/change-password",
            headers={"X-CSRF-Token": user["csrfToken"]},
            json={
                "currentPassword": "admin123",
                "newPassword": "a-new-password-123",
            },
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        self.assertEqual(
            self.client.get("/api/state").status_code,
            200,
            "The password change should keep the current session valid.",
        )

        self.client.post("/api/logout", headers={"X-CSRF-Token": response.get_json()["csrfToken"]})
        invalid = self.client.post(
            "/api/login",
            json={"code": "ADM001", "password": "admin123"},
        )
        self.assertEqual(invalid.status_code, 401)
        self.login("ADM001", "a-new-password-123")

    def test_production_upgrade_revokes_passwords_from_development_database(self):
        response = self.client.post(
            "/api/login",
            json={"code": "STU001", "password": "student123"},
        )
        self.assertEqual(response.status_code, 200)

        environment = {
            "APP_ENV": "production",
            "SECRET_KEY": "production-secret-key-with-at-least-32-chars",
            "ALLOWED_HOSTS": "library.example.test",
            "BOOTSTRAP_ADMIN_CODE": "ADM001",
            "BOOTSTRAP_ADMIN_NAME": "Production Admin",
            "BOOTSTRAP_ADMIN_PASSWORD": "production-admin-password",
        }
        with patch.dict(os.environ, environment, clear=False):
            production_app = create_app({"DATABASE": self.database, "TESTING": True})

        client = production_app.test_client()
        demo_login = client.post(
            "/api/login",
            json={"code": "STU001", "password": "student123"},
            base_url="https://library.example.test",
        )
        self.assertEqual(demo_login.status_code, 401)
        admin_login = client.post(
            "/api/login",
            json={"code": "ADM001", "password": environment["BOOTSTRAP_ADMIN_PASSWORD"]},
            base_url="https://library.example.test",
        )
        self.assertEqual(admin_login.status_code, 200)

    def test_login_throttle_is_scoped_to_ip_and_member_code(self):
        for _ in range(5):
            response = self.client.post(
                "/api/login",
                json={"code": "STU001", "password": "incorrect"},
            )
            self.assertEqual(response.status_code, 401)
        blocked = self.client.post(
            "/api/login",
            json={"code": "STU001", "password": "student123"},
        )
        self.assertEqual(blocked.status_code, 429)
        self.login("ADM001", "admin123")

    def test_production_migration_preserves_records_and_removes_demo_passwords(self):
        legacy_path = os.path.join(self.directory.name, "legacy.db")
        connection = sqlite3.connect(legacy_path)
        try:
            connection.executescript(
                """
                CREATE TABLE users (id INTEGER PRIMARY KEY, code TEXT NOT NULL);
                CREATE TABLE books (
                    id INTEGER PRIMARY KEY, author TEXT, title TEXT,
                    price REAL, serial_no TEXT
                );
                CREATE TABLE issue_history (
                    id INTEGER PRIMARY KEY, member_code TEXT, book_id INTEGER,
                    issue_date TEXT, due_date TEXT, return_date TEXT
                );
                CREATE TABLE app_state (id INTEGER PRIMARY KEY, state_json TEXT NOT NULL);
                INSERT INTO users (id, code) VALUES (1, 'STU001'), (17, 'ADM001');
                """
            )
        finally:
            connection.close()
        legacy_state = {
            "membership": [
                {"M_ID": 1, "Sl_No": "MS-001", "Code": "STU001"},
                {"M_ID": 17, "Sl_No": "MS-017", "Code": "ADM001"},
            ],
            "student": [
                {"M_ID": 1, "Code": "STU001", "Name": "Student One", "Email": "s@example.test"}
            ],
            "faculty": [],
            "admin": [
                {"M_ID": 17, "Code": "ADM001", "Name": "Old Admin", "Email": "a@example.test"}
            ],
            "books": [
                {"B_ID": 42, "A_Name": "Author", "B_Name": "Book", "Price": 12, "Sl_No": "ENG-0042"}
            ],
            "book_issue": [
                {
                    "B_Issue": 71,
                    "B_Return": None,
                    "B_ID": 42,
                    "M_ID": 1,
                    "Issue_On": "2025-01-01",
                    "Due_On": "2025-01-15",
                },
                {
                    "B_Issue": 72,
                    "B_Return": None,
                    "B_ID": 42,
                    "M_ID": 1,
                    "Issue_On": "2025-01-01",
                    "Due_On": "2025-01-15",
                },
            ],
        }
        connection = sqlite3.connect(legacy_path)
        try:
            connection.execute(
                "INSERT INTO app_state (id, state_json) VALUES (1, ?)",
                (json.dumps(legacy_state),),
            )
            connection.commit()
        finally:
            connection.close()

        environment = {
            "APP_ENV": "production",
            "SECRET_KEY": "production-secret-key-with-at-least-32-chars",
            "ALLOWED_HOSTS": "library.example.test",
            "BOOTSTRAP_ADMIN_CODE": "ADM001",
            "BOOTSTRAP_ADMIN_NAME": "Production Admin",
            "BOOTSTRAP_ADMIN_PASSWORD": "production-admin-password",
        }
        with patch.dict(os.environ, environment, clear=False):
            with self.assertLogs("app", level="WARNING") as migration_log:
                migrated = create_app({"DATABASE": legacy_path, "TESTING": True})

        client = migrated.test_client()
        admin = client.post(
            "/api/login",
            json={"code": "ADM001", "password": environment["BOOTSTRAP_ADMIN_PASSWORD"]},
            base_url="https://library.example.test",
        )
        self.assertEqual(admin.status_code, 200, admin.get_json())
        state = client.get("/api/state", base_url="https://library.example.test").get_json()
        self.assertEqual([book["B_ID"] for book in state["books"]], [42])
        self.assertEqual(len(state["book_issue"]), 1)
        self.assertEqual(state["book_issue"][0]["B_Issue"], 71)
        self.assertIn("Skipped duplicate open issue 72", migration_log.output[0])
        self.assertEqual(state["admin"][0]["Name"], "Production Admin")
        with patch.dict(
            os.environ,
            {
                "APP_ENV": "production",
                "SECRET_KEY": environment["SECRET_KEY"],
                "ALLOWED_HOSTS": environment["ALLOWED_HOSTS"],
                "BOOTSTRAP_ADMIN_CODE": "",
                "BOOTSTRAP_ADMIN_NAME": "",
                "BOOTSTRAP_ADMIN_PASSWORD": "",
            },
            clear=False,
        ):
            restarted = create_app({"DATABASE": legacy_path, "TESTING": True})
        self.assertEqual(
            restarted.test_client()
            .post(
                "/api/login",
                json={"code": "ADM001", "password": environment["BOOTSTRAP_ADMIN_PASSWORD"]},
                base_url="https://library.example.test",
            )
            .status_code,
            200,
            "A configured admin should remain able to log in after removing bootstrap settings.",
        )
        student_login = client.post(
            "/api/login",
            json={"code": "STU001", "password": "student123"},
            base_url="https://library.example.test",
        )
        self.assertEqual(student_login.status_code, 401)
        self.assertTrue(os.path.exists(legacy_path + ".pre-production.bak"))


if __name__ == "__main__":
    unittest.main()
