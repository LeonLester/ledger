-- One account per mailbox. email_key is the canonical address (see worker/email.ts): Gmail ignores dots and "+tags",
-- so "a.b@gmail.com", "ab@gmail.com" and "ab+x@gmail.com" are one inbox and must be one account.
ALTER TABLE users ADD COLUMN email_key TEXT;
UPDATE users SET email_key = CASE
  WHEN instr(email, '@') > 0 AND lower(substr(email, instr(email, '@') + 1)) IN ('gmail.com', 'googlemail.com')
    THEN replace(substr(substr(lower(email), 1, instr(lower(email), '@') - 1), 1, instr(substr(lower(email), 1, instr(lower(email), '@') - 1) || '+', '+') - 1), '.', '') || '@gmail.com'
  ELSE lower(trim(email)) END;
-- Accounts that already share a mailbox keep working: the oldest owns the canonical key, the others get a key that can never collide or be looked up (they log in with the oldest account's mailbox, or ask the admin to merge).
UPDATE users SET email_key = 'dup:' || id || ':' || lower(trim(email)) WHERE id IN (SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY email_key ORDER BY created, id) AS rn FROM users) WHERE rn > 1);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (email_key);
