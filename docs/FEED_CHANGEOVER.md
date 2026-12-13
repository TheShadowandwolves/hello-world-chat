# HWC feed design — 18 October 2026

The Instagram layout recreation in the separate prototype folder is the structural reference for HWC's active interface. HWC retains its own brand, private data and features.

## Active layout

- One top bar: HWC home, search, Home, Chats, Conversations, Circles/Connections, Create post, Activity and profile/settings. Mobile uses a compact top bar and bottom navigation; QR invitations and search remain available when the sidebar is hidden.
- The story position is an **unread-message strip**. It uses current authorized chats, real private/group/conversation portraits, and red numeric badges. Selecting an item opens its exact chat. Merely viewing the feed does not mark anything read; the existing chat view marks visible messages read and refreshes counts.
- The main stream displays permitted family/friend/own posts. Photo/video comes before the caption and the icon row sits beneath media. Text posts and polls remain supported. Heart, comment, conversation and private-link actions are real; no fake saved-post/bookmark control was added.
- The right profile area offers a real invitation link/QR flow. Tokens are created only on request, scoped to a selected circle, expiring and revocable through the existing backend. The sidebar does not create tokens while rendering.
- Suggestions are replaced by **Your circles**, using personal connection labels and real counts. Selecting a circle filters the already-authorized feed. Circles remain separate from group chats. Mobile/tablet offers the same filters and Your posts through a small native dropdown.
- No feed hero, left navigation rail, quick-composer card, statistic panels or decorative boxes. Posts retain subtle boundaries; supporting controls remain simple rows and dividers.

## Preservation

The redesign reuses the React/TypeScript application and Node/SQLite API. Server audiences, private media, block/age rules, conversations, invitations, edit/delete/report flows, notifications, polling and realtime refresh remain in place. Existing albums retain viewer revocation checks. Search/post deep links and revision-protected pagination remain supported. Custom circles named `all` or `mine` are literal labels; own-post filtering uses a separate `view=mine` parameter.

The original runtime folder is `D:\Dokumente\Projekte\HWC\hello-world-chat`. Its database/uploads must stay there during installation. A consistent SQLite backup and a separate source archive are required before updating it; do not replace it with the disposable browser-test dataset.

## Validation

Build, lint, 35 backend/startup/race tests and 12 React component tests passed in the working copy. New regressions cover unread counts/links, read/revocation updates, real circle membership/counts, query preservation and the existing invitation/QR flow.

REA CLI browser scenarios ran against a disposable database on port 4197. Desktop/mobile feed, dark theme, private unread-chat navigation and read-count clearing, family filtering, QR/link creation and composer opening passed. A mobile family chat screenshot verified that its composer remains above bottom navigation. Owned test browsers were terminated. Details and Evidence IDs are in `VALIDATION.md`.

These are local development checks, not accessibility certification or production/child-safety approval. Real age assurance, moderation and operational deployment remain the roadmap's external gates.
