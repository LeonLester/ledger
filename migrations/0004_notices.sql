-- Coach messages can say what they are about, so the client's app can show a notice and take them to the right screen.
-- kind: 'program' for a plan change. ref: the id of the block that changed.
ALTER TABLE comments ADD COLUMN kind TEXT;
ALTER TABLE comments ADD COLUMN ref TEXT;
