-- The supplier's page of each product, checked daily by the Worker's cron trigger (src/lib/supplier.ts).
CREATE TABLE supplier_links (
  product_id TEXT PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  -- What the supplier's page said last: in, delayed (with days), out, gone, or empty when never read.
  state TEXT NOT NULL DEFAULT '' CHECK (state IN ('', 'in', 'delayed', 'out', 'gone')),
  days INTEGER,
  -- The supplier's price before any discount.
  price_cents INTEGER,
  -- Checks in a row that could not read the page, and that found no page.
  failures INTEGER NOT NULL DEFAULT 0,
  missing INTEGER NOT NULL DEFAULT 0,
  -- Our stock from before the supplier ran out; put back when it has the product again.
  paused_stock INTEGER,
  checked_at TEXT
);
CREATE INDEX supplier_links_checked ON supplier_links (checked_at);

CREATE TABLE supplier_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
