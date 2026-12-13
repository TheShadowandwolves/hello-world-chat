# HWC — Hello World Chat

A private place for your people. This redesign replaces the old DOM-string frontend with **React, strict TypeScript, React Router and Vite**, while preserving the Node.js/SQLite backend, accounts, saved content and private uploads.

The active interface now follows the standalone feed recreation: top icon navigation, an unread-chat strip with red counts, photo-first family/friend posts, invitation/QR controls and your circles. See `docs/FEED_CHANGEOVER.md`.

## Start the app

Requires **Node.js 24.13+** and npm. Run these commands from the folder containing this README and the **0.2.0** `package.json`:

```powershell
Set-Location 'D:\Dokumente\Projekte\HWC\hello-world-chat'
npm ci
npm run build
npm start
```

Open **http://localhost:4173**. A compiled build is included in this local delivery, so after dependencies are installed `npm start` can use it immediately. If no build exists, the start script builds it first. After editing source, use `npm run build` before starting again.

For frontend/backend development:

```powershell
npm run dev
```

Open **http://localhost:5174** (or http://127.0.0.1:5174). Vite refreshes frontend changes; its dedicated API watches backend changes on port **4181**. The page starts only after its own API reports readiness. This keeps an older app on 4173 from receiving development requests. `npm run dev` uses loopback binding and explicitly permits only the local development origin for writes; normal `npm start` keeps same-origin checks. Stop the development launcher with Ctrl+C before installing dependencies. `PORT` applies to normal startup; use `HWC_DEV_API_PORT` / `HWC_DEV_PORT` to change development ports.

### Windows installation and login errors

If `npm ci` reports `EPERM` for `esbuild.exe`, stop **this project's** running `npm run dev` with Ctrl+C, then retry `npm ci`. The development build helper keeps that binary open while running. Leave unrelated apps running; Administrator mode is not normally needed. If it still fails, check for another HWC build process before retrying.

If the page reports **Cross-site request denied**, stop its development launcher and restart with `npm run dev` after updating these files. Open the URL printed by that launcher. Do not disable the server's origin check. The development page now uses its dedicated API instead of any existing server on 4173; if either selected port is occupied, startup explains the conflict and stops.

The redesign is installed into the original HWC folder listed above. The separate Instagram layout prototype remains independent. The earlier working-copy startup repair is recorded in `docs/STARTUP_VALIDATION.md`; current changes and verification are in `docs/FEED_CHANGEOVER.md` and `docs/VALIDATION.md`.

## Existing data and demo

The existing `data/hwc.sqlite` and `data/uploads/` remain in place. Schema migrations are additive and versioned; existing IDs, hashes, connections, audiences, source links and timestamps are retained. Existing accounts migrate with adult consent **off**. The 18 October feed changeover additionally created fresh source, SQLite and upload backups named pre-feed-changeover-2026-10-18 under data/backups/ and verified preservation; see docs/VALIDATION.md. A consistent earlier pre-redesign backup, including WAL data and the private upload, is in `data/backups/pre-react-2026-10-15.sqlite` with its `.uploads` directory and `.manifest.json` completion marker. These private files are ignored by Git.

Use existing credentials or select **Explore the local demo**. Demo people/content are fictional. Demo accounts: `leib@hwc.local`, `mia@hwc.local`, `noah@hwc.local`, `emma@hwc.local`, `leo@hwc.local`, `sophie@hwc.local`; local demo password: `hello-hwc-2026`. Never expose these shared credentials to the public internet. New accounts start empty. Try another person in a separate browser profile, connect by invitation, and exchange real saved messages.

## Delivered experiences

- **Home:** unread-chat avatars with red counts and exact chat links; a clean photo-first feed, top icon navigation, invite/QR sidebar and circle filters; chronological permitted updates, personal-circle/own-post filters, search of loaded updates, eight mixed image/video attachments per post, audience preview, likes/comments, own edit/delete and post conversations. Private links retain original permissions.
- **Chats:** persistent private/group messages, a photo/video attachment, replies, six reactions, 24-hour author edit window, soft deletion, search, paginated older history, read/unread indicators, sent/read state, authorized typing and scoped server-sent refresh. Drafts remain in memory while navigating chats.
- **Conversations:** focused chats from group messages or posts. Group discussions follow current group membership; post discussions follow the source post's live audience. Original context and unread status stay discoverable without filling the main group timeline.
- **Groups:** owner/admin/member permissions, names/descriptions/photos, adding connected members, changing roles, removing members, leaving with ownership transfer, and per-group notification muting. Membership changes revoke inherited discussion/media access. Adding a member gives access to group history and the UI explains this.
- **Connections:** Family/Friends/custom personal labels, label reassignment, private chats, removal/blocking, real offline QR invitations, one-use tokens, 1-hour/24-hour/7-day expiry, invitation status/revocation and explicit signed-in acceptance. Connections do not automatically join chat groups.
- **Profiles and settings:** own profile/photo/visibility, permitted connected profiles/posts, light/dark/system theme, six notification preferences, block/unblock and signout.
- **Polls and notifications:** post/chat polls with 2–6 options, deadlines, one changeable vote per eligible person; grouped in-app message/group/conversation/comment/reaction/connection-acceptance updates, read controls and permission-checked previews.
- **Safety controls:** server-enforced audiences, private media/range requests, local reports, default-off adult consent and no client verification shortcut.

JPEG, PNG, WebP, MP4 and WebM uploads are limited to **25 MB each**. Browser codec support determines video playback. Posts support eight attachments; each message supports one. Editing keeps the original audience/rating; deleted messages leave context tombstones. Unsaved drafts stay in memory, not disk/offline storage.

## Privacy and age boundaries

`HWC_MINIMUM_AGE` is configurable from 13–21; **13 is a provisional local default**, not a universal legal decision. DOB is self-reported and is not age assurance. Adult access requires trusted server verification, age 18+ and explicit opt-in, and remains off for unverified/minor users even through family or group relationships. No age-assurance provider is connected and the UI cannot grant verification.

**Real child accounts, adult publishing and external production deployment remain launch-blocked** pending trustworthy age assurance, moderation, reviewed jurisdiction/guardian policies and operational ownership. Upload signatures are basic format checks, not full decoding, classification or malware scanning. Reports persist locally; there is no staffed moderation service. Local files are not encrypted at rest by the app; messaging is not end-to-end encrypted. See the launch gates in `docs/ROADMAP.md`.

Changing a circle can change access to previous category-shared posts. Removing a connection removes both relationship sides, while explicitly shared chat groups remain. Blocking hides posts/messages and their known attachments/polls; private chat access stops. Previously downloaded content cannot be recalled from a recipient's device.

## QR on another device

Loopback/localhost invitations work on this computer. For a controlled fictional-data test on a trusted private LAN, configure a reachable origin and restart:

```powershell
$env:HOST = '0.0.0.0'
$env:APP_ORIGIN = 'http://YOUR-COMPUTER-PRIVATE-IP:4173'
npm start
```

Replace the placeholder with the real private IP; phone and computer must be on the same network, and the port must be reachable. HTTP is not encrypted. Do not expose the demo server publicly. The complete QR URL must fit the bundled encoder's 106 UTF-8-byte capacity. No token is sent to a QR service. A scan never grants private content, group membership or adult status without the required acceptance and authorization.

## Commands and configuration

```powershell
npm run check       # strict TypeScript + backend syntax
npm run lint        # TypeScript + React hooks correctness
npm test            # backend/race + simulated-DOM React tests
npm run test:ui     # React component regressions only
npm run build       # typecheck + production frontend
```

Tests use isolated databases and ports 4189, 4192 and 4193, dynamically assigned ports for startup/proxy checks, plus a simulated DOM. They never modify the real dataset. The temporary component-test output is removed after execution. Desktop/mobile/light/dark feed and mobile-chat browser checks ran through the REA CLI using disposable data. See `docs/VALIDATION.md` for exact scope and limits.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | 4173 | API and compiled frontend port |
| `HOST` | 127.0.0.1 | Loopback binding |
| `APP_ORIGIN` | localhost URL | Canonical reachable origin; required beyond loopback |
| `HWC_DATA_DIR` | ./data | SQLite and private uploads |
| `HWC_MINIMUM_AGE` | 13 | Reviewed deployment eligibility floor, 13–21 |
| `HWC_SEED` | enabled | Set 0 to skip sample seeding in a new database |
| `HWC_DEMO` | enabled | Set 0 to disable one-click demo access |
| `HWC_DEV_ORIGIN` | unset | Loopback-only write origin used by `npm run dev`; leave unset for normal operation |
| `HWC_DEV_API_PORT` | 4181 | Dedicated development API; shared by launcher and proxy |
| `HWC_DEV_PORT` | 5174 | Local development page; must differ from its API port |

To create an empty dataset, set `HWC_SEED=0`, `HWC_DEMO=0` and a **new** `HWC_DATA_DIR`. Disabling demo access does not remove existing sample accounts. No destructive reset runs automatically. Production must remove/disable sample credentials as well as the demo route.

## Source and documents

`src/` contains React feature modules, reusable components, typed API/format helpers, synchronization guards and context. `src/styles.css` owns semantic design tokens and responsive styles; chat styles live with the feature. `server.mjs` handles HTTP/auth/media; `lib/upgrade.mjs` contains expanded domain routes, `lib/policy.mjs` centralizes access, `lib/migrations.mjs` manages additive schema changes, and `lib/qr.mjs` encodes QR offline. Vite serves `dist/`; `public/` holds retained static assets and the old frontend reference files, which are not the active app.

- `AGENTS.md`: persistent product/engineering master, under 8,000 characters.
- `docs/PROJECT_AUDIT.md`: inspected baseline and migration decisions.
- `docs/DESIGN_SYSTEM.md`: tokens, interaction and accessibility direction.
- `docs/ROADMAP.md`: actual delivery status and remaining gates.
- `docs/API_UPGRADE.md`: endpoint/entity contracts.
- `docs/VALIDATION.md`: executed checks and verification limits.
- `docs/BACKUP_RESTORE.md`: consistent backup, verification and manual restore guidance.

Historical `CSS/`, `Images/`, `colorpanel.html`, license, Git history and prior documents remain preserved. `docs/legacy-v0.1/` retains the previous local-app documentation; its checks/screenshots describe the previous version.

## Remaining work

Browser/device/keyboard and independent accessibility QA; true empty-category creation and bulk renaming; a dedicated pending connection-request inbox; device push notifications; production identity/recovery and age assurance; staffed moderation and robust media processing; export/deletion/retention operations; managed storage/backups/monitoring; scale testing and external deployment. Do not treat passed local tests as legal compliance or production safety certification.
