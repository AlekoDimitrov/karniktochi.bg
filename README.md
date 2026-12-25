# karniktochi.com

Online store for Japanese kitchen knives: Astro on Cloudflare Workers, products and orders in D1, photos in R2.
The shop is in Bulgarian; the admin (`/admin`, behind Cloudflare Access) is in English.

```
npm install
npx wrangler d1 migrations apply karniktochi --local   # local database
npm run seed:dev                                       # sample products
npm run dev                                            # http://localhost:4321
npm test && npx astro check && npm run build
```

| Where | What |
|---|---|
| `CLAUDE.md` | How everything fits together, all commands |
| `docs/LAUNCH.md` | The launch, step by step (the only launch checklist) |
| `docs/DECISIONS.md` | What was decided and why |
| `docs/HANDOFF.md` | Current state and open points |
| `src/i18n/bg.ts` | Every text customers see |
