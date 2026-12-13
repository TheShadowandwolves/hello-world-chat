# HWC project audit

Audit date: 15 October 2026. Scope: the existing application at `D:\Dokumente\Projekte\HWC\hello-world-chat`, inspected before redesign. This is a source and asset review, not an independent security certification. Implementation and verification results belong in `ROADMAP.md` and `VALIDATION.md`.

## Existing application

The project is a functioning local social application, not an empty template. It uses Node.js 24.13+, native HTTP, native SQLite, a single JavaScript frontend and CSS. It has no external runtime dependencies or connected third-party services. The active frontend is `public/`; the root HTML/CSS/image material is historical. The repository retains a GPL v2 license.

| Area | Existing foundation | Limitation |
| --- | --- | --- |
| Frontend | Responsive feed/chat/people/settings screens; semantic controls; SVG icons; focus rings; reduced-motion support | Monolithic DOM strings and global state; no React, TypeScript, router, component tests or dark theme |
| Backend | Persistent HTTP API; validated text; SQL parameters; transactional compound writes | One large module; loosely typed contracts; no migration versioning |
| Database | SQLite WAL; foreign keys; useful chat/feed indexes | Unpaginated scans and N+1 queries; positional inserts; missing expanded domain entities |
| Authentication | Scrypt password hashes; random sessions stored as hashes; HttpOnly/SameSite cookies; session expiry | Local credentials only; no email verification, recovery, device management or distributed abuse protection |
| Privacy | Server-enforced audiences; private media; inherited conversation access; blocking; minimal public person records | Blocked-message media/poll inconsistencies identified below; no explicit adult opt-in |
| Messaging | Private/group chats, saved text/media/polls, source-message conversations | No replies, reactions, edit/delete, read state, typing, roles or member management |
| Feed | Chronological connected feed; category/exact-person/group/self audiences; likes/comments/conversations | One attachment per post; no content edit/delete or pagination |
| Invitations | Offline QR encoding; opaque hashed tokens; 24-hour expiry; single-use acceptance | No list/revoke controls; no phone access without reachable origin; QR encoder has a documented capacity limit |
| Safety | Provisional age floor; trusted adult flag required; private reports and blocks | Self-reported DOB is not assurance; no provider, staffed moderation or media classification |
| Realtime | Authenticated SSE with session heartbeat | Broadcasts empty refresh events to every signed-in connection; clients reload complete data |
| Verification | Fifteen integration tests and previous desktop/mobile checks documented | No current redesign verification, frontend unit tests, automated E2E, load or independent accessibility review |

## Preserve and reuse

Preserve account IDs and password hashes, sessions, connections and their independently chosen labels, group memberships, posts and audience JSON, chats/messages and their source references, poll votes, invitations, reports, private files and timestamps. Keep the current permission tests as regression coverage. Reuse the QR encoder, brand mark, palette, server authorization concepts and persistent API rather than replacing working infrastructure solely to adopt a frontend framework.

Retain historical material in `CSS/`, `Images/`, `colorpanel.html` and `docs/`, plus license and Git history. Keep the existing `public/app.js` and `public/style.css` available as migration references, with a clear distinction between legacy and active frontend. Do not seed or reset an existing database to make a redesigned screen look populated. Fictional sample accounts must remain clearly identified as demo data.

## Privacy and security findings

### P1 — Message visibility and attachment access differ

The original `mediaAllowed()` authorizes an attachment when its containing chat is accessible. Group chat membership can survive blocking, while the message list excludes a blocked author. Therefore, a known media URL from that author's hidden group message can still be fetched. Poll voting similarly checks chat access without checking the source message author block. Introduce one message-visibility decision and apply it to messages, attachments, polls, source previews and subsequent notification/realtime output. Add regression tests using two shared-group members, a block and a previously known media/poll ID.

### P1 — Adult verification is not adult-content consent

The original `adultAllowed()` requires a trusted verification flag and age 18+, but has no separate opt-in. Add default-off consent, require it for restricted reads and writes, and keep unverified/minor accounts denied even when owners or family members. An opt-in switch must never assign trusted verification. Existing accounts must migrate with consent off.

### Release gate — Age assurance and moderation

Minimum signup age is hardcoded to 13 and DOB is self-entered. There is no deployed assurance provider, guardian/consent workflow, content classification or staffed moderation. Make the deployment age floor configurable and fail closed. Do not claim legal compliance, guaranteed child safety or production readiness. Real minors and adult publishing require jurisdiction/policy decisions, assurance and moderation operations beyond this local redesign.

### P2 — Media handling and resource bounds

Uploads check MIME signatures and 25 MB size, not full decoding, malicious payloads, EXIF, content classification or quotas. File and range reads buffer synchronously. Add multiple-media relationships without weakening ownership/rating checks. Preserve private serving. Document quarantine/scan/transcode/object-storage work as a launch gate; avoid calling signature validation a malware scan.

### P2 — Realtime and data reads

Empty SSE events reveal global activity timing and trigger broad reloads. Target updates according to current permissions, without including unauthorized content. Paginate feeds and messages with stable ordering. Recheck access on each fetch and after membership, audience, connection or block changes. Notifications need the same protection and must not retain exposed text after revocation.

### P2 — Schema and lifecycle

The schema has no version mechanism. Existing SQL uses positional inserts, which break when columns are added. Introduce additive, idempotent, versioned migrations and explicit insert columns. Define soft deletion and dependent cleanup intentionally; never cascade away user data incidentally. Provide a tested backup/restore process before production migration.

### Operational boundaries

The default loopback binding is appropriate for local development. Shared demo passwords and the one-click demo route must be disabled in any external deployment. Production needs HTTPS/secure cookies, verified identity/recovery, durable abuse limits, private storage, backups, retention/export/deletion policies, monitoring and a responsible report operator. No external publication is authorized by this redesign task.

## Data observation and preservation

The existing data directory contains `hwc.sqlite`, SQLite WAL/SHM files and one private upload. Their presence proves there is runtime state worth preserving. No private records are included in this audit. A sandbox-restricted read-only SQLite metadata attempt failed, so record counts and whether additional accounts exist were not established in this audit.

Use SQLite's consistent backup API, or an explicitly coordinated clean shutdown/checkpoint, before migrating the original. Do not back up only the main database while WAL data may be outstanding. Keep backups out of Git. Develop and test migrations against disposable data first; verify original record counts/IDs privately when applying to the real dataset. Preserve private upload paths and identifiers.

## Visual findings

The saved preview has a recognizable smiling lime-on-purple mark and warm off-white canvas. These are worth keeping. The existing screen relies heavily on pale lavender, 20px rounded cards, low-contrast secondary copy, 8–13px text, ornamental stars and repeated sidebar content. It can feel delicate and crowded at the same time. Group categories and actual chat groups also need clearer language.

Redesign around readable content, flatter separators, strong charcoal text, deliberate density and differentiated screens. Use lime for high-priority actions, yellow for contextual conversation cues and purple for identity/navigation. Preserve focus/reduced-motion behaviors. Improve touch targets, contrast, keyboard navigation and forms rather than treating the change as a color replacement.

## Architecture decision

Use **React + strict TypeScript + Vite + React Router** for the active frontend, with feature folders and small accessible shared components. Centralize tokens in CSS and typed API contracts in a shared client boundary. Keep state predictable and local where possible; do not add a global state framework without a demonstrated need. Use a small maintainable icon library or consistent SVG component system.

Retain **Node.js + native SQLite** and compatible routes. Extend behavior through additive migrations, explicit write columns and focused permission helpers. SQLite is a coherent single-node foundation for this delivery; managed identity/storage and multi-node coordination remain deployment choices, not imaginary integrations. Keep private media behind server authorization. Use SSE for persisted message synchronization and short-lived typing updates, with reconnect/error handling and permission checks.

Target domain additions include persisted relationship categories, group roles/settings, message replies/reactions/read markers, post/message media junctions, notification preferences and records, revocable invitations, poll deadlines and profile preferences. AccessPolicies are an explicit server policy layer over real relationships and membership, not a client-trusted permission flag.

## Migration order

1. Preserve runtime state and historical assets; document the baseline and new master contract.
2. Establish tokens and the React/TypeScript shell while preserving API compatibility.
3. Add safe schema migrations and close message-media/block and adult-consent gaps.
4. Implement complete messaging and feed vertical slices with inherited conversations.
5. Add connection/invitation management, polls, notifications, profile/settings and reporting UX.
6. Run build/typecheck/lint/tests, permission regressions and real mobile/desktop/keyboard flows.
7. Record exact delivered behavior and outstanding external safety/operations work. Do not describe pending gates as complete features.
