# HWC persistent product and engineering instructions

This file is the current master contract and must stay below 8,000 characters. It supersedes earlier frontend/no-dependency guidance in `MASTER_INSTRUCTIONS.md`. Read `docs/PROJECT_AUDIT.md`, `docs/ROADMAP.md` and `docs/DESIGN_SYSTEM.md` before extending HWC. User instructions take precedence. Inspect before changing; preserve working functionality, user data and integrations.

## Product

HWC (Hello World Chat) is a private social space for friends, families and trusted connections. Its five experiences are Home, Chats, Conversations, Connections and Profile/Settings. Prioritize natural messaging, shared memories, precise sharing and discussions that retain their original context. A message-derived conversation is a separate focused chat discoverable by authorized members of its original group. A post-derived conversation inherits the post's current audience. Relationship categories are personal sharing labels, not public communities or chat groups.

## Design

Build a recognizable, warm, restrained consumer product. Use exact brand lime `#65e20a`, yellow `#f2ef05` and purple `#8400ff` with balanced neutral surfaces. Use lime/yellow with dark text; never assume a bright brand color is accessible on white. Support light and dark themes. Favor clear typography, useful whitespace, readable content and subtle boundaries over card grids, gradients, glass, blobs, ornamental emoji or excessive shadows. Each screen should suit its task; mobile chats and desktop feed need different densities. Use consistent SVG icons, purposeful motion, strong focus states, loading/empty/offline/error states and keyboard/touch access. Target WCAG 2.2 AA; do not claim certification without an audit.

The active feed follows docs/FEED_CHANGEOVER.md: top icon navigation, unread chats with red counts, posts, and an invite/QR and circles sidebar. Avoid a feed navigation rail, hero banners, composer cards and decorative panels.

## Stack and architecture

The active frontend is React + strict TypeScript, Vite and React Router. Use feature-oriented modules, typed API contracts, reusable accessible primitives and centralized CSS tokens. Keep components focused and forms validated. Prefer local state and a small shared application data boundary; add state libraries only for a concrete need. Avoid `any`, unsafe assertions and duplicated domain models. Keep route navigation/deep links and browser history functional. Catch rendering failures and explain recoverable request errors.

Retain the working Node.js 24.13+ HTTP/SQLite backend, private media and QR encoder unless a justified migration preserves behavior/data. Use explicit columns for SQL writes, parameterized queries and transactions for compound changes. Add versioned idempotent migrations; do not silently reset existing databases or replace records with seed data. Paginate expanding feeds/messages and avoid unbounded N+1 queries. Realtime delivery supplements persisted server state; reconnect must recover correctly.

Core entities: Users, Connections, RelationshipCategories, Groups, GroupMembers, Messages, Conversations, Posts, Media, Polls, Votes, Notifications, Invitations and server AccessPolicies. Use IDs and durable relationships rather than title matching. Public person contracts must exclude email, DOB, password/session material and verification evidence.

## Security and privacy invariants

- The server authorizes every read/write and private media/range request. UI visibility and possession of an ID/QR/link are never permission.
- Posts require the author's current audience permission. Categories are author-owned; exact recipients must be connected; sharing previews must match server rules. Removal, block, group membership and audience changes revoke inherited access.
- Group-message conversations inherit current group membership and source visibility. Post conversations inherit current post policy. Replies/reactions/polls/previews/notifications/media must apply the same source permission. Never widen a private conversation via a branch.
- Blocking applies consistently to source messages and attachments, poll access and all previews. Retaining shared-group membership must not reveal a hidden blocked message through another endpoint.
- Adult content stays off by default. Require trusted age assurance, eligible age and explicit adult opt-in for restricted access. Self-reported DOB or a checkbox never supplies verified status. Minors and unverified users cannot access restricted content even as owners, family members or group members. Fail closed for revoked/expired assurance and propagate rating to derivatives.
- Make eligibility a reviewed deployment configuration. Do not lower the age floor through frontend-only changes. Collect minimum necessary data, especially for younger users. No legal-compliance or guaranteed-safety claims.
- Authenticate uploads; validate ownership, container/rating, size and allowed format. Keep files outside public assets. Signature checks are not decoding, moderation or malware scanning. Do not claim those missing safeguards exist.
- Use hashed passwords/tokens, secure session cookies as appropriate to HTTPS, same-origin writes, input bounds, abuse limits and safe text rendering. Never hardcode secrets or add verification bypasses, permissive production rules or fake authorization.
- Invitations are opaque, scoped, expiring, revocable and acceptance-based. QR generation must not send tokens to third-party services. Notifications and realtime must not leak unauthorized content or membership.
- Reports must persist and honestly explain operational handling. Real child/adult-content use requires assurance, moderation, reviewed policies and responsible operators. This local app is not end-to-end encrypted.

## Preservation and scope

Keep runtime databases, uploads, backups, secrets and sessions out of Git. Preserve IDs, hashes, source links, audiences, timestamps, private uploads and existing integrations. Before real migrations, obtain a consistent SQLite backup including outstanding WAL state. Use disposable data for tests. Never run destructive resets or cleanup against user data. Historical `CSS/`, `Images/`, `colorpanel.html`, `docs/` material and license remain unless the user asks otherwise. Local development is authorized; external publication requires an explicit request.

## Implementation and validation

Implement complete vertical slices: working UI, persistence, permission checks, loading/errors and navigation. No decorative buttons that pretend to work. Make unavailable features clearly disabled or explain limitations beside the action. Demo accounts/content must be identified and must not replace a real account's data. Avoid unnecessary dependencies and abstractions; document significant decisions.

Run available build, strict typecheck, lint and relevant tests. Retain legacy permission/persistence regressions and add meaningful tests for changed access policies, inherited conversations, revocation, blocked media, age/consent boundaries, voting, safe uploads and invitations. Test server behavior with disposable databases. Verify important flows in a real browser at desktop/mobile widths and with keyboard focus. Do not claim a check passed unless it ran successfully. Repeat checks after relevant fixes, not as busywork.

Definition of done: responsive integrated UI; required backend/persistence; authorization; useful loading/error states; relevant checks passing; keyboard/touch usability; no misleading interactions; documentation and roadmap accurately reflecting shipped and remaining work. Unimplemented infrastructure must stay an explicit release gate. Record exact run commands and material limitations. Future AI work must inspect first, preserve data, make sensible scoped decisions, complete authorized work and report evidence candidly.
