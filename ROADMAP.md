# HWC product and delivery roadmap

**Vision:** a private little world where friends and family share moments and follow conversations without losing the original context.

**Current delivery:** v0.1 local development application. It is a functional persistent prototype, not a service ready for real children or adult-content sharing. Work is ordered below by dependencies, not promised dates.

## 0 — Product contract and working vertical slice · delivered

- Brand: smiling HWC mark; exact green, yellow and purple accents; warm neutral surfaces; mobile and desktop layouts.
- Accounts: signup, signin, signout, salted password hashing, saved profiles and sessions. Provisional 13+ signup check. New users begin with an empty world.
- Connections: single-use, expiring QR/link invitations; acceptance by another signed-in account; private, independently chosen Family/Friends/Other/custom labels.
- Feed: chronological updates from connections; circle and own-post filters; local search of permitted feed data; text and image/video posts; audience labels.
- Sharing: all connections, selected circle, exact people, existing group or only me. Access enforced on the server, including direct media URLs.
- Messaging: private and group chats, text, photos/videos, poll messages, saved history, lightweight live refresh through server-sent events.
- Conversations: one conversation per source group message or post; original context; group access or live post-audience inheritance; discoverable Conversations view.
- Engagement: likes, threaded post discussion via comments, post conversations, 2–6 option polls and changeable votes.
- Boundaries: block/unblock, local report queue, restriction checks for posts/chats/media, no client-accessible adult-verification switch.
- Delivery: readable source, launch instructions, master contract under 8,000 characters, integration and permission regression tests.

**Gate:** an account can connect another account, share an audience-scoped update, create a private/group chat, branch a group message, vote and revisit the data after restart. Outsiders and unverified accounts cannot bypass protected routes.

## 1 — Safety, privacy and identity foundation · required before external beta

1. Decide launch regions and minimum age; have the appropriate requirements reviewed. Define guardian permissions, consent and account recovery for the approved ages. Do not lower the provisional minimum by changing only a form.
2. Add verified email, secure recovery, session/device management, account enumeration protection and persistent/distributed abuse limits. Remove demo routes, seed accounts and shared sample passwords from any external environment.
3. Integrate trustworthy age assurance. Store the minimum verification result and expiry, not identity documents. Reverification and revocation must invalidate access immediately. Fail closed during service failure.
4. Build moderation for text/images/video, mislabeled content, bullying and grooming risks; human escalation, appeals and clear reporting guidance. Reports need an accountable operator and response workflow, not just a database row.
5. Quarantine media before any recipient can fetch it; scan, decode, strip metadata, transcode, classify and generate safe thumbnails. Rating must propagate to comments, conversations, notifications and derivatives.
6. Define privacy/export/deletion/retention policies, circle changes, membership removal, consent withdrawal and backups. Add audit records for privileged safety actions without leaking content.
7. Run an independent security and child-safety assessment. Verify minor and unverified sessions cannot retrieve adult material through any API, search, preview, notification, media range or stale link.

**Gate:** no real children or adult publishing until these systems and operations are implemented, reviewed and tested. The current frontend rating label alone is not content assurance.

## 2 — Small, invitation-only alpha

- Add group administration: invitation consent, roles, removing/leaving members, renaming and archived groups. Removal must immediately revoke all inherited conversations and media.
- Add editing/deletion, conversation archive, message pagination, unread markers and read-state controls. Decide the consent and retention behavior before adding disappearing messages.
- Move media to private object storage with scoped short-lived access; add resumable uploads, compression, delivery quotas and cleanup of orphaned uploads.
- Replace broad refresh events with targeted incremental delivery. Add reconnect backfill and idempotent writes; preserve drafts and scroll position across network changes.
- Add multilingual friendly copy and timezone-aware display. Review keyboard navigation, screen readers, high contrast, touch targets and 200% zoom.
- Instrument performance and reliability without tracking private message contents. Monitor upload failures, event reconnects and permission denials.

**Gate:** a small invited adult test group completes the main flows on mobile/desktop; no critical privacy defects; reports have an operator; backup restoration succeeds.

## 3 — Friends and family beta

- Safe onboarding for the approved younger audience, guardian flows where required, age-appropriate discovery/contact limits and reviewed safety education.
- Scoped push notifications, quiet hours, granular preferences and safe message previews. Restricted content must never leak through notification text or lock screens.
- Better people management: invitation revoke/expiry UI, relationship changes, explicit group joining, account removal and reconnect handling.
- Contact-card fields with per-field scopes only after a privacy model is approved. Do not expose birthdays, emails or phone numbers through QR previews by default.
- Photo/video galleries, caption/alt-text support, richer poll choices only if needed, and search with server-side permission filtering and pagination.
- Mobile installation/PWA support. Offline caching of private or age-restricted content requires a separate threat review and revocation strategy.

**Gate:** accessibility audit passes, moderation metrics meet agreed targets, permission/revocation regression tests pass, support and incident response are ready.

## 4 — Production readiness and controlled launch

- HTTPS-only deployment, secure cookies, secret management, migration strategy and environment isolation. SQLite can remain for a small single-node service; reassess storage and coordination before scaling.
- Capacity/load testing for chat delivery, uploads, large groups and many conversations; request budgets, pagination and production retention limits.
- Automated backups and tested restores; uptime/abuse alerts, incident playbooks, deletion/export and data lifecycle jobs.
- Assess end-to-end encryption with the reporting, moderation, multi-device and recovery model. The current app is not end-to-end encrypted.
- Privacy and age-policy review in each launch region; clear terms and user-facing explanations of verification, moderation and audience changes.
- Release gradually, measure reliability and user understanding, and keep invitations controlled until support and safety capacity justify expansion.

**Gate:** all safety gates, operational ownership, independent review and rollout/rollback exercises complete. Publish only after a separate authorized deployment task.

## Acceptance scenarios to retain

| Scenario | Required result |
| --- | --- |
| A Family-only post is opened by a Friends contact | Post, comments, conversation and files are unavailable |
| A post is shared to one person | Other contacts cannot retrieve it by guessing its ID |
| A member opens a conversation from a group message | The separate conversation is visible to all current group members |
| Someone is removed from the post's circle | They lose the post conversation and files on the next request |
| A minor receives an adult-rated family post | Nothing about the restricted content is returned |
| An adult enters a birthday but has no trusted verification | Adult publishing and viewing remain blocked |
| Someone reuses or opens an expired QR invitation | Acceptance is denied; no new relationship is created |
| A user changes a poll vote | Exactly one current vote remains |
| A blocked person sends a private message | Access is denied; their shared-group messages are hidden |
| A user reports mislabeled content in v0.1 | Report persists and the UI states there is no staffed service |

## Scope decisions still needed

Before moving beyond local development, settle: launch countries; minimum age and guardian model; age-assurance provider; adult-content policy and whether to support adult content at all; moderation staffing; hosting/data region; retention; encryption approach; and beta size. The delivered application makes conservative local defaults without pretending these decisions are complete.
