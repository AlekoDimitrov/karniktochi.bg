-- Statements of withdrawal sent through /otkaz/ (чл. 52а ЗЗП, src/lib/withdrawal.ts). Kept exactly as sent.
CREATE TABLE withdrawals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Unguessable id in the address of the page shown after sending.
  public_id TEXT NOT NULL UNIQUE,
  -- The order the typed number belongs to, if there is one. Only a hint for the admin, since anyone can type a number.
  order_id INTEGER REFERENCES orders (id),
  name TEXT NOT NULL,
  order_ref TEXT NOT NULL,
  -- What is returned, empty for the whole order.
  items TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  -- When the confirmation email was accepted by the mail service, and when the owner finished with it.
  acknowledged_at TEXT,
  done_at TEXT
);
CREATE INDEX withdrawals_order ON withdrawals (order_id);
