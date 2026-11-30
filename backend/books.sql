-- List the tables in the connected SQLite database.
SELECT name
FROM sqlite_master
WHERE type = 'table'
ORDER BY name;

-- List books in the library.
SELECT id, title, author, serial_no, price
FROM books
ORDER BY id;
