# HWC validation — 18 October 2026

## Feed changeover

- Production frontend build and strict TypeScript: passed.
- ESLint: passed.
- `npm test`: **47 passed** — 35 backend/startup/race checks and 12 React component regressions. Tests use disposable data, not the original database.
- Browser QA used REA 6.7.0's CLI with temporary Chrome profiles and an isolated HWC database on 4197. Every requested scenario step completed and no captured page errors were reported. Browser cleanup was `terminated-owned-process`.

| Scenario | Observed scope | Evidence |
| --- | --- | --- |
| Desktop feed, 1440×1050 | Top navigation, unread counts, post actions, invite/circle sidebar | `ev_70c0a326c7982ec55ca6b108223b2bfc91f6359c813780c65c135e7d2dbdcc3a` |
| Mobile feed, 390×844 | Compact top bar, unread strip, edge-to-edge posts, bottom navigation | `ev_1c472e44c61b7fe13928c1aecf5a3b1c81e8a8d809db3957194a900a696828e5` |
| Desktop interaction, 17 steps | Exact unread chat opens, read badge clears, Family filter excludes friend posts, actual QR/link created, composer opens | `ev_8785772bea9cf780c5c51a62a2b4a6007a9ae491f318bf27d6068b64139cfb3f` |
| Dark feed | Readable dark surfaces and active/badge states | `ev_17a24f1512b9a8af55958fa1b32a49fbfa0cda50c6530c2d72a2ec71bb943eb4` |
| Mobile circles/chat, 7 steps | Family dropdown selects real circle; unread group chat opens; composer remains above bottom navigation | `ev_2a4cd911657a6a593f25f22f2488f75b044e00aac751c098297b0f43d0b55233` |

Scenarios are retained in `test/browser/`. Complete captures/screenshots remain private under the working copy's ignored `data/feed-validation/`. REA observed this local HWC interface; this does not claim inspection of Instagram's authenticated current feed or source code.

Component checks include live-count rerenders/removal of revoked chats, exact accessible counts when a visual badge says99+, private/group portrait selection, circle names `all`/`mine`, preservation of q/post parameters, and actual invitation API/QR rendering through the existing form. Existing permission, data persistence, stale-response and revoked-media regressions passed.

## Limits

Browser QA covered Chromium at the specified sizes, not all browsers, mobile keyboards or a complete accessibility audit. Upload publication, broader moderation/age assurance and external deployment were not newly certified. The original-folder installation and preservation checks below also passed. See `BACKUP_RESTORE.md` for the backup/verification method and `ROADMAP.md` for external launch gates.

## Original-folder installation — completed

Installed and rebuilt in D:\Dokumente\Projekte\HWC\hello-world-chat. The original user database/uploads stayed in place; no disposable browser data was copied. Historical CSS, Images, public frontend and other retained material remain available. The prior source is also archived.

Private backups under data/backups/:

- pre-feed-changeover-2026-10-18-source.zip
- pre-feed-changeover-2026-10-18.sqlite
- pre-feed-changeover-2026-10-18.sqlite.uploads/
- pre-feed-changeover-2026-10-18.sqlite.manifest.json

Additive migrations ran twice without errors. verify-preservation reported ok:true and manifestVerified:true: every original ID, original column/value and upload byte was retained across all18 original tables;8 new tables were added. The existing upload count and bytes were unchanged.

The installed folder passed npm ci, npm run build, npm run lint and all47 tests. The actual port4173 returned the React entry and348,058-byte frontend bundle, matched the tested build, and returned401 for an unauthenticated bootstrap request. HWC was restarted on its original address. Only the disposable test server on4197 was stopped; the separate Instagram prototype remains independent.

The first installation build exposed an uncopied root HTML entry. That entry was corrected before restarting; the final build compiled66 modules and matched the tested interface. Both the old source and user data are recoverable from the private backups.
