from contextlib import redirect_stdout
from io import StringIO
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from add_book import add_book, main


class AddBookTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="library-add-book-test-")
        self.database = Path(self.directory.name) / "library.db"
        self.connection = sqlite3.connect(self.database, isolation_level=None)
        self.connection.execute(
            """CREATE TABLE books (
                id INTEGER PRIMARY KEY,
                author TEXT NOT NULL,
                title TEXT NOT NULL,
                price REAL NOT NULL CHECK (price >= 0),
                serial_no TEXT NOT NULL UNIQUE
            )"""
        )

    def tearDown(self):
        self.connection.close()
        self.directory.cleanup()

    def test_add_book_normalizes_serial_and_commits_record(self):
        book = add_book(
            self.connection,
            "1",
            "The Pragmatic Programmer",
            "Andrew Hunt",
            "850",
            "gen-0025",
        )

        self.assertEqual(book["serial_no"], "GEN-0025")
        row = self.connection.execute(
            "SELECT id, author, title, price, serial_no FROM books"
        ).fetchone()
        self.assertEqual(row, (1, "Andrew Hunt", "The Pragmatic Programmer", 850.0, "GEN-0025"))

    def test_duplicate_id_or_serial_is_rejected_without_inserting(self):
        add_book(self.connection, 1, "A Book", "An Author", 100, "GEN-0001")

        with self.assertRaisesRegex(ValueError, "Book ID"):
            add_book(self.connection, 1, "Another Book", "Another Author", 200, "GEN-0002")
        with self.assertRaisesRegex(ValueError, "serial number"):
            add_book(self.connection, 2, "Another Book", "Another Author", 200, "gen-0001")

        count = self.connection.execute("SELECT COUNT(*) FROM books").fetchone()[0]
        self.assertEqual(count, 1)

    def test_invalid_serial_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Serial number"):
            add_book(self.connection, 1, "A Book", "An Author", 100, "BAD_SERIAL")

        count = self.connection.execute("SELECT COUNT(*) FROM books").fetchone()[0]
        self.assertEqual(count, 0)

    def test_interactive_command_adds_a_book_to_selected_database(self):
        answers = ["", "A Pragmatic Book", "An Author", "200", ""]
        output = StringIO()
        with patch.object(sys, "argv", ["add_book.py", "--db", str(self.database)]):
            with patch("builtins.input", side_effect=answers):
                with redirect_stdout(output):
                    self.assertEqual(main(), 0)

        self.assertIn('Added "A Pragmatic Book"', output.getvalue())
        self.assertEqual(
            self.connection.execute("SELECT id, serial_no FROM books").fetchone(),
            (1, "GEN-0001"),
        )


if __name__ == "__main__":
    unittest.main()
