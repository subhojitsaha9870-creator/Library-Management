import argparse
import sqlite3
import sys
from pathlib import Path


DEFAULT_DATABASE = Path(__file__).with_name("library.db")
COLUMN_WIDTHS = (6, 40, 30, 14, 14)


def display_cell(value, width):
    text = " ".join(str(value if value is not None else "").split())
    if len(text) > width:
        return text[: width - 3] + "..."
    return text.ljust(width)


def print_books(rows):
    headings = ("ID", "TITLE", "AUTHOR", "SERIAL NO.", "PRICE")
    widths = tuple(max(width, len(heading)) for width, heading in zip(COLUMN_WIDTHS, headings))
    border = "+-" + "-+-".join("-" * width for width in widths) + "-+"

    print(border)
    print("| " + " | ".join(display_cell(value, width) for value, width in zip(headings, widths)) + " |")
    print(border)
    for row in rows:
        values = (
            str(row["id"]).rjust(widths[0]),
            display_cell(row["title"], widths[1]),
            display_cell(row["author"], widths[2]),
            display_cell(row["serial_no"], widths[3]),
            format(float(row["price"]), ",.2f").rjust(widths[4]),
        )
        print("| " + " | ".join(values) + " |")
    print(border)
    print("{} book(s) found.".format(len(rows)))


def main():
    parser = argparse.ArgumentParser(description="List books in the library SQLite database.")
    parser.add_argument(
        "--db",
        type=Path,
        default=DEFAULT_DATABASE,
        help="database file (default: backend/library.db)",
    )
    parser.add_argument("--search", default="", help="filter by title, author, or serial number")
    args = parser.parse_args()

    database = args.db.expanduser().resolve()
    if not database.is_file():
        parser.exit(2, "Database not found: {}\n".format(database))

    try:
        connection = sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)
        connection.row_factory = sqlite3.Row
        try:
            rows = connection.execute(
                """SELECT id, title, author, serial_no, price
                   FROM books
                   WHERE ? = ''
                      OR instr(lower(title), lower(?)) > 0
                      OR instr(lower(author), lower(?)) > 0
                      OR instr(lower(serial_no), lower(?)) > 0
                   ORDER BY id""",
                (args.search, args.search, args.search, args.search),
            ).fetchall()
        finally:
            connection.close()
    except sqlite3.Error as error:
        parser.exit(2, "Could not read {}: {}\n".format(database, error))

    if rows:
        print_books(rows)
    else:
        print("No books found.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
