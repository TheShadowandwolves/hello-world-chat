# HWC validation · 2026-10-11

## Automated

- `npm run check`: server and frontend JavaScript syntax passes.
- `npm test`: 15 tests pass against an isolated temporary database/server.
- Coverage includes signup/date boundaries, server-only adult status, unauthorized feed/chat access, exact-person and circle audiences, direct files, group message conversations, post audience changes, adult family restrictions, votes, transactional rollback, QR replay/expiry, blocking, local reports, session/origin behavior and persistence after a real server restart.
- The bundled QR encoder's complete 37 × 37 matrices were compared with the independent [Nayuki QR-Code-generator reference](https://github.com/nayuki/QR-Code-generator), using version 5 / LOW / mask 0 / byte mode. Four cases matched exactly: a normal invitation URL, 106-byte maximum capacity, ASCII text and UTF-8 text. A golden fixture is retained in the dependency-free test suite. The reference code is not a runtime dependency.
- Master instructions remain below 8,000 characters, checked automatically.

## Browser checks

- Desktop: fictional demo feed, circles and original group conversation render successfully.
- A new post shared to Only me appears with its correct audience label.
- A new conversation created from a group message opens separately with its original message context.
- Sending a message updates both the conversation and chat summary.
- Invitation generation displays a real QR code, category, single-use/expiry notice and link.
- Mobile: feed and open conversation checked at 390 × 844; bottom navigation, selected-chat view and message composer fit without horizontal overflow.

## Limits

This is a local development prototype. Passing these tests does not establish production security, real age assurance, correct classification of arbitrary content, moderation effectiveness or accessibility certification. The launch gates in ROADMAP.md remain required. Camera-based QR scanning on physical devices and broad browser/video-codec compatibility were not exercised. Localhost invites need a reachable origin before another device can open them.
