-- Whether the shop pays the courier for this order, decided when it was placed (src/lib/shipping.ts).
ALTER TABLE orders ADD COLUMN free_shipping INTEGER NOT NULL DEFAULT 0 CHECK (free_shipping IN (0, 1));
