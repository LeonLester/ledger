-- A private link a calendar app can subscribe to (Google Calendar, Apple Calendar, Outlook). Random, one per account, replaced or removed from the app.
ALTER TABLE users ADD COLUMN cal_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_cal_token ON users (cal_token) WHERE cal_token IS NOT NULL;
