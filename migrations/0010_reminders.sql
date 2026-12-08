-- Reminders a coach sets for one client: a weekly physique update, a nutrition check-in, form review videos before each session, or anything else.
-- days is a comma list of weekdays, Monday = 0 to Sunday = 6, empty for kind 'form' (that one fires at the start of every session). time is the client's own clock, HH:MM.
CREATE TABLE IF NOT EXISTS reminders (id TEXT PRIMARY KEY, coach_id TEXT NOT NULL, client_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, link TEXT, days TEXT NOT NULL DEFAULT '', time TEXT NOT NULL DEFAULT '09:00', active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rem_client ON reminders (client_id, active);
