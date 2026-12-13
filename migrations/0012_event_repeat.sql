-- A calendar entry can repeat every so many days, weeks or months. count is now how many times it happens in all (it was weeks in a row, which is the same for a weekly entry).
ALTER TABLE coach_events ADD COLUMN unit TEXT NOT NULL DEFAULT 'week';
ALTER TABLE coach_events ADD COLUMN every INTEGER NOT NULL DEFAULT 1;
