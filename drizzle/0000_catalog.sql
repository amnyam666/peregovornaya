CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX users_local_email ON users(email) WHERE password IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX users_single_admin ON users(role) WHERE role = 'admin';
--> statement-breakpoint

CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX sessions_expires ON sessions(expires);
--> statement-breakpoint

CREATE TABLE listings (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  district TEXT NOT NULL,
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
--> statement-breakpoint
CREATE INDEX listings_status_updated ON listings(status, updated DESC);
--> statement-breakpoint
CREATE INDEX listings_owner_updated ON listings(owner_id, updated DESC);
--> statement-breakpoint

CREATE TABLE reviews (
  listing_id TEXT NOT NULL REFERENCES listings(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (listing_id, author_id)
);
--> statement-breakpoint

CREATE TABLE threads (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id),
  guest_id TEXT NOT NULL REFERENCES users(id),
  created INTEGER NOT NULL,
  UNIQUE (listing_id, guest_id)
);
--> statement-breakpoint

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id TEXT NOT NULL REFERENCES threads(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX messages_thread ON messages(thread_id, id DESC);
