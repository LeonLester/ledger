-- Form review videos a coach keeps for one client, many per exercise. The client sees them on that exercise in their session.
CREATE TABLE IF NOT EXISTS form_links (id TEXT PRIMARY KEY, coach_id TEXT NOT NULL, client_id TEXT NOT NULL, exercise TEXT NOT NULL, url TEXT NOT NULL, title TEXT, note TEXT, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS form_client ON form_links (client_id, exercise, created);
