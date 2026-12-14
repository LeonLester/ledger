-- An account owner lets one other registered person read her training data. Read only, opt in, revoked by deleting the row. last_viewed is shown to the owner.
CREATE TABLE IF NOT EXISTS shares (owner_id TEXT NOT NULL REFERENCES users(id), viewer_id TEXT NOT NULL REFERENCES users(id), created INTEGER NOT NULL, last_viewed INTEGER, UNIQUE (owner_id, viewer_id));
CREATE INDEX IF NOT EXISTS shares_viewer ON shares (viewer_id);
