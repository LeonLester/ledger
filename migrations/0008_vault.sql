-- GitHub vault sync. vault_files remembers which note file belongs to which client and the git blob it last had, so a sync fetches only files that changed.
-- client_notes.synced is the text as last written to the vault: the base for telling who edited a section, Ledger or the vault.
CREATE TABLE IF NOT EXISTS vault_files (coach_id TEXT NOT NULL, client_id TEXT NOT NULL, path TEXT NOT NULL, sha TEXT, PRIMARY KEY (coach_id, client_id));
ALTER TABLE client_notes ADD COLUMN synced TEXT;
