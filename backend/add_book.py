import argparse
import os
import re
import sqlite3
import sys
from pathlib import Path


DEFAULT_DATABASE = Path(os.environ.get("DATABASE_PATH", Path(__file__).with_name("library.db")))
SERIAL_PATTERN = re.compile(r"^[A-Za-z]{2,5}-\d{2,5}$")


def next_book_id(connection):
    row = connection.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM books").fetchone()
    return row[0]


def next_serial_no(connection):
    used = {
        row[0].upper()
        for row in connection.execute("SELECT serial_no FROM books")
    }
    for number in range(1, 100000):
        serial_no = "GEN-{:04d}".format(number)
        if serial_no not in used:
            return serial_no
    raise ValueError("No unused GEN serial numbers remain.")


def add_book(connection, book_id, title, author, price, serial_no):
    try:
        book_id = int(str(book_id).strip())
        price = int(str(price).strip())
    except (TypeError, ValueError):
        raise ValueError("Book ID and price must be whole numbers.")

    title = str(title).strip()
    author = str(author).strip()
    serial_no = str(serial_no).strip().upper()

    if book_id < 1:
        raise ValueError("Book ID must be a positive number.")
    if not 2 <= len(title) <= 120:
        raise ValueError("Title must contain 2 to 120 characters.")
    if not 2 <= len(author) <= 80:
        raise ValueError("Author must contain 2 to 80 characters.")
    if not 1 <= price <= 99999:
        raise ValueError("Price must be between 1 and 99999.")
    if not SERIAL_PATTERN.fullmatch(serial_no):
        raise ValueError("Serial number must look like GEN-0001 (2-5 letters, hyphen, 2-5 digits).")

    connection.execute("BEGIN IMMEDIATE")
    try:
        if connection.execute("SELECT 1 FROM books WHERE id = ?", (book_id,)).fetchone():
            raise ValueError("That Book ID is already in use.")
        if connection.execute(
            "SELECT 1 FROM books WHERE serial_no = ? COLLATE NOCASE", (serial_no,)
        ).fetchone():
            raise ValueError("That serial number is already in use.")

        connection.execute(
            "INSERT INTO books (id, author, title, price, serial_no) VALUES (?, ?, ?, ?, ?)",
            (book_id, author, title, price, serial_no),
        )
        connection.commit()
    except (ValueError, sqlite3.Error):
        connection.rollback()
        raise

    return {
        "id": book_id,
        "title": title,
        "author": author,
        "price": price,
        "serial_no": serial_no,
    }


def main():
    parser = argparse.ArgumentParser(
        description="Add a book to the local library SQLite database."
    )
    parser.add_argument(
        "--db",
        type=Path,
        default=DEFAULT_DATABASE,
        help="database file (default: backend/library.db)",
    )
    args = parser.parse_args()
    database = args.db.expanduser().resolve()

    if not database.is_file():
        parser.exit(2, "Database not found: {}\n".format(database))

    connection = None
    try:
        connection = sqlite3.connect(
            database.as_uri() + "?mode=rw",
            uri=True,
            timeout=10,
            isolation_level=None,
        )
        connection.execute("PRAGMA busy_timeout = 10000")

        suggested_id = next_book_id(connection)
        suggested_serial = next_serial_no(connection)
        print("Database: {}".format(database))
        book_id = input("Book ID [{}]: ".format(suggested_id)).strip() or suggested_id
        title = input("Book title: ")
        author = input("Author: ")
        price = input("Price (whole number): ")
        serial_no = input("Serial number [{}]: ".format(suggested_serial)).strip() or suggested_serial

        book = add_book(connection, book_id, title, author, price, serial_no)
    except KeyboardInterrupt:
        parser.exit(130, "\nCancelled; no book added.\n")
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.exit(1, "Could not add book: {}\n".format(error))
    finally:
        if connection is not None:
            connection.close()

    print(
        'Added "{}" by {} (ID {}, serial {}).'.format(
            book["title"], book["author"], book["id"], book["serial_no"]
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
