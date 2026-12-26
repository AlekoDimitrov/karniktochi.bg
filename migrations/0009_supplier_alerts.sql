-- Checks in a row that read the supplier's page but found no price on it.
ALTER TABLE supplier_links ADD COLUMN no_price INTEGER NOT NULL DEFAULT 0;
-- Problems with the supplier checks that the owner was emailed about (src/lib/supplier-alerts.ts), so each is sent once.
CREATE TABLE supplier_alerts (
  key TEXT PRIMARY KEY,
  sent_at TEXT NOT NULL,
  -- 0 once the problem is gone.
  open INTEGER NOT NULL DEFAULT 1 CHECK (open IN (0, 1))
);
