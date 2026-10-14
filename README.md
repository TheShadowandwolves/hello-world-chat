# HWC · hello world chat

A warm, private social app for friends and family. Built in this repository as a working local development application with persistent accounts, feeds, messaging, group conversations and QR connections.

## Run

Requires **Node.js 24.13 or newer**. No dependency installation, API keys or external services are needed.

```powershell
Set-Location 'D:\Dokumente\Projekte\HWC\hello-world-chat'
npm start
```

Open **http://localhost:4173** and select **Explore the demo**, or create an account. Stop the server with Ctrl+C. `npm run dev` watches server changes; refresh the browser after frontend edits.

The demo contains fictional people. To try a second person, use another browser profile/private window and sign in with `mia@hwc.local`, `noah@hwc.local`, `emma@hwc.local` or `leo@hwc.local`. The shared **local demo password** is `hello-hwc-2026`. The demo owner is `leib@hwc.local`. These accounts are for local testing only; the minor demo account cannot access adult-rated content.

New accounts have an empty feed. Connect them by creating an invitation in an existing account, opening the link in the new account's browser and accepting it. The inviter chooses their circle in advance; the recipient chooses their own label on acceptance. Connections do not automatically join group chats.

## What works

- Sign up, sign in/out and edit a profile; data persists across restarts.
- Connected chronological feed with circle filters, own posts and search.
- Text, image and video posts; all connections, a personal circle, exact people, one group or only-me audiences.
- JPEG/PNG/WebP images and MP4/WebM videos up to 25 MB. Playback depends on the browser's supported codecs.
- Private and group chats with attachments, polls, persistent history and server-sent live refresh.
- Separate conversations from any **group message** or **post**; one conversation per source, with inherited access and original context.
- Likes, comments and 2–6 option polls with one changeable vote per person.
- Genuine QR invitations, single-use opaque tokens, 24-hour expiry and private relationship categories.
- Custom circles, block/unblock and a locally persisted reporting queue.
- Responsive layout, semantic controls, keyboard focus and reduced-motion support.

## Age and privacy behavior

The prototype uses a **provisional minimum signup age of 13**. Birthdays are self-entered and do not prove age. Every account is unverified by default; no API or screen can self-assign adult verification. Adult posts, uploads, chats, context and files are denied to unverified users and to minors, including family members. Content ratings are chosen before sharing; attachments must match their container rating.

**This is not ready for real children or adult-content use.** It has no trusted age-verification integration, automatic content classification or staffed moderation. It cannot detect all incorrectly labeled media. Reports are saved locally and the UI says so. See the launch gates in `ROADMAP.md` before using this with real users. The integration suite assigns trusted verification flags only inside its disposable test database to test these boundaries; the application provides no verification shortcut.

Uploads live outside the public directory and are served only after a server-side permission check. Circle changes affect access to historical category-based posts and their conversations. Blocking hides the blocked person's posts/messages and stops private chat access; shared groups remain. Data is stored locally in plain SQLite and upload files, protected by your operating-system permissions. This version is **not end-to-end encrypted**.

## QR codes on another device

By default the server binds to loopback and generates localhost invitation links. They work across browser profiles on the **same computer**, not on a phone. A valid local QR is still generated and can be scanned, but the URL needs to be reachable from the scanning device.

For a controlled test on a trusted private network, configure a reachable host and origin, allow the port in your firewall if necessary, and restart:

```powershell
$env:HOST = '0.0.0.0'
$env:APP_ORIGIN = 'http://YOUR-COMPUTER-LAN-IP:4173'
npm start
```

Replace the placeholder with your computer's actual private IP. Use fictional data only; HTTP on a LAN does not encrypt traffic. Phone and computer must be on the same network. Do not expose the demo server to the public internet. Production requires HTTPS and the roadmap's identity/safety gates. Keep APP_ORIGIN short enough for the bundled QR encoder (maximum 106 UTF-8 bytes for the complete invite URL). Camera scanning is handled by the device's normal camera app; HWC does not request camera permission.

## Configuration

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | HTTP port |
| `HOST` | `127.0.0.1` | Loopback-only binding |
| `APP_ORIGIN` | `http://localhost:4173` for invites | Canonical reachable origin; required for non-loopback binding |
| `HWC_DATA_DIR` | `./data` | SQLite database and private uploads |
| `HWC_SEED` | enabled | Set `0` to skip fictional seed data in a new database |
| `HWC_DEMO` | enabled | Set `0` to disable the one-click demo session route |

To start an empty private development dataset without demo users, set `HWC_SEED=0`, `HWC_DEMO=0`, and point `HWC_DATA_DIR` at a **new empty directory** before starting. Disabling the demo button does not remove existing sample accounts. No data-reset or destructive cleanup is run automatically.

## Check

```powershell
npm run check
npm test
```

Tests start a separate server on port 4189 and use a temporary, disposable database. They cover age boundaries, signup, cookie and origin controls, private access, audience-scoped media, source conversations, adult restrictions, poll voting, QR expiry/replay, blocking, reports and the master-instruction size limit. They do not modify your development database.

## Project structure

```text
server.mjs              HTTP API, persistence and local delivery
lib/policy.mjs          Shared server-side authorization rules
lib/qr.mjs              Offline QR encoding, no invitation sent to a QR service
public/                Frontend and local illustration/brand assets
test/hwc.test.mjs       Integration and access regression tests
data/                  Local runtime records/uploads (ignored by Git)
MASTER_INSTRUCTIONS.md Product and engineering contract, under 8,000 characters
ROADMAP.md             Delivery phases and production gates
docs/                  Existing project material preserved for reference
```

The previous README and landing HTML are preserved under `docs/`. Existing `CSS/`, `Images/`, `colorpanel.html`, license and Git history are retained. The active app is served from `public/` by Node; opening an HTML file directly cannot run the backend.

## Known next work

Production identity, verified age, moderation, group removal/roles, edit/delete, pagination, targeted live delivery, push notifications, video processing, password recovery, managed storage, backups and operational deployment remain on the roadmap. Upload validation currently checks type signatures and limits; it is not a full media decoder or malware scanner. Large-scale or public hosting is intentionally outside this local delivery.
