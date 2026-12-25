-- Site texts changed in /admin/texts/. A text without a row here is shown as written in src/i18n/ (see src/lib/texts.ts).
CREATE TABLE texts (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
