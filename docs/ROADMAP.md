# HWC delivery roadmap

Updated 18 October 2026. The active React/TypeScript application retains the original Node/SQLite service and private user data. The main interface follows the separately built feed-layout recreation, adapted to HWC.

## Delivered local application

- [x] Audit, preserved historical materials, and master contract below8,000 characters.
- [x] Additive idempotent migrations, consistent SQLite backup and preservation verification tools.
- [x] React, strict TypeScript, routing, error boundaries, light/dark themes and responsive layouts.
- [x] Feed with precise audiences, up to8 image/video attachments, likes/comments, polls, editing/deletion and inherited conversations.
- [x] Private/group messaging, replies/reactions, edit/delete, unread/read state, typing, pagination, member roles and source-linked conversations.
- [x] Personal circles, invitations/QR, expiry/revocation/acceptance, connection management, blocking/reporting, profiles and notification preferences.
- [x] Server permission checks for posts/messages/media/polls/conversations/notifications, including blocks, revocation and default-off adult consent.

## Feed changeover — delivered and checked

- [x] Replace the rail/hero/composer card with a compact top icon navigation bar and clean feed.
- [x] Replace stories with unread chats: red counts, authorized portraits and links to the exact chat.
- [x] Put author metadata above media, icon actions below media and captions/comments beneath.
- [x] Replace account-switch/suggestions with invite/QR and real circle rows.
- [x] Preserve mobile circle selection, profile/settings, chat composer visibility and all existing actions.
- [x] Run build/typecheck/lint, 47 regression tests and Chromium desktop/mobile/light/dark interaction checks.
- [x] Install into the original folder with fresh source/data backups and verify original records/uploads; see VALIDATION.md.

## Further quality work

- [ ] Broaden cross-browser/mobile-keyboard coverage; complete an independent accessibility audit and200% zoom/320px checks.
- [ ] Measure representative load and larger datasets; improve query/index/resource behavior based on evidence.
- [ ] Complete recovery/device management and deliberate offline/draft persistence where needed.

## External launch gates

A local redesign does not satisfy these requirements:

- [ ] Review deployment jurisdictions, eligibility/guardian policies, retention and prohibited content.
- [ ] Integrate trusted age assurance with expiry/revocation and data minimization.
- [ ] Establish staffed moderation, reporting/appeals and responsible operators.
- [ ] Add media quarantine/decoding/scanning/classification, metadata stripping, quotas and safe private storage.
- [ ] Add production identity/recovery/abuse controls; disable sample credentials and demo access.
- [ ] Deploy HTTPS, monitored backups/restores, deletion/export and incident/rollback procedures.
- [ ] Complete independent security/privacy reviews and intended-scale load testing.

No production readiness, child-safety certification, legal compliance, automatic moderation or end-to-end encryption is claimed. Current evidence is in VALIDATION.md and FEED_CHANGEOVER.md; historical roadmap materials remain in legacy-v0.1/.
