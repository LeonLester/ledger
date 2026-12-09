-- A calendar the coach controls for one client. The client subscribes to the link once (Google Calendar, Apple Calendar, Outlook) and everything the coach adds shows up.
-- The token sits on the client's row and is replaced or removed by the coach.
ALTER TABLE users ADD COLUMN coach_cal_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_coach_cal_token ON users (coach_cal_token) WHERE coach_cal_token IS NOT NULL;
-- Dated things the coach puts on that calendar: a check-in, a deadline to send form videos, a call. time is the client's own clock, HH:MM, empty for an all day entry.
-- count is how many weeks in a row it repeats, 1 for once.
CREATE TABLE IF NOT EXISTS coach_events (id TEXT PRIMARY KEY, coach_id TEXT NOT NULL, client_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT, link TEXT, date TEXT NOT NULL, time TEXT NOT NULL DEFAULT '', mins INTEGER NOT NULL DEFAULT 15, count INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS coach_events_client ON coach_events (client_id, coach_id, date);
