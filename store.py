"""One SQLite store. OKX watchlist schema from accumulation-radar (MIT)."""
import sqlite3


def init_db(path):
    conn = sqlite3.connect(str(path), timeout=10, check_same_thread=False)
    c = conn.cursor()
    c.execute("""CREATE TABLE IF NOT EXISTS watchlist (
        symbol TEXT PRIMARY KEY, coin TEXT, added_date TEXT,
        sideways_days INT, range_pct REAL, avg_vol REAL,
        low_price REAL, high_price REAL, current_price REAL,
        score REAL, status TEXT DEFAULT 'watching'
    )""")
    conn.commit()
    return conn


def connect(path):
    db = init_db(path)
    db.row_factory = sqlite3.Row
    db.executescript("""
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=10000;
    CREATE TABLE IF NOT EXISTS raw (
      venue TEXT, symbol TEXT, kind TEXT, ts INTEGER,
      url TEXT NOT NULL, fetched INTEGER NOT NULL, payload TEXT NOT NULL,
      PRIMARY KEY(venue,symbol,kind,ts)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS raw_age ON raw(kind,ts);
    CREATE TABLE IF NOT EXISTS metrics (
      venue TEXT, symbol TEXT, boundary INTEGER, model TEXT, card TEXT NOT NULL,
      PRIMARY KEY(venue,symbol,boundary,model)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY, symbol TEXT, boundary INTEGER, reasons TEXT, snapshot TEXT,
      delivery TEXT NOT NULL, created INTEGER NOT NULL, sent INTEGER
    );
    CREATE TABLE IF NOT EXISTS desktop_alerts (
      id TEXT PRIMARY KEY, symbol TEXT NOT NULL, model TEXT NOT NULL, live INTEGER NOT NULL,
      created INTEGER NOT NULL, reasons TEXT NOT NULL, snapshot TEXT NOT NULL,
      book TEXT, book_raw TEXT
    );
    CREATE INDEX IF NOT EXISTS desktop_recent ON desktop_alerts(model,created DESC);
    CREATE INDEX IF NOT EXISTS desktop_stage ON desktop_alerts(symbol,model,live,created DESC);
    CREATE TABLE IF NOT EXISTS crossings(id TEXT PRIMARY KEY, active INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS event_created ON events(created DESC);
    CREATE INDEX IF NOT EXISTS event_time ON events(boundary DESC);
    CREATE VIEW IF NOT EXISTS degenview_scores AS
      SELECT symbol, boundary AS time, json_extract(card,'$.score') AS value
      FROM metrics WHERE venue='binance-usdm' AND model='example-1'
        AND json_extract(card,'$.score') IS NOT NULL;
    """)
    return db
