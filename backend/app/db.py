import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(os.environ.get("CATALOG_DATA", ROOT / "data"))
UPLOADS = DATA / "uploads"

SCHEMA = """
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin'))
);
CREATE UNIQUE INDEX users_local_email ON users(email) WHERE password IS NOT NULL;
CREATE UNIQUE INDEX users_single_admin ON users(role) WHERE role = 'admin';

CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_expires ON sessions(expires);

CREATE TABLE listings (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  price INTEGER NOT NULL,
  capacity INTEGER NOT NULL,
  area INTEGER NOT NULL,
  description TEXT NOT NULL,
  amenities TEXT NOT NULL,
  photos TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'published', 'changes')),
  moderator_note TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX listings_status_updated ON listings(status, updated DESC);
CREATE INDEX listings_owner_updated ON listings(owner_id, updated DESC);

CREATE TABLE reviews (
  listing_id TEXT NOT NULL REFERENCES listings(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (listing_id, author_id)
);

CREATE TABLE threads (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id),
  guest_id TEXT NOT NULL REFERENCES users(id),
  created INTEGER NOT NULL,
  UNIQUE (listing_id, guest_id)
);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id TEXT NOT NULL REFERENCES threads(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX messages_thread ON messages(thread_id, id DESC);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE INDEX notifications_user ON notifications(user_id, read, created DESC);
"""


def connect() -> sqlite3.Connection:
    DATA.mkdir(parents=True, exist_ok=True)
    UPLOADS.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DATA / "catalog.sqlite", check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=5000")
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version == 0:
        conn.executescript(SCHEMA)
        conn.execute("PRAGMA user_version=1")
        conn.commit()
        version = 1
    if version < 2:
        conn.executescript("""
        CREATE TABLE IF NOT EXISTS notifications (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          text TEXT NOT NULL,
          link TEXT NOT NULL DEFAULT '',
          read INTEGER NOT NULL DEFAULT 0,
          created INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, read, created DESC);
        """)
        conn.execute("PRAGMA user_version=2")
        conn.commit()
        version = 2
    if version < 3:
        conn.execute("ALTER TABLE listings ADD COLUMN city TEXT NOT NULL DEFAULT 'Санкт-Петербург'")
        conn.execute("PRAGMA user_version=3")
        conn.commit()
    return conn
