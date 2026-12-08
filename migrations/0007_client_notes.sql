-- A coach's private notes on one client: injuries, pains, sleep, habits and a dated log. Never sent to the client.
-- Fixed sections have one row each (id = client:section). The log section has many rows.
CREATE TABLE IF NOT EXISTS client_notes (id TEXT PRIMARY KEY, coach_id TEXT NOT NULL, client_id TEXT NOT NULL, section TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS notes_client ON client_notes (coach_id, client_id, section);
