-- A coach can start a sent program for the client: the client's app starts it by itself the next time it is open and online.
ALTER TABLE assignments ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;
