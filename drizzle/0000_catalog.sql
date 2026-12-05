CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS users_local_email ON users(email) WHERE password IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin ON users(role) WHERE role = 'admin';
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires BIGINT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS listings (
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
  created BIGINT NOT NULL,
  updated BIGINT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS listings_status_updated ON listings(status, updated DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS listings_owner_updated ON listings(owner_id, updated DESC);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS reviews (
  listing_id TEXT NOT NULL REFERENCES listings(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  created BIGINT NOT NULL,
  PRIMARY KEY (listing_id, author_id)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id),
  guest_id TEXT NOT NULL REFERENCES users(id),
  created BIGINT NOT NULL,
  UNIQUE (listing_id, guest_id)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES threads(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created BIGINT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread_id, id DESC);
