-- Our price follows the supplier's; a jump of more than 30% waits here for the owner's yes.
ALTER TABLE supplier_links ADD COLUMN pending_price_cents INTEGER;
-- The last order already followed by a look at the supplier's page.
ALTER TABLE supplier_links ADD COLUMN orders_seen INTEGER NOT NULL DEFAULT 0;
UPDATE supplier_links SET orders_seen = COALESCE((SELECT MAX(id) FROM orders), 0);
